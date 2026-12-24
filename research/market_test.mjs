// Is the whole market near a top when coins cost more in Korea, or when Koreans trade a lot? Grades that on nine years of days.
//   node research/market_test.mjs <market.json.gz>        (from market_fetch.mjs)
//
// WRITTEN DOWN BEFORE THE FIRST RUN (2026-12-24)
//
// 1. Four measures, as known at 00:00 UTC (09:00 in Korea):
//      btc    how much dearer BTC is on Upbit than on Binance, average of the last three days
//      alts   the same for the middle coin, of those that trade $1M a day and more on both
//      won    all won trading of the last 7 days against the daily average of the 90 days before
//      part   all won trading of the last 7 days against that of Binance's USDT pairs in the same days
//    A measure is high when it is above nine tenths of its own last 365 days (at least 180 of them are needed).
// 2. A sign of a top means: the market does worse after high days than after the others. What counts is the middle coin, of those that trade $5M a day
//    and more on Binance then, over the next 30 days. BTC, 7 days and 90 days are shown next to it.
// 3. A measure holds up when the middle coin did worse after its high days in 2018 to 2021 and in 2022 to 2026 taken by themselves, and when fewer than
//    1.25% of the ways to shift the measure against the results in time (by 90 days and more, 0.05 / 4) give a gap as bad over all years.
//    High days come in a few long spells, so there is much less in nine years of days than their number suggests; shifting keeps the spells whole.
// 4. A measure that holds up may be shown on the site as one line about the whole market. If none does, nothing is shown.
import fs from 'node:fs';
import zlib from 'node:zlib';

const { D0, D1, fx, up, bn } = JSON.parse(zlib.gunzipSync(fs.readFileSync(process.argv[2]))), DAY = 864e5, ND = D1 - D0, HOR = [7, 30, 90], date = d => new Date((D0 + d) * DAY).toISOString().slice(0, 10);
const median = v => { const a = Float64Array.from(v).sort(), n = a.length; return n ? (a[(n - 1) >> 1] + a[n >> 1]) / 2 : NaN; }, mean = v => v.reduce((a, b) => a + b, 0) / v.length, P = (v, d = 1) => v !== v ? '-' : (v > 0 ? '+' : '') + (v * 100).toFixed(d) + '%';
const MONEY = new Set('USDT,USDC,USD1,USDE,USDS,USDG,RLUSD,PYUSD,EURC,JPYC,XAUT'.split(','));
const table = src => { const o = {}; for (const c in src) { const px = new Float64Array(ND).fill(NaN), q = new Float64Array(ND); for (const [d, p, v] of src[c]) if (d >= D0 && d < D1) { px[d - D0] = p; q[d - D0] = v; } o[c] = { px, q }; } return o; };
const A = table(up), B = table(bn), won = new Float64Array(ND).fill(NaN); { let last = NaN; const r = Object.entries(fx).map(([d, v]) => [Date.parse(d) / DAY - D0, v]).sort((a, b) => a[0] - b[0]); let k = 0; for (let d = 0; d < ND; d++) { while (k < r.length && r[k][0] <= d) last = r[k++][1]; won[d] = last; } }
// row d: day D0 + d is over. A coin that is taken down keeps its last price
const last = {}; for (const c in B) { const p = B[c].px.slice(); for (let d = 1; d < ND; d++) if (!(p[d] > 0)) p[d] = p[d - 1]; last[c] = p; }
const over = (a, n) => { const o = new Float64Array(ND).fill(NaN); let s = 0, k = 0; for (let d = 0; d < ND; d++) { if (a[d] === a[d]) { s += a[d]; k++; } if (d >= n && a[d - n] === a[d - n]) { s -= a[d - n]; k--; } if (k >= n * .9) o[d] = s / k; } return o; };

/* the measures */
const same = Object.keys(A).filter(c => B[c] && !MONEY.has(c)), prem = {}, off = [];
for (const c of same) { const p = A[c].px.map((v, d) => v / (B[c].px[d] * won[d]) - 1), m = median([...p].filter(v => v === v)); if (Math.abs(m) < .12) prem[c] = p; else off.push(`${c} ${P(m, 0)}`); }
const vB = {}, vA = {}; for (const c in B) vB[c] = over(B[c].q, 7); for (const c in A) vA[c] = over(A[c].q, 7);
const allA = new Float64Array(ND), allB = new Float64Array(ND); for (const c in A) if (!MONEY.has(c)) for (let d = 0; d < ND; d++) allA[d] += A[c].q[d]; for (const c in B) for (let d = 0; d < ND; d++) allB[d] += B[c].q[d];
const alts = new Float64Array(ND).fill(NaN); for (let d = 0; d < ND; d++) { const v = []; for (const c in prem) if (c !== 'BTC' && vA[c][d] / won[d] >= 1e6 && vB[c][d] >= 1e6 && prem[c][d] === prem[c][d]) v.push(prem[c][d]); if (v.length >= 5) alts[d] = median(v); }
const nz = a => a.map(v => v || NaN), a7 = over(nz(allA), 7), a90 = over(nz(allA), 90), b7 = over(nz(allB), 7);
const X = { btc: over(prem.BTC, 3), alts: over(alts, 3), won: a7.map((v, d) => d >= 7 ? v / a90[d - 7] : NaN), part: a7.map((v, d) => v / won[d] / b7[d]) };
const high = Object.fromEntries(Object.entries(X).map(([k, x]) => [k, x.map((v, d) => { if (v !== v) return NaN; let n = 0, b = 0; for (let q = Math.max(0, d - 365); q < d; q++) if (x[q] === x[q]) { n++; b += x[q] < v; } return n >= 180 ? +(b / n >= .9) : NaN; })]));

/* the results */
const R = {}; for (const h of HOR) { const m = new Float64Array(ND).fill(NaN), b = m.slice(); for (let d = 0; d + h < ND; d++) { const v = []; for (const c in B) if (vB[c][d] >= 5e6 && last[c][d] > 0) v.push(last[c][d + h] / last[c][d] - 1); if (v.length >= 5) m[d] = median(v); b[d] = last.BTC[d + h] / last.BTC[d] - 1; } R[h] = { coin: m, BTC: b }; }

console.log(`${Object.keys(A).length} won markets, ${Object.keys(B).length} USDT pairs, ${Object.keys(prem).length} on both; left out because the price is another coin's: ${off.join(', ') || 'none'}`);
console.log('\nyear: middle of the measures (btc, alts, won, part), highest premium of BTC and of the middle coin, and the middle coin\'s next 30 days');
for (let y = 2017; y <= 2026; y++) { const I = [...Array(ND).keys()].filter(d => date(d).startsWith(y)), g = x => I.map(d => x[d]).filter(v => v === v); console.log(y, Object.keys(X).map(k => k === 'btc' || k === 'alts' ? P(median(g(X[k]))) : median(g(X[k])).toFixed(3)).join(' '), '|', P(Math.max(...g(X.btc))), P(Math.max(...g(X.alts))), '|', P(median(g(R[30].coin)))); }
if (process.env.SHOW !== 'check') {
  const HALF = Date.UTC(2022, 0, 1) / DAY - D0, gap = (on, r, a = 0, b = ND, s = 0) => { let n = 0, x = 0, m = 0, y = 0; const L = days.length; for (let k = 0; k < L; k++) { const d = days[k]; if (d < a || d >= b) continue; const o = on[days[(k + s) % L]]; if (o) { n++; x += r[d]; } else { m++; y += r[d]; } } return [x / n - y / m, n, x / n, y / m]; };
  let days = [];
  for (const k in X) { console.log(`\n== ${k} ==`); for (const h of HOR) for (const w of ['coin', 'BTC']) {
    const r = R[h][w]; days = [...Array(ND).keys()].filter(d => high[k][d] === high[k][d] && r[d] === r[d]); const [g, n, x, y] = gap(high[k], r), one = gap(high[k], r, 0, HALF), two = gap(high[k], r, HALF), L = days.length; let c = 0, t = 0; for (let s = 90; s <= L - 90; s++) { t++; if (gap(high[k], r, 0, ND, s)[0] <= g) c++; }
    console.log(`${String(h).padStart(2)} days, ${w === 'coin' ? 'the middle coin' : 'BTC            '}: after ${n} high days ${P(x)}, after ${L - n} others ${P(y)}, gap ${P(g)} | until 2021 ${P(one[0])} (${one[1]} days), since 2022 ${P(two[0])} (${two[1]} days) | shifts as bad ${(c / t * 100).toFixed(1)}%`);
  }
    const S = []; for (let d = 0; d < ND; d++) if (high[k][d] === 1) { if (!S.length || d - S.at(-1)[1] > 14) S.push([d, d]); else S.at(-1)[1] = d; } console.log(`spells of high days, and the middle coin / BTC in the 30 days after the first one: ${S.map(([a, b]) => `${date(a)}~${date(b).slice(5)} ${P(R[30].coin[a], 0)}/${P(R[30].BTC[a], 0)}`).join(', ')}`); const o = S.map(([a]) => R[30].coin[a]).filter(v => v === v); console.log(`${o.length} spells, lower after 30 days: ${o.filter(v => v < 0).length}`); }
}
