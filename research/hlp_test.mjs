// Does it mean anything when HLP, the other side of everybody else on Hyperliquid, is far long or short in a coin?
//   HLP=<directory with the files of hlp_fetch.mjs> ALSO=./hlp_test.mjs HP=check SPLIT=2025-07-01 node research/backtest.mjs <hist.bin> none
//
// WRITTEN DOWN BEFORE THE FIRST GRADING (2027-01-01). Only the record itself had been looked at (part `check`: how it is spread, and whether it goes against the price of the same day),
// never next to what the price did afterwards.
//
// 1. Measured is what HLP's vaults together held in a coin on average over a UTC day, in usual days of trading on Hyperliquid (average of the last 30 days). HLP quotes both sides of every
//    market, so when it is short, everybody else together is long. "Crowd long x": HLP is short by x usual days or more. "Crowd bought x in 3d": its size fell by x usual days over three
//    days, in coins at the price of today. "As never in 30d": lower (or higher) than on each of the 30 days before, and short (or long). A day is used from one hour after its end.
//    Only coins on the list of the site, whose price on Hyperliquid fits Binance's.
// 2. A signal counts when it is new (not on for 24 h). It is held against its twins, the 12 listed coins closest to it in volatility, 24 h return and 7 day return, so that a coin is only
//    compared with coins that went as far up or down.
// 3. Eight families. Down, judged after 3 days: the crowd is long; it bought in 3 days; it is as long as never. Up, judged after 7 days: it is short; it sold in 3 days; it is as short as
//    never; it bought in 7 days while the price stood still (5% at most, 매집); it sold in 7 days while the price held (-2% or better, somebody took it all).
//    The thresholds are the 10%, 5% and 2% ends of the spread before the split, rounded (Q below); 30, 60 and 120 days for "as never".
// 4. They are compared from July 2023 to June 2025 only. From each family the condition with the highest z against its twins at its horizon goes on, if that z is at least 1, it came up at
//    least 50 times, it is right more than half of the time after 24 h, 3 days and 7 days against twins and against the 20 coins of similar volatility, and so are the thresholds next to it
//    at its horizon against twins.
// 5. What goes on is tried once on July 2025 to November 2026. It holds up when it is right against its twins at its horizon with z >= 2.33 (0.05 / 5, one-sided; with more than five 2.5),
//    more than half of the time at the two other horizons, and more than half of the time both before and after 2026-04-01.
// 6. It becomes a signal of its own only if over all years it is right at least 53% of the time against the coins of similar volatility with z >= 2: a "down" while none of the site's own
//    conditions is on, an "up" also more often than 95 of 100 random draws of coins with a record at the same hours. A "down" that holds up but fails this may only support the others, and
//    only if they are right more often with it by 2 standard errors.
// 7. If nothing holds up, nothing goes on the site but a line in 시험해 보고 뺀 것. December 2026 is not in the table and stays closed.
//
// SEEN BEFORE THE THRESHOLDS WERE SET (part `check`): the record begins in January 2024, so rule 4 has 18 months instead of 24. Nearly all of it is HLP's Strategy A and B. What HLP holds has shrunk: in the
//    middle coin $38K in early 2024, $10K in early 2025, about $1K in late 2026, which is 1.6%, 0.5% and less than 0.1% of a usual day. It is far from being the other side of everybody any more.
//
// RESULT (2027-01-01): nothing. Until June 2025 none of the eight families met rule 4, so July 2025 to November 2026 was not opened for this question. Best of each, right against its twins at its horizon: crowd long 52.1%
//    of 1,647 (z 1.6), bought in 3 days 51.3%, as long as never 50.8%; crowd short 48.2%, sold in 3 days 50.1%, as short as never 46.0%, bought with a flat price 51.1%, sold with a price that held 48.8%. HLP's size and its
//    changes had a daily rank correlation between -0.014 and 0.002 with what came next. Counted again with hlp_recount.py: the same number of cases on all 72 lines, the same shares on 65, within 0.3 points on the other 7.
//    Coins the crowd was short in as never in 30 days fell behind their twins in 54.2% of 1,879 cases over 7 days (z 2.6). That is the other way round than asked and may only be asked on months from December 2026 on.
import fs from 'node:fs';
import zlib from 'node:zlib';

export default async function (ctx) {
  const { T0, N, H, HZ, syms, D, list, grade, row, collect, FX, median, ret, twins, peers, split, SPLIT, I0 } = ctx, PARTS = (process.env.HP || 'check').split(','), DIR = process.env.HLP, gz = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(`${DIR}/${f}`)));
  const kids = fs.readdirSync(DIR).filter(f => /^hlp-\d\.json\.gz$/.test(f)).map(gz).filter(k => k.child), vol = gz('volume.json.gz'), D0 = Date.UTC(2023, 4, 1) / 864e5, ND = Date.UTC(2026, 11, 1) / 864e5 - D0, h0 = Math.round(D0 * 24 - T0 / H), pc = v => (v * 100).toFixed(1) + '%', nan = () => new Float64Array(ND).fill(NaN);

  /* HLP's size in a coin, all child vaults together, in coins and in usual days of trading on Hyperliquid (the last 30 days). Negative: everybody else together is long */
  const pos = {}; for (const k of kids) for (const [d, c, q] of k.rows) { const a = pos[k.coins[c]] ??= nan(), i = d - D0; if (i >= 0 && i < ND) a[i] = (a[i] || 0) + q; }
  const M = {}, out = { none: [], far: [] }; let used = 0;
  for (const c in pos) {
    if (!vol[c]) { out.none.push(c); continue; }
    const k = /^k[A-Z]/.test(c), j = [k ? '1000' + c.slice(1) : c, k ? c.slice(1) : '1000' + c].map(n => syms.indexOf(n + 'USDT')).find(j => j >= 0); if (j === undefined) { out.none.push(c); continue; }
    const px = nan(), v = nan(); for (const [d, p, q] of vol[c]) { const i = d - D0; if (i >= 0 && i < ND) { px[i] = p; v[i] = q; } }
    // another coin of the same name has another price. A factor of ten or a thousand is only another unit
    const r = []; for (let d = 0; d < ND; d++) { const i = h0 + (d + 1) * 24, b = i >= 0 && i < N ? D.px[j][i] : NaN; if (px[d] > 0 && b > 0) r.push(Math.log10(px[d] / b)); } const off = median(r); if (!r.length || Math.abs(off - Math.round(off)) > .02) { out.far.push(`${c} (${r.length} days, ${off.toFixed(2)})`); continue; }
    const p = pos[c], u = nan(), x = nan(); for (let d = 0; d < ND; d++) { let s = 0, n = 0; for (let e = Math.max(0, d - 29); e <= d; e++) if (v[e] >= 0) { s += v[e]; n++; } if (n >= 20 && s > 0 && p[d] === p[d]) { u[d] = s / n; x[d] = p[d] * px[d] / u[d]; } }
    const m = M[j] = { c, p, px, u, x, n: {}, lo: {}, hi: {} }; used++;
    for (const n of [1, 3, 7]) { m.n[n] = nan(); for (let d = n; d < ND; d++) m.n[n][d] = (p[d] - p[d - n]) * px[d] / u[d]; }   // the change in coins, at today's price
    for (const K of [30, 60, 120]) { const lo = m.lo[K] = new Uint8Array(ND), hi = m.hi[K] = new Uint8Array(ND); for (let d = K; d < ND; d++) { let a = Infinity, b = -Infinity, n = 0; for (let e = d - K; e < d; e++) if (p[e] === p[e]) { a = Math.min(a, p[e]); b = Math.max(b, p[e]); n++; } if (n >= K * .8) { lo[d] = p[d] < a; hi[d] = p[d] > b; } } }
  }
  const known = new Int16Array(N).fill(-1); for (let i = 0; i < N; i++) known[i] = Math.max(-1, Math.min(ND - 1, Math.floor((i - h0 - 1) / 24) - 1));   // a day is used from one hour after its end
  const at = f => (s, i) => { const d = known[i], m = M[s]; return m && d >= 0 ? f(m)[d] : NaN; }, X = at(m => m.x), ch = n => at(m => m.n[n]), lo = K => at(m => m.lo[K]), hi = K => at(m => m.hi[K]), has = (s, i) => X(s, i) === X(s, i);

  if (PARTS.includes('check')) {
    console.log(`\n== check: ${kids.map(k => `${k.name} ${k.rows.length}`).join(', ')} days of a coin; ${used} coins used; no contract on Binance's lists: ${out.none.join(' ')}; price does not fit: ${out.far.join(', ') || 'none'} ==`);
    const by = {}; for (let i = I0 + 2; i < N; i += 24) { const t = new Date(T0 + i * H), y = t.toISOString().slice(0, 4) + (t.getUTCMonth() < 6 ? 'a' : 'b'), o = by[y] ??= { n: 0, l: 0, h: 0, a: [], long: 0, usd: [] }; o.n++; o.l += list[i].length; for (const s of list[i]) if (has(s, i)) { const d = known[i], m = M[s]; o.h++; o.a.push(Math.abs(X(s, i))); o.long += X(s, i) > 0; o.usd.push(Math.abs(m.p[d] * m.px[d])); } }
    for (const [y, o] of Object.entries(by)) console.log(`${y}: on the list ${(o.l / o.n).toFixed(0)} coins a day, with HLP's size ${(o.h / o.n).toFixed(0)} | HLP long in ${(o.long / o.h * 100).toFixed(0)}% | size, the middle $${(median(o.usd) / 1e3).toFixed(0)}K, ${pc(median(o.a))} of a usual day`);
    const q = (name, f) => { const v = []; for (let i = I0 + 2; i < split; i += 24) for (const s of list[i]) { const x = f(s, i); if (Number.isFinite(x)) v.push(x); } v.sort((a, b) => a - b); console.log(name.padEnd(22) + `${v.length} days of a coin | ` + [.01, .02, .05, .1, .25, .5, .75, .9, .95, .98, .99].map(p => `${p * 100}%: ${v[Math.floor(p * (v.length - 1))]?.toFixed(3)}`).join('  ')); };
    console.log(`\nhow it is spread among the coins of the list, once a day, before ${SPLIT}`); q('size', X); for (const n of [1, 3, 7]) q(`change over ${n}d`, ch(n));
    for (const K of [30, 60, 120]) { let a = 0, b = 0, n = 0; for (let i = I0 + 2; i < split; i += 24) for (const s of list[i]) if (has(s, i)) { n++; a += lo(K)(s, i) === 1; b += hi(K)(s, i) === 1; } console.log(`never as far short in ${K} days: ${pc(a / n)}, never as far long: ${pc(b / n)}`); }
    // does the record fit the clock? Who buys from HLP does it while the price goes up, so the change of a day goes against the return of that same day
    const rk = v => { const o = v.map((x, k) => [x, k]).sort((a, b) => a[0] - b[0]), r = new Float64Array(v.length); o.forEach((x, k) => r[x[1]] = k); return r; }, cor = (x, y) => { const a = rk(x), b = rk(y), m = (x.length - 1) / 2; let p = 0, q = 0; for (let k = 0; k < a.length; k++) { p += (a[k] - m) * (b[k] - m); q += (a[k] - m) ** 2; } return p / q; };
    for (const back of [2, 1, 0]) { const C = []; for (let i = I0 + 2; i < split; i += 24) { const end = h0 + (known[i] + 1 - back) * 24, x = [], y = []; if (end < 24) continue; for (const s of list[i]) { const c = ch(1)(s, i), r = D.px[s][end] / D.px[s][end - 24] - 1; if (Number.isFinite(c) && Number.isFinite(r)) { x.push(c); y.push(r); } } if (x.length >= 20) C.push(cor(x, y)); } console.log(`change of a day against the return of ${back ? back + ' day(s) before' : 'the same day'}: rank correlation ${(C.reduce((a, b) => a + b, 0) / C.length).toFixed(3)} (${C.length} days)`); }
  }

  const Q = { long: [.055, .09, .14], short: [.029, .054, .097], bought3: [.032, .055, .095], sold3: [.031, .053, .091], bought7: [.04, .069, .12], sold7: [.038, .066, .11] };   // the 10%, 5% and 2% ends, in usual days of trading
  /* the conditions: [family, direction, condition, the thresholds next to it] */
  const calm = (s, i) => Math.abs(FX.r168(s, i)) <= .05, held = (s, i) => FX.r168(s, i) >= -.02, C = {};
  const fam = (f, dir, name, xs, mk) => xs.forEach((x, k) => { C[name(x)] = [f, dir, mk(x), [xs[k - 1], xs[k + 1]].filter(v => v != null).map(name)]; });
  fam('crowd long', -1, x => `crowd long ${x}`, Q.long, x => (s, i) => X(s, i) <= -x);
  fam('crowd short', 1, x => `crowd short ${x}`, Q.short, x => (s, i) => X(s, i) >= x);
  fam('crowd bought', -1, x => `crowd bought ${x} in 3d`, Q.bought3, x => (s, i) => ch(3)(s, i) <= -x);
  fam('crowd sold', 1, x => `crowd sold ${x} in 3d`, Q.sold3, x => (s, i) => ch(3)(s, i) >= x);
  fam('crowd long as never', -1, K => `crowd long as never in ${K}d`, [30, 60, 120], K => (s, i) => lo(K)(s, i) === 1 && X(s, i) < 0);
  fam('crowd short as never', 1, K => `crowd short as never in ${K}d`, [30, 60, 120], K => (s, i) => hi(K)(s, i) === 1 && X(s, i) > 0);
  fam('bought, price flat', 1, x => `crowd bought ${x} in 7d, price flat`, Q.bought7, x => (s, i) => ch(7)(s, i) <= -x && calm(s, i));
  fam('sold, price held', 1, x => `crowd sold ${x} in 7d, price held`, Q.sold7, x => (s, i) => ch(7)(s, i) >= x && held(s, i));
  const NAMES = (process.env.NAMES || '').split(';').filter(Boolean), A = Math.round((Date.UTC(2023, 6, 1) - T0) / H);   // from July 2023 on
  const show = (name, dir, ev, b) => { const o = {}; for (const h of HZ) { o[h] = grade(ev.filter(e => e[1] + h < b), dir, h); console.log(row(name, h, o[h])); } return o; };
  if (PARTS.includes('count')) { console.log(`\nhow often each condition came up before ${SPLIT} and since`); for (const k in C) { const e = collect(C[k][2], A), a = e.filter(x => x[1] < split); console.log(`${k.padEnd(38)} ${String(a.length).padStart(5)} ${String(e.length - a.length).padStart(5)}`); } }
  if (PARTS.includes('factor')) {   // does more of it go with more of that? Rank correlation with what the coin made beyond its twins, one day at a time, before the split
    console.log(`\n== HLP's size against what came next, before ${SPLIT}: average daily rank correlation, t from whole stretches ==`);
    const rk = v => { const o = v.map((x, k) => [x, k]).sort((a, b) => a[0] - b[0]), r = new Float64Array(v.length); o.forEach((x, k) => r[x[1]] = k); return r; }, cor = (x, y) => { const a = rk(x), b = rk(y), m = (x.length - 1) / 2; let p = 0, q = 0; for (let k = 0; k < a.length; k++) { p += (a[k] - m) * (b[k] - m); q += (a[k] - m) ** 2; } return p / q; };
    for (const [name, f] of [['size', X], ['change 1d', ch(1)], ['change 3d', ch(3)], ['change 7d', ch(7)]]) console.log(name.padEnd(14) + HZ.map(h => {
      const B = {}; for (let i = A + 2; i + h < split; i += 24) { const x = [], y = []; for (const s of list[i]) { const v = f(s, i); if (!Number.isFinite(v)) continue; const w = twins(s, i); if (!w) continue; x.push(v); y.push(ret(s, i, h) - median(w.map(q => ret(q, i, h)))); } if (x.length >= 20) (B[Math.floor(i / h)] ??= []).push(cor(x, y)); }
      const b = Object.values(B).map(v => v.reduce((a, c) => a + c, 0) / v.length), m = b.reduce((a, c) => a + c, 0) / b.length, sd = Math.sqrt(b.reduce((a, c) => a + (c - m) ** 2, 0) / (b.length - 1)); return ` ${h}h ${m >= 0 ? '+' : ''}${m.toFixed(3)} t ${(m / sd * Math.sqrt(b.length)).toFixed(1)}`; }).join(' |'));
  }
  if (PARTS.includes('pick')) {
    console.log(`\n== ${Object.keys(C).length} conditions, before ${SPLIT} ==`); const R = {}; for (const k in C) R[k] = show(k, C[k][1], collect(C[k][2], A, split), split);
    const any = []; for (let i = A + 2; i < split; i += 24) for (const s of list[i]) if (has(s, i)) any.push([s, i]); show('any coin with a record, once a day', 1, any, split);
    console.log('\n== rule 4 =='); const F = {}; for (const k in C) (F[C[k][0]] ??= []).push(k);
    for (const [f, ks] of Object.entries(F)) {
      const h = C[ks[0]][1] > 0 ? 168 : 72, z = k => R[k][h]?.twin?.z ?? -9, best = ks.filter(k => R[k][h]?.twin && R[k][h].n >= 50).sort((a, b) => z(b) - z(a))[0]; if (!best) { console.log(`${f}: too few cases`); continue; }
      const fine = HZ.every(x => R[best][x]?.twin?.hit > .5 && R[best][x]?.peer?.hit > .5), near = C[best][3].every(k => R[k][h]?.twin?.hit > .5); console.log(`${f}: ${best}, z ${z(best).toFixed(2)}, ${R[best][h].n} times, right ${pc(R[best][h].twin.hit)} against twins and ${pc(R[best][h].peer.hit)} against peers | all horizons more than half: ${fine ? 'yes' : 'no'}, the thresholds next to it too: ${near ? 'yes' : 'no'} | ${z(best) >= 1 && fine && near ? 'GOES ON' : 'stops here'}`);
    }
  }
  const nx = Math.round((Date.UTC(2026, 3, 1) - T0) / H);
  if (PARTS.includes('confirm')) for (const k of NAMES) {
    console.log(`\n== tried once, ${SPLIT} to the end: ${k} ==`); const e = collect(C[k][2], split, N), dir = C[k][1], h = dir > 0 ? 168 : 72, g = show(k, dir, e, N), a = show('  until 2026-03', dir, e.filter(x => x[1] < nx), N), b = show('  since 2026-04', dir, e.filter(x => x[1] >= nx), N), o = HZ.filter(x => x !== h);
    console.log(`>> rule 5, ${k}: ${g[h] && g[h].twin.z >= 2.33 && o.every(x => g[x].twin.hit > .5) && a[h]?.twin?.hit > .5 && b[h]?.twin?.hit > .5 ? 'HELD UP' : 'did not hold up'}: ${g[h] ? `right ${pc(g[h].twin.hit)} of ${g[h].n}, z ${g[h].twin.z.toFixed(2)}; at the other horizons ${o.map(x => pc(g[x].twin.hit)).join(' and ')}; before and since April 2026 ${pc(a[h]?.twin?.hit)} and ${pc(b[h]?.twin?.hit)}` : 'no cases'}`);
    for (const q of C[k][3]) show('(' + q + ')', dir, collect(C[q][2], split, N), N);
  }
}
