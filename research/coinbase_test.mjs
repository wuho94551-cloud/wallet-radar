// Does Coinbase tell anything? A rush of trading there, a price above Binance's (코인베이스 프리미엄), a larger part of the trading.
//   COINBASE=<cb-0.bin,...> TAKER=<taker.bin> BITHUMB=<bt-0.bin,...> LISTINGS=research/listings.json PAGE=research/rules_next.txt UPBIT=<..> SPOT=<..> UP=none SP=none
//   ALSO=./upbit_test.mjs THEN=./spot_test.mjs LAST=./coinbase_test.mjs CQ=check,pick SPLIT=2025-07-01 node research/backtest.mjs <hist.bin> none          (cb-N.bin from coinbase_fetch.mjs)
//
// WRITTEN DOWN BEFORE ANYTHING ABOUT COINBASE'S TRADING WAS GATHERED (2027-01-01)
//
// What is known: a rush of trading on Upbit or on Bithumb says that a coin falls behind, a rush on Binance's spot market only makes other conditions stronger, and a coin that costs more in Korea (김치 프리미엄) says nothing
// that lasts. Coinbase is where the United States buy. People read a price above Binance's as Americans buying, so as 매집. For bitcoin CryptoQuant, who publish that index, found no edge in its sign themselves
// (https://cryptoquant.com/blog/6b045e2925900016f066580b-Coinbase-Premium-Index-Explained-How-to-Read-US-Spot-Demand-for-Bitcoin). This asks it coin by coin, against coins that moved alike. Of Coinbase only the times of
// first trades have been looked at so far (listing_test.mjs).
//
// 1. Three questions, one gathering.
//    a. 급증. The condition the site has for Upbit, word for word: dollars traded in the last 24 hours at five times or more the average of the 30 whole days (UTC) that ended before yesterday, and at least $5M or at least $2M.
//       Says that the coin falls behind, judged after 3 days. Counted when it is new (not on for 24 hours) and 업비트·빗썸 급증 was not on at any hour of the last 24, because then the site says so already.
//    b. 프리미엄. The coin's price on Coinbase over its price on Binance's spot market at the same full hour, less the middle of all listed coins at that hour (what USDT itself costs falls out). The mean of 24 hours and of 7 days.
//       dearer 24h, dearer 7d, and dearer 7d, flat (the price moved no more than 5% in 7 days, 매집 as people mean it): ahead, judged after 7 days. cheaper 24h, cheaper 7d: behind, judged after 3 days.
//    c. 비중. Coinbase's part of what is traded on Coinbase and on Binance's spot market together, over 7 days, against the 90 days before: part up 7d, flat (price within 5%): ahead, after 7 days.
//       And up with Coinbase 3d: up 10% or more in 3 days while Coinbase's part is above its usual (real buyers, people say): ahead, after 7 days.
//    For b and c the coin must have traded at least $0.5M a day on Coinbase over 30 days, so that the last trade of an hour is a price.
//    Thresholds of b and c come from the spread of the measurement alone: what the top 10, 4 and 1.5% of the coin days before July 2025 reach, taken by this code, rounded to two digits.
// 2. First 2023-01 to 2025-06. a goes on as Bithumb's did: at least 50 cases, right against its twins (the 12 listed coins closest in volatility, 24 h and 7 day return) after 3 days with z >= 1.64, and more than half of the
//    time after 24 h and 7 days against its twins and after 3 days against the 20 coins of similar volatility (peers). b and c: from each family the threshold with the highest z against its twins at its horizon goes on, if it
//    came up at least 50 times, that z is at least 1.64, it is right more than half of the time at every horizon against twins and against peers, and so are the thresholds next to it at its horizon.
// 3. What goes on, the five with the highest z at most, is tried once on 2025-07 to 2026-11. It holds up with at least 30 cases, right against its twins at its horizon with z >= 1.96, 2.24, 2.39, 2.50 or 2.58 when one to five
//    go on (0.05 shared among them), and more than half of the time at the two other horizons. If both of a hold up, $2M is taken if the cases that it has and $5M has not are right more than half of the time in both stretches.
// 4. On the site a joins 업비트·빗썸 급증 if, while none of the site's five conditions is on, it is right at least 53% of the time against peers after 3 days with z >= 2 and at least 50 cases over all years, and more than half
//    of the time since July 2025. What says "ahead" goes on the site if over all years it is right at least 53% of the time against peers at its horizon with z >= 2. What says "behind" in b is held to the rule of a.
//    Anything that goes on the site is counted again with other code first.
// 5. If nothing holds up, nothing changes on the site but the record of what was tried. December 2026 is not in the table and stays closed.
//
// PICKED (2027-01-01, run 53102760065, before July 2025 and later were opened): of the 23 conditions one goes on, `cheaper 24h 1` (24 hours 0.033% cheaper than on Binance or more, next to the middle coin): behind its twins
//    52.8% of 6,584 times after 3 days (z 3.9), behind its peers 51.8%. A rush on Coinbase says something for a day only (57 and 58% after 24 h, 51 and 53% after 3 days, 50% after 7). Dearer on Coinbase says nothing (48.7 to
//    52% after 7 days), nor does a larger part of the trading there (50 to 53%), nor a rise that Coinbase takes part in (43 to 50%). So rule 3 asks for z >= 1.96.
//    Coin by coin the premium is tiny: on nine of ten coin days the mean of 24 hours is less than 0.04% above the middle coin's.
//
// RESULT (2027-01-01, run 53104454917): it held up by rule 3, just (51.6% of 4,402, z 2.08), and stops at rule 4: with none of the site's conditions on it is right 50.9% of 9,848 times against its peers, 49.6% since July 2025.
//    Nothing goes on the site but the record. coinbase_recount.py gives the same on all lines. Numbers: results/36.
import fs from 'node:fs';
import { read as readBithumb } from './bithumb_test.mjs';

const B90 = 2160, W = 168;
// Coinbase's hours of every contract that has a market there, the two markets of a renamed coin put together
export function read({ T0, N, D, syms, median }) {
  const pc = v => (v * 100).toFixed(1) + '%', M = [];
  for (const f of process.env.COINBASE.split(',')) { const raw = fs.readFileSync(f), hl = raw.readUInt32LE(0), h = JSON.parse(raw.subarray(4, 4 + hl)); let p = raw.byteOffset + 4 + hl; const take = () => { const a = new Float32Array(raw.buffer.slice(p, p + N * 4)); p += N * 4; return a; }; if (h.T0 !== T0 || h.N !== N) throw new Error(f + ': other hours than the price table'); for (const m of h.m) M.push({ ...m, px: take(), qv: take() }); }
  const C = {}, no = [], used = {};
  for (const m of M) for (const [j, x] of m.on) {   // the same name and, over all its hours, the same price
    const v = []; for (let i = 0; i < N; i++) { const p = m.px[i] * x / D.px[j][i] - 1; if (p === p) v.push(p); } const mid = median(v), away = v.filter(p => Math.abs(p - mid) > .25).length / v.length;
    if (!(Math.abs(mid) < .12) || away > .1 || v.length < 8) { no.push(`${syms[j]}/${m.id}${v.length ? ` ${pc(mid)}${away > .1 ? `, ${pc(away)} of hours away` : ''}` : ' no hours'}`); continue; }
    const c = C[j] ??= { px: new Float32Array(N).fill(NaN), qv: new Float32Array(N).fill(NaN), first: Infinity }; (used[j] ??= []).push(m.id); c.first = Math.min(c.first, m.seen ? m.born : -1);   // first: the row in which trading began, -1 when it was there before the table
    for (let i = 0; i < N; i++) { if (m.seen && i < m.born) continue; if (m.qv[i] >= 0) c.qv[i] = (c.qv[i] >= 0 ? c.qv[i] : 0) + m.qv[i]; if (m.px[i] > 0 && !(c.px[i] > 0 && c.qv[i] - m.qv[i] > m.qv[i])) c.px[i] = m.px[i] * x; }   // hours before its first trade are no trading, not none
  }
  return { M, C, no, used };
}
export const spotOf = ({ T0, N }) => { const fd = fs.openSync(process.env.TAKER), rd = (n, at) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; }, hl = rd(4, 0).readUInt32LE(0), head = JSON.parse(rd(hl, 4)), K = head.cols.length; if (head.T0 !== T0 || head.N !== N) throw new Error('the spot table has other hours than the price table');
  const o = {}, col = (n, c) => { const b = rd(N * 4, 4 + hl + (n * K + head.cols.indexOf(c)) * N * 4); return new Float32Array(b.buffer, b.byteOffset, N); }; head.m.forEach(({ j }, n) => { o[j] = { px: col(n, 'px'), qv: col(n, 'qv') }; }); return o; };

export default function (ctx) {
  const { T0, N, H, HZ, syms, D, list, grade, row, events, collect, seen, spot, split, SPLIT, I0, median, ratio, fill } = ctx, PARTS = (process.env.CQ || 'check').split(','), pc = (v, d = 1) => (v * 100).toFixed(d) + '%', day = i => new Date(T0 + i * H).toISOString().slice(0, 10);
  const { M, C, no, used } = read(ctx), S = spotOf(ctx), { bt } = readBithumb(ctx), DAYS = Math.floor(N / 24) + 1, h0 = Math.round((T0 / H) % 24);
  const sum = f => { const o = new Float64Array(N + 1); for (let i = 0; i < N; i++) { const v = f(i); o[i + 1] = o[i] + (v === v ? v : 0); } return o; }, win = (c, i, n) => c[i + 1] - c[Math.max(0, i + 1 - n)];

  /* a: dollars of the last 24 hours there, and how many times the usual day that is */
  const F = {};
  for (const j in C) { const c = C[j], q = sum(i => c.qv[i]), k = sum(i => c.qv[i] >= 0 ? 1 : NaN), v = new Float32Array(N).fill(NaN), x = new Float32Array(N).fill(NaN);
    for (let i = 24; i < N; i++) { if (win(k, i, 24) < 24) continue; v[i] = win(q, i, 24); const end = i - (i + h0) % 24 - 24, a = end - 720;   // row end is midnight UTC one day before this day began: the 30 whole days until then
      if (a >= 0 && win(k, end, 720) === 720 && c.first <= a && win(q, end, 720) > 0) x[i] = v[i] / (win(q, end, 720) / 30); } F[j] = { v, x, q, k }; }
  const rush = least => (s, i) => !!F[s] && F[s].v[i] >= least && F[s].x[i] >= 5;
  const L = JSON.parse(fs.readFileSync(process.env.LISTINGS)), key = { bit: 'bithumb', cb: 'coinbase', bn: 'binance' }, at = {}; for (const k in key) at[k] = new Map(L[key[k]].map(o => [o.j, Math.round((o.first - T0) / H) + 1]));
  const where = (s, i) => { const o = {}, u = seen(s, i)?.h; if (u) o.up = u; for (const k in key) { const a = at[k].has(s) ? i - at[k].get(s) + 1 : 0; if (a >= 1) o[k] = a; } return o; };
  const on = syms.map(() => new Uint8Array(N)), ko = syms.map(() => new Uint8Array(N)); events(false, (s, i, q) => { on[s][i] = q.down.length; if (q.down.some(d => d[1] === 'ub')) ko[s][i] = 1; }, seen, spot, where, bt);
  const quiet = ([s, i]) => { for (let q = Math.max(0, i - 24); q <= i; q++) if (ko[s][q]) return false; return true; };

  /* b: how much more a coin costs on Coinbase than on Binance's spot market, less the middle of the listed coins at that hour. c: Coinbase's part of both together */
  const both = Object.keys(C).filter(j => S[j]).map(Number), raw = {}, mid = new Float32Array(N).fill(NaN); for (const j of both) { const a = C[j].px, b = S[j].px, r = raw[j] = new Float32Array(N).fill(NaN); for (let i = 0; i < N; i++) { const p = a[i] / b[i] - 1; if (Math.abs(p) < .2) r[i] = p; } }
  for (let i = 0; i < N; i++) { const v = []; for (const s of list[i] || []) { const p = raw[s]?.[i]; if (p === p && p !== undefined) v.push(p); } if (v.length >= 20) mid[i] = median(v); }
  const G = {}; for (const j of both) { const r = raw[j], c = C[j], s = S[j], ok = i => c.qv[i] >= 0 && s.qv[i] >= 0; G[j] = { p: sum(i => r[i] - mid[i]), n: sum(i => r[i] - mid[i] === r[i] - mid[i] ? 1 : NaN), a: sum(i => ok(i) ? c.qv[i] : NaN), b: sum(i => ok(i) ? s.qv[i] : NaN), e: sum(i => ok(i) ? 1 : NaN), t: sum(i => c.px[i] > 0 ? 1 : NaN) }; }
  const live = (s, i) => !!G[s] && i >= 720 && win(F[s].q, i, 720) >= 15e6 && win(G[s].t, i, 720) >= 648, prem = (s, i, n) => win(G[s].n, i, n) >= n * .75 ? win(G[s].p, i, n) / win(G[s].n, i, n) : NaN;
  const part = (s, i, n) => { const g = G[s]; if (i + 1 - n - B90 < 0 || win(g.e, i, n) < n * .9 || win(g.e, i - n, B90) < B90 / 3) return NaN; const f = (k, m) => win(g.a, k, m) / (win(g.a, k, m) + win(g.b, k, m)); return f(i, n) / f(i - n, B90); };
  const flat = (s, i) => Math.abs(ratio(fill[s], i, W)) <= .05, FAM = {   // [direction, judged after, what has to be so, what is measured (more is stronger)]
    'dearer 24h': [1, 168, () => true, (s, i) => prem(s, i, 24)], 'dearer 7d': [1, 168, () => true, (s, i) => prem(s, i, W)], 'dearer 7d, flat': [1, 168, flat, (s, i) => prem(s, i, W)],
    'cheaper 24h': [-1, 72, () => true, (s, i) => -prem(s, i, 24)], 'cheaper 7d': [-1, 72, () => true, (s, i) => -prem(s, i, W)],
    'part up 7d, flat': [1, 168, flat, (s, i) => part(s, i, W)], 'up with Coinbase 3d': [1, 168, (s, i) => ratio(fill[s], i, 72) >= .1, (s, i) => part(s, i, 72)] };
  if (process.env.DUMP) { const o = []; for (const j of Object.keys(C).map(Number)) for (let i = 2500 + j; i < N; i += 149) o.push([j, i, F[j].v[i], F[j].x[i], ...(G[j] ? [prem(j, i, 24), prem(j, i, W), part(j, i, W), part(j, i, 72), live(j, i)] : [])]); fs.writeFileSync(process.env.DUMP, JSON.stringify(o)); }   // some of what was measured, to be held against other code
  const A = {}, spread = {}; for (const f in FAM) { const [dir, h, when, what] = FAM[f], v = []; let n = 0; for (let i = Math.ceil(I0 / 24) * 24 + 12; i < split; i += 24) for (const s of list[i]) if (live(s, i) && when(s, i)) { n++; const x = what(s, i); if (Number.isFinite(x)) v.push(x); } v.sort((a, b) => a - b); const q = p => v[Math.min(v.length - 1, Math.floor(p * v.length))]; spread[f] = [n, v.length, [.5, .75, .9, .96, .985, .995].map(q)];
    const xs = [.9, .96, .985].map(p => +(+q(p)).toPrecision(2)); xs.forEach((x, k) => { A[`${f} ${k + 1}`] = { f, dir, h, x, near: [k - 1, k + 1].filter(y => xs[y] !== undefined && y >= 0).map(y => `${f} ${y + 1}`), get: (a, b) => collect((s, i) => live(s, i) && when(s, i) && what(s, i) >= x, a, b) }; }); }
  const R5 = { '급증 x5, $5M': 5e6, '급증 x5, $2M': 2e6 }; for (const k in R5) A[k] = { f: '급증', dir: -1, h: 72, x: R5[k], rush: true, get: (a, b) => collect(rush(R5[k]), a, b).filter(quiet) };
  const show = (n, e, dir, b = N) => { const o = {}; for (const h of HZ) { o[h] = grade(e.filter(x => x[1] + h < b), dir, h); console.log(row(n, h, o[h])); } return o; }, num = (g, k) => g?.[k] ? `${pc(g[k].hit)} of ${g[k].n}, z ${g[k].z.toFixed(2)}` : 'none';

  if (PARTS.includes('check')) {   // the record only, nothing of what the price did afterwards
    const J = Object.keys(C).map(Number); console.log(`\n== check: ${M.length} markets asked for, ${J.length} contracts found on Coinbase, ${both.length} of them on Binance's spot market too ==\nnot taken: ${no.join('; ')}\nunder another name or two: ${J.filter(j => used[j].length > 1 || used[j][0].split('-')[0] !== syms[j].slice(0, -4)).map(j => `${syms[j]}=${used[j].join('+')}`).join(' ')}`);
    console.log('half-year: coins on the list, on Coinbase, with $0.5M a day there | the middle coin: $ a day there, its part of Coinbase and Binance spot together, hours a day with a trade | the middle of all premiums, and how far the middle coin is from it');
    for (let y = 2023; y < 2027; y++) for (const m of [0, 6]) { const q = Math.round((Date.UTC(y, m + 3, 1) - T0) / H); if (q >= N) continue; const a = list[q].filter(s => F[s]?.v[q] >= 0), b = a.filter(s => live(s, q)); console.log(`${y} ${m ? 'b' : 'a'}: ${list[q].length}, ${a.length}, ${b.length} | ${(median(a.map(s => F[s].v[q])) / 1e6).toFixed(2)}M, ${pc(median(b.map(s => win(G[s].a, q, W) / (win(G[s].a, q, W) + win(G[s].b, q, W)))))}, ${median(b.map(s => win(G[s].t, q, W) / 7)).toFixed(1)} | ${pc(mid[q], 3)}, ${pc(median(b.map(s => Math.abs(prem(s, q, 24))).filter(v => v === v)), 3)}`); }
    // do the hours fit together? The change of an hour on Coinbase against that of the futures one hour earlier, the same hour and the next
    const cor = (x, y) => { let n = 0, a = 0, b = 0, c = 0, d = 0, e = 0; for (let k = 0; k < x.length; k++) { const u = x[k], v = y[k]; if (!(Math.abs(u) < .2) || !(Math.abs(v) < .2)) continue; n++; a += u; b += v; c += u * u; d += v * v; e += u * v; } return (e / n - a / n * b / n) / Math.sqrt((c / n - (a / n) ** 2) * (d / n - (b / n) ** 2)); }, Z = [-1, 0, 1].map(() => []);
    for (const j of both) { const x = [], y = [[], [], []]; for (let i = I0; i < N - 2; i += 3) { const a = C[j].px[i] / C[j].px[i - 1] - 1; if (a !== a) continue; x.push(a); [-1, 0, 1].forEach((k, q) => y[q].push(ratio(D.px[j], i + k, 1))); } if (x.length > 2000) y.forEach((v, q) => Z[q].push(cor(x, v))); } console.log(`the change of an hour there against the contract's an hour before, the same and the next: ${Z.map(v => median(v).toFixed(2)).join(' / ')} (${Z[0].length} coins)`);
    console.log(`\nhow each measurement is spread among the coins that could show it, once a day, before ${SPLIT}`); for (const f in spread) console.log(`${f.padEnd(22)} ${String(spread[f][0]).padStart(6)} coin days, ${String(spread[f][1]).padStart(6)} measured | ${['50%', '75%', '90%', '96%', '98.5%', '99.5%'].map((p, k) => `${p}: ${spread[f][2][k]?.toPrecision(3)}`).join('  ')}`);
    console.log(`\nhow often each condition came up before ${SPLIT} and since`); for (const k in A) { const e = A[k].get(I0, N), a = e.filter(x => x[1] < split); console.log(`${k.padEnd(24)} from ${String(A[k].x).padStart(8)}: ${String(a.length).padStart(5)} ${String(e.length - a.length).padStart(5)}${A[k].rush ? `   (with those that Korea showed too: ${collect(rush(A[k].x)).length})   another condition on ${pc(e.filter(([s, i]) => on[s][i]).length / e.length)}` : ''}`); }
  }
  if (PARTS.includes('pick')) {
    console.log(`\n== ${Object.keys(A).length} conditions, before ${SPLIT} ==`); const R = {}; for (const k in A) R[k] = show(k, A[k].get(I0, split), A[k].dir, split);
    console.log('\n== rule 2 =='); const go = [], fam = {}; for (const k in A) (fam[A[k].f] ??= []).push(k);
    for (const k of fam['급증']) { const g = R[k], t = g[72]?.twin, yes = t?.n >= 50 && t.z >= 1.64 && g[24].twin.hit > .5 && g[168].twin.hit > .5 && g[72].peer.hit > .5; console.log(`>> ${k}: ${num(g[72], 'twin')} against twins after 3 days, ${num(g[24], 'twin')} after 24 h, ${num(g[168], 'twin')} after 7 days, ${num(g[72], 'peer')} against peers after 3 days | ${yes ? 'GOES ON' : 'stays behind'}`); if (yes) go.push([t.z, k]); }
    for (const f in FAM) { const ks = fam[f], h = FAM[f][1], z = k => R[k][h]?.twin?.z ?? -9, best = ks.filter(k => R[k][h]?.twin?.n >= 50).sort((a, b) => z(b) - z(a))[0]; if (!best) { console.log(`>> ${f}: too few cases`); continue; } const fine = HZ.every(x => R[best][x]?.twin?.hit > .5 && R[best][x]?.peer?.hit > .5), near = A[best].near.every(k => R[k][h]?.twin?.hit > .5), yes = z(best) >= 1.64 && fine && near; if (yes) go.push([z(best), best]);
      console.log(`>> ${f}: ${best} (from ${A[best].x}), ${num(R[best][h], 'twin')} against twins after ${h} h, ${num(R[best][h], 'peer')} against peers | every horizon more than half: ${fine ? 'yes' : 'no'}, the thresholds next to it too: ${near ? 'yes' : 'no'} | ${yes ? 'GOES ON' : 'stays behind'}`); }
    console.log('\ngoes on: ' + (go.sort((a, b) => b[0] - a[0]).slice(0, 5).map(x => x[1]).join(';') || 'nothing'));
  }
  const NAMES = (process.env.NAMES || '').split(';').filter(k => A[k]), Z = [0, 1.96, 2.24, 2.39, 2.5, 2.58][NAMES.length];
  if (PARTS.includes('confirm')) for (const k of NAMES) { const { dir, h } = A[k]; console.log(`\n== opened once, ${SPLIT} to ${day(N - 1)}: ${k} (from ${A[k].x}) ==`); const g = show(k, A[k].get(split, N), dir), t = g[h]?.twin, o = HZ.filter(x => x !== h); console.log(`>> ${k}: ${!(t?.n >= 30) ? 'TOO FEW, says nothing' : t.z >= Z && o.every(x => g[x].twin.hit > .5) ? 'HOLDS UP' : 'does not hold up'}: ${num(g[h], 'twin')} against twins after ${h} h (z ${Z} asked), ${o.map(x => `${num(g[x], 'twin')} after ${x} h`).join(', ')}`); }
  if (PARTS.includes('site')) for (const k of NAMES) {   // rule 4
    const { dir, h } = A[k], e = A[k].get(I0, N), all = show(`${k}: all years`, e, dir); if (dir > 0) { const p = all[h]?.peer; console.log(`>> ${k}: ${p?.hit >= .53 && p.z >= 2 ? 'GOES ON THE SITE' : 'does not'}: ${num(all[h], 'peer')} against peers after ${h} h`); continue; }
    const a = show(`${k}: nothing else on`, e.filter(([s, i]) => !on[s][i]), dir), c = show(`${k}: the same, since`, e.filter(([s, i]) => !on[s][i] && i >= split), dir), p = a[h]?.peer; show(`${k}: one of the five on`, e.filter(([s, i]) => on[s][i]), dir);
    console.log(`>> ${k} by itself: ${p?.n >= 50 && p.hit >= .53 && p.z >= 2 && c[h]?.peer?.hit > .5 ? 'GOES ON THE SITE' : 'does not'}: ${num(a[h], 'peer')} against peers after ${h} h, since ${SPLIT} ${num(c[h], 'peer')}`);
    if (k === '급증 x5, $2M') { const big = A['급증 x5, $5M'].get(I0, N), more = e.filter(([s, i]) => !big.some(([t, r]) => t === s && Math.abs(r - i) <= 24)); for (const [n, a, b] of [['before', I0, split], ['since', split, N]]) console.log(`>> between $2M and $5M, ${n}: ${num(show(`between, ${n}`, more.filter(q => q[1] >= a && q[1] < b), dir, b)[72], 'twin')} against twins after 3 days`); }
  }
  if (PARTS.includes('all')) { console.log('\n== all years, for the page; nothing can come back from this =='); for (const k of (process.env.SHOW || Object.keys(A).join(';')).split(';').filter(k => A[k])) show(k, A[k].get(I0, N), A[k].dir); }
  if (process.env.CASES) fs.writeFileSync(process.env.CASES, JSON.stringify(Object.fromEntries(Object.keys(A).map(k => [k, A[k].get(I0, N)]))));
}
