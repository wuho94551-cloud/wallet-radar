// Hourly collector for the 매집·고점 tab.
// Runs on GitHub Actions with plain Node (18+), no dependencies.
// Usage: node collector/collect.mjs <dataDir>
// Writes into <dataDir>:
//   index.json          one row per tracked coin: market, cohort positions now, 24h / 7d ago
//   h/<coin>.json       hourly history per coin (30 days)
//   latest/<coin>.json  every cohort position in the coin right now (for holder table, liquidation map)
//   m/<coin>.json       wallets that changed the most over 24h and 7d
//   snap/...            position snapshots used to compute changes (rolling)
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2] || 'data';
const HL = 'https://api.hyperliquid.xyz/info';
const STATS = 'https://stats-data.hyperliquid.xyz/Mainnet';
const DEXES = ['', 'xyz'];
const SMART_N = 300, LOSER_N = 300;   // cohort sizes
const MM_MAX_POS = 40;                // more open positions than this looks like market making, not a view
const KEEP_MS = 30 * 864e5;
const NOW = Date.now();
const HOUR = Math.floor(NOW / 36e5) * 36e5;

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
const spotPx = { 0: 1 };
// the context list is longer than the universe and not in the same order, so match by pair name
const sByName = Object.fromEntries(sctx.filter(c => c && c.coin).map(c => [c.coin, c]));
smeta.universe.forEach(u => { if (u.tokens[1] === 0 && spotPx[u.tokens[0]] == null) { const c = sByName[u.name]; const p = c ? +(c.midPx || c.markPx) : 0; if (p) spotPx[u.tokens[0]] = p; } });

/* ---------- 3. positions (and spot for the smart cohort) ---------- */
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
const spotAll = await pool(smart, 4, async w => {
  const s = await info({ type: 'spotClearinghouseState', user: w.a });
  return (s.balances || []).filter(b => +b.total > 0 && b.token !== 0).map(b => [b.coin, n6(+b.total), Math.round(+b.total * (spotPx[b.token] || 0))]);
});

/* ---------- 4. snapshot (carry forward wallets whose request failed) ---------- */
const prev = rd('snap/now.json', { t: 0, w: {} });
let failed = 0, mmCount = 0;
const W = {};
wallets.forEach((w, i) => {
  let p = posAll[i];
  if (!p) { failed++; p = prev.w[w.a]?.p || []; }
  const mm = w.g === 'S' && p.length > MM_MAX_POS ? 1 : 0;
  if (mm) mmCount++;
  W[w.a] = { g: w.g, n: w.n, pnl: Math.round(w.pnl), mm, p };
});
const snap = { t: NOW, w: W };
console.log(`positions fetched, failed ${failed}, market-maker-like excluded ${mmCount}`);

// rolling snapshots: same UTC hour yesterday, and one per day for 8 days
const hh = String(new Date(NOW).getUTCHours()).padStart(2, '0');
let snap24 = rd(`snap/h/${hh}.json`, null);
if (snap24 && snap24.t > NOW - 20 * 36e5) snap24 = null;   // only a snapshot from about a day ago counts
const days = fs.existsSync(path.join(OUT, 'snap/d')) ? fs.readdirSync(path.join(OUT, 'snap/d')).sort() : [];
const target7 = ymd(NOW - 7 * 864e5);
const d7file = days.filter(f => f.slice(0, 8) <= target7).pop() || null;
let snap7 = d7file ? rd('snap/d/' + d7file, null) : null;
if (snap7 && snap7.t > NOW - 6 * 864e5) snap7 = null;
wr('snap/now.json', snap);
wr(`snap/h/${hh}.json`, snap);
if (!days.includes(ymd(NOW) + '.json')) wr(`snap/d/${ymd(NOW)}.json`, snap);
for (const f of days) if (f.slice(0, 8) < ymd(NOW - 9 * 864e5)) fs.rmSync(path.join(OUT, 'snap/d', f));

/* ---------- 5. aggregate per coin ---------- */
const z = () => ({ lc: 0, sc: 0, ln: 0, sn: 0, lq: 0, sq: 0, le: 0, se: 0 });
const agg = {};
for (const w of Object.values(W)) {
  if (w.mm) continue;
  for (const [c, s, e, v] of w.p) {
    const A = (agg[c] ??= { S: z(), L: z() })[w.g];
    if (s > 0) { A.lc++; A.ln += v; A.lq += s; A.le += e * s; }
    else if (s < 0) { A.sc++; A.sn += v; A.sq -= s; A.se -= e * s; }
  }
}
const spotAgg = {};
spotAll.forEach((list, i) => {
  if (!list || W[smart[i].a].mm) return;
  for (const [c, q, v] of list) { const A = spotAgg[c] ??= { h: 0, q: 0, v: 0 }; A.h++; A.q += q; A.v += v; }
});
const grp = A => A ? [A.lc, A.sc, Math.round(A.ln), Math.round(A.sn), n6(A.lq - A.sq), A.lq ? n6(A.le / A.lq) : null, A.sq ? n6(A.se / A.sq) : null] : [0, 0, 0, 0, 0, null, null];
// spot token that mirrors a perp: HYPE -> HYPE, BTC -> UBTC, ETH -> UETH ...
const spotFor = c => spotAgg[c] || spotAgg['U' + c] || null;

/* ---------- 6. which coins to track ---------- */
const hDir = path.join(OUT, 'h');
const tracked = new Set(fs.existsSync(hDir) ? fs.readdirSync(hDir).map(f => rd('h/' + f, null)?.c).filter(Boolean) : []);
const byOi = Object.entries(mkt).map(([c, m]) => [c, m.oi * m.px]).sort((a, b) => b[1] - a[1]).slice(0, 40).map(x => x[0]);
for (const c of byOi) tracked.add(c);
for (const [c, A] of Object.entries(agg)) if (A.S.ln + A.S.sn + A.L.ln + A.L.sn >= 1e5) tracked.add(c);

/* ---------- 7. history, latest holders, movers, index ---------- */
const COLS = ['t', 'px', 'oi', 'f', 'S_lc', 'S_sc', 'S_ln', 'S_sn', 'S_net', 'S_le', 'S_se', 'L_lc', 'L_sc', 'L_ln', 'L_sn', 'L_net', 'L_le', 'L_se', 'spotQ'];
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

const index = [];
for (const c of tracked) {
  const m = mkt[c]; if (!m) continue;
  const A = agg[c] || { S: null, L: null };
  const sp = spotFor(c);
  const row = [HOUR, n6(m.px), n6(m.oi), n6(m.f), ...grp(A.S), ...grp(A.L), sp ? n6(sp.q) : null];
  const k = key(c);
  const h = rd(`h/${k}.json`, { c, cols: COLS, rows: [] });
  h.rows = h.rows.filter(r => r[0] !== HOUR && r[0] >= NOW - KEEP_MS);
  h.rows.push(row);
  h.cols = COLS;
  wr(`h/${k}.json`, h);

  const holders = [];
  for (const [a, w] of Object.entries(W)) {
    if (w.mm) continue;
    const p = w.p.find(q => q[0] === c);
    if (p && p[1]) holders.push([a, w.g, w.n, w.pnl, p[1], p[2], p[3], p[4]]);
  }
  holders.sort((x, y) => y[6] - x[6]);
  wr(`latest/${k}.json`, { t: NOW, c, px: m.px, rows: holders });
  wr(`m/${k}.json`, { t: NOW, t1: snap24?.t || null, t7: snap7?.t || null, d1: movers(c, snap24), d7: movers(c, snap7) });

  index.push({ c, k, px: n6(m.px), p24: n6(m.p24), oi: n6(m.oi), f: n6(m.f), vol: Math.round(m.vol), S: grp(A.S), L: grp(A.L),
    spot: sp ? { h: sp.h, q: n6(sp.q), v: Math.round(sp.v) } : null,
    first: h.rows[0][0], a6: pick(at(h.rows, HOUR - 6 * 36e5)), a1: pick(at(h.rows, HOUR - 864e5)), a7: pick(at(h.rows, HOUR - 7 * 864e5)) });
}
index.sort((a, b) => (b.S[2] + b.S[3]) - (a.S[2] + a.S[3]));
const meta = rd('index.json', null);
wr('index.json', { t: NOW, first: meta?.first || NOW, runs: (meta?.runs || 0) + 1, nS: smart.length, nL: losers.length, mm: mmCount, failed, cols: COLS, coins: index });
console.log(`wrote ${index.length} coins`);
