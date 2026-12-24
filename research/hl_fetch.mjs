// What every coin traded on Hyperliquid, in dollars per 4 hours, as far back as its candles go (5,000 of them, to September 2024). For research/hl_test.mjs.
// node research/hl_fetch.mjs <out.json.gz> [shard/shards]
import fs from 'node:fs';
import zlib from 'node:zlib';

const [, , OUT, PART = '0/1'] = process.argv, [part, parts] = PART.split('/').map(Number), API = process.env.HL || 'https://api.hyperliquid.xyz/info', STEP = 4 * 36e5, T0 = Date.UTC(2024, 8, 1), END = Date.UTC(2026, 11, 1), N = (END - T0) / STEP, sleep = ms => new Promise(r => setTimeout(r, ms));
async function info(body) { for (let k = 0; ; k++) try { const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } catch (e) { if (k >= 7) throw e; await sleep(6000 * (k + 1)); } }
const names = (await info({ type: 'meta' })).universe.map(u => u.name), mine = names.filter((_, k) => k % parts === part), c = {}; let first = Infinity;
for (const n of mine) {
  const t = Date.now(), k = await info({ type: 'candleSnapshot', req: { coin: n, interval: '4h', startTime: T0, endTime: END } }), v = new Array(N).fill(null);
  for (const x of k || []) { const i = Math.round((x.t - T0) / STEP); if (i >= 0 && i < N) { v[i] = Math.round(+x.v * +x.c); first = Math.min(first, x.t); } }
  if (k?.length) c[n] = v; await sleep(Math.max(0, (20 + (k?.length || 0) / 60) / 1000 * 60000 - (Date.now() - t)));   // 1,200 weight a minute are allowed, 20 a call and 1 per 60 candles
}
fs.writeFileSync(OUT, zlib.gzipSync(JSON.stringify({ T0, STEP, N, c })));
console.log(`${names.length} coins, this part ${mine.length}, with candles ${Object.keys(c).length}, the first from ${new Date(first).toISOString()}, ${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB`);
