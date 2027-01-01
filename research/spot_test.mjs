// Does a rush on Binance's spot market tell which coins fall behind? The collector can read that market at any moment, unlike Binance's futures.
//   SPOT=<spot.bin> ALSO=./spot_test.mjs node research/backtest.mjs <hist.bin> none                                        (spot.bin from spot_fetch.mjs)
//   SPOT=<spot.bin> UPBIT=<...> UP=none ALSO=./upbit_test.mjs THEN=./spot_test.mjs node research/backtest.mjs <hist.bin> none   (from 2023 on, so that the
//   rush on Upbit counts as one of the site's conditions, which it is since 2026-12-25)
//
// WRITTEN DOWN BEFORE ANY SPOT FILE WAS OPENED (2026-12-25)
//
// What is known already: the same rush in the last 24 hours on Binance's futures was shown next to an earlier test and decided nothing there (results/16). After
// 3 days it was right against its twins 59.3% of the time in 2020 to 2022 and 56.5% in 2023 to 2026. With nothing else on it was right against the coins of
// similar volatility 61%, 54%, 50% and 58% of the time in 2023, 2024, 2025 and 2026. Spot goes along with futures, so a good result here is half expected and
// proves less than on a question nobody has touched. Spot volume itself has not been looked at. Rule 4 therefore asks for the last two years on their own.
//
// 1. One condition and nothing to pick, in the form the collector can know: `spot x5`, the last 24 hours in the coin's USDT pair on Binance's spot market at
//    five times or more the average of the 30 whole days (UTC) that ended before yesterday, and at least $5M. That is the form of 업비트 급증 on the site.
//    x3 and x10 are shown next to it and decide nothing.
// 2. First 2020 to 2022 and 2023 to 2024 are opened. It goes on if in each of the two it is right more than half of the time after 24 h, 3 days and 7 days,
//    against its twins and against the coins of similar volatility. If not, it ends there and 2025 and 2026 stay closed.
// 3. Then 2025-01 to 2026-11 is opened once. It holds up when it is right against its twins after 3 days with z >= 2.33, more than half of the time after
//    24 h and 7 days, and more than half of the time after 3 days in 2025 and in 2026 by themselves.
// 4. It becomes a signal when it also says something new: while none of 급등, 개인 몰림, 숏 쏠림 and 업비트 급증 is on it has to be right after 3 days at least
//    53% of the time against the coins of similar volatility, with z >= 2, over 2023 to 2026, and at least 53% in 2025 and 2026 together, and in both
//    more than half of the time against its twins.
// 5. If it holds up but fails rule 4, it may only stand next to another condition, as a new listing on Upbit does, and only if the four are right more often
//    with it than without it by 2 standard errors (after 3 days, against the coins of similar volatility), and no less often in 2025 and 2026.
// 6. It says the same thing as 업비트 급증, trading has suddenly grown, so the two of them count as one for 강함 (two conditions at once), unless both at once
//    with nothing else on are right more often than one of them alone with nothing else on, by 2 standard errors.
// 7. If nothing holds up, the site stays as it is.
//
// Pairs that have been taken down since are in Binance's files, so unlike on Upbit nothing is missing here.
//
// WHAT CAME OUT (2026-12-25, results/19): rule 2 was met in both stretches and rule 3 as well (54.6% against its twins, z 3.1). Rule 4 was not: with nothing else on
// it was right 52.7% of the time since 2025, and 50.0% against its twins. Rule 5 was met: the four were right 62.6% of the time with it and 54.6% without it,
// 62.1% and 53.8% since 2025. Rule 6 was not. So it may stand next to 급등, 개인 몰림 or 숏 쏠림, and next to 업비트 급증 alone it does not count.
//
// WRITTEN DOWN BEFORE THE SITE'S RULES WERE RUN WITH IT. On the site it turns a single condition into 강함. The cases it adds to 강함 (one of 급등, 개인 몰림 and
// 숏 쏠림 is on and nothing else, and trading on spot has grown fivefold) go on the site if after 3 days all of this holds:
//   a. against the whole list, which is what the page shows, they are right at least as often as 강함 is now, give or take 3 points;
//   b. against the coins of similar volatility they are right more often than the same single conditions without a rush on spot, by 2 standard errors;
//   c. since 2025 they are right at least 55% of the time against the whole list.
// All three hold: 63.0% of 1,515 cases against 61.5% for 강함 now; 62.1% against 54.0% for the single ones without it, 4.9 standard errors apart; 61.3% since 2025.
import fs from 'node:fs';

export default async function (ctx) {
  const { report, cost, T0, N, H, HZ, syms, D, uni, list, mStart, grade, row, collect, events, median, I0, seen } = ctx;
  const PARTS = (process.env.SP || 'check').split(','), at = d => Math.round((Date.parse(d + 'T00:00Z') - T0) / H), day = i => new Date(T0 + i * H).toISOString().slice(0, 10), pc = v => (v * 100).toFixed(1) + '%';
  const raw = fs.readFileSync(process.env.SPOT), hl = raw.readUInt32LE(0), head = JSON.parse(raw.subarray(4, 4 + hl)); if (head.T0 !== T0 || head.N !== N) throw new Error('the spot table has other hours than the price table');
  const part = k => { const p = raw.byteOffset + 4 + hl + k * N * 4; return new Float32Array(raw.buffer.slice(p, p + N * 4)); };

  /* v: dollars of the last 24 hours, x: how many times the usual day that is. Up to a tenth of the hours may be missing; they count as if they had been like the rest */
  const rush = qv => {
    const t = new Float64Array(N + 1), k = new Int32Array(N + 1); for (let i = 0; i < N; i++) { const ok = qv[i] === qv[i]; t[i + 1] = t[i] + (ok ? qv[i] : 0); k[i + 1] = k[i] + ok; }
    const hourly = (a, b) => { const n = k[b + 1] - k[a]; return n >= (b - a + 1) * .9 ? (t[b + 1] - t[a]) / n : NaN; }, v = new Float64Array(N).fill(NaN), x = new Float64Array(N).fill(NaN);
    for (let i = 24; i < N; i++) { v[i] = hourly(i - 23, i) * 24; const e = (Math.floor(i / 24) - 1) * 24; if (e >= 720) x[i] = v[i] / (hourly(e - 719, e) * 24); }   // e: the hour at which the day before yesterday ended
    return { v, x };
  };
  const S = {}; head.m.forEach((m, k) => { const qv = part(2 * k + 1); S[m.j] = { ...m, px: part(2 * k), qv, ...rush(qv) }; });
  const times = k => (s, i) => !!S[s] && S[s].v[i] >= 5e6 && S[s].x[i] >= k, X5 = times(5), all = collect(X5), paired = (s, i) => !!S[s] && S[s].v[i] >= 0, spot = (s, i) => paired(s, i) ? { v: S[s].v[i], x: S[s].x[i] } : null;

  /* what the site says at each hour. 1: a condition is on, 2: upper third of the 90-day range, 4: the rush on Upbit, 8: one of 급등, 개인 몰림, 숏 쏠림, 16: 강함, two at once */
  const B = syms.map(() => new Uint8Array(N)), was = events(false, (s, i, q) => { let b = (q.high ? 2 : 0) | (q.down.length > 1 ? 16 : 0); for (const [, k] of q.down) b |= k === 'ub' ? 5 : k === 'nl' ? 0 : 9; B[s][i] = b; }, seen), alone = ([s, i]) => !(B[s][i] & 1);
  const split = at('2025-01-01'), end = Math.min(N, split), y26 = at('2026-01-01'), after = e => e[1] >= split, year = i => new Date(T0 + i * H).getUTCFullYear();
  const G = (ev, h, b = N) => grade(ev.filter(e => e[1] + h < b), -1, h), show = (name, ev, b = N) => { for (const h of HZ) console.log(row(name, h, G(ev, h, b))); }, says = (rule, ok, why) => console.log(`>> rule ${rule}: ${ok ? 'met' : 'NOT met'} (${why})`);
  const num = (g, k) => g?.[k] ? `${pc(g[k].hit)}, z ${g[k].z.toFixed(1)}, n ${g[k].n}` : 'none', se = g => g.z ? (g.hit - .5) / g.z : .5 / Math.sqrt(g.n);
  const apart = (a, b, h = 72, k = 'peer') => { const x = G(a, h)?.[k], y = G(b, h)?.[k]; return x && y ? { d: (x.hit - y.hit) / Math.hypot(se(x), se(y)), t: `${pc(x.hit)} (${x.n}) against ${pc(y.hit)} (${y.n})` } : { d: NaN, t: 'too few' }; };

  if (PARTS.includes('check')) {   // the data by itself, nothing about what came afterwards
    const name = j => syms[j].slice(0, -4), lost = head.lost.filter(([, why]) => why !== 'no pair');
    console.log(`\n== check: ${head.m.length} of ${syms.length} contracts have a USDT pair on the spot market ==`);
    console.log('under another name: ' + (head.m.filter(m => m.from.some(f => f !== name(m.j))).map(m => `${name(m.j)}=${m.from.join('+')}`).join(' ') || 'none') + '\nleft out because the price was not that of the contract: ' + (lost.map(([j, why]) => `${name(j)} (${why})`).join(', ') || 'none') + '\nno pair: ' + head.lost.filter(([, why]) => why === 'no pair').map(([j]) => name(j)).join(' '));
    console.log('\nmonth: coins on the list, with a pair | traded a day, spot and futures of those with a pair | the middle coin: spot\'s part of both');
    const fut = {}; for (const j in S) fut[j] = rush(D.qv[j]).v;
    for (let m = 3; m < uni.length; m++) { const i = Math.min(N - 1, Math.round((mStart[m] - T0) / H) + 360), P = list[i].filter(s => paired(s, i)), sum = f => (P.reduce((a, s) => a + (f(s) || 0), 0) / 1e9).toFixed(1) + 'B'; console.log(new Date(mStart[m]).toISOString().slice(0, 7), list[i].length, P.length, '|', sum(s => S[s].v[i]), sum(s => fut[s][i]), '|', pc(median(P.map(s => S[s].v[i] / (S[s].v[i] + fut[s][i])).filter(v => v === v)))); }
    console.log('\ndo the hours line up? correlation of hourly moves on spot with those of the contract 2 h earlier .. 2 h later');
    for (const c of ['BTC', 'ETH', 'XRP', 'SOL', 'DOGE']) { const j = syms.indexOf(c + 'USDT'); if (!S[j]) continue; const p = S[j].px, q = D.px[j], r = (a, i) => a[i] / a[i - 1] - 1; console.log(c, [-2, -1, 0, 1, 2].map(l => { let x = 0, y = 0, z = 0; for (let i = I0; i < N - 3; i++) { const a = r(p, i), b = r(q, i + l); if (a === a && b === b) { x += a * b; y += a * a; z += b * b; } } return (x / Math.sqrt(y * z)).toFixed(2); }).join(' ')); }
    console.log('and the volumes, the same hour'); for (const c of ['BTC', 'ETH', 'XRP', 'SOL', 'DOGE']) { const j = syms.indexOf(c + 'USDT'); if (!S[j]) continue; const l = [-2, -1, 0, 1, 2].map(l => { const a = [], b = []; for (let i = I0; i < N - 3; i++) if (S[j].qv[i] > 0 && D.qv[j][i + l] > 0) { a.push(Math.log(S[j].qv[i])); b.push(Math.log(D.qv[j][i + l])); } const m = v => v.reduce((x, y) => x + y, 0) / v.length, A = m(a), Q = m(b); let x = 0, y = 0, z = 0; for (let k = 0; k < a.length; k++) { x += (a[k] - A) * (b[k] - Q); y += (a[k] - A) ** 2; z += (b[k] - Q) ** 2; } return (x / Math.sqrt(y * z)).toFixed(3); }); console.log(c, l.join(' ')); }
    const Y = [...new Set(all.map(e => year(e[1])))].sort(), up = (s, i) => !!(B[s][i] & 4), fx = {}; for (const j in S) fx[j] = rush(D.qv[j]); const F5 = (s, i) => !!S[s] && fx[s].v[i] >= 5e6 && fx[s].x[i] >= 5;
    console.log('\nhow often it came up: year, x3, x5, x10 | of x5: with one of the site\'s conditions on, with the rush on Upbit, with the same rush on futures'); const e3 = collect(times(3)), e10 = collect(times(10)); for (const y of Y) { const f = e => year(e[1]) === y, e = all.filter(f), q = g => pc(e.filter(([s, i]) => g(s, i)).length / e.length); console.log(y, e3.filter(f).length, e.length, e10.filter(f).length, '|', q((s, i) => B[s][i] & 1), q(up), q(F5)); }
    const any = collect((s, i) => B[s][i] & 1), more = collect((s, i) => (B[s][i] & 1) || X5(s, i)); console.log(`any condition new on a coin: ${any.length} times, with this one ${more.length} times (+${pc(more.length / any.length - 1)})`);
  }

  if (PARTS.includes('early')) {
    console.log(`\n== spot x5, ${day(I0)} to ${day(end - 1)} ==`); const e = all.filter(x => x[1] < end), base = []; for (let i = Math.ceil(I0 / 24) * 24; i < end; i += 24) for (const s of list[i]) if (paired(s, i) && S[s].v[i] >= 5e6) base.push([s, i]);
    show('any coin with $5M there', base, end); show('spot x5', e, end); for (const y of [...new Set(e.map(x => year(x[1])))]) show(`spot x5, ${y}`, e.filter(x => year(x[1]) === y), end);
    show('nothing else on', e.filter(alone), end); show('with others', e.filter(x => !alone(x)), end); for (const k of [3, 10]) show(`spot x${k}`, collect(times(k)).filter(x => x[1] < end), end);
    const g = HZ.map(h => G(e, h, end)); says(2, g.every(x => x.twin.hit > .5 && x.peer.hit > .5), HZ.map((h, k) => `${h} h: twins ${num(g[k], 'twin')}; similar volatility ${num(g[k], 'peer')}`).join(' | '));
  }

  if (PARTS.includes('late')) {
    console.log(`\n== spot x5, opened once: ${day(split)} to ${day(N - 1)} ==`); const e = all.filter(after), a = e.filter(x => x[1] < y26), b = e.filter(x => x[1] >= y26);
    show('spot x5', e); show('spot x5, 2025', a); show('spot x5, 2026', b); const t = f => G(f, 72)?.twin?.hit ?? NaN, g = HZ.map(h => G(e, h).twin);
    says(3, g[1].z >= 2.33 && g[0].hit > .5 && g[2].hit > .5 && t(a) > .5 && t(b) > .5, `twins: 24 h ${pc(g[0].hit)}, 3 days ${pc(g[1].hit)} z ${g[1].z.toFixed(2)} n ${g[1].n}, 7 days ${pc(g[2].hit)}; 3 days 2025 ${pc(t(a))}, 2026 ${pc(t(b))}`);

    console.log('\n== does it say something new? =='); const n = all.filter(alone), m = n.filter(after); show('nothing else on', n); show('nothing else on, 2025-26', m); show('with others', all.filter(x => !alone(x)));
    const p = G(n, 72), q = G(m, 72); says(4, p.peer.hit >= .53 && p.peer.z >= 2 && q.peer.hit >= .53 && p.twin.hit > .5 && q.twin.hit > .5, `similar volatility ${num(p, 'peer')}, since 2025 ${num(q, 'peer')}; twins ${num(p, 'twin')}, since 2025 ${num(q, 'twin')}`);

    console.log('\n== the four conditions of the site, on coins with a pair, with it and without it =='); const four = was.any.filter(([s, i]) => paired(s, i)), w = four.filter(([s, i]) => X5(s, i)), o = four.filter(([s, i]) => !X5(s, i)); show('with it', w); show('without it', o); const r = apart(w, o), r5 = apart(w.filter(after), o.filter(after));
    says(5, r.d >= 2 && r5.d >= 0, `${r.t}, ${r.d.toFixed(1)} standard errors apart; since 2025 ${r5.t}, ${r5.d.toFixed(1)}`);
    if (seen) { const U = (s, i) => !!(B[s][i] & 4), others = (s, i) => !!(B[s][i] & 8), both = collect((s, i) => X5(s, i) && U(s, i) && !others(s, i)), one = collect((s, i) => X5(s, i) !== U(s, i) && !others(s, i)); console.log('\n== the two rushes at once, nothing else on =='); show('both', both); show('only one of them', one); const d = apart(both, one); says(6, d.d >= 2, `both ${d.t} one, ${d.d.toFixed(1)} standard errors apart; met: they count as two`); }

    console.log('\n== next to it, nothing is decided by these =='); for (const k of [3, 10]) { show(`spot x${k}`, collect(times(k))); show(`spot x${k}, 2025-26`, collect(times(k)).filter(after)); }
    const hi = ([s, i]) => !!(B[s][i] & 2); for (const [k, f] of [['upper third', hi], ['below', x => !hi(x)]]) { show(k, all.filter(f)); show(k + ', 2025-26', all.filter(x => f(x) && after(x))); }
    const fx = {}; for (const j in S) fx[j] = rush(D.qv[j]); const F5 = (s, i) => paired(s, i) && fx[s].v[i] >= 5e6 && fx[s].x[i] >= 5; show('futures x5, same coins', collect(F5)); show('only spot x5', collect((s, i) => X5(s, i) && !F5(s, i))); show('only futures x5', collect((s, i) => F5(s, i) && !X5(s, i)));
    if (seen) { const either = collect((s, i) => X5(s, i) || !!(B[s][i] & 4)); show('spot x5 or Upbit x5', either); show('either, 2025-26', either.filter(after)); }
  }

  // the numbers for the page: the site's rules with it
  if (PARTS.includes('page')) { const ev = events(false, null, seen, spot); report(ev); cost(ev); }

  if (PARTS.includes('strong')) {   // what it adds to 강함
    const one = (s, i) => (B[s][i] & 24) === 8 && !(B[s][i] & 4), now = collect((s, i) => B[s][i] & 16), add = collect((s, i) => one(s, i) && X5(s, i)), plain = collect((s, i) => one(s, i) && paired(s, i) && !X5(s, i)), all3 = collect((s, i) => (B[s][i] & 16) || (one(s, i) && X5(s, i)));
    console.log('\n== 강함 on the site now, and what this one would add to it =='); show('강함 now', now); show('added', add); show('single, no rush on spot', plain); show('강함 with it', all3); for (const [k, e] of [['강함 now', now], ['added', add], ['single, no rush', plain], ['강함 with it', all3]]) show(k + ', 25-26', e.filter(after));
    const g = G(add, 72), g0 = G(now, 72), g5 = G(add.filter(after), 72), d = apart(add, plain); says('a', g.all.hit >= g0.all.hit - .03, `added ${num(g, 'all')}; 강함 now ${num(g0, 'all')}`); says('b', d.d >= 2, `${d.t}, ${d.d.toFixed(1)} standard errors apart`); says('c', g5.all.hit >= .55, `since 2025 ${num(g5, 'all')}`);
    const hi = ([s, i]) => !!(B[s][i] & 2); for (const [k, f] of [['upper third', hi], ['below', x => !hi(x)]]) { show('added, ' + k, add.filter(f)); show('added, ' + k + ', 25-26', add.filter(x => f(x) && after(x))); }
  }
  for (const f of (process.env.LAST || '').split(',').filter(Boolean)) await (await import(f)).default({ ...ctx, B, times, spot });
}
