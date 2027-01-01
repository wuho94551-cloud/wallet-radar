// How long is a signal worth something? The record is counted from the hour a condition comes on. Whoever opens the page sees it at any hour: hours or days after it came on, or just after it has gone.
//   BITHUMB=<bt-0.bin,...> LISTINGS=research/listings.json PAGE=research/rules_next.txt UPBIT=<..> SPOT=<..> UP=none SP=none ALSO=./upbit_test.mjs THEN=./spot_test.mjs LAST=./age_test.mjs SPLIT=2025-07-01
//   node research/backtest.mjs <hist.bin> none
//
// WRITTEN DOWN BEFORE IT WAS LOOKED AT (2027-01-01)
//
// 1. The conditions are those of the page (any of them, 급등 up, 개인 몰림 cx, 숏 쏠림 sp, 업비트·빗썸 급증 ub, 새 상장 nl, 강함 two) on all months until November 2026. Nothing is picked and no rule changes: this is about how to read the page.
//    A spell begins with an hour in which the condition is on and was not within 24 hours before, as the collector counts, and lasts until it has been off for more than 24 hours.
// 2. Still on: the hours 6, 12, 24, 48 and 96 after the beginning of a spell, if the condition is on then, next to its first hour (0). Gone: the hour in which neither the condition nor any other has been on for exactly 1, 6, 12,
//    24, 48 or 72 hours. Every spell gives one case to each at most. Right is, as on the page, a coin that does worse than the middle of the others, here over the 3 days that follow (24 hours and 7 days next to it).
// 3. What follows for the page, decided by the line `any`:
//    a. Still on after 6, 12 and 24 hours: if none of the three is more than 2 standard errors of the difference below the first hour (counted over stretches of three days, because most of the spells are in both), one sentence says that a signal that is still on was worth about the same whenever one looked.
//       If one is, the page shows how long a signal has been on, with the share for that age. Single conditions are named when they differ from that by 2 standard errors.
//    b. Gone for 1, 6, 12 or 24 hours: as long as the share is at least 53%, with z >= 2 over all months, more than one half both before July 2025 and since, and more than one half against the 12 most similar coins, the page says that
//       the coins went on falling behind for so long after the signal had gone. If that does not even hold for the first hour, it says that nothing was left once it had gone.
// 4. Counted again with other code before it goes on the page.
// 5. Added after the first run (it showed that two at once were still right 60 times out of 100 a day after both had gone), and written down before its own: 강함, two conditions at once or a new listing, when it has gone off.
//    Cases are the hours exactly 1, 6, 12 and 24 after it was last on: `strong gone` with none of the conditions on, `strong faded` with one still on. Next to them `one`: every sixth hour with one condition on and no 강함 within
//    24 hours before. The page goes on telling that a coin was 강함 for as many hours as both groups together are right at least 58 times out of 100, more than half the time against the twins with z >= 2, before July 2025 and since,
//    and 2 standard errors above `one`. If that holds for one of the two groups only, then only for that one.
import fs from 'node:fs';
import { read as readBithumb } from './bithumb_test.mjs';

export default function (ctx) {
  const { T0, N, H, HZ, syms, mid, ret, grade, events, seen, spot, split, SPLIT } = ctx, KEYS = ['any', 'up', 'cx', 'sp', 'ub', 'nl', 'two'], ON = [0, 6, 12, 24, 48, 96], GONE = [1, 6, 12, 24, 48, 72], pc = v => (v * 100).toFixed(1);
  const { bt } = readBithumb(ctx), L = JSON.parse(fs.readFileSync(process.env.LISTINGS)), key = { bit: 'bithumb', cb: 'coinbase', bn: 'binance' }, at = {}; for (const k in key) at[k] = new Map(L[key[k]].map(o => [o.j, Math.round((o.first - T0) / H) + 1]));
  const where = (s, i) => { const o = {}, u = seen(s, i)?.h; if (u) o.up = u; for (const k in key) { const a = at[k].has(s) ? i - at[k].get(s) + 1 : 0; if (a >= 1) o[k] = a; } return o; };
  const M = syms.map(() => new Uint8Array(N)), bit = Object.fromEntries(KEYS.map((k, n) => [k, 1 << n]));   // what was on, hour by hour; 128 when the coin was on the list
  events(false, (s, i, q) => { let m = 128; if (q.down.length) m |= bit.any; if (q.down.length > 1) m |= bit.two; for (const [, k] of q.down) if (bit[k]) m |= bit[k]; M[s][i] = m; }, seen, spot, where, bt);
  const C = {}, len = {}; for (const k of KEYS) { len[k] = []; for (const a of ON) C[`${k} on ${a}`] = []; for (const a of GONE) C[`${k} gone ${a}`] = []; }
  for (const k of KEYS) for (let s = 0; s < syms.length; s++) { let start = -1e6, last = -1e6, other = -1e6, hours = 0; const b = bit[k], m = M[s];
    for (let i = 0; i < N; i++) { if (!m[i]) continue;
      if (m[i] & b) { if (i - last > 24) { if (hours) len[k].push(hours); hours = 0; start = i; } hours++; if (ON.includes(i - start)) C[`${k} on ${i - start}`].push([s, i]); last = i; }
      else if (!(m[i] & bit.any) && last > other && GONE.includes(i - last)) C[`${k} gone ${i - last}`].push([s, i]);   // nothing else came on after it
      if (k !== 'any' && m[i] & bit.any && !(m[i] & b)) other = i; } if (hours) len[k].push(hours); }
  const share = (E, h) => { const g = {}; let n = 0, w = 0; for (const [s, i] of E) { if (i + h >= N) continue; const d = mid(s, i, h) - ret(s, i, h), x = d > 0 ? 1 : d < 0 ? 0 : .5; (g[Math.floor(i / h)] ??= []).push(x); n++; w += x; } if (!n) return null; const p = w / n, B = Object.values(g), k = B.length, off = c => B.reduce((a, v) => a + v.reduce((q, x) => q + x - c, 0) ** 2, 0); return { n, p, se: Math.sqrt(Math.max(n / 4, k > 1 ? off(p) * k / (k - 1) : 0)) / n, z: (w - n / 2) / Math.sqrt(Math.max(n / 4, off(.5))) }; };
  const apart = (A, B, h = 72) => { const g = {}, add = (E, sign) => { const V = []; for (const [s, i] of E) { if (i + h >= N) continue; const d = mid(s, i, h) - ret(s, i, h); V.push([Math.floor(i / h), d > 0 ? 1 : d < 0 ? 0 : .5]); } const p = V.reduce((a, v) => a + v[1], 0) / V.length; for (const [b, x] of V) g[b] = (g[b] || 0) + sign * (x - p) / V.length; return V.length ? p : NaN; }, d = add(A, 1) - add(B, -1), v = Object.values(g), k = v.length; return d / Math.sqrt(v.reduce((a, x) => a + x * x, 0) * k / (k - 1)); };   // how many standard errors the share of A is above that of B
  const late = {}; for (const g of [1, 6, 12, 24]) for (const w of ['gone', 'faded', 'both']) late[`strong ${w} ${g}`] = []; late.one = []; late['strong on 0'] = [];
  for (let s = 0; s < syms.length; s++) { let was = -1e6; const m = M[s]; for (let i = 0; i < N; i++) { if (!m[i]) continue; const on = m[i] & bit.any, strong = m[i] & (bit.two | bit.nl), g = i - was;
    if (strong) { if (g > 24) late['strong on 0'].push([s, i]); was = i; } else { if (late[`strong both ${g}`]) { late[`strong both ${g}`].push([s, i]); late[`strong ${on ? 'faded' : 'gone'} ${g}`].push([s, i]); } if (on && g > 24 && i % 6 === 0) late.one.push([s, i]); } } }
  const q = (v, p) => [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(p * v.length))], R = {};
  console.log('\n== how long they are on: hours on within a spell, the middle and the middle half; still on after 6 / 12 / 24 / 48 / 96 hours =='); for (const k of KEYS) console.log(`${k.padEnd(4)} ${len[k].length} spells, ${q(len[k], .5)} (${q(len[k], .25)} to ${q(len[k], .75)}) | ${ON.slice(1).map(a => Math.round(C[`${k} on ${a}`].length / C[`${k} on 0`].length * 100) + '%').join(' / ')}`);
  console.log(`\n== behind the middle of the others after 24 h / 3 days / 7 days | after 3 days: standard error, z, before ${SPLIT} and since | against peers, against twins =========`);
  for (const k of KEYS) { for (const n of [...ON.map(a => `${k} on ${a}`), ...GONE.map(a => `${k} gone ${a}`)]) { const e = C[n], [a, b, c] = HZ.map(h => share(e, h)); if (!b) { console.log(n.padEnd(12), 'none'); continue; } const g = grade(e, -1, 72), x = share(e.filter(v => v[1] + 72 < split), 72), y = share(e.filter(v => v[1] >= split), 72), o = R[k + ' on 0']; R[n] = { ...b, x: x?.p, y: y?.p, tw: g.twin?.hit };
      console.log(`${n.padEnd(12)} n=${String(b.n).padStart(5)} | ${pc(a.p)} / ${pc(b.p)} / ${c ? pc(c.p) : '-'} | ${pc(b.se)}, z ${b.z.toFixed(1)}, ${x ? pc(x.p) : '-'} and ${y ? pc(y.p) : '-'} | ${g.peer ? pc(g.peer.hit) : '-'}, ${g.twin ? pc(g.twin.hit) : '-'}${o ? ` | ${apart(e, C[k + ' on 0']).toFixed(1)} standard errors from the first hour` : ''}`); } }
  const far = a => apart(C[`any on ${a}`], C['any on 0']), still = g => { const b = R[`any gone ${g}`]; return b && b.p >= .53 && b.z >= 2 && b.x > .5 && b.y > .5 && b.tw > .5; };
  console.log(`\n>> rule 3a: ${[6, 12, 24].every(a => far(a) > -2) ? 'about the same whenever one looks' : 'it wears off while it is on'} (${[6, 12, 24].map(a => `${a} h: ${pc(R[`any on ${a}`].p)}, ${far(a).toFixed(1)} standard errors`).join('; ')}; the first hour ${pc(R['any on 0'].p)})`);
  const gone = []; for (const g of [1, 6, 12, 24]) { if (!still(g)) break; gone.push(g); } console.log(`>> rule 3b: ${gone.length ? `still falling behind until ${gone.at(-1)} hours after it has gone` : 'nothing left once it has gone'} (${[1, 6, 12, 24].map(g => `${g} h: ${pc(R[`any gone ${g}`].p)}`).join('; ')})`);
  console.log('\n== 강함 that has gone off: after 24 h / 3 days / 7 days | after 3 days: standard error, z, before and since | against peers, against twins (z) | standard errors above `one` =========');
  const V = {}; for (const n of ['strong on 0', 'one', ...[1, 6, 12, 24].flatMap(g => ['both', 'faded', 'gone'].map(w => `strong ${w} ${g}`))]) { const e = late[n], [a, b, c] = HZ.map(h => share(e, h)); if (!b) { console.log(n.padEnd(17), 'none'); continue; } const g = grade(e, -1, 72), x = share(e.filter(v => v[1] + 72 < split), 72), y = share(e.filter(v => v[1] >= split), 72), d = n === 'one' ? 0 : apart(e, late.one);
    V[n] = b.p >= .58 && g.twin?.hit > .5 && g.twin?.z >= 2 && x?.p > .5 && y?.p > .5 && d >= 2; console.log(`${n.padEnd(17)} n=${String(b.n).padStart(6)} | ${pc(a.p)} / ${pc(b.p)} / ${c ? pc(c.p) : '-'} | ${pc(b.se)}, z ${b.z.toFixed(1)}, ${x ? pc(x.p) : '-'} and ${y ? pc(y.p) : '-'} | ${g.peer ? pc(g.peer.hit) : '-'}, ${g.twin ? pc(g.twin.hit) : '-'} (${g.twin?.z?.toFixed(1)}) | ${d.toFixed(1)}${n.startsWith('strong') && n !== 'strong on 0' ? V[n] ? ' ok' : ' no' : ''}`); }
  for (const w of ['both', 'faded', 'gone']) { const h = []; for (const g of [1, 6, 12, 24]) { if (!V[`strong ${w} ${g}`]) break; h.push(g); } console.log(`>> rule 5, ${w}: ${h.length ? `holds for ${h.at(-1)} hours` : 'does not hold'}`); }
  if (process.env.CASES) fs.writeFileSync(process.env.CASES, JSON.stringify({ ...C, ...late }));
}
