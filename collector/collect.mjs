// Hourly collector for the 매집·고점 tab.
// Runs on GitHub Actions with plain Node (18+), no dependencies.
// Usage: node collector/collect.mjs <dataDir>
// Writes into <dataDir>:
//   index.json          one row per tracked coin: market, cohort positions now, 6h / 24h / 7d ago, same-wallet flows
//   h/<coin>.json       hourly history per coin (30 days)
//   latest/<coin>.json  every cohort position in the coin right now (for holder table, liquidation map)
//   m/<coin>.json       wallets that changed the most over 24h and 7d, and same-wallet flows
//   rng.json            90-day high and low per coin, so the page can tell a top from a bounce in a downtrend
//   score.json          every signal from the moment it first showed, and how the coin did afterwards
//   snap/...            position snapshots used to compute changes (rolling)
//
// Flows compare each wallet with itself: wallets that joined or left a cohort since the older snapshot are
// left out, so leaderboard churn never reads as buying or selling. A short that the same wallet covers with
// spot (or staked HYPE) counts as a hedge, not as a bet on the price falling.
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2] || 'data';
const HL = 'https://api.hyperliquid.xyz/info';
const STATS = 'https://stats-data.hyperliquid.xyz/Mainnet';
const DEXES = ['', 'xyz'];
const SMART_N = 300, LOSER_N = 300;   // cohort sizes
const MM_MAX_POS = 40;                // more open positions than this looks like market making, not a view
const KEEP_MS = 30 * 864e5;
const MOVE_USD = 1e4;                 // a wallet counts as adding or cutting when its change is worth at least this
const RNG_DAYS = 90, RNG_PER_RUN = 40; // price range window, and how many coins get theirs refreshed in one run (all of them the first time)
const NOW = Date.now();
const HOUR = Math.floor(NOW / 36e5) * 36e5;
// spot tokens that stand for a perp. Unit-wrapped assets (UBTC -> BTC, UETH -> ETH ...) are matched by name;
// these are added by hand: [perp coin, perp units per spot token]
const SPOT_EXTRA = { HYPE: ['HYPE', 1], PURR: ['PURR', 1], UFART: ['FARTCOIN', 1], UBONK: ['kBONK', 1e-3], UUUSPX: ['SPX', 1], UVIRT: ['VIRTUAL', 1], UDZ: ['2Z', 1] };

/* ---------- io helpers ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')); } catch { return d; } };
const wr = (f, v) => { const p = path.join(OUT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(v)); };
const key = c => c.replace(/[^A-Za-z0-9]/g, '_');
const n6 = v => (v == null || !isFinite(v)) ? null : +(+v).toPrecision(6);
const ymd = t => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');

/* ---------- Hyperliquid client: 1200 weight / min / IP, we stay under 900 ---------- */
const used = [];
async function spend(w) {
  for (;;) {
    const t = Date.now();
    while (used.length && t - used[0][0] > 60000) used.shift();
    if (used.reduce((a, u) => a + u[1], 0) + w <= 900) { used.push([t, w]); return; }
    await sleep(Math.max(250, 60050 - (t - used[0][0])));
  }
}
async function getJSON(url, opt = {}, ms = 30000) {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(ms) });
  if (!r.ok) { const e = new Error(url + ' ' + r.status); e.status = r.status; throw e; }
  return r.json();
}
async function info(body, w = 2) {
  for (let i = 0; ; i++) {
    await spend(w);
    try {
      return await getJSON(HL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 20000);
    } catch (e) {
      if (i >= 5) throw e;
      await sleep((e.status === 429 ? 5000 : 2000) * (i + 1));
    }
  }
}
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; try { out[k] = await fn(items[k]); } catch { out[k] = null; } }
  }));
  return out;
}

/* ---------- 1. who to watch ---------- */
const [lbRaw, vaults] = await Promise.all([
  getJSON(STATS + '/leaderboard', {}, 120000),
  getJSON(STATS + '/vaults', {}, 120000).catch(() => []),
]);
const skip = new Set();
for (const v of vaults) {
  const s = v.summary || {};
  if (s.vaultAddress) skip.add(s.vaultAddress.toLowerCase());
  for (const c of s.relationship?.data?.childAddresses || []) skip.add(c.toLowerCase());
}
const lb = lbRaw.leaderboardRows.map(x => {
  const w = Object.fromEntries(x.windowPerformances);
  return { a: x.ethAddress.toLowerCase(), av: +x.accountValue, pnl: +w.allTime.pnl, n: x.displayName || null };
}).filter(x => !skip.has(x.a));
const smart = lb.filter(x => x.pnl >= 1e6 && x.av >= 1e5).sort((a, b) => b.pnl - a.pnl).slice(0, SMART_N).map(x => ({ ...x, g: 'S' }));
const losers = lb.filter(x => x.pnl <= -1e5 && x.av >= 5e4).sort((a, b) => a.pnl - b.pnl).slice(0, LOSER_N).map(x => ({ ...x, g: 'L' }));
const wallets = [...smart, ...losers];
console.log(`leaderboard ${lb.length} rows, vaults skipped ${skip.size}, smart ${smart.length}, losers ${losers.length}`);

/* ---------- 2. market context ---------- */
const mkt = {};
for (const d of DEXES) {
  const [meta, ctxs] = await info(d ? { type: 'metaAndAssetCtxs', dex: d } : { type: 'metaAndAssetCtxs' }, 20);
  meta.universe.forEach((u, i) => {
    const c = ctxs[i]; if (!c || u.isDelisted) return;
    mkt[u.name] = { px: +(c.markPx || c.midPx || 0), oi: +c.openInterest, f: +c.funding, vol: +c.dayNtlVlm, p24: +c.prevDayPx };
  });
}
const [smeta, sctx] = await info({ type: 'spotMetaAndAssetCtxs' }, 20);
// the context list is longer than the universe and not in the same order, so match by pair name
const sByName = Object.fromEntries(sctx.filter(c => c && c.coin).map(c => [c.coin, c]));
const spotPx = { 0: 1 };
smeta.universe.forEach(u => { if (u.tokens[1] === 0 && spotPx[u.tokens[0]] == null) { const c = sByName[u.name]; const p = c ? +(c.midPx || c.markPx) : 0; if (p) spotPx[u.tokens[0]] = p; } });
const spotMap = {};   // spot token index -> [perp coin, perp units per token]
for (const t of smeta.tokens) {
  const ex = SPOT_EXTRA[t.name];
  const c = ex ? ex[0] : (/^Unit /.test(t.fullName || '') && /^U[A-Z0-9]+$/.test(t.name) ? t.name.slice(1) : null);
  if (c && mkt[c]) spotMap[t.index] = [c, ex ? ex[1] : 1];
}

/* ---------- 3. positions, spot that mirrors a perp, staked HYPE ---------- */
const posAll = await pool(wallets, 4, async w => {
  const out = [];
  for (const d of DEXES) {
    const ch = await info(d ? { type: 'clearinghouseState', user: w.a, dex: d } : { type: 'clearinghouseState', user: w.a });
    for (const p of ch.assetPositions || []) {
      const q = p.position;
      out.push([q.coin, n6(+q.szi), n6(+q.entryPx), Math.round(+q.positionValue), q.liquidationPx ? n6(+q.liquidationPx) : null]);
    }
  }
  return out;
});
const spotAll = await pool(wallets, 4, async w => {
  const s = await info({ type: 'spotClearinghouseState', user: w.a });
  const out = {};
  for (const b of s.balances || []) { const m = spotMap[b.token]; if (m && +b.total > 0) out[m[0]] = (out[m[0]] || 0) + +b.total * m[1]; }
  return out;
});
// staked HYPE still backs a hedge, so count it for wallets that are short HYPE
const hypeShort = wallets.map((w, i) => (posAll[i] || []).some(p => p[0] === 'HYPE' && p[1] < 0) && spotAll[i] ? i : -1).filter(i => i >= 0);
await pool(hypeShort, 4, async i => {
  const d = await info({ type: 'delegatorSummary', user: wallets[i].a }, 20);
  const q = (+d.delegated || 0) + (+d.undelegated || 0) + (+d.totalPendingWithdrawal || 0);
  if (q > 0) spotAll[i].HYPE = (spotAll[i].HYPE || 0) + q;
});

/* ---------- 4. snapshot (carry forward wallets whose request failed) ---------- */
const prev = rd('snap/now.json', { t: 0, w: {} });
let failed = 0, mmCount = 0;
const W = {};
wallets.forEach((w, i) => {
  let p = posAll[i], s = spotAll[i];
  if (!p) { failed++; p = prev.w[w.a]?.p || []; }
  s = s ? Object.fromEntries(Object.entries(s).map(([c, q]) => [c, n6(q)])) : (prev.w[w.a]?.s ?? null);   // null = unknown
  const mm = w.g === 'S' && p.length > MM_MAX_POS ? 1 : 0;
  if (mm) mmCount++;
  W[w.a] = { g: w.g, n: w.n, pnl: Math.round(w.pnl), mm, p, s };
});
const snap = { t: NOW, w: W };
console.log(`positions fetched, failed ${failed}, market-maker-like excluded ${mmCount}, HYPE shorts checked for staking ${hypeShort.length}`);

// rolling snapshots: the last run of each UTC hour (24 files), and one per day for 8 days.
// GitHub skips scheduled runs often, so pick whichever stored snapshot is closest to 6 h / 24 h ago.
const hh = String(new Date(NOW).getUTCHours()).padStart(2, '0');
const aged = (s, minH, maxH) => s && s.t <= NOW - minH * 36e5 && s.t >= NOW - maxH * 36e5 ? s : null;
const hourly = fs.existsSync(path.join(OUT, 'snap/h')) ? fs.readdirSync(path.join(OUT, 'snap/h')).map(f => rd('snap/h/' + f, null)).filter(s => s && s.t) : [];
const closest = (h, minH, maxH) => hourly.filter(s => aged(s, minH, maxH)).sort((a, b) => Math.abs(NOW - a.t - h * 36e5) - Math.abs(NOW - b.t - h * 36e5))[0] || null;
const snap6 = closest(6, 4.5, 7.5);
const snap24 = closest(24, 20, 30);
const days = fs.existsSync(path.join(OUT, 'snap/d')) ? fs.readdirSync(path.join(OUT, 'snap/d')).sort() : [];
const target7 = ymd(NOW - 7 * 864e5);
const d7file = days.filter(f => f.slice(0, 8) <= target7).pop() || null;
const snap7 = aged(d7file ? rd('snap/d/' + d7file, null) : null, 6 * 24, 9 * 24);
wr('snap/now.json', snap);
wr(`snap/h/${hh}.json`, snap);
if (!days.includes(ymd(NOW) + '.json')) wr(`snap/d/${ymd(NOW)}.json`, snap);
for (const f of days) if (f.slice(0, 8) < ymd(NOW - 9 * 864e5)) fs.rmSync(path.join(OUT, 'snap/d', f));

/* ---------- 5. aggregate per coin ---------- */
const z = () => ({ lc: 0, sc: 0, ln: 0, sn: 0, lq: 0, sq: 0, le: 0, se: 0, hq: 0, spq: 0, sph: 0 });
const agg = {};
for (const w of Object.values(W)) {
  if (w.mm) continue;
  for (const [c, s, e, v] of w.p) {
    const A = (agg[c] ??= { S: z(), L: z() })[w.g];
    if (s > 0) { A.lc++; A.ln += v; A.lq += s; A.le += e * s; }
    else if (s < 0) { A.sc++; A.sn += v; A.sq -= s; A.se -= e * s; A.hq += Math.min(w.s?.[c] || 0, -s); }
  }
  for (const [c, q] of Object.entries(w.s || {})) { if (!q) continue; const A = (agg[c] ??= { S: z(), L: z() })[w.g]; A.spq += q; A.sph++; }
}
const grp = A => A ? [A.lc, A.sc, Math.round(A.ln), Math.round(A.sn), n6(A.lq - A.sq), A.lq ? n6(A.le / A.lq) : null, A.sq ? n6(A.se / A.sq) : null] : [0, 0, 0, 0, 0, null, null];

/* ---------- 6. which coins to track ---------- */
const hDir = path.join(OUT, 'h');
const tracked = new Set(fs.existsSync(hDir) ? fs.readdirSync(hDir).map(f => rd('h/' + f, null)?.c).filter(Boolean) : []);
const byOi = Object.entries(mkt).map(([c, m]) => [c, m.oi * m.px]).sort((a, b) => b[1] - a[1]).slice(0, 40).map(x => x[0]);
for (const c of byOi) tracked.add(c);
for (const [c, A] of Object.entries(agg)) if (A.S.ln + A.S.sn + A.L.ln + A.L.sn >= 1e5) tracked.add(c);

/* ---------- 7. same-wallet flows ---------- */
// directional size: a short counts only for the part the same wallet does not cover with spot
const dirQ = (p, s, c) => { const q = p.find(x => x[0] === c)?.[1] || 0; return q >= 0 ? q : q + Math.min(s?.[c] || 0, -q); };
// change since an older snapshot, wallets present in both only:
// [t0, S_dq, S_up, S_dn, S_top, S_topWallet, L_dq, L_up, L_dn, L_top, L_topWallet, S_la, S_sc, S_lc, S_sa]
// dq = net change in coins, up/dn = wallets that added/cut at least MOVE_USD, top = biggest wallet's share of all movement
// la/sc/lc/sa = where the smart group's change came from: longs added, shorts closed, longs cut, shorts added (coins).
// Closing a short lifts dq just like buying does, but it is not accumulation, so the page needs to tell them apart.
function flows(c, old) {
  if (!old || !old.t) return null;
  const P = mkt[c]?.px || 0, G = { S: [0, 0, 0, 0, 0, null], L: [0, 0, 0, 0, 0, null] }, by = [0, 0, 0, 0];
  for (const [a, w] of Object.entries(W)) {
    const ow = old.w[a];
    if (!ow || w.mm || ow.mm || ow.g !== w.g) continue;
    const q1 = dirQ(w.p, w.s ?? ow.s, c), q0 = dirQ(ow.p, ow.s ?? w.s, c), d = q1 - q0;
    if (!d) continue;
    if (w.g === 'S') {
      const dl = Math.max(q1, 0) - Math.max(q0, 0), ds = Math.min(q1, 0) - Math.min(q0, 0);
      by[dl > 0 ? 0 : 2] += Math.abs(dl);
      by[ds > 0 ? 1 : 3] += Math.abs(ds);
    }
    const g = G[w.g], ad = Math.abs(d);
    g[0] += d; g[3] += ad;
    if (ad * P >= MOVE_USD) { if (d > 0) g[1]++; else g[2]++; }
    if (ad > g[4]) { g[4] = ad; g[5] = a; }
  }
  const f = g => [n6(g[0]) || 0, g[1], g[2], g[3] ? +(g[4] / g[3]).toFixed(2) : 0, g[5]];
  return [old.t, ...f(G.S), ...f(G.L), ...by.map(v => n6(v) || 0)];
}

/* ---------- 7b. 90-day price range ---------- */
// one daily-candle request per coin per day; the oldest entries go first, so a run never adds more than about a minute
const rng = rd('rng.json', {});
const dayN = Math.floor(NOW / 864e5);
const size = c => { const A = agg[c]; return A ? A.S.ln + A.S.sn + A.L.ln + A.L.sn : 0; };
const stale = [...tracked].filter(c => mkt[c] && (rng[c]?.d ?? 0) < dayN).sort((a, b) => (rng[a]?.d ?? 0) - (rng[b]?.d ?? 0) || size(b) - size(a)).slice(0, Object.keys(rng).length ? RNG_PER_RUN : tracked.size);
await pool(stale, 3, async c => {
  const k = await info({ type: 'candleSnapshot', req: { coin: c, interval: '1d', startTime: NOW - RNG_DAYS * 864e5, endTime: NOW } }, 22);
  if (!Array.isArray(k)) return;
  // no candles: remember that for today with n = 0 (the page treats it as unknown) instead of asking again every run
  rng[c] = k.length ? { d: dayN, hi: n6(Math.max(...k.map(x => +x.h))), lo: n6(Math.min(...k.map(x => +x.l))), n: k.length } : { d: dayN, hi: n6(mkt[c].px), lo: n6(mkt[c].px), n: 0 };
});
for (const c of Object.keys(rng)) {
  if (!tracked.has(c) || !mkt[c]) { delete rng[c]; continue; }
  if (!(mkt[c].px > 0)) continue;
  rng[c].hi = Math.max(rng[c].hi, n6(mkt[c].px)); rng[c].lo = Math.min(rng[c].lo, n6(mkt[c].px));   // new extremes since the last refresh
}
wr('rng.json', rng);

/* ---------- 8. history, latest holders, movers, index ---------- */
// S_hq / L_hq: shorts covered by the same wallet's spot; S_d1 / L_d1: same-wallet change since the previous run
const COLS = ['t', 'px', 'oi', 'f', 'S_lc', 'S_sc', 'S_ln', 'S_sn', 'S_net', 'S_le', 'S_se', 'L_lc', 'L_sc', 'L_ln', 'L_sn', 'L_net', 'L_le', 'L_se', 'spotQ', 'S_hq', 'L_hq', 'L_spotQ', 'S_d1', 'L_d1'];
const at = (rows, t) => { let best = null; for (const r of rows) if (r[0] < HOUR && Math.abs(r[0] - t) <= Math.max(36e5, (HOUR - t) / 8) && (!best || Math.abs(r[0] - t) < Math.abs(best[0] - t))) best = r; return best; };
const pick = r => r ? { t: r[0], px: r[1], oi: r[2], S_net: r[8], L_net: r[15], spotQ: r[18] } : null;

function movers(c, old) {
  if (!old) return null;
  const out = [];
  for (const [a, w] of Object.entries(W)) {
    if (w.mm) continue;
    const ow = old.w[a]; if (!ow) continue;   // only wallets present in both snapshots
    const s1 = w.p.find(p => p[0] === c)?.[1] || 0, s0 = ow.p.find(p => p[0] === c)?.[1] || 0;
    if (s1 === s0) continue;
    out.push([a, w.g, w.n, s0, s1, Math.round((s1 - s0) * (mkt[c]?.px || 0))]);
  }
  return out.sort((x, y) => Math.abs(y[5]) - Math.abs(x[5])).slice(0, 15);
}

const index = [], hist = {};
for (const c of tracked) {
  const m = mkt[c]; if (!m) continue;
  const A = agg[c] || { S: z(), L: z() };
  const f1 = flows(c, prev);
  const row = [HOUR, n6(m.px), n6(m.oi), n6(m.f), ...grp(A.S), ...grp(A.L), n6(A.S.spq), n6(A.S.hq), n6(A.L.hq), n6(A.L.spq), f1 ? f1[1] : null, f1 ? f1[6] : null];
  const k = key(c);
  const h = rd(`h/${k}.json`, { c, cols: COLS, rows: [] });
  const same = h.rows.find(r => r[0] === HOUR);   // a second run in the same hour: keep the earlier run's change too
  if (same && f1 && same[22] != null) { row[22] = n6(row[22] + same[22]); row[23] = n6(row[23] + (same[23] || 0)); }
  h.rows = h.rows.filter(r => r[0] !== HOUR && r[0] >= NOW - KEEP_MS);
  h.rows.push(row);
  h.cols = COLS;
  hist[c] = h.rows;
  wr(`h/${k}.json`, h);

  const holders = [];
  for (const [a, w] of Object.entries(W)) {
    if (w.mm) continue;
    const p = w.p.find(q => q[0] === c);
    if (p && p[1]) holders.push([a, w.g, w.n, w.pnl, p[1], p[2], p[3], p[4], n6(w.s?.[c] || 0)]);
  }
  holders.sort((x, y) => y[6] - x[6]);
  wr(`latest/${k}.json`, { t: NOW, c, px: m.px, rows: holders });
  const fw = { h6: flows(c, snap6), h24: flows(c, snap24), d7: flows(c, snap7) };
  wr(`m/${k}.json`, { t: NOW, t1: snap24?.t || null, t7: snap7?.t || null, d1: movers(c, snap24), d7: movers(c, snap7), fw });

  index.push({ c, k, px: n6(m.px), p24: n6(m.p24), oi: n6(m.oi), f: n6(m.f), vol: Math.round(m.vol), S: grp(A.S), L: grp(A.L),
    hq: [n6(A.S.hq), n6(A.L.hq)],
    spot: A.S.sph ? { h: A.S.sph, q: n6(A.S.spq), v: Math.round(A.S.spq * m.px) } : null,
    lspot: A.L.sph ? { h: A.L.sph, q: n6(A.L.spq) } : null,
    fw, r90: rng[c] ? [rng[c].hi, rng[c].lo, rng[c].n] : null,
    first: h.rows[0][0], a6: pick(at(h.rows, HOUR - 6 * 36e5)), a1: pick(at(h.rows, HOUR - 864e5)), a7: pick(at(h.rows, HOUR - 7 * 864e5)) });
}
index.sort((a, b) => (b.S[2] + b.S[3]) - (a.S[2] + a.S[3]));
const meta = rd('index.json', null);
wr('index.json', { ver: 2, t: NOW, first: meta?.first || NOW, runs: (meta?.runs || 0) + 1, nS: smart.length, nL: losers.length, mm: mmCount, failed, cols: COLS, coins: index });
console.log(`wrote ${index.length} coins`);

/* ---------- 9. scorecard ---------- */
// Logs a signal when it first shows on a coin, then how the coin did 24 h, 3 days and 7 days later next to the middle
// (median) coin of the same list. The median, because a few coins that shoot up pull the average above most of the list.
// The rules come from index.html itself, so what gets graded is always what the page showed.
// score.json: { t, live, ev: [{ t, c, w: window, k: key from keysOf(), s: score, px, r24, r72, r168: [coin, middle], now: [coin, middle] }] }
const AFTER = [24, 72, 168], QUIET = 24 * 36e5;
const named = k => k.length === 1, scoreKeep = k => (named(k) ? 365 : 60) * 864e5;   // the 1-point evidence shows up far more often, so it needs less history
function scorecard() {
  const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const code = page.match(/\/\* <signal-rules>[\s\S]*?<\/signal-rules> \*\//)?.[0];
  if (!code) throw new Error('no <signal-rules> block in index.html');
  const { sigs, keysOf, listed, isTrad, FWK } = new Function('usd', 'pct', code + ';return { sigs, keysOf, listed, isTrad, FWK };')(String, String);

  // the first run starts from last week's crypto signals, rebuilt from stored snapshots (marked bf)
  const old = rd('score.json', null), seed = old ? null : JSON.parse(fs.readFileSync(new URL('score-seed.json', import.meta.url), 'utf8'));
  const S = old || { live: NOW, ev: seed.ev }, on = old ? rd('snap/on.json', {}) : seed.on;
  // when nobody was watching (the stock list before the first run, or a day without runs), a signal that is on began
  // at an unknown time, so it is noted but not logged
  const watched = c => old ? NOW - old.t <= QUIET : !isTrad(c);

  // a signal that stays on, or flickers, counts once: it is new only after a day without it
  let added = 0;
  for (const x of index) {
    if (!listed(x)) continue;
    for (const [a, w] of [['a6', 'h6'], ['a1', 'h24'], ['a7', 'd7']]) {
      const s = sigs(x, x[a], null, { fw: x.fw[FWK[a]], r90: x.r90 });
      for (const k of keysOf(s)) {
        const id = `${x.c}|${w}|${k}`;
        if (!(on[id] >= NOW - QUIET) && watched(x.c)) { S.ev.push({ t: NOW, c: x.c, w, k, ...(named(k) && { s: 'AC'.includes(k) ? s.a : s.b }), px: x.px }); added++; }
        on[id] = NOW;
      }
    }
  }
  for (const id in on) if (on[id] < NOW - QUIET) delete on[id];

  // results
  const row = (c, t) => { let b = null, d = 3 * 36e5 + 1; for (const r of hist[c] || []) { const e = Math.abs(r[0] - t); if (e < d) { d = e; b = r; } } return b; };   // closest run, at most 3 h away
  const big = r => r[6] + r[7] >= 1e6 || r[13] + r[14] >= 1e6, memo = {};
  const middle = (t0, t1, trad) => memo[`${t0}|${t1}|${trad}`] ??= (() => {
    const v = [];
    for (const c in hist) { if (isTrad(c) !== trad) continue; const a = row(c, t0), b = row(c, t1); if (a && b && big(a) && a[1] > 0) v.push(b[1] / a[1] - 1); }
    v.sort((p, q) => p - q);
    return v.length < 5 ? null : (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2;
  })();
  const perf = (e, t1) => { const b = row(e.c, t1), m = middle(Math.floor(e.t / 36e5) * 36e5, t1, isTrad(e.c)); return b && m != null && e.px > 0 ? [+(b[1] / e.px - 1).toFixed(4), +m.toFixed(4)] : null; };
  for (const e of S.ev) {
    const t0 = Math.floor(e.t / 36e5) * 36e5;
    for (const h of AFTER) {
      const t1 = t0 + h * 36e5;
      if (e['r' + h] !== undefined || HOUR < t1) continue;
      const r = perf(e, t1);
      if (r || HOUR > t1 + 6 * 36e5) e['r' + h] = r;   // no price for that time (delisted): null, and stop trying
    }
    if (e.r168 === undefined && HOUR > t0) e.now = perf(e, HOUR); else delete e.now;
  }
  S.ev = S.ev.filter(e => e.t >= NOW - scoreKeep(e.k));
  S.t = NOW;
  wr('snap/on.json', on);
  wr('score.json', S);
  console.log(`scorecard: ${added} new, ${S.ev.length} logged, ${S.ev.filter(e => e.r168 !== undefined).length} finished`);
}
// the scan above is already saved; a broken scorecard must not take it down, but it should show up in the run
try { scorecard(); } catch (e) { console.log('::warning::scorecard skipped: ' + e.message); }
