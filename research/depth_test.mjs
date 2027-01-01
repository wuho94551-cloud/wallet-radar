// 매수벽, 매도벽: does it mean anything when there are many more buy orders than sell orders in the book of a coin, or when the book gets thinner?
//   DEPTH='dp-0.bin,dp-1.bin,..' ALSO=./depth_test.mjs DP=check SPLIT=2025-07-01 node research/backtest.mjs <hist.bin> none
//
// WRITTEN DOWN BEFORE THE FIRST GRADING (2027-01-01). Only what nine of the files look like had been seen (depth_fetch.mjs probe), no coin's depth next to what its price did.
//
// Why: a wall of buy orders under the price is said to be 매집 (somebody takes what comes), a wall of sell orders above it or buy orders that are being taken away are said to come before a fall. Everything tried so far
// was about trades that had been made; this is the first look at orders that wait.
//
// 1. Measured are the dollars waiting within 5% below (bids) and above (asks) the price on Binance's USDT perpetuals, once a day: the average of the readings between 00:05 and about 00:40 UTC, used from 01:00 for 24
//    hours. At least 20 readings. "Bids x%": the part of the bids in both together. "More bids than usual by x": that part less its own average of the 30 days before (at least 20 of them). "Thicker" or "thinner": both
//    together, and "bids leaving": the bids alone, against their own average of those 30 days, in doublings (log2).
// 2. A signal counts when it is new (not on for 24 h). It is held against its twins, the 12 listed coins closest to it in volatility, 24 h return and 7 day return, because the book answers to the price: it is only
//    compared with coins that went as far up or down.
// 3. Eight families. Up, judged after 7 days: many bids; more bids than usual; more bids than usual while the price stood still over 7 days (5% at most, 매집); a book thicker than usual. Down, judged after 3 days: few
//    bids (매도벽); fewer bids than usual; bids leaving while the price is in the upper third of its 90 days (고점); a book thinner than usual.
//    The thresholds are the 10%, 5% and 2% ends of the spread before the split, rounded (Q below, set after part `check`, which shows how the readings are spread and nothing of what came next).
// 4. They are compared from February 2023 to June 2025 only. From each family the condition with the highest z against its twins at its horizon goes on, if that z is at least 1, it came up at least 50 times, it is right
//    more than half of the time after 24 h, 3 days and 7 days against twins and against the 20 coins of similar volatility, and so are the thresholds next to it at its horizon against twins.
// 5. What goes on is tried once on July 2025 to November 2026. It holds up when it is right against its twins at its horizon with z >= 2.33 (0.05 / 5, one-sided; with more than five 2.5), more than half of the time at the
//    two other horizons, and more than half of the time both before and after 2026-04-01.
// 6. The readings are taken at their best here, as if they could be had within the hour. What holds up is tried again the way the site could have it: Binance's file of a day is out by 11:00 UTC of the next, so a reading
//    is used from 35 hours after it was taken. It becomes a signal only if that is right at least 53% of the time over all years against the coins of similar volatility with z >= 2, a "down" while none of the site's own
//    conditions is on. A "down" that holds up but fails this may only support the others, and only if they are right more often with it by 2 standard errors.
// 7. If nothing holds up, nothing goes on the site but a line in 시험해 보고 뺀 것. December 2026 is not in the table and stays closed.
//
// SEEN BEFORE THE THRESHOLDS WERE SET (part `check`, run 53090270532): 98 of 100 listed coins have a reading on a day. There are nearly always more bids than asks: the middle coin has 60% of both, and only 5 in 100 have
//    less than 51%. That part is a habit of the coin (rank correlation 0.64 with the day before, 0.41 with 30 days before). The middle coin has $1.5M to $1.8M waiting within 5% until 2025 and $0.7M in late 2026, 4% to 6%
//    of what it trades in a day. A coin that rose has slightly fewer bids (-0.08 with the return of 24 h).
//
// THE FIRST STRETCH (run 53090413957), AND WHAT WAS ADDED BEFORE ANY LATER MONTH WAS OPENED: buy walls say nothing (50.7%, 51.0%, 49.8%) and a book that gets thicker goes the other way (48.1%). The four families of the down
//    side go on: few bids 51.3%, fewer than usual 52.2%, high with bids leaving 54.0% of 1,338, thinner 52.3%. One thing had not been asked: what waits in the book next to what the coin trades in a day had by far the
//    clearest correlation with what came next (+0.037 after 3 days, t 8.2, +0.046 after 7 days, t 7.2). So two more families are asked by the same rules: down, a book that is thin for what the coin trades in a day
//    (average of 30 days); up, a book that is deep for it. Up to six go on now, and with more than five rule 5 asks z >= 2.5 of each.
// A FLAW IN THE FILES, FOUND BEFORE ANY LATER MONTH WAS OPENED (run 53091043184): for more than thirty days in April and May 2025 every coin has the very same reading each day. The files repeat one state of the book. So a
//    reading that is exactly the last one is no reading. Counted once more with that (run 53091748963: 18 April to 19 May 2025, all coins, no other day), the same five go on: `bids only 0.51` (51.4%, z 1.7), `bids -0.063`
//    (52.2%, z 3.3), `high, bids leaving 0.33` (53.9%, z 2.2), `thinner 0.45` (52.3%, z 3.2) and `thin book 0.012` (55.5%, z 3.7). Five, so rule 5 asks z >= 2.33 of each.
//
// RESULT (run 53092061673, research/results/32): none of the five held up on July 2025 to November 2026. 50.9%, 51.6% (z 2.27), 49.7%, 50.3% and 52.0% (z 1.5) against twins after 3 days. So rule 6 was not needed, no signal
//    is made of the book, and nothing since July 2025 is left to try anything else of it on.
import fs from 'node:fs';

export default async function (ctx) {
  const { T0, N, H, HZ, syms, D, list, grade, row, collect, FX, median, ret, twins, split, SPLIT, I0 } = ctx, PARTS = (process.env.DP || 'check').split(','), pc = v => (v * 100).toFixed(1) + '%', LATE = +(process.env.LATE || 1);
  const M = {}, froze = {}; let D0, ND;
  for (const f of process.env.DEPTH.split(',')) {
    const b = fs.readFileSync(f), l = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + l)), W = h.cols.length, x = new Float32Array(b.buffer.slice(b.byteOffset + 4 + l, b.byteOffset + b.length)), at = Object.fromEntries(h.cols.map((c, k) => [c, k])); D0 = h.D0; ND = h.ND;
    h.m.forEach(([j, s], k) => { if (syms[j] !== s) throw new Error('the depth belongs to another table'); const g = c => Float64Array.from({ length: ND }, (_, d) => { const o = (k * ND + d) * W; return x[o + at.n] >= 20 && x[o + at.b5] > 0 && x[o + at.a5] > 0 ? x[o + at[c]] : NaN; }); const m = M[j] = { b: g('b5'), a: g('a5'), b1: g('b1'), a1: g('a1') };
      for (let d = 0, was = -1; d < ND; d++) if (m.b[d] === m.b[d]) { if (was >= 0 && m.b[d] === m.b[was] && m.a[d] === m.a[was]) { froze[d] = (froze[d] || 0) + 1; m.b[d] = m.a[d] = m.b1[d] = m.a1[d] = NaN; } else was = d; } });
  }
  const h0 = Math.round(D0 * 24 - T0 / H), nan = () => new Float64Array(ND).fill(NaN), before = a => { const o = nan(); for (let d = 1; d < ND; d++) { let s = 0, n = 0; for (let e = Math.max(0, d - 30); e < d; e++) if (a[e] === a[e]) { s += a[e]; n++; } if (n >= 20) o[d] = s / n; } return o; };
  for (const j in M) { const m = M[j], all = m.b.map((v, d) => v + m.a[d]); m.w = m.b.map((v, d) => v / all[d]); m.w1 = m.b1.map((v, d) => v / (v + m.a1[d])); m.all = all; const mw = before(m.w), mb = before(m.b), ma = before(m.a), mt = before(all); m.dw = m.w.map((v, d) => v - mw[d]); m.lb = m.b.map((v, d) => Math.log2(v / mb[d])); m.la = m.a.map((v, d) => Math.log2(v / ma[d])); m.lt = all.map((v, d) => Math.log2(v / mt[d])); }
  const known = new Int16Array(N).fill(-1); for (let i = 0; i < N; i++) known[i] = Math.max(-1, Math.min(ND - 1, Math.floor((i - h0 - LATE) / 24)));   // the reading of a day is used from 01:00 UTC, or from LATE hours after its midnight
  const at = k => (s, i) => { const d = known[i], m = M[s]; return m && d >= 0 ? m[k][d] : NaN; }, w = at('w'), w1 = at('w1'), dw = at('dw'), lb = at('lb'), la = at('la'), lt = at('lt'), all = at('all'), has = (s, i) => w(s, i) === w(s, i), deep = (s, i) => all(s, i) / (FX.size(s, i) / 30), A = Math.max(I0, Math.round((Date.UTC(2023, 1, 1) - T0) / H));
  const rk = v => { const o = v.map((x, k) => [x, k]).sort((a, b) => a[0] - b[0]), r = new Float64Array(v.length); for (let a = 0; a < o.length;) { let b = a; while (b + 1 < o.length && o[b + 1][0] === o[a][0]) b++; for (let k = a; k <= b; k++) r[o[k][1]] = (a + b) / 2; a = b + 1; } return r; }, cor = (x, y) => { const a = rk(x), b = rk(y), m = (x.length - 1) / 2; let p = 0, q = 0, r = 0; for (let k = 0; k < a.length; k++) { p += (a[k] - m) * (b[k] - m); q += (a[k] - m) ** 2; r += (b[k] - m) ** 2; } return p / Math.sqrt(q * r); }, mean = v => v.reduce((a, b) => a + b, 0) / v.length;

  if (PARTS.includes('check')) {
    console.log(`\n== check: ${Object.keys(M).length} coins ==`); const by = {};
    { const day = d => new Date((D0 + d) * 864e5).toISOString().slice(0, 10), S = []; for (const d of Object.keys(froze).map(Number)) { const q = S.at(-1); if (q && d === q[1] + 1) { q[1] = d; q[2] = Math.max(q[2], froze[d]); q[3] = Math.min(q[3], froze[d]); } else S.push([d, d, froze[d], froze[d]]); } console.log(`readings that only repeat the last one and were thrown away: ${Object.values(froze).reduce((a, b) => a + b, 0)} | ${S.map(q => `${day(q[0])}${q[1] > q[0] ? ' to ' + day(q[1]) : ''} (${q[3] === q[2] ? q[2] : q[3] + ' to ' + q[2]} coins)`).join(', ') || 'none'}`); }
    for (let i = I0 + 1; i < N; i += 24) { const t = new Date(T0 + i * H), y = t.toISOString().slice(0, 4) + (t.getUTCMonth() < 6 ? 'a' : 'b'), o = by[y] ??= { n: 0, l: 0, h: 0, t: [], w: [], p: [] }; o.n++; o.l += list[i].length; for (const s of list[i]) if (has(s, i)) { o.h++; o.t.push(all(s, i)); o.w.push(w(s, i)); o.p.push(deep(s, i)); } }
    for (const [y, o] of Object.entries(by)) console.log(`${y}: on the list ${(o.l / o.n).toFixed(0)} coins a day, with a reading ${(o.h / o.n).toFixed(0)} | within 5% of the price, the middle coin $${(median(o.t) / 1e6).toFixed(2)}M, ${pc(median(o.p))} of a usual day's trading | part of the bids, the middle ${pc(median(o.w))}`);
    const q = (name, f) => { const v = []; for (let i = A; i < split; i += 24) for (const s of list[i]) { const x = f(s, i + 1); if (Number.isFinite(x)) v.push(x); } v.sort((a, b) => a - b); console.log(name.padEnd(30) + `${v.length} days of a coin | ` + [.01, .02, .05, .1, .25, .5, .75, .9, .95, .98, .99].map(p => `${p * 100}%: ${v[Math.floor(p * (v.length - 1))]?.toFixed(3)}`).join('  ')); }, top = (s, i) => FX.loc90(s, i) >= 2 / 3;
    console.log(`\nhow it is spread among the coins of the list, once a day, before ${SPLIT}`); q('part of the bids', w); q('the same within 1%', w1); q('more bids than usual', dw); q('the same, price flat', (s, i) => Math.abs(FX.r168(s, i)) <= .05 ? dw(s, i) : NaN); q('thicker than usual', lt); q('more in bids than usual', lb); q('the same, upper third', (s, i) => top(s, i) ? lb(s, i) : NaN); q('more in asks than usual', la); q('depth in usual days', deep);
    console.log('\nhow long does it last, and does it go with the price of the day before? Rank correlation among the coins of a day');
    for (const [name, k, f] of [['part of the bids', 'w', w], ['more bids than usual', 'dw', dw], ['thicker than usual', 'lt', lt]]) { const C = {}; let odd = 0; for (let i = A; i < split; i += 24) { const d = known[i + 1]; { const x = list[i].map(s => f(s, i + 1)).filter(v => Number.isFinite(v)), y = [...x].sort((a, b) => a - b); if (x.length >= 20 && !(cor(x, y.map((_, q) => q)) * 0 === 0) && odd++ < 5) console.log(`  ${name}, ${new Date(T0 + i * H).toISOString().slice(0, 10)}: no correlation from ${x.length} coins of ${list[i].length}: ${y[0]} .. ${y[y.length >> 1]} .. ${y.at(-1)}; ${x.slice(0, 6).join(' ')}`); } for (const g of [1, 2, 7, 30]) { const x = [], y = []; for (const s of list[i]) { const v = M[s]?.[k][d], u = M[s]?.[k][d - g]; if (Number.isFinite(v) && Number.isFinite(u)) { x.push(v); y.push(u); } } if (x.length >= 20) (C[g + ' d before'] ??= []).push(cor(x, y)); } for (const [n, r] of [['return of 24 h', FX.r24], ['of 7 d', FX.r168]]) { const x = [], y = []; for (const s of list[i]) { const v = f(s, i + 1), u = r(s, i + 1); if (Number.isFinite(v) && Number.isFinite(u)) { x.push(v); y.push(u); } } if (x.length >= 20) (C[n] ??= []).push(cor(x, y)); } } console.log(name.padEnd(24) + Object.entries(C).map(([n, v]) => { const w = v.filter(x => x === x); return `${n} ${mean(w).toFixed(3)}${w.length < v.length ? ` (${v.length - w.length} of ${v.length} days say nothing)` : ''}`; }).join(' | ')); }
  }

  const Q = JSON.parse(process.env.Q || 'null') || { many: [.68, .7, .73], more: [.046, .062, .086], thick: [.34, .54, .85], few: [.53, .51, .48], fewer: [.043, .063, .094], leaving: [.23, .33, .48], thin: [.45, .61, .86], over: [.017, .012, .008], under: [.097, .117, .143] };   // the 10%, 5% and 2% ends, set after part `check`
  /* the conditions: [family, direction, condition, the thresholds next to it] */
  const calm = (s, i) => Math.abs(FX.r168(s, i)) <= .05, top = (s, i) => FX.loc90(s, i) >= 2 / 3, C = {};
  const fam = (f, dir, name, xs, mk) => xs?.forEach((x, k) => { C[name(x)] = [f, dir, mk(x), [xs[k - 1], xs[k + 1]].filter(v => v != null).map(name)]; });
  fam('many bids', 1, x => `bids ${x}`, Q.many, x => (s, i) => w(s, i) >= x);
  fam('more bids', 1, x => `bids +${x}`, Q.more, x => (s, i) => dw(s, i) >= x);
  fam('more bids, price flat', 1, x => `bids +${x}, price flat`, Q.more, x => (s, i) => dw(s, i) >= x && calm(s, i));
  fam('thicker', 1, x => `thicker ${x}`, Q.thick, x => (s, i) => lt(s, i) >= x);
  fam('few bids', -1, x => `bids only ${x}`, Q.few, x => (s, i) => w(s, i) <= x);
  fam('fewer bids', -1, x => `bids -${x}`, Q.fewer, x => (s, i) => dw(s, i) <= -x);
  fam('high, bids leaving', -1, x => `high, bids leaving ${x}`, Q.leaving, x => (s, i) => lb(s, i) <= -x && top(s, i));
  fam('thinner', -1, x => `thinner ${x}`, Q.thin, x => (s, i) => lt(s, i) <= -x);
  fam('thin for its trading', -1, x => `thin book ${x}`, Q.over, x => (s, i) => deep(s, i) <= x);
  fam('deep for its trading', 1, x => `deep book ${x}`, Q.under, x => (s, i) => deep(s, i) >= x);
  const NAMES = (process.env.NAMES || '').split(';').filter(Boolean);
  const show = (name, dir, ev, b) => { const o = {}; for (const h of HZ) { o[h] = grade(ev.filter(e => e[1] + h < b), dir, h); console.log(row(name, h, o[h])); } return o; };
  if (PARTS.includes('count')) { console.log(`\nhow often each condition came up before ${SPLIT} and since`); for (const k in C) { const e = collect(C[k][2], A), a = e.filter(x => x[1] < split); console.log(`${k.padEnd(28)} ${String(a.length).padStart(5)} ${String(e.length - a.length).padStart(5)}`); } }
  if (PARTS.includes('factor')) {   // does more of it go with more of that? Rank correlation with what the coin made beyond its twins, one day at a time, before the split. Nothing is decided by this
    console.log(`\n== the book against what came next, before ${SPLIT}: average daily rank correlation, t from whole stretches ==`);
    for (const [name, f] of [['part of the bids', w], ['the same within 1%', w1], ['more bids than usual', dw], ['thicker than usual', lt], ['more in bids', lb], ['more in asks', la], ['depth in usual days', deep]]) console.log(name.padEnd(22) + HZ.map(h => {
      const B = {}; for (let i = A + 1; i + h < split; i += 24) { const x = [], y = []; for (const s of list[i]) { const v = f(s, i); if (!Number.isFinite(v)) continue; const t = twins(s, i); if (!t) continue; x.push(v); y.push(ret(s, i, h) - median(t.map(q => ret(q, i, h)))); } if (x.length >= 20) (B[Math.floor(i / h)] ??= []).push(cor(x, y)); }
      const b = Object.values(B).map(mean), m = mean(b), sd = Math.sqrt(b.reduce((a, c) => a + (c - m) ** 2, 0) / (b.length - 1)); return ` ${h}h ${m >= 0 ? '+' : ''}${m.toFixed(3)} t ${(m / sd * Math.sqrt(b.length)).toFixed(1)}`; }).join(' |'));
  }
  if (PARTS.includes('pick')) {
    console.log(`\n== ${Object.keys(C).length} conditions, before ${SPLIT} ==`); const R = {}; for (const k in C) R[k] = show(k, C[k][1], collect(C[k][2], A, split), split);
    const any = []; for (let i = A + 1; i < split; i += 24) for (const s of list[i]) if (has(s, i)) any.push([s, i]); show('any coin with a reading', 1, any, split);
    console.log('\n== rule 4 =='); const F = {}; for (const k in C) (F[C[k][0]] ??= []).push(k); const go = [];
    for (const [f, ks] of Object.entries(F)) {
      const h = C[ks[0]][1] > 0 ? 168 : 72, z = k => R[k][h]?.twin?.z ?? -9, best = ks.filter(k => R[k][h]?.twin && R[k][h].n >= 50).sort((a, b) => z(b) - z(a))[0]; if (!best) { console.log(`${f}: too few cases`); continue; }
      const fine = HZ.every(x => R[best][x]?.twin?.hit > .5 && R[best][x]?.peer?.hit > .5), near = C[best][3].every(k => R[k][h]?.twin?.hit > .5), yes = z(best) >= 1 && fine && near; if (yes) go.push(best); console.log(`${f}: ${best}, z ${z(best).toFixed(2)}, ${R[best][h].n} times, right ${pc(R[best][h].twin.hit)} against twins and ${pc(R[best][h].peer.hit)} against peers | all horizons more than half: ${fine ? 'yes' : 'no'}, the thresholds next to it too: ${near ? 'yes' : 'no'} | ${yes ? 'GOES ON' : 'stops here'}`);
    } console.log('goes on: ' + (go.join(';') || 'nothing'));
  }
  const nx = Math.round((Date.UTC(2026, 3, 1) - T0) / H), Z = NAMES.length > 5 ? 2.5 : 2.33;
  if (PARTS.includes('confirm')) for (const k of NAMES) {
    console.log(`\n== tried once, ${SPLIT} to the end: ${k} ==`); const e = collect(C[k][2], split, N), dir = C[k][1], h = dir > 0 ? 168 : 72, g = show(k, dir, e, N), a = show('  until 2026-03', dir, e.filter(x => x[1] < nx), N), b = show('  since 2026-04', dir, e.filter(x => x[1] >= nx), N), o = HZ.filter(x => x !== h);
    console.log(`>> rule 5, ${k}: ${g[h] && g[h].twin.z >= Z && o.every(x => g[x].twin.hit > .5) && a[h]?.twin?.hit > .5 && b[h]?.twin?.hit > .5 ? 'HELD UP' : 'did not hold up'}: ${g[h] ? `right ${pc(g[h].twin.hit)} of ${g[h].n}, z ${g[h].twin.z.toFixed(2)}; at the other horizons ${o.map(x => pc(g[x].twin.hit)).join(' and ')}; before and since April 2026 ${pc(a[h]?.twin?.hit)} and ${pc(b[h]?.twin?.hit)}` : 'no cases'}`);
    for (const q of C[k][3]) show('(' + q + ')', dir, collect(C[q][2], split, N), N);
  }
  if (PARTS.includes('site')) {   // rule 6, with LATE=35 and PAGE=research/rules_next.txt: the way the site could have it, next to the five conditions it has (새 상장 included)
    const { seen, spot, events } = ctx, L = JSON.parse(fs.readFileSync(process.env.LISTINGS)), key = { bit: 'bithumb', cb: 'coinbase', bn: 'binance' }, born = {}; if (L.T0 !== T0) throw new Error('the listing times belong to another table'); for (const k in key) born[k] = new Map(L[key[k]].map(o => [o.j, Math.round((o.first - T0) / H) + 1]));
    const where = (s, i) => { const o = {}, u = seen(s, i)?.h; if (u) o.up = u; for (const k in key) { const a = i - born[k].get(s) + 1; if (a >= 1) o[k] = a; } return o; }, on = syms.map(() => new Uint8Array(N)); events(false, (s, i, q) => { on[s][i] = q.down.length; }, seen, spot, where);
    const se = g => Math.max(.5 / Math.sqrt(g.n), g.z ? Math.abs((g.hit - .5) / g.z) : 0), num = g => g ? `${pc(g.hit)} of ${g.n}, z ${g.z.toFixed(2)}` : 'none';
    for (const k of NAMES) {
      const [, dir, f] = C[k], h = dir > 0 ? 168 : 72; console.log(`\n== rule 6, a reading is used from ${LATE} hours after it was taken: ${k} ==`); const e = collect(f, A), all = show(k, dir, e, N), free = dir > 0 ? all : show('  nothing else on', dir, e.filter(([s, i]) => !on[s][i]), N), p = free[h]?.peer;
      console.log(`>> rule 6, ${k}: ${p && p.hit >= .53 && p.z >= 2 ? 'BECOMES A SIGNAL' : 'does not become a signal'}: ${num(p)} against coins of similar volatility`); if (dir > 0) continue;
      const a = show('  one condition on, with it', dir, collect((s, i) => on[s][i] === 1 && f(s, i), A), N), b = show('  one condition on, without', dir, collect((s, i) => on[s][i] === 1 && has(s, i) && !f(s, i), A), N), x = a[h]?.peer, y = b[h]?.peer, d = x && y ? (x.hit - y.hit) / Math.hypot(se(x), se(y)) : NaN;
      console.log(`>> rule 6, ${k}: ${d >= 2 ? 'MAY SUPPORT THE OTHERS' : 'does not support the others'}: ${num(x)} with it, ${num(y)} without, ${d.toFixed(1)} standard errors apart`);
    }
  }
}
