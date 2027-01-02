// Hourly collector for the 매집·고점 tab.
// Runs on GitHub Actions with plain Node (18+), no dependencies.
// Usage: node collector/collect.mjs <dataDir>
// Writes into <dataDir>:
//   index.json          one row per tracked coin: market, cohort positions now, 6h / 24h / 7d ago, same-wallet flows; in `out` the coins that are not on Hyperliquid, without wallets
//   h/<coin>.json       hourly history per coin (30 days)
//   latest/<coin>.json  every cohort position in the coin right now (for holder table, liquidation map)
//   m/<coin>.json       wallets that changed the most over 24h and 7d, and same-wallet flows
//   rng.json            90-day high and low per coin, so the page can tell a top from a bounce in a downtrend, and dollars traded a day
//   bn.json             from Binance: how much each coin trades, and where the crowd went long yesterday while the top traders cut their longs
//   ub.json             from Upbit: what each coin trades there on a usual day
//   bt.json             the same from Bithumb
//   bs.json             from Binance's spot market: the same
//   nl.json             when each coin began to trade on Bithumb and on Coinbase
//   kr.json             what Upbit and Bithumb put a mark on (투자유의, 입금량 급등, ...), since when, every mark that has ended, and what Bithumb said it is going to list
//   score.json          every signal from the moment it first showed, and how the coin did afterwards
//   snap/...            position snapshots used to compute changes (rolling), and of the coins that are not on Hyperliquid hourly prices and what shorts paid on Binance's futures
//
// Flows compare each wallet with itself: wallets that joined or left a cohort since the older snapshot are
// left out, so leaderboard churn never reads as buying or selling. A short that the same wallet covers with
// spot (or staked HYPE) counts as a hedge, not as a bet on the price falling.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT = process.argv[2] || 'data';
const HL = 'https://api.hyperliquid.xyz/info';
const STATS = 'https://stats-data.hyperliquid.xyz/Mainnet';
const DEXES = ['', 'xyz'];
const SMART_N = 300, LOSER_N = 300;   // cohort sizes
const MM_MAX_POS = 40;                // more open positions than this looks like market making, not a view
const KEEP_MS = 30 * 864e5;
const MOVE_USD = 1e4;                 // a wallet counts as adding or cutting when its change is worth at least this
const RNG_DAYS = 90, RNG_PER_RUN = 40; // price range window, and how many coins get theirs refreshed in one run (all of them the first time)
const ARCH = 'https://data.binance.vision/data/futures/um/';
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
const isTrad = c => c.includes(':');   // stocks, indices, FX and commodities
// A source that is down ends the run and what was published before stays. A source that answers with nonsense (an empty list, prices of zero) must not be
// written over it either, so the run ends there as well. GitHub mails the owner about a failed run, and the page says when the data gets old
const last = rd('index.json', null), must = (ok, what) => { if (!ok) { console.log('::error::nothing published: ' + what); process.exit(1); } };
// The rules live in index.html, so what gets graded is always what the page showed. A broken block must not stop the scan, but it should show up in the run
let R = null;
try {
  const code = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/\/\* <signal-rules>[\s\S]*?<\/signal-rules> \*\//)?.[0];
  if (!code) throw new Error('no <signal-rules> block in index.html');
  R = new Function('usd', 'pct', code + ';return { sigs, keysOf, optsOf, listed, crowdShift, TESTED };')(String, String);
} catch (e) { console.log('::warning::signal rules not loaded: ' + e.message); }

/* ---------- Binance's public archive ---------- */
// Binance's API turns US addresses away, and GitHub's machines are there, but its archive is open: zipped csv files per coin and day or month
const DAY = 864e5, iso = t => new Date(t).toISOString().slice(0, 10), bnSym = c => (/^k[A-Z]/.test(c) ? '1000' + c.slice(1) : c) + 'USDT';
// the rows of one file, null when there is no such file
async function csv(file) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(ARCH + file, { signal: AbortSignal.timeout(20000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
      const b = Buffer.from(await r.arrayBuffer());
      let e = b.length - 22; while (e > 0 && b.readUInt32LE(e) !== 0x06054b50) e--;   // the zip holds one csv; its size is only sure in the directory at the end
      const at = 30 + b.readUInt16LE(26) + b.readUInt16LE(28), raw = b.subarray(at, at + b.readUInt32LE(b.readUInt32LE(e + 16) + 20));
      return (b.readUInt16LE(8) ? zlib.inflateRawSync(raw) : raw).toString('latin1').split('\n').map(l => l.split(','));
    } catch (e) { if (i >= 2) throw e; await sleep(2000 * (i + 1)); }
  }
}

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

/* ---------- the other exchanges ---------- */
const paced = (base, gap) => { let slot = 0; return async q => {   // gap: ms between two requests
  for (let i = 0; ; i++) {
    const t = Math.max(Date.now(), slot); slot = t + gap; await sleep(t - Date.now());
    try { return await getJSON(base + q, {}, 15000); } catch (e) { if (i >= 2 || e.status === 400 || e.status === 404) throw e; await sleep(1500 * (i + 1)); }
  }
}; };
const BIT = 'https://api.bithumb.com/v1/', upGet = paced('https://api.upbit.com/v1/', 125), bitGet = paced(BIT, 40);   // Upbit allows ten calls a second, Bithumb far more
// prices of many markets there. One that it does not know spoils the whole answer, and a market can be on the list before it is open: then each half is asked for by itself
async function bitTickers(m) {
  try { return m.length ? await bitGet('ticker?markets=' + m.join(',')) : []; }
  catch (e) { if (e.status !== 400 && e.status !== 404) throw e; const k = m.length >> 1; return k ? [...await bitTickers(m.slice(0, k)), ...await bitTickers(m.slice(k))] : []; }
}
const SPOT = 'https://data-api.binance.vision/api/v3/';   // serves market data only, and answers machines in the US as well
async function spGet(q) { for (let i = 0; ; i++) try { return await getJSON(SPOT + q, {}, 20000); } catch (e) { if (i >= 2) throw e; await sleep(1500 * (i + 1)); } }
// What every market there costs now and has traded in the last 24 hours. More than one part needs these lists, so each is asked for once in a run
const once = f => { let p = null; return () => p ??= f().catch(e => { p = null; throw e; }); };
const upAll = once(() => upGet('ticker/all?quote_currencies=KRW')), spPairs = once(() => spGet('ticker/24hr?type=MINI'));
const bitAll = once(async () => { const m = (await bitGet('market/all')).map(x => x.market).filter(x => x.startsWith('KRW-')), out = []; for (let i = 0; i < m.length; i += 100) out.push(...await bitTickers(m.slice(i, i + 100))); return out; });

/* ---------- 1. who to watch ---------- */
// The list comes from two files of Hyperliquid's website that its documentation does not mention. When they are gone or hold nonsense, the run goes on with
// the wallets of the last one, and the page says how old the list is
const prev = rd('snap/now.json', { t: 0, w: {} });
let wallets = Object.entries(prev.w).map(([a, x]) => ({ a, g: x.g, n: x.n, pnl: x.pnl })), listed = last?.wl || prev.t;
const group = g => wallets.filter(w => w.g === g).length;
try {
  const [lbRaw, vaults] = await Promise.all(['leaderboard', 'vaults'].map(f => getJSON(`${STATS}/${f}`, {}, 120000)));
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
  const got = `leaderboard ${lb.length} rows, vaults skipped ${skip.size}, smart ${smart.length}, losers ${losers.length}`;
  if (!skip.size || !smart.length || !losers.length || smart.length < group('S') / 2 || losers.length < group('L') / 2) throw new Error(got);
  wallets = [...smart, ...losers]; listed = NOW;
  console.log(got);
} catch (e) { console.log(`::warning::no usable list of wallets (${e.message}), so this run follows the ${wallets.length} of ${new Date(listed).toISOString()}`); }
must(wallets.length, 'no wallets to follow');

/* ---------- 2. market context ---------- */
const mkt = {};
for (const d of DEXES) {
  const [meta, ctxs] = await info(d ? { type: 'metaAndAssetCtxs', dex: d } : { type: 'metaAndAssetCtxs' }, 20);
  meta.universe.forEach((u, i) => {
    const c = ctxs[i]; if (!c || u.isDelisted) return;
    mkt[u.name] = { px: +(c.markPx || c.midPx || 0), oi: +c.openInterest, f: +c.funding, vol: +c.dayNtlVlm, p24: +c.prevDayPx };
  });
}
const priced = (last?.coins || []).filter(o => mkt[o.c]?.px > 0).length;
must(priced >= (last?.coins.length || 0) / 2, `a price for only ${priced} of the ${last?.coins.length} coins`);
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

/* ---------- 2b. coins that are not on Hyperliquid ---------- */
// The conditions that need no wallets were right more often on them, 61 times out of 100 against 55 (research/away_test.mjs on the branch "backtest"). Hyperliquid has no price for them, and Binance's futures, which have them all, turn
// this machine away. So those are followed whose price is told somewhere else: by their USDT pair on Binance's spot market, or else by Upbit, or else by Bithumb. Nothing is known about wallets on them, and what
// shorts pay there is only known a day late (7c). What stands under a name here need not be the coin that the futures trade under it: that is settled below (6b), once it is known which of them trade enough.
const PEGGED = /^USD|USD$|^A?EUR|^(DAI|PAXG|XAUT|U)$/;   // dollars, euros and gold
const korea = (name, get, all) => ({ name, list: async () => (await all()).map(t => [t.market, t.market.slice(4), t.trade_price, t.acc_trade_price_24h]),
  bars: async (id, n, unit) => (await get(`candles/${unit === 'h' ? 'minutes/60' : 'days'}?market=${id}&count=${n}`)).filter(k => k.candle_acc_trade_volume > 0).reverse().map(k => [Date.parse(k.candle_date_time_utc + 'Z'), k.opening_price, k.high_price, k.low_price, k.trade_price]) });
// list: [market, coin, price, traded in 24 hours, price 24 hours ago] of every market there; bars: [start, open, high, low, close] of the last n days or hours, oldest first, without those in which nothing was traded
const HOME = {
  bn: { name: 'Binance spot', list: async () => (await spPairs()).filter(t => t.symbol.endsWith('USDT') && +t.quoteVolume > 0).map(t => [t.symbol, t.symbol.slice(0, -4), +t.lastPrice, +t.quoteVolume, +t.openPrice]),
    bars: async (id, n, unit) => (await spGet(`klines?symbol=${id}&interval=1${unit}&limit=${n}`)).map(k => k.slice(0, 6).map(Number)).filter(k => k[5] > 0) },
  up: korea('Upbit', upGet, upAll), bit: korea('Bithumb', bitGet, bitAll) };
const others = {};   // { coin: { src: a key of HOME, id: its market there, k: what its prices there have to be multiplied with, px, p24, vol } }
if (R) for (const x in HOME) try {
  const X = HOME[x], all = await X.list(), rate = x === 'bn' ? 1 : all.find(t => t[1] === 'BTC')?.[2] / mkt.BTC.px; if (!(rate > 0)) throw new Error('no price of BTC');   // won per dollar
  for (const [id, n, p, v, p24] of all) {
    const b = n.replace(/^1000(?=[A-Z])/, ''); if (!(p > 0) || !/^[A-Z0-9]+$/.test(n) || PEGGED.test(b) || [b, 'k' + b, 'xyz:' + b].some(c => mkt[c])) continue;
    for (const [c, k] of b !== n ? [['k' + b, 1]] : /^[A-Z]/.test(n) ? [[n, 1], ['k' + n, 1000]] : [[n, 1]]) others[c] ??= { src: x, id, k: k / rate, px: p * k / rate, p24: p24 > 0 ? p24 * k / rate : null, vol: v / rate };   // the futures may count it in thousands, as Hyperliquid does
  }
} catch (e) { console.log(`::warning::prices of ${HOME[x].name}: ${e.message}`); }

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
must(failed <= wallets.length / 4, `positions of ${failed} of ${wallets.length} wallets could not be read`);
// what the wallets hold does not shrink to a third within an hour; after a day it may
const held = w => Object.values(w).reduce((a, x) => a + x.p.reduce((b, p) => b + p[3], 0), 0), h0 = held(prev.w), h1 = held(W);
must(h1 > 0 && (h1 >= h0 / 3 || NOW - prev.t > 864e5), `the wallets hold $${(h1 / 1e6).toFixed(0)}M, last time $${(h0 / 1e6).toFixed(0)}M`);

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
// How much a coin traded on Binance last month, in $M a day. The conditions that need no wallets (급등, 개인 몰림, 숏 쏠림) were tested on coins from
// R.TESTED up, so those are followed whether or not the two groups hold them.
// bn.json: { v: { m: the month, c: { coin: $M a day, 0 when it was not on Binance all month }, old: the same for the month before, until every file of m is in },
//            d: the day whose ratios were read (7c), c: { coin: what crowdShift() found }, late: coins still to be read for that day }
let bn = rd('bn.json', { d: '', c: {}, late: [] });
const coin = c => !isTrad(c) && c !== 'PAXG';   // PAXG follows the gold price, so it was left out of the test
const FLOOR = R ? Math.min(...Object.values(R.TESTED)) : Infinity;
const traded = c => bn.v?.c[c] ?? bn.v?.old[c] ?? 0, tested = (min = FLOOR) => Object.keys(mkt).filter(c => traded(c) >= min);   // without those not on Hyperliquid until 6b has found out which they are
async function readVolumes() {
  const d = new Date(NOW), before = n => iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 1)).slice(0, 7), file = (c, m) => `monthly/klines/${bnSym(c)}/1d/${bnSym(c)}-1d-${m}.zip`;
  // BTC's file tells whether last month is out, which takes a few days. Until then the month before goes on, and a coin that is new here is still looked up in that one
  const out = bn.v?.m === before(1) || !!await csv(file('BTC', before(1))), m = before(out ? 1 : 2), neu = bn.v?.m !== m, days = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();
  if (neu) bn.v = { m, c: {}, old: bn.v?.c || {} };
  const v = bn.v, names = [...Object.keys(mkt).filter(coin), ...Object.keys(others)], big = () => Object.keys({ ...v.old, ...v.c }).filter(c => traded(c) >= R.TESTED.cx), had = new Set(big());
  const until = Date.now() + 9e4;   // a slow archive must not hold up the scan; the next run goes on with the rest
  const need = names.filter(c => v.c[c] == null);
  await pool(need, 16, async c => {   // some 1,600 small files when a month is over, most of them not there
    if (Date.now() > until) return;
    const f = await csv(file(c, m)), q = (f || []).filter(l => +l[0] > 0).map(l => +l[7]);
    if (!f && v.old[c] > 0 && d.getUTCDate() <= 10) return;   // it had one a month ago: probably not out yet
    v.c[c] = q.length >= days * .95 ? +(q.reduce((a, b) => a + b, 0) / days / 1e6).toPrecision(4) : 0;
  });
  if (names.every(c => v.c[c] != null)) v.old = {};
  bn.late = [...new Set([...bn.late, ...big().filter(c => !had.has(c))])];   // new among those whose ratios count: the day's are still to be read
  if (neu || need.length > 20) console.log(`Binance ${m}: volume of ${Object.keys(v.c).length} coins, ${Object.values(v.c).filter(x => x >= FLOOR).length} trade enough`);
  wr('bn.json', bn);
}
if (R) try { await readVolumes(); } catch (e) { console.log('::warning::Binance volumes: ' + e.message); }
for (const c of tested()) tracked.add(c);
const byOi = Object.entries(mkt).map(([c, m]) => [c, m.oi * m.px]).sort((a, b) => b[1] - a[1]).slice(0, 40).map(x => x[0]);
for (const c of byOi) tracked.add(c);
for (const [c, A] of Object.entries(agg)) if (A.S.ln + A.S.sn + A.L.ln + A.L.sn >= 1e5) tracked.add(c);

/* ---------- 6b. which of the coins not on Hyperliquid to follow ---------- */
// The same condition as above: enough trading on Binance's futures last month. A coin that falls short of it later stays until the last signal on it has been graded. Once a day its candles are read for the 90-day range, and the last day of
// the contract that the archive has: if the two did not trade at the same price on that day, the name stands for another coin there.
// snap/out.json: { c: { coin: { src, d: the day this was read, ok: is it the coin of the contract, hi, lo, n: as in rng.json, last: when it traded enough last } }, h: { hour: { coin: its price } } }
const dayN = Math.floor(NOW / DAY), away = rd('snap/out.json', { c: {}, h: {} }), outs = [];
async function readOthers() {
  const until = Date.now() + 6e4, L = Object.keys(others).filter(c => traded(c) >= FLOOR || away.c[c]?.last >= NOW - 8 * DAY), file = (c, d) => csv(`daily/klines/${bnSym(c)}/1d/${bnSym(c)}-1d-${iso(d * DAY)}.zip`);
  const newest = once(async () => { for (let d = dayN - 1; d > dayN - 10; d--) if (await file('BTC', d)) return d; throw new Error('no daily files'); });   // yesterday's are out around 09:20 UTC
  async function look(c, o, s) {
    const days = await HOME[o.src].bars(o.id, 90, 'd'), d = await newest(); let z = null, k = null;
    for (const t of [d, d - 1]) { z = (await file(c, t))?.find(l => +l[0] > 0)?.map(Number); if (z) { k = days.find(k => Math.round(k[0] / DAY) === t); break; } }   // Bithumb's day begins nine hours earlier
    // no file: the contract is gone. No candle of that day: it was not there yet, and the price of now has to do. On a wild day two coins can touch, so the middles of the two days have to fit as well
    const mid = k && z && Math.sqrt(k[2] * k[3] / z[2] / z[3]) * o.k, ok = !!z && (k ? k[2] * o.k * 1.1 >= z[3] && k[3] * o.k <= z[2] * 1.1 && mid > 2 / 3 && mid < 3 / 2 : Math.abs(o.px / z[4] - 1) < 1 / 3);
    return { src: o.src, d: dayN, ok, hi: Math.max(...days.map(k => k[2])) * o.k, lo: Math.min(...days.map(k => k[3])) * o.k, n: days.length, last: s?.last };
  }
  await pool(L, 4, async c => {
    const o = others[c]; let s = away.c[c];
    if (!(s?.d === dayN && s.src === o.src) && Date.now() < until) try { s = away.c[c] = await look(c, o, s); } catch { /* what was found yesterday still stands; the next run asks again */ }
    if (!s?.ok || s.src !== o.src) return;
    // the exchanges in Korea do not tell the price of 24 hours ago, and where a pair is younger than that, Binance's spot market tells its first one
    if (!o.p24 || s.n < 3) { const t = HOUR - DAY, b = (await HOME[o.src].bars(o.id, 26, 'h').catch(() => [])).filter(k => k[0] <= t).at(-1); o.p24 = b ? (b[0] === t ? b[1] : b[4]) * o.k : null; }
    if (traded(c) >= FLOOR) s.last = NOW; s.hi = n6(Math.max(s.hi, o.px)); s.lo = n6(Math.min(s.lo, o.px));
    mkt[c] = { px: o.px, p24: o.p24, vol: o.vol, out: o.src }; outs.push(c); tracked.delete(c);   // it is among those when Hyperliquid has had it before
  });
  for (const c in away.c) if (away.c[c].d < dayN - 10) delete away.c[c];
  for (const t in away.h) if (t < HOUR - 9 * DAY) delete away.h[t];
  away.h[HOUR] = Object.fromEntries(outs.map(c => [c, n6(mkt[c].px)]));
  const not = L.filter(c => away.c[c] && !away.c[c].ok); console.log(`not on Hyperliquid: ${Object.keys(others).length} names, ${L.length} trade enough on Binance's futures, ${outs.length} followed (${Object.keys(HOME).map(x => `${HOME[x].name} ${outs.filter(c => mkt[c].out === x).length}`).join(', ')})${not.length ? '; another coin of the same name, or no contract any more: ' + not.join(' ') : ''}`);
  wr('snap/out.json', away);
}
if (R) try { await readOthers(); } catch (e) { console.log('::warning::coins not on Hyperliquid: ' + e.message); }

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
const size = c => { const A = agg[c]; return A ? A.S.ln + A.S.sn + A.L.ln + A.L.sn : 0; };
const stale = [...tracked].filter(c => mkt[c] && (rng[c]?.d ?? 0) < dayN).sort((a, b) => (rng[a]?.d ?? 0) - (rng[b]?.d ?? 0) || size(b) - size(a)).slice(0, Object.keys(rng).length ? RNG_PER_RUN : tracked.size);
await pool(stale, 3, async c => {
  const k = await info({ type: 'candleSnapshot', req: { coin: c, interval: '1d', startTime: NOW - RNG_DAYS * 864e5, endTime: NOW } }, 22);
  if (!Array.isArray(k)) return;
  const mon = k.slice(-31, -1);   // the last 30 finished days
  // no candles: remember that for today with n = 0 (the page treats it as unknown) instead of asking again every run
  rng[c] = k.length ? { d: dayN, hi: n6(Math.max(...k.map(x => +x.h))), lo: n6(Math.min(...k.map(x => +x.l))), n: k.length, ...(mon.length && { v: Math.round(mon.reduce((a, x) => a + x.v * x.c, 0) / mon.length) }) } : { d: dayN, hi: n6(mkt[c].px), lo: n6(mkt[c].px), n: 0 };
});
for (const c of Object.keys(rng)) {
  if (!tracked.has(c) || !mkt[c]) { delete rng[c]; continue; }
  if (!(mkt[c].px > 0)) continue;
  rng[c].hi = Math.max(rng[c].hi, n6(mkt[c].px)); rng[c].lo = Math.min(rng[c].lo, n6(mkt[c].px));   // new extremes since the last refresh
}
wr('rng.json', rng);

/* ---------- 7c. the crowd against the top traders on Binance ---------- */
// One small file per coin and day with the long/short ratios, out around 07:30 UTC the day after. BTC's file tells whether yesterday is out; then every
// coin is read once.
// adds one coin's file to m, { hour: { g: retail accounts' long share, p: top traders' long share, d: ms off the full hour } }; false when there is no file
async function ratios(c, day, m = {}) {
  const f = await csv(`daily/metrics/${bnSym(c)}/${bnSym(c)}-metrics-${day}.zip`), share = v => +v > 0 ? +v / (1 + +v) : null;
  // create_time, symbol, open interest, its value, top traders by count, top traders by position, all accounts, taker volume. Every 5 minutes, not in order
  for (const v of f || []) {
    const t = Date.parse(v[0].replace(' ', 'T') + 'Z'); if (!(t > 0)) continue;
    const h = Math.round(t / 36e5) * 36e5, d = t > h ? t - h + 1 : h - t, p = share(v[5]), g = share(v[6]);
    if (d <= 6e5 && p && g && !(m[h]?.d <= d)) m[h] = { g, p, d };   // the reading closest to the full hour, the one before it when two are as close
  }
  return !!f;
}
async function readBinance() {
  const y = iso(NOW - DAY), t0 = Date.parse(y + 'T00:00Z'), coins = tested(R.TESTED.cx);
  const todo = bn.d === y ? bn.late.filter(c => coins.includes(c)) : [...coins];
  if (bn.d !== y) { if (!await ratios('BTC', y)) return; Object.assign(bn, { d: y, c: {} }); }
  else if (!todo.length || NOW > t0 + 1.5 * DAY) return;   // a coin that has no file by noon was delisted
  bn.late = [];
  const until = Date.now() + 9e4;
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let c; (c = todo.shift());) {
      if (Date.now() > until) { bn.late.push(c); continue; }
      const m = {}, [a, b] = await Promise.all([ratios(c, iso(t0 - DAY), m), ratios(c, y, m)]).catch(() => [true, false]);
      if (!b) { if (a) bn.late.push(c); continue; }   // nothing for either day: not on Binance
      const f = R.crowdShift(t => m[t], Array.from({ length: 24 }, (_, k) => t0 + k * 36e5));
      if (f) bn.c[c] = f.map((v, i) => i < 2 ? +v.toFixed(4) : v);
    }
  }));
  console.log(`Binance ${y}: ${coins.length} coins, crowd against top traders in ${Object.keys(bn.c).join(' ') || 'none'}, late ${bn.late.length}`);
  wr('bn.json', bn);
}
if (R) try { await readBinance(); } catch (e) { console.log('::warning::Binance archive: ' + e.message); }
// a day counts until the next one is out, and never longer than 36 hours
const bnOf = c => NOW <= Date.parse(bn.d + 'T00:00Z') + 2.5 * DAY ? bn.c[c] || null : null;
// What shorts paid on Binance's futures, for 숏 쏠림 on the coins that are not on Hyperliquid. The archive has the funding itself only once a month, but for every day, out between 08:40 and 11:10 UTC of the next one, the premium it is made of.
// By Binance's own description the rate for eight hours is P + clamp(0.01% - P, -0.05%, 0.05%), P being the average premium since the last payment, in which every reading weighs more than the one before it. Taken every four hours for all of
// them, it gave the same answer to the question of this condition as the funding that was paid on 99 of 100 days of coins (research/late_same.mjs), and a day late the condition was still right 59 times out of 100 there (late_test.mjs).
// snap/paid.json: { d: the last day that is out, c: { coin: { f: { day: [what longs paid, per year, from how many of its six payments], or null when there is no file }, oi: [day, $ of open interest at its end],
//                   r: what the row says: [when the last of three whole days ended, the average of the three, that open interest], ok: when all of it was known last } } }
const paid = rd('snap/paid.json', { d: '', c: {} }), paidOf = c => { const r = paid.c[c]?.r; return r && NOW <= r[0] + 1.5 * DAY ? r : null; };
const knew = Object.fromEntries(Object.entries(paid.c).map(([c, m]) => [c, m.ok >= NOW - DAY]));   // whether the last runs could see it, for the scorecard
async function dayPaid(c, day) {
  const f = await csv(`daily/premiumIndexKlines/${bnSym(c)}/1m/${bnSym(c)}-1m-${day}.zip`), t0 = Date.parse(day + 'T00:00Z'), a = Array.from({ length: 6 }, () => [0, 0, 0]); if (!f) return null;
  for (const l of f) { const m = (+l[0] - t0) / 6e4, p = (+l[1] + +l[4]) / 2, w = m % 240 + .5; if (!(m >= 0 && m < 1440) || !isFinite(p)) continue; const q = a[Math.floor(m / 240)]; q[0] += p * w; q[1] += w; q[2]++; }   // start, open, high, low, close
  const r = a.filter(q => q[2] >= 216).map(q => q[0] / q[1]).map(P => (P + Math.max(-5e-4, Math.min(5e-4, 1e-4 - P))) * 1095);
  return [r.length ? n6(r.reduce((x, y) => x + y, 0) / r.length) : 0, r.length];
}
async function readPaid() {
  const until = Date.now() + 6e4, ago = n => iso(NOW - n * DAY); let n = 0;
  for (let k = 1; k <= 3 && paid.d !== ago(k); k++) if (await csv(`daily/premiumIndexKlines/BTCUSDT/1m/BTCUSDT-1m-${ago(k)}.zip`)) { paid.d = ago(k); break; }   // one that is out is out for most coins
  const D0 = Date.parse(paid.d + 'T00:00Z'), day = k => iso(D0 - k * DAY);
  for (const c in paid.c) { const m = paid.c[c]; for (const d in m.f) if (d < day(3)) delete m.f[d]; if (!Object.keys(m.f).length) delete paid.c[c]; }
  const all = await pool(outs.filter(c => traded(c) >= R.TESTED.sp), 6, async c => {
    const m = paid.c[c] ??= { f: {} }, get = async k => { if (m.f[day(k)] !== undefined || Date.now() > until) return; const v = await dayPaid(c, day(k)); if (v || k || NOW > D0 + 1.5 * DAY) m.f[day(k)] = v; n++; };   // by noon every coin has its file
    await get(0); const k0 = m.f[day(0)] === undefined ? 1 : 0; for (let k = k0; k < k0 + 3; k++) await get(k);
    if (m.oi?.[0] !== day(k0) && Date.now() < until) { const v = (await csv(`daily/metrics/${bnSym(c)}/${bnSym(c)}-metrics-${day(k0)}.zip`) || []).filter(l => +l[3] >= 0).sort((a, b) => a[0] < b[0] ? -1 : 1).at(-1); if (v) m.oi = [day(k0), Math.round(+v[3])]; }
    const v = [0, 1, 2].map(k => m.f[day(k0 + k)]), w = v.reduce((a, x) => a + (x?.[1] || 0), 0); if (w >= 17 && m.oi?.[0] === day(k0)) m.r = [D0 - k0 * DAY + DAY, n6(v.reduce((a, x) => a + x[0] * x[1], 0) / w), m.oi[1]];
  }), no = all.filter(x => x === null).length;   // those that did not answer are asked again by the next run
  const on = outs.filter(c => paidOf(c)); console.log(`Binance's premium until ${paid.d}: ${n} files read${no ? `, no answer for ${no} coins` : ''}, known for ${on.length} of ${outs.length} coins, shorts paid 20% a year or more on ${on.filter(c => paidOf(c)[1] <= -.2).join(' ') || 'none'}`);
}
if (R && outs.length) try { await readPaid(); } catch (e) { console.log('::warning::premium of Binance: ' + e.message); }

/* ---------- 7d. trading on Upbit and Bithumb ---------- */
// One call gives what every coin traded there in won in the last 24 hours. The usual day is the average of the 30 whole days that ended before yesterday, so that a
// rush of yesterday does not count as usual. It comes from the daily candles, read once a day for the coins the condition was tested on. Upbit's days are those of UTC, Bithumb's begin at midnight in Seoul.
// ub.json: { t: when Upbit last answered, m: { coin: [the day it was read, won on a usual day, the same for the next day, the first hour of trading when that was yesterday or today] } }
// bt.json: the same of Bithumb, without the first hour, which 7f finds
const ub = rd('ub.json', { t: 0, m: {} }), bt = rd('bt.json', { t: 0, m: {} }), onUpbit = {}, onBithumb = {};
let krBack = false;   // one of them answers again after more than a day, or for the first time
const WON = {
  up: { name: 'Upbit', file: 'ub.json', mem: ub, on: onUpbit, off: 0, get: upGet, all: upAll },
  bit: { name: 'Bithumb', file: 'bt.json', mem: bt, on: onBithumb, off: 9 * 36e5, get: bitGet, all: bitAll } };
async function readWon(x) {
  const X = WON[x], mem = X.mem, names = tested(R.TESTED.ub).map(c => [c, c.replace(/^k(?=[A-Z])/, '')]), T = Object.fromEntries((await X.all()).map(t => [t.market, t])), today = Math.floor((NOW + X.off) / DAY), until = Date.now() + 6e4;
  // [start, won traded] of the last candles
  const candles = async (kind, name, count) => (await X.get(`candles/${kind}?market=KRW-${name}&count=${count}`)).map(k => [Date.parse(k.candle_date_time_utc + 'Z'), k.candle_acc_trade_price]);
  let L = names.map(([c, name]) => { const t = T['KRW-' + name]; return t && mkt[c].px > 0 ? { c, name, q: t.acc_trade_price_24h, won: t.trade_price * (name === c ? 1 : 1000) / mkt[c].px } : null; }).filter(o => o?.won > 0);
  if (!L.length) throw new Error('no coin found there');
  // won per dollar, going by most of the coins. Where it is far off, the same name stands for another coin
  const won = L.map(o => o.won).sort((a, b) => a - b)[L.length >> 1]; L = L.filter(o => Math.abs(o.won / won - 1) < 1 / 3);
  const m = mem.m; mem.m = Object.fromEntries(L.filter(o => m[o.c]).map(o => [o.c, m[o.c]])); if (!(mem.t >= NOW - DAY)) krBack = true; mem.t = NOW;
  await pool(L.filter(o => m[o.c]?.[0] !== today), 3, async o => {
    if (Date.now() > until) return;   // a slow exchange must not hold up the scan; the next run goes on with the rest
    const v = Object.fromEntries((await candles('days', o.name, 33)).map(([t, q]) => [(t + X.off) / DAY, q])), first = Math.min(...Object.keys(v));
    const usual = a => first < a ? n6(Array.from({ length: 30 }, (_, i) => v[a + i] || 0).reduce((p, q) => p + q, 0) / 30) : null;   // the day it was listed does not count
    mem.m[o.c] = [today, usual(today - 31), usual(today - 30), ...(x === 'up' && first >= today - 1 ? [Math.min(...(await candles('minutes/60', o.name, 48)).map(k => k[0]))] : [])];
  });
  for (const o of L) {
    const [d, a, b] = mem.m[o.c] || [], usual = d === today ? a : d === today - 1 ? b : null;
    X.on[o.c] = { v: Math.round(o.q / won), ...(usual > 0 && { x: n6(o.q / usual) }) };
  }
  console.log(`${X.name}: ${L.length} coins, usual day known for ${Object.values(X.on).filter(o => o.x).length}, ${won.toFixed(0)} won a dollar`);
  wr(X.file, mem);
}
if (R) for (const x in WON) try { await readWon(x); } catch (e) { console.log(`::warning::${WON[x].name}: ${e.message}`); }

/* ---------- 7e. trading on Binance's spot market ---------- */
// The same for the coin's USDT pair on Binance's spot market.
// bs.json: { t: when it last answered, m: { coin: [the UTC day it was read, dollars on a usual day, the same for the next day, the first hour of trading as above] } }
const bs = rd('bs.json', { t: 0, m: {} }), onSpot = {};
let bsBack = false;   // as krBack
async function readSpot() {
  const T = Object.fromEntries((await spPairs()).map(x => [x.symbol, x])), today = Math.floor(NOW / DAY), until = Date.now() + 6e4;
  // the pair has the coin's name; a coin counted in thousands is there by the piece or by the thousand. Where the price is far off, the same name stands for another coin
  const L = tested().map(c => {
    const k = /^k[A-Z]/.test(c) && c.slice(1), hit = (k ? [[k, 1000], ['1000' + k, 1]] : [[c, 1]]).find(([n, m]) => T[n + 'USDT']?.quoteVolume > 0 && Math.abs(T[n + 'USDT'].lastPrice * m / mkt[c].px - 1) < .2);
    return hit ? { c, name: hit[0] + 'USDT', v: +T[hit[0] + 'USDT'].quoteVolume } : null;
  }).filter(Boolean);
  if (!L.length) throw new Error('no coin found there');
  const m = bs.m; bs.m = Object.fromEntries(L.filter(x => m[x.c]).map(x => [x.c, m[x.c]])); bsBack = !(bs.t >= NOW - DAY); bs.t = NOW;
  await pool(L.filter(x => m[x.c]?.[0] !== today), 4, async x => {
    if (Date.now() > until) return;   // as with Upbit: the next run goes on with the rest
    const v = Object.fromEntries((await spGet(`klines?symbol=${x.name}&interval=1d&limit=33`)).map(k => [k[0] / DAY, +k[7]])), first = Math.min(...Object.keys(v));
    const usual = a => { const d = Array.from({ length: 30 }, (_, i) => v[a + i]).filter(q => q >= 0); return first < a && d.length >= 27 ? n6(d.reduce((p, q) => p + q, 0) / d.length) : null; };
    bs.m[x.c] = [today, usual(today - 31), usual(today - 30), ...(first >= today - 1 ? [Math.min(...(await spGet(`klines?symbol=${x.name}&interval=1h&limit=48`)).filter(k => +k[7] > 0).map(k => k[0]))] : [])];
  });
  for (const x of L) { const [d, a, b] = bs.m[x.c] || [], usual = d === today ? a : d === today - 1 ? b : null; onSpot[x.c] = { v: Math.round(x.v), ...(usual > 0 && { x: n6(x.v / usual) }) }; }
  console.log(`Binance spot: ${L.length} coins, usual day known for ${Object.values(onSpot).filter(o => o.x).length}, at five times it ${Object.entries(onSpot).filter(([, o]) => o.v >= 5e6 && o.x >= 5).map(([c]) => c).join(' ') || 'none'}`);
  wr('bs.json', bs);
}
if (R) try { await readSpot(); } catch (e) { console.log('::warning::Binance spot: ' + e.message); }

/* ---------- 7f. coins that are new on another exchange ---------- */
// Upbit and Binance's spot market told it above. On Bithumb and Coinbase one call tells which markets there are, and the candles that show when one began are read once for
// each coin. Nearly all were there long before, and those are never asked for again.
// nl.json: { bit: { coin: the first hour of trading, or 0 when that was days before anyone looked }, cb: { the same } }
const CB = 'https://api.exchange.coinbase.com/products', nl = rd('nl.json', {});
// gap: ms between two requests; ids: what the coin's market can be called; candles: [start, price, traded], of the last days or of the last hours. Bithumb's prices are in won
const AWAY = {
  bit: { name: 'Bithumb', gap: 40, ids: n => ['KRW-' + n], markets: async get => (await get(BIT + 'market/all')).map(x => x.market),
    candles: async (get, id, days) => (await get(`${BIT}candles/${days ? 'days' : 'minutes/60'}?market=${id}&count=${days ? 7 : 72}`)).map(k => [Date.parse(k.candle_date_time_utc + 'Z'), k.trade_price, k.candle_acc_trade_price]) },
  cb: { name: 'Coinbase', gap: 150, ids: n => [n + '-USD', n + '-USDC'], markets: async get => (await get(CB)).filter(p => p.status === 'online').map(p => p.id),
    candles: async (get, id, days) => (await get(`${CB}/${id}/candles?granularity=${days ? 86400 : 3600}`)).map(k => [k[0] * 1000, k[4], k[5]]) } };
async function readNew(x) {
  const X = AWAY[x], m = nl[x] ??= {}, until = Date.now() + 6e4; let slot = 0, asked = 0;
  const get = async url => { for (let i = 0; ; i++) { const t = Math.max(Date.now(), slot); slot = t + X.gap; await sleep(t - Date.now()); try { return await getJSON(url, {}, 15000); } catch (e) { if (i >= 2) throw e; await sleep(1500 * (i + 1)); } } };
  const bars = async (id, days) => (await X.candles(get, id, days)).filter(k => k[2] > 0).sort((a, b) => a[0] - b[0]), there = new Set(await X.markets(get));
  const L = tested(R.TESTED.nl).map(c => { const k = /^k[A-Z]/.test(c); return { c, k: k ? 1000 : 1, id: X.ids(k ? c.slice(1) : c).find(i => there.has(i)) }; }).filter(o => o.id);
  if (!L.length) throw new Error('no coin found there');
  await pool(L.filter(o => m[o.c] === undefined), 3, async o => {
    if (Date.now() > until) return;   // the next run goes on with the rest
    asked++; const d = await bars(o.id, true); if (!d.length) return;   // on the list of markets, but nothing was traded yet
    if (d[0][0] < NOW - 4 * DAY) { m[o.c] = 0; return; }
    const h = await bars(o.id), rate = x === 'bit' ? (await bars('KRW-BTC')).at(-1)[1] / mkt.BTC.px : 1, off = h.at(-1)[1] * o.k / rate / mkt[o.c].px - 1;
    console.log(`${X.name}: ${o.c} began to trade at ${new Date(h[0][0]).toISOString()}, price ${(off * 100).toFixed(1)}% from Hyperliquid's`);
    // where the price is far off, the same name stands for another coin. Prices can run away in the first hours, so that is settled after a day
    if (Math.abs(off) < 1 / 3) m[o.c] = h[0][0]; else if (NOW - h[0][0] > DAY) m[o.c] = 0;
  });
  console.log(`${X.name}: ${L.length} coins, ${asked} looked up`);
}
if (R) { for (const x in AWAY) try { await readNew(x); } catch (e) { console.log(`::warning::${AWAY[x].name}: ${e.message}`); } wr('nl.json', nl); }
// { coin: { exchange: whole hours since its first trade there } } for a day, whether or not the exchange answered this time. The exchanges have the names of BOARD in the rules
const newOn = {}, born = (x, c, first) => { const h = Math.floor((NOW - first) / 36e5); if (h >= 1 && h <= 24) (newOn[c] ??= {})[x] = h; };
for (const c in ub.m) born('up', c, ub.m[c][3]); for (const c in bs.m) born('bn', c, bs.m[c][3]); for (const x in nl) for (const c in nl[x]) born(x, c, nl[x][c]);
console.log('listed within a day: ' + (Object.entries(newOn).map(([c, o]) => c + ' ' + Object.entries(o).map(a => a.join(' ')).join(', ')).join('; ') || 'none'));

/* ---------- 7g. what Upbit and Bithumb put a mark on ---------- */
// Both tell which coins are under review there and may be taken down (투자유의), and where something is out of the ordinary: far more coins paid in than usual, a few accounts doing most of
// the trading, and so on. Neither gives the past, so nobody can say yet how a coin does after such a mark. It is shown as a fact, is no signal, and is written down here with its hours,
// so that it can be graded once there is enough of it.
// kr.json: { t: { u, b: when each of them last answered }, on: { coin: { mark: since when, 0 when it was there before anyone looked } }, log: [[coin, mark, from, to]], so and en: see 7h }
// mark: u (Upbit) or b (Bithumb), then W under review, D coins paid in, V trading, P price, G price against other countries, S few accounts, X few exchanges
const MARK = { PRICE_FLUCTUATIONS: 'P', TRADING_VOLUME_SOARING: 'V', DEPOSIT_AMOUNT_SOARING: 'D', GLOBAL_PRICE_DIFFERENCES: 'G', CONCENTRATION_OF_SMALL_ACCOUNTS: 'S', PRICE_SUDDEN_FLUCTUATION: 'P',
  TRADING_VOLUME_SUDDEN_FLUCTUATION: 'V', DEPOSIT_AMOUNT_SUDDEN_FLUCTUATION: 'D', PRICE_DIFFERENCE_HIGH: 'G', SPECIFIC_ACCOUNT_HIGH_TRANSACTION: 'S', EXCHANGE_TRADING_CONCENTRATION: 'X' };
const kr = rd('kr.json', { t: {}, on: {}, log: [] });
// all marks there are: [market, letter]
const MARKS = {
  u: { name: 'Upbit', tick: m => upGet('ticker?markets=' + m.join(',')), all: async () => { const r = (await upGet('market/all?is_details=true')).filter(x => x.market_event); if (!r.length) throw new Error('no marks in the answer'); return r.flatMap(x => [...(x.market_event.warning ? [[x.market, 'W']] : []), ...Object.entries(x.market_event.caution || {}).filter(e => e[1] === true).map(e => [x.market, MARK[e[0]]])]); } },
  b: { name: 'Bithumb', tick: bitTickers, all: async () => { const r = (await bitGet('market/all?isDetails=true')).filter(x => x.market_warning); if (!r.length) throw new Error('no marks in the answer'); const w = await bitGet('market/virtual_asset_warning'); return [...r.filter(x => x.market_warning !== 'NONE').map(x => [x.market, 'W']), ...w.map(x => [x.market, MARK[x.warning_type]])]; } } };
async function readMarks(x) {
  const X = MARKS[x], got = {}, now = {}, unsure = new Set(); for (const [m, k] of await X.all()) if (k && /^KRW-/.test(m)) (got[m] ??= new Set()).add(k);
  // the same name can stand for another coin, so the prices have to fit
  const L = Object.keys(got).map(m => { const n = m.slice(4), c = [n, 'k' + n].find(q => mkt[q]?.px > 0); return c && { m, c, k: c === n ? 1 : 1000 }; }).filter(Boolean);
  if (L.length) {
    const P = Object.fromEntries((await X.tick(['KRW-BTC', ...L.map(o => o.m).filter(m => m !== 'KRW-BTC')])).map(t => [t.market, t.trade_price])), won = P['KRW-BTC'] / mkt.BTC.px; if (!(won > 0)) throw new Error('no price of BTC');
    for (const o of L) { const r = P[o.m] * o.k / won / mkt[o.c].px; if (!(r > 0) && kr.on[o.c]) unsure.add(o.c); else if (r > 2 / 3 && r < 3 / 2) now[o.c] = got[o.m]; }
  }
  const since = NOW - (kr.t[x] || 0) <= 6 * 36e5 ? NOW : 0;   // after a longer silence nobody knows when a mark was set; one that is gone was last seen before it
  for (const c in kr.on) { if (unsure.has(c) || !mkt[c]) continue; for (const k in kr.on[c]) if (k[0] === x && !now[c]?.has(k[1])) { kr.log.push([c, k, kr.on[c][k], since || kr.t[x]]); delete kr.on[c][k]; } if (!Object.keys(kr.on[c]).length) delete kr.on[c]; }
  for (const c in now) for (const k of now[c]) (kr.on[c] ??= {})[x + k] ??= since;
  kr.t[x] = NOW; console.log(`${X.name}: marks on ${Object.keys(got).length} markets, ${Object.keys(now).length} of our coins: ${Object.keys(now).map(c => c + ' ' + [...now[c]].join('')).join(', ') || 'none'}`);
}
for (const x in MARKS) try { await readMarks(x); } catch (e) { console.log(`::warning::marks of ${MARKS[x].name}: ${e.message}`); }
kr.log = kr.log.filter(r => r[3] >= NOW - 400 * DAY);

/* ---------- 7h. what Bithumb is going to list, and what it is going to take off ---------- */
// Bithumb gives its last 20 notices to programs as well, and the title of one about a new market tells when the trading begins: 디아(DIA) 원화 마켓 추가 (거래 오픈 오후 7시 예정). It comes two to five hours
// ahead, so the coin can be named before 새 상장 is on. Upbit has no such list. Before the first trade there is no price that could tell another coin of the same name, so the page links to the notice.
// kr.so: { coin: [when the notice came out, when the trading is to begin (0 when the title does not tell), the number of the notice] }, kept for 400 days: nobody else keeps when something was announced
kr.so ??= {};
// kr.en: { name there: [when the notice came out, its number, 1 once its price was seen to be that of our coin, when it was gone from there] }: Bithumb is going to end the trading of it. The title does not say
// when, the notice does. Kept as long, for every coin, so that what came of it can be looked at later. INIT had been announced before anybody here looked
kr.en ??= { INIT: [Date.UTC(2026, 11, 24, 7), 1656396, 0, 0] };
const bare = c => c.replace(/^k(?=[A-Z])/, '');
// The hour in what follows 마켓 추가: that of the coin where coins are named there, else the one for all of them. An hour without a day is the next one after the notice came out
function opens(rest, n, names, t) {
  const has = (p, q) => new RegExp(`(^|[^A-Z0-9])${q}([^A-Z0-9]|$)`).test(p), P = rest.split(/[,·]/).filter(p => /오[전후]\s*\d/.test(p)), p = P.find(p => has(p, n)) || P.find(p => !names.some(q => has(p, q)));
  const m = p?.match(/(?:(?<![\d.])(?:20\d\d\s*[.년/]\s*)?(\d{1,2})\s*[/.월]\s*(\d{1,2})(?!\d)[^오]*)?(오전|오후)\s*(\d{1,2})(?:\s*시(?:\s*(\d{1,2})\s*분)?|:(\d{2}))/); if (!m) return 0;
  const k = new Date(t + 9 * 36e5), at = y => Date.UTC(y, m[1] ? m[1] - 1 : k.getUTCMonth(), m[2] || k.getUTCDate(), m[4] % 12 + (m[3] === '오후' ? 12 : 0) - 9, +(m[5] || m[6] || 0)), y = k.getUTCFullYear(), d = at(y);
  return !m[1] ? d < t ? d + DAY : d : d < t - 180 * DAY ? at(y + 1) : d;
}
// The coins whose end a title tells: 사이버(CYBER) 거래유의종목 지정 해제 및 이니시아(INIT) 거래지원 종료. What is said of a coin is the first thing after its name that is more than another name. [name, called off]
function endings(title) {
  const P = title.split(/\(([A-Z0-9]+)\)/), out = [];   // text, name, text, name, text
  for (let i = 1; i < P.length; i += 2) { let j = i + 1; while (j < P.length - 1 && !/지정|해제|연장|종료|재개|중[단지]/.test(P[j])) j += 2; if (/거래\s*지원\s*종료/.test(P[j]) && !/^\s*마켓/.test(P[i + 1])) out.push([P[i], /취소|철회|효력\s*정지|가처분/.test(P[j])]); }
  return out;
}
async function readNotices() {
  const mine = Object.fromEntries(tested(R.TESTED.nl).map(c => [bare(c), c])), all = await bitGet('notices?count=20'); if (!all.length) throw new Error('no notices in the answer');
  for (const n of all.reverse()) {   // the newest last, so that it stays
    const id = +/\/notice\/(\d+)$/.exec(n.pc_url)?.[1], t = Date.parse(String(n.published_at).replace(' ', 'T') + '+09:00'); if (!id || !(t > 0)) continue;
    if (n.categories?.includes('거래지원종료')) for (const [s, off] of endings(n.title)) { if (off) delete kr.en[s]; else if (kr.en[s]?.[1] !== id) kr.en[s] = [t, id, kr.en[s]?.[2] || 0, 0]; }
    const [, names, rest] = n.categories?.includes('마켓 추가') && /^(.+?)원화\s*마켓\s*추가(.*)$/.exec(n.title) || []; if (!names) continue;
    const S = [...names.matchAll(/\(([A-Z0-9]+)\)/g)].map(m => m[1]); for (const s of S) { delete kr.en[s]; if (!mine[s]) continue; if (/취소|철회/.test(rest)) delete kr.so[mine[s]]; else kr.so[mine[s]] = [t, opens(rest, s, S, t), id]; }
  }
}
if (R) try { await readNotices(); } catch (e) { console.log('::warning::notices of Bithumb: ' + e.message); }
// Is the coin still there, and is it ours? Its price tells. Once it fitted that is settled: with the end in sight it can run far away from the price elsewhere
if (bt.t === NOW) {
  const T = Object.fromEntries((await bitAll()).map(t => [t.market.slice(4), t.trade_price])), won = T.BTC / mkt.BTC.px;   // 7d has asked for them already
  for (const n in kr.en) kr.en[n][3] = n in T ? 0 : kr.en[n][3] || NOW;
  for (const c of [...tracked, ...outs]) { const n = bare(c), r = T[n] * (n === c ? 1 : 1000) / won / mkt[c]?.px; if (kr.en[n] && r > 2 / 3 && r < 3 / 2) kr.en[n][2] = 1; }
}
for (const k of ['so', 'en']) kr[k] = Object.fromEntries(Object.entries(kr[k]).filter(([, s]) => s[0] >= NOW - 400 * DAY)); wr('kr.json', kr);
// what a row says: [when it begins, the notice], until the first hour of trading is over and 새 상장 takes its place. A start that was put off is in the title soon; three hours after it nothing is told any more
const soonOf = c => { const s = kr.so[c], f = nl.bit?.[c]; return s && (f === undefined || f > 0 && NOW - f < 36e5) && NOW < (s[1] || s[0] + 36 * 36e5) + 3 * 36e5 ? [s[1], s[2]] : null; };
console.log('about to be listed on Bithumb: ' + ([...tracked, ...outs].filter(c => soonOf(c)).map(c => c + ' ' + (soonOf(c)[0] ? new Date(soonOf(c)[0]).toISOString() : 'no hour')).join(', ') || 'none'));
// what a row says: [when the notice came out, its number], until the coin is gone from there. That takes about a month; what is still there long after was not taken off or came back
const endOf = c => { const e = kr.en[bare(c)]; return e?.[2] && !e[3] && NOW - e[0] < 100 * DAY ? [e[0], e[1]] : null; };
console.log('about to end on Bithumb: ' + ([...tracked, ...outs].filter(c => endOf(c)).join(', ') || 'none') + '; of all coins there: ' + (Object.keys(kr.en).filter(n => !kr.en[n][3]).join(', ') || 'none'));
// what a row says: only marks of an exchange that answered within the last hours
const marksOf = c => { const m = Object.entries(kr.on[c] || {}).filter(([k]) => NOW - kr.t[k[0]] <= 6 * 36e5); return m.length ? Object.fromEntries(m) : null; };

/* ---------- 8. history, latest holders, movers, index ---------- */
// S_hq / L_hq: shorts covered by the same wallet's spot; S_d1 / L_d1: same-wallet change since the previous run
const COLS = ['t', 'px', 'oi', 'f', 'S_lc', 'S_sc', 'S_ln', 'S_sn', 'S_net', 'S_le', 'S_se', 'L_lc', 'L_sc', 'L_ln', 'L_sn', 'L_net', 'L_le', 'L_se', 'spotQ', 'S_hq', 'L_hq', 'L_spotQ', 'S_d1', 'L_d1'];
const at = (rows, t) => { let best = null; for (const r of rows) if (r[0] < HOUR && Math.abs(r[0] - t) <= Math.max(36e5, (HOUR - t) / 8) && (!best || Math.abs(r[0] - t) < Math.abs(best[0] - t))) best = r; return best; };
const pick = r => r ? { t: r[0], px: r[1], oi: r[2], S_net: r[8], L_net: r[15], spotQ: r[18] } : null;
// price three days ago and the average funding since then (per year)
const three = rows => { const b = at(rows, HOUR - 3 * DAY), v = rows.filter(r => r[0] > HOUR - 3 * DAY && r[3] != null); return b && v.length >= 24 ? { px: b[1], f: n6(v.reduce((a, r) => a + r[3], 0) / v.length * 8760) } : null; };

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

// what a row says besides the market and the wallets: everything the conditions need
const extra = c => ({ cx: bnOf(c), ub: onUpbit[c] || null, bt: onBithumb[c] || null, bs: onSpot[c] || null, nl: newOn[c] || null, kr: marksOf(c), so: soonOf(c), en: endOf(c), bv: traded(c) || null });
const index = [], hist = {};
for (const c of tracked) {
  const m = mkt[c]; if (!(m?.px > 0)) continue;   // a price of zero would stay in the history and in the scorecard for good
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
    fw, av: rng[c]?.v ?? Math.round(m.vol), r90: rng[c] ? [rng[c].hi, rng[c].lo, rng[c].n] : null, d3: three(h.rows), ...extra(c),
    first: h.rows[0][0], a6: pick(at(h.rows, HOUR - 6 * 36e5)), a1: pick(at(h.rows, HOUR - 864e5)), a7: pick(at(h.rows, HOUR - 7 * 864e5)) });
}
index.sort((a, b) => (b.S[2] + b.S[3]) - (a.S[2] + a.S[3]));
// those not on Hyperliquid; out: where the price is from. d3 and oi are for 숏 쏠림 alone: what shorts paid on Binance's futures in the three whole days until d3.t, and the open interest at that moment (7c). The price of three days ago is the one
// that was written down here, or, while the coin has been followed for less than that, the one in the exchange's candles
const then = {}; if (R) await pool(outs.filter(c => paidOf(c)), 4, async c => {
  const t = HOUR - 3 * DAY, b = at(Object.keys(away.h).filter(h => away.h[h][c] > 0).map(h => [+h, away.h[h][c]]), t), o = others[c]; if (b) { then[c] = b[1]; return; }
  const k = (await HOME[o.src].bars(o.id, 74, 'h')).filter(k => k[0] <= t).at(-1); if (k) then[c] = (k[0] === t ? k[1] : k[4]) * o.k;
});
const short = c => { const r = then[c] > 0 && paidOf(c); if (!r) return null; paid.c[c].ok = NOW; return { d3: { px: n6(then[c]), f: r[1], t: r[0] }, oi: n6(r[2] / mkt[c].px) }; };
const out = outs.map(c => { const m = mkt[c], s = away.c[c]; return { c, k: key(c), px: n6(m.px), p24: n6(m.p24), vol: Math.round(m.vol), r90: [s.hi, s.lo, s.n], ...short(c), ...extra(c), out: m.out }; });
if (R) wr('snap/paid.json', paid);
const here = new Set(index.map(x => x.c)); for (const t of Object.keys(away.h).sort((a, b) => a - b)) for (const c in away.h[t]) if (!here.has(c)) (hist[c] ??= []).push([+t, away.h[t][c]]);
wr('index.json', { ver: 2, t: NOW, wl: listed, first: last?.first || NOW, runs: (last?.runs || 0) + 1, nS: group('S'), nL: group('L'), mm: mmCount, failed, cols: COLS, coins: index, out });
console.log(`wrote ${index.length} coins and ${out.length} that are not on Hyperliquid`);

/* ---------- 9. scorecard ---------- */
// Logs a signal when it first shows on a coin, then how the coin did 24 h, 3 days and 7 days later next to the middle
// (median) one of the other coins on the list. The median, because a few coins that shoot up pull the average above most of the list.
// score.json: { v, t, live, ev: [{ t, c, k: key from keysOf(), y: the conditions that were on, hi: was the price in the upper third of its 90-day range (neither for 매집),
//               px, r24, r72, r168: [coin, middle], now: [coin, middle], o: 1 when the coin was not on Hyperliquid }],
//               on: { coin|key: [since when, 0 when nobody saw it come on, when it was on last] }, of the last 24 hours }
const RULES = 9;   // raise it when the signal rules change, and say below what happens to the events of the old ones
const AFTER = [24, 72, 168], QUIET = 24 * 36e5, SCORE_KEEP = 365 * DAY;
function scorecard() {
  const old = rd('score.json', null), S = old || { live: NOW, ev: [] }, on = rd('snap/on.json', {});
  // 7 (2027-01-01): 새 상장 became a signal of its own, on four exchanges. Until then only Upbit counted, next to another signal, and that had not come up yet. A rush on Bithumb
  // counts like one on Upbit. The other signals are the same. 둘 이상 겹침 had to wait four days on a coin that was new here even when 숏 쏠림 had no part in it, and coins come here because
  // trading on them has jumped, so the strongest cases went missing. Each of them is in the log under one of its conditions, with what was on at that moment: they are added from there
  const twice = (y = []) => y.filter(k => k !== 'sp').length > 1;
  const fill = () => { for (const e of [...S.ev]) if (e.k !== 'A' && twice(e.y) && !S.ev.some(q => q.k === 'two' && q.c === e.c && Math.abs(q.t - e.t) <= QUIET)) S.ev.push({ ...e, k: 'two' }); };
  if (old && !(old.v >= 7)) fill();
  // 8 (2027-01-01): 숏 쏠림 asks the shorts for 20% a year, until then it was 10% (fund_strength_test.mjs). What came up with less than that goes out of the log, told by the funding in the stored rows and not by what came
  // of it. A coin is new again when it gets to 20%, also if it was on with less today. 둘 이상 겹침 goes too when it was not two without it; if another condition made it two later on, it is added from there, and if
  // not, nobody knows since when it is on should it be on now
  const since = {}, unsure = new Set(), lost = {};
  if (old && !(old.v >= 8)) {
    const paid = (c, t) => { const v = (hist[c] || []).filter(r => r[0] > t - 3 * DAY && r[0] <= t && r[3] != null); return v.length >= 24 ? v.reduce((a, r) => a + r[3], 0) / v.length * 8760 : null; };
    S.ev = S.ev.flatMap(e => {
      const f = e.y?.includes('sp') ? paid(e.c, Math.floor(e.t / 36e5) * 36e5) : null; if (f == null || f <= -.2) return [e];
      let y = e.y.filter(k => k !== 'sp'); if (!y.some(k => k === 'up' || k === 'cx')) y = y.filter(k => k !== 'bs');   // the rush on Binance's spot market only counts next to these
      if (e.k === 'two' && y.length < 2) lost[e.c] = e.t;
      return e.k === 'sp' || (e.k === 'two' && y.length < 2) ? [] : [{ ...e, y }];
    });
    fill();
    for (const c in lost) { const id = c + '|two', t = S.ev.reduce((a, e) => e.k === 'two' && e.c === c && e.t > lost[c] ? Math.max(a, e.t) : a, 0); if (!on[id]) continue; if (t) since[id] = t; else { delete on[id]; unsure.add(id); } }
    for (const id in on) if (id.endsWith('|sp')) {
      const c = id.slice(0, -3), rows = (hist[c] || []).filter(r => r[0] < HOUR); let first = 0, last = 0;
      for (const r of rows) {
        const t = r[0], b = rows.reduce((a, q) => Math.abs(q[0] - t + 3 * DAY) < Math.abs((a?.[0] ?? 0) - t + 3 * DAY) ? q : a, null), f = paid(c, t);
        if (b && Math.abs(b[0] - t + 3 * DAY) <= 9 * 36e5 && f != null && f <= -.2 && Math.abs(r[1] / b[1] - 1) <= .05 && r[2] * r[1] >= 5e6) { if (t - last > QUIET) first = t; last = t; }
      }
      if (NOW - last <= QUIET) { on[id] = last; since[id] = first - rows[0][0] > 4 * DAY ? first : 0; } else delete on[id];
    }
  }
  // 9 (2027-01-01): 숏 쏠림 on coins that are not on Hyperliquid too, by what shorts paid on Binance's futures until the last midnight that is out (late_test.mjs). Nothing in the log changes: none of it could come up there before
  S.v = RULES;
  // When nobody was watching (the first run, a day without runs, or without an answer from Upbit, Bithumb or Binance's spot market for what they are part of, a signal that looks
  // back three or seven days on a coin that is new here, 숏 쏠림 on a coin whose funding was not known here within the last day), a signal that is on began at an unknown time, so it is noted but not logged
  const LOOKS = { A: 8, sp: 4 }, part = (k, s) => k === 'two' && !twice(s.down.map(r => r[1])) ? 'sp' : k, looks = (k, s) => LOOKS[part(k, s)] || 0;   // part: 둘 이상 겹침 that is two only because of 숏 쏠림 began when that did
  // A coin that is not on Hyperliquid comes here when its name is found somewhere, or again after its price could not be read for a day. Only 새 상장 tells by itself since when it is on
  const unseen = (x, k) => x.out && !hist[x.c].some(r => r[0] < HOUR && r[0] >= HOUR - QUIET) && !(k === 'nl' && Object.values(x.nl).some(h => h >= 1 && h <= 3));
  const watched = (x, k, s) => old && NOW - old.t <= QUIET && !(krBack && (k === 'ub' || k === 'two')) && !(bsBack && k === 'two') && !(NOW - x.first < looks(k, s) * DAY) && !unseen(x, k) && !(x.out && part(k, s) === 'sp' && !knew[x.c]);

  // a signal that stays on, or flickers, counts once: it is new only after a day without it
  let added = 0;
  for (const x of [...index, ...out]) {
    if (!R.listed(x)) continue;
    const s = R.sigs(x, R.optsOf(x));
    for (const k of R.keysOf(s)) {
      const id = `${x.c}|${k}`;
      if (!(on[id] >= NOW - QUIET)) { const sure = watched(x, k, s) && !unsure.has(id); since[id] = sure ? NOW : 0; if (sure) { S.ev.push({ t: NOW, c: x.c, k, ...(k !== 'A' && { y: s.down.map(r => r[1]), hi: s.high }), px: x.px, ...(x.out && { o: 1 }) }); added++; } }
      on[id] = NOW;
    }
  }
  for (const id in on) if (!(on[id] >= NOW - QUIET)) delete on[id];
  // for the page: how long each of them has been on, or when it went off. This is kept since version 7; what was on before then began with its last entry in the log
  const was = S.on || {}; S.on = Object.fromEntries(Object.keys(on).map(id => [id, [since[id] ?? was[id]?.[0] ?? S.ev.reduce((a, e) => `${e.c}|${e.k}` === id ? Math.max(a, e.t) : a, 0), on[id]]]));

  // results
  const row = (c, t) => { let b = null, d = 3 * 36e5 + 1; for (const r of hist[c] || []) { const e = Math.abs(r[0] - t); if (e < d) { d = e; b = r; } } return b; };   // closest run, at most 3 h away
  const wide = new Set(tested()), counts = (c, r) => wide.has(c) || r[6] + r[7] >= 1e6 || r[13] + r[14] >= 1e6, memo = {};
  // the middle of the other coins: with the coin itself among them, a random pick would come out right a little less than half of the time. As on the past data, a coin of Hyperliquid is held against the others there, and one that is
  // not there (o) against all coins
  const middle = (t0, t1, me, o) => {
    const all = memo[`${t0}|${t1}|${isTrad(me)}|${o}`] ??= Object.keys(hist).filter(c => isTrad(c) === isTrad(me) && (o || !mkt[c]?.out)).map(c => { const a = row(c, t0), b = row(c, t1); return a && b && counts(c, a) && a[1] > 0 ? [c, b[1] / a[1] - 1] : null; }).filter(Boolean).sort((p, q) => p[1] - q[1]);
    const v = all.filter(x => x[0] !== me).map(x => x[1]);
    return v.length < 5 ? null : (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2;
  };
  const perf = (e, t1) => { const b = row(e.c, t1), m = middle(Math.floor(e.t / 36e5) * 36e5, t1, e.c, e.o); return b && m != null && e.px > 0 ? [+(b[1] / e.px - 1).toFixed(4), +m.toFixed(4)] : null; };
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
  S.ev = S.ev.filter(e => e.t >= NOW - SCORE_KEEP);
  S.t = NOW;
  wr('snap/on.json', on);
  wr('score.json', S);
  console.log(`scorecard: ${added} new, ${S.ev.length} logged, ${S.ev.filter(e => e.r168 !== undefined).length} finished`);
}
// the scan above is already saved; a broken scorecard must not take it down, but it should show up in the run
if (R) try { scorecard(); } catch (e) { console.log('::warning::scorecard skipped: ' + e.message); }
