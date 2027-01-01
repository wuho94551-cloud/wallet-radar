// The first half year of every coin that came to Binance's USDT futures since December 2022: hourly close, volume and funding, for research/young_test.mjs
// node research/young_fetch.mjs <hist.bin> <out.bin>      (hist.bin only tells the hours, so that both tables have the same)
import fs from 'node:fs';
import zlib from 'node:zlib';

const BASE = process.env.BASE || 'https://data.binance.vision/', LIST = process.env.LIST || 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision', POOL = +(process.env.POOL || 60), UM = 'data/futures/um/', H = 36e5;
const [,, HIST, OUT = 'young.bin'] = process.argv, fd = fs.openSync(HIST), l4 = Buffer.alloc(4); fs.readSync(fd, l4, 0, 4, 0); const hb = Buffer.alloc(l4.readUInt32LE(0)); fs.readSync(fd, hb, 0, hb.length, 4);
const { T0, N } = JSON.parse(hb), FROM = '2022-12', TO = new Date(T0 + (N - 1) * H - 1).toISOString().slice(0, 7), LEN = 185 * 24 + 1;   // half a year and a day
const SKIP = new Function('return ' + fs.readFileSync(new URL('./fetch.mjs', import.meta.url), 'utf8').match(/const SKIP = (new Set\([\s\S]*?\));\n/)[1])();

let bytes = 0;
async function get(url, tries = 5) {
  for (let k = 0; ; k++) try {
    const r = await fetch(url, { signal: AbortSignal.timeout(60000) }); if (r.status === 404) { await r.arrayBuffer(); return null; }
    if (!r.ok) throw new Error('HTTP ' + r.status); const b = Buffer.from(await r.arrayBuffer()); bytes += b.length; return b;
  } catch (e) { if (k >= tries - 1) throw new Error(`${url}: ${e.message}`); await new Promise(f => setTimeout(f, 500 * 2 ** k)); }
}
function unzip(b) {
  let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--;
  const cd = b.readUInt32LE(e + 16), size = b.readUInt32LE(cd + 20), p = 30 + b.readUInt16LE(26) + b.readUInt16LE(28), raw = b.subarray(p, p + size);
  return (b.readUInt16LE(8) ? zlib.inflateRawSync(raw) : raw).toString('latin1');
}
async function pool(jobs, name) { let i = 0; const t = Date.now(); await Promise.all(Array.from({ length: POOL }, async () => { while (i < jobs.length) await jobs[i++](); })); console.log(`${name}: ${jobs.length}, ${((Date.now() - t) / 1000).toFixed(0)} s, ${(bytes / 1e6).toFixed(0)} MB so far`); }
async function ls(prefix, tag) {
  const out = []; let marker = '';
  for (;;) {
    const x = (await get(`${LIST}?delimiter=/&prefix=${encodeURIComponent(prefix)}${marker ? '&marker=' + encodeURIComponent(marker) : ''}`)).toString();
    const got = [...x.matchAll(tag === 'dir' ? /<CommonPrefixes><Prefix>([^<]+)<\/Prefix>/g : /<Key>([^<]+)<\/Key>/g)].map(m => m[1]); out.push(...got);
    if (!/<IsTruncated>true/.test(x)) return out; marker = x.match(/<NextMarker>([^<]+)</)?.[1] || got.at(-1); if (!marker) return out;
  }
}
const next = (m, k) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + k, 1)); return d.toISOString().slice(0, 7); };

const all = (await ls(UM + 'monthly/klines/', 'dir')).map(p => p.split('/').at(-2)).filter(s => /^[^_]+USDT$/.test(s) && !SKIP.has(s)), first = {};
await pool(all.map(s => async () => { const m = (await ls(`${UM}monthly/klines/${s}/1h/`)).map(k => k.match(/-1h-(\d{4}-\d{2})\.zip$/)?.[1]).filter(Boolean).sort()[0]; if (m >= FROM && m <= TO) first[s] = m; }), 'contracts looked up');
const syms = Object.keys(first).sort(), C = {}, jobs = [];
for (const s of syms) {
  const rows = [], pay = []; C[s] = { rows, pay };
  for (let k = 0; k < 8; k++) { const m = next(first[s], k); if (m > TO) break;
    jobs.push(async () => { const b = await get(`${BASE}${UM}monthly/klines/${s}/1h/${s}-1h-${m}.zip`); if (!b) return; for (const l of unzip(b).split('\n')) { if (!(l.charCodeAt(0) >= 48 && l.charCodeAt(0) <= 57)) continue; const v = l.split(','); let t = +v[0]; if (t > 1e14) t /= 1000; rows.push([Math.round((t - T0) / H) + 1, +v[4], +v[7]]); } });   // known when the hour is over
    jobs.push(async () => { const b = await get(`${BASE}${UM}monthly/fundingRate/${s}/${s}-fundingRate-${m}.zip`); if (!b) return; for (const l of unzip(b).split('\n')) { const v = l.split(','); if (+v[0] > 1e12) pay.push([Math.round((+v[0] - T0) / H), +v[2]]); } });
  }
}
await pool(jobs, 'files');
const spot = {};   // the first month of the coin's own pair on the spot market, where it has one
await pool(syms.map(s => async () => { const n = s.replace(/^(1000000|10000|1000|1M)(?=[A-Z])/, ''), m = (await ls(`data/spot/monthly/klines/${n}/1mo/`)).map(k => k.match(/-1mo-(\d{4}-\d{2})\.zip$/)?.[1]).filter(Boolean).sort()[0]; spot[s] = m || null; }), 'spot pairs looked up');
const w = fs.openSync(OUT, 'w'), at = {}, F = ['px', 'qv', 'fund'];   // fund: what was paid at that hour, as a share of the position
for (const s of syms) { const r = C[s].rows.filter(r => r[2] > 0).sort((a, b) => a[0] - b[0]); if (r.length) at[s] = r[0][0]; }
const keep = syms.filter(s => at[s] !== undefined), head = Buffer.from(JSON.stringify({ T0, N, LEN, F, syms: keep, at: keep.map(s => at[s]), spot: keep.map(s => spot[s]) })), len = Buffer.alloc(4); len.writeUInt32LE(head.length); fs.writeSync(w, len); fs.writeSync(w, head);
for (const s of keep) {   // row 0 is the end of the first hour with a trade
  const px = new Float32Array(LEN).fill(NaN), qv = new Float32Array(LEN).fill(NaN), fund = new Float32Array(LEN).fill(0);
  for (const [i, p, q] of C[s].rows) { const k = i - at[s]; if (k >= 0 && k < LEN) { px[k] = p; qv[k] = q; } }
  for (const [i, f] of C[s].pay) { const k = i - at[s]; if (k >= 0 && k < LEN) fund[k] += f; }
  for (const a of [px, qv, fund]) fs.writeSync(w, Buffer.from(a.buffer));
}
fs.closeSync(w); console.log(`wrote ${keep.length} coins x ${LEN} hours, ${syms.length - keep.length} without a trade, ${(fs.statSync(OUT).size / 1e6).toFixed(0)} MB`);
