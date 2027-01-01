// When the coins of the futures table of fetch.mjs began to trade on Bithumb (won), on Coinbase (dollars) and on Binance's spot market (USDT), to the hour. For research/listing_test.mjs.
// node research/listing_fetch.mjs <hist.bin> <out.json>        with ONLY=bithumb the others stay as they are in <out.json>
//                                                             with DAILY=1 Binance's files of single days are read too, where there is none of a whole month yet
//
// A listing is the first candle there ever was under that name or an older one of the same coin. The price of its first days is held against the contract's, so that another coin of the same
// name is not taken for it. Bithumb does not answer for markets it has taken down, so coins that go by another name today (OLD) are left out there. Coinbase and Binance's archive do answer.
import fs from 'node:fs';
import zlib from 'node:zlib';

const [, , HIST, OUT] = process.argv, H = 36e5, DAY = 864e5, BIT = process.env.BITHUMB || 'https://api.bithumb.com/', CB = process.env.COINBASE || 'https://api.exchange.coinbase.com/', BASE = process.env.BASE || 'https://data.binance.vision/', LIST = process.env.LIST || 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision';
const fd = fs.openSync(HIST), rd = (n, at) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; }, hl = rd(4, 0).readUInt32LE(0), { T0, N, syms, F } = JSON.parse(rd(hl, 4)), END = T0 + (N - 1) * H, SINCE = T0 + 60 * DAY;   // what was there in the first two months was there before
const price = j => { const b = rd(N * 4, 4 + hl + (j * F.length + F.indexOf('px')) * N * 4); return new Float32Array(b.buffer, b.byteOffset, N); }, row = t => Math.round((t - T0) / H), sleep = ms => new Promise(r => setTimeout(r, ms)), iso = t => new Date(t).toISOString().slice(0, 19), median = v => { const a = [...v].sort((x, y) => x - y); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : NaN; };

const slot = {}, count = {};
async function get(url, gap = 0, as = 'json') {   // gap: ms between two requests to one host. null when there is nothing of that name
  const host = new URL(url).host;
  for (let k = 0; ; k++) {
    if (gap) { const now = Date.now(); slot[host] = Math.max(now, (slot[host] || 0) + gap); if (slot[host] > now) await sleep(slot[host] - now); }
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { accept: '*/*', 'user-agent': 'node' } }); count[host] = (count[host] || 0) + 1;
      if (r.status === 404 || r.status === 400) { await r.arrayBuffer(); return null; }
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 80));
      return as === 'json' ? await r.json() : Buffer.from(await r.arrayBuffer());
    } catch (e) { if (k >= 5) throw new Error(`${url}: ${e.message}`); await sleep(800 * 2 ** k); }
  }
}
async function each(list, f, width = 8) { let i = 0; await Promise.all(Array.from({ length: width }, async () => { while (i < list.length) await f(list[i++]); })); }

// which contract is which coin, and the names it had before
const OLD = { A: ['EOS'], POL: ['MATIC'], RENDER: ['RNDR'], KAIA: ['KLAY'], AWE: ['STPT'], BTT: ['BTTC'], BEAM: ['BEAMX'], RAYSOL: ['RAY'], SKY: ['MKR'], G: ['GAL'], S: ['FTM'], FRAX: ['FXS'], DODOX: ['DODO'], LUNA2: ['LUNA'], CELO: ['CGLD'], NOM: ['OMNI'], FET: [], VELODROME: ['VELO'] };
const names = {}; syms.forEach((s, j) => { const b = s.slice(0, -4), m = b.match(/^(1000000|10000|1000|1M)(?=[A-Z])(.+)$/); for (const [n, x] of [[b, 1], ...(m ? [[m[2], m[1] === '1M' ? 1e6 : +m[1]]] : [])]) (names[n] ??= []).push([j, x]); });
const all = Object.keys(names).sort(), ask = [...new Set(all.flatMap(n => [n, ...(OLD[n] || [])]))], btc = price(syms.indexOf('BTCUSDT')), lost = [], ONLY = (process.env.ONLY || 'bithumb,coinbase,binance').split(','), out = { ...(fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT)) : {}), made: new Date().toISOString(), T0, N };
// rows: [time of the candle, price] of the first days; rate(i): what one dollar cost there in row i
function put(x, n, first, rows, rate) {
  for (const [j, k] of names[n] || []) {
    const q = price(j), r = rows.map(([t, p]) => { const i = row(t) + 1; return i > 0 && i < N && q[i] > 0 && rate(i) > 0 ? p * k / q[i] / rate(i) : NaN; }).filter(v => v === v);
    if (r.length < 5) { lost.push(`${x} ${n}: ${r.length} hours next to ${syms[j]}`); continue; } const d = median(r) - 1; if (Math.abs(d) > .15) { lost.push(`${x} ${n}: ${(d * 100).toFixed(0)}% from ${syms[j]}`); continue; }
    out[x].push({ u: n, j, first, d: +d.toFixed(4) });
  }
}
// first: when each name began; a coin counts once, under the first name it had there
const fresh = (first) => all.filter(n => first.get(n) >= SINCE && first.get(n) <= END && !(OLD[n] || []).some(o => first.get(o) < first.get(n))), say = (x, first, L) => console.log(`${x}: ${first.size} of ${ask.length} names traded there, ${[...first.values()].filter(t => t < SINCE).length} of them before ${iso(SINCE).slice(0, 10)}, ${L.length} new since`);

if (ONLY.includes('bithumb')) {   // the first month, the first day in it, the hours around that day
  out.bithumb = []; const first = new Map(), now = (await get(BIT + 'v1/market/all', 60)).map(x => x.market).filter(m => m.startsWith('KRW-')).map(m => m.slice(4)), known = new Set(ask), L0 = now.filter(n => known.has(n) && !OLD[n]), time = x => Date.parse(x.candle_date_time_utc + 'Z');
  const cand = async (kind, m, n, t) => ((await get(`${BIT}v1/candles/${kind}?market=KRW-${encodeURIComponent(m)}&count=${n}${t ? '&to=' + iso(t) : ''}`, 60)) || []).map(x => [time(x), +x.trade_price, +x.candle_acc_trade_price]).filter(x => x[2] > 0).sort((a, b) => a[0] - b[0]);
  await each(L0, async n => { const m = await cand('months', n, 200); if (!m.length) return lost.push(`bithumb ${n}: no months`); if (m[0][0] < SINCE - 40 * DAY) return first.set(n, m[0][0]); const d = await cand('days', n, 60, m[0][0] + 40 * DAY); if (!d.length) return lost.push(`bithumb ${n}: no days`); first.set(n, d[0][0]); });
  const L = fresh(first); say('bithumb', first, L); console.log(`bithumb: ${now.length} won markets today, ${now.length - now.filter(n => known.has(n)).length} of them not in the futures table, ${now.filter(n => known.has(n) && OLD[n]).join(' ') || 'none'} left out for their other names`);
  await each(L, async n => { const t = first.get(n) + 5 * DAY, [a, b] = [await cand('minutes/60', n, 200, t), await cand('minutes/60', 'BTC', 200, t)]; if (!a.length) return lost.push(`bithumb ${n}: no hours`); const won = new Map(b.map(x => [row(x[0]) + 1, x[1]])); if (a[0][0] < first.get(n) - 30 * H || a[0][0] > first.get(n) + 30 * H) return lost.push(`bithumb ${n}: first hour ${iso(a[0][0])}, first day ${iso(first.get(n))}`); put('bithumb', n, a[0][0], a, i => won.get(i) / btc[i]); });
}
if (ONLY.includes('coinbase')) {   // three hundred days at a time until there is something, then the hours
  out.coinbase = []; const P = await get(CB + 'products', 180), by = {}; for (const p of P) if (['USD', 'USDC'].includes(p.quote_currency) && ask.includes(p.base_currency)) (by[p.base_currency] ??= []).push(p.id); const first = new Map();
  const cand = async (id, a, b, g) => ((await get(`${CB}products/${encodeURIComponent(id)}/candles?granularity=${g}&start=${iso(a)}Z&end=${iso(b)}Z`, 180)) || []).filter(x => x[5] > 0 && x[0] * 1e3 >= a).map(x => [x[0] * 1e3, x[4]]).sort((x, y) => x[0] - y[0]), id0 = {};
  await each(Object.keys(by), async n => { for (const id of by[n].sort((a, b) => a.length - b.length)) for (let a = T0; a < END; a += 299 * DAY) { const c = await cand(id, a, Math.min(END, a + 298 * DAY), 86400); if (!c.length) continue; if (!(first.get(n) <= c[0][0])) { first.set(n, c[0][0]); id0[n] = id; } break; } });
  const L = fresh(first); say('coinbase', first, L); console.log(`coinbase: ${P.length} products, ${P.filter(p => p.status === 'delisted').length} of them taken down`);
  await each(L, async n => { const a = first.get(n), c = await cand(id0[n], a, a + 12 * DAY, 3600); if (!c.length) return lost.push(`coinbase ${n}: no hours`); put('coinbase', n, c[0][0], c, () => 1); });
}
if (ONLY.includes('binance')) {   // the first file of each pair
  out.binance = []; const first = new Map(), file = {};
  const zips = async (n, kind) => { const x = (await get(`${LIST}?delimiter=/&prefix=${encodeURIComponent(`data/spot/${kind}/klines/${n}USDT/1h/`)}&max-keys=8`, 0, 'text')).toString(); return [...x.matchAll(/<Key>([^<]+\.zip)<\/Key>/g)].map(m => m[1]).sort(); };
  await each(ask, async n => { let k = (await zips(n, 'monthly')).slice(0, 1), t = k[0]?.slice(-11, -4) + '-01'; if (!k.length && process.env.DAILY) { k = (await zips(n, 'daily')).slice(0, 3); t = k[0]?.slice(-14, -4); } if (k.length) { file[n] = k; first.set(n, Date.parse(t + 'T00:00Z')); } }, 24);   // DAILY=1: the files of the last month are not out yet, those of its days are
  const L = fresh(first); say('binance', first, L);
  await each(L, async n => { const c = []; for (const f of file[n]) { const b = await get(BASE + f, 0, 'zip'), cd = b.readUInt32LE(b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])) + 16), p = 30 + b.readUInt16LE(26) + b.readUInt16LE(28), raw = b.subarray(p, p + b.readUInt32LE(cd + 20)); c.push(...(b.readUInt16LE(8) ? zlib.inflateRawSync(raw) : raw).toString('latin1').split('\n').map(l => l.split(',')).filter(v => +v[0] > 1e12 && +v[7] > 0).map(v => [+v[0] > 1e14 ? v[0] / 1e3 : +v[0], +v[4]])); } if (!c.length) return lost.push(`binance ${n}: no trades in ${file[n]}`); put('binance', n, c[0][0], c.slice(0, 200), () => 1); }, 16);
}
for (const x of ['bithumb', 'coinbase', 'binance']) out[x].sort((a, b) => a.first - b.first);
out.lost = [...(out.lost || []).filter(t => !ONLY.includes(t.split(' ')[0])), ...lost]; fs.writeFileSync(OUT, JSON.stringify(out)); console.log('requests', JSON.stringify(count), '\nleft out:', lost.join('; ') || 'none');
