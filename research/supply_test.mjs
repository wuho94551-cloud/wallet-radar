// Does a coin fall behind when new coins come into circulation (언락)?
//   SUPPLY=<supply.bin> ALSO=./supply_test.mjs SU=check,factor,pick SPLIT=2025-07-01 node research/backtest.mjs <hist.bin> none        (from supply_fetch.mjs and fetch.mjs)
//
// WRITTEN DOWN BEFORE THE FIRST GRADING (2027-01-01). Only the record itself had been looked at (part check), never next to what the price did afterwards.
//
// 1. Measured is the number of coins in circulation: how much it grew over 1, 7, 30 and 90 days, and the coins of one day in dollars against a usual day of trading.
//    A day's count is used from two hours after midnight UTC. "Due in 7 days" means that in 7 days it is a month since the number jumped by at least so much, and that
//    it did the same one and two months before that, two days around. Nothing else is known in advance. Part check counts how often the jump then comes.
// 2. A signal counts when it is new (not on for 24 h). What grew, what is due and the first birthday (many teams and investors may sell after a year) say that the
//    coin will do worse than its twins, the 12 listed coins closest to it in volatility, 24 h return and 7 day return. That is judged after 3 days, what is due
//    in 7 or 14 days and the birthday after 7 days. "Two weeks after" (Keyrock's study of 16,000 unlocks says that the selling is over by then) and "shrank"
//    say better, judged after 7 days.
// 3. Eight families, 33 conditions, compared from 2023-01 to 2025-06 only. From each family the condition with the highest z against its twins at its horizon goes
//    on, if that z is at least 1, it came up at least 50 times, it is right more than half of the time after 24 h, 3 days and 7 days against twins and against the
//    20 coins of similar volatility, and so are the thresholds next to it at its horizon.
// 4. What goes on, the five with the highest z at most, is tried once on 2025-07 to 2026-11. A condition holds up when it is right against its twins at its horizon
//    with z >= 2.33 (0.05 / 5, one-sided), more than half of the time at the two other horizons too, and more than half of the time both before and after 2026-04-01.
// 5. It becomes a signal of its own only if over all years it is right at least 53% of the time against the coins of similar volatility with z >= 2, a "worse"
//    while none of 급등, 개인 몰림, 숏 쏠림 and 업비트 급증 is on. A "worse" that holds up but fails this may only support the others, and only if they are right
//    more often with it by 2 standard errors.
// 6. If nothing holds up, no signal comes of it. The count itself may still be shown as information, with this record next to it: it tells whether the coins that
//    move in an alert came from an unlock. December 2026 is not in the table and stays closed.
//
// PICKED (2027-01-01, after the months until June 2025 had been graded and before the later ones were opened)
//   By rule 3 four go on: `grew 30d 5%` (right 55.1% of 428 times against twins, z 2.0), `grew 7d 10%` (57.2% of 180, z 1.9), `due in 14d 1%` (56.3% of 215, z 1.8)
//   and `grew 1d 1%` (52.5% of 992, z 1.6). All four are weak. In dollars against the trading, growth says nothing (51.4%), and two weeks after an unlock nothing
//   turns for the better (45 to 49%). `Shrank` came out the other way round: 65 of 100 coins fell behind in the 7 days after, but only 49 after 3 days, so by
//   rule 3 it does not go on in that direction either. The first birthday came up 47 times, too few.
//   Clearer than any single day is the slow part: the more a coin's number grew in 90 days, the less it gained in the next days, compared among all coins of a
//   day (rank correlation -0.021 after 3 days, t -4.5; -0.028 after 7 days, t -3.9). This is no signal, because it does not say when. It is counted once more on
//   the later months together with the four: part `state`, every day the fifth of the coins whose number grew most in 30, 90 and 365 days. If the correlation of
//   the 90 days with the 7 days after is below zero there too with t <= -2, the page may say next to the count that such coins fall behind slowly, and how often.
//
// RESULT (2027-01-01): none of the four held up. After 30 days of growth 50.8% of 307 were right (z 0.3), after a week of it 49.5% of 107, two weeks before a jump
//   that was due 53.4% of 262 (z 1.1), after a jump of 1% in a day 52.1% of 637 (z 1.1); 2.33 was asked for. So nothing says when a coin will fall behind because of
//   an unlock, and no signal comes of it. Whoever sells seems to do it before and after, a little every day, or the market has it in the price.
//   The slow part did hold: the correlation of 90 days of growth with the next 7 days is -0.032 (t -3.5) since July 2025, -0.028 before. The fifth of the coins whose
//   number grew most fell behind the middle of their twins 53.6% of the time in the 7 days after (0.9% on average, t 3.0), and 52.2% before (0.3%, t 1.5).
//   Counted again by supply_recount.py: every line the same but one, where one case of 471 has another twin.
import fs from 'node:fs';

export default async function (ctx) {
  const { T0, N, H, HZ, syms, D, list, grade, row, collect, FX, median, ret, twins, split, SPLIT, I0 } = ctx, PARTS = (process.env.SU || 'check').split(',');
  const raw = fs.readFileSync(process.env.SUPPLY), hl = raw.readUInt32LE(0), { D0, ND, coins } = JSON.parse(raw.subarray(4, 4 + hl)), M = {}; { let p = raw.byteOffset + 4 + hl; for (const c of coins) { M[c.j] = { ...c, s: new Float32Array(raw.buffer.slice(p, p + ND * 4)) }; p += ND * 4; } }
  const iso = d => new Date((D0 + d) * 864e5).toISOString().slice(0, 10), pc = v => (v * 100).toFixed(1) + '%', h0 = Math.round(D0 * 24 - T0 / H), nan = () => new Float32Array(ND).fill(NaN);
  const known = i => Math.floor((i - h0 - 2) / 24) - 1;   // the last day that is known at an hour: a day is over at midnight and comes out within two hours

  /* per coin and day: growth over n days, the growth of one day in dollars against a usual day of trading, days until the same jump is due again, and the age */
  const qd = syms.map((_, j) => { const c = new Float64Array(N + 1); for (let i = 0; i < N; i++) c[i + 1] = c[i] + (D.qv[j][i] > 0 ? D.qv[j][i] : 0); return i => i >= 720 && i < N ? (c[i + 1] - c[i - 719]) / 30 : NaN; });
  const W = [1, 7, 30, 90, 365];
  for (const j in M) {
    const m = M[j], s = m.s; m.g = Object.fromEntries(W.map(n => [n, nan()])); m.usd = nan(); m.due = nan();
    for (let d = 0; d < ND; d++) { for (const n of W) if (s[d] > 0 && s[d - n] > 0) m.g[n][d] = s[d] / s[d - n] - 1; const i = h0 + (d + 1) * 24, p = D.px[j][i], v = qd[j](i); if (p > 0 && v > 0 && s[d - 1] > 0) m.usd[d] = (s[d] - s[d - 1]) * p / v; }
    // due[d]: the growth to be expected on day d, because it grew on the same day of the month before, and within two days around that day one and two months before that. The smallest of the three
    const near = d => { let x = NaN; for (let k = -2; k <= 2; k++) { const v = m.g[1][d + k]; if (v === v && !(v <= x)) x = v; } return x; }, month = (d, n) => { const t = new Date((D0 + d) * 864e5), y = t.getUTCFullYear(), o = t.getUTCMonth() + n; return Math.round(Date.UTC(y, o, Math.min(t.getUTCDate(), new Date(Date.UTC(y, o + 1, 0)).getUTCDate())) / 864e5) - D0; };
    m.due = new Float32Array(ND + 40).fill(NaN); for (let d = 0; d < ND; d++) { const v = Math.min(m.g[1][d], near(month(d, -1)), near(month(d, -2))), e = month(d, 1); if (v > 0 && !(v <= m.due[e])) m.due[e] = v; }
  }
  const g = n => (s, i) => M[s]?.g[n][known(i)] ?? NaN, usd = (s, i) => M[s]?.usd[known(i)] ?? NaN, age = (s, i) => M[s] && M[s].first > 10 ? known(i) + 1 - M[s].first : NaN;
  const ahead = (n, x) => (s, i) => { const m = M[s], d = known(i); if (!m || d < 0) return false; for (let k = 1; k <= n; k++) if (m.due[d + k] >= x) return true; return false; };
  const C = {};   // [family, direction, condition, the thresholds next to it, judged after so many hours]
  const fam = (f, dir, h, name, xs, mk) => xs.forEach((x, k) => { C[name(x)] = [f, dir, mk(x), [xs[k - 1], xs[k + 1]].filter(v => v != null).map(name), h]; }), P = x => +(x * 100).toFixed(1) + '%';
  fam('grew in a day', -1, 72, x => `grew 1d ${P(x)}`, [.01, .02, .05], x => (s, i) => g(1)(s, i) >= x);
  fam('grew in a week', -1, 72, x => `grew 7d ${P(x)}`, [.02, .05, .1], x => (s, i) => g(7)(s, i) >= x);
  fam('grew, trading', -1, 72, x => `grew 1d, ${x} of a day`, [.1, .3, 1], x => (s, i) => usd(s, i) >= x);
  fam('grew for long', -1, 72, x => `grew 30d ${P(x)}`, [.05, .1, .2], x => (s, i) => g(30)(s, i) >= x); fam('grew for long', -1, 72, x => `grew 90d ${P(x)}`, [.1, .2, .4], x => (s, i) => g(90)(s, i) >= x);
  for (const [n, h] of [[3, 72], [7, 168], [14, 168]]) fam('due', -1, h, x => `due in ${n}d ${P(x)}`, [.01, .02, .04], x => ahead(n, x));
  fam('first birthday', -1, 168, n => `a year old in ${n}d`, [7, 14, 30], n => (s, i) => { const a = age(s, i); return a >= 365 - n && a < 365; });
  fam('two weeks after', 1, 168, x => `14d after ${P(x)}`, [.02, .05, .1], x => (s, i) => (M[s]?.g[1][known(i) - 14] ?? NaN) >= x);
  fam('shrank', 1, 168, x => `shrank 30d ${P(x)}`, [.01, .03, .1], x => (s, i) => g(30)(s, i) <= -x);
  const show = (name, dir, ev, b) => { const o = {}; for (const h of HZ) { o[h] = grade(ev.filter(e => e[1] + h < b), dir, h); console.log(row(name, h, o[h])); } return o; }, has = (s, i) => g(7)(s, i) === g(7)(s, i), NAMES = (process.env.NAMES || '').split(';').filter(Boolean);

  if (PARTS.includes('events')) for (const k of NAMES) console.log(k + ': ' + collect(C[k][2]).map(([s, i]) => `${syms[s]} ${new Date(T0 + i * H).toISOString().slice(0, 13)} ${pc(g(1)(s, i))}`).join(', '));
  if (PARTS.includes('check')) {   // the record only, nothing of what the price did
    console.log(`\n== check: ${coins.length} coins, ${iso(0)} to ${iso(ND - 1)} ==`); const by = {}, half = d => iso(d).slice(0, 4) + (iso(d).slice(5, 7) < '07' ? 'a' : 'b'), miss = {};
    for (let i = Math.ceil(I0 / 24) * 24 + 12; i < N; i += 24) { const d = known(i), o = by[half(d)] ??= { d: 0, l: 0, h: 0, j: [0, 0, 0, 0, 0], f: 0, due: 0, big: [] }; o.d++; o.l += list[i].length; for (const s of list[i]) { if (!has(s, i)) { miss[syms[s]] = (miss[syms[s]] || 0) + 1; continue; } o.h++; const v = g(1)(s, i); [.005, .01, .02, .05, .2].forEach((x, k) => { o.j[k] += v >= x; }); o.f += v <= -.005; o.due += M[s].due[d] >= .01 && !(v >= .005); o.big.push(g(90)(s, i)); } }
    for (const [k, o] of Object.entries(by)) { const b = o.big.filter(v => v === v).sort((x, y) => x - y), q = x => pc(b[Math.floor(x * b.length)]); console.log(`${k}: on the list ${(o.l / o.d).toFixed(0)}, with a count ${(o.h / o.d).toFixed(0)} | days on which a coin grew by 0.5% ${o.j[0]}, 1% ${o.j[1]}, 2% ${o.j[2]}, 5% ${o.j[3]}, 20% ${o.j[4]}; fell by 0.5% ${o.f} | growth over 90 days: 10% of coins under ${q(.1)}, half ${q(.5)}, the top quarter ${q(.75)}, the top tenth ${q(.9)}`); }
    console.log('listed for the most days without a count: ' + Object.entries(miss).sort((a, b) => b[1] - a[1]).slice(0, 40).map(x => x.join(' ')).join(', '));
    // how good is the guess of what is due: of the days on which a jump of 1% was due, how often one came within two days, and how many of the jumps were announced that way
    let a = 0, b = 0, c = 0, e = 0; const when = {}; for (const j in M) for (let d = 95; d < ND - 3; d++) { const m = M[j], v = m.g[1]; if (m.due[d] >= .01) { a++; for (const k of [0, 1, -1, 2, -2]) if (v[d + k] >= .005) { b++; when[k] = (when[k] || 0) + 1; break; } } if (v[d] >= .01 && v[d] < .2) { c++; let y = false; for (let k = -2; k <= 2; k++) y ||= m.due[d + k] >= .005; e += y; } } console.log(`\na jump of 1% due ${a} times, one of 0.5% or more came ${b} times within two days (${pc(b / a)}; so many days late: ${JSON.stringify(when)}); of ${c} jumps between 1% and 20% ${e} were due (${pc(e / c)})`);
    console.log(`\nhow often each condition came up before ${SPLIT} and since`); for (const k in C) { const e = collect(C[k][2]), a = e.filter(x => x[1] < split); console.log(`${k.padEnd(26)} ${String(a.length).padStart(5)} ${String(e.length - a.length).padStart(5)}`); }
  }

  for (const [part, from, to, name] of [['factor', I0, split, 'before'], ['factor2', split, N, 'since']]) if (PARTS.includes(part)) {   // does more growth go with less gain? Rank correlation with what the coin made beyond its twins, one day at a time
    console.log(`\n== growth against what came next, ${name} ${SPLIT}: average daily rank correlation, t from whole stretches ==`);
    const rk = v => { const o = v.map((x, k) => [x, k]).sort((a, b) => a[0] - b[0]), r = new Float64Array(v.length); for (let a = 0; a < o.length;) { let b = a; while (b + 1 < o.length && o[b + 1][0] === o[a][0]) b++; for (let k = a; k <= b; k++) r[o[k][1]] = (a + b) / 2; a = b + 1; } return r; }, cor = (x, y) => { const a = rk(x), b = rk(y), m = (x.length - 1) / 2; let p = 0, q = 0, r = 0; for (let k = 0; k < a.length; k++) { p += (a[k] - m) * (b[k] - m); q += (a[k] - m) ** 2; r += (b[k] - m) ** 2; } return p / Math.sqrt(q * r); };
    for (const n of [7, 30, 90, 365]) console.log(`growth ${n}d`.padEnd(14) + HZ.map(h => {
      const B = {}; for (let i = Math.ceil(from / 24) * 24 + 4; i + h < to; i += 24) { const x = [], y = []; for (const s of list[i]) { const v = g(n)(s, i); if (v !== v) continue; const w = twins(s, i); if (!w) continue; x.push(v); y.push(ret(s, i, h) - median(w.map(q => ret(q, i, h)))); } if (x.length < 20) continue; const c = cor(x, y); if (c === c) (B[Math.floor(i / h)] ??= []).push(c); }
      const b = Object.values(B).map(v => v.reduce((a, c) => a + c, 0) / v.length), m = b.reduce((a, c) => a + c, 0) / b.length, sd = Math.sqrt(b.reduce((a, c) => a + (c - m) ** 2, 0) / (b.length - 1)); return ` ${h}h ${m >= 0 ? '+' : ''}${m.toFixed(3)} t ${(m / sd * Math.sqrt(b.length)).toFixed(1)}`; }).join(' |'));
  }
  if (PARTS.includes('pick')) {
    console.log(`\n== ${Object.keys(C).length} conditions, before ${SPLIT} ==`); const R = {}; for (const k in C) R[k] = show(k, C[k][1], collect(C[k][2], I0, split), split);
    console.log('\n== rule 3 =='); const F = {}, on = []; for (const k in C) (F[C[k][0]] ??= []).push(k);
    for (const [f, ks] of Object.entries(F)) { const z = k => R[k][C[k][4]]?.twin?.z ?? -9, best = ks.filter(k => R[k][C[k][4]]?.twin?.n >= 50).sort((a, b) => z(b) - z(a))[0]; if (!best) { console.log(`${f}: too few cases`); continue; }
      const h = C[best][4], fine = HZ.every(x => R[best][x]?.twin?.hit > .5 && R[best][x]?.peer?.hit > .5), near = C[best][3].every(k => R[k][C[k][4]]?.twin?.hit > .5), go = z(best) >= 1 && fine && near; if (go) on.push([z(best), best]);
      console.log(`${f}: ${best}, z ${z(best).toFixed(2)}, ${R[best][h].n} times, right ${pc(R[best][h].twin.hit)} against twins and ${pc(R[best][h].peer?.hit)} against peers after ${h} h | all horizons more than half: ${fine ? 'yes' : 'no'}, the thresholds next to it too: ${near ? 'yes' : 'no'} | ${go ? 'GOES ON' : 'stays behind'}`); }
    console.log('\ngoes on: ' + (on.sort((a, b) => b[0] - a[0]).slice(0, 5).map(x => x[1]).join(';') || 'nothing'));
  }
  const nx = Math.round((Date.UTC(2026, 3, 1) - T0) / H);
  if (PARTS.includes('confirm')) for (const k of NAMES) {
    console.log(`\n== tried once, ${SPLIT} to the end: ${k} ==`); const e = collect(C[k][2], split, N), dir = C[k][1], h = C[k][4], r = show(k, dir, e, N), a = show(k + ', until 2026-03', dir, e.filter(x => x[1] < nx), N), b = show(k + ', since 2026-04', dir, e.filter(x => x[1] >= nx), N), o = HZ.filter(x => x !== h);
    console.log(`>> rule 4, ${k}: ${r[h] && r[h].twin.z >= 2.33 && o.every(x => r[x].twin.hit > .5) && a[h]?.twin?.hit > .5 && b[h]?.twin?.hit > .5 ? 'HELD UP' : 'did not hold up'}: ${r[h] ? `right ${pc(r[h].twin.hit)} of ${r[h].n}, z ${r[h].twin.z.toFixed(2)}; at the other horizons ${o.map(x => pc(r[x].twin.hit)).join(' and ')}; before and since April 2026 ${pc(a[h]?.twin?.hit)} and ${pc(b[h]?.twin?.hit)}` : 'no cases'}`);
    for (const q of C[k][3]) show('(' + q + ')', dir, collect(C[q][2], split, N), N);
  }
  if (PARTS.includes('state')) for (const [name, a, b] of [['before', I0, split], ['since', split, N]]) {   // every day the fifth of the coins whose number grew most, and the rest
    console.log(`\n== once a day, ${name} ${SPLIT}: how often the coin fell behind ==`);
    for (const n of [30, 90, 365]) for (const top of [true, false]) { const ev = []; for (let i = Math.ceil(a / 24) * 24 + 4; i < b; i += 24) { const L = list[i].map(s => [g(n)(s, i), s]).filter(x => x[0] === x[0]).sort((x, y) => y[0] - x[0]), k = Math.floor(L.length / 5); for (const x of top ? L.slice(0, k) : L.slice(k)) ev.push([x[1], i]); } show(`${n}d ${top ? 'top fifth' : 'the others'}`, -1, ev, b); }
  }
  if (PARTS.includes('all')) for (const k of NAMES) show(k + ', all years', C[k][1], collect(C[k][2]), N);
}
