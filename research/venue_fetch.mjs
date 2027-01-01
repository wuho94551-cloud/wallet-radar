// What was paid in funding on KuCoin's futures, and their daily prices, for every contract that is ever on the list of the backtest. For research/venue_cut.mjs.
// node research/venue_fetch.mjs <hist.bin> <out.json.gz> [shard/shards]
// Out: { T0, c: { Binance's symbol: [{ id: KuCoin's symbol, d: [[days from T0, close, dollars traded], ...], t: [hours from T0, ...], r: [rate in 1e-8, ...] }, ...] } }, the rate as it was paid at that hour, oldest first
// A name that KuCoin has more than once (by the piece and in thousands) is kept more than once, and a name need not be the same coin: venue_cut.mjs compares the prices.
import fs from 'node:fs';
import zlib from 'node:zlib';

const [, , HIST, OUT, PART = '0/1'] = process.argv, [part, parts] = PART.split('/').map(Number), API = process.env.KC || 'https://api-futures.kucoin.com', H = 36e5, DAY = 24 * H, sleep = ms => new Promise(r => setTimeout(r, ms));
const fd = fs.openSync(HIST, 'r'), at = (n, p) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, p); return b; }, head = JSON.parse(at(at(4, 0).readUInt32LE(0), 4)), { T0, N, syms } = head, END = T0 + N * H, on = [...new Set(head.uni.flat())].map(s => syms[s]).sort(), mine = on.filter((_, k) => k % parts === part);
// 2,000 of weight are allowed in 30 seconds without a key; 5 for a call of funding, 3 for prices. 100 ms between two calls keep it below 1,500
let calls = 0, next = 0, slow = 0;
async function get(path) {
  for (let k = 0; ; k++) {
    const w = next - Date.now(); next = Math.max(next, Date.now()) + 100; if (w > 0) await sleep(w);
    try {
      calls++; const r = await fetch(API + path, { signal: AbortSignal.timeout(30000) }), j = await r.json().catch(() => null);
      if (r.status === 429 || j?.code === '429000') { slow++; await sleep(Math.min(31000, +(r.headers.get('gw-ratelimit-reset')) || 31000)); throw new Error('too many calls'); }
      if (r.status >= 500 || !j) throw new Error('HTTP ' + r.status);
      return j.code === '200000' ? j.data || [] : { no: `${r.status} ${j.code} ${j.msg}` };   // a contract that is not there is an answer too
    } catch (e) { if (k >= 6) throw new Error(`${path}: ${e.message}`); await sleep(1000 * 2 ** k); }
  }
}
const names = s => { const b = s.slice(0, -4), k = b.match(/^(10+|1M)(?=[A-Z])/)?.[0], bare = k ? b.slice(k.length) : b; return [...new Set(b === 'BTC' ? ['XBT'] : [b, bare, '1000' + bare, '10000' + bare, '1000000' + bare])].map(x => x + 'USDTM'); };
const c = {}, said = {}; let rows = 0;
async function one(s) {
  const got = []; for (const id of names(s)) {
    // the last 200 days first: where it says that there is no such contract, the rest need not be asked
    const d = []; let none = null, empty = 0; for (let b = END; b > T0; b -= 200 * DAY) { const q = await get(`/api/v1/kline/query?symbol=${encodeURIComponent(id)}&granularity=1440&from=${Math.max(T0, b - 200 * DAY)}&to=${b - 1}`); if (q.no) { none = q.no; break; } for (const x of q) if (x[0] >= T0 && x[0] < END && +x[4] > 0) d.push([Math.round((x[0] - T0) / DAY), +x[4], Math.round(+x[6])]); empty = q.length ? 0 : empty + 1; if (d.length && empty) break; }
    if (none) { said[none.replace(/[A-Z0-9]+USDTM/g, '*')] = (said[none.replace(/[A-Z0-9]+USDTM/g, '*')] || 0) + 1; continue; } if (!d.length) continue;
    d.sort((x, y) => x[0] - y[0]); const t = new Map(), from = T0 + d[0][0] * DAY;
    // at most 100 rows come at once, the newest ones of the span
    for (let b = END - 1; b >= from;) { const a = Math.max(from, b - 40 * DAY), q = await get(`/api/v1/contract/funding-rates?symbol=${encodeURIComponent(id)}&from=${a}&to=${b}`); if (q.no) { said[q.no] = (said[q.no] || 0) + 1; break; } for (const x of q) t.set(Math.round((x.timepoint - T0) / H), Math.round(x.fundingRate * 1e8)); const low = Math.min(...q.map(x => x.timepoint)); b = q.length >= 100 && low > a ? low - 1 : a - 1; }
    const k = [...t.keys()].filter(i => i >= 0 && i < N).sort((x, y) => x - y); got.push({ id, d, t: k, r: k.map(i => t.get(i)) }); rows += k.length;
  }
  if (got.length) c[s] = got;
}
let k = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (k < mine.length) await one(mine[k++]); }));
fs.writeFileSync(OUT, zlib.gzipSync(JSON.stringify({ T0, c })));
const all = Object.values(c).flat(), gap = []; for (const o of all) for (let i = 1; i < o.t.length; i++) gap.push(o.t[i] - o.t[i - 1]); const by = {}; for (const g of gap) by[g] = (by[g] || 0) + 1;
console.log(`${on.length} contracts on the list, this part ${mine.length}, ${Object.keys(c).length} of them with a name on KuCoin (${all.length} contracts there), ${rows} payments, ${calls} calls, told to wait ${slow} times`);
console.log('hours between two payments: ' + Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([g, n]) => `${g} h ${n}`).join(', ')); console.log('no answer: ' + JSON.stringify(said)); console.log('names not there: ' + mine.filter(s => !c[s]).join(' '));
console.log('first and last: ' + Object.entries(c).slice(0, 12).map(([s, v]) => v.map(o => `${s} ${o.id} ${o.d.length} days of prices ${new Date(T0 + o.d[0][0] * DAY).toISOString().slice(0, 10)} to ${new Date(T0 + o.d.at(-1)[0] * DAY).toISOString().slice(0, 10)}, ${o.t.length} payments ${o.t.length ? new Date(T0 + o.t[0] * H).toISOString().slice(0, 13) : '-'} to ${o.t.length ? new Date(T0 + o.t.at(-1) * H).toISOString().slice(0, 13) : '-'}`).join('; ')).join(' | '));
