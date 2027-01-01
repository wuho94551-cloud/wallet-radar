// A month ahead: does anything that is called 매집 (gathering) or 고점 (top) tell how a coin does over the next 30 days?
//   TAKER=taker.bin SUPPLY=supply.bin HOLD=hold.bin ALSO=./long_test.mjs LG=pick SPLIT=2025-07-01 node research/backtest.mjs <hist.bin> none          LG=fresh NAMES='..;..' for the days kept back,
//   and for 2020 to 2022: TAKER=taker-old.bin ALSO=./long_test.mjs LG=fresh FROM_START=1 NAMES='..' node research/backtest.mjs <old.bin> none
//
// WRITTEN DOWN BEFORE THE FIRST RUN (2027-01-01). Why: everything so far was judged after 24 hours, 3 and 7 days, and nothing that is said to show 매집 held up there. But gathering is said to take weeks and to pay
// after weeks, and the one thing that did show slowly was a growing supply. So the same things are asked once more with a month of patience.
//
// 1. Once a day at 10:00 UTC, when yesterday's files are out, every coin of the month's list. Fourteen measures of its last 30 to 120 days.
//      From its price: `risen30` and `risen90`, the change over 30 and 90 days; `jump`, its largest rise within a day in the last 30; `high`, the price next to the highest of 90 days; `squeeze`, its average daily range of
//      30 days next to the 90 days before them.
//      From trading: `wakes`, what it trades a day over 7 days next to the 90 days before; `obv`, where on-balance volume stands between its lowest and highest of 90 days, less where the price stands between its own;
//      `bought`, net taker buying on Binance's spot market over 30 days as a part of what was traded there ($1M a day or more).
//      From futures: `funding`, the average rate of 30 days; `oi`, open interest in coins next to 30 days before; `levered`, open interest next to a usual day's trading; `crowd`, the long share of accounts over 7 days
//      less that of the 90 days before.
//      From elsewhere: `supply`, coins in circulation next to 90 days before; `held`, coins on the exchanges next to 30 days before (as in holdings_test.mjs).
// 2. Each day the tenth of the coins with the highest value and the tenth with the lowest, 28 ends in all. A coin whose value only ties with the first one outside is left out (seven digits are
//      compared; funding is the same for many coins on quiet days). At least 30 coins must have a value.
//      매집 would be: squeeze low, obv high, bought high, oi high, wakes high, funding low, held low, high low (fallen deep). 고점 would be: risen high, jump high, high high, funding high, crowd high, levered high, bought low,
//      obv low, held high. But which side an end falls on is left open, because people say both of many of them.
// 3. It counts whether the coin did better over the next 30 days than the middle of similar coins. For the five price measures these are the 20 whose daily range of 30 days is most like its own. For the others they are
//    the 12 most alike in that, in the change over 30 days and in the change over 7 days together, so that it is not the price that answers in their place. The middle of the whole list is shown next to it.
// 4. First January 2023 to May 2025, with the 30 days that follow them. An end goes on when the coins were ahead in at most 47% or at least 53% of the cases with |t| >= 2.24, on the same side in 2023, 2024 and 2025 and
//    on the same side against the whole list. t is the average of the days against whole stretches of 30 days, and each stretch may lean on the next, because their months overlap.
// 5. What goes on is looked at once on the days kept back: July 2025 to October 2026, and April 2020 to November 2022. It holds up when it is on the same side in both and, both together, with t >= 2.33. Where the early
//    years have no record (supply, held; open interest and the accounts begin in December 2021) the later days alone must do that. (The later months have been used for the same measures over at most 7 days, never for 30.)
// 6. What holds up may become a sign for the month on the site if the coins were on that side at least 55% of the time on the days kept back. Less than that is only told in a sentence. If nothing holds up, the page says
//    that waiting for a month does not help either. December 2026 is not in the table and stays closed.
//
// THE FIRST STRETCH (run 53093030164, counted twice with the same result): two of 28 ends go on. `oi high`, the coins whose open interest grew most in a month, were ahead of similar coins in 45.5% of the cases (t -3.1, the
//    whole list 42.6%), and `supply high`, the coins whose number grew most in three months, in 43.3% (t -2.9, 43.0%). Nothing that is called 매집 was ahead a month later: bought 49.5%, squeeze low 48.0%, held low 50.6%,
//    obv high 47.2%, wakes high 47.2%, funding low 47.3%, fallen deep 49.0%. What goes on is opened now, once: July 2025 to October 2026 for both, and 2022 for open interest.
//
// RESULT (run 53093168338, research/results/33, counted twice with the same result): `oi high` holds up. On the days kept back these coins were ahead of similar coins in 45.7% (July 2025 to October 2026, t -4.2) and 48.5%
//    (2022, t -1.1), together 46.9% of 823 days, t -3.9; against the whole list 43.1%. But 53 times out of 100 is less than the 55 that rule 6 asks, so it's told in a sentence and is no sign. `supply high` does not hold up:
//    46.8%, t -1.7, where 2.33 was asked; it's on the same side as before. So a month of patience does not bring out 매집 either, and open interest that piles up, which is often called that, is rather the opposite.
import fs from 'node:fs';

const PRICE = ['risen30', 'risen90', 'jump', 'high', 'squeeze'], AHEAD = 720, LEAST = +(process.env.LEAST || 30);   // LEAST: lower only to try the code on small made-up tables
const table = f => { const raw = fs.readFileSync(f), l = raw.readUInt32LE(0); return { raw, head: JSON.parse(raw.subarray(4, 4 + l)), at: 4 + l }; };

export function daily(ctx) {
  const { T0, N, H, D, syms, list, fill } = ctx, d0 = (24 - (T0 / H) % 24) % 24 + 10, ND = Math.floor((N - 1 - d0) / 24) + 1, hour = d => d0 + d * 24, nan = n => new Float64Array(n).fill(NaN);
  /* one row a day for each coin: the 24 h that end at 10:00 UTC, open interest and accounts as of 23:00 the evening before */
  const Y = syms.map((_, s) => {
    const o = { p: nan(ND), r: nan(ND), q: nan(ND), f: nan(ND), oi: nan(ND), ls: nan(ND), hi: nan(ND) };
    for (let d = 1; d < ND; d++) {
      const i = hour(d); if (!(fill[s][i] > 0)) continue; o.p[d] = fill[s][i]; let hi = 0, lo = Infinity, q = 0, n = 0, f = 0, k = 0;
      for (let j = i - 23; j <= i; j++) { const v = D.qv[s][j], u = D.fund[s][j]; if (v === v && D.hi[s][j] > 0 && D.lo[s][j] > 0) { n++; q += v; hi = Math.max(hi, D.hi[s][j]); lo = Math.min(lo, D.lo[s][j]); } if (u === u) { k++; f += u; } }
      if (n >= 20) { o.q[d] = q; o.r[d] = Math.log(hi / lo); o.hi[d] = hi; } if (k >= 20) o.f[d] = f / k; if (D.oi[s][i - 11] > 0) o.oi[d] = D.oi[s][i - 11]; const g = D.gl[s][i - 11]; if (g > 0) o.ls[d] = g / (1 + g);
    }
    o.obv = new Float64Array(ND); for (let d = 1; d < ND; d++) o.obv[d] = o.obv[d - 1] + (Math.sign(o.p[d] - o.p[d - 1]) * o.q[d] || 0); return o;
  });
  if (process.env.TAKER) { const { raw, head, at } = table(process.env.TAKER), K = head.cols.length; if (head.T0 !== T0 || head.N !== N) throw new Error('the spot table has other hours than the price table'); head.m.forEach(({ j }, n) => { const c = k => { const b = raw.subarray(at + (n * K + k) * N * 4, at + (n * K + k + 1) * N * 4); return new Float32Array(new Uint8Array(b).buffer); }, qv = c(head.cols.indexOf('qv')), tb = c(head.cols.indexOf('tb')), o = Y[j]; o.sq = nan(ND); o.sn = nan(ND); for (let d = 1; d < ND; d++) { let q = 0, b = 0, k = 0; for (let i = hour(d) - 23; i <= hour(d); i++) if (qv[i] === qv[i] && tb[i] === tb[i]) { k++; q += qv[i]; b += tb[i]; } if (k >= 20) { o.sq[d] = q; o.sn[d] = 2 * b - q; } } }); }
  const sums = {}, cum = (s, k) => (sums[k] ??= [])[s] ??= (() => { const a = Y[s][k], c = new Float64Array(ND + 1), n = new Int32Array(ND + 1); for (let d = 0; d < ND; d++) { const ok = a && a[d] === a[d]; c[d + 1] = c[d] + (ok ? a[d] : 0); n[d + 1] = n[d] + ok; } return [c, n]; })();
  const avg = (s, k, d, n, least) => { if (d + 1 < n) return NaN; const [c, m] = cum(s, k), q = m[d + 1] - m[d + 1 - n]; return q >= least ? (c[d + 1] - c[d + 1 - n]) / q : NaN; }, chg = (s, d, n) => d >= n ? Y[s].p[d] / Y[s].p[d - n] - 1 : NaN;
  const span = (a, d, n, least) => { let lo = Infinity, hi = -Infinity, k = 0; for (let e = Math.max(0, d - n + 1); e <= d; e++) if (a[e] === a[e]) { k++; lo = Math.min(lo, a[e]); hi = Math.max(hi, a[e]); } return k >= least ? [lo, hi] : [NaN, NaN]; }, place = (a, d, n, least) => { const [lo, hi] = span(a, d, n, least); return (a[d] - lo) / (hi - lo); };
  const wide = (s, d) => avg(s, 'r', d, 30, 27);
  /* coins in circulation, and on the exchanges: the last day that was known */
  const slow = {};
  if (process.env.SUPPLY) { const { raw, head: { D0, ND: n, coins }, at } = table(process.env.SUPPLY), h0 = Math.round(D0 * 24 - T0 / H); slow.supply = {}; coins.forEach((c, k) => { const a = new Float32Array(new Uint8Array(raw.subarray(at + k * n * 4, at + (k + 1) * n * 4)).buffer); slow.supply[c.j] = d => { const e = Math.floor((hour(d) - h0 - 2) / 24) - 1; return e >= 90 && e < n && a[e - 90] > 0 && a[e] > 0 ? a[e] / a[e - 90] - 1 : NaN; }; }); }
  if (process.env.HOLD) {   // as in holdings_test.mjs: cells that are there on both days, without the days on which a list of wallets changed
    const { raw, head: { D0, ND: n, when, cells }, at } = table(process.env.HOLD), h0 = Math.round(D0 * 24 - T0 / H); slow.held = {}; cells.forEach((c, k) => { c.a = new Float32Array(new Uint8Array(raw.subarray(at + k * n * 4, at + (k + 1) * n * 4)).buffer); });
    const jump = new Map(); for (const key of [c => c.e + '|' + c.chain, c => c.e]) { const G = new Map(); for (const c of cells) { const k = key(c); (G.get(k) ?? G.set(k, []).get(k)).push(c); } for (const l of G.values()) { if (l.length < 8) continue; for (let d = 1; d < n; d++) { let x = 0, m = 0; for (const c of l) { const r = c.a[d] / c.a[d - 1]; if (r !== r) continue; x++; m += r > 1.2 || r < .8; } if (x >= 8 && m / x >= 1 / 3) for (const c of l) (jump.get(c) ?? jump.set(c, new Set()).get(c)).add(d); } } }
    for (const c of cells) { const cut = c.cut = new Int16Array(n).fill(-1), J = jump.get(c); let last = NaN, t = -99, was = null, k = -1; for (let d = 0; d < n; d++) { const v = c.a[d]; if (v === v) { if (!(d - t <= 7)) k = d; else if (J?.has(d)) k = d; else if (v < last * .5) { was = [last, d]; k = d; } else if (was && d - was[1] <= 10 && v > last * 1.25 && Math.abs(v / was[0] - 1) < .1) { k = d; was = null; } last = v; t = d; } cut[d] = k; } }
    const of = new Map(); for (const c of cells) (of.get(c.j) ?? of.set(c.j, []).get(c.j)).push(c); const T = Array.from({ length: n }, (_, d) => { let m = 0; for (const w of when) if (w && w[d] > m) m = w[d]; return h0 + d * 24 + m + 2; }), known = new Int32Array(ND).fill(-1); { let e = -1; for (let d = 0; d < ND; d++) { while (e + 1 < n && T[e + 1] <= hour(d)) e++; known[d] = e; } }
    for (const [j, C] of of) slow.held[j] = d => { const e = known[d]; if (e < 30) return NaN; const i = h0 + e * 24, px = i >= 0 && i < N ? D.px[j][i] : NaN; let all = 0, a = 0, b = 0; for (const c of C) { const y = c.a[e], x = c.a[e - 30]; if (y > 0) all += y; if (x > 0 && y > 0 && c.cut[e] <= e - 30) { a += x; b += y; } } return a * px >= 2e6 && b >= all * .5 ? b / a - 1 : NaN; };
  }
  const X = {
    risen30: (s, d) => chg(s, d, 30), risen90: (s, d) => chg(s, d, 90),
    jump: (s, d) => { let m = -Infinity; for (let k = 0; k < 30; k++) { const v = chg(s, d - k, 1); if (v !== v) return NaN; m = Math.max(m, v); } return m; },
    high: (s, d) => Y[s].p[d] / span(Y[s].hi, d, 90, 85)[1], squeeze: (s, d) => wide(s, d) / avg(s, 'r', d - 30, 90, 80),
    wakes: (s, d) => avg(s, 'q', d, 7, 6) / avg(s, 'q', d - 7, 90, 80), obv: (s, d) => avg(s, 'q', d, 90, 85) > 0 ? place(Y[s].obv, d, 90, 85) - place(Y[s].p, d, 90, 85) : NaN,
    bought: (s, d) => avg(s, 'sq', d, 30, 27) >= 1e6 ? avg(s, 'sn', d, 30, 27) / avg(s, 'sq', d, 30, 27) : NaN, funding: (s, d) => avg(s, 'f', d, 30, 27),
    oi: (s, d) => d >= 30 ? Y[s].oi[d] / Y[s].oi[d - 30] - 1 : NaN, levered: (s, d) => Y[s].oi[d] * Y[s].p[d] / avg(s, 'q', d, 30, 27), crowd: (s, d) => avg(s, 'ls', d, 7, 5) - avg(s, 'ls', d - 7, 90, 80),
    supply: (s, d) => slow.supply?.[s]?.(d) ?? NaN, held: (s, d) => slow.held?.[s]?.(d) ?? NaN,
  };
  if (process.env.ORACLE) X.oracle = (s, d) => fill[s][hour(d) + AHEAD] / fill[s][hour(d)];   // only to see which way round it is
  /* the coins of a day and, for each, its similar ones */
  const ranks = v => { const o = v.map((x, j) => [x, j]).sort((a, b) => a[0] - b[0]), r = new Float64Array(v.length); for (let a = 0; a < o.length;) { let b = a; while (b + 1 < o.length && o[b + 1][0] === o[a][0]) b++; for (let k = a; k <= b; k++) r[o[k][1]] = (a + b) / 2; a = b + 1; } return r; };
  const day = d => {
    const L = list[hour(d)].filter(s => [wide(s, d), chg(s, d, 30), chg(s, d, 7)].every(Number.isFinite)), n = L.length; if (n < 30) return null; const R = [wide, (s, e) => chg(s, e, 30), (s, e) => chg(s, e, 7)].map(f => ranks(L.map(s => f(s, d)))), o = L.map((_, k) => k).sort((a, b) => wide(L[a], d) - wide(L[b], d) || a - b), pos = []; o.forEach((k, q) => { pos[k] = q; });
    return { L, peers: k => { const a = Math.max(0, Math.min(pos[k] - 10, n - 21)); return o.slice(a, a + 21).filter(x => x !== k); }, twins: k => L.map((_, x) => [x, (R[0][x] - R[0][k]) ** 2 + (R[1][x] - R[1][k]) ** 2 + (R[2][x] - R[2][k]) ** 2]).filter(v => v[0] !== k).sort((a, b) => a[1] - b[1] || a[0] - b[0]).slice(0, 12).map(v => v[0]) };
  };
  return { Y, X, ND, hour, day };
}

export default function (ctx) {
  const { T0, N, H, fill, median, split, I0 } = ctx, PART = process.env.LG || 'pick', { X, ND, hour, day } = daily(ctx), date = d => new Date(T0 + hour(d) * H).toISOString().slice(0, 10), pc = v => (v * 100).toFixed(1) + '%', sg = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '%';
  const [a, b] = PART === 'pick' ? [I0, split] : process.env.FROM_START ? [I0, N] : [split, N], days = []; for (let d = 0; d < ND; d++) if (hour(d) >= a && hour(d) + AHEAD < b) days.push(d);
  const names = Object.keys(X), only = (process.env.NAMES || '').split(';').filter(Boolean), E = {}; let coins = 0;
  for (const m of names) for (const e of ['high', 'low']) if (PART === 'pick' || only.includes(`${m} ${e}`) || m === 'oracle') E[`${m} ${e}`] = { m, e, days: [], hit: [], all: [], gap: [], down: 0, odown: 0, n: 0 };
  for (const d of days) {
    const g = day(d); if (!g) continue; const { L } = g, i = hour(d), F = L.map(s => fill[s][i + AHEAD] / fill[s][i] - 1), P = [], W = []; coins += L.length;
    for (const m of names) {
      const on = ['high', 'low'].filter(e => E[`${m} ${e}`]); if (!on.length) continue; const V = []; L.forEach((s, k) => { const v = +X[m](s, d).toPrecision(7); if (Number.isFinite(v)) V.push([v, k]); }); if (V.length < LEAST) continue; V.sort((x, y) => x[0] - y[0]); const c = Math.round(V.length / 10);
      for (const e of on) {
        const edge = e === 'high' ? V[V.length - 1 - c][0] : V[c][0], S = (e === 'high' ? V.filter(v => v[0] > edge) : V.filter(v => v[0] < edge)).map(v => v[1]); if (!S.length) continue; const o = E[`${m} ${e}`]; let h = 0, l = 0;
        for (const k of S) { const q = PRICE.includes(m) ? P[k] ??= g.peers(k).map(x => F[x]) : W[k] ??= g.twins(k).map(x => F[x]), x = median(q), y = median(F.filter((_, z) => z !== k)); h += F[k] > x ? 1 : F[k] < x ? 0 : .5; l += F[k] > y ? 1 : F[k] < y ? 0 : .5; o.gap.push(F[k] - x); o.down += F[k] < 0; o.odown += q.filter(v => v < 0).length / q.length; }
        o.days.push(d); o.hit.push(h / S.length); o.all.push(l / S.length); o.n += S.length;
      }
    }
  }
  const mean = v => v.reduce((x, y) => x + y, 0) / v.length;
  // the average of the days and its t: stretches of 30 days, each with its neighbour
  const stat = (hit, at) => { const m = mean(hit), B = new Map(); hit.forEach((x, k) => { const q = Math.floor(hour(at[k]) / AHEAD); B.set(q, (B.get(q) || 0) + x - m); }); let u = 0, w = 0; for (const [q, x] of B) { u += x * x; w += x * (B.get(q + 1) || 0); } const v = Math.max(u, u + w); return { m, t: (m - .5) / (Math.sqrt(v) / hit.length), v, b: B.size }; };
  console.log(`\n== ${PART}: ${days.length} days from ${date(days[0])} to ${date(days.at(-1))}, judged 30 days later, ${(coins / days.length).toFixed(0)} coins a day ==`); const go = [];
  for (const [k, o] of Object.entries(E)) {
    if (!o.hit.length) { console.log(`${k.padEnd(13)} nothing`); continue; } const s = stat(o.hit, o.days), l = stat(o.all, o.days), by = {}; o.days.forEach((d, q) => { (by[date(d).slice(0, 4)] ??= []).push(o.hit[q]); }); const Yr = Object.entries(by).map(([y, v]) => [y, mean(v)]), side = Math.sign(s.m - .5), same = Yr.every(v => Math.sign(v[1] - .5) === side) && Math.sign(l.m - .5) === side, yes = same && Math.abs(s.m - .5) >= .03 && Math.abs(s.t) >= 2.24;
    console.log(`${k.padEnd(13)} days=${String(o.hit.length).padStart(4)} n=${String(o.n).padStart(6)} | ahead of similar coins ${pc(s.m)} t ${s.t.toFixed(1).padStart(4)} | of the whole list ${pc(l.m)} t ${l.t.toFixed(1).padStart(4)} | the middle case ${sg(median(o.gap))} | lower itself ${pc(o.down / o.n)}, similar coins ${pc(o.odown / o.n)} | ${Yr.map(([y, v]) => `${y.slice(2)}: ${(v * 100).toFixed(0)}`).join(' ')} | sum ${(s.m * o.hit.length).toFixed(3)} var ${s.v.toFixed(4)}${PART === 'pick' && yes && o.m !== 'oracle' ? ' | GOES ON' : ''}`); if (yes && o.m !== 'oracle') go.push(k);
  }
  if (PART === 'pick') console.log('goes on: ' + (go.join(';') || 'nothing'));
}
