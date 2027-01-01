// The table of prices with only those coins on its list that were on Hyperliquid when the month began, so that every script that made the numbers on the page can be run again as it is, on the coins that the page is about.
// node research/here_cut.mjs <hist.bin> <hd-0.json.gz,...> <out.bin>        (hd: chart_hl_fetch.mjs)
//
// WRITTEN DOWN BEFORE ANY OF IT WAS COUNTED (2027-01-01). chart_here.mjs (run 53109736988) showed that the record on the page was too good for its coins: after 3 days any condition was right 54.5% of 9,922 times on coins that are on
// Hyperliquid and 59.6% of 8,048 times on coins that are not (4.9 standard errors apart). Every condition stays a signal by its rule 3, but by its rule 2 the page shows the record of its own coins from now on, whatever it is. So:
// 1. All numbers on the page that come from the four years are made again with the same scripts and the same rules on this table: bithumb_test.mjs, part page (PAST, how often the price itself was no higher, what a short pays), listing_test.mjs,
//    part tail (새 상장), top_test.mjs (10% down or 10% up first), age_test.mjs (how long a signal is worth something), month_test.mjs (the months, by the four old conditions). The middle is that of the coins on Hyperliquid, as on the site's own
//    scorecard. None of them is left out or chosen, and sentences on the page that no longer hold are changed or go.
// 2. What was tried and left out (PAST_OUT) keeps its numbers, those of all coins, and the page says so: nothing there is used.
// 3. The long upper wick (chart_site.mjs) passed on all coins with Binance's candles ten hours after the close. It only goes on the page if it passes the same rule 1 on these coins: with nothing else on right at least 53% of the time against
//    similar coins after 3 days with z >= 2, more than half since July 2025, and at least 55% against the list.
// 4. Everything is counted again with the other code as well. The criteria for December (month_test.mjs, month_new.mjs) stay as they are, with all coins. Next to them the page says how December was for its own coins.
//
// RESULT (runs 53110135420, 53110650197, 53110847062, results/40; all second counts are the same). 1: the numbers are on the page. 급등 56.8% behind after 3 days (59.0% with all coins), 개인 몰림 54.6 (55.4), 숏 쏠림 53.9 (55.2),
//   업비트·빗썸 급증 59.5 (60.9), 둘 이상 겹침 58.7 (61.8), 새 상장 72.8% of 136 (69.8% of 215). One thing goes: "최근까지 강함" does not meet its rule on these coins (55.5 to 55.9%, 58 were asked for). 3: the long upper wick fails.
import fs from 'node:fs';
import zlib from 'node:zlib';

const [, , FILE, HLD, OUT] = process.argv, fd = fs.openSync(FILE, 'r'), at = (n, p) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, p); return b; }, hl = at(4, 0).readUInt32LE(0), head = JSON.parse(at(hl, 4)), { T0, N, syms, F, mStart, uni } = head, H = 36e5;
const P = HLD.split(',').map(f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)))), all = Object.assign({}, ...P.map(p => p.c)), off = Math.round((P[0].D0 - T0) / (24 * H)) + 1, mid = v => { v.sort((a, b) => a - b); return v[v.length >> 1]; }, no = [];
const names = s => { const b = s.slice(0, -4), k = b.match(/^(10+|1M)(?=[A-Z])/)?.[0]; return k === '1000' ? ['k' + b.slice(4), b.slice(4)] : k ? [b.slice(k.length), b] : [b]; };
const span = syms.map((sym, s) => { const n = names(sym).find(x => all[x]), c = n && all[n].c; if (!c) return null; const b = at(N * 4, 4 + hl + (s * F.length + F.indexOf('px')) * N * 4), q = []; let a = -1, z = -1; c.forEach((x, d) => { const i = (d + off) * 24; if (!(x > 0)) return; if (a < 0) a = i; z = i; if (i >= 0 && i < N) { const p = b.readFloatLE(i * 4); if (p > 0) q.push(x / p); } });
  if (!q.length) return null; const m = mid(q), r = m / 10 ** Math.round(Math.log10(m)); if (Math.abs(r - 1) > .1) { no.push(`${sym}/${n} ${r.toFixed(2)}`); return null; } return [a, z >= N - 30 ? N : z + 1]; });
const before = uni.map(u => u.length); head.uni = uni.map((u, m) => { const r = Math.round((mStart[m] - T0) / H); return u.filter(s => span[s] && r >= span[s][0] && r < span[s][1]); });
let text = Buffer.from(JSON.stringify(head)); text = Buffer.concat([text, Buffer.alloc((4 - (4 + text.length) % 4) % 4, 32)]);
const out = fs.openSync(OUT, 'w'), n4 = Buffer.alloc(4); n4.writeUInt32LE(text.length); fs.writeSync(out, n4); fs.writeSync(out, text); const size = fs.fstatSync(fd).size, buf = Buffer.alloc(1 << 26); for (let p = 4 + hl; p < size;) { const k = fs.readSync(fd, buf, 0, Math.min(buf.length, size - p), p); fs.writeSync(out, buf, 0, k); p += k; } fs.closeSync(out);
console.log(`${span.filter(Boolean).length} of ${syms.length} contracts are on Hyperliquid at some time (another price: ${no.join(', ') || 'none'}); coins on the list, before and now: ${[3, 15, 27, 39, uni.length - 1].filter(m => uni[m]).map(m => `${new Date(mStart[m]).toISOString().slice(0, 7)} ${before[m]} ${head.uni[m].length}`).join(', ')}`);
