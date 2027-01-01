// Does a coin fall behind right after it has been listed on another large exchange?
//   LISTINGS=<listings.json> SPOT=<..> UPBIT=<..> UP=none SP=none ALSO=./upbit_test.mjs THEN=./spot_test.mjs LAST=./listing_test.mjs LI=check,pick SPLIT=2025-07-01 node research/backtest.mjs <hist.bin> none
//
// WRITTEN DOWN BEFORE ANY LISTING TIME WAS GATHERED (2027-01-01)
//
// What is known: on Upbit coins fall behind right after their first trade. Of 68 listings since 2023 82% were behind the other coins a day later (upbit_test.mjs, results/13 and 14). On the site 업비트 상장
// stands next to a condition and not by itself, because it had come up only 23 times with none of them on. Nothing has been looked at for any other exchange.
//
// 1. The cases: a coin on the futures list has its first trade on Bithumb (won), Coinbase (dollars) or Binance's spot market (USDT). It is judged from the end of that first hour, as on Upbit. Left out are
//    coins that Upbit had listed within the 48 hours before, the site knows those already. Four conditions, `bithumb`, `coinbase`, `binance` and `any of them`, without any threshold; all say that it falls behind.
// 2. They are judged against their twins after 24 h, because on Upbit most of it was over after a day.
// 3. First 2023-01 to 2025-06. A condition goes on with at least 30 cases, z >= 1.64 after 24 h, and right more than half of the time after 3 days too.
// 4. What goes on is tried once on 2025-07 to 2026-11. It holds up with at least 20 cases, z >= 2.24 after 24 h (0.05 / 4, one-sided), and right more than half of the time after 3 days.
//    Fewer than 20 cases say nothing, and then it waits for new months.
// 5. On the site what holds up counts like 업비트 상장 does now, in the first 12 hours and next to one of the conditions, if over all years such cases are at least 20 and right at least 58.7% of the time
//    against the whole list after 3 days (강함 less 3 points). `새 상장` becomes a condition of its own if, while none of the four is on, the listings on the exchanges that held up and on Upbit together are
//    right at least 53% of the time against the coins of similar volatility after 3 days with z >= 2 and at least 50 cases, and more than half of the time since July 2025.
// 6. If nothing holds up, nothing changes on the site but the record of what was tried.
//
// The record (2027-01-01, research/listings.json, gathered before anything was graded): of the coins on the list 93 had their first trade on Bithumb, 44 on Coinbase, 18 on Binance's spot market. Markets that
// Bithumb has taken down are missing. An hour after the first trade the middle coin was up 6%, 3% and 13% on the day.
//
// PICKED (after the months until June 2025 had been graded and before the later ones were opened): `bithumb` (right against its twins after 24 h 65.1% of 63, z 2.4; after 3 days 61.9%) and `any of them`
// (64.4% of 101, z 2.9; 65.3%) go on. `coinbase` (64.3% of 28) and `binance` (60.0% of 10) have fewer than 30 cases and stay behind by themselves, inside `any of them` they still count.
//
// RESULT (2027-01-01, opened once, results/25): both HOLD UP. `bithumb` since July 2025 73.1% of 26 against its twins after 24 h (z 2.27, 2.24 was asked), 73.1% after 3 days; `any of them` 71.4% of 49 (z 3.00),
// 73.5% after 3 days. Rule 5: next to one of the four in the first 12 h 70.2% of 57 against the whole list after 3 days (58.7% was asked; 56.6% without a listing), and with none of them on, with Upbit, 60.0% of 130
// against coins of similar volatility (z 2.28; 53% and 2 were asked), 61.4% of 44 since July 2025. So `새 상장` is a condition of its own: in the first 12 h after the first trade on any of the four exchanges
// (rules_next.txt, parts `page` and `tail`). There it came up 215 times and was right 74.0%, 69.8% and 70.8% of the time; a short had 2.0%, 2.9% and 4.8% left after funding, the first signal with anything left,
// and in 6 cases out of 100 the coin stood 20% or more higher after 3 days. Calling it 강함 by itself was decided after seeing this: it did better than two conditions at once in both stretches (68.7% and 71.4%
// after 3 days, against 61.9% and 61.9%). Counted again with recount_rules.py and taker_recount.py: the same, once both take the same one of two coins that are equally close.
import fs from 'node:fs';

export default function (ctx) {
  const { T0, N, H, HZ, syms, list, grade, row, events, collect, seen, spot, split, SPLIT, I0, median, ratio, fill, report, cost } = ctx, PARTS = (process.env.LI || 'check').split(','), L = JSON.parse(fs.readFileSync(process.env.LISTINGS)), X = ['bithumb', 'coinbase', 'binance'], pc = v => (v * 100).toFixed(1) + '%', day = i => new Date(T0 + i * H).toISOString().slice(0, 10), name = s => syms[s].slice(0, -4);
  if (L.T0 !== T0) throw new Error('the listing times belong to another table');
  const at = {}; for (const x of X) at[x] = new Map(L[x].map(o => [o.j, Math.round((o.first - T0) / H) + 1]));   // the row in which the first hour has just ended
  const on = syms.map(() => new Uint8Array(N)); events(false, (s, i, q) => { on[s][i] = q.down.length; }, seen, spot);
  const age = (x, s, i) => at[x].has(s) ? i - at[x].get(s) + 1 : 0, upb = (s, i) => { const h = seen(s, i)?.h; return h >= 1 && h <= 48; }, fresh = (xs, h) => (s, i) => !upb(s, i) && xs.some(x => age(x, s, i) === h);
  const C = { bithumb: fresh(['bithumb'], 1), coinbase: fresh(['coinbase'], 1), binance: fresh(['binance'], 1), 'any of them': fresh(X, 1) };
  const show = (n, e, b = N) => { const o = {}; for (const h of HZ) { o[h] = grade(e.filter(x => x[1] + h < b), -1, h); console.log(row(n, h, o[h])); } return o; }, num = (g, k) => g?.[k] ? `${pc(g[k].hit)} of ${g[k].n}, z ${g[k].z.toFixed(2)}` : 'none';

  if (PARTS.includes('check')) {   // the times by themselves and what came before them, nothing of what came after
    for (const x of X) {
      const A = L[x].filter(o => at[x].get(o.j) >= I0 && at[x].get(o.j) < N), on1 = A.filter(o => list[at[x].get(o.j)].includes(o.j)), e = collect(C[x]), by = {}; for (const o of on1) { const k = day(at[x].get(o.j)).slice(0, 4) + (day(at[x].get(o.j)).slice(5, 7) < '07' ? 'a' : 'b'); by[k] = (by[k] || 0) + 1; }
      console.log(`\n== ${x}: ${A.length} first trades since ${day(I0)}, ${on1.length} of coins on the list, ${on1.length - e.length} left out because Upbit had listed them within 48 h before ==\nby half-years ${Object.entries(by).map(a => a.join(' ')).join(', ')} | price there against the contract, the middle ${pc(median(on1.map(o => o.d)))}`);
      const up = e.map(([s, i]) => ratio(fill[s], i, 24)).filter(v => v === v); console.log(`the 24 h before the end of the first hour: the middle ${pc(median(up))}, up 15% or more ${pc(up.filter(v => v >= .15).length / up.length)} | one of the site's conditions on: ${pc(e.filter(([s, i]) => on[s][i]).length / e.length)}`);
      console.log(on1.map(o => `${o.u} ${new Date(o.first).toISOString().slice(2, 13)}`).join(', '));
    }
    const a = collect(C['any of them']); console.log(`\nany of them: ${a.length} cases, ${a.filter(e => e[1] < split).length} before ${SPLIT}, ${a.filter(e => e[1] >= split).length} since`);
  }
  if (PARTS.includes('pick')) {
    console.log(`\n== four conditions, before ${SPLIT} ==`); const go = []; for (const k in C) { const g = show(k, collect(C[k], I0, split), split), t = g[24]?.twin, yes = t?.n >= 30 && t.z >= 1.64 && g[72].twin.hit > .5; console.log(`>> ${k}: ${num(g[24], 'twin')} against twins after 24 h, ${num(g[72], 'twin')} after 3 days | ${yes ? 'GOES ON' : 'stays behind'}`); if (yes) go.push(k); }
    console.log('goes on: ' + (go.join(';') || 'nothing'));
  }
  const NAMES = (process.env.NAMES || '').split(';').filter(k => C[k]);
  if (PARTS.includes('confirm')) for (const k of NAMES) { console.log(`\n== opened once, ${SPLIT} to ${day(N - 1)}: ${k} ==`); const g = show(k, collect(C[k], split, N)), t = g[24]?.twin; console.log(`>> ${k}: ${!(t?.n >= 20) ? 'TOO FEW, says nothing' : t.z >= 2.24 && g[72].twin.hit > .5 ? 'HOLDS UP' : 'does not hold up'}: ${num(g[24], 'twin')} against twins after 24 h, ${num(g[72], 'twin')} after 3 days`); }
  if (PARTS.includes('site')) {   // rule 5
    const xs = X.filter(x => NAMES.includes(x) || NAMES.includes('any of them')), within = (s, i) => !upb(s, i) && xs.some(x => age(x, s, i) >= 1 && age(x, s, i) <= 12), U = (s, i) => seen(s, i)?.h === 1;
    console.log(`\n== rule 5: ${xs.join(', ')} ==`); const b = show('first 12 h, one condition on', collect((s, i) => on[s][i] === 1 && within(s, i))), o = show('one condition, no listing', collect((s, i) => on[s][i] === 1 && !within(s, i) && !upb(s, i))), ok = b[72]?.all?.n >= 20 && b[72].all.hit >= .587;
    console.log(`>> next to a condition: ${ok ? 'counts' : 'does NOT count'}: ${num(b[72], 'all')} against the whole list, ${num(o[72], 'all')} without a listing`);
    const e = collect((s, i) => !on[s][i] && (U(s, i) || fresh(xs, 1)(s, i))), a = show('nothing else on, with Upbit', e), c = show('the same, since', e.filter(q => q[1] >= split)), p = a[72]?.peer, yes = p?.n >= 50 && p.hit >= .53 && p.z >= 2 && c[72]?.peer?.hit > .5;
    console.log(`>> by itself: ${yes ? 'becomes a condition' : 'does NOT become a condition'}: ${num(a[72], 'peer')} against peers, since ${SPLIT} ${num(c[72], 'peer')}`);
    console.log('\n== how long does it last? =='); for (const h of [1, 2, 3, 6, 12, 18, 24, 48]) show(`${h} h after the first trade`, collect(fresh(xs, h)));
  }
  if (PARTS.includes('page')) {   // the numbers for the page, with the rules it gets (PAGE): `nl` is a fifth condition there, in the first 12 h on any of the four exchanges
    const key = { bit: 'bithumb', cb: 'coinbase', bn: 'binance' }, where = (s, i) => { const o = {}, u = seen(s, i)?.h; if (u) o.up = u; for (const k in key) { const a = age(key[k], s, i); if (a >= 1) o[k] = a; } return o; };
    const ev = events(false, null, seen, spot, where); if (!PARTS.includes('tail')) { report(ev); cost(ev); }
    if (PARTS.includes('tail')) {   // only to describe it: how far the price itself went, and which cases there were lately
      const q = (v, p) => v[Math.min(v.length - 1, Math.floor(p * v.length))], back = (s, i, h) => fill[s][i + h] / fill[s][i] - 1; console.log('\n== how far did the price go after 새 상장? ==');
      for (const h of HZ) { const v = ev.nl.filter(e => e[1] + h < N).map(([s, i]) => back(s, i, h)).sort((a, b) => a - b), part = f => pc(v.filter(f).length / v.length); console.log(`${h} h, ${v.length}: lowest ${pc(v[0])}, tenth ${pc(q(v, .1))}, quarter ${pc(q(v, .25))}, middle ${pc(q(v, .5))}, three quarters ${pc(q(v, .75))}, nine tenths ${pc(q(v, .9))}, highest ${pc(v.at(-1))} | up 10% or more ${part(x => x >= .1)}, up 20% or more ${part(x => x >= .2)}, down 10% or more ${part(x => x <= -.1)}, down 20% or more ${part(x => x <= -.2)}`); }
      for (const [s, i] of ev.nl) console.log(`CASE ${syms[s]} ${new Date(T0 + i * H).toISOString().slice(0, 13)} ${Object.entries(where(s, i)).map(a => a.join(':')).join(',')} ${HZ.map(h => i + h < N ? pc(back(s, i, h)) : '-').join(' ')}`);
    }
  }
  if (PARTS.includes('all')) { console.log('\n== all years, for the page =='); for (const k in C) show(k, collect(C[k])); }
}
