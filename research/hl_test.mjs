// Does a rush on Hyperliquid itself tell which coins fall behind, as a rush on Upbit does?
//   HLV=<hl-0.json.gz,...> THEN=./hl_test.mjs UP=none ALSO=./upbit_test.mjs UPBIT=... node research/backtest.mjs <hist.bin> none        (from hl_fetch.mjs)
//
// WRITTEN DOWN BEFORE THE FIRST RUN (2026-12-24)
//
// Why: rush_test.mjs tried a rush on Binance on 2020 to 2022. Known a day late, the only way the collector can know it, it held up against its twins (55.3%, z 3.0)
// but told nothing when no other condition was on (51.6%, z 0.8), so it is not used. In the last 24 hours, shown next to it, the same rush was right 59.3% of the
// time, and 61.8% with nothing else on: it is the delay that costs it. The collector does see the last 24 hours on Hyperliquid, for every coin on the page.
//
// 1. One condition and nothing to pick: `HL x5`, the last 24 hours on Hyperliquid at five times the daily average of the 30 whole days that ended before yesterday,
//    and at least $1M. Looked at every 4 hours, because only candles of 4 hours go back far enough. Hyperliquid's volumes have not been used in any test.
// 2. It holds up when, from 2024-11 to 2026-11, it is right against its twins after 3 days with z >= 2.33, more than half of the time after 24 h and 7 days, and
//    more than half of the time after 3 days in 2025 and in 2026 by themselves.
// 3. It joins the rush on Upbit as one signal when, besides, it is right at least 53% of the time against the coins of similar volatility with z >= 2 while none of
//    the conditions of the site is on, the rush on Upbit included.
// 4. If it fails, the signal looks at Upbit alone, and coins that are not there do not get it.
import fs from 'node:fs';
import zlib from 'node:zlib';

export default function ({ T0, N, H, syms, D, HZ, grade, row, collect, known, C, F }) {
  const P = process.env.HLV.split(',').map(f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)))), { STEP } = P[0], off = Math.round((P[0].T0 - T0) / H), hl = s => { const b = s.slice(0, -4); return b.startsWith('1000') ? 'k' + b.slice(4) : b; }, c = Object.assign({}, ...P.map(p => p.c));
  const V = syms.map(s => { const v = c[hl(s)]; if (!v) return null; const n = v.length, t = new Float64Array(n + 1), k = new Int32Array(n + 1); for (let i = 0; i < n; i++) { t[i + 1] = t[i] + (v[i] ?? 0); k[i + 1] = k[i] + (v[i] != null); } return { t, k, n }; });
  const ratio = (s, i) => { const v = V[s], e = (i - off) / 4; if (!v || !Number.isInteger(e) || e < 6 || e > v.n) return NaN; const today = Math.floor(e / 6) * 6, b = today - 6, a = b - 180; if (a < 0 || v.k[e] - v.k[e - 6] < 6 || v.k[b] - v.k[a] < 162) return NaN; const d = v.t[e] - v.t[e - 6]; return d >= 1e6 ? d / ((v.t[b] - v.t[a]) / (v.k[b] - v.k[a]) * 6) : NaN; };   // whole days are days of UTC
  const a = Math.round((Date.UTC(2024, 10, 1) - T0) / H), y5 = Math.round((Date.UTC(2025, 0, 1) - T0) / H), y6 = Math.round((Date.UTC(2026, 0, 1) - T0) / H), on = k => (s, i) => ratio(s, i) >= k, up = C['Upbit x5'][2];
  const show = (name, ev) => { for (const h of HZ) console.log(row(name, h, grade(ev, -1, h))); }, alone = ([s, i]) => !known[s][i] && !up(s, i);
  const have = syms.filter((_, s) => V[s]).length; let n = 0, m = 0; for (let i = a; i < N; i += 24) for (let s = 0; s < syms.length; s++) if (D.px[s][i] > 0) { n++; m += ratio(s, i - (i - off) % 4) >= 0; } console.log(`\n== a rush on Hyperliquid, from 2024-11: ${have} of ${syms.length} contracts are there, ${(m / n * 100).toFixed(0)}% of coin days have a number ==`);
  const e = collect(on(5), a, N); show('HL x5', e); show('HL x5, 2025', e.filter(x => x[1] >= y5 && x[1] < y6)); show('HL x5, 2026', e.filter(x => x[1] >= y6)); show('HL x5, nothing else on', e.filter(alone)); show('HL x5, not on Upbit', e.filter(([s, i]) => !(F[s] && F[s].u[i] >= 0)));
  const u = collect(up, a, N); show('Upbit x5, the same time', u); console.log('\n== next to it, nothing is decided by these =='); for (const k of [3, 10]) show(`HL x${k}`, collect(on(k), a, N)); const either = collect((s, i) => on(5)(s, i) || up(s, i), a, N); show('HL x5 or Upbit x5', either); console.log(`${e.length} times on Hyperliquid, ${u.length} on Upbit, ${either.length} on either`);
}
