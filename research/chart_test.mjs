// Do the indicators people read on a chart tell of a top or of a bottom? RSI, divergence, Bollinger bands, 이격도, MACD, stochastic, golden and death cross, long wicks, and coins that have just crashed.
//   BITHUMB=<bt-0.bin,...> LISTINGS=research/listings.json PAGE=research/rules_next.txt UPBIT=<..> SPOT=<..> UP=none SP=none ALSO=./upbit_test.mjs THEN=./spot_test.mjs LAST=./chart_test.mjs
//   CH=check,pick SPLIT=2025-07-01 node research/backtest.mjs <hist.bin> none
//
// WRITTEN DOWN BEFORE ANY OF IT WAS COUNTED (2027-01-01)
//
// Why: the user wants to judge 매집 and 고점, and these are what most people judge them by. So far only returns, volume, open interest, funding, positions and net buying had been graded, not the indicators themselves. Known from
// before: coins up 15% in a day fall behind (the site's 급등), and `deep flush 24h` (down 10% with open interest down 15%) was not followed by a rebound in 2023 and 2024.
//
// 1. Daily candles that close at 00:00 UTC (09:00 in Korea), as Binance, Upbit and TradingView draw them, from the hourly table of Binance's perpetuals. The usual settings: RSI 14 (Wilder), Bollinger 20 days and 2 deviations,
//    MACD 12/26/9, slow stochastic 14/3/3, and RSI 14 on 4-hour candles too. A coin needs 60 days of candles (200 for the 200-day line). A condition is looked at when its candle closes, bought or sold at that close,
//    and counts when it is new (not on for 24 hours before). Crashes are looked at every hour, like 급등.
//    고점: says "falls behind", judged after 3 days. Each with three strengths:
//      RSI high            daily RSI 70, 75, 80 or more                              RSI 4h high      70, 80, 85 or more on 4-hour candles
//      bearish divergence  the close is the highest of 30 days, the RSI 3, 6, 10 points lower than at the highest close 5 to 30 days before, which had 60 or more
//      Bollinger above     the close 2, 2.5, 3 deviations above the 20-day mean      Bollinger back down   yesterday there, today below 2
//      far above MA20      the close 20, 35, 50% above the 20-day mean (이격도)      MACD dead cross       from 0, 2, 5% of the price above zero
//      stochastic down     %K falls below %D from 80, 85, 90 or more                 death cross           the 5-day mean falls below the 20-day, 20 below 60, 50 below 200
//      upper wick          the day's high is the highest of 30 days, range 10, 15, 20% or more, the close in the lower 40% of it, twice the usual volume
//    매집 or bottom: says "gets ahead", judged after 7 days. The same ten the other way round (RSI 30, 25, 20 and 30, 20, 15 on 4 hours; 이격도 15, 25, 35% below), and
//      crash 24h           down 15, 20, 25% or more in 24 hours                      flush 24h             down 10% or more in 24 hours while open interest fell by 10, 15, 25% or more
// 2. First 2023-01 to 2025-06. From each of the 22 families the strength with the highest z against its twins (the 12 listed coins closest in volatility, 24 h and 7 day return) at its horizon goes on, if it came up at least 50 times,
//    that z is at least 1.64, it is right more than half of the time at every horizon against twins and against the 20 coins of similar volatility (peers), and so are the strengths next to it at its horizon.
// 3. What goes on, the five with the highest z at most, is tried once on 2025-07 to 2026-11. It holds up with at least 30 cases, right against its twins at its horizon with z >= 1.96, 2.24, 2.39, 2.50 or 2.58 when one to five go on,
//    and more than half of the time at the two other horizons.
// 4. On the site: what says "ahead" if over all years it is right at least 53% of the time against peers at its horizon with z >= 2. What says "behind" if that holds while none of the site's five conditions is on, and more than half
//    of the time since July 2025. Counted again with other code first.
// 5. If nothing holds up, nothing changes on the site but the record. All years of the usual strength of each family go on the page, whatever comes of them. December 2026 is not in the table and stays closed.
//
// PICKED (run 53107506573, months before July 2025; all 66 conditions found again with other code, 8 of them with one to three cases more or less of 236,023, all 198 lines of numbers equal to a tenth of a percent):
//   RSI 4h high 1 (70 or more; 53.0% of 9,361 behind their twins after 3 days, z 5.8), far above MA20 1 (20% or more; 52.8% of 3,017, z 3.1), Bollinger above 3 (3 deviations; 55.1% of 1,042, z 3.0),
//   Bollinger back down 1 (51.7% of 5,587, z 2.5), upper wick 2 (range 15% or more; 54.3% of 814, z 2.3). RSI high 1 came sixth (51.8% of 2,760, z 1.7), so it stays out. Nothing that says "ahead" goes on: none of the twelve
//   came to z 1.64 (the best, a daily RSI of 20 or less, 56.4% of only 94, z 1.2). RSI 30 or less was ahead 49.3% of 2,201 times after 7 days, a fall of 15% in a day 49.0% of 4,375. Divergence, MACD and the crosses say nothing either way.
//
// RESULT (run 53108156825, July 2025 to November 2026 opened once for these five; z 2.58 asked; results/38): two held up. RSI 4h high 1, 54.5% of 4,650 behind their twins after 3 days, z 5.8, and upper wick 2, 59.8% of 570, z 4.3. Not so
//   Bollinger above 3 (54.1%, z 2.2), Bollinger back down 1 (52.3%, z 2.3) and far above MA20 1 (51.6%). By rule 4 both would go on the site. The RSI does not: with none of the five conditions on it was right 52.4% of 10,582 times against the
//   list, less than anything the page shows, and it is on about ten times a day; next to a condition it adds nothing (chart_site.mjs). The wick does not either: on the coins that the page has it failed (chart_site.mjs, here_cut.mjs).
import fs from 'node:fs';
import { read as readBithumb } from './bithumb_test.mjs';

export default function (ctx) {
  const { T0, N, H, HZ, syms, D, grade, row, events, collect, seen, spot, split, SPLIT, I0, ratio, fill } = ctx, PARTS = (process.env.CH || 'check').split(','), pc = (v, d = 1) => (v * 100).toFixed(d) + '%', day = i => new Date(T0 + i * H).toISOString().slice(0, 10);
  if ((T0 / H) % 24) throw new Error('the table does not begin at midnight'); const S = syms.length, K = Math.floor((N - 1) / 24) + 1, Q = Math.floor((N - 1) / 4) + 1;
  const born = D.px.map(p => { let i = 0; while (i < N && !(p[i] > 0)) i++; return i; });
  const nan = n => new Float64Array(n).fill(NaN), mean = (a, k, n) => { let t = 0; for (let j = k - n + 1; j <= k; j++) t += a[j]; return t / n; };
  const wilder = (c, n) => { const o = nan(c.length); let u = 0, d = 0, k0 = -1, m = 0; for (let k = 1; k < c.length; k++) { const x = c[k] - c[k - 1]; if (x !== x) continue; if (k0 < 0) k0 = k; m++; if (m <= n) { u += Math.max(x, 0) / n; d += Math.max(-x, 0) / n; } else { u = (u * (n - 1) + Math.max(x, 0)) / n; d = (d * (n - 1) + Math.max(-x, 0)) / n; } if (m >= n) o[k] = u + d ? 100 * u / (u + d) : 50; } return o; };
  const ema = (a, n) => { const o = nan(a.length); let e = NaN; for (let k = 0; k < a.length; k++) { if (a[k] !== a[k]) continue; e = e === e ? e + (a[k] - e) * 2 / (n + 1) : a[k]; o[k] = e; } return o; };
  // the candles and indicators of each coin: day k closes in row 24k
  const X = syms.map((_, s) => {
    const px = D.px[s], f = fill[s], hi = D.hi[s], lo = D.lo[s], qv = D.qv[s], b = Math.ceil(born[s] / 24), c = nan(K), h = nan(K), l = nan(K), v = nan(K); if (!(b < K)) return null;
    for (let k = b; k < K; k++) { c[k] = f[k * 24]; if (k === b) continue; let a = -Infinity, z = Infinity, q = 0; for (let i = k * 24 - 23; i <= k * 24; i++) { if (hi[i] > a) a = hi[i]; if (lo[i] > 0 && lo[i] < z) z = lo[i]; if (qv[i] > 0) q += qv[i]; } h[k] = Math.max(a, c[k], c[k - 1]); l[k] = Math.min(z, c[k], c[k - 1]); v[k] = q; }
    const c4 = nan(Q); for (let k = Math.ceil(born[s] / 4); k < Q; k++) c4[k] = f[k * 4]; const ma = n => { const o = nan(K); for (let k = b + n - 1; k < K; k++) o[k] = mean(c, k, n); return o; };
    const m20 = ma(20), z = nan(K); for (let k = b + 19; k < K; k++) { let t = 0; for (let j = k - 19; j <= k; j++) t += (c[j] - m20[k]) ** 2; z[k] = (c[k] - m20[k]) / Math.sqrt(t / 20); }
    const e12 = ema(c, 12), e26 = ema(c, 26), macd = e12.map((x, k) => x - e26[k]), sig = ema(macd, 9), fast = nan(K), sk = nan(K), sd = nan(K);
    for (let k = b + 14; k < K; k++) { let a = -Infinity, y = Infinity; for (let j = k - 13; j <= k; j++) { a = Math.max(a, h[j]); y = Math.min(y, l[j]); } fast[k] = a > y ? (c[k] - y) / (a - y) * 100 : 50; if (k >= b + 16) sk[k] = mean(fast, k, 3); if (k >= b + 18) sd[k] = mean(sk, k, 3); }
    const top = nan(K), low = nan(K), was = nan(K), is = nan(K); for (let k = b + 31; k < K; k++) { let a = k - 5, y = k - 5; for (let j = k - 30; j <= k - 5; j++) { if (c[j] > c[a]) a = j; if (c[j] < c[y]) y = j; } let t = true, u = true; for (let j = k - 4; j < k; j++) { if (c[j] >= c[k]) t = false; if (c[j] <= c[k]) u = false; } top[k] = t && c[k] > c[a] ? a : NaN; low[k] = u && c[k] < c[y] ? y : NaN; }   // the highest and the lowest close 5 to 30 days before, where today's is beyond it
    for (let k = b + 30; k < K; k++) { let a = -Infinity, y = Infinity, t = 0; for (let j = k - 29; j <= k; j++) { a = Math.max(a, h[j]); y = Math.min(y, l[j]); } for (let j = k - 20; j < k; j++) t += v[j] / 20; const r = (h[k] - c[k]) / (h[k] - l[k]), big = v[k] >= 2 * t; was[k] = big && h[k] === a && r >= .6 ? h[k] / l[k] - 1 : NaN; is[k] = big && l[k] === y && r <= .4 ? h[k] / l[k] - 1 : NaN; }   // range of a day with a long wick
    return { b, c, rsi: wilder(c, 14), r4: wilder(c4, 14), z, far: c.map((x, k) => x / m20[k] - 1), macd: macd.map((x, k) => x / c[k]), sig: sig.map((x, k) => x / c[k]), sk, sd, top, low, was, is, m: { 5: ma(5), 20: m20, 50: ma(50), 60: ma(60), 200: ma(200) } };
  });
  const daily = (need, f) => (s, i) => { if (i % 24) return false; const x = X[s], k = i / 24; return !!x && k - x.b >= need && f(x, k); }, four = f => (s, i) => i % 4 === 0 && !!X[s] && i / 24 - X[s].b >= 60 && f(X[s], i / 4);
  const cross = (x, k, a, b, up) => up ? x.m[a][k - 1] <= x.m[b][k - 1] && x.m[a][k] > x.m[b][k] : x.m[a][k - 1] >= x.m[b][k - 1] && x.m[a][k] < x.m[b][k], oi = (s, i) => D.oi[s][i] / D.oi[s][i - 24] - 1, r24 = (s, i) => ratio(fill[s], i, 24);
  const MA = [[5, 20], [20, 60], [50, 200]], FAM = {   // name: [direction, judged after, the three strengths, the condition at strength t (a number, or a pair of means)]
    'RSI high': [-1, 72, [70, 75, 80], t => daily(60, (x, k) => x.rsi[k] >= t)], 'RSI 4h high': [-1, 72, [70, 80, 85], t => four((x, k) => x.r4[k] >= t)],
    'bearish divergence': [-1, 72, [3, 6, 10], t => daily(60, (x, k) => x.top[k] >= 0 && x.rsi[x.top[k]] >= 60 && x.rsi[k] <= x.rsi[x.top[k]] - t)],
    'Bollinger above': [-1, 72, [2, 2.5, 3], t => daily(60, (x, k) => x.z[k] >= t)], 'Bollinger back down': [-1, 72, [2, 2.5, 3], t => daily(60, (x, k) => x.z[k - 1] >= t && x.z[k] < 2)],
    'far above MA20': [-1, 72, [.2, .35, .5], t => daily(60, (x, k) => x.far[k] >= t)], 'MACD dead cross': [-1, 72, [0, .02, .05], t => daily(60, (x, k) => x.macd[k - 1] >= x.sig[k - 1] && x.macd[k] < x.sig[k] && x.macd[k] >= t)],
    'stochastic down': [-1, 72, [80, 85, 90], t => daily(60, (x, k) => x.sk[k - 1] >= x.sd[k - 1] && x.sk[k] < x.sd[k] && x.sd[k - 1] >= t)], 'death cross': [-1, 72, [0, 1, 2], t => daily(t === 2 ? 201 : 61, (x, k) => cross(x, k, ...MA[t], false))],
    'upper wick': [-1, 72, [.1, .15, .2], t => daily(60, (x, k) => x.was[k] >= t)],
    'RSI low': [1, 168, [30, 25, 20], t => daily(60, (x, k) => x.rsi[k] <= t)], 'RSI 4h low': [1, 168, [30, 20, 15], t => four((x, k) => x.r4[k] <= t)],
    'bullish divergence': [1, 168, [3, 6, 10], t => daily(60, (x, k) => x.low[k] >= 0 && x.rsi[x.low[k]] <= 40 && x.rsi[k] >= x.rsi[x.low[k]] + t)],
    'Bollinger below': [1, 168, [2, 2.5, 3], t => daily(60, (x, k) => x.z[k] <= -t)], 'Bollinger back up': [1, 168, [2, 2.5, 3], t => daily(60, (x, k) => x.z[k - 1] <= -t && x.z[k] > -2)],
    'far below MA20': [1, 168, [.15, .25, .35], t => daily(60, (x, k) => x.far[k] <= -t)], 'MACD golden cross': [1, 168, [0, .02, .05], t => daily(60, (x, k) => x.macd[k - 1] <= x.sig[k - 1] && x.macd[k] > x.sig[k] && x.macd[k] <= -t)],
    'stochastic up': [1, 168, [20, 15, 10], t => daily(60, (x, k) => x.sk[k - 1] <= x.sd[k - 1] && x.sk[k] > x.sd[k] && x.sd[k - 1] <= t)], 'golden cross': [1, 168, [0, 1, 2], t => daily(t === 2 ? 201 : 61, (x, k) => cross(x, k, ...MA[t], true))],
    'lower wick': [1, 168, [.1, .15, .2], t => daily(60, (x, k) => x.is[k] >= t)], 'crash 24h': [1, 168, [.15, .2, .25], t => (s, i) => r24(s, i) <= -t], 'flush 24h': [1, 168, [.1, .15, .25], t => (s, i) => r24(s, i) <= -.1 && oi(s, i) <= -t] };
  const A = {}; for (const f in FAM) { const [dir, h, ts, c] = FAM[f]; ts.forEach((t, k) => { A[`${f} ${k + 1}`] = { f, dir, h, x: f.endsWith('cross') && f[0] !== 'M' ? MA[t].join('/') : t, near: [k - 1, k + 1].filter(y => y >= 0 && y < 3).map(y => `${f} ${y + 1}`), get: (a, b) => collect(c(t), a, b) }; }); }
  const show = (n, e, dir, b = N) => { const o = {}; for (const h of HZ) { o[h] = grade(e.filter(x => x[1] + h < b), dir, h); console.log(row(n, h, o[h])); } return o; }, num = (g, k) => g?.[k] ? `${pc(g[k].hit)} of ${g[k].n}, z ${g[k].z.toFixed(2)}` : 'none';

  if (PARTS.includes('check')) {   // the record only, nothing of what the price did afterwards
    console.log(`\n== check: ${X.filter(Boolean).length} coins, ${K} days ==`); const b = syms.indexOf('BTCUSDT'), x = X[b]; if (x) for (const d of ['2024-03-13', '2025-03-10', '2026-11-20']) { const k = Math.round((Date.parse(d) - T0) / 864e5); if (k > 200 && k < K) console.log(`BTC, candle closed ${d} 00:00 UTC: close ${x.c[k].toFixed(0)}, RSI ${x.rsi[k].toFixed(1)}, 4h RSI ${x.r4[k * 6].toFixed(1)}, deviations from the 20-day mean ${x.z[k].toFixed(2)}, MACD ${(x.macd[k] * x.c[k]).toFixed(0)} / ${(x.sig[k] * x.c[k]).toFixed(0)}, stochastic ${x.sk[k].toFixed(1)} / ${x.sd[k].toFixed(1)}, 20, 60, 200 day means ${[20, 60, 200].map(n => x.m[n][k].toFixed(0)).join(' ')}`); }
    for (const k in A) { const e = A[k].get(I0, N), a = e.filter(v => v[1] < split).length; console.log(`${k.padEnd(24)} from ${String(A[k].x).padStart(6)}: ${String(a).padStart(5)} before ${SPLIT}, ${String(e.length - a).padStart(5)} since, ${new Set(e.map(v => v[0])).size} coins`); }
  }
  if (PARTS.includes('pick')) {
    console.log(`\n== ${Object.keys(A).length} conditions, before ${SPLIT} ==`); const R = {}; for (const k in A) R[k] = show(k, A[k].get(I0, split), A[k].dir, split);
    console.log('\n== rule 2 =='); const go = [];
    for (const f in FAM) { const ks = [1, 2, 3].map(k => `${f} ${k}`), h = FAM[f][1], z = k => R[k][h]?.twin?.z ?? -9, best = ks.filter(k => R[k][h]?.twin?.n >= 50).sort((a, b) => z(b) - z(a))[0]; if (!best) { console.log(`>> ${f}: too few cases`); continue; } const fine = HZ.every(x => R[best][x]?.twin?.hit > .5 && R[best][x]?.peer?.hit > .5), near = A[best].near.every(k => R[k][h]?.twin?.hit > .5), yes = z(best) >= 1.64 && fine && near; if (yes) go.push([z(best), best]);
      console.log(`>> ${f}: ${best} (from ${A[best].x}), ${num(R[best][h], 'twin')} against twins after ${h} h, ${num(R[best][h], 'peer')} against peers | every horizon more than half: ${fine ? 'yes' : 'no'}, the strengths next to it too: ${near ? 'yes' : 'no'} | ${yes ? 'GOES ON' : 'stays behind'}`); }
    console.log('\ngoes on: ' + (go.sort((a, b) => b[0] - a[0]).slice(0, 5).map(x => x[1]).join(';') || 'nothing'));
  }
  const NAMES = (process.env.NAMES || '').split(';').filter(k => A[k]), Z = [0, 1.96, 2.24, 2.39, 2.5, 2.58][NAMES.length];
  if (PARTS.includes('confirm')) for (const k of NAMES) { const { dir, h } = A[k]; console.log(`\n== opened once, ${SPLIT} to ${day(N - 1)}: ${k} (from ${A[k].x}) ==`); const g = show(k, A[k].get(split, N), dir), t = g[h]?.twin, o = HZ.filter(x => x !== h); console.log(`>> ${k}: ${!(t?.n >= 30) ? 'TOO FEW, says nothing' : t.z >= Z && o.every(x => g[x].twin.hit > .5) ? 'HOLDS UP' : 'does not hold up'}: ${num(g[h], 'twin')} against twins after ${h} h (z ${Z} asked), ${o.map(x => `${num(g[x], 'twin')} after ${x} h`).join(', ')}`); }
  if (PARTS.includes('site') && NAMES.length) {   // rule 4
    const { bt } = readBithumb(ctx), L = JSON.parse(fs.readFileSync(process.env.LISTINGS)), key = { bit: 'bithumb', cb: 'coinbase', bn: 'binance' }, at = {}; for (const k in key) at[k] = new Map(L[key[k]].map(o => [o.j, Math.round((o.first - T0) / H) + 1]));
    const where = (s, i) => { const o = {}, u = seen(s, i)?.h; if (u) o.up = u; for (const k in key) { const a = at[k].has(s) ? i - at[k].get(s) + 1 : 0; if (a >= 1) o[k] = a; } return o; }, on = syms.map(() => new Uint8Array(N)); events(false, (s, i, q) => { on[s][i] = q.down.length; }, seen, spot, where, bt);
    for (const k of NAMES) { const { dir, h } = A[k], e = A[k].get(I0, N), all = show(`${k}: all years`, e, dir); if (dir > 0) { const p = all[h]?.peer; console.log(`>> ${k}: ${p?.hit >= .53 && p.z >= 2 ? 'GOES ON THE SITE' : 'does not'}: ${num(all[h], 'peer')} against peers after ${h} h`); continue; }
      const a = show(`${k}: nothing else on`, e.filter(([s, i]) => !on[s][i]), dir), c = show(`${k}: the same, since`, e.filter(([s, i]) => !on[s][i] && i >= split), dir), p = a[h]?.peer; show(`${k}: one of the five on`, e.filter(([s, i]) => on[s][i]), dir);
      console.log(`>> ${k} by itself: ${p?.n >= 50 && p.hit >= .53 && p.z >= 2 && c[h]?.peer?.hit > .5 ? 'GOES ON THE SITE' : 'does not'}: ${num(a[h], 'peer')} against peers after ${h} h, since ${SPLIT} ${num(c[h], 'peer')}`); }
  }
  if (PARTS.includes('all')) { console.log('\n== all years, for the page; nothing can come back from this =='); for (const k of (process.env.SHOW || Object.keys(A).join(';')).split(';').filter(k => A[k])) show(k, A[k].get(I0, N), A[k].dir); }
  if (process.env.CASES) fs.writeFileSync(process.env.CASES, JSON.stringify(Object.fromEntries(Object.keys(A).map(k => [k, A[k].get(I0, N)]))));
}
