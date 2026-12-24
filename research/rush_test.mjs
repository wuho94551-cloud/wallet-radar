// Does a coin fall behind after its trading has suddenly grown fivefold, wherever that is? A test on years that no other test has touched.
//   ALSO=./rush_test.mjs node research/backtest.mjs <hist.bin> none        (hist.bin from fetch.mjs with FROM=2020-01 TO=2022-12)
//
// WRITTEN DOWN BEFORE THE FIRST RUN (2026-12-24)
//
// Why: upbit_test.mjs tried a rush on Upbit, the last 24 hours at five times the daily average of the 30 days before, and it held up. The same rush on Binance
// was only shown next to it, and it looked the same on coins that are not on Upbit at all. It was no candidate there and its years are used up, so it is
// tried here on April 2020 to December 2022, a rising and a falling market of which nothing has been looked at.
//
// 1. One condition and nothing to pick, in the form the site can know: Binance's files come out the next morning, so `yesterday x5` is on from 08:00 UTC,
//    for a day, when the last full UTC day had at least five times the daily average of the 30 days before it, and at least $5M. (`last 24 h x5`, the form
//    of the control, is shown next to it and decides nothing.)
// 2. It holds up under the bar of upbit_test.mjs: right against its twins after 3 days with z >= 2.33, more than half of the time after 24 h and 7 days,
//    and more than half of the time after 3 days in 2020, 2021 and 2022 by themselves.
// 3. It becomes a signal when, besides, it is right at least 53% of the time against the coins of similar volatility with z >= 2 while none of the other
//    conditions of the site is on, here and in 2023 to 2026.
// 4. If it fails, the site gets the rush on Upbit alone.
export default function ({ T0, N, H, HZ, syms, D, list, grade, row, collect, events, I0 }) {
  const day = i => new Date(T0 + i * H).toISOString().slice(0, 10), days = Math.floor((N - 1) / 24);
  const V = D.qv.map(q => { const o = new Float64Array(days).fill(NaN); for (let a = 0; a < days; a++) { let t = 0, k = 0; for (let i = a * 24 + 1; i <= a * 24 + 24; i++) if (q[i] === q[i]) { t += q[i]; k++; } if (k === 24) o[a] = t; } return o; });
  const X = V.map(v => v.map((x, a) => { let t = 0, k = 0; for (let b = Math.max(0, a - 30); b < a; b++) if (v[b] === v[b]) { t += v[b]; k++; } return k >= 27 ? x / (t / k) : NaN; }));
  const yesterday = (s, i) => { const a = Math.floor((i - 8) / 24) - 1; return a >= 0 && a < days && V[s][a] >= 5e6 && X[s][a] >= 5; };
  const sum = D.qv.map(q => { const o = new Float64Array(N + 1); for (let i = 0; i < N; i++) o[i + 1] = o[i] + (q[i] === q[i] ? q[i] : 0); return o; }), have = D.qv.map(q => { const o = new Int32Array(N + 1); for (let i = 0; i < N; i++) o[i + 1] = o[i] + (q[i] === q[i]); return o; });
  const last24 = (s, i) => { if (i < 744) return false; const v = sum[s][i + 1] - sum[s][i - 23], n = have[s][i - 23] - have[s][i - 743]; return n >= 648 && have[s][i + 1] - have[s][i - 23] === 24 && v >= 5e6 && v >= 5 * 24 * (sum[s][i - 23] - sum[s][i - 743]) / n; };
  const known = syms.map(() => new Uint8Array(N)); events(false, (s, i, q) => { if (q.past.length) known[s][i] = 1; });
  const show = (name, ev) => { for (const h of HZ) console.log(row(name, h, grade(ev, -1, h))); }, yr = i => new Date(T0 + i * H).getUTCFullYear(), Y = [...new Set([I0, N - 1].map(yr))]; for (let y = Y[0]; y <= Y.at(-1); y++) if (!Y.includes(y)) Y.push(y); Y.sort();
  const any = []; for (let i = Math.ceil(I0 / 24) * 24; i < N; i += 24) for (const s of list[i]) any.push([s, i]);
  console.log(`\n== ${day(I0)} to ${day(N - 1)}; coins on the list on the first of January and July: ${Y.flatMap(y => [Date.UTC(y, 0, 1), Date.UTC(y, 6, 1)]).map(t => Math.round((t - T0) / H)).filter(i => i >= I0 && i < N).map(i => `${day(i).slice(0, 7)} ${list[i].length}`).join(', ')} ==`); show('any coin, once a day', any);
  for (const [k, f] of [['yesterday x5', yesterday], ['last 24 h x5', last24]]) { const e = collect(f); console.log(`\n== ${k} ==`); show(k, e); for (const y of Y) show(`${k}, ${y}`, e.filter(x => yr(x[1]) === y)); show(`${k}, nothing else on`, e.filter(([s, i]) => !known[s][i])); show(`${k}, with others`, e.filter(([s, i]) => known[s][i])); }
}
