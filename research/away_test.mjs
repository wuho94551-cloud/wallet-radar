// Should the site also show coins that are not on Hyperliquid? It lists only those that are, because the wallets are there, but the conditions that say a coin will fall behind need no wallets.
//   the environment of away.yml with HLD=<hd-0.json.gz,...> (chart_hl_fetch.mjs) LAST=./away_test.mjs: node research/backtest.mjs <hist.bin> none
//
// WRITTEN DOWN BEFORE ANY OF IT WAS COUNTED (2027-01-01, 19:20 in Seoul). What is known already: chart_here.mjs parted the record by Hyperliquid, and after 3 days any condition was right 59.6% of 8,048 times on coins that are not there,
// 54.5% of 9,922 on those that are. December 2026 (results/21), opened two hours ago, had 140 of 224 on the former and 103 of 194 on the latter. So that the conditions work there is no longer a question. What is not known: how much of that
// record belongs to coins that the site could show at all. GitHub's machines do not get an answer from Binance's futures, so the collector has to read the price somewhere else, and a coin that only trades as a contract may be the wildest kind.
// 1. Away coins are the 200 of the list that were not on Hyperliquid at that hour. They are parted by where the collector could have read the price: spot, a USDT pair on Binance's spot market with trading in the last 24 hours; krw, none there, but a
//    market on Upbit or Bithumb; none, neither. What the site could show is spot and krw together ("seen").
// 2. 숏 쏠림 needs the funding of Binance's futures, which its archive only gives when the month is over. So everything is counted without it: 하나라도 is any of 급등, 개인 몰림, 업비트·빗썸 급증 and 새 상장, 둘 이상 겹침 is two of these, or
//    급등 or 개인 몰림 with a rush on Binance's spot market. With it is printed next to that and decides nothing.
// 3. A condition is shown on these coins when, on the seen ones, it was right more than half of the time after 3 days with z >= 2 over all years, more than half since July 2025, and more than half against the 20 coins of similar volatility with
//    z >= 2. 새 상장 has few cases: it is shown when it was right more than half of the time over all years and since July 2025, and the page says how few there were. The numbers on the page are those of the seen coins, whatever they are.
// 4. If the coins that cannot be seen were right more often than the seen ones by 2 standard errors, the good record belongs to them in part, and that is told to the user.
// 5. For the record: what a short keeps after funding, how often a coin was 20% higher after 3 days, by year, by place in the 90-day range, and how many rows the list would get. Nothing is picked by that.
//
// RESULT (run 53122872499, results/42; away_recount.py counts the same): everything is shown. On the seen coins any condition was right 61.1% of 4,912 times after 3 days (z 11.7; similar coins 59.5%, since July 2025 62.3%), 급등 62.0%, 개인 몰림 59.0%,
//   업비트·빗썸 급증 65.6% (since July 2025 68.1% of 360), 새 상장 69.4% of 62, 둘 이상 겹침 67.2% of 1,328. Rule 4: the coins that cannot be seen were right less often (58.7%). Of the 97 away coins a day in 2026, 49 have a pair on Binance spot,
//   10 only a market in Korea and 38 neither. A short held for 3 days next to the average of the others kept 1.0% on 급등 (t 3.2) and 1.5% on 업비트·빗썸 급증 (t 3.5) after funding, before fees; on the coins of the site nothing was left.
// Put right afterwards: the two shares of December above are measured with two yardsticks. Against the middle of the whole list it was 134 of 224 on coins that are not there and 109 of 194 on those that are.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { read as readBithumb } from './bithumb_test.mjs';

export default function (ctx) {
  const { T0, N, H, HZ, syms, D, list, ret, mid, grade, events, collect, seen, spot, split, SPLIT, I0, median, mean, year, cost } = ctx, pc = (v, d = 1) => v === v && v != null ? (v * 100).toFixed(d) + '%' : '-';
  // from when until when each contract's coin is on Hyperliquid, as in chart_here.mjs
  const P = process.env.HLD.split(',').map(f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)))), all = Object.assign({}, ...P.map(p => p.c)), off = Math.round((P[0].D0 - T0) / (24 * H)) + 1, short = s => { const b = s.slice(0, -4), k = b.match(/^(10+|1M)(?=[A-Z])/)?.[0]; return k === '1000' ? ['k' + b.slice(4), b.slice(4)] : k ? [b.slice(k.length), b] : [b]; };
  const span = syms.map((sym, s) => { const n = short(sym).find(x => all[x]), c = n && all[n]; if (!c) return null; const q = []; let a = -1, b = -1; c.c.forEach((x, d) => { const i = (d + off) * 24; if (!(x > 0)) return; if (a < 0) a = i; b = i; if (i >= 0 && i < N && D.px[s][i] > 0) q.push(x / D.px[s][i]); }); if (!q.length) return null; const m = median(q), z = m / 10 ** Math.round(Math.log10(m)); return Math.abs(z - 1) > .1 ? null : [a, b >= N - 30 ? N : b + 1]; });
  const here = (s, i) => !!span[s] && i >= span[s][0] && i < span[s][1];
  const { bt } = readBithumb(ctx), LI = JSON.parse(fs.readFileSync(process.env.LISTINGS)), key = { bit: 'bithumb', cb: 'coinbase', bn: 'binance' }, at = {}; for (const k in key) at[k] = new Map(LI[key[k]].map(o => [o.j, Math.round((o.first - T0) / H) + 1]));
  const where = (s, i) => { const o = {}, u = seen(s, i)?.h; if (u) o.up = u; for (const k in key) { const a = at[k].has(s) ? i - at[k].get(s) + 1 : 0; if (a >= 1) o[k] = a; } return o; };
  const src = (s, i) => { if (spot(s, i)?.v >= 0) return 'spot'; const u = seen(s, i), b = bt(s, i); return u?.v >= 0 || b?.v >= 0 ? 'krw' : 'none'; };

  // what was on at every hour, as the rules of the page see it
  const BIT = { up: 1, cx: 2, sp: 4, ub: 8, nl: 16, bs: 32 }, B = syms.map(() => new Uint8Array(N)), ones = b => { let n = 0; for (; b; b &= b - 1) n++; return n; }; events(false, (s, i, q) => { let b = q.high ? 64 : 0; for (const [, k] of q.down) b |= BIT[k]; B[s][i] = b; }, seen, spot, where, bt);
  // LATE=1 (late_site.mjs): 숏 쏠림 is one of them, by the funding that the archive tells a day late
  const WITH = process.env.LATE === '1', C = WITH ? { any: b => b & 31, up: b => b & 1, cx: b => b & 2, sp: b => b & 4, ub: b => b & 8, nl: b => b & 16, two: b => ones(b & 63) > 1, 'two without sp': b => ones(b & 27) + (b & 32 && b & 3 ? 1 : 0) > 1, 'two only with sp': b => ones(b & 63) > 1 && !(ones(b & 27) + (b & 32 && b & 3 ? 1 : 0) > 1) }
    : { any: b => b & 27, up: b => b & 1, cx: b => b & 2, ub: b => b & 8, nl: b => b & 16, two: b => ones(b & 27) + (b & 32 && b & 3 ? 1 : 0) > 1, 'any with sp': b => b & 31, sp: b => b & 4, 'two with sp': b => ones(b & 63) > 1 }, K = Object.keys(C), SHOW = WITH ? 7 : 6;
  const ev = {}; for (const k of K) { ev[k] = collect((s, i) => !!C[k](B[s][i])); ev[k + ' high'] = collect((s, i) => !!C[k](B[s][i]) && !!(B[s][i] & 64)); ev[k + ' below'] = collect((s, i) => !!C[k](B[s][i]) && !(B[s][i] & 64)); }

  const days = {}; for (let i = Math.ceil(I0 / 24) * 24; i < N; i += 24) { const y = days[year(i)] ??= { d: 0, n: 0, spot: 0, krw: 0, none: 0, on: 0 }; y.d++; for (const s of list[i]) if (!here(s, i)) { const w = src(s, i); y.n++; y[w]++; if (w !== 'none' && C.any(B[s][i])) y.on++; } }
  console.log('\n== coins of the list that are not on Hyperliquid, a day: all, with a pair on Binance spot, only on Upbit or Bithumb, neither | seen ones with a condition on at 00:00 UTC =='); for (const y in days) { const v = days[y], f = k => (v[k] / v.d).toFixed(1); console.log(`${y}: ${f('n')} = ${f('spot')} + ${f('krw')} + ${f('none')} | ${f('on')}`); }

  const G = { seen: ([s, i]) => !here(s, i) && src(s, i) !== 'none', spot: ([s, i]) => !here(s, i) && src(s, i) === 'spot', krw: ([s, i]) => !here(s, i) && src(s, i) === 'krw', none: ([s, i]) => !here(s, i) && src(s, i) === 'none', 'on Hyperliquid': ([s, i]) => here(s, i) }, se = g => Math.abs((g.hit - .5) / g.z) || .5 / Math.sqrt(g.n), R = {};
  const jump = e => { const v = e.filter(([, i]) => i + 72 < N); return v.length ? v.filter(([s, i]) => ret(s, i, 72) >= .2).length / v.length : NaN; };
  for (const g in G) { console.log(`\n== ${g}: behind the middle of the list after 24 h / 3 days / 7 days, z after 3 days | similar coins, twins after 3 days | since ${SPLIT} | the price itself no higher | 20% higher after 3 days ==`); R[g] = {};
    for (const k of K) { const e = ev[k].filter(G[g]), q = HZ.map(h => grade(e, -1, h)), l = grade(e.filter(x => x[1] >= split), -1, 72); R[g][k] = { n: e.length, q, l }; if (!q[1]) { console.log(`${k.padEnd(12)} n=${String(e.length).padStart(5)} | none`); continue; }
      console.log(`${k.padEnd(12)} n=${String(e.length).padStart(5)} | ${q.map(x => x ? pc(x.all.hit) : '-').join(' / ')} z ${q[1].all.z.toFixed(1)} | ${q[1].peer ? `${pc(q[1].peer.hit)} z ${q[1].peer.z.toFixed(1)}` : '-'}, ${q[1].twin ? `${pc(q[1].twin.hit)} z ${q[1].twin.z.toFixed(1)}` : '-'} | ${l ? `${pc(l.all.hit)} of ${l.n}, similar ${pc(l.peer?.hit)}` : '-'} | ${q.map(x => x ? pc(1 - x.up) : '-').join(' / ')} | ${pc(jump(e))}`); } }

  console.log(''); const ok = {}; for (const k of K.slice(0, SHOW)) { const r = R.seen[k], a = r.q[1]?.all, p = r.q[1]?.peer, l = r.l?.all; ok[k] = k === 'nl' ? a?.hit > .5 && l?.hit > .5 : a?.hit > .5 && a.z >= 2 && l?.hit > .5 && p?.hit > .5 && p.z >= 2; console.log(`>> rule 3, ${k}: ${ok[k] ? 'IS SHOWN' : 'is not shown'} (${a ? `${pc(a.hit)} of ${a.n}, z ${a.z.toFixed(1)}` : '-'}; similar coins ${p ? `${pc(p.hit)}, z ${p.z.toFixed(1)}` : '-'}; since ${SPLIT} ${l ? `${pc(l.hit)} of ${l.n}` : '-'})`); }
  for (const k of ['any', 'up', 'cx', 'two']) { const a = R.none[k].q[1]?.all, b = R.seen[k].q[1]?.all; if (a && b) { const d = (a.hit - b.hit) / Math.hypot(se(a), se(b)); console.log(`>> rule 4, ${k}: ${d >= 2 ? 'the coins that cannot be seen were right MORE often' : 'no more often right where the coin cannot be seen'} (${pc(a.hit)} of ${a.n} against ${pc(b.hit)} of ${b.n}, ${d.toFixed(1)} standard errors)`); } }

  console.log('\n== seen coins by place in the 90-day range, after 3 days: upper third | below =='); for (const k of K.slice(0, SHOW)) console.log(k.padEnd(4), ['high', 'below'].map(w => { const g = grade(ev[`${k} ${w}`].filter(G.seen), -1, 72); return g ? `${pc(g.all.hit)} of ${g.n}, z ${g.all.z.toFixed(1)}` : 'none'; }).join(' | '));
  console.log('\n== seen coins by year, after 3 days =='); for (const k of K.slice(0, SHOW)) { const Y = {}; for (const e of ev[k].filter(G.seen)) (Y[year(e[1])] ??= []).push(e); console.log(k.padEnd(4), Object.entries(Y).map(([y, e]) => { const g = grade(e, -1, 72); return `${y}: ${g ? `${pc(g.all.hit)} of ${g.n}` : '-'}`; }).join(' | ')); }
  cost(Object.fromEntries(['up', 'cx', ...(WITH ? ['sp'] : []), 'ub', 'nl', 'two'].map(k => [k, ev[k].filter(G.seen)])));
  // does it matter that the collector sees the spot price and not the contract's? 급등 by either, on coins with a pair
  { const raw = fs.readFileSync(process.env.SPOT), hl = raw.readUInt32LE(0), o = JSON.parse(raw.subarray(4, 4 + hl)), S = {}; o.m.forEach((m, k) => { const p = raw.byteOffset + 4 + hl + 2 * k * N * 4; S[m.j] = new Float32Array(raw.buffer.slice(p, p + N * 4)); });
    let n = 0, both = 0, never = 0; for (const [s, i] of ev.up.filter(G.spot)) { const q = S[s], rose = j => q[j] / q[j - 24] - 1 >= .15; n++; if (rose(i)) { both++; continue; } let hit = false; for (let j = i; j <= Math.min(N - 1, i + 3); j++) hit ||= rose(j); never += !hit; }
    console.log(`\n급등 by the contract's price: on at the same hour by the spot price in ${pc(both / n)} of ${n}, not within 3 hours after either in ${pc(never / n)}`); }
  // for the page
  const put = {}; for (const k of K.slice(0, SHOW)) { const r = R.seen[k], h = w => HZ.map(x => { const g = grade(ev[`${k} ${w}`].filter(G.seen), -1, x); return g ? +(g.all.hit * 100).toFixed(1) : null; }); put[k] = { n: r.n, hit: r.q.map(x => x ? +(x.all.hit * 100).toFixed(1) : null), hi: h('high'), lo: h('below'), real: r.q.map(x => x ? +((1 - x.up) * 100).toFixed(1) : null), since: r.l ? [+(r.l.all.hit * 100).toFixed(1), r.l.n] : null, jump: +(jump(ev[k].filter(G.seen)) * 100).toFixed(1) }; } console.log('\nPAGE ' + JSON.stringify(put));
  // the same lines as in away_recount.py
  for (const k of K.slice(0, SHOW)) { const r = R.seen[k], f = x => x === null ? '-' : x.toFixed(1); console.log(`AWAY ${k.padEnd(4)} n=${r.n} | ${put[k].hit.map(f).join(' / ')} | since ${r.l ? `${f(r.l.all.hit * 100)} of ${r.l.n}` : '-'} | high ${put[k].hi.map(f).join(' / ')} | below ${put[k].lo.map(f).join(' / ')} | no higher itself ${put[k].real.map(f).join(' / ')}`); }
  if (process.env.CASES) fs.writeFileSync(process.env.CASES, JSON.stringify(Object.fromEntries(K.map(k => [k, ev[k].filter(G.seen)]))));
}
