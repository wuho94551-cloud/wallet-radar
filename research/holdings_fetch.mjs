// What the large exchanges hold of each coin, day by day, next to the futures table of fetch.mjs, for research/holdings_test.mjs.
// node research/holdings_fetch.mjs <hist.bin> <out.bin>
//
// Source: DefiLlama's free API. It adds up the wallets that the exchanges have made public, hot and cold ones, so a move between two of them changes nothing.
// A coin is found by its name and only counts when amount and dollars give the price of the contract. The same comparison tells at what hour each day was read.
// One cell is one coin on one chain at one exchange: when a chain or a wallet is added later the cell is new, and nothing has come in.
import fs from 'node:fs';

const [, , HIST, OUT] = process.argv, API = process.env.LLAMA || 'https://api.llama.fi/protocol/', H = 36e5, DAY = 864e5;
const SLUGS = (process.env.SLUGS || 'binance-cex,okx,bybit,robinhood,bitfinex,gate,bitget,htx,bitstamp,mexc,kucoin,crypto-com,gemini,bitkub,bingx,swissborg,poloniex,bitvavo').split(',');
const fd = fs.openSync(HIST), rd = (n, at) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; }, hl = rd(4, 0).readUInt32LE(0), { T0, N, syms, F } = JSON.parse(rd(hl, 4));
const price = j => { const b = rd(N * 4, 4 + hl + (j * F.length + F.indexOf('px')) * N * 4); return new Float32Array(b.buffer, b.byteOffset, N); };
const median = v => { if (!v.length) return NaN; const a = Float64Array.from(v).sort(); return (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2; };
const D0 = Math.floor(T0 / DAY), ND = Math.round((T0 + (N - 1) * H) / DAY) - D0 + 1, iso = d => new Date((D0 + d) * DAY).toISOString().slice(0, 10);

/* names a coin can have there: its own, the wrapped one, an old or a longer one */
const MORE = { TRX: ['TRON'], POL: ['MATIC', 'WMATIC'], MATIC: ['POL', 'WMATIC', 'WPOL'], RENDER: ['RNDR'], RNDR: ['RENDER'], KAIA: ['KLAY', 'WKLAY'], KLAY: ['KAIA'], A: ['EOS'], EOS: ['A'], S: ['FTM', 'WFTM', 'SONIC'], AWE: ['STPT'], STPT: ['AWE'], BEAMX: ['BEAM'], SKY: ['MKR'], RAYSOL: ['RAY'], DODOX: ['DODO'], LUNA2: ['LUNA'], BTTC: ['BTT'], TON: ['TONCOIN', 'GRAM'], APT: ['APTOS'], FET: ['ASI'], G: ['GAL'], VELODROME: ['VELO'], RONIN: ['RON'], XEC: ['ECASH'], IOTA: ['MIOTA'], BSV: ['BCHSV'], LUNC: ['LUNA'], USTC: ['UST'], OM: ['MANTRA'], NEIROETH: ['NEIRO'], BTCDOM: [], DEFI: [] };
const names = s => { const b = s.replace(/(USDT|USDC|BUSD)$/, ''), m = b.match(/^(1000000|10000|1000|1M)(?=[A-Z])(.+)$/), n = m ? m[2] : b; return [[b, 1], ['W' + b, 1], ...(m ? [[n, m[1] === '1M' ? 1e6 : +m[1]]] : []), ...(MORE[n] || []).map(x => [x, m ? (m[1] === '1M' ? 1e6 : +m[1]) : 1])]; };
const by = new Map(); syms.forEach((s, j) => { for (const [n, x] of names(s)) { const l = by.get(n) ?? by.set(n, []).get(n); if (!l.some(o => o[0] === j)) l.push([j, x]); } });
const P = new Map(), px = j => P.get(j) ?? P.set(j, price(j)).get(j), at = (j, t) => { const i = Math.round((t - T0) / H); return i >= 0 && i < N ? px(j)[i] : NaN; };

async function get(u) { for (let k = 0; ; k++) try { const r = await fetch(u, { signal: AbortSignal.timeout(180000) }); if (r.status === 404 || r.status === 400) return null; if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } catch (e) { if (k >= 4) throw new Error(`${u}: ${e.message}`); await new Promise(f => setTimeout(f, 3000 * 2 ** k)); } }

const cells = [], when = [];
for (const [e, slug] of SLUGS.entries()) {
  const q = await get(API + slug); if (!q?.chainTvls) { console.log(slug, 'not there'); when.push(null); continue; }
  const C = new Map(), votes = Array.from({ length: ND }, () => []); let days = 0, odd = 0;
  for (const [chain, c] of Object.entries(q.chainTvls)) {
    if (/OwnTokens|borrowed|staking|pool2|treasury|vesting/i.test(chain)) continue;   // the exchange's own coin is counted apart there
    const usd = new Map((c.tokensInUsd || []).map(r => [Math.floor(r.date / 86400), r.tokens])), seen = new Set();
    for (const r of c.tokens || []) {
      const day = Math.floor(r.date / 86400), d = day - D0; if (d < 0 || d >= ND || seen.has(day)) continue; if (r.date % 86400) { odd++; continue; }   // the last line is the newest reading, not a day's
      seen.add(day); const U = usd.get(day) || {};
      for (const [n, a] of Object.entries(r.tokens || {})) { const o = by.get(n.toUpperCase()); if (!o || !(+a > 0)) continue; const k = chain + '|' + n.toUpperCase(), x = C.get(k) ?? C.set(k, { chain, n: n.toUpperCase(), o, a: new Float64Array(ND).fill(NaN), p: new Float64Array(ND).fill(NaN) }).get(k); x.a[d] = +a; if (U[n] > 0) x.p[d] = U[n] / a; }
    }
    days = Math.max(days, seen.size);
  }
  /* the hour of each day's reading: the one at which the contracts traded at the prices in it. 0 is the start of the day it is filed under */
  for (const x of C.values()) for (let d = 0; d < ND; d++) if (x.p[d] > 0) for (const [j, m] of x.o) { const a = at(j, (D0 + d) * DAY); if (a > 0 && Math.abs(x.p[d] * m / a - 1) < .25) votes[d].push([j, x.p[d] * m]); }
  const hour = new Int16Array(ND).fill(-99), miss = new Float32Array(ND).fill(NaN); for (let d = 0; d < ND; d++) { const v = [...new Map(votes[d].map(o => [o[0], o])).values()]; if (v.length < 12) continue; let best = Infinity; for (let h = -24; h <= 48; h++) { const r = []; for (const [j, p] of v) { const a = at(j, (D0 + d) * DAY + h * H); if (a > 0) r.push(Math.abs(p / a - 1)); } if (r.length < v.length * .8) continue; const m = median(r); if (m < best) { best = m; hour[d] = h; miss[d] = m; } } }
  const y = {}; for (let d = 0; d < ND; d++) if (hour[d] > -99) { const k = iso(d).slice(0, 4) + (iso(d).slice(5, 7) < '07' ? 'a' : 'b'), o = y[k] ??= { h: {}, m: [] }; o.h[hour[d]] = (o.h[hour[d]] || 0) + 1; o.m.push(miss[d]); }
  when.push(Array.from(hour));
  /* which coin is it: the contract whose price it has, at the hour found */
  let kept = 0, lost = []; for (const x of C.values()) {
    let best = null; for (const [j, m] of x.o) { const r = []; for (let d = 0; d < ND; d++) if (x.p[d] > 0) { const a = at(j, (D0 + d) * DAY + (hour[d] > -99 ? hour[d] : 0) * H); if (a > 0) r.push(x.p[d] * m / a - 1); } if (r.length < 5) continue; const mid = median(r), away = r.filter(v => Math.abs(v - mid) > .1).length / r.length; if (Math.abs(mid) < .03 && away < .2 && (!best || Math.abs(mid) < Math.abs(best.mid))) best = { j, m, mid, away, n: r.length }; }
    if (!best) { if (x.o.length) lost.push(x.chain + ':' + x.n); continue; } kept++;
    const a = new Float32Array(ND).fill(NaN); for (let d = 0; d < ND; d++) if (x.a[d] > 0) { const f = at(best.j, (D0 + d) * DAY + (hour[d] > -99 ? hour[d] : 0) * H); if (x.p[d] > 0 && f > 0 && Math.abs(x.p[d] * best.m / f - 1) > .15) continue; a[d] = x.a[d] / best.m; }   // in the contract's units
    cells.push({ e, chain: x.chain, n: x.n, j: best.j, a });
  }
  console.log(`\n== ${slug}: ${days} days, ${Object.keys(q.chainTvls).length} chains, ${C.size} cells with a contract's name, ${kept} at its price, ${lost.length} not (${lost.slice(0, 12).join(' ')})${odd ? `, ${odd} readings of an hour left out` : ''}`);
  console.log('   read at hour (how many days; how far from the price then): ' + Object.entries(y).map(([k, o]) => `${k} ${Object.entries(o.h).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([h, n]) => `${h}h:${n}`).join(' ')} (${(median(o.m) * 100).toFixed(2)}%)`).join(' | '));
}
const head = Buffer.from(JSON.stringify({ T0, N, D0, ND, slugs: SLUGS, when, cells: cells.map(({ e, chain, n, j }) => ({ e, chain, n, j })) })), len = Buffer.alloc(4), w = fs.openSync(OUT, 'w'); len.writeUInt32LE(head.length);
fs.writeSync(w, len); fs.writeSync(w, head); for (const c of cells) fs.writeSync(w, Buffer.from(c.a.buffer)); fs.closeSync(w);
console.log(`\nwrote ${cells.length} cells of ${new Set(cells.map(c => c.j)).size} contracts x ${ND} days, ${(fs.statSync(OUT).size / 1e6).toFixed(0)} MB`);
