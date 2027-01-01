// How thick the order book of Binance's USDT perpetuals was: once a day, for every coin of the futures table of fetch.mjs, in dollars within 1% to 5% below and above the price. For research/depth_test.mjs.
// node research/depth_fetch.mjs <hist.bin> <out.bin> <part> <parts>          or: node research/depth_fetch.mjs probe SYMBOL DAY [SYMBOL DAY ...] to see what the files look like
//
// Binance keeps the depth of every 30 seconds since January 2023, half a megabyte for each coin and day. Only the beginning of each file is asked for (Range) and unpacked as far as it goes: the readings from
// 00:05 UTC on, half an hour or so, are averaged. That is what could be known at 01:00. Out: header {D0, ND, cols, m: [[j, symbol], ...]}, then for each coin ND rows of cols floats (NaN where there is nothing).
import fs from 'node:fs';
import zlib from 'node:zlib';

const BASE = process.env.BASE || 'https://data.binance.vision/', HEAD = +(process.env.HEAD || 12288), POOL = +(process.env.POOL || 80), DAY = 864e5, PCT = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5], COLS = [...PCT.map(p => (p < 0 ? 'b' : 'a') + Math.abs(p)), 'n', 'min'];
let reqs = 0, bytes = 0, missing = 0;
async function head(url) {
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { range: `bytes=0-${HEAD - 1}` } }); reqs++; if (r.status === 404) { missing++; await r.arrayBuffer(); return null; } if (r.status !== 206 && r.status !== 200) throw new Error('HTTP ' + r.status);
      const b = Buffer.from(await r.arrayBuffer()); bytes += b.length; return b;
    } catch (e) { if (k >= 5) throw new Error(`${url}: ${e.message}`); await new Promise(f => setTimeout(f, 400 * 2 ** k)); }
  }
}
// the first lines of a zipped file of which only the beginning is there; the last one may be cut and is dropped
export function lines(b) { if (b.readUInt32LE(0) !== 0x04034b50) throw new Error('not a zip'); const p = 30 + b.readUInt16LE(26) + b.readUInt16LE(28), raw = b.subarray(p), t = b.readUInt16LE(8) ? zlib.inflateRawSync(raw, { finishFlush: zlib.constants.Z_SYNC_FLUSH }) : raw; return t.toString('latin1').split('\n').slice(0, -1); }
const url = (s, d) => `${BASE}data/futures/um/daily/bookDepth/${s}/${s}-bookDepth-${d}.zip`, iso = t => new Date(t).toISOString().slice(0, 10);

if (process.argv[2] === 'probe') {
  const a = process.argv.slice(3); for (let k = 0; k < a.length; k += 2) {
    const b = await head(url(a[k], a[k + 1])); if (!b) { console.log(a[k], a[k + 1], 'no file'); continue; } const L = lines(b), rows = L.slice(1).map(l => l.split(',')), times = [...new Set(rows.map(r => r[0]))];
    console.log(`\n== ${a[k]} ${a[k + 1]}: ${b.length} bytes, ${L.length} lines, ${times.length} times from ${times[0]} to ${times.at(-1)}, steps ${[...new Set(rows.map(r => r[1]))].join(' ')}`); console.log(L.slice(0, 14).join('\n'));
  }
  process.exit(0);
}

const [, , HIST, OUT, PART, PARTS] = process.argv, fd = fs.openSync(HIST), rd = (n, at) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; }, hl = rd(4, 0).readUInt32LE(0), { T0, syms, uni, mStart } = JSON.parse(rd(hl, 4));
const D0 = Math.round(Date.UTC(2023, 0, 1) / DAY), ND = Math.round(mStart.at(-1) / DAY) - D0, need = {}, W = COLS.length;
// the days of a coin: the months it is on the list, and the month before each of them, for what is usual in it
for (let m = 1; m < uni.length; m++) for (const j of uni[m]) for (const q of [m - 1, m]) for (let d = mStart[q] / DAY - D0; d < mStart[q + 1] / DAY - D0; d++) if (d >= 0) (need[j] ??= new Set()).add(d);
const mine = Object.keys(need).map(Number).sort((a, b) => a - b).filter((_, k) => k % +PARTS === +PART), A = Object.fromEntries(mine.map(j => [j, new Float32Array(ND * W).fill(NaN)])), jobs = mine.flatMap(j => [...need[j]].map(d => [j, d])), t0 = Date.now(); let i = 0, err = 0, odd = 0;
await Promise.all(Array.from({ length: POOL }, async () => {
  while (i < jobs.length) {
    const [j, d] = jobs[i++]; if (i % 20000 === 0) console.log(`${i} of ${jobs.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s, ${(bytes / 1e6).toFixed(0)} MB, ${missing} missing`);
    try {
      const b = await head(url(syms[j], iso((D0 + d) * DAY))); if (!b) continue; const s = new Float64Array(10), n = new Float64Array(10), t = new Set(), from = (D0 + d) * DAY + 5 * 6e4; let last = 0;
      for (const l of lines(b).slice(1)) { const v = l.split(','), q = Date.parse(v[0].replace(' ', 'T') + 'Z'), c = PCT.indexOf(+v[1]); if (c < 0 || !(q >= from && q < from + 54 * 6e4) || !(+v[3] >= 0)) continue; s[c] += +v[3]; n[c]++; t.add(q); last = Math.max(last, q); }
      if (!t.size) { odd++; continue; } const o = A[j].subarray(d * W, (d + 1) * W); for (let c = 0; c < 10; c++) o[c] = n[c] ? s[c] / n[c] : NaN; o[10] = t.size; o[11] = (last - from) / 6e4;
    } catch (e) { if (++err <= 5) console.log('failed', e.message); }
  }
}));
if (err > jobs.length * .002) throw new Error('too many failures: ' + err);
const h = Buffer.from(JSON.stringify({ D0, ND, cols: COLS, m: mine.map(j => [j, syms[j]]) })), pad = (4 - (4 + h.length) % 4) % 4, H2 = Buffer.concat([h, Buffer.alloc(pad, 32)]), l = Buffer.alloc(4); l.writeUInt32LE(H2.length); fs.writeFileSync(OUT, Buffer.concat([l, H2, ...mine.map(j => Buffer.from(A[j].buffer))]));
console.log(`${mine.length} coins, ${jobs.length} days of a coin, ${missing} without a file, ${odd} without a reading in time, ${err} failed; ${reqs} requests, ${(bytes / 1e6).toFixed(0)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
