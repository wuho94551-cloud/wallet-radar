// What the page says next to the record of a signal, counted again for the coins that are not on Hyperliquid (away_test.mjs, results/42): is it the top, is it still worth something hours later, and does a rush on Binance's
// spot market make it stronger there as well?
//   the environment of away.yml with LAST=./away_more.mjs: node research/backtest.mjs <hist.bin> none
//
// WRITTEN DOWN BEFORE ANY OF IT WAS COUNTED (2027-01-01, 20:10 in Seoul). Which conditions are shown on these coins is settled by results/42 and is not looked at again. This only decides which sentences stand next to them, and no number
// is picked. Coins: on the list, not on Hyperliquid at that hour, and with a pair on Binance's spot market or a market on Upbit or Bithumb ("seen"). Conditions: 급등, 개인 몰림, 업비트·빗썸 급증, 새 상장 and two of them at once, without 숏 쏠림,
// which the collector cannot see there.
// 1. Top. top_test.mjs as it is, with its own rule 3: what came first within 30 days, 10% down or 10% up, next to the 20 coins that swing as much. What is ahead of those with t >= 2 over all years and on both sides of July 2025 tells
//    something about the top, and the page gives both numbers. For the rest it says that it was no different from similar coins, with the numbers of 고점 and 하락 주의.
// 2. Age. age_test.mjs as it is, with its own rules: 3a for a signal that is still on (a condition is named as wearing off when it is 2 standard errors below its first hour after a day), 3b for one that has gone off (the page gives one
//    share for 1 to 12 hours when the rule holds that far, and the lowest of 1, 6 and 12 hours is that share), 5 for 강함 that has gone off.
// 3. Spot. 급등 or 개인 몰림 with a rush on Binance's spot market (bs), next to the same two without one. Its share stands on the page whatever it is. It goes on making a signal 강함 on these coins when it was right more than half of the time
//    after 3 days with z >= 2 and not less often than without one. If not, the page says next to it that it adds nothing there.
// 4. The coins themselves. Of all seen coins, once a day at 00:00 UTC whatever was on: how many were behind the middle of the list 3 days later, how many no higher than before, how many 20% higher. If more than 52 of 100 were behind without any
//    signal, the page says so next to the record, because then a part of it belongs to the coins and not to the signal.
//
// RESULT (run 53125935513, results/43; away_more_recount.py counts the same). 1: two things tell a little about the top, 하락 주의 (10% down came first 52.4 times out of 100, similar coins 49.2, t 3.7) and 새 상장 (58.3 of only 60, similar coins 44.9).
//   고점 does not (52.4, similar coins 51.7), so the page goes on saying that it means no top. 2: a signal is worth the same for a day (61.2 in its first hour, 60.5 after 12 h, 61.1 after a day; no condition wears off). Gone for 1, 6 and 12 hours it
//   was still right 58.4, 57.5 and 56.8 times out of 100, and 강함 that had gone off 64.4, 63.0 and 63.2, which meets rule 5 (on the coins of Hyperliquid it did not). 3: with a rush on the spot market 67.7 of 987, without 60.7: it goes on making
//   them 강함. 4: without any signal these coins are behind 51.1 times out of 100 (52.9 since July 2025, no more than 52 was the limit over all years): nothing that has to be said, but the page says it all the same.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { read as readBithumb } from './bithumb_test.mjs';
import top from './top_test.mjs';
import age from './age_test.mjs';

export default async function (ctx) {
  const { T0, N, H, HZ, syms, D, list, ret, mid, grade, events, collect, seen, spot, split, SPLIT, I0, median } = ctx, pc = (v, d = 1) => v === v && v != null ? (v * 100).toFixed(d) + '%' : '-';
  // which coin is where, and where its price could be read: the same lines as in away_test.mjs
  const P = process.env.HLD.split(',').map(f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)))), all = Object.assign({}, ...P.map(p => p.c)), off = Math.round((P[0].D0 - T0) / (24 * H)) + 1, short = s => { const b = s.slice(0, -4), k = b.match(/^(10+|1M)(?=[A-Z])/)?.[0]; return k === '1000' ? ['k' + b.slice(4), b.slice(4)] : k ? [b.slice(k.length), b] : [b]; };
  const span = syms.map((sym, s) => { const n = short(sym).find(x => all[x]), c = n && all[n]; if (!c) return null; const q = []; let a = -1, b = -1; c.c.forEach((x, d) => { const i = (d + off) * 24; if (!(x > 0)) return; if (a < 0) a = i; b = i; if (i >= 0 && i < N && D.px[s][i] > 0) q.push(x / D.px[s][i]); }); if (!q.length) return null; const m = median(q), z = m / 10 ** Math.round(Math.log10(m)); return Math.abs(z - 1) > .1 ? null : [a, b >= N - 30 ? N : b + 1]; });
  const here = (s, i) => !!span[s] && i >= span[s][0] && i < span[s][1], { bt } = readBithumb(ctx), priced = (s, i) => spot(s, i)?.v >= 0 || seen(s, i)?.v >= 0 || bt(s, i)?.v >= 0, away = (s, i) => !here(s, i) && priced(s, i);

  // the rules without 숏 쏠림; a rush on the spot market only counts next to one of the two others
  // LATE=1 (late_site.mjs): with it, by the funding that the archive tells a day late
  const WITH = process.env.LATE === '1', bare = WITH ? q => q : q => { const d = q.down.filter(r => r[1] !== 'sp'); return { ...q, down: d.some(r => r[1] === 'up' || r[1] === 'cx') ? d : d.filter(r => r[1] !== 'bs') }; };
  const K = ['any', 'up', 'cx', 'ub', 'nl', 'two', 'bs', 'not bs', ...(WITH ? ['sp', 'sp bs', 'sp not bs'] : [])], bit = Object.fromEntries(K.map((k, n) => [k, 1 << n])), HIGH = 1 << 15, read = (q) => { const k = q.down.map(r => r[1]); let m = q.high ? HIGH : 0; for (const x of k) m |= bit[x] || 0; if (k.length) m |= bit.any; if (k.length > 1) m |= bit.two; const sp = WITH && k.includes('sp'); if ((k.includes('up') || k.includes('cx') || sp) && !k.includes('bs')) m |= bit['not bs']; if (sp) m |= bit[k.includes('bs') ? 'sp bs' : 'sp not bs']; return m; };
  const own = (every, each, ...more) => {   // stands in for events() of backtest.mjs: each() only hears of hours in which the coin is away, and a case is the first hour after a day without the condition, wherever the coin was then
    const M = syms.map(() => new Uint16Array(N)), ev = {}; events(every, (s, i, q) => { const b = bare(q); M[s][i] = read(b); if (away(s, i)) each?.(s, i, b); }, ...more);
    for (const k of K) for (const [w, f] of [['', () => true], [' high', m => m & HIGH], [' below', m => !(m & HIGH)]]) ev[k + w] = collect((s, i) => !!(M[s][i] & bit[k]) && !!f(M[s][i])).filter(([s, i]) => away(s, i)); return ev; };
  const mine = { ...ctx, events: own };

  console.log('\n######## 4. the coins themselves, once a day, whatever was on'); { const c = { n: 0, back: 0, flat: 0, jump: 0 }, l = { ...c }; for (let i = Math.ceil(I0 / 24) * 24; i + 72 < N; i += 24) for (const s of list[i]) { if (!away(s, i)) continue; const r = ret(s, i, 72), m = mid(s, i, 72); for (const o of i >= split ? [c, l] : [c]) { o.n++; o.back += r < m ? 1 : r === m ? .5 : 0; o.flat += !(r > 0); o.jump += r >= .2; } }
    for (const [t, o] of [['all years', c], ['since ' + SPLIT, l]]) console.log(`${t}: ${o.n} coin-days, behind the middle of the list 3 days later ${pc(o.back / o.n)}, no higher itself ${pc(o.flat / o.n)}, 20% higher ${pc(o.jump / o.n)}`); console.log(`>> rule 4: ${c.back / c.n > .52 ? 'HAS TO BE SAID, they fall behind without a signal too' : 'nothing to be said'}`); }

  console.log('\n######## 3. with a rush on the spot market and without'); const LI = JSON.parse(fs.readFileSync(process.env.LISTINGS)), key = { bit: 'bithumb', cb: 'coinbase', bn: 'binance' }, at = {}; for (const k in key) at[k] = new Map(LI[key[k]].map(o => [o.j, Math.round((o.first - T0) / H) + 1]));
  const where = (s, i) => { const o = {}, u = seen(s, i)?.h; if (u) o.up = u; for (const k in key) { const a = at[k].has(s) ? i - at[k].get(s) + 1 : 0; if (a >= 1) o[k] = a; } return o; };
  const ev = own(false, null, seen, spot, where, bt), R = {}, num = (e, h) => { const g = grade(e, -1, h); return g ? +(g.all.hit * 100).toFixed(1) : null; };
  for (const k of ['up', 'cx', ...(WITH ? ['sp', 'sp bs', 'sp not bs'] : []), 'bs', 'not bs', 'two', 'any']) { const e = ev[k], q = HZ.map(h => grade(e, -1, h)), l = grade(e.filter(x => x[1] >= split), -1, 72); R[k] = q[1]; console.log(`${k.padEnd(6)} n=${String(e.length).padStart(5)} | ${q.map(x => x ? pc(x.all.hit) : '-').join(' / ')}, z after 3 days ${q[1]?.all.z.toFixed(1)} | similar coins ${pc(q[1]?.peer?.hit)}, twins ${pc(q[1]?.twin?.hit)} | since ${SPLIT} ${l ? `${pc(l.all.hit)} of ${l.n}` : '-'} | no higher itself ${pc(1 - q[1]?.up)}`); }
  const a = R.bs?.all, b = R['not bs'].all; console.log(`>> rule 3: ${a && a.hit > .5 && a.z >= 2 && a.hit >= b.hit ? 'goes on making it 강함' : 'ADDS NOTHING there'} (${pc(a?.hit)} of ${a?.n}, z ${a?.z.toFixed(1)}; without ${pc(b.hit)} of ${b.n})`);
  console.log('PAGE bs ' + JSON.stringify({ n: ev.bs.length, hit: HZ.map(h => num(ev.bs, h)), hi: HZ.map(h => num(ev['bs high'], h)), lo: HZ.map(h => num(ev['bs below'], h)) }));
  for (const k of ['bs', 'not bs', ...(WITH ? ['sp bs', 'sp not bs'] : [])]) console.log(`MORE ${k.padEnd(6)} n=${ev[k].length} | ${HZ.map(h => num(ev[k], h)?.toFixed(1)).join(' / ')} | high ${HZ.map(h => num(ev[k + ' high'], h)?.toFixed(1)).join(' / ')} | below ${HZ.map(h => num(ev[k + ' below'], h)?.toFixed(1)).join(' / ')}`);   // as away_more_recount.py prints it

  console.log('\n######## 1. was it the top?'); await top(mine);
  console.log('\n######## 2. how long is it worth something?'); await age(mine);
}
