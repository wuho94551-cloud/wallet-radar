// 숏 쏠림 on coins that are not on Hyperliquid, with Binance's own funding, worked out from its public archive a day late.
//   the environment of late.yml with the table of venue_cut.mjs (fund: KuCoin's, fundB: Binance's) and LAST=./late_test.mjs: node research/backtest.mjs kc.bin none
//
// WRITTEN DOWN BEFORE ANY OF IT WAS COUNTED (2027-01-01, 22:10 in Seoul)
//
// Why. With KuCoin's funding 숏 쏠림 holds on these coins (56.2% of 2,680, venue_test.mjs), but it is right clearly less often than with Binance's (60.6% of 1,797, 4.3 standard errors), and where only KuCoin's says it, it is next to nothing (52.2% of
// 1,429). Binance's futures do not answer GitHub's machines. Its public archive does, and has the premium from which the funding is made for every single day, out between 08:40 and 11:10 UTC of the day after (late_probe.mjs).
//
// 1. Counted as in fund_strength_test.mjs: the coins of the list that were not on Hyperliquid at that hour, April 2023 to November 2026. Right is behind the middle of the whole list after 3 days.
// 2. The condition "late": the average funding of the 72 hours until midnight UTC, of the last day that is out by then (yesterday from 12:00 UTC on, the day before until then), is -20% a year or less, there was $5M of open interest at that
//    midnight, and the price of now is within 5% of that of 72 hours ago. For the past the funding is the one that was paid.
// 3. It is shown on the coins whose price the collector can read today (a pair on Binance's spot market, or a market on Upbit or Bithumb) if it is right there more than half of the time with z >= 2 against the list and with z >= 2 against the 20
//    coins most like it, more than half both before July 2025 and since, with 200 cases or more.
// 4. It is shown on the coins whose price only KuCoin would tell if rule 3 is met and it is right there more than half of the time with z >= 1.64 and 100 cases or more. 급등 is shown there whatever comes out here (59.6%, results/42), 개인 몰림 is not.
// 5. The funding has to be the right one. late_same.mjs works it out for November 2026 and holds it against the payments. It will do if both give the same answer (-20% or less, or not) on 95% of the days of coins, and if each of them also says it
//    on 80% of the days on which the other one does.
// 6. If rule 3 or 5 fails, KuCoin's funding is what is left, with both numbers told, as venue_test.mjs has it.
// 7. Only told, nothing follows from it: how much is lost by the day, by year, by strength, where KuCoin's funding of now says it too and where it does not, and how it goes when it has been on for a day.
// 8. Everything is counted again with other code.
//
// RESULT (run 53141838869, results/46; late_recount.py finds the same cases and shares). Rule 3: shown where the price can be read: 59.2% of 1,562 (z 6.0), against the 20 coins most like it 55.0% (z 3.6), 59.6% before July 2025 and 58.7% since. Rule 4: shown,
//   barely, where only KuCoin would tell the price: 55.3% of 244 (z 1.7), the 20 most alike 52.5%; but 16 of 100 of those were 20% higher after 3 days, and a short lost 1.9% there after funding. Rule 5: the first way to work the funding out (5 minutes, the middle
//   of open, high, low and close) fails: the same answer on 95.8% of the days, but only 67.7% of what it finds was paid, because the lows reach further down than the highs reach up. Every minute and the middle of its first and last value fits November 2026 best, and
//   on October and September, which had no part in choosing it, the answer is the same on 99.5% and 99.7% of 6,131 and 5,847 days of coins, with 95.8 and 97.1% of the paid ones found and 96.8 and 97.4% of the found ones paid (late_same.mjs, run 53142447731): met.
//   What is lost by the day: 2.0 points (2.3 standard errors). When it is no longer so at once it was worth nothing more (51.1% of 268). Still on after a day 58.3%, after two 56.3%. What the page says with it is counted in late_site.mjs.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { read as readBithumb } from './bithumb_test.mjs';

export default function (ctx) {
  const { T0, N, H, HZ, syms, D, list, ret, mid, grade, row, collect, seen, spot, split, SPLIT, I0, median, cost } = ctx, pc = v => v === v && v != null ? (v * 100).toFixed(1) + '%' : '-', e9 = 1e-9;
  // from when until when each contract's coin is on Hyperliquid, and where the collector could have read its price, both as in away_test.mjs
  const P = process.env.HLD.split(',').map(f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)))), all = Object.assign({}, ...P.map(p => p.c)), off = Math.round((P[0].D0 - T0) / (24 * H)) + 1, short = s => { const b = s.slice(0, -4), k = b.match(/^(10+|1M)(?=[A-Z])/)?.[0]; return k === '1000' ? ['k' + b.slice(4), b.slice(4)] : k ? [b.slice(k.length), b] : [b]; };
  const span = syms.map((sym, s) => { const n = short(sym).find(x => all[x]), c = n && all[n]; if (!c) return null; const q = []; let a = -1, b = -1; c.c.forEach((x, d) => { const i = (d + off) * 24; if (!(x > 0)) return; if (a < 0) a = i; b = i; if (i >= 0 && i < N && D.px[s][i] > 0) q.push(x / D.px[s][i]); }); if (!q.length) return null; const m = median(q), z = m / 10 ** Math.round(Math.log10(m)); return Math.abs(z - 1) > .1 ? null : [a, b >= N - 30 ? N : b + 1]; });
  const away = (s, i) => !(span[s] && i >= span[s][0] && i < span[s][1]), { bt } = readBithumb(ctx), dark = (s, i) => !(spot(s, i)?.v >= 0) && !(seen(s, i)?.v >= 0) && !(bt(s, i)?.v >= 0);
  const three = A => A.map(a => { const o = new Float64Array(N).fill(NaN); let t = 0, k = 0; for (let i = 0; i < N; i++) { if (a[i] === a[i]) { t += a[i]; k++; } if (i >= 72 && a[i - 72] === a[i - 72]) { t -= a[i - 72]; k--; } if (i >= 71 && k >= 64.8) o[i] = t / k; } return o; }), kc = three(D.fund), bn = three(D.fundB);
  const mn = i => Math.floor((i - 12) / 24) * 24, late = (s, i) => bn[s][mn(i)], big = (s, i) => D.oi[s][i] * D.px[s][i] >= 5e6, calm = (s, i) => { const a = D.px[s][i - 72]; return a > 0 && Math.abs(D.px[s][i] / a - 1) <= .05 && away(s, i); };
  const L = (lo, hi) => (s, i) => late(s, i) > lo + e9 && late(s, i) <= hi + e9 && big(s, mn(i)) && calm(s, i), on = L(-1e9, -.2), now = (s, i) => bn[s][i] <= -.2 + e9 && big(s, i) && calm(s, i);
  const V = { late: on, 'late, can be read': (s, i) => on(s, i) && !dark(s, i), 'late, cannot be read': (s, i) => on(s, i) && dark(s, i), 'at once': now, 'at once, can be read': (s, i) => now(s, i) && !dark(s, i), 'late, -10 to -20%': L(-.2, -.1), 'late, -50% or less': L(-1e9, -.5), 'late, -20 to -50%': L(-.5, -.2) };
  const E = Object.fromEntries(Object.entries(V).map(([k, f]) => [k, collect(f)])), G = {}, S = {}, O = {};
  console.log('\n== 숏 쏠림 (-20% a year or less) on coins that are not on Hyperliquid, with Binance\'s funding as the archive tells it a day late =='); for (const k in E) { G[k] = {}; for (const h of HZ) { G[k][h] = grade(E[k], -1, h); console.log(row(k, h, G[k][h])); } S[k] = grade(E[k].filter(e => e[1] >= split), -1, 72); O[k] = grade(E[k].filter(e => e[1] < split), -1, 72); console.log(row(`  before ${SPLIT}`, 72, O[k])); console.log(row('  since', 72, S[k])); }
  const apart = (A, B, h = 72) => { const g = {}, add = (E, sign) => { const V = []; for (const [s, i] of E) { if (i + h >= N) continue; const d = mid(s, i, h) - ret(s, i, h); if (d !== d) continue; V.push([Math.floor(i / h), d > 0 ? 1 : d < 0 ? 0 : .5]); } const p = V.reduce((a, v) => a + v[1], 0) / V.length; for (const [b, x] of V) g[b] = (g[b] || 0) + sign * (x - p) / V.length; return p; }, a = add(A, 1), b = add(B, -1), v = Object.values(g), k = v.length; return [a - b, (a - b) / Math.sqrt(v.reduce((q, x) => q + x * x, 0) * k / (k - 1))]; };
  const R = 'late, can be read', g = G[R][72], s = S[R], o = O[R], ok = g?.n >= 200 && g.all.hit > .5 && g.all.z >= 2 && g.peer.hit > .5 && g.peer.z >= 2 && o?.all.hit > .5 && s?.all.hit > .5, n = G['late, cannot be read'][72], [d, z] = apart(E.late, E['at once']);
  const say = g => `${pc(g?.all.hit)} of ${g?.n} (z ${g?.all.z.toFixed(1)}), against the 20 most alike ${pc(g?.peer?.hit)} (z ${g?.peer?.z.toFixed(1)})`;
  console.log(`\n>> rule 3: ${ok ? 'IS SHOWN' : 'IS NOT SHOWN'} on the coins whose price can be read: ${say(g)}, before ${SPLIT} ${pc(o?.all.hit)} of ${o?.n}, since ${pc(s?.all.hit)} of ${s?.n}`);
  console.log(`>> rule 4: ${ok && n?.n >= 100 && n.all.hit > .5 && n.all.z >= 1.64 ? 'IS SHOWN' : 'IS NOT SHOWN'} on those whose price only KuCoin would tell: ${say(n)}`);
  console.log(`>> told: late ${say(G.late[72])}, at once ${say(G['at once'][72])}: ${(d * 100).toFixed(1)} points, ${z.toFixed(1)} standard errors`);

  console.log('\n== only told (rule 7) =='); const show = (n, v) => console.log(row(n, 72, grade(v, -1, 72))), e = E[R];
  show('KuCoin says it now', e.filter(([s, i]) => kc[s][i] <= -.2 + e9)); show('KuCoin does not', e.filter(([s, i]) => kc[s][i] > -.2 + e9)); show('at once it was so too', e.filter(([s, i]) => now(s, i))); show('at once no more', e.filter(([s, i]) => !now(s, i)));
  { const last = new Int32Array(syms.length).fill(-1e6), from = new Int32Array(syms.length), A = { 12: [], 24: [], 48: [] }, hours = new Int32Array(syms.length), len = [], f = V[R]; for (let i = I0; i < N; i++) for (const s of list[i]) if (f(s, i)) { if (i - last[s] > 24) { if (hours[s]) len.push(hours[s]); hours[s] = 0; from[s] = i; } hours[s]++; A[i - from[s]]?.push([s, i]); last[s] = i; } for (const h of hours) if (h) len.push(h); for (const a in A) show(`still on after ${a} h`, A[a]); console.log(`hours on within a spell: the middle one ${median(len)}, of ${len.length}`); }
  { const mo = {}, hr = {}; for (const [, i] of e) { const t = new Date(T0 + i * H).toISOString(), m = t.slice(0, 7); mo[m] = (mo[m] || 0) + 1; hr[t.slice(11, 13)] = (hr[t.slice(11, 13)] || 0) + 1; } console.log(`new ones a month in 2026: ${Object.entries(mo).filter(([m]) => m >= '2026').map(([m, n]) => `${m.slice(5)}: ${n}`).join(', ')} | at 12:00 UTC ${pc((hr['12'] || 0) / e.length)} of them`); }
  const jump = e => { const v = e.filter(([, i]) => i + 72 < N); return pc(v.filter(([s, i]) => ret(s, i, 72) >= .2).length / v.length); }; console.log('20% higher after 3 days: ' + Object.keys(E).map(k => `${k}: ${jump(E[k])}`).join(' | '));
  { const was = D.fund; D.fund = D.fundB; for (const k of [R, 'late, cannot be read']) { console.log(`\n${k}, by Binance's funding:`); cost({ sp: E[k] }); } D.fund = was; }
  for (const k of ['late', 'late, can be read', 'late, cannot be read', 'at once']) for (const h of HZ) { const q = G[k][h]; console.log(`TEN ${k} | ${h} | ${q?.n} | ${q ? (q.all.hit * 100).toFixed(2) : '-'} | ${q?.peer ? (q.peer.hit * 100).toFixed(2) : '-'}`); }   // the lines of late_recount.py
  if (process.env.CASES) fs.writeFileSync(process.env.CASES, JSON.stringify(E));
}
