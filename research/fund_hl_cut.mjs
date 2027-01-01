// The table of here_cut.mjs with Hyperliquid's funding in place of Binance's. For research/fund_hl_test.mjs, where the criteria are, and for every script that made the numbers on the page.
// node research/fund_hl_cut.mjs <here.bin> <hf-0.json.gz,...> <hd-0.json.gz,...> <out.bin>        (hf: fund_hl_fetch.mjs, hd: chart_hl_fetch.mjs)
//
// fund: the rate that Hyperliquid's longs paid in this hour, per year. oi: such that oi * px is $5M or more where the coin traded $1.5M a day or more on Hyperliquid in the 30 whole days before (rule 2 there).
// Two more columns keep what was there before: fundB and oiB, Binance's funding and open interest.
import fs from 'node:fs';
import zlib from 'node:zlib';

const [, , FILE, HFS, HDS, OUT] = process.argv, fd = fs.openSync(FILE, 'r'), at = (n, p) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, p); return b; }, hl = at(4, 0).readUInt32LE(0), head = JSON.parse(at(hl, 4)), { T0, N, syms, F } = head, H = 36e5, DAY = 864e5;
const load = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f))), A = HFS.split(',').map(load), B = HDS.split(',').map(load), rate = Object.assign({}, ...A.map(p => p.c)), daily = Object.assign({}, ...B.map(p => p.c)), off = Math.round((A[0].T0 - T0) / H), D0 = B[0].D0;
// the same names as in here_cut.mjs, which has already left out of the lists what has another price there
const names = s => { const b = s.slice(0, -4), k = b.match(/^(10+|1M)(?=[A-Z])/)?.[0]; return k === '1000' ? ['k' + b.slice(4), b.slice(4)] : k ? [b.slice(k.length), b] : [b]; };
const text0 = JSON.stringify({ ...head, F: [...F, 'fundB', 'oiB'] }), text = Buffer.concat([Buffer.from(text0), Buffer.alloc((4 - (4 + Buffer.byteLength(text0)) % 4) % 4, 32)]), out = fs.openSync(OUT, 'w'), n4 = Buffer.alloc(4); n4.writeUInt32LE(text.length); fs.writeSync(out, n4); fs.writeSync(out, text);
const col = (b, f) => new Float32Array(b.buffer, b.byteOffset + F.indexOf(f) * N * 4, N), on = new Set(head.uni.flat()), no = []; let found = 0, hours = 0;
for (let s = 0; s < syms.length; s++) {
  const b = Buffer.alloc(N * 4 * F.length); fs.readSync(fd, b, 0, b.length, 4 + hl + s * b.length); const px = col(b, 'px'), fund = col(b, 'fund'), oi = col(b, 'oi'), oldF = fund.slice(), oldO = oi.slice(); fund.fill(NaN); oi.fill(NaN);
  const q = names(syms[s]).find(x => daily[x]), r = q && rate[q], v = q && daily[q].v; if (on.has(s)) { if (r) found++; else no.push(syms[s]); }
  if (r) for (let k = 1, i = r[0] + off; k < r.length; k++, i++) if (i >= 0 && i < N && r[k] !== null) { fund[i] = r[k] / 1e10 * 8760; if (on.has(s)) hours++; }
  if (v) { let t = 0, n = 0, last = -1; for (let i = 0; i < N; i++) { const d = Math.floor((T0 + i * H - D0) / DAY); for (; last < d - 1;) { last++; if (v[last] != null) { t += v[last]; n++; } if (last >= 30 && v[last - 30] != null) { t -= v[last - 30]; n--; } } if (n && px[i] > 0) oi[i] = t / n / 1.5e6 * 5e6 / px[i]; } }   // the 30 whole days before this one, as far as the coin had been there
  fs.writeSync(out, b); for (const x of [oldF, oldO]) fs.writeSync(out, Buffer.from(x.buffer));
}
fs.closeSync(out); console.log(`${found} of ${on.size} contracts that are ever on the list have Hyperliquid's funding, ${(hours / 1e6).toFixed(2)} million hours${no.length ? '; none for ' + no.join(', ') : ''}`);
