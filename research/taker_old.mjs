// Does a rise that spot did not follow make a condition of the site more right? Asked once more, on years in which nobody has looked for it: April 2020 to December 2022.
//   TAKER=<taker-old.bin> SPOT=<spot-old.bin> SP=none ALSO=./spot_test.mjs LAST=./taker_old.mjs node research/backtest.mjs <old.bin> none
//   TAKER=<taker.bin> SPOT=<..> UPBIT=<..> UP=none SP=none ALSO=./upbit_test.mjs THEN=./spot_test.mjs LAST=./taker_old.mjs node research/backtest.mjs <hist.bin> none      (rule 5)
//
// WRITTEN DOWN BEFORE THOSE YEARS WERE GATHERED FOR IT (2027-01-01)
//
// Why: taker_site.mjs said no to `late` as a condition of its own. Its part d held, next to exactly one of the four conditions it was right more often than without it, but what that
// should lead to had not been written down. So nothing is taken from it until it has come true once more on a record that had no part in finding it. 2020 to 2022 has been used for a
// rush of trading (results/16 and 19) and for nothing else; how much of the trading was on spot has never been looked at there.
//
// 1. The cases: exactly one of 급등, 개인 몰림 and 숏 쏠림 is on and nothing stands beside it (no rush on spot; Upbit is not in this record), on a coin with $1M a day or more on spot.
//    `with`: `late` is on too, exactly as in taker_site.mjs, no other threshold and no other delay. `without`: it is not.
// 2. It holds up when after 3 days all of this is so:
//      (i)   against the coins of similar volatility `with` is right more often than `without`, by 1.64 standard errors or more (one question, one direction);
//      (ii)  `with` is right at least 55% of the time against the whole list, as part d asked of the time since July 2025;
//      (iii) after 24 h and after 7 days too `with` is right more often than `without` against the coins of similar volatility.
// 3. Fewer than 100 cases say nothing, and then it waits for new months like the exchange holdings do.
// 4. If it holds up, it goes on the site the way the rush on spot did: next to one of the conditions it makes 강함, by itself it is not a signal and is not shown as one. If it does not,
//    it stays off the site and is listed there among the things that were tried. `late` by itself is printed too and decides nothing: part c has failed, whatever these years say.
// 5. Next to 업비트 급증 alone these years say nothing. There it counts only if in 2023 to 2026 those cases by themselves, which have not been looked at, are at least 100, are right at
//    least 58.7% of the time against the whole list (강함 less 3 points) and more often than 업비트 급증 alone without it against the coins of similar volatility. Otherwise it counts
//    next to the other three only.
//
// RESULT (2027-01-01, results/24): it does NOT hold up. In 2020 to 2022 the single conditions were right 52.9% of 819 times with it and 54.2% of 6,731 times without it against the coins
// of similar volatility, 0.65 standard errors apart in the wrong direction, and 54.4% against the whole list. So it stays off the site, next to 업비트 급증 too (67.4% of 218 there in
// 2023 to 2026, but that is where the idea came from). Counted again with other code: the same. By itself it was right 49.6% of 2,624 times in those years.
import { measure } from './taker_test.mjs';
import { forms } from './taker_site.mjs';

export default function (ctx) {
  const { T0, N, H, HZ, syms, grade, row, events, collect, seen, spot, I0 } = ctx, known = measure(ctx), { ok } = known, { late } = forms(ctx, known), pc = v => (v * 100).toFixed(1) + '%', KEY = { up: 1, cx: 2, sp: 4, ub: 8 }, NAME = { up: '급등', cx: '개인 몰림', sp: '숏 쏠림', ub: '업비트 급증' }, THREE = 7;
  const one = syms.map(() => new Uint8Array(N)), none = syms.map(() => new Uint8Array(N)); events(false, (s, i, q) => { if (!q.down.length) none[s][i] = 1; else if (q.down.length === 1) one[s][i] = KEY[q.down[0][1]] || 0; }, seen, spot);
  const show = (n, e) => { const o = {}; for (const h of HZ) { o[h] = grade(e, -1, h); console.log(row(n, h, o[h])); } return o; }, se = g => Math.max(.5 / Math.sqrt(g.n), g.z ? Math.abs((g.hit - .5) / g.z) : 0), far = (a, b) => (a.hit - b.hit) / Math.hypot(se(a), se(b)), num = g => g ? `${pc(g.hit)} of ${g.n}` : 'none', year = i => new Date(T0 + i * H).getUTCFullYear();
  const pair = k => [collect((s, i) => (one[s][i] & k) && late(s, i)), collect((s, i) => (one[s][i] & k) && ok(s, i) && !late(s, i))], years = [...new Set(Array.from({ length: Math.ceil((N - I0) / 720) }, (_, k) => year(I0 + k * 720)))];
  console.log(`\n== exactly one of ${Object.keys(KEY).filter(k => KEY[k] & THREE).map(k => NAME[k]).join(', ')}, ${new Date(T0 + I0 * H).toISOString().slice(0, 10)} to ${new Date(T0 + (N - 1) * H).toISOString().slice(0, 10)} ==`);
  const [W, O] = pair(THREE), w = show('with', W), o = show('without', O), p = h => [w[h]?.peer, o[h]?.peer];
  console.log('\n== by year and by condition, nothing is decided by these =='); for (const y of years) { show(`with, ${y}`, W.filter(e => year(e[1]) === y)); show(`without, ${y}`, O.filter(e => year(e[1]) === y)); }
  const by = {}; for (const k in KEY) { const [a, b] = pair(KEY[k]); by[k] = [show(`${k} with`, a), show(`${k} without`, b)]; } show('late, none of them on', collect((s, i) => none[s][i] && late(s, i)));
  console.log(''); const n = w[72]?.all?.n || 0, d = n && far(...p(72)), i1 = d >= 1.64, i2 = w[72]?.all?.hit >= .55, i3 = [24, 168].every(h => p(h)[0]?.hit > p(h)[1]?.hit);
  console.log(`>> (i) ${i1 ? 'holds' : 'does NOT hold'}: against peers ${num(p(72)[0])} with it, ${num(p(72)[1])} without, ${(+d).toFixed(2)} standard errors apart\n>> (ii) ${i2 ? 'holds' : 'does NOT hold'}: ${num(w[72]?.all)} against the whole list\n>> (iii) ${i3 ? 'holds' : 'does NOT hold'}: ${[24, 168].map(h => `after ${h} h ${num(p(h)[0])} with it, ${num(p(h)[1])} without`).join('; ')}`);
  console.log(n < 100 ? 'TOO FEW CASES, this says nothing' : i1 && i2 && i3 ? 'IT HOLDS UP' : 'it does not hold up');
  if (seen) { const [a, b] = by.ub.map(g => g[72]), q = a?.all?.n >= 100 && a.all.hit >= .587 && a.peer.hit > b.peer.hit; console.log(`>> rule 5, next to 업비트 급증 alone: ${q ? 'counts' : 'does NOT count'}: ${num(a?.all)} against the whole list; against peers ${num(a?.peer)} with it, ${num(b?.peer)} without`); }
}
