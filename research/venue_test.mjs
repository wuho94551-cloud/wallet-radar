// 숏 쏠림 on coins that are not on Hyperliquid, with a funding that the collector could read: KuCoin's.
//   node research/venue_cut.mjs <hist.bin> <kc-0.json.gz,...> kc.bin
//   the environment of venue.yml with HLD=<hd-0.json.gz,...> PAGE=research/rules_strong.txt LAST=./venue_test.mjs: node research/backtest.mjs kc.bin none
//
// WRITTEN DOWN BEFORE ANY OF KUCOIN'S FUNDING WAS LOOKED AT (2027-01-01, 21:45 in Seoul)
//
// Why. On coins that are not on Hyperliquid 숏 쏠림 is the best of the conditions that come often: with Binance's funding 60.6% of 1,797 were behind after 3 days (fund_strength_test.mjs). The site cannot show it there, because Binance's futures do not
// answer GitHub's machines. KuCoin's do, without a key: one call gives price, funding and open interest of all its contracts, and it has most of the coins (venue_probe.mjs, away_reach.mjs). But its funding is paid by other people than Binance's.
//
// 1. Counted are the coins of the list that were not on Hyperliquid at that hour, as in fund_strength_test.mjs, April 2023 to November 2026. KuCoin's contract is the same coin when its last daily close is within 10% of Binance's, up to a power of ten.
//    Its funding is what was paid, per year by the hours since the payment before (8 at most), and stands until the next one (venue_cut.mjs).
// 2. The condition "KuCoin": the average of the last 72 hours is -20% a year or less, the price is within 5% of that of 72 hours ago, and there is $5M of open interest on Binance (the collector knows that from the archive, a day late). Prices are
//    Binance's. Right is behind the middle of the whole list after 3 days. Beside it the same with Binance's funding, which has to come out as it was: 60.6% of 1,797.
// 3. 숏 쏠림 is shown on these coins if "KuCoin" is right more than half of the time with z >= 2 against the list and with z >= 2 against the 20 coins most like it, more than half both before July 2025 and since, with 200 cases or more.
// 4. If it passes but is right less often than with Binance's funding by 2 standard errors or more, the page says both numbers.
// 5. Coins that trade nowhere the collector can read today (38 a day in 2026, results/42) would get their price from KuCoin too. Of the conditions without funding only 급등 held there (59.6%), 개인 몰림 did not (51.4%). That is known and decides it:
//    급등 is shown there, 개인 몰림 is not, and 숏 쏠림 is if it passes rule 3 and is right there by itself more than half of the time with z >= 1.64 and 100 cases or more.
// 6. Only told, nothing follows from it: how often the two fundings say the same, how it goes where only one of them says it, by year, by strength, by how much the coin trades on KuCoin, and how it goes without the open interest.
// 7. Everything is counted again with other code.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { read as readBithumb } from './bithumb_test.mjs';

export default function (ctx) {
  const { T0, N, H, HZ, syms, D, list, ret, mid, grade, row, collect, seen, spot, split, SPLIT, I0, median, year, cost } = ctx, pc = v => v === v && v != null ? (v * 100).toFixed(1) + '%' : '-', e9 = 1e-9;
  // from when until when each contract's coin is on Hyperliquid, and where the collector could have read its price, both as in away_test.mjs
  const P = process.env.HLD.split(',').map(f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)))), all = Object.assign({}, ...P.map(p => p.c)), off = Math.round((P[0].D0 - T0) / (24 * H)) + 1, short = s => { const b = s.slice(0, -4), k = b.match(/^(10+|1M)(?=[A-Z])/)?.[0]; return k === '1000' ? ['k' + b.slice(4), b.slice(4)] : k ? [b.slice(k.length), b] : [b]; };
  const span = syms.map((sym, s) => { const n = short(sym).find(x => all[x]), c = n && all[n]; if (!c) return null; const q = []; let a = -1, b = -1; c.c.forEach((x, d) => { const i = (d + off) * 24; if (!(x > 0)) return; if (a < 0) a = i; b = i; if (i >= 0 && i < N && D.px[s][i] > 0) q.push(x / D.px[s][i]); }); if (!q.length) return null; const m = median(q), z = m / 10 ** Math.round(Math.log10(m)); return Math.abs(z - 1) > .1 ? null : [a, b >= N - 30 ? N : b + 1]; });
  const away = (s, i) => !(span[s] && i >= span[s][0] && i < span[s][1]), { bt } = readBithumb(ctx), dark = (s, i) => !(spot(s, i)?.v >= 0) && !(seen(s, i)?.v >= 0) && !(bt(s, i)?.v >= 0);
  const three = A => A.map(a => { const o = new Float64Array(N).fill(NaN); let t = 0, k = 0; for (let i = 0; i < N; i++) { if (a[i] === a[i]) { t += a[i]; k++; } if (i >= 72 && a[i - 72] === a[i - 72]) { t -= a[i - 72]; k--; } if (i >= 71 && k >= 64.8) o[i] = t / k; } return o; }), kc = three(D.fund), bn = three(D.fundB);
  const calm = (s, i) => { const a = D.px[s][i - 72]; return a > 0 && Math.abs(D.px[s][i] / a - 1) <= .05 && away(s, i); }, base = (s, i) => calm(s, i) && D.oi[s][i] * D.px[s][i] >= 5e6, low = (f, x = -.2) => (s, i) => f[s][i] <= x + e9, K = low(kc), B = low(bn), and = (...f) => (s, i) => f.every(g => g(s, i)), known = (s, i) => kc[s][i] === kc[s][i];

  console.log('\n== hours of coins that are not on Hyperliquid, by year: all a day, with KuCoin\'s three days | those the collector cannot read today, with KuCoin\'s | -20% a year or less: KuCoin, Binance, both, of the hours with both ==');
  { const Y = {}, dif = [], x = [], y = []; for (let i = I0; i < N; i++) for (const s of list[i]) { if (!away(s, i)) continue; const v = Y[year(i)] ??= [0, 0, 0, 0, 0, 0, 0, 0, 0], k = known(s, i), d = i % 6 === 0 && dark(s, i); v[0]++; v[1] += k; if (i % 6 === 0) { v[2] += d; v[3] += d && k; } if (!k || bn[s][i] !== bn[s][i]) continue; v[4]++; v[5] += K(s, i); v[6] += B(s, i); v[7] += K(s, i) && B(s, i); if (i % 24 === 0) { dif.push(kc[s][i] - bn[s][i]); x.push(Math.max(-3, Math.min(3, kc[s][i]))); y.push(Math.max(-3, Math.min(3, bn[s][i]))); } }
    for (const k in Y) { const v = Y[k], h = [...Array(N).keys()].filter(i => i >= I0 && year(i) == k).length; console.log(`${k}: ${(v[0] / h).toFixed(1)}, ${pc(v[1] / v[0])} | ${(v[2] * 6 / h).toFixed(1)}, ${pc(v[3] / v[2])} | ${pc(v[5] / v[4])}, ${pc(v[6] / v[4])}, ${pc(v[7] / v[4])}`); }
    const m = v => v.reduce((p, r) => p + r, 0) / v.length, mx = m(x), my = m(y), c = x.reduce((p, v, k) => p + (v - mx) * (y[k] - my), 0) / Math.sqrt(x.reduce((p, v) => p + (v - mx) ** 2, 0) * y.reduce((p, v) => p + (v - my) ** 2, 0)); console.log(`the middle of KuCoin's less Binance's ${pc(median(dif))} a year, correlation ${c.toFixed(2)}`); }

  const V = { KuCoin: and(K, base), Binance: and(B, base), 'Binance, KuCoin known': and(B, base, known), 'KuCoin, no open interest': and(K, calm), 'KuCoin, cannot be read': and(K, base, dark), 'Binance, cannot be read': and(B, base, dark), 'KuCoin, can be read': (s, i) => K(s, i) && base(s, i) && !dark(s, i) }, E = Object.fromEntries(Object.entries(V).map(([k, f]) => [k, collect(f)])), G = {}, S = {}, O = {};
  console.log('\n== 숏 쏠림 (-20% a year or less) on coins that are not on Hyperliquid =='); for (const k in E) { G[k] = {}; for (const h of HZ) { G[k][h] = grade(E[k], -1, h); console.log(row(k, h, G[k][h])); } S[k] = grade(E[k].filter(e => e[1] >= split), -1, 72); O[k] = grade(E[k].filter(e => e[1] < split), -1, 72); console.log(row(`  before ${SPLIT}`, 72, O[k])); console.log(row('  since', 72, S[k])); }
  // how many standard errors the share of A is above that of B, over stretches of three days
  const apart = (A, B, h = 72) => { const g = {}, add = (E, sign) => { const V = []; for (const [s, i] of E) { if (i + h >= N) continue; const d = mid(s, i, h) - ret(s, i, h); if (d !== d) continue; V.push([Math.floor(i / h), d > 0 ? 1 : d < 0 ? 0 : .5]); } const p = V.reduce((a, v) => a + v[1], 0) / V.length; for (const [b, x] of V) g[b] = (g[b] || 0) + sign * (x - p) / V.length; return p; }, a = add(A, 1), b = add(B, -1), v = Object.values(g), k = v.length; return [a - b, (a - b) / Math.sqrt(v.reduce((q, x) => q + x * x, 0) * k / (k - 1))]; };
  const g = G.KuCoin[72], s = S.KuCoin, o = O.KuCoin, ok = g?.n >= 200 && g.all.hit > .5 && g.all.z >= 2 && g.peer.hit > .5 && g.peer.z >= 2 && o?.all.hit > .5 && s?.all.hit > .5, b = G.Binance[72], [d, z] = apart(E.KuCoin, E.Binance), n = G['KuCoin, cannot be read'][72];
  console.log(`\n>> rule 2: with Binance's funding ${pc(b.all.hit)} of ${b.n} (60.6% of 1,797 is what it was)`);
  console.log(`>> rule 3: 숏 쏠림 ${ok ? 'IS SHOWN' : 'IS NOT SHOWN'} on these coins: with KuCoin's funding ${pc(g?.all.hit)} of ${g?.n} (z ${g?.all.z.toFixed(1)}), against the 20 most alike ${pc(g?.peer.hit)} (z ${g?.peer.z.toFixed(1)}), before ${SPLIT} ${pc(o?.all.hit)} of ${o?.n}, since ${pc(s?.all.hit)} of ${s?.n}`);
  console.log(`>> rule 4: ${(d * 100).toFixed(1)} points from Binance's, ${z.toFixed(1)} standard errors: ${z <= -2 ? 'both numbers are told' : 'one number is enough'}`);
  console.log(`>> rule 5: where the collector can read no price today it ${ok && n?.n >= 100 && n.all.hit > .5 && n.all.z >= 1.64 ? 'IS SHOWN' : 'IS NOT SHOWN'}: ${pc(n?.all.hit)} of ${n?.n} (z ${n?.all.z.toFixed(1)}), against the 20 most alike ${pc(n?.peer?.hit)} (z ${n?.peer?.z.toFixed(1)})`);

  console.log('\n== only told (rule 6) =='); const show = (n, v, H = [72]) => { for (const h of H) console.log(row(n, h, grade(v, -1, h))); }, e = E.KuCoin;
  show('Binance says it too', e.filter(([s, i]) => B(s, i))); show('Binance does not', e.filter(([s, i]) => bn[s][i] === bn[s][i] && !B(s, i))); show('Binance, KuCoin does not', E['Binance, KuCoin known'].filter(([s, i]) => !K(s, i)));
  for (const [n, a, c] of [['-20 to -50% a year', -.5, -.2], ['-50 to -100%', -1, -.5], ['-100% or less', -99, -1]]) show(n, e.filter(([s, i]) => kc[s][i] > a + e9 && kc[s][i] <= c + e9)); show('-50% or less', e.filter(([s, i]) => kc[s][i] <= -.5 + e9)); show('-10 to -20% (not shown)', collect((s, i) => kc[s][i] > -.2 + e9 && kc[s][i] <= -.1 + e9 && base(s, i)));
  for (const [n, a, c] of [['less than $0.3M a day there', 0, 3e5], ['$0.3M to $1M', 3e5, 1e6], ['$1M to $5M', 1e6, 5e6], ['$5M and more', 5e6, 1e15]]) show(n, e.filter(([s, i]) => D.kv[s][i] >= a && D.kv[s][i] < c));
  const jump = e => { const v = e.filter(([, i]) => i + 72 < N); return pc(v.filter(([s, i]) => ret(s, i, 72) >= .2).length / v.length); }; console.log('20% higher after 3 days: ' + Object.keys(E).map(k => `${k} ${jump(E[k])}`).join(', '));
  const spell = []; { const last = new Int32Array(syms.length).fill(-1e6), h = new Int32Array(syms.length); for (let i = I0; i < N; i++) for (const s of list[i]) if (V.KuCoin(s, i)) { if (i - last[s] > 24) { if (h[s]) spell.push(h[s]); h[s] = 0; } h[s]++; last[s] = i; } for (const x of h) if (x) spell.push(x); } const mo = {}; for (const [, i] of e) { const m = new Date(T0 + i * H).toISOString().slice(0, 7); mo[m] = (mo[m] || 0) + 1; } console.log(`hours on within a spell: the middle one ${median(spell)} | new ones a month in 2026: ${Object.entries(mo).filter(([m]) => m >= '2026').map(([m, n]) => `${m.slice(5)}: ${n}`).join(', ')}`);
  cost({ KuCoin: e, 'cannot be read': E['KuCoin, cannot be read'] });
  for (const k of ['KuCoin', 'Binance', 'KuCoin, no open interest', 'KuCoin, cannot be read']) for (const h of HZ) { const q = G[k][h]; console.log(`TEN ${k} | ${h} | ${q?.n} | ${q ? (q.all.hit * 100).toFixed(2) : '-'} | ${q?.peer ? (q.peer.hit * 100).toFixed(2) : '-'}`); }   // the lines of venue_recount.py
  if (process.env.CASES) fs.writeFileSync(process.env.CASES, JSON.stringify(E));
}
