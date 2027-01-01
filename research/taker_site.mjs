// Can the site use "up without spot" (taker_test.mjs)? With what it knows at each hour, and next to the four conditions it has.
//   TAKER=<taker.bin> SPOT=<...> UPBIT=<...> UP=none SP=none ALSO=./upbit_test.mjs THEN=./spot_test.mjs LAST=./taker_site.mjs SPLIT=2025-07-01 node research/backtest.mjs <hist.bin> none
//
// WRITTEN DOWN BEFORE ANY OF THIS WAS COUNTED (2027-01-01)
//
// What is known: a coin that is up 10% or more in 3 days, while spot had at most 1/1.3 of its usual part of the trading on Binance in those 3 days, falls behind (taker_test.mjs,
// RESULT). What the site cannot know: how much is traded on Binance's futures right now. The collector is refused there, and the archive has a day's file at about 09:20 UTC of the
// next day. So the form for the site, `late`, is: up 10% or more in the 72 hours until now, and the part of spot in the last three whole days (UTC) whose files are out by 10:00 UTC
// of the day after, against the 90 days before those three, is at most 1/1.3 of the usual. Nothing else is tried, no other threshold and no other delay.
//
//   a. The condition as it was tested says something new: while none of 급등, 개인 몰림, 숏 쏠림 and 업비트 급증 is on, it is right after 3 days at least 53% of the time against
//      the coins of similar volatility, with z >= 2, over all years.
//   b. `late` is right against its twins after 3 days since July 2025 with z >= 1.64 (one question), and more than half of the time after 24 h and 7 days.
//   c. `late` is right against the coins of similar volatility after 3 days at least 53% of the time with z >= 2 over all years, and the same while none of the four is on;
//      there it is also right more than half of the time against its twins and since July 2025.
// If a, b and c hold, `late` becomes the fifth condition of the site. If one fails, it does not.
//   d. It makes 강함 together with another one, like the others do, only if the cases in which exactly one of the four is on and `late` too are right (i) against the whole list at
//      least as often as 강함 is now (61.7%), give or take 3 points, (ii) against the coins of similar volatility more often than the same single ones without it by 2 standard
//      errors, (iii) since July 2025 at least 55% of the time against the whole list. If not, it counts only where nothing else is on.
//
// RESULT (2027-01-01, results/24): a, b and d hold, c does not. While none of the four is on, `late` is right 52.6% of the time against the coins of similar volatility (2,231 cases,
// 53% was asked) and since July 2025 50.3% against its twins. So it is NOT a fifth condition. What d says is something else: next to exactly one of the four it was right 61.8% of
// the time against the whole list (904 cases, 64.5% of 355 since July 2025), and against the coins of similar volatility 59.7%, where the single ones without it have 54.5%.
// What to do when c fails and d holds had not been written down, so d by itself does not put it on the site either. See taker_old.mjs.
import { measure } from './taker_test.mjs';

export const forms = ({ fill, ratio }, { rS, ok }, X = 1.3) => {   // live: as it was tested, late: as the site can know it
  const day = i => Math.floor((i - 10) / 24) * 24, up = (s, i) => ratio(fill[s], i, 72) >= .1;
  return { live: (s, i) => ok(s, i) && up(s, i) && 1 / rS(s, i, 72) >= X, late: (s, i) => ok(s, i) && up(s, i) && 1 / rS(s, day(i), 72) >= X };
};

export default function (ctx) {
  const { T0, N, H, HZ, syms, list, grade, row, events, collect, seen, spot, split, SPLIT, I0, FX } = ctx, known = measure(ctx), { ok } = known, { live, late } = forms(ctx, known), pc = v => (v * 100).toFixed(1) + '%';
  const on = syms.map(() => new Uint8Array(N)), KEY = { up: 1, cx: 2, sp: 4, ub: 8 }; events(false, (s, i, q) => { if (q.down.length) { let b = q.down.length > 1 ? 128 : 64; for (const [, k] of q.down) b |= KEY[k] || 0; on[s][i] = b; } }, seen, spot);
  const show = (n, e) => { const o = {}; for (const h of HZ) { o[h] = grade(e, -1, h); console.log(row(n, h, o[h])); } return o; }, se = g => Math.max(.5 / Math.sqrt(g.n), g.z ? Math.abs((g.hit - .5) / g.z) : 0), since = e => e.filter(x => x[1] >= split), before = e => e.filter(x => x[1] < split), alone = e => e.filter(([s, i]) => !on[s][i]), single = (s, i) => (on[s][i] & 192) === 64;
  const num = (g, k) => g?.[k] ? `${pc(g[k].hit)} of ${g[k].n}, z ${g[k].z.toFixed(2)}` : 'none', far = (a, b) => (a.hit - b.hit) / Math.hypot(se(a), se(b)), says = (k, yes, why) => console.log(`>> ${k}: ${yes ? 'holds' : 'does NOT hold'}: ${why}`), R = {};
  for (const [n, f] of [['as tested', live], ['late', late]]) {
    const e = collect(f), a = alone(e); console.log(`\n== ${n}: ${e.length} times, ${a.length} with none of the four on, ${(e.length / 47).toFixed(0)} a month ==`);
    R[n] = { all: show(n, e), since: show(n + ', since', since(e)), before: show(n + ', before', before(e)), alone: show(n + ', alone', a), aloneSince: show(n + ', alone, since', since(a)), e, a };
    console.log('with what else it was on: ' + Object.entries(e.reduce((o, [s, i]) => { const b = on[s][i], k = b ? Object.keys(KEY).filter(k => b & KEY[k]).join('+') : 'nothing'; o[k] = (o[k] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]).map(x => x.join(' ')).join(', '));
  }
  { const L = new Set(R.late.e.map(x => x.join())), near = new Map(); for (const [s, i] of R.late.e) (near.get(s) ?? near.set(s, []).get(s)).push(i); let hit = 0; const lag = []; for (const [s, i] of R['as tested'].e) { const d = (near.get(s) || []).map(x => x - i).filter(x => Math.abs(x) <= 48).sort((a, b) => Math.abs(a) - Math.abs(b))[0]; if (d != null) { hit++; lag.push(d); } } lag.sort((a, b) => a - b); console.log(`\nof ${R['as tested'].e.length} cases as tested ${hit} also come up late within two days, half of them ${lag[lag.length >> 1]} h later or more`); }
  console.log('\n== late, by place =='); const hi = ([s, i]) => FX.loc90(s, i) >= 2 / 3; show('late, high', R.late.e.filter(hi)); show('late, below', R.late.e.filter(x => !hi(x)));
  console.log('\n== one of the four on, with it and without it =='); const W = collect((s, i) => single(s, i) && late(s, i)), O = collect((s, i) => single(s, i) && ok(s, i) && !late(s, i)), w = show('single with late', W), o = show('single without', O), ws = show('single with late, since', since(W)); show('two, as it is', collect((s, i) => on[s][i] & 128));
  const A = R['as tested'], B = R.late; console.log('');
  const a = A.alone[72]?.peer, a1 = a.hit >= .53 && a.z >= 2; says('a', a1, num(A.alone[72], 'peer'));
  const b = B.since[72].twin, b1 = b.z >= 1.64 && B.since[24].twin.hit > .5 && B.since[168].twin.hit > .5; says('b', b1, `${num(B.since[72], 'twin')}; after 24 h ${pc(B.since[24].twin.hit)}, after 7 days ${pc(B.since[168].twin.hit)}`);
  const c = B.all[72].peer, d = B.alone[72].peer, c1 = c.hit >= .53 && c.z >= 2 && d.hit >= .53 && d.z >= 2 && B.alone[72].twin.hit > .5 && B.aloneSince[72].twin.hit > .5 && B.aloneSince[72].peer.hit > .5; says('c', c1, `${num(B.all[72], 'peer')}; alone ${num(B.alone[72], 'peer')}, against twins ${num(B.alone[72], 'twin')}; alone since ${SPLIT} ${num(B.aloneSince[72], 'peer')}, against twins ${num(B.aloneSince[72], 'twin')}`);
  const i1 = w[72].all.hit >= .587, i2 = far(w[72].peer, o[72].peer) >= 2, i3 = ws[72].all.hit >= .55; says('d', i1 && i2 && i3, `(i) ${num(w[72], 'all')} against the list; (ii) against peers ${num(w[72], 'peer')} with it, ${num(o[72], 'peer')} without, ${far(w[72].peer, o[72].peer).toFixed(1)} standard errors apart; (iii) since ${SPLIT} ${num(ws[72], 'all')} against the list`);
  console.log(`\n${a1 && b1 && c1 ? 'IT GOES ON THE SITE' : 'it does not go on the site'}`);
}
