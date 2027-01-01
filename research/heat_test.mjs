// Does anything say that the whole market stands near a top, or near a bottom? Fear and greed, money coming in, how many coins are up, what longs pay.
//   node research/heat_test.mjs <market.json.gz> <heat.json>        (from market_fetch.mjs and heat_fetch.mjs)
//
// WRITTEN DOWN BEFORE THE FIRST RUN (2027-01-01)
//
// Why: everything on the site compares a coin with other coins. Whether all of them are about to fall together is the other half of 고점, and it has only been asked of Korean prices and trading (market_test.mjs, no).
//
// 1. Five measures, as known when a UTC day is over:
//      greed   the Fear & Greed index (the value published at the beginning of that day, so that it was surely known)
//      mint    how much all stablecoins together have grown in 30 days
//      wide    how many of the coins that trade $5M a day and more on Binance's spot market stand in the upper third of their last 90 days
//      jump    how many of them rose 15% or more in a day, average of three days
//      pay     what longs pay on Binance's perpetuals, the average of three days, the middle coin of the 200 that trade most (since 2020)
//    A measure is high when it is above nine tenths of its own last 365 days, and low when it is below a tenth of them (at least 180 of them are needed).
// 2. What is believed, and therefore asked: the market does worse after days of high greed, wide, jump and pay, and after low mint; it does better after days of low greed, wide and pay, and after high mint. Nine
//    questions. What counts is the middle coin, of those that trade $5M a day and more on Binance then, over the next 30 days, against all other days. BTC, 7 days and 90 days are shown next to it.
// 3. An answer holds up when the middle coin went the believed way in 2018 to 2021 and in 2022 to 2026 taken by themselves (pay and mint: 2021 to 2023 and 2024 to 2026), and when fewer than 0.56% of the ways to shift the
//    measure against the results in time (by 90 days and more, 0.05 / 9) give a gap as large that way over all years. Such days come in spells, and there are far fewer of those than days; shifting keeps them whole.
// 4. What holds up may be shown on the site as one line about the whole market. If nothing does, one line in 시험해 보고 뺀 것 says so.
//
// SEEN BEFORE THE FIRST GRADING (run 53090818768, the series by themselves): DefiLlama's sum of all stablecoins is only complete from the spring of 2020 on. Before that it jumps whenever a coin is added to it (36 days
//    with more than 5% until April 2020, and $1.8B in July 2019 when Tether alone had more than that). So `mint` begins on 1 June 2020, and its two parts are those of `pay`. Fear and greed is there from February 2018 on.
//
// RESULT (run 53091043174, research/results/31): none of the nine. After days of high greed and after days on which many coins jumped the market did better in both parts (+6.4 and +10.1 points over 30 days), the other way
//    round than believed. That was not asked and may only be asked on days from December 2026 on.
import fs from 'node:fs';
import zlib from 'node:zlib';

const { D0, D1, bn } = JSON.parse(zlib.gunzipSync(fs.readFileSync(process.argv[2]))), heat = JSON.parse(fs.readFileSync(process.argv[3])), DAY = 864e5, ND = D1 - D0, HOR = [7, 30, 90], date = d => new Date((D0 + d) * DAY).toISOString().slice(0, 10), year = y => Date.UTC(y, 0, 1) / DAY - D0;
const median = v => { const a = Float64Array.from(v).sort(), n = a.length; return n ? (a[(n - 1) >> 1] + a[n >> 1]) / 2 : NaN; }, P = (v, d = 1) => v !== v ? '-' : (v > 0 ? '+' : '') + (v * 100).toFixed(d) + '%', nan = () => new Float64Array(ND).fill(NaN);
// row d: day D0 + d is over. A coin that is taken down keeps its last price
const B = {}, last = {}; for (const c in bn) { const px = nan(), q = new Float64Array(ND); for (const [d, p, v] of bn[c]) if (d >= D0 && d < D1) { px[d - D0] = p; q[d - D0] = v; } B[c] = { px, q }; const p = px.slice(); for (let d = 1; d < ND; d++) if (!(p[d] > 0)) p[d] = p[d - 1]; last[c] = p; }
const over = (a, n) => { const o = nan(); let s = 0, k = 0; for (let d = 0; d < ND; d++) { if (a[d] === a[d]) { s += a[d]; k++; } if (d >= n && a[d - n] === a[d - n]) { s -= a[d - n]; k--; } if (k >= n * .9) o[d] = s / k; } return o; }, daily = rows => { const o = nan(); for (const [d, v] of rows) if (d >= D0 && d < D1) o[d - D0] = v; return o; };
const week = {}; for (const c in B) week[c] = over(B[c].q, 7); const big = d => Object.keys(B).filter(c => week[c][d] >= 5e6 && B[c].px[d] > 0);

/* the measures */
const coins = daily(heat.coins.filter(x => x[0] >= Date.UTC(2020, 5, 1) / DAY)), wide = nan(), jump = nan();
for (let d = 1; d < ND; d++) { const L = big(d); let n = 0, up = 0, j = 0; for (const c of L) { const p = B[c].px, v = []; for (let e = Math.max(0, d - 89); e <= d; e++) if (p[e] > 0) v.push(p[e]); if (v.length >= 60) { const lo = Math.min(...v), hi = Math.max(...v); n++; up += hi > lo && (p[d] - lo) / (hi - lo) >= 2 / 3; } j += p[d] / p[d - 1] - 1 >= .15; } if (n >= 10) wide[d] = up / n; if (L.length >= 10) jump[d] = j / L.length; }
const X = { greed: daily(heat.fng), mint: coins.map((v, d) => d >= 30 ? v / coins[d - 30] - 1 : NaN), wide, jump: jump.map((v, d) => d >= 2 ? (v + jump[d - 1] + jump[d - 2]) / 3 : NaN), pay: daily(heat.pay) };
const place = x => x.map((v, d) => { if (v !== v) return NaN; let n = 0, b = 0, e = 0; for (let q = Math.max(0, d - 365); q < d; q++) if (x[q] === x[q]) { n++; b += x[q] < v; e += x[q] > v; } return n < 180 ? NaN : b / n >= .9 ? 1 : e / n >= .9 ? -1 : 0; });
const S = Object.fromEntries(Object.entries(X).map(([k, x]) => [k, place(x)])), ASK = [['greed', 1, -1], ['wide', 1, -1], ['jump', 1, -1], ['pay', 1, -1], ['mint', -1, -1], ['greed', -1, 1], ['wide', -1, 1], ['pay', -1, 1], ['mint', 1, 1]];   // [measure, high or low, the market is believed to do better or worse]

/* the results */
const R = {}; for (const h of HOR) { const m = nan(), b = nan(); for (let d = 0; d + h < ND; d++) { const v = []; for (const c in B) if (week[c][d] >= 5e6 && last[c][d] > 0) v.push(last[c][d + h] / last[c][d] - 1); if (v.length >= 5) m[d] = median(v); b[d] = last.BTC[d + h] / last.BTC[d] - 1; } R[h] = { coin: m, BTC: b }; }
console.log('year: the middle of each measure, the days it was high or low, and the middle coin and BTC over the next 30 days');
for (let y = 2018; y <= 2026; y++) { const I = [...Array(ND).keys()].filter(d => d >= year(y) && d < year(y + 1)), g = x => I.map(d => x[d]).filter(v => v === v), f = { greed: v => v.toFixed(0), mint: P, wide: P, jump: P, pay: P }; console.log(y, Object.keys(X).map(k => `${k} ${g(X[k]).length ? f[k](median(g(X[k]))) : '-'} (${g(S[k]).filter(v => v === 1).length}/${g(S[k]).filter(v => v === -1).length})`).join(' | '), '|', P(median(g(R[30].coin))), P(median(g(R[30].BTC)))); }
if (process.env.SHOW !== 'check') {
  const held = [];
  for (const [k, end, way] of ASK) {
    const young = k === 'pay' || k === 'mint', cut = young ? year(2024) : year(2022), name = `${end > 0 ? 'high' : 'low'} ${k}`, on = S[k].map(v => v !== v ? NaN : +(v === end)); console.log(`\n== ${name}: the market is said to do ${way > 0 ? 'better' : 'worse'} ==`); let verdict = '';
    for (const h of HOR) for (const w of ['coin', 'BTC']) {
      const r = R[h][w], days = [...Array(ND).keys()].filter(d => on[d] === on[d] && r[d] === r[d]), L = days.length, gap = (a = 0, b = ND, s = 0) => { let n = 0, x = 0, m = 0, y = 0; for (let q = 0; q < L; q++) { const d = days[q]; if (d < a || d >= b) continue; if (on[days[(q + s) % L]]) { n++; x += r[d]; } else { m++; y += r[d]; } } return [x / n - y / m, n, x / n, y / m]; };
      const [g, n, x, y] = gap(), one = gap(0, cut), two = gap(cut); let c = 0, t = 0; for (let s = 90; s <= L - 90; s++) { t++; if (gap(0, ND, s)[0] * way >= g * way) c++; } const lower = days.filter(d => on[d] && r[d] < 0).length / n, other = days.filter(d => !on[d] && r[d] < 0).length / (L - n);
      console.log(`${String(h).padStart(2)} days, ${w === 'coin' ? 'the middle coin' : 'BTC            '}: after ${n} such days ${P(x)} (lower in ${P(lower, 0)}), after ${L - n} others ${P(y)} (${P(other, 0)}), gap ${P(g)} | until ${young ? 2023 : 2021} ${P(one[0])} (${one[1]} days), since ${P(two[0])} (${two[1]} days) | shifts as large ${(c / t * 100).toFixed(1)}%`);
      if (h === 30 && w === 'coin') { const ok = one[0] * way > 0 && two[0] * way > 0 && c / t < .0056; verdict = `>> ${name}: ${ok ? 'HOLDS UP' : 'no'} (gap ${P(g)}, ${P(one[0])} and ${P(two[0])} in the two parts, ${(c / t * 100).toFixed(1)}% of the shifts as large)`; if (ok) held.push(name); }
    }
    const W = []; for (let d = 0; d < ND; d++) if (on[d] === 1) { if (!W.length || d - W.at(-1)[1] > 14) W.push([d, d]); else W.at(-1)[1] = d; } const o = W.map(([a]) => R[30].coin[a]).filter(v => v === v);
    console.log(`${W.length} spells, the middle coin lower 30 days after the first day in ${o.filter(v => v < 0).length} of ${o.length}: ${W.map(([a, b]) => `${date(a)}~${date(b).slice(5)} ${P(R[30].coin[a], 0)}/${P(R[30].BTC[a], 0)}`).join(', ')}`); console.log(verdict);
  }
  console.log('\nholds up: ' + (held.join(', ') || 'nothing'));
}
