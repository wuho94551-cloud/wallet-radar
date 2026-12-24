// Do Upbit's numbers tell which coins fall behind? Grades 거래대금 쏠림 (a coin's trading moves to Upbit) and 김치 프리미엄 (it costs more there).
//   UPBIT=<up-0.bin,up-1.bin,...> ALSO=./upbit_test.mjs node research/backtest.mjs <hist.bin> none        (from upbit_fetch.mjs and fetch.mjs)
//
// WRITTEN DOWN BEFORE THE FIRST RUN (2026-12-24)
//
// 1. A signal counts when it is new (not on for 24 h) and is right when the coin then does worse than the middle of its twins, the 12 listed coins closest
//    to it in volatility, 24 h return and 7 day return. Twins and not the whole list, because the crowd on Upbit comes to coins that have just moved, and
//    "it moved a lot" is a signal on the site already (급등). The horizon that counts is 3 days, as for the other 하락 주의 conditions.
// 2. There are five families: trading moves to Upbit, the coin costs more there than the others do, both at once, a new listing on Upbit, and as a mirror
//    the opposite (cheaper, deserted), which should say that the coin gets ahead. They are compared on 2023 and 2024 only. From each family the condition
//    with the highest z against its twins after 3 days goes on, if that z is at least 1, it came up at least 50 times (30 for listings), it is right more
//    than half of the time after 24 h, 3 days and 7 days against twins and against the 20 coins of similar volatility, and the thresholds next to it
//    are right more than half of the time after 3 days too.
// 3. What goes on, five at most, is tried once on 2025-01 to 2026-11. Those years have served to confirm other conditions, but Upbit's numbers were
//    never looked at. A condition holds up when it is right against its twins after 3 days with z >= 2.33 (0.05 / 5, one-sided), more than half of the
//    time after 24 h and 7 days too, and more than half of the time in 2025 and in 2026 by themselves.
// 4. It becomes a signal of its own only if it says something new: over all years, while none of 급등, 개인 몰림 and 숏 쏠림 is on, it has to be right at
//    least 53% of the time against the coins of similar volatility, with z >= 2. If it holds up but fails this, it may only support the other three, and
//    only if they are right more often with it than without it by 2 standard errors.
// 5. If nothing holds up, nothing goes on the site.
//
// PICKED (2026-12-24, after 2023 and 2024 had been graded and before 2025 and 2026 were opened)
//   By rule 2 only `Upbit x5` goes on: volume z 5.4, 921 times. In the premium family `dearer 1%` leads (z 2.1), but at 2% it is right only 44% of the time.
//   In both, `slice 5%, dearer 1%` leads with 24 cases, too few. The listings lead with `listed 1 h ago` (z 2.0), with 22 cases also too few. The mirror has z 0.2.
//   Two more are tried by hand, because rule 3 has room for five and 2025 and 2026 have three times as many listings: `listed 1 h ago`, and `rise 1 point`,
//   the condition of the premium family that meets everything else in rule 2 (z 1.8). Rules 3 to 5 stay as they are.
//   Shown next to them and not used to decide: the same rush on Binance (`control`), to see whether it takes Upbit to notice it.
//
// Markets that Upbit has taken down since cannot be asked for any more. They are the ones that did worst, so if anything the results are too kind to a coin
// on Upbit and too hard on a condition that says "falls behind". `check` shows how any coin on Upbit did at any time, to compare with.
import fs from 'node:fs';

const MONEY = new Set('USDT,USDC,USD1,USDE,USDS,USDG,RLUSD,PYUSD,EURC,JPYC,XAUT'.split(','));   // traded as money, not as a coin to bet on
const RENAMED = new Set('A,POL,RENDER,KAIA,AWE,BTT,BEAM,SKY,G'.split(','));                      // their first day here can be the day of a new name

export default async function ({ report, cost, T0, N, H, HZ, syms, D, uni, list, mStart, grade, row, collect, events, median, split, SPLIT, I0, P }) {
  const PARTS = (process.env.UP || 'check,pick').split(','), DAY = 864e5, day = i => new Date(T0 + i * H).toISOString().slice(0, 10), nan = () => new Float32Array(N).fill(NaN);
  const M = []; let head; for (const f of process.env.UPBIT.split(',')) {
    const raw = fs.readFileSync(f), hl = raw.readUInt32LE(0), h = JSON.parse(raw.subarray(4, 4 + hl)); let p = raw.byteOffset + 4 + hl; const take = n => { const a = new Float32Array(raw.buffer.slice(p, p + n * 4)); p += n * 4; return a; };
    if (h.T0 !== T0 || h.N !== N) throw new Error(f + ': other hours than the price table'); head ??= h; for (const m of h.m) M.push({ ...m, day: take(h.ND), px: take(N), qv: take(N), ix: m.on.map(() => take(N)) });
  }
  const { D0, ND } = head;

  /* won per dollar as it was known: each day's rate from 15:00 UTC on */
  const won = new Float64Array(N); { const r = head.fx.map(([d, v]) => [Date.parse(d + 'T15:00Z'), v]).sort((a, b) => a[0] - b[0]); let k = 0; for (let i = 0; i < N; i++) { while (k + 1 < r.length && r[k + 1][0] <= T0 + i * H) k++; won[i] = r[k][1]; } }

  /* sums over the last hours: at(i, a, b) adds the hours i-a+1 .. i-b, NaN when fewer than 9 of 10 are there */
  const sums = a => { const c = new Float64Array(N + 1), k = new Int32Array(N + 1); for (let i = 0; i < N; i++) { const v = a[i] === a[i]; c[i + 1] = c[i] + (v ? a[i] : 0); k[i + 1] = k[i] + v; } return (i, from, to = 0) => i + 1 - from < 0 ? NaN : k[i + 1 - to] - k[i + 1 - from] >= (from - to) * .9 ? (c[i + 1 - to] - c[i + 1 - from]) * (from - to) / (k[i + 1 - to] - k[i + 1 - from]) : NaN; };

  /* which contract is which market: same name and, over all months, the same price */
  const of = {}, no = [];
  for (const m of M) {
    m.held = m.px.slice(); for (let i = 1, age = 0; i < N; i++) if (m.held[i] > 0) age = 0; else if (++age <= 3) m.held[i] = m.held[i - 1];   // the last trade, if it is at most 3 hours old
    m.sum = sums(m.qv);
    m.on.forEach(([j, x], q) => {
      const pr = nan(), v = []; for (let i = 0; i < N; i++) { pr[i] = m.held[i] * x / (m.ix[q][i] * won[i]) - 1; if (pr[i] === pr[i] && i % 6 === 0) v.push(pr[i]); }
      const mid = median(v), away = v.filter(p => Math.abs(p - mid) > .25).length / v.length;
      if (!(Math.abs(mid) < .12) || away > .1 || (of[j] && Math.abs(of[j].mid) <= Math.abs(mid))) { no.push(`${syms[j]}/${m.u}${v.length ? ` ${P(mid, 1)}%${away > .1 ? `, ${P(away, 0)}% of hours away` : ''}` : ' no hours'}`); return; }
      of[j] = { m, x, pr, mid };
    });
  }
  const S = Object.keys(of).map(Number);

  /* what one coin takes of all that is traded in won. Coins outside the hourly table count with their last full day */
  const coins = M.filter(m => !MONEY.has(m.u)), all = new Float64Array(N); for (const m of coins) { m.d1 = new Float64Array(N); for (let i = 24; i < N; i++) { const s = m.sum(i, 24), d = Math.floor((T0 + i * H - D0) / DAY) - 1; m.d1[i] = s === s ? s : d < ND ? m.day[d] : 0; all[i] += m.d1[i]; } }
  const allSum = sums(Float32Array.from(all, v => v || NaN));

  /* measurements: u dollars a day on Upbit (uB: the 30 days before), sh Upbit's part of Upbit and Binance's contracts together, sl the part of all won trading, p how much dearer than the middle coin */
  const F = {}, mid = nan();
  for (const j of S) { const { m } = of[j], f = F[j] = { u: nan(), uB: nan(), sh: nan(), shB: nan(), sl: nan(), slB: nan(), p: nan(), up: nan() }, b = sums(D.qv[j]); for (let i = I0 - 240; i < N; i++) {
    const u = m.sum(i, 24) / won[i], uB = m.sum(i, 744, 24) / 30 / won[i], q = b(i, 24), qB = b(i, 744, 24) / 30; f.u[i] = u; f.uB[i] = uB; f.sh[i] = u / (u + q); f.shB[i] = uB / (uB + qB); f.sl[i] = u * won[i] / all[i]; f.slB[i] = uB * won[i] / (allSum(i, 744, 24) / 720);
  } }
  for (let i = I0 - 240; i < N; i++) { const v = []; for (const j of S) if (F[j].u[i] >= 1e6 && of[j].pr[i] === of[j].pr[i]) v.push(of[j].pr[i]); if (v.length >= 10) mid[i] = median(v); }
  for (const j of S) { const f = F[j], e = sums(of[j].pr.map((v, i) => v - mid[i])); for (let i = I0; i < N; i++) { f.p[i] = e(i, 24) / 24; f.up[i] = e(i, 6) / 6 - e(i, 30, 24) / 6; } }

  const on = (s, i) => F[s] && F[s].u[i] >= 5e6, both = (a, b) => (s, i) => a(s, i) && b(s, i), born = (h) => (s, i) => F[s] && !RENAMED.has(of[s].m.u) && of[s].m.first > D0 + 60 * DAY && i === of[s].m.born + h - 1;
  const share = k => (s, i) => on(s, i) && F[s].sh[i] >= .1 && F[s].sh[i] >= k * F[s].shB[i], times = k => (s, i) => on(s, i) && F[s].u[i] >= k * F[s].uB[i], slice = v => (s, i) => on(s, i) && F[s].sl[i] >= v && F[s].sl[i] >= 2 * F[s].slB[i];
  const prem = v => (s, i) => on(s, i) && F[s].p[i] >= v, rise = v => (s, i) => on(s, i) && F[s].up[i] >= v;
  const C = {   // [family, direction, condition]
    'share x2': ['volume', -1, share(2)], 'share x3': ['volume', -1, share(3)], 'share half': ['volume', -1, (s, i) => on(s, i) && F[s].sh[i] >= .5],
    'Upbit x5': ['volume', -1, times(5)], 'Upbit x10': ['volume', -1, times(10)], 'slice 5%': ['volume', -1, slice(.05)], 'slice 10%': ['volume', -1, slice(.1)],
    'dearer 1%': ['premium', -1, prem(.01)], 'dearer 2%': ['premium', -1, prem(.02)], 'dearer 3%': ['premium', -1, prem(.03)], 'dearer 5%': ['premium', -1, prem(.05)],
    'rise 1 point': ['premium', -1, rise(.01)], 'rise 2 points': ['premium', -1, rise(.02)], 'rise 3 points': ['premium', -1, rise(.03)],
    'share x2, dearer 1%': ['both', -1, both(share(2), prem(.01))], 'Upbit x5, dearer 1%': ['both', -1, both(times(5), prem(.01))], 'slice 5%, dearer 1%': ['both', -1, both(slice(.05), prem(.01))],
    'listed 1 h ago': ['listing', -1, born(1)], 'listed 24 h ago': ['listing', -1, born(24)], 'listed 72 h ago': ['listing', -1, born(72)],
    'cheaper 1%': ['mirror', 1, (s, i) => on(s, i) && F[s].p[i] <= -.01], 'cheaper 2%': ['mirror', 1, (s, i) => on(s, i) && F[s].p[i] <= -.02], 'share halved': ['mirror', 1, (s, i) => F[s] && F[s].uB[i] >= 5e6 && F[s].shB[i] >= .1 && F[s].sh[i] <= .5 * F[s].shB[i]] };

  // what the site says about each coin at each hour without Upbit: 1 when 급등, 개인 몰림 or 숏 쏠림 is on
  let known; const site = () => { if (!known) { known = syms.map(() => new Uint8Array(N)); events(false, (s, i, q) => { if (q.down.length) known[s][i] = 1; }); } return known; };
  const show = (name, dir, ev, b) => { for (const h of HZ) console.log(row(name, h, grade(ev.filter(e => e[1] + h < b), dir, h))); }, pc = v => (v * 100).toFixed(1) + '%';

  if (PARTS.includes('check')) {
    console.log(`\n== check: ${M.length} won markets, ${S.length} contracts found on Upbit ==\nnot taken: ${no.join('; ')}`);
    const names = S.filter(j => of[j].m.u !== syms[j].slice(0, -4)).map(j => `${syms[j]}=${of[j].m.u}`); console.log('under another name: ' + names.join(' '));
    const id = b => S.find(j => syms[j] === b + 'USDT'); console.log('\nmonth: won per dollar | middle premium of BTC, of all coins, highest hour of all coins | coins on the list, on Upbit | all won trading, $ a day | the middle coin: Upbit\'s part of the trading');
    for (let m = 3; m < uni.length; m++) { const a = Math.round((mStart[m] - T0) / H), b = Math.min(N - 1, Math.round((mStart[m + 1] - T0) / H)), I = Array.from({ length: b - a }, (_, k) => a + k), g = f => median(I.map(f).filter(v => v === v)), i = (a + b) >> 1, L = list[i], u = L.filter(s => F[s] && F[s].u[i] >= 0); console.log(new Date(mStart[m]).toISOString().slice(0, 7), g(i => won[i]).toFixed(0), '|', P(g(i => of[id('BTC')].pr[i])), P(g(i => mid[i])), P(Math.max(...I.map(i => mid[i]).filter(v => v === v))), '|', L.length, u.length, '|', (g(i => all[i] / won[i]) / 1e9).toFixed(2) + 'B', '|', pc(median(u.map(s => F[s].sh[i])))); }
    console.log('\ndo the hours line up? correlation of hourly moves on Upbit with those on Binance 2 h earlier .. 2 h later'); for (const c of ['BTC', 'ETH', 'XRP', 'SOL']) { const j = id(c), k = of[j].m.px, q = D.px[j], r = (a, i) => a[i] / a[i - 1] - 1; console.log(c, [-2, -1, 0, 1, 2].map(l => { let x = 0, y = 0, z = 0; for (let i = I0; i < N - 3; i++) { const a = r(k, i), b = r(q, i + l); if (a === a && b === b) { x += a * b; y += a * a; z += b * b; } } return (x / Math.sqrt(y * z)).toFixed(2); }).join(' ')); }
    const B = M.filter(m => m.first > D0 + 60 * DAY && m.born >= 0).sort((a, b) => a.first - b.first); console.log(`\nfirst days on Upbit since ${day(I0)}: ${B.length} with a Binance contract, on the list at that hour: ` + B.filter(m => S.some(j => of[j].m === m && list[m.born].includes(j))).map(m => `${m.u}${RENAMED.has(m.u) ? '(renamed)' : ''} ${day(m.born)}`).join(', '));
    const any = []; for (let i = Math.ceil(I0 / 24) * 24; i < split; i += 24) for (const s of list[i]) if (F[s] && F[s].u[i] >= 5e6) any.push([s, i]); console.log(`\nany coin with $5M a day on Upbit, once a day, before ${SPLIT}: how often it falls behind`); show('any coin on Upbit', -1, any, split);
    console.log(`\nhow often each condition came up before ${SPLIT} and since, and how often one of the site's three was on at that moment`); const kn = site(); for (const k in C) { const e = collect(C[k][2]), a = e.filter(x => x[1] < split); console.log(k.padEnd(22), String(a.length).padStart(5), String(e.length - a.length).padStart(5), ' ', pc(e.filter(([s, i]) => kn[s][i]).length / e.length)); }
  }
  if (PARTS.includes('pick')) { console.log(`\n== ${Object.keys(C).length} conditions, before ${SPLIT} ==`); for (const k in C) show(k, C[k][1], collect(C[k][2], I0, split), split); }

  const NAMES = (process.env.NAMES || '').split(';').filter(Boolean);
  const later = Math.round((Date.UTC(2026, 0, 1) - T0) / H);
  if (PARTS.includes('confirm')) for (const k of NAMES) { console.log(`\n== tried once, ${SPLIT} to ${day(N - 1)}: ${k} ==`); const e = collect(C[k][2], split, N); show(k, C[k][1], e, N); show(k + ', 2025', C[k][1], e.filter(x => x[1] < later), N); show(k + ', 2026', C[k][1], e.filter(x => x[1] >= later), N); }
  if (PARTS.includes('control')) {   // the 24 hours on Binance against its 30 days before
    const R = syms.map((_, j) => { const b = sums(D.qv[j]), o = nan(); for (let i = I0; i < N; i++) o[i] = b(i, 24) / (b(i, 744, 24) / 30); return o; }), X5 = C['Upbit x5'][2], here = (s, i) => F[s] && F[s].u[i] >= 5e6, away = (s, i) => !(F[s] && F[s].u[i] >= 0);
    for (const [k, f] of [['Binance x5, on Upbit', (s, i) => here(s, i) && R[s][i] >= 5], ['Binance x5, not there', (s, i) => away(s, i) && R[s][i] >= 5], ['both x5', (s, i) => X5(s, i) && R[s][i] >= 5], ['only Upbit x5', (s, i) => X5(s, i) && R[s][i] < 5], ['only Binance x5', (s, i) => here(s, i) && R[s][i] >= 5 && !X5(s, i)]]) {
      console.log(`\n== control: ${k} ==`); const e = collect(f); show(`before ${SPLIT}`, -1, e.filter(x => x[1] < split), split); show(`since ${SPLIT}`, -1, e.filter(x => x[1] >= split), N); }
  }
  // the usual day on Upbit as the collector knows it: the average of the 30 whole days (UTC) that ended before yesterday
  const today = Int32Array.from({ length: N }, (_, i) => Math.floor((T0 + i * H - D0) / DAY)), base = m => { const c = new Float64Array(ND + 1); for (let d = 0; d < ND; d++) c[d + 1] = c[d] + m.day[d]; const f = Math.round((m.first - D0) / DAY); return i => { const b = today[i] - 1, a = b - 30; return a < 0 || a < f + 1 ? NaN : (c[b] - c[a]) / 30; }; };
  const B = {}; for (const j of S) B[j] = base(of[j].m);
  if (PARTS.includes('site')) {   // nothing is picked here: does the rush look the same with what the collector can ask for, whole days in one call instead of 744 hours?
    const live = (s, i) => { if (!F[s] || !(F[s].u[i] >= 5e6)) return false; const b = B[s](i); return b > 0 && F[s].u[i] * won[i] >= 5 * b; }, a = collect(C['Upbit x5'][2]), b = collect(live), near = (e, L) => L.some(([s, i]) => s === e[0] && Math.abs(i - e[1]) <= 24);
    console.log(`\n== the rush as the site can see it: ${a.length} times by the hours, ${b.length} times by whole days; ${pc(a.filter(e => near(e, b)).length / a.length)} of the first within a day of one of the second, ${pc(b.filter(e => near(e, a)).length / b.length)} the other way round ==`);
    show('by the hours', -1, a, N); show('by whole days', -1, b, N); show('whole days, until 2024', -1, b.filter(e => e[1] < split), split); show('whole days, since 2025', -1, b.filter(e => e[1] >= split), N);
    console.log('\n== how long after a listing on Upbit does it last? Bought (or shorted) so many hours after the first trade =='); for (const h of [1, 2, 3, 4, 6, 9, 12, 18, 24, 36, 48]) show(`listed ${h} h ago`, -1, collect(born(h)), N);
  }
  if (PARTS.includes('new')) {   // rule 4, and how it looks near the top of the 90-day range
    const kn = site(), k90 = (s, i) => { let hi = 0, lo = Infinity; for (let q = Math.max(0, i - 2159); q <= i; q++) { if (D.hi[s][q] > hi) hi = D.hi[s][q]; if (D.lo[s][q] < lo) lo = D.lo[s][q]; } return (D.px[s][i] - lo) / (hi - lo) >= 2 / 3; };
    for (const k of NAMES) { const e = collect(C[k][2]), f = (n, g) => show(`${k}: ${n}`, C[k][1], e.filter(g), N); console.log(`\n== ${k}, all years ==`); show(k, C[k][1], e, N); f('none of the three on', ([s, i]) => !kn[s][i]); f('one of them on', ([s, i]) => kn[s][i]); f('upper third', ([s, i]) => k90(s, i)); f('below', ([s, i]) => !k90(s, i)); }
    // the other half of rule 4: are the three right more often with it than without it, on coins that trade on Upbit?
    const three = events(false).any.filter(([s, i]) => F[s] && F[s].u[i] >= 0), se = g => g.z ? (g.hit - .5) / g.z : .5 / Math.sqrt(g.n);
    for (const k of NAMES) { console.log(`\n== the three with and without: ${k} ==`); const a = three.filter(e => C[k][2](...e)), b = three.filter(e => !C[k][2](...e)); show('with it', -1, a, N); show('without it', -1, b, N); for (const h of HZ) { const x = grade(a, -1, h)?.peer, y = grade(b, -1, h)?.peer; if (x && y) console.log(`${h}h against peers: ${pc(x.hit)} (${x.n}) with, ${pc(y.hit)} (${y.n}) without, ${((x.hit - y.hit) / Math.hypot(se(x), se(y))).toFixed(1)} standard errors apart`); } }
  }
  if (PARTS.includes('page')) {   // the numbers for the page: all conditions together, with what the collector knows of Upbit
    const isNew = m => !RENAMED.has(m.u) && m.first > D0 + 60 * DAY, seen = (s, i) => { if (!F[s]) return null; const { m } = of[s], u = F[s].u[i], b = B[s](i), k = i - m.born + 1; return { v: u, x: b > 0 ? u * won[i] / b : null, h: isNew(m) && k >= 1 && k <= 48 ? k : undefined }; };
    const ev = events(false, null, seen); report(ev); cost(ev);
  }
  for (const f of (process.env.THEN || '').split(',').filter(Boolean)) await (await import(f)).default({ T0, N, H, syms, D, HZ, list, grade, row, collect, known: site(), C, F });
}
