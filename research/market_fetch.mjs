// Day by day since 2017: what all coins cost and trade on Upbit (won) and on Binance spot (USDT), and won per dollar. For research/market_test.mjs.
// node research/market_fetch.mjs <out.json.gz>
import fs from 'node:fs';
import zlib from 'node:zlib';

const DAY = 864e5, U = process.env.UPBIT_API || 'https://api.upbit.com/v1/', FX = process.env.FX || 'https://api.frankfurter.dev/v1/', BASE = process.env.BASE || 'https://data.binance.vision/', LIST = process.env.LIST || 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision';
const GAP = +(process.env.GAP || 135), D0 = Date.UTC(2017, 7, 1) / DAY, D1 = Date.UTC(2026, 11, 1) / DAY, sleep = ms => new Promise(r => setTimeout(r, ms)), n6 = v => +(+v).toPrecision(7);
let slot = 0, reqs = 0;
async function get(url, paced) {
  for (let k = 0; ; k++) {
    if (paced) { const now = Date.now(); slot = Math.max(now, slot + GAP); if (slot > now) await sleep(slot - now); }
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60000) }); reqs++;
      if (r.status === 404 && !paced) { await r.arrayBuffer(); return null; }
      if (r.status === 429) { await r.arrayBuffer(); slot = Math.max(slot, Date.now() + 1100); if (k < 20) continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { if (k >= 6) throw new Error(`${url}: ${e.message}`); await sleep(500 * 2 ** k); }
  }
}
const json = async (u, p) => JSON.parse(await get(u, p));
async function pool(jobs, width, name) { const t = Date.now(); let i = 0; await Promise.all(Array.from({ length: width }, async () => { while (i < jobs.length) await jobs[i++](); })); console.log(`${name}: ${jobs.length} jobs, ${((Date.now() - t) / 1000).toFixed(0)} s, ${reqs} requests so far`); }
function unzip(b) { let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--; const cd = b.readUInt32LE(e + 16), size = b.readUInt32LE(cd + 20), p = 30 + b.readUInt16LE(26) + b.readUInt16LE(28), raw = b.subarray(p, p + size); return (b.readUInt16LE(8) ? zlib.inflateRawSync(raw) : raw).toString('latin1'); }
async function ls(prefix, tag) { const out = []; let marker = ''; for (;;) { const x = (await get(`${LIST}?delimiter=/&prefix=${encodeURIComponent(prefix)}${marker ? '&marker=' + encodeURIComponent(marker) : ''}`)).toString(), got = [...x.matchAll(tag === 'dir' ? /<CommonPrefixes><Prefix>([^<]+)<\/Prefix>/g : /<Key>([^<]+)<\/Key>/g)].map(m => m[1]); out.push(...got); if (!/<IsTruncated>true/.test(x)) return out; marker = x.match(/<NextMarker>([^<]+)</)?.[1] || got.at(-1); if (!marker) return out; } }

const up = {}, bn = {}, day = t => Math.round(t / DAY);
const upbit = async () => { const won = (await json(U + 'market/all', true)).map(x => x.market).filter(m => m.startsWith('KRW-')); await pool(won.map(m => async () => {
  const r = up[m.slice(4)] = []; let to = D1; for (;;) { const c = await json(`${U}candles/days?market=${m}&count=200&to=${new Date(to * DAY).toISOString().slice(0, 19)}Z`, true); for (const x of c) r.push([day(Date.parse(x.candle_date_time_utc + 'Z')), n6(x.trade_price), Math.round(x.candle_acc_trade_price)]); if (c.length < 200) break; to = r.at(-1)[0]; if (to <= D0) break; }
  r.sort((a, b) => a[0] - b[0]);
}), 8, `Upbit, ${won.length} won markets`); };
const binance = async () => {
  const bad = /^(USDC|BUSD|TUSD|USDP|PAX|USDS|FDUSD|DAI|UST|USTC|SUSD|USDSB|AEUR|EURI|EUR|GBP|AUD|TRY|RUB|BRL|UAH|NGN|ZAR|IDRT|BIDR|BVND|XUSD|USD1|USDE|BFUSD|RLUSD|U|WBTC|WBETH|BETH|BNSOL|PAXG|XAUT)USDT$|(UP|DOWN|BULL|BEAR)USDT$/, keep = /^(JUP|SYRUP|PUMP|DUMP|UP)USDT$/;   // money, gold, wrapped and leveraged tokens
  const all = (await ls('data/spot/monthly/klines/', 'dir')).map(p => p.split('/').at(-2)).filter(s => /^[A-Z0-9]+USDT$/.test(s) && (!bad.test(s) || keep.test(s))), files = [];
  await pool(all.map(s => async () => { for (const k of await ls(`data/spot/monthly/klines/${s}/1d/`)) if (/-1d-\d{4}-\d{2}\.zip$/.test(k)) files.push([s, k]); }), 60, `Binance, ${all.length} pairs`);
  await pool(files.map(([s, k]) => async () => { const b = await get(BASE + k); if (!b) return; for (const l of unzip(b).split('\n')) { const v = l.split(','); let t = +v[0]; if (!(t > 1e12)) continue; if (t > 1e14) t /= 1000; const d = day(t); if (d < D1) (bn[s.slice(0, -4)] ??= []).push([d, n6(v[4]), Math.round(+v[7])]); } }), 80, 'Binance, months');
  for (const s in bn) bn[s].sort((a, b) => a[0] - b[0]);
};
await Promise.all([upbit(), binance()]);
const fx = {}; for (let y = 2017; y <= 2026; y++) for (const [d, r] of Object.entries((await json(`${FX}${y}-01-01..${y}-12-31?base=USD&symbols=KRW`)).rates)) fx[d] = r.KRW;
fs.writeFileSync(process.argv[2], zlib.gzipSync(JSON.stringify({ D0, D1, fx, up, bn })));
console.log(`wrote ${Object.keys(up).length} won markets (${Object.values(up).reduce((a, r) => a + r.length, 0)} days), ${Object.keys(bn).length} USDT pairs (${Object.values(bn).reduce((a, r) => a + r.length, 0)} days), ${Object.keys(fx).length} exchange rates, ${(fs.statSync(process.argv[2]).size / 1e6).toFixed(1)} MB`);
