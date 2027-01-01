// Does a rush on Bithumb tell which coins fall behind, when Upbit shows none?
//   BITHUMB=<bt-0.bin,...> LISTINGS=research/listings.json PAGE=research/rules_next.txt UPBIT=<..> SPOT=<..> UP=none SP=none ALSO=./upbit_test.mjs THEN=./spot_test.mjs LAST=./bithumb_test.mjs BT=check,pick SPLIT=2025-07-01
//   node research/backtest.mjs <hist.bin> none                                                                                                                     (bt-N.bin from bithumb_fetch.mjs)
//
// WRITTEN DOWN BEFORE ANYTHING ABOUT BITHUMB'S TRADING WAS GATHERED (2027-01-01)
//
// What is known: 업비트 급증 is one of the site's conditions. Where Upbit's trading of the last 24 hours is at least five times its usual day, and at least $5M, the coin falls behind the others (upbit_test.mjs). Bithumb is
// the other large exchange in Korea. Some coins trade there and not on Upbit, and its rushes need not come at the same time. Of Bithumb only the times of first trades have been looked at (listing_test.mjs).
//
// 1. The condition is the one the site has for Upbit, word for word: won traded in the last 24 hours at five times or more the average of the 30 whole days that ended before yesterday (days of Seoul, because that is what
//    Bithumb gives), and at least $5M. Bithumb is smaller than Upbit, so the same with $2M is tried next to it. Both say that the coin falls behind. A case is counted when it is new (not on for 24 hours)
//    and Upbit's rush was not on at any hour of the last 24, because then the site says so already.
// 2. First 2023-01 to 2025-06. A condition goes on with at least 50 cases, right against its twins after 3 days with z >= 1.64, and more than half of the time after 24 h and 7 days against its twins and after 3 days
//    against the coins of similar volatility.
// 3. What goes on is tried once on 2025-07 to 2026-11. It holds up with at least 30 cases, right against its twins after 3 days with z >= 2.24 when two go on and z >= 1.96 when one does, and more than half of the
//    time after 24 h and 7 days. Fewer than 30 cases say nothing. If both hold up, $2M is taken if the cases that it has and $5M has not are right more than half of the time in both stretches too, else $5M.
// 4. On the site it joins 업비트 급증 (업비트·빗썸 급증) if, while none of the site's five conditions is on, it is right at least 53% of the time against the coins of similar volatility after 3 days with z >= 2 and at
//    least 50 cases over all years, and more than half of the time since July 2025. If it holds up but fails this, it may only stand next to another condition, as a rush on Binance's spot market does, and only if single
//    conditions are right more often with it than without it by 2 standard errors.
// 5. If nothing holds up, nothing changes on the site but the record of what was tried.
//
// PICKED (2027-01-01, run 53097605507, before July 2025 and later were opened): by rule 2 both go on. `x5, $5M`: 54.6% of 437 against its twins after 3 days (z 1.91), 56.2% against the coins of similar
//    volatility. `x5, $2M`: 56.9% of 778 (z 3.87) and 59.8%. So rule 3 asks for z >= 2.24.
//
// Markets that Bithumb has taken down do not answer and are missing. They are the ones that did worst, so that is rather too hard on a condition that says "falls behind".
import fs from 'node:fs';

// Bithumb's trading of every contract that has a market there, as the site can know it. bt(s, i): { v: dollars of the last 24 hours, x: how many times the usual day that is }, null where it is not traded
export function read({ T0, N, H, syms, median }) {
  const DAY = 864e5, pc = v => (v * 100).toFixed(1) + '%', nan = () => new Float32Array(N).fill(NaN);
  const M = []; let head; for (const f of process.env.BITHUMB.split(',')) {
    const raw = fs.readFileSync(f), hl = raw.readUInt32LE(0), h = JSON.parse(raw.subarray(4, 4 + hl)); let p = raw.byteOffset + 4 + hl; const take = n => { const a = new Float32Array(raw.buffer.slice(p, p + n * 4)); p += n * 4; return a; };
    if (h.T0 !== T0 || h.N !== N) throw new Error(f + ': other hours than the price table'); head ??= h; for (const m of h.m) M.push({ ...m, day: take(h.ND), px: take(N), qv: take(N), ix: m.on.map(() => take(N)) });
  }
  const { D0, ND } = head, won = new Float64Array(N); { const r = head.fx.map(([d, v]) => [Date.parse(d + 'T15:00Z'), v]).sort((a, b) => a[0] - b[0]); let k = 0; for (let i = 0; i < N; i++) { while (k + 1 < r.length && r[k + 1][0] <= T0 + i * H) k++; won[i] = r[k][1]; } }

  /* which contract is which market: the same name and, over all its months, the same price */
  const of = {}, no = [];
  for (const m of M) { const held = m.px.map(v => v > 0 ? v : NaN); for (let i = 1, age = 0; i < N; i++) if (held[i] > 0) age = 0; else if (++age <= 3) held[i] = held[i - 1];
    m.on.forEach(([j, x], q) => { const v = []; for (let i = 0; i < N; i += 6) { const p = held[i] * x / (m.ix[q][i] * won[i]) - 1; if (p === p) v.push(p); } const mid = median(v), away = v.filter(p => Math.abs(p - mid) > .25).length / v.length;
      if (!(Math.abs(mid) < .12) || away > .1 || (of[j] && Math.abs(of[j].mid) <= Math.abs(mid))) { no.push(`${syms[j]}/${m.u}${v.length ? ` ${pc(mid)}${away > .1 ? `, ${pc(away)} of hours away` : ''}` : ' no hours'}`); return; } of[j] = { m, mid }; }); }

  /* v: dollars of the last 24 hours there (up to a tenth of the hours may be missing), x: how many times the usual day that is */
  const today = Int32Array.from({ length: N }, (_, i) => Math.floor((T0 + (i + 9) * H - D0) / DAY)), F = {};
  for (const j in of) { const { m } = of[j], c = new Float64Array(N + 1), k = new Int32Array(N + 1), d = new Float64Array(ND + 1), f = Math.round((m.first - D0) / DAY), v = nan(), x = nan(); for (let i = 0; i < N; i++) { const ok = m.qv[i] === m.qv[i]; c[i + 1] = c[i] + (ok ? m.qv[i] : 0); k[i + 1] = k[i] + ok; } for (let q = 0; q < ND; q++) d[q + 1] = d[q] + m.day[q];
    for (let i = 24; i < N; i++) { const n = k[i + 1] - k[i - 23]; if (n < 21.6) continue; const w = (c[i + 1] - c[i - 23]) / n * 24, b = today[i] - 1, a = b - 30; v[i] = w / won[i]; if (a >= 0 && a >= f + 1 && d[b] > d[a]) x[i] = w / ((d[b] - d[a]) / 30); } F[j] = { v, x }; }
  return { M, of, no, F, bt: (s, i) => F[s] ? { v: F[s].v[i], x: F[s].x[i] } : null };
}

export default function (ctx) {
  const { report, cost, T0, N, H, HZ, syms, list, grade, row, events, collect, seen, spot, split, SPLIT, I0, median } = ctx, PARTS = (process.env.BT || 'check').split(','), pc = v => (v * 100).toFixed(1) + '%', day = i => new Date(T0 + i * H).toISOString().slice(0, 10);
  const { M, of, no, F, bt } = read(ctx);
  const there = (s, i) => F[s] && F[s].v[i] >= 0, rush = least => (s, i) => !!F[s] && F[s].v[i] >= least && F[s].x[i] >= 5;

  // Upbit's rush as the site knows it, now or within the last 24 hours; and whether any of the site's five conditions is on, with a new listing on any of the four exchanges among them
  const L = JSON.parse(fs.readFileSync(process.env.LISTINGS)), key = { bit: 'bithumb', cb: 'coinbase', bn: 'binance' }, at = {}; for (const k in key) at[k] = new Map(L[key[k]].map(o => [o.j, Math.round((o.first - T0) / H) + 1]));
  const where = (s, i) => { const o = {}, u = seen(s, i)?.h; if (u) o.up = u; for (const k in key) { const a = at[k].has(s) ? i - at[k].get(s) + 1 : 0; if (a >= 1) o[k] = a; } return o; };
  const on = syms.map(() => new Uint8Array(N)), upb = syms.map(() => new Uint8Array(N)); events(false, (s, i, q) => { on[s][i] = q.down.length; if (q.down.some(d => d[1] === 'ub')) upb[s][i] = 1; }, seen, spot, where);
  const quiet = ([s, i]) => { for (let q = Math.max(0, i - 24); q <= i; q++) if (upb[s][q]) return false; return true; }, cases = (least, a, b) => collect(rush(least), a, b).filter(quiet), C = { 'x5, $5M': 5e6, 'x5, $2M': 2e6 };
  const show = (n, e, b = N) => { const o = {}; for (const h of HZ) { o[h] = grade(e.filter(x => x[1] + h < b), -1, h); console.log(row(n, h, o[h])); } return o; }, num = (g, k) => g?.[k] ? `${pc(g[k].hit)} of ${g[k].n}, z ${g[k].z.toFixed(2)}` : 'none';

  if (PARTS.includes('check')) {   // how many there are and when, nothing of what came after
    const S = Object.keys(of).map(Number), i = N - 1; console.log(`\n== check: ${M.length} markets asked for, ${S.length} contracts found on Bithumb ==\nnot taken: ${no.join('; ')}\nunder another name: ${S.filter(j => of[j].m.u !== syms[j].slice(0, -4)).map(j => `${syms[j]}=${of[j].m.u}`).join(' ')}`);
    console.log('half-year: coins on the list, on Bithumb, on Bithumb and not on Upbit | the middle coin: $ a day there, its part of Bithumb and Upbit together'); for (let y = 2023; y < 2027; y++) for (const m of [0, 6]) { const q = Math.round((Date.UTC(y, m + 3, 1) - T0) / H); if (q >= N) continue; const A = list[q].filter(s => there(s, q)), P = A.filter(s => seen(s, q)?.v > 0); console.log(`${y} ${m ? 'b' : 'a'}: ${list[q].length}, ${A.length}, ${A.length - P.length} | ${(median(A.map(s => F[s].v[q])) / 1e6).toFixed(2)}M, ${pc(median(P.map(s => F[s].v[q] / (F[s].v[q] + seen(s, q).v))))}`); }
    for (const k in C) { const all = collect(rush(C[k])), e = all.filter(quiet), by = {}; for (const [, r] of e) { const d = day(r), h = d.slice(0, 4) + (d.slice(5, 7) < '07' ? 'a' : 'b'); by[h] = (by[h] || 0) + 1; }
      console.log(`${k}: ${all.length} new ones, ${e.length} of them without Upbit's within 24 h, ${e.filter(q => q[1] < split).length} before ${SPLIT}, ${e.filter(q => q[1] >= split).length} since | ${Object.entries(by).map(a => a.join(' ')).join(', ')} | another condition on ${pc(e.filter(([s, r]) => on[s][r]).length / e.length)}, not on Upbit at all ${pc(e.filter(([s, r]) => !(seen(s, r)?.v > 0)).length / e.length)}`); }
  }
  if (PARTS.includes('pick')) { console.log(`\n== two conditions, before ${SPLIT} ==`); const go = []; for (const k in C) { const g = show(k, cases(C[k], I0, split), split), t = g[72]?.twin, yes = t?.n >= 50 && t.z >= 1.64 && g[24].twin.hit > .5 && g[168].twin.hit > .5 && g[72].peer.hit > .5; console.log(`>> ${k}: ${num(g[72], 'twin')} against twins after 3 days, ${num(g[24], 'twin')} after 24 h, ${num(g[168], 'twin')} after 7 days, ${num(g[72], 'peer')} against peers after 3 days | ${yes ? 'GOES ON' : 'stays behind'}`); if (yes) go.push(k); } console.log('goes on: ' + (go.join(';') || 'nothing')); }
  const NAMES = (process.env.NAMES || '').split(';').filter(k => C[k]), Z = NAMES.length > 1 ? 2.24 : 1.96;
  if (PARTS.includes('confirm')) for (const k of NAMES) { console.log(`\n== opened once, ${SPLIT} to ${day(N - 1)}: ${k} ==`); const g = show(k, cases(C[k], split, N)), t = g[72]?.twin; console.log(`>> ${k}: ${!(t?.n >= 30) ? 'TOO FEW, says nothing' : t.z >= Z && g[24].twin.hit > .5 && g[168].twin.hit > .5 ? 'HOLDS UP' : 'does not hold up'}: ${num(g[72], 'twin')} against twins after 3 days (z ${Z} asked), ${num(g[24], 'twin')} after 24 h, ${num(g[168], 'twin')} after 7 days`); }
  if (PARTS.includes('site')) for (const k of NAMES) {   // rule 4, and what the smaller sum adds
    const e = cases(C[k], I0, N), a = show(`${k}: nothing else on`, e.filter(([s, i]) => !on[s][i])), c = show(`${k}: the same, since`, e.filter(([s, i]) => !on[s][i] && i >= split)), p = a[72]?.peer; show(`${k}: one of the five on`, e.filter(([s, i]) => on[s][i]));
    console.log(`>> ${k} by itself: ${p?.n >= 50 && p.hit >= .53 && p.z >= 2 && c[72]?.peer?.hit > .5 ? 'JOINS 업비트 급증' : 'does not join'}: ${num(p && a[72], 'peer')} against peers after 3 days, since ${SPLIT} ${num(c[72], 'peer')}`);
    const one = collect((s, i) => on[s][i] === 1), w = one.filter(([s, i]) => rush(C[k])(s, i)), o = one.filter(([s, i]) => there(s, i) && !rush(C[k])(s, i)), x = show(`${k}: single condition with it`, w)[72]?.peer, y = show('single condition without it, on Bithumb', o)[72]?.peer, se = g => g.z ? Math.abs((g.hit - .5) / g.z) : .5 / Math.sqrt(g.n); if (x && y) console.log(`>> ${k} next to one condition: ${pc(x.hit)} of ${x.n} with it, ${pc(y.hit)} of ${y.n} without, ${((x.hit - y.hit) / Math.hypot(se(x), se(y))).toFixed(1)} standard errors apart`);
    if (k === 'x5, $2M') { const big = cases(5e6, I0, N), more = e.filter(([s, i]) => !big.some(([t, r]) => t === s && Math.abs(r - i) <= 24)); for (const [n, a, b] of [['before', I0, split], ['since', split, N]]) console.log(`>> between $2M and $5M, ${n}: ${num(show(`between, ${n}`, more.filter(q => q[1] >= a && q[1] < b), b)[72], 'twin')} against twins after 3 days`); }
  }
  if (PARTS.includes('page')) { const ev = events(false, null, seen, spot, where, bt); report(ev); cost(ev); }   // the numbers for the page, with the rules it gets (PAGE): 업비트·빗썸 급증 is one condition there
  if (process.env.CASES) fs.writeFileSync(process.env.CASES, JSON.stringify(Object.fromEntries(Object.keys(C).map(k => [k, cases(C[k], I0, N)]))));
}
