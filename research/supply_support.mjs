// Are the site's down signals right more often on coins whose number keeps growing (언락, 새로 찍는 물량)?
//   SUPPLY=<supply.bin> SPOT=<...> UPBIT=<...> UP=none SP=none ALSO=./upbit_test.mjs THEN=./spot_test.mjs LAST=./supply_support.mjs SPLIT=2025-07-01 node research/backtest.mjs <hist.bin> none
//
// WRITTEN DOWN BEFORE THE SIGNALS WERE LAID NEXT TO THE COUNT (2027-01-01)
//
// What is known already: no jump in a coin's number says when it will fall behind (supply_test.mjs, RESULT), but coins whose number grew much in 90 days fall behind
// slowly, before July 2025 and since. So the question is whether that growth makes a signal that is on anyway more reliable. One condition and nothing to pick:
// `growing`, the number of coins is 5% or more above that of 90 days before. 5% because about a quarter of the coins are above it and it can be said in a sentence;
// no other threshold and no other span is tried. 2% and 10% are shown next to it and decide nothing.
//
// Compared are the new cases of a single condition (급등, 개인 몰림, 숏 쏠림 or 업비트 급증 on and nothing else, so not 강함 yet) on coins with a count, January 2023 to
// November 2026, judged after 3 days. On the site `growing` would turn them into 강함 if all of this holds:
//   a. against the whole list, which is what the page shows, the growing ones are right at least as often as 강함 is now (61.7%), give or take 3 points;
//   b. against the coins of similar volatility they are right more often than the ones that are not growing, by 2 standard errors;
//   c. since July 2025 they are right at least 55% of the time against the whole list.
// If only b and c hold, the page may name it next to a signal as one more reason, without calling the signal 강함. If b does not hold, nothing is added to the signals.
//
// RESULT (2027-01-01): b does not hold, so nothing is added. Against coins of similar volatility 54.8% of 3,832 growing ones were right after 3 days and 53.9% of the
// 9,248 others, 0.8 standard errors apart. Against the whole list it is 56.6% and 55.2%. 2% and 10% look the same. After 7 days the gap is wider (55.1% and 51.9%),
// which is the slow part of supply_test.mjs again, but 7 days is not what was asked.
import fs from 'node:fs';

export default function ({ T0, N, H, HZ, syms, list, grade, row, events, collect, seen, spot, split, SPLIT, I0 }) {
  const raw = fs.readFileSync(process.env.SUPPLY), hl = raw.readUInt32LE(0), { D0, ND, coins } = JSON.parse(raw.subarray(4, 4 + hl)), S = {}; { let p = raw.byteOffset + 4 + hl; for (const c of coins) { S[c.j] = new Float32Array(raw.buffer.slice(p, p + ND * 4)); p += ND * 4; } }
  const h0 = Math.round(D0 * 24 - T0 / H), known = i => Math.floor((i - h0 - 2) / 24) - 1, g90 = (s, i) => { const a = S[s], d = known(i); return a && d >= 90 && a[d - 90] > 0 && a[d] > 0 ? a[d] / a[d - 90] - 1 : NaN; }, pc = v => (v * 100).toFixed(1) + '%';
  const on = syms.map(() => new Uint8Array(N)), KEY = { up: 1, cx: 2, sp: 4, ub: 8 }; events(false, (s, i, q) => { if (q.down.length) { let b = q.down.length > 1 ? 128 : 64; for (const [, k] of q.down) b |= KEY[k] || 0; on[s][i] = b; } }, seen, spot);
  const show = (n, e) => { const o = {}; for (const h of HZ) { o[h] = grade(e, -1, h); console.log(row(n, h, o[h])); } return o; }, se = g => Math.max(.5 / Math.sqrt(g.n), g.z ? Math.abs((g.hit - .5) / g.z) : 0), single = (s, i) => (on[s][i] & 192) === 64;
  const apart = (a, b, k) => { const d = a[k].hit - b[k].hit, e = Math.hypot(se(a[k]), se(b[k])); return `${pc(a[k].hit)} (${a[k].n}) against ${pc(b[k].hit)} (${b[k].n}), ${(d / e).toFixed(1)} standard errors apart`; }, far = (a, b, k) => (a[k].hit - b[k].hit) / Math.hypot(se(a[k]), se(b[k]));
  { let n = 0, c = 0, g = 0; for (let i = Math.ceil(I0 / 24) * 24 + 4; i < N; i += 24) for (const s of list[i]) { n++; const v = g90(s, i); if (v === v) { c++; g += v >= .05; } } console.log(`\n== once a day: ${n} coins on the list, ${pc(c / n)} with a count of 90 days ago, of them ${pc(g / c)} growing by 5% or more ==`); }
  const R = {}; for (const x of [.05, .02, .1]) { const P = pc(x).replace('.0', ''); console.log(`\n== a single condition, growing by ${P} or more in 90 days, or not ==`); const a = collect((s, i) => single(s, i) && g90(s, i) >= x), b = collect((s, i) => single(s, i) && g90(s, i) < x); R[x] = [show('growing ' + P, a), show('not growing ' + P, b), a, b]; }
  const [A, B, a, b] = R[.05], late = e => e.filter(v => v[1] >= split), early = e => e.filter(v => v[1] < split);
  console.log(`\n== the same by stretches, 5% ==`); show('growing, before', early(a)); show('not growing, before', early(b)); const C = show('growing, since', late(a)); show('not growing, since', late(b));
  for (const [k, v] of Object.entries(KEY)) { console.log(`\n== ${k} alone ==`); show(k + ' growing', collect((s, i) => on[s][i] === (64 | v) && g90(s, i) >= .05)); show(k + ' not growing', collect((s, i) => on[s][i] === (64 | v) && g90(s, i) < .05)); }
  console.log('\n== 강함 as it is =='); show('two, growing', collect((s, i) => on[s][i] & 128 && g90(s, i) >= .05)); show('two, not growing', collect((s, i) => on[s][i] & 128 && g90(s, i) < .05)); show('two, all', collect((s, i) => on[s][i] & 128));
  console.log(`\n>> a: ${A[72].all.hit >= .587 ? 'holds' : 'does not hold'}, right ${pc(A[72].all.hit)} of ${A[72].n} against the whole list, 58.7% asked for\n>> b: ${far(A[72], B[72], 'peer') >= 2 ? 'holds' : 'does not hold'}, against coins of similar volatility ${apart(A[72], B[72], 'peer')}\n>> c: ${C[72].all.hit >= .55 ? 'holds' : 'does not hold'}, since ${SPLIT} right ${pc(C[72].all.hit)} of ${C[72].n} against the whole list, 55% asked for`);
}
