// What HLP, Hyperliquid's own vault, held day by day, for research/hlp_test.mjs. It quotes both sides of every market, so its net position is the other side of everybody else's.
//   node research/hlp_fetch.mjs child <n> <out.json.gz>     positions of its n-th child vault, from funding payments (see wallets_fetch.mjs: one record per coin and day, the average size over the hours it was open)
//   node research/hlp_fetch.mjs volume <out.json.gz>        what was traded on Hyperliquid, by coin and day
import fs from 'node:fs';
import zlib from 'node:zlib';

const HL = 'https://api.hyperliquid.xyz/info', HLP = '0xdfc24b077bc1425ad1dea75bcb6f8158e10df303', DAY = 864e5, FROM = Date.UTC(2023, 4, 1), TO = Date.UTC(2026, 11, 1), [, , what, ...arg] = process.argv;   // December 2026 stays closed
const sleep = ms => new Promise(r => setTimeout(r, ms)), used = []; let sum = 0, busy = 0;
async function spend(w) { for (;;) { const t = Date.now(); while (used.length && t - used[0][0] > 60000) sum -= used.shift()[1]; if (sum + w <= 1000) { used.push([t, w]); sum += w; return; } await sleep(Math.max(100, 60050 - (t - used[0][0]))); } }   // 1200 weight a minute is the limit
async function info(body, w) {
  for (let i = 0; ; i++) {
    await spend(w);
    try { const r = await fetch(HL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) }); if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return await r.json(); }
    catch (e) { if (e.status === 429) busy++; if (i >= 7) throw e; await sleep((e.status === 429 ? 8000 : 2000) * (i + 1)); }
  }
}
const iso = t => new Date(t).toISOString().slice(0, 10);

if (what === 'child') {
  const kids = (await info({ type: 'vaultDetails', vaultAddress: HLP }, 20)).relationship.data.childAddresses, n = +arg[0]; console.log(`HLP has ${kids.length} child vaults: ${kids.join(' ')}`);
  const rows = {}, coins = []; let pages = 0, name = '';
  if (kids[n]) {
    name = (await info({ type: 'vaultDetails', vaultAddress: kids[n] }, 20))?.name; const t0 = Date.now(), id = {}, seen = new Set(); let from = FROM, first = null;
    while (from < TO) {
      const r = await info({ type: 'userFunding', user: kids[n], startTime: from, endTime: TO - 1 }, 45); pages++; if (!r.length) break; first ??= r[0].time;
      for (const x of r) { const c = x.delta.coin, k = x.time + '|' + c; if (seen.has(k)) continue; seen.add(k); const d = Math.floor(x.time / DAY), m = x.delta.nSamples ?? 1, y = rows[d + '|' + (id[c] ??= coins.push(c) - 1)] ??= [d, id[c], 0, 0]; y[2] += +x.delta.szi * m; y[3] += m; }
      if (r.length < 500) break; const last = r.at(-1).time; if (last === from) throw new Error('more than 500 records at ' + iso(from)); from = last;
      if (pages % 50 === 0) console.log(`${pages} pages, at ${iso(from)}, ${coins.length} coins, ${Object.keys(rows).length} days of a coin, ${busy} times too fast, ${((Date.now() - t0) / 6e4).toFixed(1)} min`);
    }
    console.log(`${name}: from ${first ? iso(first) : '-'}, ${pages} pages, ${coins.length} coins, ${Object.keys(rows).length} days of a coin`);
  }
  fs.writeFileSync(arg[1], zlib.gzipSync(JSON.stringify({ child: kids[n] || null, name, coins, rows: Object.values(rows).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(([d, c, q, m]) => [d, c, +(q / 24).toPrecision(8), m]) })));
}
if (what === 'volume') {
  const out = {}, U = (await info({ type: 'meta' }, 20)).universe; let i = 0;
  await Promise.all(Array.from({ length: 5 }, async () => { while (i < U.length) { const u = U[i++]; const v = await info({ type: 'candleSnapshot', req: { coin: u.name, interval: '1d', startTime: FROM, endTime: TO - 1 } }, 45).catch(e => (console.log('no candles', u.name, e.message), [])); if (v.length) out[u.name] = v.map(k => [k.t / DAY, +k.c, Math.round(+k.v * +k.c)]); } }));   // day, close, dollars traded
  fs.writeFileSync(arg[0], zlib.gzipSync(JSON.stringify(out))); console.log(`${Object.keys(out).length} of ${U.length} markets, ${Object.values(out).reduce((a, x) => a + x.length, 0)} days, ${busy} times too fast`);
}
