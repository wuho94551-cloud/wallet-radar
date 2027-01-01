// Where could the collector read the price of a coin that is not on Hyperliquid? Asks each exchange's public, keyless ticker list once from one of GitHub's machines, which is where the collector runs. Binance's futures turn them away and are not asked.
//   MONTH=2026-11 node research/away_reach.mjs
// The coins: the 200 contracts that traded most on Binance's futures in that month, at least $5M a day, without those on Hyperliquid. A name counts as the same coin when the price is within a factor of 4 of its last close in that month.
import zlib from 'node:zlib';

const M = process.env.MONTH || '2026-11', BASE = 'https://data.binance.vision/', LIST = 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision', DIR = 'data/futures/um/monthly/klines/', sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, opt = {}) { const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(30000) }); return { s: r.status, b: Buffer.from(await r.arrayBuffer()) }; }
async function solid(url) { for (let k = 0; ; k++) try { const r = await get(url); if (r.s === 404) return null; if (r.s !== 200) throw new Error('HTTP ' + r.s); return r.b; } catch (e) { if (k >= 4) throw e; await sleep(500 * 2 ** k); } }
const unzip = b => { let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--; const cd = b.readUInt32LE(e + 16), size = b.readUInt32LE(cd + 20), p = 30 + b.readUInt16LE(26) + b.readUInt16LE(28), raw = b.subarray(p, p + size); return (b.readUInt16LE(8) ? zlib.inflateRawSync(raw) : raw).toString('latin1'); };

const names = []; for (let marker = ''; ;) { const x = (await solid(`${LIST}?delimiter=/&prefix=${encodeURIComponent(DIR)}${marker ? '&marker=' + encodeURIComponent(marker) : ''}`)).toString(), got = [...x.matchAll(/<CommonPrefixes><Prefix>([^<]+)<\/Prefix>/g)].map(m => m[1]); names.push(...got.map(p => p.split('/').at(-2))); if (!/<IsTruncated>true/.test(x) || !got.length) break; marker = x.match(/<NextMarker>([^<]+)</)?.[1] || got.at(-1); }
const rows = []; { const q = names.filter(s => /^[A-Z0-9]+USDT$/.test(s)); let k = 0; await Promise.all(Array.from({ length: 40 }, async () => { while (k < q.length) { const s = q[k++], b = await solid(`${BASE}${DIR}${s}/1d/${s}-1d-${M}.zip`); if (!b) continue; const l = unzip(b).split('\n').map(x => x.split(',')).filter(x => +x[0] > 0); if (l.length) rows.push({ s, v: l.reduce((a, x) => a + +x[7], 0) / l.length / 1e6, px: +l.at(-1)[4], n: l.length }); } })); }
rows.sort((a, b) => b.v - a.v); const top = rows.filter(r => r.v >= 5).slice(0, 200);
const hl = JSON.parse((await get('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"type":"meta"}' })).b).universe.filter(u => !u.isDelisted).map(u => u.name), onHl = new Set(hl);
const bare = s => { const b = s.slice(0, -4), m = b.match(/^(1000000|10000|1000|1M)(?=[A-Z])(.+)$/); return m ? [m[2], m[1] === '1M' ? 1e6 : +m[1]] : [b, 1]; }, away = top.filter(r => { const [b, x] = bare(r.s); return !onHl.has(x > 1 ? 'k' + b : b) && !onHl.has(b); });
console.log(`${names.length} contracts in the archive, ${rows.length} traded in ${M}, ${top.length} of them enough; ${top.length - away.length} are on Hyperliquid, ${away.length} are not`);

const J = b => JSON.parse(b.toString()), U = {
  'Binance spot': ['https://data-api.binance.vision/api/v3/ticker/24hr?type=MINI', j => j.filter(t => t.symbol.endsWith('USDT') && +t.quoteVolume > 0).map(t => [t.symbol.slice(0, -4), +t.lastPrice])],
  Upbit: ['https://api.upbit.com/v1/ticker/all?quote_currencies=KRW', (j, w) => j.map(t => [t.market.slice(4), t.trade_price / w])],
  Bithumb: ['https://api.bithumb.com/v1/ticker/all?quote_currencies=KRW', (j, w) => j.map(t => [t.market.slice(4), t.trade_price / w])],
  'OKX swaps': ['https://www.okx.com/api/v5/market/tickers?instType=SWAP', j => j.data.filter(t => t.instId.endsWith('-USDT-SWAP')).map(t => [t.instId.split('-')[0], +t.last])],
  'Bitget swaps': ['https://api.bitget.com/api/v2/mix/market/tickers?productType=USDT-FUTURES', j => j.data.map(t => [t.symbol.replace(/USDT$/, ''), +t.lastPr])],
  'Gate swaps': ['https://api.gateio.ws/api/v4/futures/usdt/tickers', j => j.map(t => [t.contract.replace(/_USDT$/, ''), +t.last])],
  'KuCoin swaps': ['https://api-futures.kucoin.com/api/v1/contracts/active', j => j.data.filter(t => t.quoteCurrency === 'USDT').map(t => [t.baseCurrency, +t.lastTradePrice])],
  'MEXC swaps': ['https://contract.mexc.com/api/v1/contract/ticker', j => j.data.filter(t => t.symbol.endsWith('_USDT')).map(t => [t.symbol.replace(/_USDT$/, ''), +t.lastPrice])],
};
const have = {}; let won = 1450;
for (const [n, [url, read]] of Object.entries(U)) try {
  const r = await get(url); if (r.s !== 200) { console.log(`${n.padEnd(13)} HTTP ${r.s}: ${r.b.toString().replace(/\s+/g, ' ').slice(0, 120)}`); continue; }
  const j = J(r.b); if (n === 'Upbit') won = j.find(t => t.market === 'KRW-USDT')?.trade_price || won; const P = new Map(read(j, won).filter(([, p]) => p > 0)), ok = new Set(), far = [];
  for (const a of away) { const [b, x] = bare(a.s); let hit = false; for (const [nm, k] of [[a.s.slice(0, -4), 1], [b, x], ['1000' + b, x / 1000], ['k' + b, x / 1000]]) { const p = P.get(nm); if (!(p > 0)) continue; const q = p * k / a.px; if (q > .25 && q < 4) { hit = true; break; } far.push(`${nm} ${q.toPrecision(2)}`); } if (hit) ok.add(a.s); }
  have[n] = ok; console.log(`${n.padEnd(13)} ${P.size} prices, ${ok.size} of the ${away.length}; by volume ${[away.slice(0, 30), away.slice(30, 60), away.slice(60)].map(l => `${l.filter(a => ok.has(a.s)).length}/${l.length}`).join(' ')}${far.length ? `; the same name at another price: ${far.join(', ')}` : ''}`);
} catch (e) { console.log(`${n.padEnd(13)} ${e.message}`); }
const or = (...k) => away.filter(a => k.some(n => have[n]?.has(a.s))).length, A = ['Binance spot', 'Upbit', 'Bithumb']; console.log(`\nBinance spot or Upbit or Bithumb: ${or(...A)} of ${away.length}`); for (const n of Object.keys(U).slice(3)) if (have[n]) console.log(`with ${n} as well: ${or(...A, n)}`);
console.log('\nno pair on Binance spot nor on Upbit and Bithumb: ' + away.filter(a => !A.some(n => have[n]?.has(a.s))).map(a => `${a.s.slice(0, -4)} ${a.v.toFixed(0)}${Object.keys(U).slice(3).filter(n => have[n]?.has(a.s)).map(n => n[0]).join('').replace(/^/, ' ')}`).join(', '));
console.log('the others: ' + away.filter(a => A.some(n => have[n]?.has(a.s))).map(a => `${a.s.slice(0, -4)} ${a.v.toFixed(0)}`).join(', '));
