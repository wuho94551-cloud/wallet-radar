// Bithumb's won markets hour by hour, next to the Binance table of fetch.mjs, for research/bithumb_test.mjs. upbit_fetch.mjs for the other exchange: the file it writes has the same form.
// node research/bithumb_fetch.mjs <hist.bin> <out.bin> [shard/shards]
//
// Bithumb's API is made like Upbit's, with two differences: `to` is the clock in Seoul, and a day begins at midnight there, nine hours before the day in UTC of the same date. Only markets with a contract
// on Binance are asked for. Only markets that are still listed answer.
// The table has the close and the traded won of every hour in which the coin was on the list of fetch.mjs, a month earlier included, and the traded won per day.
// Row i is again the state at T0 + i hours: the candle that opened an hour before has just ended.
// The dollar price next to it is Binance's index (spot prices of several exchanges), because the contract itself trades below spot when shorts crowd in.
import fs from 'node:fs';
import zlib from 'node:zlib';

const [, , HIST, OUT, PART = '0/1'] = process.argv, [part, parts] = PART.split('/').map(Number), U = process.env.BITHUMB || 'https://api.bithumb.com/v1/', FX = process.env.FX || 'https://api.frankfurter.dev/v1/', BASE = process.env.BASE || 'https://data.binance.vision/';
const GAP = +(process.env.GAP || 60), H = 36e5, DAY = 864e5;   // about 16 requests a second, as listing_fetch.mjs asked without ever being told to slow down
const fd = fs.openSync(HIST), rd = (n, at) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; }, { T0, N, months, mStart, syms, uni } = JSON.parse(rd(rd(4, 0).readUInt32LE(0), 4));
const END = T0 + (N - 1) * H, D0 = T0 - 31 * DAY, ND = Math.round((END - D0) / DAY), sleep = ms => new Promise(r => setTimeout(r, ms));

let slot = 0, reqs = 0, busy = 0;
async function get(url, paced = true) {
  for (let k = 0; ; k++) {
    if (paced) { const now = Date.now(); slot = Math.max(now, slot + GAP); if (slot > now) await sleep(slot - now); }
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) }); reqs++;
      if (r.status === 429) { busy++; await r.arrayBuffer(); slot = Math.max(slot, Date.now() + 1100); if (k < 20) continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 80));
      return await r.json();
    } catch (e) { if (k >= 6) throw new Error(`${url}: ${e.message}`); await sleep(500 * 2 ** k); }
  }
}
async function pool(jobs, name, width = 10) { const t = Date.now(); let i = 0; await Promise.all(Array.from({ length: width }, async () => { while (i < jobs.length) await jobs[i++](); })); console.log(`${name}: ${jobs.length} jobs, ${((Date.now() - t) / 1000).toFixed(0)} s, ${reqs} requests so far, told to slow down ${busy} times`); }

/* which Binance contract is which won market: by name here, by price in bithumb_test.mjs */
const OLD = { A: ['EOS'], POL: ['MATIC'], RENDER: ['RNDR'], KAIA: ['KLAY'], AWE: ['STPT'], BTT: ['BTTC'], BEAM: ['BEAMX'], RAY: ['RAYSOL'], SKY: ['MKR'], TOKAMAK: [], G: ['GAL'], S: ['FTM'] };   // names a coin had before
const base = s => { const m = s.slice(0, -4).match(/^(1000000|10000|1000|1M)(?=[A-Z])(.+)$/); return m ? [m[2], m[1] === '1M' ? 1e6 : +m[1]] : [s.slice(0, -4), 1]; };
const won = (await get(U + 'market/all')).map(x => x.market).filter(m => m.startsWith('KRW-')).map(m => m.slice(4)).sort();
const M = won.map(u => ({ u, on: syms.map((s, j) => [j, ...base(s)]).filter(([, b]) => b === u || (/\D2$/.test(u) && b === u.slice(0, -1)) || (OLD[u] || []).includes(b)).map(([j, , x]) => [j, x]) }));
const mine = M.filter(m => m.on.length).filter((_, k) => k % parts === part);
console.log(`${won.length} won markets, ${M.filter(m => m.on.length).length} with a Binance contract of that name; this part: ${mine.length}`);

/* a day at a time, all of them */
const cut = (a, b, step) => { const o = []; for (let t = b; t > a; t -= step) o.push(t); return o; }, iso = t => new Date(t).toISOString().slice(0, 19), seoul = t => iso(t + 9 * H), at = x => Date.parse(x.candle_date_time_utc + 'Z');
for (const m of mine) { m.day = new Float32Array(ND); m.first = Infinity; }
await pool(mine.flatMap(m => cut(D0, END + DAY, 200 * DAY).map(t => async () => { for (const x of await get(`${U}candles/days?market=KRW-${m.u}&count=200&to=${seoul(t)}`)) { const d = Math.round((at(x) - D0) / DAY); m.first = Math.min(m.first, at(x)); if (d >= 0 && d < ND) m.day[d] = x.candle_acc_trade_price; } })), 'days');

/* an hour at a time: the months in which the coin was on the list and the one before, and the first days after a listing */
const jobs = [];
for (const m of mine) {
  m.px = new Float32Array(N).fill(NaN); m.qv = new Float32Array(N).fill(NaN); if (!m.on.length || m.first === Infinity) continue;
  const need = new Uint8Array(N), fill = (a, b) => need.fill(1, Math.max(0, Math.round((Math.max(a, m.first) - T0) / H)), Math.max(0, Math.min(N, Math.round((b - T0) / H) + 1)));
  uni.forEach((L, k) => { if (m.on.some(([j]) => L.includes(j))) fill(mStart[k] - 31 * DAY, mStart[k + 1]); });
  for (let i = 0; i < N; i++) if (need[i]) m.qv[i] = 0;
  for (let i = N - 1; i >= 0; i--) if (need[i]) { const t = T0 + i * H, from = i - 199; jobs.push(async () => {
    for (const x of await get(`${U}candles/minutes/60?market=KRW-${m.u}&count=200&to=${seoul(t)}`)) { const k = Math.round((at(x) - T0) / H) + 1; if (k >= 0 && k < N && m.qv[k] === m.qv[k]) { m.px[k] = x.trade_price; m.qv[k] = x.candle_acc_trade_price; } }
  }); i = from; }
}
await pool(jobs, 'hours');
for (const m of mine) { let i = 0; while (i < N && !(m.px[i] > 0)) i++; m.born = i < N ? i : -1; }   // the first hour with a trade in the table

/* the dollar price outside Korea, for the same months */
function unzip(b) {
  let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--;
  const cd = b.readUInt32LE(e + 16), size = b.readUInt32LE(cd + 20), p = 30 + b.readUInt16LE(26) + b.readUInt16LE(28), raw = b.subarray(p, p + size);
  return (b.readUInt16LE(8) ? zlib.inflateRawSync(raw) : raw).toString('latin1');
}
let none = 0;
async function file(url) { for (let k = 0; ; k++) try { const r = await fetch(url, { signal: AbortSignal.timeout(60000) }); if (r.status === 404) { none++; await r.arrayBuffer(); return null; } if (!r.ok) throw new Error('HTTP ' + r.status); return Buffer.from(await r.arrayBuffer()); } catch (e) { if (k >= 5) throw new Error(`${url}: ${e.message}`); await sleep(500 * 2 ** k); } }
const files = [];
for (const m of mine) m.ix = m.on.map(([j]) => {
  const a = new Float32Array(N).fill(NaN);
  months.forEach((mo, k) => { if (uni[k].includes(j) || uni[k + 1]?.includes(j)) files.push(async () => {
    const b = await file(`${BASE}data/futures/um/monthly/indexPriceKlines/${syms[j]}/1h/${syms[j]}-1h-${mo}.zip`); if (!b) return;
    for (const l of unzip(b).split('\n')) { const v = l.split(','); if (!(+v[0] > 1e12)) continue; let t = +v[0]; if (t > 1e14) t /= 1000; const i = Math.round((t - T0) / H) + 1; if (i >= 0 && i < N) a[i] = +v[4]; }
  }); }); return a;
});
await pool(files, 'index prices', 40); if (none) console.log(`${none} of these files do not exist`);

/* won per dollar: the European Central Bank's daily rate, out on working days around 15:00 UTC */
const fx = (await get(`${FX}${iso(D0 - 10 * DAY).slice(0, 10)}..${iso(END).slice(0, 10)}?base=USD&symbols=KRW`, false)).rates;
const head = Buffer.from(JSON.stringify({ T0, N, D0, ND, fx: Object.entries(fx).map(([d, r]) => [d, r.KRW]), m: mine.map(({ u, on, first, born }) => ({ u, on, first: first === Infinity ? null : first, born })) })), len = Buffer.alloc(4), w = fs.openSync(OUT, 'w'); len.writeUInt32LE(head.length);
fs.writeSync(w, len); fs.writeSync(w, head); for (const m of mine) for (const a of [m.day, m.px, m.qv, ...m.ix]) fs.writeSync(w, Buffer.from(a.buffer));
fs.closeSync(w); console.log(`wrote ${mine.length} markets, ${mine.filter(m => m.born >= 0).length} with hours, ${(fs.statSync(OUT).size / 1e6).toFixed(0)} MB, ${Object.keys(fx).length} exchange rates, ${reqs} requests`);
