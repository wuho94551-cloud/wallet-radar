// The table of the backtest with KuCoin's funding in place of Binance's. For research/venue_test.mjs, where the criteria are.
// node research/venue_cut.mjs <hist.bin> <kc-0.json.gz,...> <out.bin>        (kc: venue_fetch.mjs)
//
// fund: the last rate that was paid on KuCoin, per year by the hours since the payment before (8 at most), carried until the next one. NaN while KuCoin has no contract of that name, or one whose last daily close is not within 10% of Binance's.
// More columns: fundB, Binance's funding as it was there before; kv, dollars traded on KuCoin in the last whole day.
import fs from 'node:fs';
import zlib from 'node:zlib';

const [, , FILE, KCS, OUT] = process.argv, fd = fs.openSync(FILE, 'r'), at = (n, p) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, p); return b; }, hl = at(4, 0).readUInt32LE(0), head = JSON.parse(at(hl, 4)), { T0, N, syms, F } = head, DAYS = Math.ceil(N / 24);
const P = KCS.split(',').map(f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)))), kc = Object.assign({}, ...P.map(p => p.c)); for (const p of P) if (p.T0 !== T0) throw new Error('another beginning');
const text0 = JSON.stringify({ ...head, F: [...F, 'fundB', 'kv'] }), text = Buffer.concat([Buffer.from(text0), Buffer.alloc((4 - (4 + Buffer.byteLength(text0)) % 4) % 4, 32)]), out = fs.openSync(OUT, 'w'), n4 = Buffer.alloc(4); n4.writeUInt32LE(text.length); fs.writeSync(out, n4); fs.writeSync(out, text);
const col = (b, f) => new Float32Array(b.buffer, b.byteOffset + F.indexOf(f) * N * 4, N), mid = v => { const a = [...v].sort((x, y) => x - y); return (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2; }, on = new Set(head.uni.flat()), none = [], other = [], mixed = []; let found = 0, hours = 0, lost = 0;
for (let s = 0; s < syms.length; s++) {
  const b = Buffer.alloc(N * 4 * F.length); fs.readSync(fd, b, 0, b.length, 4 + hl + s * b.length); const px = col(b, 'px'), fund = col(b, 'fund'), old = fund.slice(), kv = new Float32Array(N).fill(NaN); fund.fill(NaN);
  let best = null; for (const o of kc[syms[s]] || []) {
    // the close of day d is the price at hour (d + 1) * 24
    const q = new Map(o.d.filter(([d]) => px[(d + 1) * 24] > 0).map(([d, c]) => [d, c / px[(d + 1) * 24]])); if (!q.size) continue; const k = 10 ** Math.round(Math.log10(mid(q.values()))), good = new Set([...q].filter(([, r]) => Math.abs(r / k - 1) <= .1).map(([d]) => d)); if (!best || good.size > best.good.size) best = { o, good, all: q.size };
  }
  if (on.has(s)) { if (!kc[syms[s]]) none.push(syms[s]); else if (!best || best.good.size < best.all / 2) other.push(syms[s]); else { found++; if (best.good.size < best.all * .95) mixed.push(`${syms[s]} ${best.good.size}/${best.all}`); } }
  if (best) {
    const { o, good } = best, vol = new Map(o.d.map(([d, , v]) => [d, v])), last = new Int32Array(DAYS + 1).fill(-1e6), ok = new Uint8Array(DAYS + 1); for (let d = 1; d <= DAYS; d++) { const y = d - 1; if (o.d.length && vol.has(y) && px[(y + 1) * 24] > 0) { last[d] = y; ok[d] = good.has(y) ? 1 : 0; } else if (d > 1) { last[d] = last[d - 1]; ok[d] = ok[d - 1]; } if (d - last[d] > 4) ok[d] = 0; }   // the day before counts; where it is missing, the ones before that, three of them at most
    for (let k = 1; k < o.t.length; k++) { const gap = Math.min(8, o.t[k] - o.t[k - 1]), rate = o.r[k] / 1e8 * 8760 / gap, end = Math.min(N, o.t[k] + 10, k + 1 < o.t.length ? o.t[k + 1] : N); for (let i = o.t[k]; i < end; i++) { if (!ok[Math.floor(i / 24)]) { lost++; continue; } fund[i] = rate; if (on.has(s)) hours++; } }
    for (let i = 24; i < N; i++) { const v = vol.get(Math.floor(i / 24) - 1); if (v != null && ok[Math.floor(i / 24)]) kv[i] = v; }
  }
  fs.writeSync(out, b); for (const x of [old, kv]) fs.writeSync(out, Buffer.from(x.buffer));
}
fs.closeSync(out); console.log(`${found} of ${on.size} contracts that are ever on the list have their coin on KuCoin, ${(hours / 1e6).toFixed(2)} million hours with its funding, ${lost} hours left out because the price was another\nno such name there: ${none.join(' ')}\nanother coin of that name: ${other.join(' ')}\npartly: ${mixed.join(', ')}`);
