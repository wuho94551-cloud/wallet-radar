// Coinbase's dollar markets hour by hour, next to the Binance table of fetch.mjs, for research/coinbase_test.mjs.
// node research/coinbase_fetch.mjs <hist.bin> <out.bin> [shard/shards]
//
// Coinbase's public candles, free and without a key, also of markets it has taken down: [second it opened, low, high, open, close, coins traded], at most 300 a request, none for an hour without a trade.
// Ten requests a second are allowed (https://docs.cdp.coinbase.com/exchange/rest-api/rate-limits), this asks for about six.
// The table has the last price and the traded dollars (coins times the middle of the first and the last price) of every hour in which the coin was on the list of fetch.mjs and of the 98 days before,
// because what is usual is measured over the 90 days before the last 7. Row i is again the state at T0 + i hours: the candle that opened an hour before has just ended.
// An hour that was asked for and had no trade has 0 dollars and no price, an hour that was not asked for has neither.
import fs from 'node:fs';

const [, , HIST, OUT, PART = '0/1'] = process.argv, [part, parts] = PART.split('/').map(Number), CB = process.env.COINBASE || 'https://api.exchange.coinbase.com/', GAP = +(process.env.GAP || 160), H = 36e5, DAY = 864e5, BACK = 98 * DAY;
const fd = fs.openSync(HIST), rd = (n, at) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; }, { T0, N, mStart, syms, uni } = JSON.parse(rd(rd(4, 0).readUInt32LE(0), 4)), sleep = ms => new Promise(r => setTimeout(r, ms)), iso = t => new Date(t).toISOString().slice(0, 19) + 'Z';

let slot = 0, reqs = 0, busy = 0, gone = 0;
async function get(url) {   // null where there is nothing of that name
  for (let k = 0; ; k++) {
    const now = Date.now(); slot = Math.max(now, slot + GAP); if (slot > now) await sleep(slot - now);
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { accept: '*/*', 'user-agent': 'node' } }); reqs++;
      if (r.status === 429) { busy++; await r.arrayBuffer(); slot = Math.max(slot, Date.now() + 1500); if (k < 20) continue; }
      if (r.status === 404) { gone++; await r.arrayBuffer(); return null; }
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 120));
      return await r.json();
    } catch (e) { if (k >= 6) throw new Error(`${url}: ${e.message}`); await sleep(800 * 2 ** k); }
  }
}

/* which contract is which market: by name here, by price in coinbase_test.mjs. A coin that changed its name has two markets, one after the other */
const OLD = { A: ['EOS'], POL: ['MATIC'], RENDER: ['RNDR'], KAIA: ['KLAY'], AWE: ['STPT'], BEAM: ['BEAMX'], RAYSOL: ['RAY'], SKY: ['MKR'], G: ['GAL'], S: ['FTM'], FRAX: ['FXS'], DODOX: ['DODO'], LUNA2: ['LUNA'], CELO: ['CGLD'], NOM: ['OMNI'], VELODROME: ['VELO'], ZETA: ['ZETACHAIN'] };
const base = s => { const m = s.slice(0, -4).match(/^(1000000|10000|1000|1M)(?=[A-Z])(.+)$/); return [[s.slice(0, -4), 1], ...(m ? [[m[2], m[1] === '1M' ? 1e6 : +m[1]]] : [])]; };
const P = await get(CB + 'products'), mk = {}; for (const p of P) if (['USD', 'USDC'].includes(p.quote_currency) && (!mk[p.base_currency] || p.quote_currency === 'USD')) mk[p.base_currency] = p.id;
const on = {}; syms.forEach((s, j) => { for (const [b, x] of base(s)) for (const n of [b, ...(OLD[b] || [])]) if (mk[n]) (on[n] ??= []).push([j, x]); });
const all = Object.keys(on).sort(), mine = all.filter((_, k) => k % parts === part).map(u => ({ u, on: on[u], id: mk[u], px: new Float32Array(N).fill(NaN), qv: new Float32Array(N).fill(NaN) }));
console.log(`${P.length} products, ${Object.keys(mk).length} coins against dollars, ${P.filter(p => p.status === 'delisted').length} products taken down; ${all.length} coins have a Binance contract of that name; this part: ${mine.length}`);

const jobs = [];
for (const m of mine) {
  const need = new Uint8Array(N); uni.forEach((L, k) => { if (m.on.some(([j]) => L.includes(j))) need.fill(1, Math.max(0, Math.round((mStart[k] - BACK - T0) / H)), Math.max(0, Math.min(N, Math.round((mStart[k + 1] - T0) / H) + 1))); });
  for (let i = 0; i < N; i++) if (need[i]) m.qv[i] = 0;
  for (let i = 0; i < N; i++) if (need[i]) { const from = i, to = Math.min(N - 1, i + 298); jobs.push(async () => {   // rows from..to are the candles that opened an hour earlier
    for (const c of await get(`${CB}products/${encodeURIComponent(m.id)}/candles?granularity=3600&start=${iso(T0 + (from - 1) * H)}&end=${iso(T0 + (to - 1) * H)}`) || []) { const k = Math.round((c[0] * 1e3 - T0) / H) + 1; if (k >= from && k <= to && c[5] > 0 && m.qv[k] === m.qv[k]) { m.px[k] = c[4]; m.qv[k] = c[5] * (c[3] + c[4]) / 2; } }
  }); i = to; }
}
{ const t = Date.now(); let i = 0; await Promise.all(Array.from({ length: 8 }, async () => { while (i < jobs.length) await jobs[i++](); })); console.log(`${jobs.length} requests for hours, ${((Date.now() - t) / 1000).toFixed(0)} s, told to slow down ${busy} times, ${gone} times nothing of that name`); }
for (const m of mine) { let i = 0; while (i < N && !(m.px[i] > 0)) i++; m.born = i < N ? i : -1; m.seen = i > 0 && i < N && m.qv[i - 1] === m.qv[i - 1]; }   // the first hour with a trade in the table, and whether the hour before was asked for, so that this is when trading began

const head = Buffer.from(JSON.stringify({ T0, N, m: mine.map(({ u, on, id, born, seen }) => ({ u, on, id, born, seen })) }) + ' '.repeat(4)), len = Buffer.alloc(4), w = fs.openSync(OUT, 'w'), cut = head.subarray(0, head.length - (4 + head.length) % 4); len.writeUInt32LE(cut.length);
fs.writeSync(w, len); fs.writeSync(w, cut); for (const m of mine) for (const a of [m.px, m.qv]) fs.writeSync(w, Buffer.from(a.buffer));
fs.closeSync(w); console.log(`wrote ${mine.length} markets, ${mine.filter(m => m.born >= 0).length} with hours, ${(fs.statSync(OUT).size / 1e6).toFixed(0)} MB, ${reqs} requests`);
