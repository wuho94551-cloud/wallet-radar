// Would it have paid to watch these wallets? Grades 매집 (they buy) and 스마트 매도 (they sell) on a year of daily positions.
//   node research/wallets_test.mjs <prices.json.gz> <pos-*.jsonl.gz ...>        (both from wallets_fetch.mjs)
//
// WRITTEN DOWN BEFORE THE FIRST RUN (2026-12-24)
//
// 1. The site's present rule is one fixed idea, so it is graded on the whole year, no picking: the 300 wallets with the largest all-time
//    profit, a day's or a week's net buying of 5% of what they hold and more, price still within 2%, several wallets, new longs.
//    It counts as working when its new signals are right at least 53% of the time against coins of similar volatility (3 days later for the
//    daily window, 7 days later for the weekly one), at 2 standard errors counted by stretches of that length.
// 2. Other groups and measures: 11 groups x 3 windows (1, 3, 7 days) x 2 measures (money, heads) and which side each group is on.
//    They are compared on January to June 2026 only, by the rank correlation of the group's net buying with how the coin does over the next
//    3 days among the 20 coins of most similar volatility. The three groups with the strongest value (each with its best window and measure)
//    go on.
// 3. Those three are checked once on July to December 14: same sign, and beyond what 98.3% of coin shuffles give (0.05 / 3, one-sided).
// 4. A group that passes replaces the present one. Its signals on the site keep the present thresholds only if they too are right at least
//    53% of the time over the whole year; otherwise the net buying is shown as information without a signal.
// 5. If nothing passes, the site says that following these wallets has shown no edge, and neither 매집 nor 스마트 매도 may put a coin at the
//    top of the list by itself.
// 6. ADDED THE SAME DAY, after 1 had shown that the weekly buying was right 57.7% of the time (253 signals) and before this part was run: coins that
//    these wallets hold may do better than their peers anyway. So the weekly buying is also held against the coins that could have given the
//    signal on the same days (the group holds $1M and more of the coin, price up 2% at most). It stays a signal only if random picks among
//    them are ahead as often in less than 5% of 5,000 draws.
// 7. ADDED AFTER 6 HAD PASSED (0.6% of the draws) and before this part was run, to settle how the site shows it. Stocks, indices, commodities and FX
//    keep the weekly buying only if it passes the bar of 1 on them too. The site calls the buying 추격 매수 instead of 매집 when the price is in the
//    upper third of its 90-day range: the two become one signal unless their shares of right calls differ by 2 standard errors.
//
// Groups are picked on the first of each month with what was known then. A day's flow is the change of each wallet's average position
// between two days, known when the second day ends, and results are counted from that day's closing price.
import fs from 'node:fs';
import zlib from 'node:zlib';

const DAY = 864e5, [, , priceFile, ...posFiles] = process.argv;
const D0 = Date.UTC(2025, 9, 1) / DAY, D1 = Date.UTC(2026, 11, 14) / DAY, ND = D1 - D0 + 1;          // days with positions
const MONTHS = Array.from({ length: 12 }, (_, i) => Date.UTC(2026, i, 1) / DAY), START = MONTHS[0], HALF = MONTHS[6];
const WIN = [1, 3, 7], HOR = [1, 3, 7], NPERM = +(process.env.NPERM || 2000);
const GROSS_RANK = 5e5, GROSS_EVENT = 1e6, MOVE_USD = 1e4, MIN_VOL = 2e6, PEERS = 20;
const say = (...a) => console.log(...a), f1 = v => (v >= 0 ? '+' : '') + v.toFixed(1), f3 = v => (v >= 0 ? '+' : '') + v.toFixed(3), date = d => new Date(d * DAY).toISOString().slice(0, 10);
const median = a => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- prices ---------- */
const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(priceFile)));
const P0 = Date.UTC(2025, 6, 1) / DAY, NP = Date.UTC(2026, 11, 26) / DAY - P0, coins = Object.keys(raw).filter(c => c !== 'PAXG'), id = new Map(coins.map((c, i) => [c, i])), NC = coins.length;
const trad = coins.map(c => c.includes(':')), close = coins.map(() => new Float64Array(NP).fill(NaN)), dvol = coins.map(() => new Float64Array(NP));
const today = Math.floor(Date.now() / DAY);
coins.forEach((c, i) => { for (const [d, , , , cl, v] of raw[c].r) if (d >= P0 && d - P0 < NP && d < today) { close[i][d - P0] = cl; dvol[i][d - P0] = v; } });   // today's candle is not finished
const px = (i, d) => close[i][d - P0];
const mean30 = (i, d) => { let s = 0; for (let k = 0; k < 30; k++) s += dvol[i][d - P0 - k]; return s / 30; };
const vola = (i, d) => { let n = 0, s = 0, q = 0; for (let k = 0; k < 30; k++) { const r = Math.log(px(i, d - k) / px(i, d - k - 1)); if (r === r) { n++; s += r; q += r * r; } } return n >= 20 ? Math.sqrt(q / n - (s / n) ** 2) : NaN; };

// the coins that count on a day, their results, and each one's place among the coins of similar volatility
const days = []; for (let d = START; d <= D1; d++) days.push(d);
const place = {}, rel = {}, past = {}, uni = {};
for (const kind of ['c', 'x']) {
  uni[kind] = new Map(); place[kind] = HOR.map(() => coins.map(() => new Float32Array(days.length).fill(NaN))); past[kind] = WIN.map(() => coins.map(() => new Float32Array(days.length).fill(NaN)));
  rel[kind] = HOR.map(() => coins.map(() => null));
  days.forEach((d, t) => {
    const L = []; for (let i = 0; i < NC; i++) if (trad[i] === (kind === 'x') && px(i, d) > 0 && mean30(i, d) >= MIN_VOL) { const v = vola(i, d); if (v > 0) L.push([i, v]); }
    L.sort((a, b) => a[1] - b[1]); uni[kind].set(d, L.map(x => x[0]));
    const put = (ret, dst, store) => {
      const R = L.map(([i]) => ret(i)), ok = L.map((x, j) => j).filter(j => R[j] === R[j]), all = median(ok.map(j => R[j])), n = ok.length;
      if (n < 8) return;
      ok.forEach((j, a) => {
        const w = Math.min(PEERS, n - 1), b = Math.max(0, Math.min(a - (w >> 1), n - 1 - w)); let beat = 0; const peers = [];
        for (let q = b; q <= b + w; q++) if (q !== a) { const r = R[ok[q]]; peers.push(r); beat += R[j] > r ? 1 : R[j] === r ? .5 : 0; }
        dst[L[j][0]][t] = beat / peers.length - .5;
        if (store) (store[L[j][0]] ??= new Map()).set(d, [R[j] - all, R[j] - median(peers), R[j]]);
      });
    };
    HOR.forEach((h, k) => put(i => px(i, d + h) / px(i, d) - 1, place[kind][k], rel[kind][k]));
    WIN.forEach((w, k) => put(i => px(i, d) / px(i, d - w) - 1, past[kind][k], null));
  });
}
{
  const n = d => uni.c.get(d).length; say(`coins with $${MIN_VOL / 1e6}M a day: ${MONTHS.map(m => n(m)).join(' ')} (first of each month), stocks and FX: ${MONTHS.map(m => uni.x.get(m).length).join(' ')}`);
}

/* ---------- wallets ---------- */
const W = []; let lines = 0, unknown = new Map();
for (const f of posFiles) {
  const buf = zlib.gunzipSync(fs.readFileSync(f)); let s = 0;
  while (s < buf.length) {
    let e = buf.indexOf(10, s); if (e < 0) e = buf.length; const w = JSON.parse(buf.toString('utf8', s, e)); s = e + 1; lines++;
    const q = new Map();   // coin -> average position per day
    for (const [d, c, v] of w.rows) { const i = id.get(w.coins[c]); if (i == null) { unknown.set(w.coins[c], (unknown.get(w.coins[c]) || 0) + 1); continue; } if (d < D0 || d > D1) continue; let a = q.get(i); if (!a) q.set(i, a = new Float64Array(ND)); a[d - D0] += v; }
    const held = new Uint16Array(ND); for (const a of q.values()) for (let k = 0; k < ND; k++) if (a[k]) held[k]++;
    const at = (h, j, d) => { const t = d * 24; let v = null; for (const x of h) { if (x[0] > t) break; v = x[j]; } return v; };
    W.push({ a: w.a, mm: w.mm, q, held, av: d => at(w.av, 1, d), pnl: d => at(w.av, 2, d), pp: d => at(w.pp, 1, d) });
  }
}
say(`${lines} wallets, ${W.filter(w => w.mm).length} market makers, ${W.reduce((a, w) => a + w.q.size, 0)} wallet and coin pairs; coins without a price: ${[...unknown].sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x.join(' ')).join(', ') || 'none'}`);

/* ---------- groups, picked on the first of each month ---------- */
const NAMES = { site: '사이트(누적 수익 상위 300)', active: '누적 수익 상위, 한 달 안에 거래', perp: '선물 수익 상위, 한 달 안에 거래', q90: '90일 선물 수익 상위', steady: '석 달 내리 선물 수익', loser: '사이트(누적 손실 상위 300)', loserA: '누적 손실 상위, 한 달 안에 거래', loser90: '90일 선물 손실 상위', coin: '그 코인에서 90일 동안 가장 많이 번 15', coinL: '그 코인에서 90일 동안 가장 많이 잃은 15', mix: '수익 상위가 사고 손실 상위가 파는 정도' };
const GROUPS = Object.keys(NAMES), DIR = { loser: -1, loserA: -1, loser90: -1, coinL: -1 };
const F = { L: 0, S: 1, nl: 2, ns: 3, net: 4 }, K = { dq: 0, up: 1, dn: 2, la: 3, sc: 4, lc: 5, sa: 6, abs: 7, top: 8 }, NF = 5 + WIN.length * 9;
const cell = Object.fromEntries(GROUPS.filter(g => g !== 'mix').map(g => [g, new Float64Array(NC * days.length * NF)])), at = (g, i, t) => (i * days.length + t) * NF;
const sizes = {}, now = {};
function add(g, i, a, from, to) {
  const A = cell[g];
  for (let d = from; d < to; d++) {
    const t = d - START, k = d - D0, P = px(i, d); if (!(P > 0)) continue;
    const q1 = a[k], o = at(g, i, t);
    if (q1 > 0) { A[o] += q1 * P; A[o + 2]++; } else if (q1 < 0) { A[o + 1] -= q1 * P; A[o + 3]++; }
    A[o + 4] += q1 * P;
    for (let j = 0; j < WIN.length; j++) {
      const q0 = a[k - WIN[j]], dd = (q1 - q0) * P; if (!dd) continue;
      const b = o + 5 + j * 9, dl = (Math.max(q1, 0) - Math.max(q0, 0)) * P, ds = (Math.min(q1, 0) - Math.min(q0, 0)) * P;
      A[b] += dd; if (dd >= MOVE_USD) A[b + 1]++; else if (dd <= -MOVE_USD) A[b + 2]++;
      A[b + (dl > 0 ? 3 : 5)] += Math.abs(dl); A[b + (ds > 0 ? 4 : 6)] += Math.abs(ds);
      A[b + 7] += Math.abs(dd); if (Math.abs(dd) > A[b + 8]) A[b + 8] = Math.abs(dd);
    }
  }
}
const pnl90 = (i, a, T) => { let s = 0; for (let d = T - 90; d < T; d++) { const v = a[d - D0]; if (v) { const r = px(i, d) - px(i, d - 1); if (r === r) s += v * r; } } return s; };
MONTHS.forEach((T, m) => {
  const to = Math.min(MONTHS[m + 1] ?? D1 + 1, D1 + 1), pool = [];
  for (const w of W) {
    const av = w.av(T), pnl = w.pnl(T); if (av == null || pnl == null) continue;
    let on = 0, sum = 0; for (let d = T - 30; d < T; d++) { const h = w.held[d - D0]; if (h) { on++; sum += h; } }
    const pp = w.pp(T) ?? 0, p30 = w.pp(T - 30) ?? 0, p60 = w.pp(T - 60) ?? 0, p90 = w.pp(T - 90) ?? 0;
    pool.push({ w, av, pnl, pp, q: pp - p90, m: [pp - p30, p30 - p60, p60 - p90], on, mm: w.mm || (on && sum / on > 40) });
  }
  const top = (f, by, n = 300) => pool.filter(f).sort((a, b) => by(b) - by(a)).slice(0, n), ok = x => !x.mm && x.on > 0;
  const G = {
    site: top(x => x.av >= 1e5 && x.pnl >= 1e6, x => x.pnl).filter(x => !x.mm),
    active: top(x => ok(x) && x.av >= 1e5 && x.pnl >= 1e6, x => x.pnl),
    perp: top(x => ok(x) && x.av >= 1e5 && x.pp >= 1e6, x => x.pp),
    q90: top(x => ok(x) && x.av >= 1e5 && x.q >= 5e5, x => x.q),
    steady: top(x => ok(x) && x.av >= 1e5 && x.m.every(v => v > 0) && x.q >= 2.5e5, x => x.q),
    loser: top(x => x.av >= 5e4 && x.pnl <= -5e5, x => -x.pnl).filter(x => !x.mm),
    loserA: top(x => ok(x) && x.av >= 5e4 && x.pnl <= -5e5, x => -x.pnl),
    loser90: top(x => ok(x) && x.av >= 5e4 && x.q <= -5e5, x => -x.q),
  };
  for (const [g, L] of Object.entries(G)) { (sizes[g] ??= []).push(L.length + (g === 'site' || g === 'loser' ? '(' + L.filter(x => x.on).length + ')' : '')); for (const x of L) for (const [i, a] of x.w.q) add(g, i, a, T, to); }
  if (m === 11) for (const g in G) now[g] = G[g];
  const by = new Map(); for (const x of pool) if (!x.mm) for (const [i, a] of x.w.q) { const p = pnl90(i, a, T); if (Math.abs(p) >= 5e4) { let l = by.get(i); if (!l) by.set(i, l = []); l.push([p, a]); } }
  let nc = 0, nl = 0; for (const [i, l] of by) { l.sort((a, b) => b[0] - a[0]); const c = l.filter(x => x[0] > 0).slice(0, 15), b = l.filter(x => x[0] < 0).slice(-15); if (c.length >= 5) { nc++; for (const [, a] of c) add('coin', i, a, T, to); } if (b.length >= 5) { nl++; for (const [, a] of b) add('coinL', i, a, T, to); } }
  (sizes.coin ??= []).push(nc + ' coins'); (sizes.coinL ??= []).push(nl + ' coins');
});
say('\nwallets in each group, by month (in brackets: held a perp in the month before)'); for (const g in sizes) say(' ', g.padEnd(8), sizes[g].join(' '));
{   // to hold against the collector's own record of these days
  say('\nwhat the present groups held on the last day, $M long / short');
  for (const g of ['site', 'loser']) say(' ', g.padEnd(8), ['BTC', 'ETH', 'SOL', 'HYPE', 'PUMP', 'ZEC'].filter(c => id.has(c)).map(c => { const o = at(g, id.get(c), days.length - 1); return `${c} ${(cell[g][o] / 1e6).toFixed(1)}/${(cell[g][o + 1] / 1e6).toFixed(1)}`; }).join('  '));
}

/* ---------- rank correlation ---------- */
// one way of reading a group: a value for every coin and day where the group holds enough, as ranks scaled to mean 0 and variance 1 per day
const halves = [[START, HALF - 4], [HALF, D1]], IN = (d, h) => d >= halves[h][0] && d <= halves[h][1];
const ranked = new Map();
function ranksOf(g, m, j, kind) {   // m: money, heads, side
  const key = g + m + j + kind; if (ranked.has(key)) return ranked.get(key);
  const out = days.map((d, t) => {
    const A = cell[g], v = [];
    for (const i of uni[kind].get(d)) {
      const o = at(g, i, t), gross = A[o] + A[o + 1]; if (gross < GROSS_RANK) continue;
      const b = o + 5 + j * 9; v.push([i, m === 'side' ? A[o + 4] / gross : m === 'money' ? A[b] / gross : A[b + 1] + A[b + 2] ? (A[b + 1] - A[b + 2]) / (A[b + 1] + A[b + 2]) * Math.min(1, (A[b + 1] + A[b + 2]) / 4) : 0]);
    }
    if (v.length < 8) return [];
    v.sort((a, b) => a[1] - b[1]); const n = v.length, r = new Float64Array(n);
    for (let a = 0; a < n;) { let b = a; while (b + 1 < n && v[b + 1][1] === v[a][1]) b++; for (let q = a; q <= b; q++) r[q] = (a + b) / 2 - (n - 1) / 2; a = b + 1; }
    let s = 0; for (const x of r) s += x * x; if (!s) return []; const sd = Math.sqrt(s / n); return v.map((x, q) => [x[0], r[q] / sd]);
  });
  ranked.set(key, out); return out;
}
function mixed(m, j, kind) {   // the profitable buy what the losing sell
  const A = ranksOf('active', m, j, kind), B = ranksOf('loserA', m, j, kind);
  return days.map((_, t) => { const b = new Map(B[t]), v = A[t].filter(x => b.has(x[0])).map(x => [x[0], x[1] - b.get(x[0])]); if (v.length < 8) return []; const mu = v.reduce((a, x) => a + x[1], 0) / v.length, sd = Math.sqrt(v.reduce((a, x) => a + (x[1] - mu) ** 2, 0) / v.length); return sd ? v.map(x => [x[0], (x[1] - mu) / sd]) : []; });
}
const WAYS = []; for (const g of GROUPS) for (const m of ['money', 'heads']) WIN.forEach((w, j) => WAYS.push([g, m, j])); for (const g of GROUPS) if (g !== 'mix') WAYS.push([g, 'side', 0]);
const valuesOf = ([g, m, j], kind = 'c') => g === 'mix' ? mixed(m, j, kind) : ranksOf(g, m, j, kind);
const SD = Math.sqrt(1 / 12 * (1 + 2 / PEERS));   // spread of a place among 20 peers
function corr(V, U, half) { let s = 0, n = 0; days.forEach((d, t) => { if (!IN(d, half)) return; for (const [i, v] of V[t]) { const u = U[i][t]; if (u === u) { s += v * u; n++; } } }); return [n ? s / n / SD : NaN, n]; }
// what chance gives: every coin's record is paired with the results of another coin over the same half year, so runs of days stay together
function shuffles(ways, half, kind, hk, N, seed) {
  const U = place[kind][hk], all = [...new Set(days.filter(d => IN(d, half)).flatMap(d => uni[kind].get(d)))], rnd = rng(seed), map = new Int32Array(NC), flat = ways.map(w => { const V = valuesOf(w, kind), I = [], T = [], X = []; days.forEach((d, t) => { if (IN(d, half)) for (const [i, v] of V[t]) { I.push(i); T.push(t); X.push(v); } }); return [Int32Array.from(I), Int32Array.from(T), Float64Array.from(X)]; });
  const out = ways.map(() => new Float64Array(N));
  for (let r = 0; r < N; r++) {
    const p = all.slice(); for (let a = p.length - 1; a > 0; a--) { const b = Math.floor(rnd() * (a + 1)); [p[a], p[b]] = [p[b], p[a]]; } all.forEach((c, a) => { map[c] = p[a]; });
    flat.forEach(([I, T, X], w) => { let s = 0, n = 0; for (let q = 0; q < I.length; q++) { const u = U[map[I[q]]][T[q]]; if (u === u) { s += X[q] * u; n++; } } out[w][r] = s / Math.max(1, n) / SD; });
  }
  return out;
}
// the coins in the top fifth against those in the bottom fifth, in % against the middle of their peers
function fifths(V, kind, hk, half) {
  const a = [], b = []; days.forEach((d, t) => { if (!IN(d, half)) return; const v = [...V[t]].sort((x, y) => x[1] - y[1]), n = Math.max(1, Math.round(v.length / 5)); if (v.length < 8) return; for (const [i] of v.slice(0, n)) { const r = rel[kind][hk][i]?.get(d); if (r) a.push(r[1]); } for (const [i] of v.slice(-n)) { const r = rel[kind][hk][i]?.get(d); if (r) b.push(r[1]); } });
  const m = x => x.reduce((s, v) => s + v, 0) / x.length * 100, h = x => x.filter(v => v > 0).length / x.length * 100; return `top fifth ${f1(m(b))}% (${h(b).toFixed(0)}% ahead), bottom fifth ${f1(m(a))}% (${h(a).toFixed(0)}% ahead)`;
}
say('\n=== January to June: every way of reading the groups, 3 days later (rank correlation; z against 0 from coin shuffles) ===');
const NUM = { today, sign: Object.fromEntries(GROUPS.map(g => [g, DIR[g] || 1])), corr: [], events: [] };   // for wallets_recount.py
const S1 = shuffles(WAYS, 0, 'c', 1, NPERM, 11), sdOf = a => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length), res = WAYS.map((w, k) => { const V = valuesOf(w), [c, n] = corr(V, place.c[1], 0), sd = sdOf(S1[k]); return { w, k, V, c, n, sd, z: c / sd * 1 }; });
for (const x of res) if (x.n) NUM.corr.push([...x.w.slice(0, 2), WIN[x.w[2]], 0, 3, x.c, x.n]);
const best = new Float64Array(NPERM); for (let r = 0; r < NPERM; r++) { let m = 0; WAYS.forEach((_, k) => { if (res[k].n > 500) m = Math.max(m, Math.abs(S1[k][r] / res[k].sd)); }); best[r] = m; } best.sort();
say(`strongest of ${WAYS.length} that chance gives: |z| ${best[NPERM >> 1].toFixed(2)} half of the time, ${best[Math.floor(NPERM * .95)].toFixed(2)} in 5% of the shuffles`);
const label = ([g, m, j]) => `${g} ${m === 'side' ? 'net side' : m + ' ' + WIN[j] + 'd'}`;
for (const g of GROUPS) say(' ', g.padEnd(8), res.filter(x => x.w[0] === g).map(x => `${x.w[1] === 'side' ? 'side' : x.w[1] + WIN[x.w[2]]} ${f3(x.c)} z${f1(x.z)}`).join(' | '), `n=${Math.max(...res.filter(x => x.w[0] === g).map(x => x.n))}`);
const pick = []; for (const x of [...res].filter(x => x.n > 500).sort((a, b) => Math.abs(b.z) - Math.abs(a.z))) if (!pick.some(y => y.w[0] === x.w[0])) { pick.push(x); if (pick.length === 3) break; }
say('go on:', pick.map(x => `${label(x.w)} (${f3(x.c)}, z ${f1(x.z)})`).join(', '));

if (process.env.CONFIRM === '1') {
  say('\n=== July to December 14: the three that went on, looked at once ===');
  const S2 = shuffles(pick.map(x => x.w), 1, 'c', 1, NPERM * 2, 12);
  pick.forEach((x, k) => { const [c, n] = corr(x.V, place.c[1], 1); HOR.forEach((h, hk) => NUM.corr.push([...x.w.slice(0, 2), WIN[x.w[2]], 1, h, ...corr(x.V, place.c[hk], 1)])); const s = Math.sign(x.c), p = S2[k].filter(v => v * s >= c * s).length / S2[k].length;
    say(` ${label(x.w)}: ${f3(c)} (n ${n}), chance gives as much in ${(p * 100).toFixed(1)}% of shuffles: ${p <= .05 / 3 && c * s > 0 ? 'PASSES' : 'does not pass'}`);
    HOR.forEach((h, hk) => say(`    ${h}d later: Jan-Jun ${f3(corr(x.V, place.c[hk], 0)[0])}, Jul-Dec ${f3(corr(x.V, place.c[hk], 1)[0])}; Jul-Dec ${fifths(x.V, 'c', hk, 1)}`)); });
}

/* ---------- the site's signals ---------- */
// b: buying, s: selling. Same conditions as sigs() in index.html; open interest is not in the record, so 0.5% of it is taken as 0.5% of a day's volume
function signals(g, j, kind) {
  const ev = { b: [], s: [], bw: [], sw: [] }, last = {};
  for (let t = 0; t < days.length; t++) {
    const d = days[t];
    for (const i of uni[kind].get(d)) {
      const A = cell[g], o = at(g, i, t), gross = A[o] + A[o + 1], b = o + 5 + j * 9; if (gross < GROSS_EVENT) continue;
      const flow = A[b], up = A[b + 1], dn = A[b + 2], one = A[b + 8] / (A[b + 7] || 1) >= .6 && Math.abs(up - dn) < 2, dp = px(i, d) / px(i, d - WIN[j]) - 1, fp = flow / gross;
      const against = flow > 0 ? dn > up : up > dn, small = Math.abs(flow) < Math.max(25e4, mean30(i, d) * .005), cover = flow > 0 && A[b + 4] > A[b + 3], weak = one || against || small || cover;
      const k = fp >= .05 && dp <= .02 ? (weak ? 'bw' : 'b') : fp <= -.05 && dp >= -.02 ? (weak ? 'sw' : 's') : null;
      if (k) { const key = k + i; if (last[key] !== t - 1) ev[k].push([i, d]); last[key] = t; }
    }
  }
  return ev;
}
function count(g, j, k, hk, e, want) { const v = e.map(([i, d]) => rel.c[hk][i]?.get(d)).filter(Boolean); NUM.events.push([g, WIN[j], k, HOR[hk], v.length, v.filter(r => r[0] * want > 0).length, v.filter(r => r[1] * want > 0).length]); }
function grade(ev, kind, hk, want, from, to) {
  const h = HOR[hk], v = [], blk = new Map();
  for (const [i, d] of ev) { if (d < from || d > to) continue; const r = rel[kind][hk][i]?.get(d); if (!r) continue; v.push([r[0] * want, r[1] * want]); const b = Math.floor(d / h), o = blk.get(b) || [0, 0]; o[0] += Math.sign(r[0] * want) / 2; o[1] += Math.sign(r[1] * want) / 2; blk.set(b, o); }
  const n = v.length; if (!n) return 'none';
  const one = k => { const hit = v.filter(x => x[k] > 0).length, sd = Math.sqrt(Math.max(n / 4, [...blk.values()].reduce((s, o) => s + o[k] ** 2, 0))); return `${(hit / n * 100).toFixed(1)}% (z ${f1((hit - n / 2) / sd)}, middle ${f1(median(v.map(x => x[k])) * 100)}%)`; };
  return `${String(n).padStart(4)} times: against all ${one(0)}, against similar ${one(1)}`;
}
say('\n=== The signals as the site gives them, right how often (a coin flip gets 50%) ===');
const yr = [START, D1], h1 = halves[0], h2 = halves[1];
for (const g of ['site', 'active', 'perp', 'q90', 'steady', 'coin', 'loser', 'loserA', 'loser90', 'coinL']) {
  if (process.env.CONFIRM !== '1' && !['site', 'loser'].includes(g)) continue;   // the others wait for step 3
  for (const [j, hk] of [[0, 1], [2, 2]]) { const e = signals(g, j, 'c'), s = DIR[g] || 1;
    for (const [k, nm, want] of [['b', '사는 신호', 1], ['s', '파는 신호', -1], ['bw', '약한 순매수', 1], ['sw', '약한 순매도', -1]]) { if (k.length > 1 && g !== 'site') continue; count(g, j, k, hk, e[k], want * s); say(` ${g} ${WIN[j]}d ${nm} ${want * s > 0 ? '(오르면 맞음)' : '(내리면 맞음)'}, ${HOR[hk]}d later: ${grade(e[k], 'c', hk, want * s, ...yr)}`);
      if (g === 'site' && k.length === 1) { for (let q = 0; q < HOR.length; q++) if (q !== hk) say(`      ${HOR[q]}d later: ${grade(e[k], 'c', q, want * s, ...yr)}`); say(`      Jan-Jun ${grade(e[k], 'c', hk, want * s, ...h1)}`); say(`      Jul-Dec ${grade(e[k], 'c', hk, want * s, ...h2)}`); } } }
}
// 손실 그룹은 롱, 스마트 그룹은 숏 (and the other way round), as the site has it
for (const [S, L] of [['site', 'loser'], ['active', 'loserA']]) {
  if (process.env.CONFIRM !== '1' && S !== 'site') continue;
  const ev = { ct: [], ca: [] }, last = {};
  days.forEach((d, t) => { for (const i of uni.c.get(d)) { const s = at(S, i, t), l = at(L, i, t), A = cell[S], B = cell[L]; if (A[s] + A[s + 1] < 1e6 || B[l] + B[l + 1] < 1e6) continue; const k = A[s + 4] < 0 && B[l] >= 2 * B[l + 1] && B[l] > 0 ? 'ct' : A[s + 4] > 0 && B[l + 1] >= 2 * B[l] && B[l + 1] > 0 ? 'ca' : null; if (k) { if (last[k + i] !== t - 1) ev[k].push([i, d]); last[k + i] = t; } } });
  say(` ${S}/${L} 손실 롱·수익 숏 (내리면 맞음), 3d later: ${grade(ev.ct, 'c', 1, -1, ...yr)}`); say(` ${S}/${L} 손실 숏·수익 롱 (오르면 맞음), 3d later: ${grade(ev.ca, 'c', 1, 1, ...yr)}`);
}

if (process.env.CONFIRM === '1') {
  say('\n=== For the record: all ways on both halves, z ===');
  const Sb = shuffles(WAYS, 1, 'c', 1, 600, 13); for (const g of GROUPS) say(' ', g.padEnd(8), res.filter(x => x.w[0] === g).map(x => { const c = corr(x.V, place.c[1], 1)[0], sd = sdOf(Sb[x.k]); return `${x.w[1] === 'side' ? 'side' : x.w[1] + WIN[x.w[2]]} ${f1(x.z)}/${f1(c / sd)}`; }).join(' | '));
  // is it only that they buy what fell? the same after taking out where the coin came from
  say('\n=== Without the part explained by how the coin did in the same days (Jan-Jun / Jul-Dec) ===');
  for (const x of pick) { const j = x.w[2], U = past.c[j]; const V2 = x.V.map((v, t) => { const q = v.filter(y => U[y[0]][t] === U[y[0]][t]); if (q.length < 8) return []; const u = q.map(y => U[y[0]][t]), mu = u.reduce((a, b) => a + b, 0) / u.length, su = u.reduce((a, b) => a + (b - mu) ** 2, 0), sv = q.reduce((a, y, k) => a + y[1] * (u[k] - mu), 0), be = su ? sv / su : 0, e = q.map((y, k) => y[1] - be * (u[k] - mu)), me = e.reduce((a, b) => a + b, 0) / e.length, sd = Math.sqrt(e.reduce((a, b) => a + (b - me) ** 2, 0) / e.length); return sd ? q.map((y, k) => [y[0], (e[k] - me) / sd]) : []; });
    let c = 0, n = 0; x.V.forEach((v, t) => { for (const [i, r] of v) { const u = U[i][t]; if (u === u) { c += r * u; n++; } } });
    say(` ${label(x.w)}: ${f3(corr(V2, place.c[1], 0)[0])} / ${f3(corr(V2, place.c[1], 1)[0])}  (with the past itself ${f3(c / n / SD)})`); }
  say('\n=== Stocks, commodities, FX: the same three (whole year, 3 days later) ===');
  for (const x of pick) { const V = valuesOf(x.w, 'x'), a = corr(V, place.x[1], 0), b = corr(V, place.x[1], 1); say(` ${label(x.w)}: ${f3(a[0])} (n ${a[1]}) / ${f3(b[0])} (n ${b[1]})`); }
}
if (process.env.CONFIRM === '1') {
  say('\n=== The weekly buying, asked harder: is it better than the coins that could have given the signal on the same days? (7 days later) ===');
  const ahead = (i, d) => { const r = rel.c[2][i]?.get(d); return r ? +(r[1] > 0) : null; }, base = NUM.base = [];
  const could = (g, k) => new Map(days.map((d, t) => [d, uni.c.get(d).filter(i => { const o = at(g, i, t), dp = px(i, d) / px(i, d - 7) - 1; return cell[g][o] + cell[g][o + 1] >= GROSS_EVENT && (k === 'b' ? dp <= .02 : dp >= -.02) && ahead(i, d) != null; })]));
  for (const [g, k] of [['site', 'b'], ['site', 's'], ['active', 'b'], ['perp', 'b'], ['loser', 'b'], ['loser', 's']]) {
    const C = could(g, k), E = signals(g, 2, 'c')[k].filter(([i, d]) => ahead(i, d) != null), hits = E.filter(([i, d]) => ahead(i, d)).length, rnd = rng(21); let n = 0, h = 0, as = 0;
    for (const [d, L] of C) for (const i of L) { n++; h += ahead(i, d); }
    // a coin that signals twice in a week is replaced by the same other coin both times, so that runs of days stay together
    for (let r = 0; r < 5000; r++) { const m = new Map(); let s = 0; for (const [i, d] of E) { const L = C.get(d), key = i + '|' + Math.floor(d / 7); let c = m.get(key); if (c == null || !L.includes(c)) m.set(key, c = L[Math.floor(rnd() * L.length)]); s += ahead(c, d); } if (k === 'b' ? s >= hits : s <= hits) as++; }
    base.push([g, k, E.length, hits, n, h]); say(` ${g} ${k === 'b' ? 'buying ' : 'selling'}: ${E.length} signals, ahead of similar coins ${(hits / E.length * 100).toFixed(1)}%; the coins that could have signalled ${(h / n * 100).toFixed(1)}% (n ${n}); random picks do as well in ${(as / 50).toFixed(1)}% of the draws`);
  }
  // where it comes from
  const again = (i, d, h) => { const L = uni.c.get(d), R = L.map(c => px(c, d + h) / px(c, d) - 1), ok = L.map((c, j) => j).filter(j => R[j] === R[j]), a = ok.findIndex(j => L[j] === i), n = ok.length; if (a < 0 || n < 8) return null; const w = Math.min(PEERS, n - 1), b = Math.max(0, Math.min(a - (w >> 1), n - 1 - w)), pe = []; for (let q = b; q <= b + w; q++) if (q !== a) pe.push(R[ok[q]]); return [R[ok[a]] - median(pe), R[ok[a]], R[ok[a]] - median(ok.map(j => R[j]))]; };
  const weekly = (th, cap, loose) => { const A = cell.site, last = {}, ev = []; days.forEach((d, t) => { for (const i of uni.c.get(d)) { const o = at('site', i, t), gross = A[o] + A[o + 1], b = o + 5 + 18; if (gross < GROSS_EVENT) continue; const flow = A[b], up = A[b + 1], dn = A[b + 2], dp = px(i, d) / px(i, d - 7) - 1;
    const weak = A[b + 8] / (A[b + 7] || 1) >= .6 && Math.abs(up - dn) < 2 || dn > up || Math.abs(flow) < Math.max(25e4, mean30(i, d) * .005) || A[b + 4] > A[b + 3]; if (flow / gross >= th && dp <= cap && (loose || !weak)) { if (last[i] !== t - 1) ev.push([i, d]); last[i] = t; } } }); return ev; };
  const line = (ev, h = 7) => { const v = ev.map(([i, d]) => again(i, d, h)).filter(Boolean), m = v.reduce((s, x) => s + x[0], 0) / v.length; return `${v.length} signals, ${(v.filter(x => x[0] > 0).length / v.length * 100).toFixed(1)}% ahead, middle ${f1(median(v.map(x => x[0])) * 100)}%, average ${f1(m * 100)}%; the coin itself rose ${(v.filter(x => x[1] > 0).length / v.length * 100).toFixed(1)}%, middle ${f1(median(v.map(x => x[1])) * 100)}%`; };
  const E = weekly(.05, .02, false), by = new Map(), mo = {}; for (const [i, d] of E) { const a = ahead(i, d); if (a == null) continue; const b = by.get(i) || [0, 0]; b[0]++; b[1] += a; by.set(i, b); const k = date(d).slice(2, 7), q = mo[k] ??= [0, 0]; q[0]++; q[1] += a; }
  say(' later:'); for (const h of [1, 3, 7, 14]) say(`   ${h} days: ${line(E, h)}`);
  const all = [...by.values()].reduce((s, b) => [s[0] + b[0], s[1] + b[1]], [0, 0]), out1 = [...by].map(([i, b]) => [coins[i], (all[1] - b[1]) / (all[0] - b[0]) * 100]).sort((a, b) => a[1] - b[1]);
  say(` ${by.size} coins; without any one coin between ${out1[0][1].toFixed(1)}% (without ${out1[0][0]}) and ${out1.at(-1)[1].toFixed(1)}% (without ${out1.at(-1)[0]}); most often: ${[...by].sort((a, b) => b[1][0] - a[1][0]).slice(0, 14).map(([i, b]) => `${coins[i]} ${b[1]}/${b[0]}`).join(', ')}`);
  say(` by month: ${Object.entries(mo).map(([k, q]) => `${k} ${q[1]}/${q[0]}`).join(', ')}`);
  say(' other limits (net buying in % of what they hold, price up at most):'); for (const [th, cap, loose] of [[.03, .02], [.05, .02], [.08, .02], [.12, .02], [.05, -.05], [.05, 0], [.05, .05], [.05, .1], [.05, 9], [.05, .02, 1]]) say(`   ${(th * 100).toFixed(0)}%, ${cap > 1 ? 'any' : (cap * 100).toFixed(0) + '%'}${loose ? ', weak ones too' : ''}: ${line(weekly(th, cap, loose))}`);
}
if (process.env.CONFIRM === '1') {
  say('\n=== The weekly buying on stocks and FX, and by where the price stands ===');
  const NX = { b: [1, '사는 신호', '오르면'], s: [-1, '파는 신호', '내리면'] };
  for (const j of [2, 0]) for (const k of ['b', 's']) { const e = signals('site', j, 'x')[k], hk = j ? 2 : 1; say(` stocks and FX, ${WIN[j]}d ${NX[k][1]} (${NX[k][2]} 맞음), ${HOR[hk]}d later: ${grade(e, 'x', hk, NX[k][0], ...yr)}`); }
  const hl = coins.map(c => new Map(raw[c].r.map(x => [x[0], [x[2], x[3]]]))), where = (i, d) => { let h = 0, l = Infinity, n = 0; for (let k = 0; k < 90; k++) { const x = hl[i].get(d - k); if (x) { n++; h = Math.max(h, x[0]); l = Math.min(l, x[1]); } } return n >= 30 && h > l ? (px(i, d) - l) / (h - l) : null; };
  const E = signals('site', 2, 'c').b, up = E.filter(([i, d]) => where(i, d) >= 2 / 3), dn = E.filter(([i, d]) => { const p = where(i, d); return p != null && p < 2 / 3; });
  for (const [nm, e] of [['upper third of the 90-day range', up], ['below it', dn], ['lowest third', dn.filter(([i, d]) => where(i, d) < 1 / 3)]]) for (const hk of [0, 1, 2]) say(` ${nm}, ${HOR[hk]}d later: ${grade(e, 'c', hk, 1, ...yr)}`);
  { const sh = e => { const v = e.map(([i, d]) => rel.c[2][i]?.get(d)).filter(Boolean); return [v.filter(r => r[1] > 0).length / v.length, v.length]; }, [p, n] = sh(up), [q, m] = sh(dn), z = (p - q) / Math.sqrt(p * (1 - p) / n + q * (1 - q) / m); say(` upper third against the rest: ${(p * 100).toFixed(1)}% (${n}) and ${(q * 100).toFixed(1)}% (${m}), z ${f1(z)}: ${Math.abs(z) >= 2 ? 'two signals' : 'one signal'}`); }
  for (const [nm, kind] of [['coin', 'c'], ['stock or FX market', 'x']]) say(` any ${nm} on any day: ${HOR.map((h, hk) => { let n = 0, r = 0; const v = []; for (const m of rel[kind][hk]) if (m) for (const x of m.values()) { n++; r += x[2] > 0; v.push(x[2]); } return `${h}d later up ${(r / n * 100).toFixed(1)}%, middle ${f1(median(v) * 100)}%`; }).join('; ')}`);
  say(` signals a week: ${(E.length / (days.length / 7)).toFixed(1)}; days with one on: ${(new Set(E.map(x => x[1])).size / days.length * 100).toFixed(0)}%`);
}
if (process.env.NUMBERS) fs.writeFileSync(process.env.NUMBERS, JSON.stringify(NUM));
