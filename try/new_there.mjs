// Runs the collector's own part 7f with the clock set back to three hours after real listings, and compares the first hour it finds with the one that research/listing_fetch.mjs found.
// node new_there.mjs <collect.mjs> <listings.json>
import fs from 'node:fs';
const src = fs.readFileSync(process.argv[2], 'utf8'), L = JSON.parse(fs.readFileSync(process.argv[3])), DAY = 864e5, H = 36e5, iso = t => new Date(t).toISOString().slice(0, 19), sleep = ms => new Promise(r => setTimeout(r, ms));
const a = src.indexOf('/* ---------- 7f.'), b = src.indexOf('/* ---------- 8. history'); if (a < 0 || b < a) throw new Error('no part 7f');
const raw = async u => { for (let i = 0; ; i++) try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) { const e = new Error(u + ' ' + r.status); e.status = r.status; throw e; } return await r.json(); } catch (e) { if (i >= 3) throw e; await sleep(1200 * (i + 1)); } };
const pool = async (items, n, fn) => { for (const x of items) try { await fn(x); } catch (e) { console.log('   failed: ' + e.message); } };
async function at(NOW, x, coin, base) {
  // what was there then: the sources get the same questions with an end to the time
  const getJSON = u => raw(!/candles/.test(u) ? u : u.includes('bithumb') ? u + '&to=' + iso(NOW + 9 * H) : u + `&start=${iso(NOW - (u.includes('86400') ? 200 * DAY : 250 * H))}Z&end=${iso(NOW)}Z`);
  const btc = +(await raw(`https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1h&limit=1&endTime=${NOW}`))[0][4], mkt = { BTC: { px: btc }, [coin]: { px: NaN } }, store = {}, ub = { m: {} }, bs = { m: {} };
  // the contract's price then: from the exchange itself, because only the time is checked here
  if (x === 'bit') { const q = async m => (await raw(`https://api.bithumb.com/v1/candles/minutes/60?market=KRW-${m}&count=1&to=${iso(NOW + 9 * H)}`))[0].trade_price; mkt[coin].px = await q(base) / (await q('BTC') / btc) * (coin === base ? 1 : 1000); }
  else { const c = await raw(`https://api.exchange.coinbase.com/products/${base}-USD/candles?granularity=3600&start=${iso(NOW - 4 * H)}Z&end=${iso(NOW)}Z`); mkt[coin].px = c[0][4] * (coin === base ? 1 : 1000); }
  const names = ['NOW', 'DAY', 'rd', 'wr', 'R', 'tested', 'mkt', 'pool', 'sleep', 'getJSON', 'ub', 'bs', 'console'], lines = [], say = { log: (...v) => lines.push(v.join(' ')) };
  const old = { NOW, DAY, rd: () => ({}), wr: (f, v) => { store[f] = v; }, R: { TESTED: { nl: 5 } }, tested: () => [coin], mkt, pool, sleep, getJSON, ub, bs, console: say };
  const out = await new Function(...names, `return (async () => { ${src.slice(a, b)}; return newOn; })()`)(...names.map(n => old[n])); return { out, nl: store['nl.json'], lines };
}
let good = 0, all = 0;
for (const [x, k] of [['bit', 'bithumb'], ['cb', 'coinbase']]) for (const o of L[k].filter(o => o.first > Date.UTC(2026, 5, 1)).slice(-14)) {
  for (const after of [1.15, 3.2]) { all++; try { const r = await at(o.first + after * H, x, o.u, o.u), f = r.nl[x][o.u], h = r.out[o.u]?.[x], ok = f === o.first && h === Math.floor(after); good += ok; console.log(`${ok ? 'right' : 'WRONG'} ${k} ${o.u}: first ${iso(o.first)}, ${after} h later the collector says ${f ? iso(f) : f}, ${h} h${ok ? '' : ' | ' + r.lines.join(' | ')}`); } catch (e) { console.log(`FAILED ${k} ${o.u}: ${e.message}`); } }
  if (x === 'bit' && o.u === 'HYPE') { const r = await at(o.first + 40 * H, x, o.u, o.u); console.log(`   40 h later: ${iso(r.nl.bit.HYPE)}, in the row ${JSON.stringify(r.out)}`); const q = await at(o.first + 9 * DAY, x, o.u, o.u); console.log(`   9 days later: ${q.nl.bit.HYPE}, in the row ${JSON.stringify(q.out)}`); }
}
for (const o of L.binance.filter(o => o.first > Date.UTC(2026, 0, 1)).slice(-8)) {   // the same line as in readSpot, at that time
  all++; const t = o.first + 2.3 * H, k = await raw(`https://data-api.binance.vision/api/v3/klines?symbol=${o.u}USDT&interval=1h&limit=48&endTime=${t}`), d = await raw(`https://data-api.binance.vision/api/v3/klines?symbol=${o.u}USDT&interval=1d&limit=33&endTime=${t}`), f = Math.min(...k.filter(k => +k[7] > 0).map(k => k[0])), first = Math.min(...d.map(k => k[0] / DAY)), ok = f === o.first && first >= Math.floor(t / DAY) - 1; good += ok; console.log(`${ok ? 'right' : 'WRONG'} binance ${o.u}: first ${iso(o.first)}, found ${iso(f)}, first day ${iso(first * DAY)}`);
}
console.log(`\n${good} of ${all} right`);
