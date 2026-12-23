// Grades the signal rules of index.html on past data, the same way the live scorecard does.
// node research/backtest.mjs <hist.bin> [parts]      parts: rules, factors, ideas (default: all)
//
// Only the evidence that needs no wallets can be graded: price against open interest, funding, and Binance's long/short ratios.
// A signal counts when it is new (not on for 24 h), and is right when the coin then does better or worse than the median coin
// of that month's list, whichever the signal says. Factors are looked at on the first two years only; later years are kept to confirm.
import fs from 'node:fs';

const [,, FILE, PARTS = 'rules,factors,ideas'] = process.argv, raw = fs.readFileSync(FILE), hl = raw.readUInt32LE(0), head = JSON.parse(raw.subarray(4, 4 + hl));
const { T0, N, mStart, syms, F, uni } = head, H = 36e5, HZ = [24, 72, 168], WIN = [['h6', 6], ['h24', 24], ['d7', 168]], SPLIT = process.env.SPLIT || '2025-01-01';
const D = {}; { let p = 4 + hl; for (const f of F) D[f] = []; for (let s = 0; s < syms.length; s++) for (const f of F) { D[f].push(new Float32Array(raw.buffer.slice(raw.byteOffset + p, raw.byteOffset + p + N * 4))); p += N * 4; } }
const I0 = Math.round((mStart[3] - T0) / H), split = Math.round((Date.parse(SPLIT + 'T00:00Z') - T0) / H), year = i => new Date(T0 + i * H).getUTCFullYear();   // three months of history first
const list = new Array(N); for (let m = 0; m < uni.length; m++) for (let i = Math.round((mStart[m] - T0) / H); i < Math.min(N, Math.round((mStart[m + 1] - T0) / H)); i++) list[i] = uni[m].filter(s => D.px[s][i] > 0); list[N - 1] ??= [];
console.log(`${syms.length} coins, ${new Date(T0 + I0 * H).toISOString().slice(0, 10)} to ${new Date(T0 + (N - 1) * H).toISOString().slice(0, 10)}, ${(list.slice(I0).reduce((a, l) => a + l.length, 0) / (N - I0)).toFixed(1)} coins an hour`);

/* prices carried over gaps and past a delisting, 90-day range */
const fill = D.px.map(p => { const o = p.slice(); for (let i = 1; i < N; i++) if (!(o[i] > 0)) o[i] = o[i - 1]; return o; });
const slide = (a, n, max) => { const o = new Float32Array(N).fill(NaN), q = new Int32Array(N); let h = 0, t = 0; for (let i = 0; i < N; i++) { const v = a[i]; if (v > 0) { while (t > h && (max ? a[q[t - 1]] <= v : a[q[t - 1]] >= v)) t--; q[t++] = i; } while (t > h && q[h] <= i - n) h++; if (t > h) o[i] = a[q[h]]; } return o; };
const hi90 = D.hi.map(a => slide(a, 2160, true)), lo90 = D.lo.map(a => slide(a, 2160, false)), born = D.px.map(p => { let i = 0; while (i < N && !(p[i] > 0)) i++; return i; });
const r90 = (s, i) => [hi90[s][i], lo90[s][i], Math.min(90, (i - born[s]) / 24)];
const ratio = (a, i, n) => i - n >= 0 && a[i] > 0 && a[i - n] > 0 ? a[i] / a[i - n] - 1 : NaN;
const rank = (a, i, n, min) => { const v = a[i]; if (v !== v) return NaN; let c = 0, k = 0; for (let j = Math.max(0, i - n + 1); j <= i; j++) { const u = a[j]; if (u === u) { k++; if (u <= v) c++; } } return k >= min ? c / k : NaN; };

/* the median of the other coins on the list, for each hour and horizon. Without the coin itself, a random pick beats it exactly half of the time */
const ret = (s, i, h) => fill[s][i + h] / fill[s][i] - 1, W = Math.max(...uni.map(u => u.length)), tab = {}, tot = {}, cnt = new Uint8Array(N);
for (const h of HZ) { const o = tab[h] = new Float64Array(N * W), q = tot[h] = new Float64Array(N); for (let i = I0; i + h < N; i++) { const v = Float64Array.from(list[i], s => ret(s, i, h)).sort(); o.set(v, i * W); cnt[i] = v.length; q[i] = v.reduce((a, b) => a + b, 0); } }
const avgOf = (s, i, h) => (tot[h][i] - ret(s, i, h)) / (cnt[i] - 1);   // the average of the others: the yardstick for averages, because a few coins that shoot up lift it above the median
function mid(s, i, h) {
  const n = cnt[i]; if (n < 6 || i + h >= N) return NaN;
  const o = tab[h], p = i * W, r = ret(s, i, h); let a = 0, b = n - 1; while (a < b) { const m = (a + b) >> 1; if (o[p + m] < r) a = m + 1; else b = m; }   // a: where the coin itself sits
  const at = j => o[p + (j >= a ? j + 1 : j)]; return (at((n - 2) >> 1) + at((n - 1) >> 1)) / 2;
}

const median = v => { if (!v.length) return NaN; const a = Float64Array.from(v).sort(), n = a.length; return (a[(n - 1) >> 1] + a[n >> 1]) / 2; }, mean = v => v.reduce((a, b) => a + b, 0) / v.length;
const P = (v, d = 1) => v !== v ? '-' : (v > 0 ? '+' : '') + (v * 100).toFixed(d);
// ev: [coin, hour] pairs. dir: 1 when the signal says up. hit and med are against the median of the others, mean against their average.
// z as on the page, t for the mean; both count whole stretches of the horizon, not single signals
function grade(ev, dir, h) {
  const x = [], e = [], y = {}, blk = {}, own = [], mk = []; let hit = 0;
  for (const [s, i] of ev) { const m = mid(s, i, h); if (m !== m) continue; const r = ret(s, i, h), v = (r - m) * dir, u = (r - avgOf(s, i, h)) * dir; x.push(v); e.push(u); own.push(r); mk.push(m); if (v > 0) hit++; const b = blk[Math.floor(i / h)] ??= [0, 0, 0]; b[0] += v > 0 ? .5 : -.5; b[1] += u; b[2]++; const Y = y[year(i)] ??= [0, 0, []]; Y[0]++; if (v > 0) Y[1]++; Y[2].push(u); }
  const n = x.length; if (!n) return null; const mu = mean(e), B = Object.values(blk);
  return { n, hit: hit / n, med: median(x), mean: mu, z: (hit - n / 2) / Math.sqrt(Math.max(n / 4, B.reduce((a, b) => a + b[0] ** 2, 0))), t: mu / (Math.sqrt(B.reduce((a, b) => a + (b[1] - mu * b[2]) ** 2, 0)) / n), blocks: B.length, own: mean(own), up: own.filter(v => v > 0).length / n, mk: mean(mk), y: Object.fromEntries(Object.entries(y).map(([k, v]) => [k, [v[0], v[1] / v[0], mean(v[2])]])) };
}
const row = (name, h, g) => g ? `${name.padEnd(22)} ${String(h).padStart(3)}h n=${String(g.n).padStart(6)} hit ${(g.hit * 100).toFixed(1)}% z ${g.z.toFixed(1).padStart(5)} | med ${P(g.med, 2).padStart(6)} mean ${P(g.mean, 2).padStart(6)} t ${g.t.toFixed(1).padStart(5)} | coin ${P(g.own, 2)} vs mid ${P(g.mk, 2)} up ${(g.up * 100).toFixed(0)}% | ${Object.entries(g.y).map(([y, v]) => `${y.slice(2)}: ${(v[1] * 100).toFixed(0)}% ${P(v[2], 1)} (${v[0]})`).join('  ')}` : `${name.padEnd(22)} ${h}h none`;
// new when it was not on during the last 24 hours, like the collector
function collect(cond, a = I0, b = N) { const last = new Int32Array(syms.length).fill(-1e6), ev = []; for (let i = a; i < b; i++) for (const s of list[i]) if (cond(s, i)) { if (i - last[s] > 24) ev.push([s, i]); last[s] = i; } return ev; }

/* measurements of one coin at one hour */
const sum = (a, i, n) => { let t = 0, k = 0; for (let j = i - n + 1; j <= i; j++) if (a[j] === a[j]) { t += a[j]; k++; } return k >= n * .9 ? t : NaN; }, avg = (a, i, n) => sum(a, i, n) / n;
const FX = {
  r6: (s, i) => ratio(fill[s], i, 6), r24: (s, i) => ratio(fill[s], i, 24), r72: (s, i) => ratio(fill[s], i, 72), r168: (s, i) => ratio(fill[s], i, 168), r720: (s, i) => ratio(fill[s], i, 720),
  loc90: (s, i) => (D.px[s][i] - lo90[s][i]) / (hi90[s][i] - lo90[s][i]), dd90: (s, i) => D.px[s][i] / hi90[s][i] - 1,
  doi6: (s, i) => ratio(D.oi[s], i, 6), doi24: (s, i) => ratio(D.oi[s], i, 24), doi72: (s, i) => ratio(D.oi[s], i, 72), doi168: (s, i) => ratio(D.oi[s], i, 168),
  fund: (s, i) => D.fund[s][i], fund3d: (s, i) => avg(D.fund[s], i, 72), fund7d: (s, i) => avg(D.fund[s], i, 168), fpct: (s, i) => rank(D.fund[s], i, 720, 240),
  gl: (s, i) => D.gl[s][i], glP: (s, i) => rank(D.gl[s], i, 500, 48), dgl24: (s, i) => D.gl[s][i] - D.gl[s][i - 24], dgl168: (s, i) => D.gl[s][i] - D.gl[s][i - 168],
  tp: (s, i) => D.tp[s][i], tpP: (s, i) => rank(D.tp[s], i, 500, 48), dtp24: (s, i) => D.tp[s][i] - D.tp[s][i - 24], dtp168: (s, i) => D.tp[s][i] - D.tp[s][i - 168],
  ta: (s, i) => D.ta[s][i], dta24: (s, i) => D.ta[s][i] - D.ta[s][i - 24], tpgl: (s, i) => D.tp[s][i] - D.gl[s][i],
  tb24: (s, i) => sum(D.tb[s], i, 24) / sum(D.qv[s], i, 24), tb168: (s, i) => sum(D.tb[s], i, 168) / sum(D.qv[s], i, 168),
  vsurge: (s, i) => sum(D.qv[s], i, 24) / (sum(D.qv[s], i - 24, 720) / 30), oiv: (s, i) => D.oi[s][i] * D.px[s][i] / (sum(D.qv[s], i, 168) / 7), size: (s, i) => sum(D.qv[s], i, 720),
  vol7: (s, i) => { let a = 0, b = 0, n = 0; for (let j = i - 167; j <= i; j++) { const r = fill[s][j] / fill[s][j - 1] - 1; if (r === r) { a += r; b += r * r; n++; } } return n > 150 ? Math.sqrt(b / n - (a / n) ** 2) : NaN; } };

if (PARTS.includes('rules')) {
  const code = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/\/\* <signal-rules>[\s\S]*?<\/signal-rules> \*\//)[0];
  const { sigs, keysOf } = new Function('usd', 'pct', code + ';return { sigs, keysOf };')(String, String);
  const DIR = { flush: 1, flo: 1, lev: -1, sq: -1, fhi: -1, T: -1, C: 1, floP: 1, fhiP: -1, divA: 1, glA: 1, divT: -1, glT: -1, T2: -1 }, last = {}, ev = {};
  const see = (k, w, s, i) => { const L = last[k + ' ' + w] ??= new Int32Array(syms.length).fill(-1e6); if (i - L[s] > 24) (ev[k + ' ' + w] ??= []).push([s, i]); L[s] = i; };
  const bnKey = r => /역지표/.test(r) ? 0 : /큰손과 개인이 반대/.test(r) ? 'divT' : /큰손은 롱, 개인은 숏/.test(r) ? 'divA' : /개인 롱 쏠림/.test(r) ? 'glT' : /개인 숏 쏠림/.test(r) ? 'glA' : 0;
  for (let i = I0; i < N; i++) for (const s of list[i]) {
    const px = D.px[s][i], oi = D.oi[s][i], fa = D.fund[s][i]; if (!(oi > 0)) continue;
    const x = { c: syms[s], px, oi, f: fa === fa ? fa / 8760 : 1.25e-5 }, r9 = r90(s, i), bn = { glP: rank(D.gl[s], i, 500, 48), tpP: rank(D.tp[s], i, 500, 48), gl: D.gl[s][i], tp: D.tp[s][i], days: 21 }, fp = fa === fa ? rank(D.fund[s], i, 720, 240) : NaN;
    if (bn.glP !== bn.glP) bn.glP = null; if (bn.tpP !== bn.tpP) bn.tpP = null;
    for (const [w, n] of WIN) {
      const p0 = i >= n ? D.px[s][i - n] : NaN, o0 = i >= n ? D.oi[s][i - n] : NaN, base = p0 > 0 && o0 > 0 ? { px: p0, oi: o0 } : null;
      for (const k of keysOf(sigs(x, base, null, { r90: r9 }))) see(k, w, s, i);                       // what the list and the scorecard use
      const d = sigs(x, base, fp === fp ? fp : null, { r90: r9, bn }), ks = keysOf(d);                  // what the coin view uses: funding rank and Binance ratios
      if (ks.includes('T')) see('T2', w, s, i);
      if (w === 'h24') { for (const r of [...d.acc, ...d.top]) { const k = bnKey(r[1]); if (k) see(k, 'any', s, i); } if (fp === fp) { if (ks.includes('flo')) see('floP', 'any', s, i); if (ks.includes('fhi')) see('fhiP', 'any', s, i); } }
    }
  }
  console.log('\n== rules, all years ==');
  for (const k in DIR) for (const w of ['h6', 'h24', 'd7', 'any']) if (ev[k + ' ' + w]) for (const h of HZ) console.log(row(k + ' ' + w, h, grade(ev[k + ' ' + w], DIR[k], h)));
}

if (PARTS.includes('factors')) {
  const ranks = v => { const o = v.map((x, j) => [x, j]).sort((a, b) => a[0] - b[0]), r = new Float64Array(v.length); for (let a = 0; a < o.length;) { let b = a; while (b + 1 < o.length && o[b + 1][0] === o[a][0]) b++; for (let k = a; k <= b; k++) r[o[k][1]] = (a + b) / 2; a = b + 1; } return r; };
  const corr = (a, b) => { const n = a.length, A = mean([...a]), B = mean([...b]); let x = 0, y = 0, z = 0; for (let j = 0; j < n; j++) { const p = a[j] - A, q = b[j] - B; x += p * q; y += p * p; z += q * q; } return x / Math.sqrt(y * z); };
  const nw = (v, L) => { const n = v.length, m = mean(v); let g = 0; for (let l = 0; l <= L; l++) { let c = 0; for (let j = l; j < n; j++) c += (v[j] - m) * (v[j - l] - m); g += (l ? 2 * (1 - l / (L + 1)) : 1) * c / n; } return m / Math.sqrt(g / n); };
  // among: which coins to compare. all, or only those in the upper third of their 90-day range (where a top is called)
  for (const [name, among] of [['all coins', () => true], ['upper third of the 90-day range', (s, i) => FX.loc90(s, i) >= 2 / 3], ['lower third', (s, i) => FX.loc90(s, i) <= 1 / 3]]) {
    console.log(`\n== factors before ${SPLIT}: ${name} == rank correlation x100 with the return after 24 h / 3 days / 7 days (t), then mean excess % of the top and bottom fifth after 3 days`);
    const days = []; for (let i = Math.ceil(I0 / 24) * 24; i < split; i += 24) { const L = list[i].filter(s => among(s, i)); if (L.length >= 10) days.push([i, L]); }
    for (const f in FX) {
      const ic = {}, q = [[], []]; for (const h of HZ) ic[h] = [];
      for (const [i, L] of days) { const S = [], v = []; for (const s of L) { const x = FX[f](s, i); if (Number.isFinite(x)) { S.push(s); v.push(x); } } if (S.length < 10) continue; const R = ranks(v), n = S.length;
        for (const h of HZ) { if (i + h >= split) continue; const y = S.map(s => ret(s, i, h)), c = corr(R, ranks(y)); if (c === c) ic[h].push(c); if (h === 72) S.forEach((_, j) => { if (R[j] >= n * .8) q[0].push(y[j] - avgOf(S[j], i, h)); else if (R[j] < n * .2) q[1].push(y[j] - avgOf(S[j], i, h)); }); } }
      console.log(f.padEnd(8), HZ.map(h => `${(mean(ic[h]) * 100).toFixed(1).padStart(5)} (${nw(ic[h], h / 24).toFixed(1).padStart(4)})`).join('  '), ` top ${P(mean(q[0]), 2)} / bottom ${P(mean(q[1]), 2)}  days ${ic[24].length}`);
    }
  }
}

// Conditions written down before looking at any result. They are chosen on the years before SPLIT and then tried once on the years after it
if (PARTS.includes('ideas')) {
  const f = FX, high = (s, i) => f.loc90(s, i) >= 2 / 3 && (i - born[s]) >= 720, IDEAS = {
    'quiet build 24h': [1, (s, i) => Math.abs(f.r24(s, i)) <= .02 && f.doi24(s, i) >= .1 && !high(s, i)],
    'quiet build 7d': [1, (s, i) => Math.abs(f.r168(s, i)) <= .05 && f.doi168(s, i) >= .2 && !high(s, i)],
    'top traders in, flat': [1, (s, i) => f.dtp24(s, i) >= .03 && f.r24(s, i) <= .02],
    'crowd out, flat': [1, (s, i) => f.dgl24(s, i) <= -.05 && f.r24(s, i) <= .02],
    'both': [1, (s, i) => f.dtp24(s, i) >= .03 && f.dgl24(s, i) <= -.05],
    'crowd low, top high': [1, (s, i) => f.glP(s, i) <= .2 && f.tpP(s, i) >= .8],
    'shorts pay 3d, flat': [1, (s, i) => f.fund3d(s, i) <= -.1 && Math.abs(f.r72(s, i)) <= .05],
    'deep flush 24h': [1, (s, i) => f.r24(s, i) <= -.1 && f.doi24(s, i) <= -.15],
    'high, price+OI 10%': [-1, (s, i) => high(s, i) && f.r24(s, i) >= .1 && f.doi24(s, i) >= .1],
    'high, funding 3d 30%': [-1, (s, i) => high(s, i) && f.fund3d(s, i) >= .3],
    'high, crowd top 10%': [-1, (s, i) => high(s, i) && f.glP(s, i) >= .9],
    'high, crowd piles in': [-1, (s, i) => high(s, i) && f.dgl24(s, i) >= .05],
    'high, top traders out': [-1, (s, i) => high(s, i) && f.dtp24(s, i) <= -.03 && f.r24(s, i) >= -.02],
    'high, both': [-1, (s, i) => high(s, i) && f.dtp24(s, i) <= -.03 && f.dgl24(s, i) >= .05],
    'high, volume x5 +10%': [-1, (s, i) => high(s, i) && f.r24(s, i) >= .1 && f.vsurge(s, i) >= 5],
    'high, +30% in 7d': [-1, (s, i) => high(s, i) && f.r168(s, i) >= .3],
    'any, +15% in 24h': [-1, (s, i) => f.r24(s, i) >= .15] };
  for (const [name, a, b] of [['before', I0, split], ...(process.env.CONFIRM ? [['after', split, N]] : [])]) {
    console.log(`\n== ideas, ${name} ${SPLIT} ==`);
    for (const k in IDEAS) { const [dir, c] = IDEAS[k], ev = collect(c, a, b); for (const h of HZ) console.log(row(k, h, grade(ev.filter(e => e[1] + h < b), dir, h))); }
  }
}
