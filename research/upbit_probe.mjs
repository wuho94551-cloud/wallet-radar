// Throwaway look at what Upbit's public price API gives to a GitHub runner
const U = 'https://api.upbit.com/v1/', sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url) { const t = Date.now(); try { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); const b = await r.text(); return { s: r.status, ms: Date.now() - t, left: r.headers.get('remaining-req'), b }; } catch (e) { return { s: 0, ms: Date.now() - t, b: e.message + ' ' + (e.cause?.message || '') }; } }
const m = await get(U + 'market/all?is_details=true'); console.log('market/all', m.s, m.ms, m.left, m.b.slice(0, 300));
let L = []; try { L = JSON.parse(m.b).filter(x => x.market.startsWith('KRW-')); } catch {}
console.log('KRW markets', L.length, L.map(x => x.market.slice(4)).join(' '));
const c = async (mk, to, unit = 60, n = 200) => { const r = await get(`${U}candles/minutes/${unit}?market=${mk}&count=${n}&to=${to}`); let j; try { j = JSON.parse(r.b); } catch {} return Array.isArray(j) ? `${r.s} ${r.ms}ms ${r.left} n=${j.length} ${j.at(-1)?.candle_date_time_utc} .. ${j[0]?.candle_date_time_utc} ${JSON.stringify(j[0])}` : `${r.s} ${r.left} ${r.b.slice(0, 160)}`; };
for (const [mk, to] of [['KRW-BTC', '2023-01-01T00:00:00Z'], ['KRW-BTC', '2022-10-01T00:00:00Z'], ['KRW-XRP', '2026-12-24T00:00:00Z'], ['KRW-USDT', '2024-08-01T00:00:00Z']]) { console.log(mk, to, await c(mk, to)); await sleep(150); }
// markets that left the won market in these years, as far as I know
for (const mk of ['WAVES', 'XEM', 'BTG', 'LOOM', 'STMX', 'HIFI', 'REP', 'PLA', 'SRM', 'STPT', 'CTSI', 'OMG', 'MATIC', 'EOS', 'RNDR', 'FTM', 'KLAY', 'NU', 'GAS', 'TON', 'STRAX', 'MLK', 'AERGO', 'ORBS', 'HUNT', 'DAWN', 'AQT', 'PUNDIX', 'T', 'META']) { console.log(mk, L.some(x => x.market === 'KRW-' + mk) ? 'listed' : 'not listed', await c('KRW-' + mk, '2023-06-01T00:00:00Z', 60, 2)); await sleep(130); }
// how fast may it go
let t = Date.now(), st = {}; await Promise.all(Array.from({ length: 40 }, async (_, i) => { await sleep(i * 100); const r = await get(`${U}candles/minutes/60?market=KRW-ETH&count=200&to=2024-0${1 + i % 9}-01T00:00:00Z`); st[r.s] = (st[r.s] || 0) + 1; })); console.log('40 requests, one every 100 ms:', JSON.stringify(st), Date.now() - t, 'ms');
await sleep(1500); t = Date.now(); st = {}; await Promise.all(Array.from({ length: 40 }, async (_, i) => { await sleep(i * 115); const r = await get(`${U}candles/minutes/60?market=KRW-ETH&count=200&to=2024-0${1 + i % 9}-01T00:00:00Z`); st[r.s] = (st[r.s] || 0) + 1; })); console.log('40 requests, one every 115 ms:', JSON.stringify(st), Date.now() - t, 'ms');
const a = await get(U + 'ticker/all?quote_currencies=KRW'); console.log('ticker/all', a.s, a.ms, a.left, a.b.length, a.b.slice(0, 700));
// won per dollar
const z = await get('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.csv'); console.log('ECB', z.s, z.ms, z.b.split('\n').slice(0, 3).map(l => l.slice(0, 200)).join(' | '));
const f = await get('https://api.frankfurter.dev/v1/2023-01-01..2023-01-12?base=USD&symbols=KRW'); console.log('frankfurter', f.s, f.b.slice(0, 300));
