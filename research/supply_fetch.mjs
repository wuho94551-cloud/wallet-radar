// How many coins are in circulation, day by day, next to the futures table of fetch.mjs, for research/supply_test.mjs.
// node research/supply_fetch.mjs <hist.bin> <out.bin> [<day after the last>]
//
// Source: Coin Metrics Community Data (CC BY-NC 4.0, free, no key): estimated market cap divided by the price of the same day is the number of coins.
// An unlock shows as a jump, one to three days after it happened, because whoever counts the coins looks at them that much later.
// The dates in advance are sold (DefiLlama, Tokenomist), so what is about to come can only be told from what came every month before.
import fs from 'node:fs';

const [, , HIST, OUT, END = '2026-12-01'] = process.argv, API = process.env.CM || 'https://community-api.coinmetrics.io/v4/', H = 36e5, DAY = 864e5;
const fd = fs.openSync(HIST), rd = (n, at) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; }, hl = rd(4, 0).readUInt32LE(0), { T0, N, syms, F } = JSON.parse(rd(hl, 4));
const P = new Map(), px = j => P.get(j) ?? P.set(j, (() => { const b = rd(N * 4, 4 + hl + (j * F.length + F.indexOf('px')) * N * 4); return new Float32Array(b.buffer, b.byteOffset, N); })()).get(j), at = (j, t) => { const i = Math.round((t - T0) / H); return i >= 0 && i < N ? px(j)[i] : NaN; };
const median = v => { if (!v.length) return NaN; const a = Float64Array.from(v).sort(); return (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2; };
const D0 = Math.floor(T0 / DAY), ND = Math.round(Date.parse(END + 'T00:00Z') / DAY) - D0, iso = d => new Date((D0 + d) * DAY).toISOString().slice(0, 10), day = t => Math.round(Date.parse(t.slice(0, 10) + 'T00:00Z') / DAY) - D0;

/* at most 10 requests in 6 seconds */
let next = 0; async function get(u) { for (let k = 0; ; k++) { const w = next - Date.now(); if (w > 0) await new Promise(f => setTimeout(f, w)); next = Date.now() + 700; try { const r = await fetch(u, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 200)}`); return await r.json(); } catch (e) { if (k >= 4) throw new Error(`${u.slice(0, 160)}: ${e.message}`); await new Promise(f => setTimeout(f, 3000 * 2 ** k)); } } }
const all = async u => { const o = []; for (let n = u; n;) { const r = await get(n); o.push(...r.data); n = r.next_page_url ? n.split('&next_page_token=')[0] + '&next_page_token=' + encodeURIComponent(r.next_page_token) : null; } return o; };

/* names a coin can have there: its own, an old or a longer one. What comes after _ only tells apart two coins of one name */
const MORE = { POL: ['MATIC'], MATIC: ['POL'], RENDER: ['RNDR'], RNDR: ['RENDER'], KAIA: ['KLAY'], KLAY: ['KAIA'], A: ['EOS'], EOS: ['A'], S: ['FTM', 'SONIC'], AWE: ['STPT'], STPT: ['AWE'], BEAMX: ['BEAM'], SKY: ['MKR'], RAYSOL: ['RAY'], DODOX: ['DODO'], LUNA2: ['LUNA'], BTTC: ['BTT'], TON: ['TONCOIN'], FET: ['ASI'], G: ['GAL'], VELODROME: ['VELO'], RONIN: ['RON'], IOTA: ['MIOTA'], LUNC: ['LUNA'], BNX: ['FORM'], FORM: ['BNX'], AGIX: ['AGIX'], MYRO: ['MYRO'], NEIROETH: ['NEIRO'], ZKSYNC: ['ZK'], DEFI: [], BTCDOM: [] };
const names = s => { const b = s.replace(/(USDT|USDC|BUSD)$/, ''), m = b.match(/^(1000000|10000|1000|1M)(?=[A-Z])(.+)$/), n = m ? m[2] : b, x = m ? (m[1] === '1M' ? 1e6 : +m[1]) : 1; return [[b, 1], ...(m ? [[n, x]] : []), ...(MORE[n] || []).map(q => [q, x])]; };
const by = new Map(); syms.forEach((s, j) => { for (const [n, x] of names(s)) { const l = by.get(n) ?? by.set(n, []).get(n); if (!l.some(o => o[0] === j && o[1] === x)) l.push([j, x]); } });

const span = async m => new Map((await all(API + `catalog-v2/asset-metrics?metrics=${m}&page_size=10000`)).map(a => [a.asset, a.metrics?.[0]?.frequencies?.find(f => f.frequency === '1d')]).filter(x => x[1]));
const [cap, prc] = [await span('CapMrktEstUSD'), await span('PriceUSD')];
const A = [...cap.keys()].map(a => ({ a, o: by.get(a.split('_')[0].toUpperCase()) })).filter(x => x.o && prc.has(x.a));
console.log(`${cap.size} coins with a count, ${A.length} of them with the name of a contract`);
for (const x of A) { x.s = new Float64Array(ND).fill(NaN); x.p = new Float64Array(ND).fill(NaN); } const of = new Map(A.map(x => [x.a, x]));
for (let k = 0; k < A.length; k += 6) for (const r of await all(API + `timeseries/asset-metrics?assets=${A.slice(k, k + 6).map(x => x.a).join(',')}&metrics=CapMrktEstUSD,PriceUSD&frequency=1d&start_time=${iso(0)}&end_time=${iso(ND - 1)}&page_size=10000`)) {
  const x = of.get(r.asset), d = day(r.time), p = +r.PriceUSD, c = +r.CapMrktEstUSD; if (d >= 0 && d < ND && p > 0) { x.p[d] = p; if (c > 0) x.s[d] = c / p; } }

/* the hour of a day's price, and which contract it belongs to */
const far = (x, j, m, h) => { const r = []; for (let d = 0; d < ND; d++) if (x.p[d] > 0) { const a = at(j, (D0 + d) * DAY + h * H); if (a > 0) r.push(x.p[d] * m / a - 1); } return r; };
const score = {}; for (let h = 12; h <= 30; h++) { const v = []; for (const x of A.slice(0, 120)) for (const [j, m] of x.o) { const r = far(x, j, m, h); if (r.length > 60 && Math.abs(median(r)) < .03) v.push(median(r.map(Math.abs))); } score[h] = median(v); }
const HOUR = +Object.entries(score).sort((a, b) => a[1] - b[1])[0][0]; console.log(`a day's price is that of hour ${HOUR} after its start: ${Object.entries(score).map(([h, v]) => `${h}h ${(v * 100).toFixed(2)}%`).join(' ')}`);
const best = new Map(), lost = []; for (const x of A) { let any = false; for (const [j, m] of x.o) { const r = far(x, j, m, HOUR); if (r.length < 20) continue; const mid = median(r), away = r.filter(v => Math.abs(v - mid) > .1).length / r.length; if (Math.abs(mid) >= .03 || away >= .2) continue; any = true; const n = x.s.filter(v => v > 0).length, b = best.get(j); if (!b || n > b.n) best.set(j, { x, m, n }); } if (!any) lost.push(x.a); }
console.log(`${best.size} contracts have their coin, ${lost.length} names with another price or too few days: ${lost.slice(0, 80).join(' ')}`);
const out = [...best].sort((a, b) => a[0] - b[0]).map(([j, { x, m }]) => { const p = px(j); let b = 0; while (b < N && !(p[b] > 0)) b++; return { j, a: x.a, first: Math.min(day(prc.get(x.a).min_time), Math.floor((T0 + b * H) / DAY) - D0), s: Float32Array.from(x.s, v => v / m) }; });
const head = Buffer.from(JSON.stringify({ T0, N, D0, ND, HOUR, coins: out.map(({ j, a, first }) => ({ j, a, first })) })), len = Buffer.alloc(4), w = fs.openSync(OUT, 'w'); len.writeUInt32LE(head.length);
fs.writeSync(w, len); fs.writeSync(w, head); for (const c of out) fs.writeSync(w, Buffer.from(c.s.buffer)); fs.closeSync(w);
console.log(`wrote ${out.length} coins x ${ND} days (${iso(0)} to ${iso(ND - 1)}), ${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB`);
