// 숏 쏠림 counted with what the page really looks at: Hyperliquid's funding. The record was counted with Binance's.
//   node research/fund_hl_cut.mjs <here.bin> <hf-0.json.gz,...> <hd-0.json.gz,...> hl.bin
//   SPLIT=2025-07-01 UP=none SP=none PAGE=research/rules_next.txt ALSO=./fund_hl_test.mjs node research/backtest.mjs hl.bin none
//
// WRITTEN DOWN BEFORE ANY OF HYPERLIQUID'S FUNDING WAS LOOKED AT (2027-01-01, 20:30 in Seoul)
//
// Why: 숏 쏠림 says that the shorts have been paying for three days (10% a year or more on average) while the price is where it was (within 5%). On the page that is Hyperliquid's funding and at least $5M of open interest on
// Hyperliquid. The record next to it (right 53.9% of 4,061 times after 3 days, results/40) has Binance's funding and Binance's open interest, because that is what there were files of. Nobody has counted the condition that the page shows.
//
// 1. What is counted. Hyperliquid's funding of every coin, hour by hour, from its own API (fundingHistory; it begins in May 2023). Everything else as in the record: the coins that were on Hyperliquid when the month began and traded at
//    least $5M a day on Binance's futures in the month before, Binance's prices, a case is the first hour that was not preceded by another within 24 hours, right is a coin that does worse than the middle of the others.
// 2. The condition "as on the page": the average of the last 72 hourly rates is -10% a year or less, the price is within 5% of that of 72 hours ago, and the coin traded at least $1.5M a day on Hyperliquid over the 30 whole days before.
//    The last one stands in for the $5M of open interest there, of which there is no free history: on 1 January 2027 the two said the same of 92 of 104 coins. To see how much hangs on it, the same with Binance's open interest of
//    $5M as in the record, and with neither. The line of the record itself is counted here too and has to come out as 53.9% of 4,061.
// 3. Decided by "as on the page", all months until November 2026. It stays a signal if it is right more than half of the time after 3 days with z >= 1.64, more than half of the time since July 2025, and more than half of the time
//    against the 20 coins that swing most like it. With fewer than 200 cases it says nothing, and the page says that the record is that of Binance's funding. Otherwise it is no signal any more and goes to what was tried and left out.
// 4. If it fails while the same coins and hours with Binance's funding hold by rule 3, then it is Hyperliquid's funding that fails and not the idea. The page may go on with Binance's funding once it can know it. Hyperliquid's own API
//    tells Binance's next rate for each of its coins (predictedFundings), which would have to be gathered for three days first. Until then the signal is off.
// 5. If it stays, the numbers on the page that have 숏 쏠림 in them are those of "as on the page" from then on, better or worse, made by the same scripts as before and counted a second time with other code.
// 6. Nothing else follows from this. How often the two fundings say the same, how it goes when only one of them says it, how it was in each year and how strong the funding was are reported. An idea that comes from there needs new data.
//
// RESULT (run 53130396430, results/44; fund_hl_recount.py counts the same cases): it stays a signal. As on the page 53.8% of 2,133 after 3 days (z 3.5), since July 2025 54.4% of 1,149, against the 20 most alike 52.5% (z 2.2). The record
//    comes out as it was (53.9%; 4,051 cases with a result of 4,061). Told beside it: where Binance's funding says so too 56.2% of 1,310, where only Hyperliquid's does 50.1% of 823. By strength -10 to -20% 49.7% of 1,076, -20 to -50% 54.8%
//    of 553, -50% or less 61.5% of 504, which went to fund_strength_test.mjs.
import fs from 'node:fs';

export default function (ctx) {
  const { T0, N, H, HZ, syms, D, list, grade, row, collect, split, SPLIT, I0, median } = ctx, pc = v => (v * 100).toFixed(1) + '%', day = i => new Date(T0 + i * H).toISOString().slice(0, 10);
  // the average of 72 hours, where at least 65 of them are known, as recount_rules.py and FX.fund3d have it
  const three = D.fund.map((_, s) => s), roll = a => { const o = new Float64Array(N).fill(NaN); let t = 0, k = 0; for (let i = 0; i < N; i++) { if (a[i] === a[i]) { t += a[i]; k++; } if (i >= 72 && a[i - 72] === a[i - 72]) { t -= a[i - 72]; k--; } if (i >= 71 && k >= 64.8) o[i] = t / k; } return o; };
  const hl = three.map(s => roll(D.fund[s])), bn = three.map(s => roll(D.fundB[s])), low = f => (s, i) => f[s][i] <= -.1 + 1e-9, calm = (s, i) => { const a = D.px[s][i - 72]; return a > 0 && Math.abs(D.px[s][i] / a - 1) <= .05; };
  const big = (s, i) => D.oi[s][i] * D.px[s][i] >= 5e6, bigB = (s, i) => D.oiB[s][i] * D.px[s][i] >= 5e6, HL = low(hl), BN = low(bn), and = (...f) => (s, i) => f.every(g => g(s, i));
  const first = (() => { for (let i = I0; i < N; i++) if (list[i].some(s => hl[s][i] === hl[s][i])) return i; return N; })();
  const V = { 'as on the page': and(HL, calm, big), "HL, Binance's OI": and(HL, calm, bigB), 'HL, neither': and(HL, calm), 'the record': and(BN, calm, bigB), 'record, same hours': (s, i) => i >= first && hl[s][i] === hl[s][i] && BN(s, i) && calm(s, i) && bigB(s, i), 'BN, HL volume': (s, i) => i >= first && hl[s][i] === hl[s][i] && BN(s, i) && calm(s, i) && big(s, i) };
  const E = Object.fromEntries(Object.entries(V).map(([k, f]) => [k, collect(f)])), G = {};

  console.log(`\n== Hyperliquid's funding on the table: from ${day(first)}; hours of coins on the list ==`);
  { let n = 0, h = 0, b = 0, both = 0, a = 0, c = 0, q = 0, same = 0; const dif = [], x = [], y = [], by = {}; for (let i = first; i < N; i++) for (const s of list[i]) { n++; const u = hl[s][i], w = bn[s][i]; if (u === u) h++; if (w === w) b++; if (!(u === u && w === w)) continue; both++; const p = HL(s, i), r = BN(s, i); a += p; c += r; q += p && r; same += p === r; if (i % 24 === 0) { dif.push(u - w); x.push(u); y.push(w); } const Y = by[day(i).slice(0, 4)] ??= [0, 0, 0, 0]; Y[0]++; Y[1] += p; Y[2] += r; Y[3] += p && r; }
    const m = v => v.reduce((p, r) => p + r, 0) / v.length, mx = m(x), my = m(y), cut = v => Math.max(-3, Math.min(3, v)), sxy = x.reduce((p, v, k) => p + (cut(v) - mx) * (cut(y[k]) - my), 0), sx = x.reduce((p, v) => p + (cut(v) - mx) ** 2, 0), sy = y.reduce((p, v) => p + (cut(v) - my) ** 2, 0);
    console.log(`${n} hours, with Hyperliquid's three days ${pc(h / n)}, with Binance's ${pc(b / n)} | the middle of both: ${pc(median(x))} and ${pc(median(y))} a year, of the difference ${pc(median(dif))}, correlation ${(sxy / Math.sqrt(sx * sy)).toFixed(2)}`);
    console.log(`-10% or less: Hyperliquid ${pc(a / both)} of the hours, Binance ${pc(c / both)}, both ${pc(q / both)} | by year (Hyperliquid, Binance, both): ${Object.entries(by).map(([k, v]) => `${k} ${pc(v[1] / v[0])}, ${pc(v[2] / v[0])}, ${pc(v[3] / v[0])}`).join('; ')}`); }

  console.log('\n== every version, all months =='); for (const k in E) { G[k] = {}; for (const h of HZ) { G[k][h] = grade(E[k], -1, h); console.log(row(k, h, G[k][h])); } }
  console.log(`\n== since ${SPLIT} ==`); const S = {}; for (const k in E) { S[k] = grade(E[k].filter(e => e[1] >= split), -1, 72); console.log(row(k, 72, S[k])); }
  console.log(`\n== before ${SPLIT} ==`); for (const k in E) console.log(row(k, 72, grade(E[k].filter(e => e[1] < split), -1, 72)));
  const verdict = k => { const g = G[k][72], s = S[k]; return !(g?.n >= 200) ? 'TOO FEW' : g.all.hit > .5 && g.all.z >= 1.64 && s?.all.hit > .5 && g.peer.hit > .5 ? 'HOLDS' : 'FAILS'; };
  for (const k in E) { const g = G[k][72], s = S[k]; console.log(`>> ${k}: ${verdict(k)}: ${g ? `${pc(g.all.hit)} of ${g.n}, z ${g.all.z.toFixed(2)}; since ${SPLIT} ${s ? `${pc(s.all.hit)} of ${s.n}` : 'none'}; against the 20 most alike ${pc(g.peer.hit)} (z ${g.peer.z.toFixed(2)})` : 'none'}`); }

  console.log('\n== only told (rule 6) =='); const e = E['as on the page'], show = (n, v) => { for (const h of HZ) console.log(row(n, h, grade(v, -1, h))); };
  show('page, Binance too', e.filter(([s, i]) => BN(s, i))); show('page, Binance not', e.filter(([s, i]) => bn[s][i] === bn[s][i] && !BN(s, i))); const b = E['BN, HL volume']; show('Binance, page not', b.filter(([s, i]) => !HL(s, i)));
  for (const [n, a, z] of [['-10 to -20% a year', -.2, -.1], ['-20 to -50%', -.5, -.2], ['-50% or less', -99, -.5]]) show(n, e.filter(([s, i]) => hl[s][i] > a && hl[s][i] <= z + (z === -.1 ? 1e-9 : 0)));
  // how long it is on, and what is left of it a day later
  const last = new Int32Array(syms.length).fill(-1e6), from = new Int32Array(syms.length), A = { 0: [], 6: [], 12: [], 24: [], 48: [] }, len = [], hours = new Int32Array(syms.length); for (let i = I0; i < N; i++) for (const s of list[i]) if (V['as on the page'](s, i)) { if (i - last[s] > 24) { if (hours[s]) len.push(hours[s]); hours[s] = 0; from[s] = i; } hours[s]++; A[i - from[s]]?.push([s, i]); last[s] = i; }
  for (const h of hours) if (h) len.push(h); console.log(`hours on within a spell: the middle one ${median(len)}, of ${len.length}`); for (const a in A) console.log(row(`still on after ${a} h`, 72, grade(A[a], -1, 72)));
  if (process.env.CASES) fs.writeFileSync(process.env.CASES, JSON.stringify(E));
}
