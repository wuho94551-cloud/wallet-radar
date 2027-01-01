// Do the rules still hold in a month that came after them? Grades single months, the first of them December 2026, on which nothing was picked or confirmed.
//   MONTH=2026-12 SPOT=<...> UPBIT=<...> UP=none SP=none ALSO=./upbit_test.mjs THEN=./spot_test.mjs LAST=./month_test.mjs node research/backtest.mjs <hist.bin> none
//   (the tables start four months before the month: three for the 90-day range, and one to know what was on already when the month began)
//
// WRITTEN DOWN BEFORE ANY FILE OF DECEMBER 2026 WAS OPENED (2027-01-01)
//
// What is known already: this morning the live scorecard was looked at. Of the signals the site had logged up to 28 December, 34 that say a coin will fall behind had
// their result after 3 days, and 19 of them had gone that way. Those cases are part of December, so this is not a second opinion on them but the same month with more
// coins. Nothing on the site was changed because of them. November is used to try out the code; the numbers on the page contain it.
//
// 1. Graded are the rules the site has today (index.html at b1edba1): 급등 (up), 개인 몰림 (cx), 숏 쏠림 (sp), 업비트 급증 (ub) and 강함 (two), by the code that made the
//    page's numbers, on the same kind of list: the 200 coins that traded most in the month before, down to TESTED. Right is a coin that did worse than the middle of
//    the others 3 days later. A case counts when it came up in the month and its 3 days were over by the month's end. Nothing is picked, nothing is left out afterwards.
// 2. December as a whole: every case of any condition is right more than half of the time with z >= 1.64. If not, December by itself cannot be told from a coin flip.
// 3. Each condition and 강함: it "held" when its share is less than 2 standard errors below the number on the page, and "failed" when it is further below. With fewer
//    than 20 cases it says nothing either way. The standard error counts whole stretches of 3 days, as everywhere here, and is never smaller than that of coin flips.
// 4. What follows from it. The result goes on the page whatever it is. A condition that failed stays until January has been graded the same way and goes if it fails
//    again: with five of them one may well fail by chance. One that was wrong more often than right, with z <= -2, is put to the user at once. If everything held,
//    nothing changes.
// 5. Nothing new is taken from December. The rush on spot of ten times or more with nothing else on (62% since 2025 in results/19, seen by the way and therefore not
//    used) is counted from this month on and looked at when there are 100 new cases.
// 6. For comparison the numbers of the page are split by month (SERIES=1, on the long table): in how many months was each condition right more than half of the time?
//    Nothing is decided by that.
//
// RESULT, December 2026 (read once on 2027-01-01, results/21): 2 is met, 243 of 418 right after 3 days (58.1%, z 2.60). 3: nothing failed (급등 59.2% of 314, 개인 몰림 48.8% of 43, 숏 쏠림 55.1% of 107, 업비트 급증 66.0% of 47,
// 강함 69.8% of 63). So nothing changes. On the coins of the page alone 103 of 194 were right (53.1%, z 0.69), which by itself cannot be told from a coin flip; the page says so. 5: 2 of 2 (November 2 of 3).
import fs from 'node:fs';

export default function ({ T0, N, H, HZ, syms, D, list, mStart, mid, ret, grade, events, collect, seen, spot, times, B, I0 }) {
  const PAGE = { any: 56.7, up: 59, cx: 55.4, sp: 55.2, ub: 59.7, two: 61.7, bs: 63.1, nl: 72.5 };   // right after 3 days, 2023-01 to 2026-11
  const pc = v => (v * 100).toFixed(1) + '%', sum = v => v.reduce((a, b) => a + b, 0), at = m => Math.round((mStart[m] - T0) / H), name = m => new Date(mStart[m]).toISOString().slice(0, 7), M = mStart.slice(0, -1).map((_, m) => m).filter(m => at(m) >= I0);
  const on = {}, ev = events(false, (s, i, q) => { for (const [, k] of q.down) { const o = (on[k] ??= {})[s] ??= []; if (o.length && o.at(-1)[1] === i - 1) o.at(-1)[1] = i; else o.push([i, i]); } }, seen, spot);
  const cases = (E, m, h) => (E || []).filter(([, i]) => i >= at(m) && i < at(m + 1) && i + h <= at(m + 1));

  // how many fell behind the middle of the others, the standard error of that share, and how far it is from a coin flip
  const share = (E, m, h) => {
    const g = {}; for (const [s, i] of E) { const d = mid(s, i, h) - ret(s, i, h); (g[Math.floor((i - at(m)) / h)] ??= []).push(d > 0 ? 1 : d < 0 ? 0 : .5); } const b = Object.values(g), n = E.length, k = b.length; if (!n) return null;
    const p = sum(b.flat()) / n, off = c => sum(b.map(v => sum(v.map(x => x - c)) ** 2)); return { n, p, k, se: Math.sqrt(Math.max(n / 4, k > 1 ? off(p) * k / (k - 1) : 0)) / n, z: (p - .5) * n / Math.sqrt(Math.max(n / 4, off(.5))) };
  };

  const K = ['any', 'up', 'cx', 'sp', 'ub', 'two'], ALL = [...K, 'bs', 'nl', ...K.slice(1).flatMap(k => [k + ' high', k + ' below'])], want = (process.env.MONTH || name(M.at(-1))).split(',');
  for (const m of M.filter(m => want.includes(name(m)))) {
    const a = at(m), b = at(m + 1), days = []; for (let i = a; i + 72 <= b; i += 24) days.push(list[i].map(s => ret(s, i, 72)).sort((x, y) => x - y)); const any = days.flat(), btc = syms.indexOf('BTCUSDT');
    console.log(`\n== ${name(m)}: ${(sum(list.slice(a, b).map(l => l.length)) / (b - a)).toFixed(1)} coins an hour; cases whose time was over by ${new Date(T0 + b * H).toISOString().slice(0, 16)} UTC ==`);
    { const L = list[a], miss = f => { let n = 0, end = 0; for (const s of L) { for (let i = a; i < b; i++) n += !(D[f][s][i] === D[f][s][i]); end += D[f][s][b - 1] === D[f][s][b - 1]; } return `${f} ${pc(1 - n / L.length / (b - a))}, ${end} at the end`; }; console.log(`how much of it is there, for the ${L.length} coins on the list when it began: ${['px', 'oi', 'gl', 'tp', 'fund'].map(miss).join('; ')}`); }
    console.log(`any coin, looked at once a day: no higher after 3 days in ${pc(any.filter(v => !(v > 0)).length / any.length)} of ${any.length}, the middle coin made ${pc(sum(days.map(v => v[v.length >> 1])) / days.length)} in 3 days; BTC over the month ${btc < 0 ? '-' : pc(ret(btc, a, b - a))}`);
    console.log('right after 24 h / 3 days / 7 days | after 3 days: on the page, how many standard errors apart, z against a coin flip | against coins that swing alike, against twins | how far behind: the middle case, on average | the price itself no higher');
    const R = {}; for (const k of ALL) {
      const r = HZ.map(h => share(cases(ev[k], m, h), m, h)), t = r[1], n = cases(ev[k], m, 0).length; if (!t) { console.log(k.padEnd(10), `came up ${n}, none graded`); continue; } const g = grade(cases(ev[k], m, 72), -1, 72), d = PAGE[k] && (t.p * 100 - PAGE[k]) / (t.se * 100); R[k] = { ...t, d };
      console.log(k.padEnd(10), `came up ${String(n).padStart(3)}, graded ${String(t.n).padStart(3)} |`, r.map(x => x ? pc(x.p) : '-').join(' / '), `| ${PAGE[k] ? `${PAGE[k]}%, ${d > 0 ? '+' : ''}${d.toFixed(1)}, ` : ''}z ${t.z.toFixed(1)} (se ${pc(t.se)}, ${t.k} stretches) | ${g.peer ? pc(g.peer.hit) : '-'}, ${g.twin ? pc(g.twin.hit) : '-'} | ${pc(g.all.med)}, ${pc(g.all.mean)} | ${pc(1 - g.up)}`);
    }
    if (R.any) console.log(`\n>> rule 2: ${R.any.p > .5 && R.any.z >= 1.64 ? 'met' : 'NOT met'} (${pc(R.any.p)} of ${R.any.n}, z ${R.any.z.toFixed(2)})`);
    for (const k of K.slice(1)) console.log(`>> rule 3, ${k}: ${!R[k] || R[k].n < 20 ? 'too few cases' : R[k].d <= -2 ? 'FAILED' : 'held'}${R[k] ? ` (${pc(R[k].p)} of ${R[k].n}, ${PAGE[k]}% on the page, ${R[k].d.toFixed(1)} standard errors)${R[k].n >= 20 && R[k].z <= -2 ? ', THE WRONG WAY ROUND' : ''}` : ''}`);
    const ten = cases(collect(times(10)).filter(([s, i]) => !(B[s][i] & 1)), m, 0), t10 = share(cases(ten, m, 72), m, 72); console.log(`rule 5, the count: a rush on spot of ten times or more with nothing else on came up ${ten.length} times${t10 ? `, right ${t10.p * t10.n} of ${t10.n} after 3 days` : ''}`);
  }

  if (process.env.SERIES) {
    const S = Object.fromEntries(K.map(k => [k, M.map(m => { const t = share(cases(ev[k], m, 72), m, 72); return t ? [Math.round(t.p * t.n), t.n] : [0, 0]; })])); console.log('\n== month by month, right after 3 days (cases) =='); M.forEach((m, j) => console.log(name(m), K.map(k => { const [a, n] = S[k][j]; return `${k} ${n ? pc(a / n).padStart(6) : '-'.padStart(6)} (${n})`.padEnd(20); }).join(' ')));
    for (const k of K) { const v = S[k].filter(x => x[1] >= 10).map(x => x[0] / x[1]).sort((a, b) => a - b), q = p => pc(v[Math.round(p * (v.length - 1))]); console.log(`${k}: more than half right in ${v.filter(x => x > .5).length} of ${v.length} months with ten cases or more; lowest ${q(0)}, a tenth below ${q(.1)}, middle ${q(.5)}, a tenth above ${q(.9)}, highest ${q(1)}`); }
    console.log('SERIES ' + JSON.stringify({ from: name(M[0]), ...S }));
  }

  // every case and every hour a condition was on, to lay next to what the site has logged: one line for each month
  if (process.env.CASES) {
    const coin = s => syms[s].slice(0, -4), t = i => T0 + i * H, f = v => +v.toFixed(4);
    fs.writeFileSync(process.env.CASES, M.filter(m => want.includes(name(m))).map(m => { const a = at(m), b = at(m + 1); return JSON.stringify({ month: name(m), from: t(a), to: t(b), list: list[a].map(coin),
      ev: Object.fromEntries([...K, 'bs', 'nl'].filter(k => ev[k]).map(k => [k, ev[k].filter(([, i]) => i >= a && i < b).map(([s, i]) => [coin(s), t(i), ...HZ.map(h => i + h < N ? [f(ret(s, i, h)), f(mid(s, i, h))] : null)])])),
      on: Object.fromEntries(Object.entries(on).map(([k, o]) => [k, Object.fromEntries(Object.entries(o).map(([s, v]) => [coin(s), v.filter(x => x[1] >= a && x[0] < b).map(x => x.map(t))]).filter(x => x[1].length))])) }); }).join('\n') + '\n');
  }
}
