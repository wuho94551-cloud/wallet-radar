// Is the funding of Binance's futures, worked out from the premium in its daily archive, the one that was paid? For rule 5 of research/late_test.mjs, where the criteria are.
// MONTH=2026-11 node research/late_same.mjs <hist.bin>
// Binance's own description (https://www.binance.com/en/support/faq/360033525031): P is the average of the premium over the hours N between two payments, sampled every 5 seconds and weighted 1, 2, 3, ... n (evenly when N is 1);
// the rate is (P + clamp(0.01% - P, -0.05%, 0.05%)) / (8 / N). Per year that is (P + clamp(...)) * 1095 whatever N is. The archive gives open, high, low and close of the premium for every 1, 5, ... minutes (IV).
// VALUE: what stands for the samples of such a stretch: ohlc, the middle of the four (tried first, run 53141838869: 99.2% of the days with -20% or less are found, but only 67.7% of those found are such days, because the lows reach further down than
// the highs reach up, and the worked-out rate comes out too low); close, the last one of it; oc, the middle of the first and the last.
// CHOSEN by how close they come to the payments of November 2026 (run 53142051624), not by what any coin did afterwards: every minute, oc, and 4 hours between two payments for every contract (99.3% the same answer, 96.1% of the paid days found,
// 95.6% of those found are such days). Whether that holds is then asked of two months that had no part in the choice, September and October 2026.
import fs from 'node:fs';
import zlib from 'node:zlib';

const M = process.env.MONTH || '2026-11', IV = process.env.IV || '5m', STEP = parseInt(IV), VALUES = (process.env.VALUE || 'ohlc').split(','), BASE = 'https://data.binance.vision/data/futures/um/', H = 36e5, DAY = 24 * H, iso = t => new Date(t).toISOString().slice(0, 10), pc = v => (v * 100).toFixed(1) + '%', sleep = ms => new Promise(r => setTimeout(r, ms));
const unzip = b => { let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--; const cd = b.readUInt32LE(e + 16), size = b.readUInt32LE(cd + 20), p = 30 + b.readUInt16LE(26) + b.readUInt16LE(28), raw = b.subarray(p, p + size); return (b.readUInt16LE(8) ? zlib.inflateRawSync(raw) : raw).toString('latin1'); };
async function csv(path) { for (let k = 0; ; k++) try { const r = await fetch(BASE + path, { signal: AbortSignal.timeout(30000) }); if (r.status === 404) return null; if (!r.ok) throw new Error('HTTP ' + r.status); return unzip(Buffer.from(await r.arrayBuffer())).trim().split('\n').map(l => l.split(',')).filter(l => +l[0] > 0); } catch (e) { if (k >= 4) throw e; await sleep(500 * 2 ** k); } }
async function pool(a, n, f) { let k = 0; await Promise.all(Array.from({ length: n }, async () => { while (k < a.length) await f(a[k++]); })); }

const fd = fs.openSync(process.argv[2], 'r'), at = (n, p) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, p); return b; }, head = JSON.parse(at(at(4, 0).readUInt32LE(0), 4)), names = head.uni[head.months.indexOf(M)].map(s => head.syms[s]), A = Date.parse(M + '-01'), B = Date.UTC(+M.slice(0, 4), +M.slice(5), 1), before = iso(A - DAY).slice(0, 7);
const paid = {}, prem = {}, N0 = {}; await pool(names, 20, async s => { const f = await csv(`monthly/fundingRate/${s}/${s}-fundingRate-${M}.zip`), g = await csv(`monthly/fundingRate/${s}/${s}-fundingRate-${before}.zip`); if (f) paid[s] = [...(g || []), ...f].map(l => [Math.round(+l[0] / 6e4) * 6e4, +l[1], +l[2]]); if (g?.length) N0[s] = +g.at(-1)[1]; });
const days = []; for (let t = A - 4 * DAY; t < B; t += DAY) days.push(iso(t)); await pool(Object.keys(paid).flatMap(s => days.map(d => [s, d])), 40, async ([s, d]) => { const f = await csv(`daily/premiumIndexKlines/${s}/${IV}/${s}-${IV}-${d}.zip`); for (const l of f || []) { const [o, h, w, c] = l.slice(1, 5).map(Number); (prem[s] ??= new Map()).set(+l[0], { ohlc: (o + h + w + c) / 4, close: c, oc: (o + c) / 2 }); } });
const clamp = (v, a) => Math.max(-a, Math.min(a, v));
let VALUE; // the rate per year for the N hours that end at t
function rate(s, t, N) { let a = 0, w = 0, k = 0; const n = N * 60 / STEP; for (let q = 0; q < n; q++) { const p = prem[s]?.get(t - N * H + q * STEP * 6e4)?.[VALUE]; if (p === undefined) continue; const x = N === 1 ? 1 : q + .5; a += p * x; w += x; k++; } if (k < n * .9) return NaN; const P = a / w; return (P + clamp(1e-4 - P, 5e-4)) * 1095; }
const med = v => { const a = [...v].sort((x, y) => x - y); return a[a.length >> 1]; };

for (VALUE of VALUES) {
console.log(`\n######## ${IV}, ${VALUE}`);
{ const e = [], by = {}; for (const s in paid) for (const [t, N, r] of paid[s]) { if (t < A || t >= B) continue; const x = rate(s, t, N), y = r * 8760 / N; if (x === x) { e.push(Math.abs(x - y)); (by[N] ??= []).push([x, y]); } }
  const all = Object.values(by).flat(), m = k => all.reduce((q, v) => q + clamp(v[k], 5), 0) / all.length, mx = m(0), my = m(1), c = all.reduce((q, v) => q + (clamp(v[0], 5) - mx) * (clamp(v[1], 5) - my), 0) / Math.sqrt(all.reduce((q, v) => q + (clamp(v[0], 5) - mx) ** 2, 0) * all.reduce((q, v) => q + (clamp(v[1], 5) - my) ** 2, 0));
  console.log(`${M}: ${names.length} contracts on the list, ${Object.keys(paid).length} with payments, ${Object.keys(prem).length} with a premium; ${e.length} payments worked out`); console.log(`off by, per year: the middle one ${pc(med(e))}, nine of ten less than ${pc([...e].sort((a, b) => a - b)[Math.floor(e.length * .9)])}; correlation ${c.toFixed(4)}; payments every ${Object.entries(by).map(([n, v]) => `${n} h: ${v.length}`).join(', ')}`);
  for (const [lo, hi] of [[-9, -1], [-1, -.5], [-.5, -.2], [-.2, -.1], [-.1, 0]]) { const v = all.filter(q => q[1] > lo && q[1] <= hi); console.log(`   paid ${pc(lo)} to ${pc(hi)}: ${v.length}, worked out less paid: the middle ${pc(med(v.map(q => q[0] - q[1])))}`); } }

// what the collector would do with it: the average of the last three whole days, once a day at midnight; the hours between two payments as they were at the end of the month before
for (const [what, hours] of [['N of the payments themselves', (s, t) => paid[s].findLast(p => p[0] <= t)?.[1]], ['N at the end of the month before', s => N0[s] ?? 4], ['N always 4', () => 4], ['N always 8', () => 8]]) {
  let n = 0, same = 0, yes = 0, mine = 0, both = 0; const off = [], odd = []; for (const s in paid) for (let t = A + DAY; t <= B; t += DAY) {
    let a = 0, k = 0, b = 0, q = 0; for (let h = 0; h < 72; h++) { const u = t - h * H, p = paid[s].findLast(x => x[0] <= u); if (p && u - p[0] < 9 * H) { a += p[2] * 8760 / p[1]; k++; } } if (k < 65) continue; const N = hours(s, t); for (let u = t; u > t - 3 * DAY; u -= N * H) { const r = rate(s, u, N); if (r === r) { b += r; q++; } } if (q < 72 / N * .9) continue;
    const x = b / q, y = a / k, X = x <= -.2, Y = y <= -.2; n++; same += X === Y; yes += Y; mine += X; both += X && Y; off.push(Math.abs(x - y)); if (X !== Y) odd.push(`${s} ${iso(t)} ${pc(x)} for ${pc(y)}`); }
  console.log(`\n${what}: ${n} days of coins, the same answer on ${pc(same / n)}; -20% or less: paid ${yes}, worked out ${mine}, both ${both} (${pc(both / yes)} of the ones paid, ${pc(both / mine)} of the ones worked out); off by ${pc(med(off))} a year in the middle\n   not the same: ${odd.slice(0, 14).join('; ')}`);
}
}
