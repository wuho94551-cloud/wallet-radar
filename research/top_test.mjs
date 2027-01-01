// Was it the top? How far a coin still went up, and how far down, after each of the site's conditions.
//   the environment of listing.yml, with LAST=./top_test.mjs PAGE=research/rules_next.txt: node research/backtest.mjs <hist.bin> none
//
// WRITTEN DOWN BEFORE THE FIRST RUN (2027-01-01). Until now a signal was only held against the other coins. Somebody who holds the coin asks something else: does it go higher from here, or is this it?
// No condition is picked or changed here, they are the five on the page (rules_next.txt) with all cases since 2023-01. So the same years may be used once more, but these questions are fixed:
//
// 1. Which came first within 30 days of the signal: 10% below the price at the signal, or 10% above it? By the highest and lowest price of each hour. Neither, or both in the same hour, is counted apart.
// 2. The yardstick is the same question for the 20 coins of similar volatility at the same hour. `ahead` is how much more often (in percentage points) the signal's coin went down first, a tie being half.
// 3. A condition tells something about the top when `ahead` is above 0 with t >= 2 (whole stretches of 30 days) over all years and above 0 both before and since 2025-07. This is looked at for the conditions in the
//    upper third of the 90-day range (고점), below it (하락 주의), and both together; what the page says is taken from both together unless the two differ by more than 2 standard errors.
// 4. The page gets, for every condition, how many times out of 100 the 10% down and the 10% up came first, next to those of similar coins, whatever they are. If rule 3 is not met the page says that
//    it was no different from similar coins.
// 5. Only described, not for the page unless rule 3 is met: 5% and 20% instead of 10%, and the highest and lowest price within 3, 7 and 30 days.
//
// RESULT (2027-01-01): the signals do not tell a top. In the upper third of the range, 고점, 10% down came before 10% up in 51.1% of 5,714 cases, and in 51.7% for coins that swing as much. Below it, 하락 주의,
// 51.3% of 13,888 against 49.6% (t 2.8). By condition: 급등 51.1% against 51.1%, 개인 몰림 53.0% against 51.1% (t 1.9), 업비트 급증 49.2% against 47.9%, two at once 52.2% against 50.8%: no different.
// 숏 쏠림 tells a little, 52.1% against 48.9% (t 5.1, in both stretches), and 새 상장 a lot: 62.9% of 210 against 50.3% (t 4.8, 62.6% until June 2025 and 63.3% since).
// Falling behind most coins after a jump (58 to 59 times out of 100) is what coins do that swing a lot: many small losses and a few large gains. It is not a sign that the price has seen its top.
// With 5% and 20% it is the same picture. Counted again with top_recount.py: the same. 고점 and 하락 주의 of all conditions together were added to this file after the first run, when only the second count had them.
import fs from 'node:fs';

export default async function (ctx) {
  const { T0, N, H, syms, D, list, events, seen, spot, split, SPLIT, I0, peers, median, mean } = ctx, pc = (v, d = 1) => v === v ? (v * 100).toFixed(d) + '%' : '-';
  const L = JSON.parse(fs.readFileSync(process.env.LISTINGS)), key = { bit: 'bithumb', cb: 'coinbase', bn: 'binance' }, at = {}; for (const x of Object.values(key)) at[x] = new Map(L[x].map(o => [o.j, Math.round((o.first - T0) / H) + 1]));
  const where = (s, i) => { const o = {}, u = seen(s, i)?.h; if (u) o.up = u; for (const k in key) { const a = at[key[k]].get(s); if (a <= i) o[k] = i - a + 1; } return o; };
  const bt = process.env.BITHUMB && (await import('./bithumb_test.mjs')).read(ctx).bt;   // with BITHUMB=<bt-0.bin,...> its rushes count as well, if the rules in PAGE know them
  const LONG = 720, all = { 'any high': [], 'any below': [] }, last = { 'any high': {}, 'any below': {} };   // 고점 and 하락 주의, whichever condition it is
  const ev = events(false, (s, i, q) => { if (!q.down.length) return; const k = q.high ? 'any high' : 'any below'; if (!(i - last[k][s] <= 24)) all[k].push([s, i]); last[k][s] = i; }, seen, spot, where, bt); Object.assign(ev, all);
  // what came first within 30 days: 1 down, 0 up, .5 both in one hour or neither; and after how many hours
  const first = (s, i, b) => { const p = D.px[s][i], up = p * (1 + b), dn = p * (1 - b), hi = D.hi[s], lo = D.lo[s], e = Math.min(N - 1, i + LONG); for (let j = i + 1; j <= e; j++) { const u = hi[j] >= up, d = lo[j] <= dn; if (u || d) return [u && d ? .5 : d ? 1 : 0, j - i]; } return [.5, 0]; };
  const far = (s, i, w) => { const p = D.px[s][i], hi = D.hi[s], lo = D.lo[s]; let a = p, b = p; for (let j = i + 1; j <= i + w; j++) { if (hi[j] > a) a = hi[j]; if (lo[j] < b && lo[j] > 0) b = lo[j]; } return [a / p - 1, b / p - 1]; };
  const t = (v, when) => { const n = v.length, m = mean(v), B = {}; v.forEach((x, k) => { const b = Math.floor(when[k] / LONG); B[b] = (B[b] || 0) + x - m; }); const se = Math.sqrt(Object.values(B).reduce((a, x) => a + x * x, 0)) / n; return [m, m / se, se]; };
  const memo = new Map(), other = (s, i, b) => { const k = s * N + i + '|' + b; let r = memo.get(k); if (r === undefined) { const w = peers(s, i); memo.set(k, r = w ? w.map(q => first(q, i, b)) : null); } return r; };
  const told = (E, b) => { const own = [], oth = [], d = [], when = [], hours = [], E1 = [], o1 = []; for (const [s, i] of E) { if (i + LONG >= N) continue; const w = other(s, i, b); if (!w) continue; const [v, h] = first(s, i, b); own.push(v); hours.push(h); E1.push(v); const m = mean(w.map(x => x[0])); oth.push(m); o1.push([w.filter(x => x[0] === 1).length / w.length, w.filter(x => x[0] === 0).length / w.length]); d.push(v - m); when.push(i); }
    const n = own.length; if (!n) return null; const [m, tt, se] = t(d, when), done = hours.filter(h => h > 0); return { n, down: own.filter(v => v === 1).length / n, up: own.filter(v => v === 0).length / n, pd: mean(o1.map(x => x[0])), pu: mean(o1.map(x => x[1])), m, t: tt, se, hours: median(done) }; };
  const line = (k, r) => console.log(r ? `${k.padEnd(30)} n=${String(r.n).padStart(5)} | down first ${pc(r.down)}, up first ${pc(r.up)}, neither ${pc(1 - r.down - r.up)} | similar coins ${pc(r.pd)}, ${pc(r.pu)}, ${pc(1 - r.pd - r.pu)} | ahead ${(r.m * 100).toFixed(1)} points, t ${r.t.toFixed(1)} | after ${r.hours} h` : `${k.padEnd(30)} none`);
  const K = ['any', 'any high', 'any below', 'up', 'cx', 'sp', 'ub', 'nl', 'two'], PAGE = {};
  const any = []; for (let i = Math.ceil(I0 / 24) * 24; i + LONG < N; i += 24) for (const s of list[i]) any.push([s, i]);
  for (const b of [.1, .05, .2]) {
    console.log(`\n== which came first within 30 days, ${b * 100}% down or ${b * 100}% up ==`); { const v = any.map(([s, i]) => first(s, i, b)[0]), n = v.length; console.log(`any coin, once a day: ${n}, down first ${pc(v.filter(x => x === 1).length / n)}, up first ${pc(v.filter(x => x === 0).length / n)}`); }
    for (const k of K) { const E = ev[k] || [], r = told(E, b), a = told(E.filter(e => e[1] < split), b), z = told(E.filter(e => e[1] >= split), b), hi = told(ev[k + ' high'] || [], b), lo = told(ev[k + ' below'] || [], b); line(k, r); line(`  until ${SPLIT}`, a); line('  since', z); line('  upper third, 고점', hi); line('  below, 하락 주의', lo);
      if (b !== .1 || !r) continue; const apart = hi && lo ? Math.abs(hi.m - lo.m) / Math.hypot(hi.se, lo.se) : 0, yes = r.m > 0 && r.t >= 2 && a?.m > 0 && z?.m > 0; console.log(`  >> rule 3, ${k}: ${yes ? 'TELLS SOMETHING' : 'no different from similar coins'}; 고점 and 하락 주의 are ${apart.toFixed(1)} standard errors apart`); PAGE[k] = { n: r.n, first: [r.down, r.up].map(v => +(v * 100).toFixed(1)), like: [r.pd, r.pu].map(v => +(v * 100).toFixed(1)), yes }; }
  }
  console.log('\n== highest and lowest price after the signal, against the price at the signal: the middle case, and a quarter of the cases went at least that far =='); const q = (v, p) => { const a = Float64Array.from(v).sort(); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
  for (const k of K) for (const w of [72, 168, LONG]) { const E = (ev[k] || []).filter(e => e[1] + w < N), F = E.map(([s, i]) => far(s, i, w)), G = E.flatMap(([s, i]) => (peers(s, i) || []).filter((_, j) => j % 5 === 0).map(x => far(x, i, w))), u = F.map(x => x[0]), d = F.map(x => x[1]), gu = G.map(x => x[0]), gd = G.map(x => x[1]); if (!F.length) continue;
    console.log(`${k.padEnd(4)} ${String(w / 24).padStart(2)} d n=${String(F.length).padStart(5)} | highest: middle ${pc(q(u, .5))}, quarter ${pc(q(u, .75))} | lowest: middle ${pc(q(d, .5))}, quarter ${pc(q(d, .25))} | never more than 5% higher ${pc(u.filter(x => x < .05).length / u.length)} | similar coins: ${pc(q(gu, .5))}, ${pc(q(gu, .75))} | ${pc(q(gd, .5))}, ${pc(q(gd, .25))} | ${pc(gu.filter(x => x < .05).length / gu.length)}`); }
  console.log('FIRST ' + JSON.stringify(PAGE));
}
