// What was traded on Binance's futures in the last 24 hours, from two public lists that hand on Binance's own number: do they answer here, how old is what they say, how many of the coins do they have? Reads two addresses, publishes nothing.
import fs from 'node:fs';
const idx = JSON.parse(fs.readFileSync(process.argv[2] + '/index.json')), want = [...idx.coins, ...(idx.out || [])].filter(c => c.bv >= 5).map(c => c.c), sym = c => c.replace(/^k(?=[A-Z])/, '1000') + 'USDT';
const get = async u => { const t = Date.now(), r = await fetch(u, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(25000) }).catch(e => ({ ok: false, status: String(e) })), b = r.ok ? await r.text() : ''; console.log(`${u} -> ${r.status}, ${b.length} bytes, ${Date.now() - t} ms, ${new Date().toISOString()}`, r.headers ? ['cache-control', 'age', 'retry-after'].map(h => `${h}: ${r.headers.get(h)}`).join(', ') : ''); return b ? JSON.parse(b) : null; };
const out = {}, put = (k, s, v, t) => { const o = (out[s] ??= {}); if (!o[k] || v > o[k][0]) o[k] = [v, t]; };
const a = await get('https://api.coingecko.com/api/v3/derivatives/exchanges/binance_futures?include_tickers=unexpired');
if (a) { const T = a.tickers || []; console.log(`coingecko: ${T.length} contracts, for example ${JSON.stringify(T[0]).slice(0, 700)}`); for (const x of T) put('g', String(x.symbol).replace(/[^A-Z0-9]/gi, '').toUpperCase(), +x.converted_volume?.usd, x.last_traded); }
const b = await get('https://api.coinpaprika.com/v1/exchanges/binance-futures/markets?quotes=USD');
if (b) { console.log(`coinpaprika: ${b.length} markets, for example ${JSON.stringify(b[0]).slice(0, 700)}`); for (const x of b) put('p', String(x.pair).replace(/[^A-Z0-9]/gi, '').toUpperCase(), +x.quotes?.USD?.volume_24h, Date.parse(x.last_updated) / 1e3); }
const now = Date.now() / 1e3, mid = v => v.sort((x, y) => x - y)[v.length >> 1];
for (const k of ['g', 'p']) { const h = want.filter(c => out[sym(c)]?.[k]), age = h.map(c => (now - out[sym(c)][k][1]) / 60); console.log(`${k}: ${h.length} of ${want.length} coins; minutes old: middle ${mid([...age])?.toFixed(1)}, oldest ${Math.max(...age).toFixed(1)}; missing ${want.filter(c => !out[sym(c)]?.[k]).join(' ')}`); }
console.log('VOL ' + JSON.stringify(Object.fromEntries(want.map(c => [sym(c), ['g', 'p'].map(k => out[sym(c)]?.[k] ? Math.round(out[sym(c)][k][0] / 1e4) / 100 : null)]))));
