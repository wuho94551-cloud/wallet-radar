// Binance's spot market hour by hour, next to the futures table of fetch.mjs, for research/spot_test.mjs.
// node research/spot_fetch.mjs <hist.bin> <out.bin>
//
// For every contract of that table: price and traded dollars of its USDT pair, in the months it was on the list and the two before them. Pairs that have been
// taken down since are in the archive too. A month counts only when the price was that of the contract, because a name can be given to another coin.
// Row i is again the state at T0 + i hours: the candle that opened an hour before has just ended.
// DAILY=2026-12 reads the files of that month's days, as in fetch.mjs.
import fs from 'node:fs';
import zlib from 'node:zlib';

const [, , HIST, OUT] = process.argv, BASE = process.env.BASE || 'https://data.binance.vision/', LIST = process.env.LIST || 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision', POOL = +(process.env.POOL || 80), H = 36e5, DIR = 'data/spot/monthly/klines/', DAILY = (process.env.DAILY || '').split(',').filter(Boolean);
const fd = fs.openSync(HIST), rd = (n, at) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; }, hl = rd(4, 0).readUInt32LE(0), { T0, N, months, mStart, syms, F, uni } = JSON.parse(rd(hl, 4));
const price = j => { const b = rd(N * 4, 4 + hl + (j * F.length + F.indexOf('px')) * N * 4); return new Float32Array(b.buffer, b.byteOffset, N); }, row = t => Math.round((t - T0) / H);

let reqs = 0, bytes = 0, missing = 0;
async function get(url) {
  for (let k = 0; ; k++) try {
    const r = await fetch(url, { signal: AbortSignal.timeout(60000) }); reqs++;
    if (r.status === 404) { missing++; await r.arrayBuffer(); return null; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const b = Buffer.from(await r.arrayBuffer()); bytes += b.length; return b;
  } catch (e) { if (k >= 5) throw new Error(`${url}: ${e.message}`); await new Promise(f => setTimeout(f, 500 * 2 ** k)); }
}
function unzip(b) {
  let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--;
  const cd = b.readUInt32LE(e + 16), size = b.readUInt32LE(cd + 20), p = 30 + b.readUInt16LE(26) + b.readUInt16LE(28), raw = b.subarray(p, p + size);
  return (b.readUInt16LE(8) ? zlib.inflateRawSync(raw) : raw).toString('latin1');
}

/* every pair that was ever there */
const there = new Set(); for (let marker = ''; ;) {
  const x = (await get(`${LIST}?delimiter=/&prefix=${encodeURIComponent(DIR)}${marker ? '&marker=' + encodeURIComponent(marker) : ''}`)).toString(), got = [...x.matchAll(/<CommonPrefixes><Prefix>([^<]+)<\/Prefix>/g)].map(m => m[1]);
  for (const p of got) there.add(p.split('/').at(-2)); if (!/<IsTruncated>true/.test(x) || !got.length) break; marker = x.match(/<NextMarker>([^<]+)</)?.[1] || got.at(-1);
}
/* which pairs could be a contract's: the same name, the name without its thousands, or the one it has on the spot market. The price decides, month by month */
const OTHER = { LUNA2: ['LUNA'], DODOX: ['DODO'], RAYSOL: ['RAY'] };
const pairs = s => { const b = s.slice(0, -4), m = b.match(/^(1000000|10000|1000|1M)(?=[A-Z])(.+)$/); return [[b, 1], ...(m ? [[m[2], m[1] === '1M' ? 1e6 : +m[1]]] : []), ...(OTHER[b] || []).map(x => [x, 1])].filter(([x]) => there.has(x + 'USDT')); };
const need = syms.map((_, j) => months.map((_, k) => [0, 1, 2].some(d => uni[k + d]?.includes(j)))), C = syms.map(s => pairs(s).map(([b, x]) => ({ b, x, px: new Float32Array(N).fill(NaN), qv: new Float32Array(N).fill(NaN) })));
console.log(`${there.size} pairs in the archive, ${[...there].filter(s => s.endsWith('USDT')).length} in USDT; ${C.filter(c => c.length).length} of ${syms.length} contracts have one of that name`);

const jobs = [], file = (o, url) => jobs.push(async () => {
  const b = await get(BASE + url); if (!b) return;
  for (const l of unzip(b).split('\n')) { const v = l.split(','); let t = +v[0]; if (!(t > 1e12)) continue; if (t > 1e14) t /= 1000; const i = row(t) + 1; if (i >= 0 && i < N) { o.px[i] = v[4] * o.x; o.qv[i] = +v[7]; } }
});
C.forEach((c, j) => c.forEach(o => need[j].forEach((y, k) => {
  if (!y) return; const p = `${o.b}USDT/1h/${o.b}USDT-1h-`; if (!DAILY.includes(months[k])) return file(o, `${DIR}${p}${months[k]}.zip`);
  for (let t = mStart[k]; t < mStart[k + 1]; t += 864e5) file(o, `${DIR.replace('monthly', 'daily')}${p}${new Date(t).toISOString().slice(0, 10)}.zip`);
})));
{ const t = Date.now(); let i = 0, err = 0; await Promise.all(Array.from({ length: POOL }, async () => { while (i < jobs.length) try { await jobs[i++](); } catch (e) { if (++err <= 5) console.log('failed', e.message); } })); console.log(`${jobs.length} files, ${missing} of them do not exist, ${err} failed, ${((Date.now() - t) / 1000).toFixed(0)} s, ${(bytes / 1e6).toFixed(0)} MB`); if (err) throw new Error('files are missing'); }

/* the price of each month against the contract's. A month without the contract (the second before the first on the list) goes by the month after it */
const median = v => { const a = Float64Array.from(v).sort(); return (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2; }, m = [], lost = []; let dropped = 0;
C.forEach((c, j) => {
  if (!c.length) return lost.push([j, 'no pair']); const q = price(j), px = new Float32Array(N).fill(NaN), qv = new Float32Array(N).fill(NaN), from = new Set(), off = []; let last = null;
  for (let k = months.length - 1; k >= 0; k--) {
    const a = row(mStart[k]) + 1, b = row(mStart[k + 1]); if (!need[j][k]) { last = null; continue; } let best = null, seen = 0;
    for (const o of c) { const r = []; let n = 0; for (let i = a; i <= b; i++) { n += o.qv[i] >= 0; if (o.px[i] > 0 && q[i] > 0) r.push(o.px[i] / q[i] - 1); } seen = Math.max(seen, r.length); if (r.length >= 24) { const d = median(r); if (Math.abs(d) < .03 && (!best || Math.abs(d) < Math.abs(best.d))) best = { o, d }; else if (Math.abs(d) >= .03) off.push([months[k], o.b, d]); } else if (n && o === last && !best) best = { o, d: 0 }; }
    if (best) { px.set(best.o.px.subarray(a, b + 1), a); qv.set(best.o.qv.subarray(a, b + 1), a); from.add(best.o.b); } else if (seen >= 24) dropped++; last = best?.o || null;
  }
  if (from.size) m.push({ j, from: [...from], px, qv }); else lost.push([j, off.length ? `${off[0][1]} ${(off[0][2] * 100).toFixed(0)}% away` : 'no trades in those months']);
  if (off.length && from.size) console.log(`${syms[j]}: ${off.length} months at another price, ${off.slice(0, 3).map(([k, b, d]) => `${k} ${b} ${(d * 100).toFixed(1)}%`).join(', ')}`);
});
const head = Buffer.from(JSON.stringify({ T0, N, m: m.map(({ j, from }) => ({ j, from })), lost })), len = Buffer.alloc(4), w = fs.openSync(OUT, 'w'); len.writeUInt32LE(head.length);
fs.writeSync(w, len); fs.writeSync(w, head); for (const o of m) for (const a of [o.px, o.qv]) fs.writeSync(w, Buffer.from(a.buffer));
fs.closeSync(w); console.log(`wrote ${m.length} pairs x ${N} hours, ${(fs.statSync(OUT).size / 1e6).toFixed(0)} MB; ${lost.length} contracts without one, ${dropped} months dropped for their price, ${reqs} requests`);
