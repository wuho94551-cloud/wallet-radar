// Does it mean anything when coins leave the exchanges (매집: somebody takes them home) or come to them (somebody wants to sell)?
//   HOLD=<hold.bin> ALSO=./holdings_test.mjs HO=check,factor,pick SPLIT=2025-07-01 node research/backtest.mjs <hist.bin> none        (from holdings_fetch.mjs and fetch.mjs)
//
// WRITTEN DOWN BEFORE THE FIRST RUN (2027-01-01). Only the record itself had been looked at (holdings_look.mjs), never next to what the price did afterwards.
//
// 1. Measured is how much of a coin the exchanges hold, all cells together that are there on both days: the change over 1, 7 and 30 days in % of what they held
//    before, and the same coins in dollars against a usual day of trading. Held must be at least $2M. A day is used from two hours after it was read.
//    Left out, because nobody moved anything: a cell in the days around a jump of many cells of that exchange at once, around a fall by more than half in a day
//    (a wallet that is not on the list any more, or a reading that failed), and around the way back from one.
// 2. A signal counts when it is new (not on for 24 h). "Leaves" says the coin will do better than its twins, the 12 listed coins closest to it in volatility,
//    24 h return and 7 day return, and is judged after 7 days like 매집. "Comes" says it will do worse and is judged after 3 days like 하락 주의.
// 3. Seven families: leaves; leaves while the price has not risen (2% at most over the same days); leaves, against the trading; leaves at several exchanges;
//    comes; comes after a rise (10% or more in 7 days); comes, against the trading. They are compared from 2022-11 to 2025-06 only. From each family the
//    condition with the highest z against its twins at its horizon goes on, if that z is at least 1, it came up at least 50 times, it is right more than half
//    of the time after 24 h, 3 days and 7 days against twins and against the 20 coins of similar volatility, and so are the thresholds next to it at its horizon.
//    The split is later than in the tests before (2025-01), because the record has 57 coins on an average day until 2024 and about 140 from 2025 on.
// 4. What goes on, five at most, is tried once on 2025-07 to 2026-11. Those months have served to confirm other conditions, but this record was never looked at.
//    A condition holds up when it is right against its twins at its horizon with z >= 2.33 (0.05 / 5, one-sided), more than half of the time at the two other
//    horizons too, and more than half of the time both before and after 2026-04-01.
// 5. It becomes a signal of its own only if over all years it is right at least 53% of the time against the coins of similar volatility with z >= 2; a "comes"
//    while none of 급등, 개인 몰림, 숏 쏠림 and 업비트 급증 is on, a "leaves" also more often than 95 of 100 random draws of coins with a record on the same days.
//    A "comes" that holds up but fails this may only support the others, and only if they are right more often with it by 2 standard errors.
// 6. If nothing holds up, nothing goes on the site. December 2026 is not in the table and stays closed.
//
// PICKED (2027-01-01, after the months until June 2025 had been graded and before the later ones were opened)
//   By rule 3 only `leaves 1d, 0.1 of a day` goes on: in one day coins worth 10% or more of a usual day of trading left the exchanges. After 7 days it was right
//   59.8% of 249 times against its twins (z 2.9), and the lower thresholds next to it less often, in order: 55.7% at 0.05, 52.6% at 0.02. Measured in % of what
//   the exchanges held, leaving says nothing (46 to 49% for 3 to 10% in a day or 5 to 20% in a week). `leaves 30d 20%` has z 2.8 too, but 40% is right only 47%
//   of the time. Coins that come in say nothing about what follows: 45 to 51% after 3 days, all three families.
//   One is tried, rule 4 stays as strict as for five. 0.05 and 0.02 are shown next to it and not used to decide.
//
// RESULT (2027-01-01): it did not hold up. Right 55.5% of 427 times after 7 days with z 2.25, and rule 4 asks for 2.33. The rest of rules 4 and 5 is met: 54.8% and
//   55.0% after 24 h and 3 days, 56.5% before and 54.9% since April 2026, and over all years 54.9% against coins of similar volatility (z 2.2). But these coins
//   gained nothing on average, 0.9% less than their twins in 7 days (t -1.3): a little more often ahead, and far behind when not. So nothing goes on the site.
//   It may be tried once more, exactly as it is, on the months from December 2026 on, when they have 250 new cases (there were about 35 a month in 2026).
import fs from 'node:fs';

export default async function (ctx) {
  const { T0, N, H, HZ, syms, D, uni, list, mStart, grade, row, collect, FX, median, ret, twins, peers, split, SPLIT, I0, P } = ctx, PARTS = (process.env.HO || 'check,factor,pick').split(',');
  const raw = fs.readFileSync(process.env.HOLD), hl = raw.readUInt32LE(0), { D0, ND, slugs, when, cells } = JSON.parse(raw.subarray(4, 4 + hl)); { let p = raw.byteOffset + 4 + hl; for (const c of cells) { c.a = new Float32Array(raw.buffer.slice(p, p + ND * 4)); p += ND * 4; } }
  const iso = d => new Date((D0 + d) * 864e5).toISOString().slice(0, 10), pc = v => (v * 100).toFixed(1) + '%', h0 = Math.round(D0 * 24 - T0 / H);

  /* breaks: cut[c][d] = the last day up to d on which the cell started anew */
  const jump = new Map(); for (const key of [c => c.e + '|' + c.chain, c => c.e]) { const G = new Map(); for (const c of cells) { const k = key(c); (G.get(k) ?? G.set(k, []).get(k)).push(c); } for (const l of G.values()) { if (l.length < 8) continue; for (let d = 1; d < ND; d++) { let n = 0, m = 0; for (const c of l) { const r = c.a[d] / c.a[d - 1]; if (r !== r) continue; n++; m += r > 1.2 || r < .8; } if (n >= 8 && m / n >= 1 / 3) for (const c of l) (jump.get(c) ?? jump.set(c, new Set()).get(c)).add(d); } } }
  let falls = 0, backs = 0, many = 0; for (const c of cells) {
    const cut = c.cut = new Int16Array(ND).fill(-1), J = jump.get(c); let last = NaN, at = -99, was = null, k = -1;   // was: what it held before the last fall, and when
    for (let d = 0; d < ND; d++) { const v = c.a[d]; if (v === v) { if (!(d - at <= 7)) k = d; else if (J?.has(d)) { k = d; many++; } else if (v < last * .5) { was = [last, d]; k = d; falls++; } else if (was && d - was[1] <= 10 && v > last * 1.25 && Math.abs(v / was[0] - 1) < .1) { k = d; was = null; backs++; } last = v; at = d; } cut[d] = k; }
  }
  const of = new Map(); for (const c of cells) (of.get(c.j) ?? of.set(c.j, []).get(c.j)).push(c); const S = [...of.keys()];

  /* the day known at each hour: read, and two hours later here */
  const known = new Int16Array(N).fill(-1); { const t = Array.from({ length: ND }, (_, d) => { let m = 0; for (const w of when) if (w && w[d] > m) m = w[d]; return h0 + d * 24 + m + 2; }); let d = -1; for (let i = 0; i < N; i++) { while (d + 1 < ND && t[d + 1] <= i) d++; known[i] = d; } }

  /* per coin and day: change over n days, in % and against the trading, dollars held, and at how many exchanges it fell by 5% or more */
  const qd = syms.map((_, j) => { const c = new Float64Array(N + 1); for (let i = 0; i < N; i++) c[i + 1] = c[i] + (D.qv[j][i] > 0 ? D.qv[j][i] : 0); return i => i >= 720 ? (c[i + 1] - c[i - 719]) / 30 : NaN; });
  const M = {}, nan = () => new Float32Array(ND).fill(NaN), W = [1, 7, 30];
  for (const j of S) {
    const C = of.get(j), m = M[j] = { usd: nan(), chg: {}, prs: {}, wide: {}, n: new Uint8Array(ND) }; for (const n of W) { m.chg[n] = nan(); m.prs[n] = nan(); m.wide[n] = new Int8Array(ND).fill(-1); }
    for (let d = 0; d < ND; d++) {
      const i = h0 + d * 24, px = i >= 0 && i < N ? D.px[j][i] : NaN; let all = 0; const ex = new Set(); for (const c of C) if (c.a[d] > 0) { all += c.a[d]; ex.add(c.e); } if (!all || !(px > 0)) continue; m.usd[d] = all * px; m.n[d] = ex.size;
      for (const n of W) { if (d < n) continue; let a = 0, b = 0; const E = {}; for (const c of C) { const x = c.a[d - n], y = c.a[d]; if (x > 0 && y > 0 && c.cut[d] <= d - n) { a += x; b += y; const q = E[c.e] ??= [0, 0]; q[0] += x; q[1] += y; } } if (!(a * px >= 2e6) || b < all * .5) continue; m.chg[n][d] = b / a - 1; const v = qd[j](i); if (v > 0) m.prs[n][d] = (b - a) * px / v; m.wide[n][d] = Object.values(E).filter(([x, y]) => x * px >= 2e5 && y / x - 1 <= -.05).length; }
    }
  }
  const at = (k, n) => (s, i) => { const d = known[i], m = M[s]; return m && d >= 0 ? m[k][n][d] : NaN; }, chg = Object.fromEntries(W.map(n => [n, at('chg', n)])), prs = Object.fromEntries(W.map(n => [n, at('prs', n)])), wide = Object.fromEntries(W.map(n => [n, at('wide', n)]));
  const calm = { 1: (s, i) => FX.r24(s, i) <= .02, 7: (s, i) => FX.r168(s, i) <= .02, 30: (s, i) => FX.r720(s, i) <= .02 }, rose = (s, i) => FX.r168(s, i) >= .1;
  const C = {};   // [family, direction, condition, the thresholds next to it]
  const fam = (f, dir, name, xs, mk) => xs.forEach((x, k) => { C[name(x)] = [f, dir, mk(x), [xs[k - 1], xs[k + 1]].filter(v => v != null).map(name)]; });
  for (const [n, xs] of [[1, [.03, .05, .1]], [7, [.05, .1, .2]], [30, [.1, .2, .4]]]) {
    fam('leaves', 1, x => `leaves ${n}d ${x * 100}%`, xs, x => (s, i) => chg[n](s, i) <= -x); fam('leaves, calm', 1, x => `leaves ${n}d ${x * 100}%, calm`, xs, x => (s, i) => chg[n](s, i) <= -x && calm[n](s, i));
    fam('comes', -1, x => `comes ${n}d ${x * 100}%`, xs, x => (s, i) => chg[n](s, i) >= x); fam('comes, risen', -1, x => `comes ${n}d ${x * 100}%, risen`, xs, x => (s, i) => chg[n](s, i) >= x && rose(s, i));
  }
  for (const [n, xs] of [[1, [.02, .05, .1]], [7, [.05, .1, .25]]]) { fam('leaves, trading', 1, x => `leaves ${n}d, ${x} of a day`, xs, x => (s, i) => prs[n](s, i) <= -x); fam('comes, trading', -1, x => `comes ${n}d, ${x} of a day`, xs, x => (s, i) => prs[n](s, i) >= x); }
  for (const n of [7, 30]) fam('leaves, several', 1, x => `leaves ${n}d at ${x}`, [2, 3, 4], x => (s, i) => wide[n](s, i) >= x && chg[n](s, i) <= -.05);
  const show = (name, dir, ev, b) => { const o = {}; for (const h of HZ) { o[h] = grade(ev.filter(e => e[1] + h < b), dir, h); console.log(row(name, h, o[h])); } return o; }, has = (s, i) => chg[7](s, i) === chg[7](s, i);

  const NAMES = (process.env.NAMES || '').split(';').filter(Boolean);
  if (PARTS.includes('events')) for (const k of NAMES) console.log(k + ': ' + collect(C[k][2]).map(([s, i]) => `${syms[s]} ${new Date(T0 + i * H).toISOString().slice(0, 13)} ${pc(chg[7](s, i))}`).join(', '));
  if (PARTS.includes('check')) {
    console.log(`\n== check: ${cells.length} cells of ${S.length} contracts, ${iso(0)} to ${iso(ND - 1)}; cells started anew: with many others ${many}, after a fall by half ${falls}, on the way back ${backs} ==`);
    const by = {}; for (let i = Math.ceil(I0 / 24) * 24 + 12; i < N; i += 24 * 7) { const y = new Date(T0 + i * H).toISOString().slice(0, 4) + (new Date(T0 + i * H).getUTCMonth() < 6 ? 'a' : 'b'), o = by[y] ??= [0, 0, 0, []]; o[0]++; o[1] += list[i].length; for (const s of list[i]) if (has(s, i)) { o[2]++; o[3].push(M[s].usd[known[i]] / 1e6); } } for (const [y, o] of Object.entries(by)) console.log(`${y}: on the list ${(o[1] / o[0]).toFixed(0)}, with a change over 7 days ${(o[2] / o[0]).toFixed(0)}, held of the middle coin $${median(o[3]).toFixed(0)}M`);
    console.log(`\nhow often each condition came up before ${SPLIT} and since`); for (const k in C) { const e = collect(C[k][2]), a = e.filter(x => x[1] < split); console.log(`${k.padEnd(26)} ${String(a.length).padStart(5)} ${String(e.length - a.length).padStart(5)}`); }
    const any = []; for (let i = Math.ceil(I0 / 24) * 24 + 12; i < split; i += 24) for (const s of list[i]) if (has(s, i)) any.push([s, i]); console.log(`\nany coin with a record, once a day, before ${SPLIT}: how often it gets ahead`); show('any coin with a record', 1, any, split);
  }
  if (PARTS.includes('factor')) {   // does more of it go with more of that? Rank correlation of the change with what the coin made beyond its twins, one day at a time, before the split
    console.log(`\n== the change against what came next, before ${SPLIT}: average daily rank correlation, t from whole stretches ==`);
    const rk = v => { const o = v.map((x, k) => [x, k]).sort((a, b) => a[0] - b[0]), r = new Float64Array(v.length); for (let a = 0; a < o.length;) { let b = a; while (b + 1 < o.length && o[b + 1][0] === o[a][0]) b++; for (let k = a; k <= b; k++) r[o[k][1]] = (a + b) / 2; a = b + 1; } return r; }, cor = (x, y) => { const a = rk(x), b = rk(y), m = (x.length - 1) / 2; let p = 0, q = 0, r = 0; for (let k = 0; k < a.length; k++) { p += (a[k] - m) * (b[k] - m); q += (a[k] - m) ** 2; r += (b[k] - m) ** 2; } return p / Math.sqrt(q * r); };
    for (const [name, f] of [...W.map(n => [`change ${n}d`, chg[n]]), ...W.map(n => [`against trading ${n}d`, prs[n]])]) console.log(name.padEnd(22) + HZ.map(h => {
      const B = {}; let n = 0; for (let i = Math.ceil(I0 / 24) * 24 + 4; i + h < split; i += 24) { const x = [], y = []; for (const s of list[i]) { const v = f(s, i); if (v !== v) continue; const w = twins(s, i); if (!w) continue; x.push(v); y.push(ret(s, i, h) - median(w.map(q => ret(q, i, h)))); } if (x.length < 20) continue; const c = cor(x, y); if (c === c) { (B[Math.floor(i / h)] ??= []).push(c); n++; } }
      const b = Object.values(B).map(v => v.reduce((a, c) => a + c, 0) / v.length), m = b.reduce((a, c) => a + c, 0) / b.length, sd = Math.sqrt(b.reduce((a, c) => a + (c - m) ** 2, 0) / (b.length - 1)); return ` ${h}h ${m >= 0 ? '+' : ''}${m.toFixed(3)} t ${(m / sd * Math.sqrt(b.length)).toFixed(1)}`; }).join(' |'));
  }
  if (PARTS.includes('pick')) {
    console.log(`\n== ${Object.keys(C).length} conditions, before ${SPLIT} ==`); const R = {}; for (const k in C) R[k] = show(k, C[k][1], collect(C[k][2], I0, split), split);
    console.log('\n== rule 3 =='); const F = {}; for (const k in C) (F[C[k][0]] ??= []).push(k);
    for (const [f, ks] of Object.entries(F)) { const h = C[ks[0]][1] > 0 ? 168 : 72, z = k => R[k][h]?.twin?.z ?? -9, best = ks.filter(k => R[k][h]?.twin && R[k][h].n >= 50).sort((a, b) => z(b) - z(a))[0]; if (!best) { console.log(`${f}: too few cases`); continue; }
      const fine = HZ.every(x => R[best][x]?.twin?.hit > .5 && R[best][x]?.peer?.hit > .5), near = C[best][3].every(k => R[k][h]?.twin?.hit > .5); console.log(`${f}: ${best}, z ${z(best).toFixed(2)}, ${R[best][h].n} times, right ${pc(R[best][h].twin.hit)} against twins and ${pc(R[best][h].peer.hit)} against peers | all horizons more than half: ${fine ? 'yes' : 'no'}, the thresholds next to it too: ${near ? 'yes' : 'no'} | ${z(best) >= 1 && fine && near ? 'GOES ON' : 'stops here'}`); }
  }
  const nx = Math.round((Date.UTC(2026, 3, 1) - T0) / H);
  if (PARTS.includes('confirm')) for (const k of NAMES) {
    console.log(`\n== tried once, ${SPLIT} to the end: ${k} ==`); const e = collect(C[k][2], split, N), dir = C[k][1], h = dir > 0 ? 168 : 72, g = show(k, dir, e, N), a = show(k + ', until 2026-03', dir, e.filter(x => x[1] < nx), N), b = show(k + ', since 2026-04', dir, e.filter(x => x[1] >= nx), N), o = HZ.filter(x => x !== h);
    console.log(`>> rule 4, ${k}: ${g[h] && g[h].twin.z >= 2.33 && o.every(x => g[x].twin.hit > .5) && a[h]?.twin?.hit > .5 && b[h]?.twin?.hit > .5 ? 'HELD UP' : 'did not hold up'}: ${g[h] ? `right ${pc(g[h].twin.hit)} of ${g[h].n}, z ${g[h].twin.z.toFixed(2)}; at the other horizons ${o.map(x => pc(g[x].twin.hit)).join(' and ')}; before and since April 2026 ${pc(a[h]?.twin?.hit)} and ${pc(b[h]?.twin?.hit)}` : 'no cases'}`);
    for (const q of C[k][3]) show('(' + q + ')', dir, collect(C[q][2], split, N), N);
  }
  if (PARTS.includes('new')) for (const k of NAMES) {   // rule 5
    const dir = C[k][1], h = dir > 0 ? 168 : 72, e = collect(C[k][2]), g = show(k + ', all years', dir, e, N);
    if (dir > 0) {   // any coin with a record at the same hour, drawn a thousand times
      const win = (s, i) => { const w = peers(s, i), r = ret(s, i, h); return w ? +(r > median(w.map(q => ret(q, i, h)))) : NaN; }, by = new Map(), E = e.filter(([, i]) => i + h < N), all = []; for (const [, i] of E) if (!by.has(i)) { const v = list[i].filter(s => prs[1](s, i) === prs[1](s, i) && !C[k][2](s, i)).map(s => win(s, i)).filter(v => v === v); by.set(i, v); all.push(...v); }
      let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, T = []; for (let t = 0; t < 1000; t++) { let n = 0, w = 0; for (const [, i] of E) { const v = by.get(i); if (!v.length) continue; n++; w += v[Math.floor(rnd() * v.length)]; } T.push(w / n); }
      const own = g[h].peer.hit; console.log(`>> rule 5, ${k}: right ${pc(own)} against coins of similar volatility, z ${g[h].peer.z.toFixed(2)}; the other coins with a record at those hours ${pc(all.reduce((a, b) => a + b, 0) / all.length)}, as good in ${pc(T.filter(x => x >= own).length / T.length)} of the draws`);
    }
  }
}
