// Does a coin keep falling behind the others while it is new on the futures market?
//   node research/young_test.mjs <hist.bin> <young.bin> <check|pick|confirm|all>
//
// WRITTEN DOWN BEFORE ANY PRICE OF A NEW COIN WAS GATHERED (2027-01-01)
//
// What is known: a coin falls behind right after its first trade on Upbit, Bithumb, Coinbase or Binance's spot market (listing_test.mjs), and people say that new coins go down for months, because early holders
// sell and locked coins come free. On the site a coin has none of the down signals until it has a whole month of trading on Binance's futures behind it, as they look at the volume of last month. Until now only
// the names of the files in the archive have been looked at: 519 contracts of coins began between December 2022 and November 2026, 342 of them before July 2025.
//
// 1. The cases: every USDT contract of a coin (no stocks, metals or stablecoins) that began on Binance's futures since December 2022, whether it is still there or not. Left out are contracts that took the
//    place of another one within two weeks, because the coin had only changed its name; `check` finds them by price, and they are listed in SWAPPED before anything is graded. A coin is looked at two days after
//    its first trade (by then the archive has its first file, so the site can know) and every seven days after that. It counts only when it traded $5M a day or more over the last seven days, as elsewhere.
// 2. Three conditions, all say that it falls behind: `first month` (2, 9, 16, 23 days old), `second and third month` (30 to 86 days), `fourth to sixth month` (93 to 177 days). No stretch of seven days is used twice
//    for a coin.
// 3. They are judged after 7 days, because a slow thing is asked for, against the 20 coins on the month's list that swung most like it over the same hours (its last seven days, or its two days of life).
//    New coins are wild, and wild coins are behind the middle of the list more often than not.
// 4. First the cases before July 2025. A condition goes on with at least 30 cases, z >= 1.64 after 7 days, and right more than half of the time after 3 days too.
// 5. What goes on is tried once on the cases from July 2025 to November 2026. It holds up with at least 20 cases, z >= 1.64 / 1.96 / 2.13 after 7 days when one / two / three go on (0.05 shared, one-sided), and right
//    more than half of the time after 3 days.
// 6. On the site what holds up becomes a condition like the others if over all years it was right at least 53% of the time after 3 days against the coins that swing like it, with z >= 2, and more than half of the time
//    since July 2025. If it holds up but misses that, the coin's page only says what the record says. If nothing holds up, nothing changes on the site but the list of what was tried.
// 7. Printed next to it and not used for any decision: 24 h and 3 days, against the whole list, by year, what a short had left after funding, only coins that are on Hyperliquid now, only coins without an older
//    pair on Binance's spot market.
//
// The record (2027-01-01, gathered before anything was graded): 519 contracts that began since December 2022, each for its first half year. 12 of them took the place of another one within two weeks, at the same price
// or at a round share of it (RENDER for RNDR, POL for MATIC, S for FTM, A for EOS, FORM for BNX, GRAM for TON, NOM for OMNI, SKY for MKR, COMBO for COCOS, FRAX for FXS, DATAIP for IP, MANTRA for OM). Five more only
// changed their name too, with a longer pause between (G, KAIA, HEI, D, AWE), and are left out as well. That was settled here, before any of them was graded. In the first month a coin had $5M a day almost always
// (1,316 of 1,342 looks before July 2025, 712 of 734 since), later less often (from the fourth month on 2,871 of 3,298 and 1,884 of 3,333).
//
// PICKED (after the cases before July 2025 had been graded and before the later ones were opened): `first month` (behind its peers after 7 days 59.7% of 1,272, z 5.1; after 3 days 57.2%) and
// `second and third month` (54.4% of 2,426, z 4.0; 52.9%) go on, so z 1.96 is asked of each. `fourth to sixth month` was behind 49.3% of the time and stays behind.
//
// RESULT (2027-01-01, opened once, results/26): both FAILED. Since July 2025 the first month was behind its peers 53.8% of the time after 7 days (691 cases, z 1.56 where 1.96 was asked) and 51.8% after 3 days, the
// second and third month 51.1% and 51.8%. Against the whole list new coins were still behind (58.6% after 7 days), but so is any coin that swings as much. On average they gained on the others since July 2025,
// because a few shot up: after 7 days the middle one had lost 6.7%, and the average coin had gained 2.1%. Over all years a short had nothing left after funding. So nothing of this
// goes on the site but the record. Counted again with young_recount.py: every line the same.
import fs from 'node:fs';

const [,, HIST, YOUNG, PART = 'check'] = process.argv, H = 36e5, DAY = 24, SPLIT = process.env.SPLIT || '2025-07-01', NAMES = (process.env.NAMES || '').split(';').filter(Boolean);
// contracts that took the place of another one, found by `check` before anything was graded
const SWAPPED = new Set('RENDER,POL,S,A,FORM,GRAM,NOM,SKY,COMBO,FRAX,DATAIP,MANTRA,G,KAIA,HEI,D,AWE'.split(',').map(s => s + 'USDT'));
const read = (fd, at, n) => { const b = Buffer.alloc(n); let g = 0; while (g < n) { const r = fs.readSync(fd, b, g, n - g, at + g); if (!r) throw new Error('short file'); g += r; } return b; };

/* the coins of each month's list, from the same table as all other tests: price and volume only */
const fd = fs.openSync(HIST), hl = read(fd, 0, 4).readUInt32LE(0), { T0, N, mStart, syms, F, uni } = JSON.parse(read(fd, 4, hl)), px = [], daily = [];
for (let s = 0; s < syms.length; s++) {
  const col = f => { const b = read(fd, 4 + hl + (s * F.length + F.indexOf(f)) * N * 4, N * 4); return new Float32Array(b.buffer, b.byteOffset, N); }, q = col('qv'); px.push(col('px').slice());
  daily.push(mStart.slice(0, -1).map((_, m) => { if (!m) return 0; const a = Math.round((mStart[m - 1] - T0) / H) + 1, b = Math.round((mStart[m] - T0) / H); let t = 0; for (let i = a; i <= b; i++) if (q[i] >= 0) t += q[i]; return t / (b - a + 1) * 24 / 1e6; }));
}
const born = px.map(p => { let i = 0; while (i < N && !(p[i] > 0)) i++; return i; }), fill = px.map(p => { const o = p.slice(); for (let i = 1; i < N; i++) if (!(o[i] > 0)) o[i] = o[i - 1]; return o; });
const month = new Uint8Array(N); for (let m = 0; m < uni.length; m++) month.fill(m, Math.round((mStart[m] - T0) / H), Math.min(N, Math.round((mStart[m + 1] - T0) / H)));
const list = i => { const m = month[i]; return uni[m].filter(s => daily[s][m] >= 5 && px[s][i] > 0); }, split = Math.round((Date.parse(SPLIT + 'T00:00Z') - T0) / H), date = i => new Date(T0 + i * H).toISOString();

/* the new coins: row 0 is the end of the first hour with a trade */
const fy = fs.openSync(YOUNG), yl = read(fy, 0, 4).readUInt32LE(0), Y = JSON.parse(read(fy, 4, yl)), LEN = Y.LEN; if (Y.T0 !== T0 || Y.N !== N) throw new Error('the two tables have different hours');
const young = Y.syms.map((s, j) => { const col = k => { const b = read(fy, 4 + yl + (j * 3 + k) * LEN * 4, LEN * 4); return new Float32Array(b.buffer, b.byteOffset, LEN).slice(); }, p = col(0), q = col(1), f = col(2), g = p.slice(); for (let i = 1; i < LEN; i++) if (!(g[i] > 0)) g[i] = g[i - 1]; return { s, at: Y.at[j], spot: Y.spot[j], p, q, f, g, me: syms.indexOf(s) }; });

const BANDS = { 'first month': [2, 9, 16, 23], 'second and third month': [30, 37, 44, 51, 58, 65, 72, 79, 86], 'fourth to sixth month': Array.from({ length: 13 }, (_, k) => 93 + 7 * k) }, HZ = [24, 72, 168], PEERS = 20;
const usual = (c, k) => { const n = Math.min(168, k); let t = 0; for (let i = k - n + 1; i <= k; i++) if (c.q[i] >= 0) t += c.q[i]; return t / n * 24 / 1e6; };   // $M a day
// one case: [coin, hours since its first trade, hour of the table]
const cases = (ages, from, to) => young.filter(c => !SWAPPED.has(c.s)).flatMap(c => ages.map(d => [c, d * DAY, c.at + d * DAY])).filter(([c, k, i]) => i >= from && i < to && i + 24 < N && c.p[k] > 0 && usual(c, k) >= 5);

const median = v => { if (!v.length) return NaN; const a = Float64Array.from(v).sort(), n = a.length; return (a[(n - 1) >> 1] + a[n >> 1]) / 2; }, mean = v => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (f, i, n) => { let a = 0, b = 0; for (let j = i - n + 1; j <= i; j++) { const r = Math.log(f[j] / f[j - 1]); a += r; b += r * r; } return Math.sqrt(Math.max(0, b / n - (a / n) ** 2)); };
const memo = new Map(), swing = (i, n) => { const k = i * 200 + n; if (!memo.has(k)) memo.set(k, list(i).filter(s => born[s] < i - n).map(s => [s, sd(fill[s], i, n)]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1])); return memo.get(k); };
// z and t as in backtest.mjs: whole stretches of the horizon count, not single cases
function test(x, e, at, h) {
  const n = x.length, B = {}; if (!n) return null; let hit = 0; const mu = mean(e); for (let j = 0; j < n; j++) { const b = B[Math.floor(at[j] / h)] ??= [0, 0], w = x[j] > 0 ? 1 : x[j] < 0 ? 0 : .5; hit += w; b[0] += w - .5; b[1] += e[j] - mu; }
  const v = Object.values(B); return { n, hit: hit / n, mean: mu, z: (hit - n / 2) / Math.sqrt(Math.max(n / 4, v.reduce((a, b) => a + b[0] ** 2, 0))), t: mu / (Math.sqrt(v.reduce((a, b) => a + b[1] ** 2, 0)) / n) };
}
const rows = new Map();   // everything that is needed of a case after h hours
function look(c, k, i, h) {
  const key = c.s + k + '/' + h; if (rows.has(key)) return rows.get(key); let o = null;
  if (i + h < N && k + h < LEN) {
    const ret = s => fill[s][i + h] / fill[s][i] - 1, own = c.g[k + h] / c.g[k] - 1, all = list(i).filter(s => s !== c.me).map(ret), n = Math.min(168, k), L = swing(i, n).filter(x => x[0] !== c.me), v = sd(c.g, k, n); let a = 0; while (a < L.length && L[a][1] < v) a++;
    const from = Math.max(0, Math.min(a - PEERS / 2, L.length - PEERS)), near = L.slice(from, from + PEERS).map(x => ret(x[0])); let fund = 0; for (let j = k + 1; j <= k + h; j++) fund += c.f[j];
    o = { own, mid: median(all), avg: mean(all), pm: median(near), pa: mean(near), np: near.length, fund };
  }
  rows.set(key, o); return o;
}
function grade(ev, h) {
  const A = [[], [], []], P = [[], [], []], own = [], net = [], lead = [], y = {};
  for (const [c, k, i] of ev) { const o = look(c, k, i, h); if (!o || o.np < PEERS) continue; A[0].push(o.mid - o.own); A[1].push(o.avg - o.own); A[2].push(i); P[0].push(o.pm - o.own); P[1].push(o.pa - o.own); P[2].push(i); own.push(o.own); net.push(-o.own + o.fund); lead.push(o.avg - o.own + o.fund); const q = y[date(i).slice(2, 4)] ??= [0, 0]; q[0]++; q[1] += o.pm > o.own; }
  return own.length ? { n: own.length, all: test(...A, h), peer: test(...P, h), own, net: test(net, net, A[2], h), lead: test(lead, lead, A[2], h), y } : null;
}
const pc = (v, d = 1) => (v > 0 ? '+' : '') + (v * 100).toFixed(d), cell = g => `hit ${(g.hit * 100).toFixed(1)}% z ${g.z.toFixed(2).padStart(5)} mean ${pc(g.mean, 2).padStart(6)} t ${g.t.toFixed(1).padStart(4)}`;
const line = (name, h, g) => g ? `${name.padEnd(36)} ${String(h).padStart(3)}h n=${String(g.n).padStart(5)} | list ${cell(g.all)} | peers ${cell(g.peer)} | coin ${pc(mean(g.own), 2)}, middle ${pc(median(g.own), 2)}, up ${(g.own.filter(v => v > 0).length / g.n * 100).toFixed(0)}% | short after funding ${pc(g.net.mean, 2)} t ${g.net.t.toFixed(1)} | ${Object.entries(g.y).map(([y, v]) => `${y}: ${(v[1] / v[0] * 100).toFixed(0)}% (${v[0]})`).join('  ')}` : `${name.padEnd(36)} ${h}h none`;
const show = (name, ev) => HZ.map(h => { const g = grade(ev, h); console.log(line(name, h, g)); return g; });
console.log(`${syms.length} coins of the lists, ${young.length} new contracts, ${date(0).slice(0, 10)} to ${date(N - 1).slice(0, 10)}`);

if (PART === 'check') {
  console.log('\n== the record by itself ==');
  for (const [b, ages] of Object.entries(BANDS)) for (const [n, f, t] of [['before', 0, split], ['since', split, N]]) { const all = young.filter(c => !SWAPPED.has(c.s)).flatMap(c => ages.map(d => c.at + d * DAY)).filter(i => i >= f && i < t && i + 24 < N).length, e = cases(ages, f, t); console.log(`${b}, ${n} ${SPLIT}: ${all} looks at a coin, ${e.length} with $5M a day, of ${new Set(e.map(x => x[0].s)).size} coins; on the month's list itself ${e.filter(([c, , i]) => c.me >= 0 && uni[month[i]].includes(c.me)).length}`); }
  console.log('\nof all contracts:', young.filter(c => c.at + 48 < N && !(c.p[48] > 0)).map(c => c.s).join(' ') || 'every one', 'had no price two days after the first trade');
  console.log('\ncontracts that may have taken the place of another: that one had its last hour with a changing price at most 14 days before or 3 days after, and the prices differ by a round number');
  const end = px.map((p, s) => { let i = N - 1; while (i > 0 && !(p[i] > 0 && p[i - 1] > 0 && p[i] !== p[i - 1])) i--; return i; });
  for (const c of young) for (let s = 0; s < syms.length; s++) { const gap = c.at - end[s]; if (s === c.me || gap > 14 * 24 || gap < -3 * 24) continue; const r = c.g[0] / fill[s][Math.min(c.at, end[s])], e = Math.log10(r), d = Math.abs(e - Math.round(e)); console.log(`   ${c.s} (${date(c.at).slice(0, 13)}) after ${syms[s]} (until ${date(end[s]).slice(0, 13)}), price times ${r.toPrecision(4)}${d < .08 ? '   <- a round number' : ''}`); }
}

const verdict = (g, z, n) => g[2] && g[2].n >= n && g[2].peer.z >= z && g[1].peer.hit > .5, say = g => g[2] ? `${(g[2].peer.hit * 100).toFixed(1)}% of ${g[2].n}, z ${g[2].peer.z.toFixed(2)} against its peers after 7 days, ${(g[1].peer.hit * 100).toFixed(1)}% of ${g[1].n} after 3 days` : 'no cases';
if (PART === 'pick') {
  console.log(`\n== three conditions, before ${SPLIT} ==`); const on = [];
  for (const b in BANDS) { const g = show(b, cases(BANDS[b], 0, split)), ok = verdict(g, 1.64, 30); if (ok) on.push(b); console.log(`>> ${b}: ${say(g)} | ${ok ? 'GOES ON' : 'stays behind'}`); }
  console.log('goes on: ' + (on.join(';') || 'nothing'));
}
if (PART === 'confirm') { const z = [1.64, 1.96, 2.13][NAMES.length - 1]; for (const b of NAMES) { console.log(`\n== opened once, ${SPLIT} to ${date(N - 1).slice(0, 10)}: ${b} ==`); const g = show(b, cases(BANDS[b], split, N)); console.log(`>> ${b}: ${verdict(g, z, 20) ? 'HOLDS UP' : 'FAILED'}: ${say(g)}, z ${z} was asked`); } }
if (PART === 'all') {
  const hl = process.env.HL ? new Set(JSON.parse(fs.readFileSync(process.env.HL)).coins.map(c => c.c)) : null, name = s => { const m = s.match(/^(1000000|10000|1000|1M)?(.+)USDT$/); return m[1] ? 'k' + m[2] : m[2]; };
  for (const b in BANDS) {
    console.log(`\n== all years: ${b} ==`); const e = cases(BANDS[b], 0, N), g = show(b, e);
    console.log(`>> rule 6, ${b}: ${g[1].peer.hit >= .53 && g[1].peer.z >= 2 && grade(cases(BANDS[b], split, N), 72)?.peer.hit > .5 ? 'good enough' : 'not good enough'} for a condition of its own: ${(g[1].peer.hit * 100).toFixed(1)}% of ${g[1].n} against its peers after 3 days, z ${g[1].peer.z.toFixed(2)}`);
    if (hl) show('  only what is on Hyperliquid now', e.filter(x => hl.has(name(x[0].s))));
    const m = i => date(i).slice(0, 7), older = x => x[0].spot && x[0].spot < m(x[0].at - 30 * 24); show('  no older pair on the spot market', e.filter(x => !older(x))); show('  with an older pair there', e.filter(older));
    for (const d of BANDS[b].length < 5 ? BANDS[b] : []) show(`  ${d} days old`, e.filter(x => x[1] === d * 24));
  }
  for (const h of HZ) { const g = grade(cases(BANDS['first month'], 0, N), h), v = g.own.slice().sort((a, b) => a - b), q = p => pc(v[Math.round(p * (v.length - 1))]); console.log(`first month, price after ${h} h: lowest ${q(0)}%, tenth ${q(.1)}%, quarter ${q(.25)}%, middle ${q(.5)}%, three quarters ${q(.75)}%, nine tenths ${q(.9)}%, highest ${q(1)}% | 20% or more higher ${(v.filter(x => x >= .2).length / v.length * 100).toFixed(1)}%, 20% or more lower ${(v.filter(x => x <= -.2).length / v.length * 100).toFixed(1)}%`); }
}
