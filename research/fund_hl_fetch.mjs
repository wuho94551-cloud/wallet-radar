// What was paid in funding on Hyperliquid, hour by hour, for every coin that is or was there. For research/fund_hl_cut.mjs.
// node research/fund_hl_fetch.mjs <out.json.gz> [shard/shards]
// Out: { T0, K: hours from T0, c: { coin: [the first hour, rate, rate, ...] } }, the rate of one hour in 1e-10, null where the hour is missing
import fs from 'node:fs';
import zlib from 'node:zlib';

const [, , OUT, PART = '0/1'] = process.argv, [part, parts] = PART.split('/').map(Number), API = process.env.HL || 'https://api.hyperliquid.xyz/info', H = 36e5, T0 = Date.UTC(2023, 0, 1), END = Date.UTC(2027, 0, 1), K = (END - T0) / H, sleep = ms => new Promise(r => setTimeout(r, ms));
async function info(body) { for (let k = 0; ; k++) try { const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } catch (e) { if (k >= 7) throw e; await sleep(4000 * (k + 1)); } }
const names = (await info({ type: 'meta' })).universe.map(u => u.name), mine = names.filter((_, k) => k % parts === part), c = {}; let calls = 0, gaps = 0, hours = 0;
for (const n of mine) {
  let t = T0, o = null; for (;;) {
    const s = Date.now(), r = (await info({ type: 'fundingHistory', coin: n, startTime: t, endTime: END - 1 })) || []; calls++;
    for (const x of r) { const i = Math.round((x.time - T0) / H); if (i < 0 || i >= K) continue; o ??= [i]; const at = i - o[0] + 1; while (o.length < at) o.push(null); o[at] = Math.round(x.fundingRate * 1e10); }
    await sleep(Math.max(0, (20 + r.length / 20) / 1100 * 60000 - (Date.now() - s)));   // 1,200 weight a minute are allowed: 20 a call, and 1 per 20 rows of the answer
    if (!r.length || r.at(-1).time >= END - 2 * H) break; t = r.at(-1).time + 1;   // at most 500 rows come at once; nothing more: the coin has been taken down
  }
  if (o) { c[n] = o; hours += o.length - 1; gaps += o.filter(x => x === null).length; }
}
fs.writeFileSync(OUT, zlib.gzipSync(JSON.stringify({ T0, K, c })));
const first = Math.min(...Object.values(c).map(o => o[0])); console.log(`${names.length} coins, this part ${mine.length}, with funding ${Object.keys(c).length}, ${calls} calls, ${hours} hours of them ${gaps} missing, the first from ${new Date(T0 + first * H).toISOString()}, ${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB`);
