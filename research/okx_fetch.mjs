// When the coins of the futures table of fetch.mjs began to trade on OKX (USDT, USDC or USD) and on Kraken (dollars or euros), to the hour. For research/okx_test.mjs.
// node research/okx_fetch.mjs <hist.bin> <out.json>
//
// OKX tells when a market opened, and its hours are read from there; Kraken gives its very first trades. Neither answers for markets it has taken down. The price of the first hours is held against the
// contract's, so that another coin of the same name is not taken for it. Coins that had another name before (OLD) are left out: what looks new there was only renamed.
import fs from 'node:fs';

const [, , HIST, OUT] = process.argv, H = 36e5, DAY = 864e5, OKX = process.env.OKX || 'https://www.okx.com/api/v5/', KR = process.env.KRAKEN || 'https://api.kraken.com/0/public/';
const fd = fs.openSync(HIST), rd = (n, at) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; }, hl = rd(4, 0).readUInt32LE(0), { T0, N, syms, F } = JSON.parse(rd(hl, 4)), END = T0 + (N - 1) * H, SINCE = T0 + 60 * DAY;
const price = j => { const b = rd(N * 4, 4 + hl + (j * F.length + F.indexOf('px')) * N * 4); return new Float32Array(b.buffer, b.byteOffset, N); }, row = t => Math.floor((t - T0) / H), sleep = ms => new Promise(r => setTimeout(r, ms)), iso = t => new Date(t).toISOString().slice(0, 16), median = v => { const a = [...v].sort((x, y) => x - y); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : NaN; };
const slot = {}, count = {};
async function get(url, gap) {
  const host = new URL(url).host;
  for (let k = 0; ; k++) {
    const now = Date.now(); slot[host] = Math.max(now, (slot[host] || 0) + gap); if (slot[host] > now) await sleep(slot[host] - now);
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { accept: '*/*', 'user-agent': 'node' } }); count[host] = (count[host] || 0) + 1; if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 120)); const j = await r.json();
      if (host.includes('kraken') && j.error?.length) throw new Error(j.error.join()); if (host.includes('okx') && j.code !== '0') throw new Error(j.code + ' ' + j.msg); return j;
    } catch (e) { if (k >= 5 || /HTTP (403|451)|Unknown asset/.test(e.message)) throw new Error(`${url}: ${e.message}`); await sleep((/Too many|Rate limit/i.test(e.message) ? 8000 : 1200) * 1.7 ** k); }
  }
}
async function each(list, f, width) { let i = 0; await Promise.all(Array.from({ length: width }, async () => { while (i < list.length) await f(list[i++]); })); }
// today's names of coins that went by another one
const OLD = new Set('A POL RENDER KAIA AWE BTT BEAM RAYSOL SKY G S FRAX DODOX LUNA2 CELO NOM FET VELODROME FORM GRAM COMBO DATAIP MANTRA HEI D'.split(' '));
const names = {}; syms.forEach((s, j) => { const b = s.slice(0, -4), m = b.match(/^(1000000|10000|1000|1M)(?=[A-Z])(.+)$/); for (const [n, x] of [[b, 1], ...(m ? [[m[2], m[1] === '1M' ? 1e6 : +m[1]]] : [])]) (names[n] ??= []).push([j, x]); });
const out = { made: new Date().toISOString(), T0, N, okx: [], kraken: [], lost: [] }, lost = out.lost, known = n => names[n] && !OLD.has(n);
// rows: [time, price in dollars] of the first hours
function put(x, n, first, rows) {
  for (const [j, k] of names[n]) {
    const q = price(j), r = rows.map(([t, p]) => { const i = row(t) + 1; return i > 0 && i < N && q[i] > 0 ? p * k / q[i] : NaN; }).filter(v => v === v);
    if (r.length < 3) { lost.push(`${x} ${n}: ${r.length} prices next to ${syms[j]}`); continue; } const d = median(r) - 1; if (Math.abs(d) > .15) { lost.push(`${x} ${n}: ${(d * 100).toFixed(0)}% from ${syms[j]}`); continue; }
    out[x].push({ u: n, j, first: Math.floor(first / H) * H, d: +d.toFixed(4) });
  }
}
const say = (x, all, L) => console.log(`${x}: ${all.length} of its coins are in the futures table, ${L.length} of them new there since ${iso(SINCE).slice(0, 10)}; kept ${out[x].length}`);
try {
  const I = (await get(OKX + 'public/instruments?instType=SPOT', 150)).data, by = {}; for (const x of I) if (['USDT', 'USDC', 'USD'].includes(x.quoteCcy) && known(x.baseCcy) && +x.listTime > 0) (by[x.baseCcy] ??= []).push([+x.listTime, x.instId]);
  const all = Object.keys(by), L = all.filter(n => { const t = Math.min(...by[n].map(a => a[0])); return t >= SINCE && t <= END; }); console.log(`okx: ${I.length} markets`);
  await each(L, async n => {   // the hours after the time it opened, on the market that came first
    const [t, id] = by[n].sort((a, b) => a[0] - b[0])[0], c = (await get(`${OKX}market/history-candles?instId=${id}&bar=1H&after=${t + 72 * H}&limit=100`, 130)).data.map(k => [+k[0], +k[4], +k[7]]).filter(k => k[2] > 0).sort((a, b) => a[0] - b[0]);
    if (!c.length) return lost.push(`okx ${n}: no hours after ${iso(t)}`); if (Math.abs(c[0][0] - t) > 30 * H) return lost.push(`okx ${n}: opened ${iso(t)}, first hour ${iso(c[0][0])}`); put('okx', n, c[0][0], c.slice(0, 48));
  }, 4); say('okx', all, L);
} catch (e) { console.log('okx: ' + e.message); }
try {
  const P = Object.values((await get(KR + 'AssetPairs', 1100)).result), by = {}; for (const p of P) { const [b, q] = (p.wsname || '').split('/'), n = { XBT: 'BTC', XDG: 'DOGE' }[b] || b; if (['USD', 'EUR'].includes(q) && known(n)) (by[n] ??= {})[q] = p.altname; }
  const all = Object.keys(by), eur = {}; console.log(`kraken: ${P.length} pairs`); const L = [];
  for (const n of all) {
    let best = null; for (const q of ['USD', 'EUR']) if (by[n][q]) { const r = (await get(`${KR}Trades?pair=${by[n][q]}&since=0&count=1000`, 1300)).result, t = Object.values(r).find(Array.isArray); if (!t?.length) { lost.push(`kraken ${n} ${q}: no trades`); continue; } if (!best || t[0][2] * 1e3 < best.t - H) best = { t: t[0][2] * 1e3, q, rows: t.map(a => [a[2] * 1e3, +a[0]]) }; if (best.q === 'USD' && best.t < SINCE) break; }
    if (!best || best.t < SINCE || best.t > END) continue; L.push(n);
    if (best.q === 'EUR') { const h = Math.floor(best.t / H); eur[h] ??= +Object.values((await get(`${KR}Trades?pair=EURUSD&since=${h * H}000000&count=5`, 1300)).result).find(Array.isArray)[0][0]; best.rows = best.rows.map(([t, p]) => [t, p * eur[h]]); }
    put('kraken', n, best.t, best.rows.filter(a => a[0] < best.t + 48 * H));
  } say('kraken', all, L);
} catch (e) { console.log('kraken: ' + e.message); }
for (const x of ['okx', 'kraken']) out[x].sort((a, b) => a.first - b.first);
fs.writeFileSync(OUT, JSON.stringify(out)); console.log('requests', JSON.stringify(count), '\nleft out:', lost.join('; ') || 'none');
