// 숏 쏠림: is it worth anything while the shorts pay only a little?
//   HLD=<hd-0.json.gz,...> SPLIT=2025-07-01 UP=none SP=none PAGE=research/rules_next.txt ALSO=./fund_strength_test.mjs node research/backtest.mjs hist.bin none      the new coins
//   WHERE=here (the rest as above)                                                                                          node research/backtest.mjs hl.bin none        the coins of the page, hl.bin: fund_hl_cut.mjs
//
// WRITTEN DOWN BEFORE IT WAS COUNTED ON THE NEW COINS (2027-01-01, 21:15 in Seoul)
//
// Where the idea comes from. fund_hl_test.mjs (run 53130396430) counted 숏 쏠림 with Hyperliquid's own funding. It holds (53.8% of 2,133 after 3 days). Next to its verdict it told how that went by the strength of the funding: with -10 to -20% a
// year it was right 49.7% of 1,076 times, with -20 to -50% 54.8% of 553, with -50% or less 61.5% of 504. So half of these signals may be worth nothing at all. The -10% have been there since the first list of ideas; no other strength was ever
// tried. But it was seen on these coins, so they cannot prove it.
//
// 1. New data: the coins of the list that were not on Hyperliquid at that hour, with Binance's funding and Binance's open interest ($5M), April 2023 to November 2026. That 숏 쏠림 works there at -10% is known (59.1% of 1,928 where the price
//    could be read, results/42). How it goes there by strength has never been looked at. Right is behind the middle of the whole list after 3 days.
// 2. strong: the condition with -20% a year in place of -10%, nothing else changed. weak: the condition of today while the funding has not reached -20%, which is what the page would no longer show. Of each the first hours, as always.
// 3. The page goes over to -20% if on the new coins strong is right more than half of the time with z >= 2 against the list and against the 20 coins most like it, more than half both before July 2025 and since, and if it is right more often
//    than weak by 2 standard errors or more (counted over stretches of three days). Otherwise -10% stays, the page says nothing about strength, and it is looked at again with what comes from January 2027 on.
// 4. Beside that, and only to be told on the page: -50% or less against -20 to -50%, by the same yardstick of 2 standard errors, with 100 cases or more in each. Other strengths are not tried.
// 5. If the page goes over, its record is that of the new condition on its own coins with Hyperliquid's funding, and the notes say that the idea was found on them and what the new coins had. 둘 이상 겹침 is counted again with it; if it comes out
//    lower than before by 2 standard errors, that is put to the user before anything changes.
// 6. Everything is counted again with other code.
//
// RESULT (run 53135609247, results/44; fund_strength_recount.py counts the same cases): the page goes over to -20%. On the new coins strong was right 60.6% of 1,797 times (z 7.4; the 20 most alike 57.7%, z 5.7; before July 2025 60.8%, since
//    60.4%), weak 55.2% of 1,107: 5.4 points apart, 3.2 standard errors. -50% or less 63.0% of 1,296 against 58.1% of 1,043 (2.7): told. On the coins of the page 56.6% of 1,461 against 50.4% of 1,628. 둘 이상 겹침 59.3% (59.1% before).
//    The page's numbers: run 53136052830 with rules_strong.txt.
import fs from 'node:fs';
import zlib from 'node:zlib';

export default function (ctx) {
  const { T0, N, H, HZ, syms, D, ret, mid, grade, row, collect, split, SPLIT, median } = ctx, page = process.env.WHERE === 'here', pc = v => (v * 100).toFixed(1) + '%';
  const P = process.env.HLD.split(',').map(f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)))), all = Object.assign({}, ...P.map(p => p.c)), off = Math.round((P[0].D0 - T0) / (24 * H)) + 1, short = s => { const b = s.slice(0, -4), k = b.match(/^(10+|1M)(?=[A-Z])/)?.[0]; return k === '1000' ? ['k' + b.slice(4), b.slice(4)] : k ? [b.slice(k.length), b] : [b]; };
  const span = syms.map((sym, s) => { const n = short(sym).find(x => all[x]), c = n && all[n]; if (!c) return null; const q = []; let a = -1, b = -1; c.c.forEach((x, d) => { const i = (d + off) * 24; if (!(x > 0)) return; if (a < 0) a = i; b = i; if (i >= 0 && i < N && D.px[s][i] > 0) q.push(x / D.px[s][i]); }); if (!q.length) return null; const m = median(q), z = m / 10 ** Math.round(Math.log10(m)); return Math.abs(z - 1) > .1 ? null : [a, b >= N - 30 ? N : b + 1]; });   // as in away_test.mjs
  const mine = page ? () => true : (s, i) => !(span[s] && i >= span[s][0] && i < span[s][1]);
  const f3 = D.fund.map(a => { const o = new Float64Array(N).fill(NaN); let t = 0, k = 0; for (let i = 0; i < N; i++) { if (a[i] === a[i]) { t += a[i]; k++; } if (i >= 72 && a[i - 72] === a[i - 72]) { t -= a[i - 72]; k--; } if (i >= 71 && k >= 64.8) o[i] = t / k; } return o; });
  const base = (s, i) => { const a = D.px[s][i - 72]; return a > 0 && Math.abs(D.px[s][i] / a - 1) <= .05 && D.oi[s][i] * D.px[s][i] >= 5e6 && mine(s, i); }, e9 = 1e-9, at = (lo, hi) => (s, i) => f3[s][i] > lo + e9 && f3[s][i] <= hi + e9 && base(s, i);
  const V = { 'as today, -10%': at(-1e9, -.1), 'strong, -20%': at(-1e9, -.2), 'weak, -10 to -20%': at(-.2, -.1), '-50%': at(-1e9, -.5), '-20 to -50%': at(-.5, -.2) }, E = Object.fromEntries(Object.entries(V).map(([k, f]) => [k, collect(f)]));
  // how many standard errors the share of A is above that of B, over stretches of three days
  const apart = (A, B, h = 72) => { const g = {}, add = (E, sign) => { const V = []; for (const [s, i] of E) { if (i + h >= N) continue; const d = mid(s, i, h) - ret(s, i, h); if (d !== d) continue; V.push([Math.floor(i / h), d > 0 ? 1 : d < 0 ? 0 : .5]); } const p = V.reduce((a, v) => a + v[1], 0) / V.length; for (const [b, x] of V) g[b] = (g[b] || 0) + sign * (x - p) / V.length; return p; }, a = add(A, 1), b = add(B, -1), v = Object.values(g), k = v.length; return [a - b, (a - b) / Math.sqrt(v.reduce((q, x) => q + x * x, 0) * k / (k - 1))]; };
  console.log(`\n== 숏 쏠림 by the strength of the funding, ${page ? "the coins of the page with Hyperliquid's funding (where the idea was found)" : "coins that are not on Hyperliquid, with Binance's funding"} ==`);
  const G = {}, S = {}, O = {}; for (const k in E) { G[k] = {}; for (const h of HZ) { G[k][h] = grade(E[k], -1, h); console.log(row(k, h, G[k][h])); } S[k] = grade(E[k].filter(e => e[1] >= split), -1, 72); O[k] = grade(E[k].filter(e => e[1] < split), -1, 72); console.log(row(`  before ${SPLIT}`, 72, O[k])); console.log(row('  since', 72, S[k])); }
  const jump = e => { const v = e.filter(([, i]) => i + 72 < N); return pc(v.filter(([s, i]) => ret(s, i, 72) >= .2).length / v.length); }; console.log('20% higher after 3 days: ' + Object.keys(E).map(k => `${k}: ${jump(E[k])}`).join(', '));
  const [d, z] = apart(E['strong, -20%'], E['weak, -10 to -20%']), [d2, z2] = apart(E['-50%'], E['-20 to -50%']), g = G['strong, -20%'][72], o = O['strong, -20%'], s = S['strong, -20%'];
  const ok = g.all.hit > .5 && g.all.z >= 2 && g.peer.hit > .5 && g.peer.z >= 2 && o.all.hit > .5 && s.all.hit > .5 && z >= 2;
  console.log(`>> ${page ? 'the same on the coins of the page, decides nothing' : ok ? 'THE PAGE GOES OVER TO -20%' : '-10% STAYS'}: strong ${pc(g.all.hit)} of ${g.n} (z ${g.all.z.toFixed(1)}), against the 20 most alike ${pc(g.peer.hit)} (z ${g.peer.z.toFixed(1)}), before ${SPLIT} ${pc(o.all.hit)}, since ${pc(s.all.hit)}; weak ${pc(G['weak, -10 to -20%'][72].all.hit)} of ${G['weak, -10 to -20%'][72].n}: ${(d * 100).toFixed(1)} points apart, ${z.toFixed(1)} standard errors`);
  console.log(`>> -50% against -20 to -50%: ${pc(G['-50%'][72].all.hit)} of ${G['-50%'][72].n} and ${pc(G['-20 to -50%'][72].all.hit)} of ${G['-20 to -50%'][72].n}, ${(d2 * 100).toFixed(1)} points apart, ${z2.toFixed(1)} standard errors: ${z2 >= 2 && Math.min(G['-50%'][72].n, G['-20 to -50%'][72].n) >= 100 ? 'told' : 'not told'}`);
  if (process.env.CASES) fs.writeFileSync(process.env.CASES, JSON.stringify(E));
}
