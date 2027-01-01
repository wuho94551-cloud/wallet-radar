// The conditions that were added after month_test.mjs had been written, in a single month: 새 상장 (nl), Bithumb's part in 업비트·빗썸 급증 (ub), and 강함 (two) with both. December 2026 is the first month that comes after them.
//   MONTH=2026-12 PAGE=research/rules_next.txt BITHUMB=<bt.bin> LISTINGS=<listings.json of this table> SPOT=<..> UPBIT=<..> UP=none SP=none ALSO=./upbit_test.mjs THEN=./spot_test.mjs LAST=./month_new.mjs
//   node research/backtest.mjs <hist.bin> none                                                                     (bt.bin from bithumb_fetch.mjs, listings.json from listing_fetch.mjs with DAILY=1, both for this table)
//
// WRITTEN DOWN BEFORE ANY FILE OF DECEMBER 2026 WAS OPENED (2027-01-01). Everything about 새 상장 and Bithumb was settled on months until November 2026.
//
// 1. What month_test.mjs says about the four old conditions stands by itself and comes first. This is the same count with the rules the site is to get (research/rules_next.txt): a case counts when it came up in the month and
//    its 3 days were over by the month's end, right is a coin that did worse than the middle of the others, the standard error counts whole stretches of 3 days.
// 2. nl, ub, two, and bt (a rush on Bithumb while Upbit's was not on within 24 hours) "held" when the share is less than 2 standard errors below the number that is to go on the page (69.8, 60.9, 61.8 and 61.1), "failed" when
//    it is further below. Fewer than 20 cases say nothing either way. 새 상장 comes up two or three times a month, so for it the month will most likely be a mere count.
// 3. What follows. Fewer than 20 cases: nothing, the count is told as it is. Failed: as in rule 4 of month_test.mjs, it stays until January has been graded and goes if it fails again. Wrong more often than right with z <= -2:
//    it does not go on the site now. Wrong more often than right at all: the user hears of it before they decide.
//
// RESULT, December 2026 (read once on 2027-01-01, results/21): nl 3 of 5 right (too few), ub 45 of 67 held, bt 19 of 25 held, two 51 of 74 held. Nothing stands in the way of putting them on the site.
// On the coins of the page alone: nl 1 of 2, ub 20 of 32, bt 8 of 12, two 23 of 35.
import fs from 'node:fs';
import { read as readBithumb } from './bithumb_test.mjs';

export default function (ctx) {
  const { T0, N, H, HZ, syms, list, mStart, mid, ret, grade, events, collect, seen, spot, I0 } = ctx, NOTE = { any: 56.8, up: 59, cx: 55.4, sp: 55.2, ub: 60.9, bt: 61.1, nl: 69.8, two: 61.8, bs: 63.1 };   // right after 3 days, 2023-01 to 2026-11
  const pc = v => (v * 100).toFixed(1) + '%', sum = v => v.reduce((a, b) => a + b, 0), at = m => Math.round((mStart[m] - T0) / H), name = m => new Date(mStart[m]).toISOString().slice(0, 7), M = mStart.slice(0, -1).map((_, m) => m).filter(m => at(m) >= I0);
  const { bt, of } = readBithumb(ctx), L = JSON.parse(fs.readFileSync(process.env.LISTINGS)), key = { bit: 'bithumb', cb: 'coinbase', bn: 'binance' }, began = {}; for (const k in key) began[k] = new Map(L[key[k]].map(o => [o.j, Math.round((o.first - T0) / H) + 1]));
  const where = (s, i) => { const o = {}, u = seen(s, i)?.h; if (u) o.up = u; for (const k in key) { const a = began[k].has(s) ? i - began[k].get(s) + 1 : 0; if (a >= 1) o[k] = a; } return o; };
  const upb = syms.map(() => new Uint8Array(N)); events(false, (s, i, q) => { if (q.down.some(d => d[1] === 'ub')) upb[s][i] = 1; }, seen, spot, where);
  const ev = events(false, null, seen, spot, where, bt), quiet = ([s, i]) => { for (let q = Math.max(0, i - 24); q <= i; q++) if (upb[s][q]) return false; return true; }; ev.bt = collect((s, i) => { const o = bt(s, i); return !!o && o.v >= 2e6 && o.x >= 5; }).filter(quiet);
  const cases = (E, m, h) => (E || []).filter(([, i]) => i >= at(m) && i < at(m + 1) && i + h <= at(m + 1));
  const share = (E, m, h) => {   // as in month_test.mjs
    const g = {}; for (const [s, i] of E) { const d = mid(s, i, h) - ret(s, i, h); (g[Math.floor((i - at(m)) / h)] ??= []).push(d > 0 ? 1 : d < 0 ? 0 : .5); } const b = Object.values(g), n = E.length, k = b.length; if (!n) return null;
    const p = sum(b.flat()) / n, off = c => sum(b.map(v => sum(v.map(x => x - c)) ** 2)); return { n, p, k, se: Math.sqrt(Math.max(n / 4, k > 1 ? off(p) * k / (k - 1) : 0)) / n, z: (p - .5) * n / Math.sqrt(Math.max(n / 4, off(.5))) };
  };
  const want = (process.env.MONTH || name(M.at(-1))).split(',');
  for (const m of M.filter(m => want.includes(name(m)))) {
    console.log(`\n== ${name(m)} with the new rules: ${list[at(m)].filter(s => of[s]).length} of ${list[at(m)].length} coins on Bithumb ==\nright after 24 h / 3 days / 7 days | after 3 days: to go on the page, standard errors apart, z against a coin flip | against coins that swing alike, against twins | the price itself no higher`); const R = {};
    for (const k in NOTE) { const r = HZ.map(h => share(cases(ev[k], m, h), m, h)), t = r[1], n = cases(ev[k], m, 0).length; if (!t) { console.log(k.padEnd(4), `came up ${n}, none graded`); continue; } const g = grade(cases(ev[k], m, 72), -1, 72), d = (t.p * 100 - NOTE[k]) / (t.se * 100); R[k] = { ...t, d };
      console.log(k.padEnd(4), `came up ${String(n).padStart(3)}, graded ${String(t.n).padStart(3)} |`, r.map(x => x ? pc(x.p) : '-').join(' / '), `| ${NOTE[k]}%, ${d > 0 ? '+' : ''}${d.toFixed(1)}, z ${t.z.toFixed(1)} (se ${pc(t.se)}, ${t.k} stretches) | ${g.peer ? pc(g.peer.hit) : '-'}, ${g.twin ? pc(g.twin.hit) : '-'} | ${pc(1 - g.up)}`); }
    for (const k of ['nl', 'ub', 'bt', 'two']) console.log(`>> new rules, ${k}: ${!R[k] || R[k].n < 20 ? 'too few cases' : R[k].d <= -2 ? 'FAILED' : 'held'}${R[k] ? ` (${+(R[k].p * R[k].n).toFixed(1)} of ${R[k].n} right, ${NOTE[k]}% to go on the page, ${R[k].d.toFixed(1)} standard errors)${R[k].p < .5 ? R[k].z <= -2 ? ', THE WRONG WAY ROUND' : ', more often wrong than right' : ''}` : ''}`);
    const day = i => new Date(T0 + i * H).toISOString().slice(5, 13), f = v => (v * 100).toFixed(1); for (const k of ['nl', 'bt']) console.log(`${k}: ${cases(ev[k], m, 0).map(([s, i]) => `${syms[s].slice(0, -4)} ${day(i)} ${HZ.map(h => i + h < N ? `${f(ret(s, i, h))} (${f(mid(s, i, h))})` : '-').join(' ')}${k === 'nl' ? ' ' + Object.entries(where(s, i)).filter(e => e[1] <= 12).map(e => e.join('')).join('+') : ''}`).join('; ') || 'none'}`);   // the coin's own change after 24 h, 3 and 7 days, and that of the middle coin
  }
}
