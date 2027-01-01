// The daily candles of every coin on Hyperliquid (they close at 00:00 UTC, as Binance's do), as far back as the price table goes. For research/chart_site.mjs.
// node research/chart_hl_fetch.mjs <out.json.gz> [shard/shards]
import fs from 'node:fs';
import zlib from 'node:zlib';

const [, , OUT, PART = '0/1'] = process.argv, [part, parts] = PART.split('/').map(Number), API = process.env.HL || 'https://api.hyperliquid.xyz/info', DAY = 864e5, D0 = Date.UTC(2022, 9, 1), END = Date.UTC(2026, 11, 1), K = (END - D0) / DAY, sleep = ms => new Promise(r => setTimeout(r, ms));
async function info(body) { for (let k = 0; ; k++) try { const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } catch (e) { if (k >= 7) throw e; await sleep(6000 * (k + 1)); } }
const names = (await info({ type: 'meta' })).universe.map(u => u.name), mine = names.filter((_, k) => k % parts === part), c = {}; let first = Infinity;
for (const n of mine) {
  const t = Date.now(), k = await info({ type: 'candleSnapshot', req: { coin: n, interval: '1d', startTime: D0, endTime: END - 1 } }), o = { h: [], l: [], c: [], v: [] };
  for (const f in o) o[f] = new Array(K).fill(null);
  for (const x of k || []) { const d = Math.round((x.t - D0) / DAY); if (d >= 0 && d < K) { o.h[d] = +x.h; o.l[d] = +x.l; o.c[d] = +x.c; o.v[d] = Math.round(+x.v * +x.c); first = Math.min(first, x.t); } }
  if (k?.length) c[n] = o; await sleep(Math.max(0, (20 + (k?.length || 0) / 60) / 1000 * 60000 - (Date.now() - t)));   // 1,200 weight a minute are allowed, 20 a call and 1 per 60 candles
}
fs.writeFileSync(OUT, zlib.gzipSync(JSON.stringify({ D0, K, c })));
console.log(`${names.length} coins, this part ${mine.length}, with candles ${Object.keys(c).length}, the first from ${new Date(first).toISOString()}, ${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB`);
