// 선물 거래 급증: has a coin's trading on Binance's futures grown fivefold within a day? rush_test.mjs had to leave it out because the collector heard of that volume a day late. Now it can be known at once.
//   the coins of the page:  the environment of surge.yml, PAGE=research/rules_strong.txt WHERE=here LAST=./surge_test.mjs          node research/backtest.mjs <hl.bin> none      (hl.bin: here_cut.mjs, then fund_hl_cut.mjs)
//   the other ones:         the same with WHERE=away LATE=1 HLD=<hd-0.json.gz,...>                                                  node research/backtest.mjs <hist.bin> none
//   one month of both:      the same with WHERE=both MONTH=2026-12 HLD=<..>                                                         node research/backtest.mjs <hist.bin> none
//
// WRITTEN DOWN BEFORE ANY OF IT WAS COUNTED (2027-01-02, 13:25 in Seoul)
//
// What is known. rush_test.mjs (results/16) showed this condition next to its own candidate, on all coins of the list: behind the middle of the list after 3 days 61.1% of 1,156 times from April 2020 to 2022 and 60.7% of 3,485 times from 2023 to
// November 2026; with none of the site's other conditions on 64.0% of 456 and 58.7% of 1,502, against the coins that swing alike 61.8% and 56.6%, in 2025 50%. It was no candidate there, because a day late, as the collector knew it, it failed (51.6%).
// Down signals are right about 5 points less often on coins that are on Hyperliquid (results/40), and most coins of the page are. Not known: how this one does on the coins of the page, on the others by themselves, since July 2025, and next to each
// of the other conditions.
// How it can be known now: CoinGecko's public list of Binance's contracts tells the volume of the last 24 hours of each. On 2 January it had all 174 coins asked for, 1.4 minutes old, within 0.3% of Binance's own number for 37 compared (try/vol.mjs
// on the branch try-collector). The page asks Binance itself.
//
// 1. The condition (fu): the last 24 hours on Binance's futures at five times or more the average of the 30 whole days (UTC) that ended before yesterday, at least 27 of them known, and at least $5M. Coins that traded $5M a day or more in the month
//    before, as for the other conditions. There is nothing to pick.
// 2. It becomes a condition of its own on the coins of the page if, with none of 급등, 개인 몰림, 숏 쏠림, 업비트·빗썸 급증 and 새 상장 on at its first hour, the coin is behind the middle of the list after 3 days at least 55% of the time, behind
//    the 20 coins that swing most like it at least 53% of the time with z >= 2, and behind those more than half of the time since July 2025. That is the bar which the long upper wick did not reach (rule 3 of here_cut.mjs).
// 3. The same bar for the coins that are not on Hyperliquid and whose price can be read somewhere (away_test.mjs, "seen"), by themselves. It is shown where it passes and nowhere else.
// 4. Next to another condition. It says that much is traded, and so does a rise of 15% most of the time, and a rush in Korea always. So whether it may count towards 둘 이상 겹침 has to be shown, in two parts:
//    a) next to 급등, 개인 몰림 or 숏 쏠림 where the signal is not 강함 without it, b) next to 업비트·빗썸 급증 alone. Each counts if it came up 100 times or more, was right more than half of the time after 3 days with z >= 2, more than half since
//    July 2025, and no more than 2 points less often than 둘 이상 겹침 as it is today on the same coins. A rush on Binance's spot market goes on counting next to 급등, 개인 몰림 and 숏 쏠림 only, not next to this one.
// 5. The numbers that go on the page are the ones counted here, whatever they are, those of 둘 이상 겹침 with it too.
// 6. December 2026, the first month after all of this, by the same count: too few cases to decide anything. If it was wrong more often than right, the user hears of it before they decide.
// 7. For the record, and nothing follows from it: each year, the place in the 90-day range, what was on with it, how many rows it adds to the list, how often the price was 20% higher after 3 days, what a short kept after funding.
// Counted again with other code (surge_recount.py).
//
// RESULT (run 53247452564, results/48; the second count finds the same cases, one by one): it stays out.
// 2: on the coins of the page 56.1% of 385, against similar coins 55.1% with z just below 2, since July 2025 55.5% of 110: does not become a condition. 3: on the other ones 57.1% of 517, similar coins 55.1% (z 2.3), since July 2025 64.1% of 64: passes.
// 4a: 54.4% of 351 and 58.8% of 396 where two at once have 59.3 and 66.6: does not count. 4b: 57.7% of 809 and 66.3% of 626: passes by the rule.
// What speaks against using what has passed: it comes up by itself on 0.3 to 0.4 coins a day in 2026, in four years it would have added 26 signals to 8,094 on the coins of the page and 58 to 5,684 on the others, and next to a rush in Korea it is no more often right
//    than that one is anyway (59.5% and 65.6%). Calling that 강함 would promise something that is not there. For this the collector would have to read some 280 more files a day and depend on one more source.
// 6, December 2026 (run 53264552992, both counts the same): right 40 of 55 times after 3 days, by itself 7 of 10, next to another condition 33 of 45, two at once as they are today 46 of 67. All coins together, because the table that tells
//    which of them are on Hyperliquid ends in November, so "seen" in that output is everything. Too few to decide anything, and it does not go against the rest. It changes nothing.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { read as readBithumb } from './bithumb_test.mjs';

export default function (ctx) {
  const { T0, N, H, HZ, syms, D, list, ret, mid, grade, row, events, collect, seen, spot, split, SPLIT, I0, mStart, median, year, cost } = ctx, WHERE = process.env.WHERE || 'here', pc = v => v === v && v != null ? (v * 100).toFixed(1) + '%' : '-';
  // whether a contract's coin is on Hyperliquid at an hour, as in away_test.mjs. In the table of here_cut.mjs all coins of the lists are
  let here = () => true; if (WHERE !== 'here') {
    const P = process.env.HLD.split(',').map(f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)))), all = Object.assign({}, ...P.map(p => p.c)), off = Math.round((P[0].D0 - T0) / (24 * H)) + 1, short = s => { const b = s.slice(0, -4), k = b.match(/^(10+|1M)(?=[A-Z])/)?.[0]; return k === '1000' ? ['k' + b.slice(4), b.slice(4)] : k ? [b.slice(k.length), b] : [b]; };
    const span = syms.map((sym, s) => { const n = short(sym).find(x => all[x]), c = n && all[n]; if (!c) return null; const q = []; let a = -1, b = -1; c.c.forEach((x, d) => { const i = (d + off) * 24; if (!(x > 0)) return; if (a < 0) a = i; b = i; if (i >= 0 && i < N && D.px[s][i] > 0) q.push(x / D.px[s][i]); }); if (!q.length) return null; const m = median(q), z = m / 10 ** Math.round(Math.log10(m)); return Math.abs(z - 1) > .1 ? null : [a, b >= N - 30 ? N : b + 1]; });
    here = (s, i) => !!span[s] && i >= span[s][0] && i < span[s][1];
  }
  const { bt } = readBithumb(ctx), LI = JSON.parse(fs.readFileSync(process.env.LISTINGS)), key = { bit: 'bithumb', cb: 'coinbase', bn: 'binance' }, began = {}; for (const k in key) began[k] = new Map(LI[key[k]].map(o => [o.j, Math.round((o.first - T0) / H) + 1]));
  const where = (s, i) => { const o = {}, u = seen(s, i)?.h; if (u) o.up = u; for (const k in key) { const a = began[k].has(s) ? i - began[k].get(s) + 1 : 0; if (a >= 1) o[k] = a; } return o; }, read = (s, i) => spot(s, i)?.v >= 0 || seen(s, i)?.v >= 0 || bt(s, i)?.v >= 0;

  // what was on at every hour, as the rules of the page have it, and the new condition
  const BIT = { up: 1, cx: 2, sp: 4, ub: 8, nl: 16, bs: 32 }, B = syms.map(() => new Uint8Array(N)), ones = b => { let n = 0; for (; b; b &= b - 1) n++; return n; }; events(false, (s, i, q) => { let b = q.high ? 64 : 0; for (const [, k] of q.down) b |= BIT[k]; B[s][i] = b; }, seen, spot, where, bt);
  const d0 = (24 - (T0 / H) % 24) % 24, days = Math.floor((N - 1 - d0) / 24), FU = D.qv.map(q => {
    const V = new Float64Array(days).fill(NaN), o = new Uint8Array(N); for (let a = 0; a < days; a++) { let t = 0, k = 0; for (let i = d0 + a * 24 + 1; i <= d0 + a * 24 + 24; i++) if (q[i] === q[i]) { t += q[i]; k++; } if (k === 24) V[a] = t; }
    for (let i = 24; i < N; i++) { let v = 0, k = 0; for (let j = i - 23; j <= i; j++) if (q[j] === q[j]) { v += q[j]; k++; } if (k < 24 || v < 5e6) continue; const today = Math.floor((i - d0) / 24); let u = 0, n = 0; for (let b = Math.max(0, today - 31); b <= today - 2; b++) if (V[b] === V[b]) { u += V[b]; n++; } if (n >= 27 && v >= 5 * u / n) o[i] = 1; }
    return o; });
  const strong = b => ones(b & 63) > 1 || !!(b & 16), A = (b, f) => !!f && !!(b & 7) && !strong(b), K = (b, f) => !!f && !!(b & 8) && !(b & 7) && !strong(b), of = f => (s, i) => f(B[s][i], FU[s][i]);
  const ev = { fu: collect(of((b, f) => f)), 'fu high': collect(of((b, f) => f && b & 64)), 'fu below': collect(of((b, f) => f && !(b & 64))), a: collect(of(A)), b: collect(of(K)), 'two now': collect(of(b => ones(b & 63) > 1)), 'any now': collect(of(b => b & 31)) };
  ev['fu alone'] = ev.fu.filter(([s, i]) => !(B[s][i] & 31)); ev['fu with'] = ev.fu.filter(([s, i]) => B[s][i] & 31);
  if (process.env.CASES) fs.writeFileSync(process.env.CASES, JSON.stringify(ev));

  const G = WHERE === 'here' ? { page: () => true } : WHERE === 'away' ? { seen: ([s, i]) => !here(s, i) && read(s, i), 'price not to be read': ([s, i]) => !here(s, i) && !read(s, i) } : { page: ([s, i]) => here(s, i), seen: ([s, i]) => !here(s, i) && read(s, i) };
  if (process.env.MONTH) {   // rule 6: what came up in that month and was over by its end
    const m = mStart.findIndex(t => new Date(t).toISOString().slice(0, 7) === process.env.MONTH), a = Math.round((mStart[m] - T0) / H), z = Math.min(N - 1, Math.round((mStart[m + 1] - T0) / H));
    for (const g in G) for (const k of ['fu', 'fu alone', 'fu with', 'a', 'b', 'two now', 'any now']) { const E = ev[k].filter(G[g]).filter(([, i]) => i >= a && i < z), q = HZ.map(h => grade(E.filter(e => e[1] + h <= z), -1, h)), t = q[1]; console.log(`${process.env.MONTH} ${g.padEnd(5)} ${k.padEnd(8)} came up ${String(E.length).padStart(3)} | behind the middle ${q.map(x => x ? `${+(x.all.hit * x.n).toFixed(1)} of ${x.n}` : '-').join(' / ')} | similar coins ${t?.peer ? `${pc(t.peer.hit)} of ${t.peer.n}` : '-'} | the price itself no higher ${t ? pc(1 - t.up) : '-'}`); }
    const e = ev['fu alone'].filter(([s, i]) => i >= a && i < z); console.log('alone: ' + e.map(([s, i]) => `${syms[s].slice(0, -4)}${here(s, i) ? '' : read(s, i) ? '*' : '**'} ${new Date(T0 + i * H).toISOString().slice(5, 13)} ${i + 72 <= z ? ((ret(s, i, 72) - mid(s, i, 72)) * 100).toFixed(1) : '-'}`).join(', ') + '   (* not on Hyperliquid, ** nor to be read; against the middle after 3 days)'); return;
  }
  const jump = e => { const v = e.filter(([, i]) => i + 72 < N); return v.length ? v.filter(([s, i]) => ret(s, i, 72) >= .2).length / v.length : NaN; }, half = (E, f) => grade(E.filter(f), -1, 72), put = (k, E, hi, lo) => { const q = HZ.map(h => grade(E, -1, h)), f = L => HZ.map(h => { const g = grade(L, -1, h); return g ? +(g.all.hit * 100).toFixed(1) : null; }), l = half(E, e => e[1] >= split); return { k, n: E.length, hit: q.map(x => +(x.all.hit * 100).toFixed(1)), hi: f(hi), lo: f(lo), nhi: hi.length, nlo: lo.length, real: q.map(x => +((1 - x.up) * 100).toFixed(1)), since: [+(l.all.hit * 100).toFixed(1), l.n], jump: +(jump(E) * 100).toFixed(1) }; };
  for (const g in G) {
    const main = g === 'page' || g === 'seen', E = Object.fromEntries(Object.entries(ev).map(([k, e]) => [k, e.filter(G[g])])), R = {};
    console.log(`\n== ${g === 'page' ? 'the coins of the page, with the funding paid on Hyperliquid' : g === 'seen' ? 'coins that are not on Hyperliquid, their price can be read elsewhere' : 'coins that are not on Hyperliquid, price not to be read'} ==`);
    for (const k of ['fu', 'fu alone', 'fu with', 'fu high', 'fu below', 'a', 'b', 'two now', 'any now']) { R[k] = {}; for (const h of HZ) { R[k][h] = grade(E[k], -1, h); if (main || h === 72) console.log(row(k, h, R[k][h])); } const s = half(E[k], e => e[1] >= split); R[k].since = s; console.log(`${''.padEnd(24)} before ${SPLIT} ${pc(half(E[k], e => e[1] < split)?.all.hit)}, since ${pc(s?.all.hit)} of ${s?.n ?? 0}, against similar coins since then ${pc(s?.peer?.hit)} (z ${s?.peer?.z.toFixed(1)}) | 20% higher after 3 days ${pc(jump(E[k]))}`); }
    if (!main) continue;
    const x = R['fu alone'][72], xs = R['fu alone'].since, two = R['two now'][72], ok = x.all.hit >= .55 && x.peer.hit >= .53 && x.peer.z >= 2 && xs?.peer?.hit > .5;
    console.log(`\n>> rule ${g === 'page' ? 2 : 3}, ${g}: ${ok ? 'BECOMES A CONDITION' : 'does not become a condition'} (alone ${pc(x.all.hit)} of ${x.n}, 55% asked; similar coins ${pc(x.peer.hit)}, 53% asked, z ${x.peer.z.toFixed(1)}; since ${SPLIT} ${pc(xs?.peer?.hit)} of ${xs?.peer?.n})`);
    const join = {}; for (const [k, name] of [['a', 'next to 급등, 개인 몰림 or 숏 쏠림'], ['b', 'next to 업비트·빗썸 급증 alone']]) { const q = R[k][72], s = R[k].since; join[k] = !!q && E[k].length >= 100 && q.all.hit > .5 && q.all.z >= 2 && s?.all.hit > .5 && q.all.hit >= two.all.hit - .02; console.log(`>> rule 4${k}, ${g}: ${name} it ${join[k] ? 'COUNTS' : 'does not count'} towards two (${q ? `${pc(q.all.hit)} of ${q.n}, z ${q.all.z.toFixed(1)}` : 'none'}, since ${SPLIT} ${pc(s?.all.hit)} of ${s?.n ?? 0}; two as it is today ${pc(two.all.hit)} of ${two.n})`); }
    const T = (b, f) => ones(b & 63) > 1 || (join.a && A(b, f)) || (join.b && K(b, f)), n2 = collect(of(T)).filter(G[g]), nAny = collect(of((b, f) => b & 31 || f)).filter(G[g]), hl = w => (b, f) => !!(b & 64) === w;
    for (const [k, e] of [['two with it', n2], ['any with it', nAny]]) for (const h of HZ) console.log(row(k, h, grade(e, -1, h)));
    for (const k of ['up', 'cx', 'sp', 'ub', 'nl', 'bs']) { const e = E.fu.filter(([s, i]) => B[s][i] & BIT[k]), q = half(e, () => true); console.log(`its first hour with ${k} on: ${e.length} of ${E.fu.length}, right after 3 days ${pc(q?.all.hit)}`); }
    console.log('by year, alone: ' + Object.entries(E['fu alone'].reduce((o, e) => ((o[year(e[1])] ??= []).push(e), o), {})).map(([y, e]) => { const q = half(e, () => true); return `${y} ${pc(q?.all.hit)} of ${q?.n} (similar ${pc(q?.peer?.hit)})`; }).join(', '));
    { const y = {}; for (let i = Math.ceil(I0 / 24) * 24; i < N; i += 24) { const q = y[year(i)] ??= [0, 0, 0, 0]; q[0]++; for (const s of list[i]) if (G[g]([s, i])) { const b = B[s][i], f = FU[s][i]; q[1] += !!(b & 31); q[2] += f; q[3] += f && !(b & 31); } } console.log('coins a day at 00:00 UTC with a condition on today | with this one | with this one alone: ' + Object.entries(y).map(([k, q]) => `${k} ${q.slice(1).map(v => (v / q[0]).toFixed(1)).join(' | ')}`).join(', ')); }
    console.log('\nwhat a short kept, the line `up` is this condition, `ub` this condition alone, `two` two with it:'); cost({ up: E.fu, ub: E['fu alone'], two: n2 });
    const P = [put('fu', E.fu, E['fu high'], E['fu below'])]; for (const [k, f] of [['two', T], ['any', (b, f) => b & 31 || f]]) P.push(put(k, collect(of(f)).filter(G[g]), collect(of((b, q) => f(b, q) && b & 64)).filter(G[g]), collect(of((b, q) => f(b, q) && !(b & 64))).filter(G[g]))); console.log(`\nPAGE ${g} ${JSON.stringify(P)}`);
  }
}
