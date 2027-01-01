// Does buying on the spot market while the price stands still tell of 매집? And does a rise without spot buyers tell of a top?
//   TAKER=<taker.bin> ALSO=./taker_test.mjs TK=check,pick SPLIT=2025-07-01 node research/backtest.mjs <hist.bin> none        (from taker_fetch.mjs and fetch.mjs)
//
// WRITTEN DOWN BEFORE THE FIRST GRADING (2027-01-01). Only the record itself had been looked at (part check), never next to what the price did afterwards.
//
// 1. Measured on Binance's spot market, per coin with at least $1M of spot trading a day: net buying, which is what takers bought minus what they sold, as a share of
//    all that was traded in 3, 7 or 30 days, minus the same share over the 90 days before (coins differ for good, most are sold into all the time). Also how much of
//    all trading is spot, the size of an average trade, both against the 90 days before, and the same net buying on the futures market.
// 2. What should tell of 매집 says "better than its twins" (the 12 listed coins closest in volatility, 24 h return and 7 day return, so a coin that stands still is
//    held against others that stand still) and is judged after 7 days, like 매집 on the site:
//      bought, flat     net buying over 3 / 7 / 30 days above the usual while the price moved no more than 3 / 5 / 10%
//      bought 90d       takers bought more than they sold over 90 days, the way CryptoQuant's "Spot Taker CVD" is read, whatever the price did
//      bought, falling  the same over 7 days while the price fell by 10% or more
//      sold, holds      the other way round: sold into for 7 days, but the price does not fall (somebody takes it all with resting orders)
//      more than futures  net buying on spot above that on futures over 7 days, flat
//      spot share up    more of the trading than usual is spot, flat
//      bigger trades    the average trade is larger than usual with net buying, flat
//      매집봉           a candle with a long wick: within 24 h up by 10% or more and back to within 3% of where it began, on three times the usual spot volume
//      OBV              on-balance volume of spot at its highest of 90 days while the price is in the lower half of its range
//    What should tell of a top says "worse than its twins" and is judged after 3 days, like 고점 on the site:
//      high, sold       upper third of the 90-day range, up 5% or more in 7 days, sold into on spot
//      up without spot  up 10% or more in 3 days while less of the trading than usual is spot
//      up on futures    up 10% or more in 3 days with more net buying on futures than on spot
// 3. Every condition has three thresholds, set from the spread of the measurement alone (part check): about the top 10, 4 and 1.5% of the coins that could show it;
//    for 매집봉 a rise of 10, 12 and 15%, for OBV 90, 95 and 100% of the 90 days. They were written in below before anything was graded.
//    A signal counts when it is new (not on for 24 h). Compared from 2023-01 to 2025-06 only. From each family the threshold with the highest z against its twins at
//    its horizon goes on, if that z is at least 1, it came up at least 50 times, it is right more than half of the time after 24 h, 3 days and 7 days against twins
//    and against the 20 coins of similar volatility, and so are the thresholds next to it at its horizon.
// 4. What goes on, the five with the highest z at most, is tried once on 2025-07 to 2026-11. A condition holds up when it is right against its twins at its horizon
//    with z >= 2.33 (0.05 / 5, one-sided), more than half of the time at the two other horizons too, and more than half of the time both before and after 2026-04-01.
// 5. It goes on the site only if over all years it is right at least 53% of the time against the coins of similar volatility with z >= 2, the "worse" ones while none
//    of 급등, 개인 몰림, 숏 쏠림 and 업비트 급증 is on, and if counting it again with other code gives the same numbers.
// 6. If nothing holds up, no signal comes of it and the record goes on the page with the others that failed. December 2026 is not in the table and stays closed.
//
// PICKED (2027-01-01, after the months until June 2025 had been graded and before the later ones were opened)
//   Nothing that is called 매집 on a chart goes on. After 7 days the coins were ahead of their twins 48 to 51 times in 100: net buying on spot over 3, 7 or 30 days with a
//   flat price, CryptoQuant's 90 days (46), sold into but holding (48), more spot than usual (46 to 48), larger trades (51), 매집봉 (47 to 49, and against the whole list
//   only 42 to 45), OBV at its high with a low price (48 to 49). Most are a little under one half, none is above it with z 1 at every horizon.
//   Of the tops two go on by rule 3: `up without spot 3d 1.3` (right 53.6% of 1,717 times against twins, z 2.8) and `high, sold 7d 0.03` (52.3% of 631, z 1.0). Both are weak.
//   What stays behind is counted over all years for the page (SHOW), nothing can come back from that.
//
// RESULT (2027-01-01): one of the two held up. A rise without spot buyers (`up without spot 3d 1.3`: up 10% or more in 3 days while spot had at most 1/1.3 = 77% of its usual part
//   of the trading) was followed by falling behind: right against its twins 55.4% of 775 times after 3 days (z 3.0), 55.2% after 24 h, 55.9% after 7 days, 55.5% until March 2026
//   and 55.2% since. `high, sold 7d 0.03` did not (47.8% of 276). Over all years the first one is right 55.2% of 2,515 times against the coins of similar volatility (z 4.6)
//   and 56.8% against the whole list. On average nothing is gained by it (0.4%, t 1.4): like the other signals it says "do not buy this now", not "go short".
//   Counted again by taker_recount.py: 68 of 72 lines the same, four differ by one case that has another twin. Whether the site can use it: taker_site.mjs.
import fs from 'node:fs';

const B = 2160, pc = (v, d = 1) => (v * 100).toFixed(d) + '%';
export function measure({ T0, N, D, fill, ratio }) {
  const fd = fs.openSync(process.env.TAKER), rd = (n, at) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; }, hl = rd(4, 0).readUInt32LE(0), head = JSON.parse(rd(hl, 4)), K = head.cols.length; if (head.T0 !== T0 || head.N !== N) throw new Error('the spot table has other hours than the price table');
  const M = {};
  /* running sums: traded dollars, net taker buying, trades and hours there, on spot; traded dollars and net taker buying on futures */
  const cum = f => { const o = new Float64Array(N + 1); for (let i = 0; i < N; i++) { const v = f(i); o[i + 1] = o[i] + (v === v ? v : 0); } return o; };
  head.m.forEach(({ j }, n) => { const [px, qv, tb, cnt] = head.cols.map((_, c) => { const b = rd(N * 4, 4 + hl + (n * K + c) * N * 4); return new Float32Array(b.buffer, b.byteOffset, N); }); M[j] = { px, q: cum(i => qv[i]), n: cum(i => 2 * tb[i] - qv[i]), c: cum(i => cnt[i]), k: cum(i => qv[i] >= 0 ? 1 : NaN), Q: cum(i => D.qv[j][i]), F: cum(i => 2 * D.tb[j][i] - D.qv[j][i]), h: cum(i => D.qv[j][i] >= 0 && D.tb[j][i] >= 0 ? 1 : NaN),
    a: cum(i => D.qv[j][i] >= 0 ? qv[i] : NaN), b: cum(i => qv[i] >= 0 ? D.qv[j][i] : NaN), e: cum(i => D.qv[j][i] >= 0 && qv[i] >= 0 ? 1 : NaN) }; });   // a, b, e: only the hours that both markets have, for the share of spot
  const win = (c, i, n) => c[i + 1] - c[i + 1 - n];
  // share a/b over the last n hours against the 90 days before them. how: 0 the difference, 1 how many times
  const over = (a, b, k, how) => (s, i, n) => { const m = M[s]; if (!m || i + 1 - n - B < 0 || win(m[k], i, n) < n * .9 || win(m[k], i - n, B) < B / 3) return NaN; const x = win(m[a], i, n) / win(m[b], i, n), y = win(m[a], i - n, B) / win(m[b], i - n, B); return how ? x / y : x - y; };
  const xS = over('n', 'q', 'k', 0), xF = over('F', 'Q', 'h', 0), T = over('q', 'c', 'k', 1), net = (s, i, n) => { const m = M[s]; return m && i + 1 >= n && win(m.k, i, n) >= n * .9 ? win(m.n, i, n) / win(m.q, i, n) : NaN; };
  const part = (m, i, n) => { const a = win(m.a, i, n), b = win(m.b, i, n); return a / (a + b); }, rS = (s, i, n) => { const m = M[s]; return !m || i + 1 - n - B < 0 || win(m.e, i, n) < n * .9 || win(m.e, i - n, B) < B / 3 ? NaN : part(m, i, n) / part(m, i - n, B); };
  const ok = (s, i) => { const m = M[s]; return !!m && i >= 720 && win(m.q, i, 720) >= 30e6 && win(m.k, i, 720) >= 648; }, flat = (n, x) => (s, i) => Math.abs(ratio(fill[s], i, n)) <= x;
  const rush = (s, i) => { const m = M[s]; return i >= 744 ? win(m.q, i, 24) / (win(m.q, i - 24, 720) / 30) : NaN; }, wick = (s, i) => { let h = 0; for (let k = i - 23; k <= i; k++) if (D.hi[s][k] > h) h = D.hi[s][k]; return h / fill[s][i - 24] - 1; };
  // on-balance volume, day by day back from this hour: added when the coin closed the day higher, taken off when lower. Which share of the 90 days stood no higher than today
  const obv = (s, i) => { const m = M[s], p = m.px; if (i < B + 24) return NaN; let o = 0, c = 1, k = 1; for (let d = 0; d < 89; d++) { const a = p[i - d * 24], b = p[i - d * 24 - 24]; if (!(a > 0 && b > 0)) continue; o -= Math.sign(a - b) * win(m.q, i - d * 24, 24); k++; c += o <= 0; } return k >= 60 ? c / k : NaN; };
  return { head, M, win, xS, xF, T, net, part, rS, ok, flat, rush, wick, obv };
}

export default async function (ctx) {
  const { T0, N, H, HZ, syms, D, list, grade, row, collect, FX, median, ratio, fill, split, SPLIT, I0 } = ctx, PARTS = (process.env.TK || 'check').split(','), { head, M, win, xS, xF, T, net, part, rS, ok, flat, rush, wick, obv } = measure(ctx);
  const low = (s, i) => FX.loc90(s, i) <= .5, high = (s, i) => FX.loc90(s, i) >= 2 / 3, up = (n, x) => (s, i) => ratio(fill[s], i, n) >= x;
  // [family, direction, judged after, what has to be so, what is measured (more is stronger), thresholds]
  const A = [
    ['bought 3d, flat', 1, 168, flat(72, .03), (s, i) => xS(s, i, 72)], ['bought 7d, flat', 1, 168, flat(168, .05), (s, i) => xS(s, i, 168)], ['bought 30d, flat', 1, 168, flat(720, .1), (s, i) => xS(s, i, 720)],
    ['bought 90d', 1, 168, () => true, (s, i) => net(s, i, B)], ['bought 7d, falling', 1, 168, (s, i) => ratio(fill[s], i, 168) <= -.1, (s, i) => xS(s, i, 168)], ['sold 7d, holds', 1, 168, flat(168, .05), (s, i) => -xS(s, i, 168)],
    ['more than futures 7d', 1, 168, flat(168, .05), (s, i) => xS(s, i, 168) - xF(s, i, 168)], ['spot share up 7d', 1, 168, flat(168, .05), (s, i) => rS(s, i, 168)], ['bigger trades 7d', 1, 168, (s, i) => flat(168, .05)(s, i) && xS(s, i, 168) > 0, (s, i) => T(s, i, 168)],
    ['매집봉', 1, 168, (s, i) => flat(24, .03)(s, i) && rush(s, i) >= 3, wick], ['OBV high, price low', 1, 168, low, obv],
    ['high, sold 7d', -1, 72, (s, i) => high(s, i) && up(168, .05)(s, i), (s, i) => -xS(s, i, 168)], ['up without spot 3d', -1, 72, up(72, .1), (s, i) => 1 / rS(s, i, 72)], ['up on futures 3d', -1, 72, up(72, .1), (s, i) => xF(s, i, 72) - xS(s, i, 72)]];
  // the top 10, 4 and 1.5% of the coin days before July 2025, rounded
  const X = { 'bought 3d, flat': [.04, .06, .09], 'bought 7d, flat': [.03, .045, .065], 'bought 30d, flat': [.02, .03, .045], 'bought 90d': [0, .01, .02], 'bought 7d, falling': [.02, .035, .05], 'sold 7d, holds': [.04, .06, .08], 'more than futures 7d': [.035, .05, .07], 'spot share up 7d': [1.4, 1.6, 1.9],
    'bigger trades 7d': [1.2, 1.35, 1.5], '매집봉': [.1, .12, .15], 'OBV high, price low': [.9, .95, 1], 'high, sold 7d': [.015, .03, .045], 'up without spot 3d': [1.3, 1.6, 1.9], 'up on futures 3d': [.03, .045, .065] };
  const C = {}; for (const [f, dir, h, when, what] of A) { const xs = X[f] || []; xs.forEach((x, k) => { C[`${f} ${x}`] = [f, dir, (s, i) => ok(s, i) && when(s, i) && what(s, i) >= x, [xs[k - 1], xs[k + 1]].filter(v => v != null).map(y => `${f} ${y}`), h]; }); }

  if (PARTS.includes('check')) {   // the record only, nothing of what the price did afterwards
    console.log(`\n== check: ${head.m.length} coins have a spot pair ==`); const by = {};
    for (let i = Math.ceil(I0 / 24) * 24 + 12; i < N; i += 24) { const y = new Date(T0 + i * H).getUTCFullYear(), o = by[y] ??= { d: 0, l: 0, p: 0, u: 0, a: [], b: [] }; o.d++; for (const s of list[i]) { o.l++; o.p += !!M[s]; if (!ok(s, i)) continue; o.u++; o.a.push(net(s, i, 168)); o.b.push(part(M[s], i, 168)); } }
    for (const [y, o] of Object.entries(by)) console.log(`${y}: on the list ${(o.l / o.d).toFixed(0)} coins a day, ${(o.p / o.d).toFixed(0)} with a pair, ${(o.u / o.d).toFixed(0)} with $1M a day or more | net buying over 7 days, the middle ${pc(median(o.a.filter(v => v === v)))} | spot's share of the trading, the middle ${pc(median(o.b.filter(v => v === v)))}`);
    // do the hours fit together? Net buying goes with the price of the same hour, not with the one before or after
    const cor = (x, y) => { let n = 0, a = 0, b = 0, c = 0, d = 0, e = 0; for (let k = 0; k < x.length; k++) { const u = x[k], v = y[k]; if (u !== u || v !== v) continue; n++; a += u; b += v; c += u * u; d += v * v; e += u * v; } return (e / n - a / n * b / n) / Math.sqrt((c / n - (a / n) ** 2) * (d / n - (b / n) ** 2)); }, R = { '-1': [], 0: [], 1: [] }, G = { '-1': [], 0: [], 1: [] };
    for (const j of Object.keys(M).slice(0, 150)) { const m = M[j], x = [], y = { '-1': [], 0: [], 1: [] }, z = { '-1': [], 0: [], 1: [] }; for (let i = I0; i < N - 2; i += 3) { if (!(win(m.k, i, 1) > 0)) continue; const v = win(m.n, i, 1) / win(m.q, i, 1); x.push(v); for (const k of [-1, 0, 1]) { const r = ratio(D.px[j], i + k, 1); y[k].push(Math.abs(r) < .2 ? r : NaN); z[k].push(win(m.F, i + k, 1) / win(m.Q, i + k, 1)); } } if (x.length > 2000) for (const k of [-1, 0, 1]) { R[k].push(cor(x, y[k])); G[k].push(cor(x, z[k])); } }
    console.log(`net buying of an hour on spot against the futures price of the hour before, the same and the next: ${[-1, 0, 1].map(k => median(R[k]).toFixed(2)).join(' / ')}; against net buying on futures: ${[-1, 0, 1].map(k => median(G[k]).toFixed(2)).join(' / ')}`);
    console.log(`\nhow each measurement is spread among the coins that could show it, once a day, before ${SPLIT}`);
    for (const [f, , , when, what] of A) { const v = []; let n = 0; for (let i = Math.ceil(I0 / 24) * 24 + 12; i < split; i += 24) for (const s of list[i]) if (ok(s, i) && when(s, i)) { n++; const x = what(s, i); if (x === x && Number.isFinite(x)) v.push(x); } v.sort((a, b) => a - b); const q = p => v[Math.min(v.length - 1, Math.floor(p * v.length))]; console.log(`${f.padEnd(22)} ${String(n).padStart(6)} coin days, ${String(v.length).padStart(6)} measured | ${[.5, .75, .9, .95, .96, .975, .985, .99, .995].map(p => `${p * 100}%: ${q(p)?.toFixed(3)}`).join('  ')}`); }
    if (Object.keys(C).length) { console.log(`\nhow often each condition came up before ${SPLIT} and since`); for (const k in C) { const e = collect(C[k][2]), a = e.filter(x => x[1] < split); console.log(`${k.padEnd(30)} ${String(a.length).padStart(5)} ${String(e.length - a.length).padStart(5)}`); } }
  }
  const show = (name, dir, ev, b) => { const o = {}; for (const h of HZ) { o[h] = grade(ev.filter(e => e[1] + h < b), dir, h); console.log(row(name, h, o[h])); } return o; }, NAMES = (process.env.NAMES || '').split(';').filter(Boolean);
  if (PARTS.includes('events')) for (const k of NAMES) console.log(k + ': ' + collect(C[k][2]).slice(0, 400).map(([s, i]) => `${syms[s]} ${new Date(T0 + i * H).toISOString().slice(0, 13)}`).join(', '));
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
  if (PARTS.includes('all')) { console.log('\n== all years, for the page =='); for (const k of (process.env.SHOW || '').split(';').filter(Boolean)) show(k, C[k][1], collect(C[k][2]), N); }
}
