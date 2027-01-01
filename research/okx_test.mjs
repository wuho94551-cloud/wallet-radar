// Does a coin fall behind right after it has been listed on OKX or on Kraken, as it does after Upbit, Bithumb, Coinbase and Binance's spot market?
//   MORE=<more.json of okx_fetch.mjs> LISTINGS=research/listings.json PAGE=research/rules_next.txt UPBIT=<..> SPOT=<..> UP=none SP=none ALSO=./upbit_test.mjs THEN=./spot_test.mjs LAST=./okx_test.mjs OK=check,pick SPLIT=2025-07-01
//   node research/backtest.mjs <hist.bin> none
//
// WRITTEN DOWN BEFORE ANY LISTING TIME ON THESE TWO WAS GATHERED (2027-01-01)
//
// Why: 새 상장 is the best down signal the site has, but it comes only two or three times a month. OKX and Kraken are the next largest exchanges that tell openly when a market began. (Bybit does not answer
// machines in the US, and the smaller ones list a coin before Binance's futures do, or nobody notices.) Nothing has been looked at for either of them.
//
// 1. The cases: a coin on the futures list has its first trade on OKX (USDT, USDC or USD) or on Kraken (dollars or euros). It is judged from the end of that first hour. Left out are coins that Upbit, Bithumb,
//    Coinbase or Binance's spot market had listed within the 48 hours before, the site knows those already. Three conditions, `okx`, `kraken` and `either`, no thresholds; all say that the coin falls behind.
// 2. They are judged against their twins (the 12 listed coins closest in volatility, 24 h and 7 day return) after 24 h, as the others were.
// 3. First 2023-01 to 2025-06. A condition goes on with at least 30 cases, z >= 1.64 after 24 h, and right more than half of the time after 3 days too.
// 4. What goes on is tried once on 2025-07 to 2026-11. It holds up with at least 20 cases, z >= 2.13 after 24 h (0.05 / 3, one-sided), and right more than half of the time after 3 days.
// 5. An exchange that holds up (by itself, or inside `either` if only that does) joins 새 상장 if over all years it is right at least 60% of the time against the whole list after 3 days, because 새 상장 is 강함 by
//    itself and two conditions at once reach 62%, and if with none of the site's five conditions on it is right at least 53% of the time against the coins of similar volatility after 3 days with z >= 2 and at
//    least 50 cases. If it holds up and fails this, it is only written down.
// 6. If nothing holds up, the page says under 시험해 보고 뺀 것 that only the four exchanges count.
//
// RESULT (2027-01-01, research/results/30): nothing went on. OKX 12 cases, too few; Kraken 60.0% of 45 against twins after 24 h, z 1.34. The months since July 2025 were not opened.
import fs from 'node:fs';

export default function (ctx) {
  const { T0, N, H, HZ, syms, list, grade, row, events, collect, seen, spot, split, SPLIT, I0, median, ratio, fill } = ctx, PARTS = (process.env.OK || 'check').split(','), L = JSON.parse(fs.readFileSync(process.env.LISTINGS)), M = JSON.parse(fs.readFileSync(process.env.MORE)), X = ['okx', 'kraken'];
  const pc = v => (v * 100).toFixed(1) + '%', day = i => new Date(T0 + i * H).toISOString().slice(0, 10), key = { bit: 'bithumb', cb: 'coinbase', bn: 'binance' }; if (L.T0 !== T0 || M.T0 !== T0) throw new Error('the listing times belong to another table');
  const rows = A => new Map(A.map(o => [o.j, Math.round((o.first - T0) / H) + 1])), at = {}, old = {}; for (const x of X) at[x] = rows(M[x]); for (const k in key) old[k] = rows(L[key[k]]);   // the row in which the first hour has just ended
  const where = (s, i) => { const o = {}, u = seen(s, i)?.h; if (u) o.up = u; for (const k in key) { const a = old[k].get(s); if (a <= i) o[k] = i - a + 1; } return o; };
  const on = syms.map(() => new Uint8Array(N)); events(false, (s, i, q) => { on[s][i] = q.down.length; }, seen, spot, where);
  const age = (x, s, i) => at[x].has(s) ? i - at[x].get(s) + 1 : 0, known = (s, i) => Object.values(where(s, i)).some(h => h >= 1 && h <= 48), fresh = (xs, h) => (s, i) => !known(s, i) && xs.some(x => age(x, s, i) === h);
  const C = { okx: fresh(['okx'], 1), kraken: fresh(['kraken'], 1), either: fresh(X, 1) };
  const show = (n, e, b = N) => { const o = {}; for (const h of HZ) { o[h] = grade(e.filter(x => x[1] + h < b), -1, h); console.log(row(n, h, o[h])); } return o; }, num = (g, k) => g?.[k] ? `${pc(g[k].hit)} of ${g[k].n}, z ${g[k].z.toFixed(2)}` : 'none';

  if (PARTS.includes('check')) for (const x of X) {   // the times by themselves and what came before them, nothing of what came after
    const A = M[x].filter(o => at[x].get(o.j) >= I0 && at[x].get(o.j) < N), on1 = A.filter(o => list[at[x].get(o.j)].includes(o.j)), e = collect(C[x]), by = {}; for (const o of on1) { const k = day(at[x].get(o.j)).slice(0, 4) + (day(at[x].get(o.j)).slice(5, 7) < '07' ? 'a' : 'b'); by[k] = (by[k] || 0) + 1; }
    console.log(`\n== ${x}: ${A.length} first trades since ${day(I0)}, ${on1.length} of coins on the list, ${on1.length - e.length} left out because another exchange had listed them within 48 h before; ${e.filter(q => q[1] < split).length} before ${SPLIT}, ${e.filter(q => q[1] >= split).length} since ==\nby half-years ${Object.entries(by).map(a => a.join(' ')).join(', ')} | price there against the contract, the middle ${pc(median(on1.map(o => o.d)))}`);
    const up = e.map(([s, i]) => ratio(fill[s], i, 24)).filter(v => v === v); console.log(`the 24 h before the end of the first hour: the middle ${pc(median(up))}, up 15% or more ${pc(up.filter(v => v >= .15).length / up.length)} | one of the site's conditions on: ${pc(e.filter(([s, i]) => on[s][i]).length / e.length)}`);
    console.log(on1.map(o => `${o.u} ${new Date(o.first).toISOString().slice(2, 13)}`).join(', '));
  }
  if (PARTS.includes('pick')) {
    console.log(`\n== three conditions, before ${SPLIT} ==`); const go = []; for (const k in C) { const g = show(k, collect(C[k], I0, split), split), t = g[24]?.twin, yes = t?.n >= 30 && t.z >= 1.64 && g[72].twin.hit > .5; console.log(`>> ${k}: ${num(g[24], 'twin')} against twins after 24 h, ${num(g[72], 'twin')} after 3 days | ${yes ? 'GOES ON' : 'stays behind'}`); if (yes) go.push(k); }
    console.log('goes on: ' + (go.join(';') || 'nothing'));
  }
  const NAMES = (process.env.NAMES || '').split(';').filter(k => C[k]);
  if (PARTS.includes('confirm')) for (const k of NAMES) { console.log(`\n== opened once, ${SPLIT} to ${day(N - 1)}: ${k} ==`); const g = show(k, collect(C[k], split, N)), t = g[24]?.twin; console.log(`>> ${k}: ${!(t?.n >= 20) ? 'TOO FEW, says nothing' : t.z >= 2.13 && g[72].twin.hit > .5 ? 'HOLDS UP' : 'does not hold up'}: ${num(g[24], 'twin')} against twins after 24 h, ${num(g[72], 'twin')} after 3 days`); }
  if (PARTS.includes('site')) for (const k of NAMES) {   // rule 5
    const xs = k === 'either' ? X : [k]; console.log(`\n== rule 5: ${k} ==`); const g = show(k + ', all years', collect(C[k])), e = collect((s, i) => !on[s][i] && fresh(xs, 1)(s, i)), a = show('nothing else on', e), c = show('the same, since', e.filter(q => q[1] >= split)), p = a[72]?.peer, yes = g[72].all.hit >= .6 && p?.n >= 50 && p.hit >= .53 && p.z >= 2;
    console.log(`>> ${k}: ${yes ? 'JOINS 새 상장' : 'does NOT join'}: ${num(g[72], 'all')} against the whole list, with nothing else on ${num(a[72], 'peer')} against peers, since ${SPLIT} ${num(c[72], 'peer')}`);
    console.log('how long does it last?'); for (const h of [1, 2, 3, 6, 12, 18, 24, 48]) show(`${h} h after the first trade`, collect(fresh(xs, h)));
  }
}
