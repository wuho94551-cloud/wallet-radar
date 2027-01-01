// What is said to tell whether the whole market runs hot or cold, day by day: the Fear & Greed index (alternative.me, since 2018), all stablecoins in circulation (DefiLlama, since 2017) and what longs pay on
// Binance's perpetuals (the tables of fetch.mjs). For research/heat_test.mjs.
// node research/heat_fetch.mjs <out.json> <old.bin> <hist.bin>
import fs from 'node:fs';

const [, , OUT, ...TABLES] = process.argv, H = 36e5, DAY = 864e5, get = async u => { for (let k = 0; ; k++) try { const r = await fetch(u, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } catch (e) { if (k > 4) throw new Error(`${u}: ${e.message}`); await new Promise(f => setTimeout(f, 1500 * 2 ** k)); } };
const fng = (await get(process.env.FNG || 'https://api.alternative.me/fng/?limit=0')).data.map(x => [Math.round(x.timestamp * 1e3 / DAY), +x.value]).sort((a, b) => a[0] - b[0]);
const coins = (await get(process.env.STABLE || 'https://stablecoins.llama.fi/stablecoincharts/all')).map(x => [Math.round(x.date * 1e3 / DAY), +(x.totalCirculating?.peggedUSD ?? NaN)]).filter(x => x[1] > 0).sort((a, b) => a[0] - b[0]);
const median = v => { const a = [...v].sort((x, y) => x - y); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : NaN; };
// the coins of the month's list: the average rate of the last 72 hours of each, and of these the middle one. Day d stands for what was known when it was over
const pay = {};
for (const f of TABLES) {
  const fd = fs.openSync(f), rd = (n, at) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; }, hl = rd(4, 0).readUInt32LE(0), { T0, N, syms, F, uni, mStart } = JSON.parse(rd(hl, 4)), sum = new Map(), W = F.indexOf('fund');
  for (const j of new Set(uni.flat())) { const b = rd(N * 4, 4 + hl + (j * F.length + W) * N * 4), a = new Float32Array(b.buffer, b.byteOffset, N), s = new Float64Array(N + 1), n = new Int32Array(N + 1); for (let i = 0; i < N; i++) { const ok = a[i] === a[i]; s[i + 1] = s[i] + (ok ? a[i] : 0); n[i + 1] = n[i] + ok; } sum.set(j, [s, n]); }
  for (let i = 96; i < N; i += 24) { const m = mStart.findLastIndex(t => t <= T0 + i * H), L = uni[Math.min(m, uni.length - 1)], v = []; for (const j of L) { const [s, n] = sum.get(j), k = n[i + 1] - n[i - 71]; if (k >= 65) v.push((s[i + 1] - s[i - 71]) / k); } if (v.length >= 10) pay[(T0 + i * H) / DAY - 1] = [+median(v).toFixed(5), v.length]; }
  console.log(`${f}: ${syms.length} coins, ${new Date(T0).toISOString().slice(0, 7)} to ${new Date(T0 + (N - 1) * H).toISOString().slice(0, 10)}`);
}
const iso = d => new Date(d * DAY).toISOString().slice(0, 10), P = Object.entries(pay).map(([d, v]) => [+d, ...v]).sort((a, b) => a[0] - b[0]);
fs.writeFileSync(OUT, JSON.stringify({ fng, coins, pay: P }));
for (const [n, a] of [['fear and greed', fng], ['stablecoins', coins], ['what longs pay', P]]) { let gaps = 0; for (let k = 1; k < a.length; k++) gaps += a[k][0] - a[k - 1][0] !== 1; console.log(`${n}: ${a.length} days, ${iso(a[0][0])} to ${iso(a.at(-1)[0])}, ${gaps} places with days missing; first ${a[0].slice(1)}, last ${a.at(-1).slice(1)}`); }
