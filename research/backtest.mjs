// Grades the signal rules of index.html on past data, the same way the live scorecard does.
// node research/backtest.mjs <hist.bin> [parts]      parts: rules, factors, states, grid, ideas, more, odd (default: all), confirm, live, wide, cost (only when named)
//
// Only the evidence that needs no wallets can be graded: price against open interest, funding, and Binance's long/short ratios.
// A signal counts when it is new (not on for 24 h), and is right when the coin then does better or worse than the median coin
// of that month's list, whichever the signal says. Factors are looked at on the first two years only; later years are kept to confirm.
import fs from 'node:fs';

const [,, FILE, PARTS = 'rules,factors,states,grid,ideas,more,odd'] = process.argv, raw = fs.readFileSync(FILE), hl = raw.readUInt32LE(0), head = JSON.parse(raw.subarray(4, 4 + hl));
const { T0, N, mStart, syms, F, uni } = head, H = 36e5, HZ = [24, 72, 168], WIN = [['h6', 6], ['h24', 24], ['d7', 168]], SPLIT = process.env.SPLIT || '2025-01-01';
const D = {}; { let p = 4 + hl; for (const f of F) D[f] = []; for (let s = 0; s < syms.length; s++) for (const f of F) { D[f].push(new Float32Array(raw.buffer.slice(raw.byteOffset + p, raw.byteOffset + p + N * 4))); p += N * 4; } }
const I0 = Math.round((mStart[3] - T0) / H), split = Math.round((Date.parse(SPLIT + 'T00:00Z') - T0) / H), year = i => new Date(T0 + i * H).getUTCFullYear();   // three months of history first
// The rules of index.html. Each condition is used on coins that traded enough ($M a day in the month before, see TESTED there), so the list ends where the last of
// them does, except for `wide`, which looks further down. PAGE: another file with such a block, for rules that are not on the site yet
const RULES = new Function('usd', 'pct', fs.readFileSync(process.env.PAGE || new URL('../index.html', import.meta.url), 'utf8').match(/\/\* <signal-rules>[\s\S]*?<\/signal-rules> \*\//)[0] + ';return { sigs, keysOf, crowdShift, TESTED };')(String, String);
const daily = uni.map((u, m) => { if (!m) return new Map(); const a = Math.round((mStart[m - 1] - T0) / H) + 1, b = Math.round((mStart[m] - T0) / H); return new Map(u.map(s => { let q = 0; for (let i = a; i <= b; i++) if (D.qv[s][i] >= 0) q += D.qv[s][i]; return [s, q / (b - a + 1) * 24 / 1e6]; })); });
const FLOOR = PARTS.includes('wide') ? 0 : Math.min(...Object.values(RULES.TESTED)); for (let m = 1; m < uni.length; m++) uni[m] = uni[m].filter(s => daily[m].get(s) >= FLOOR);
const mon = new Uint8Array(N).fill(uni.length - 1); for (let m = 0; m < uni.length; m++) mon.fill(m, Math.round((mStart[m] - T0) / H), Math.min(N - 1, Math.round((mStart[m + 1] - T0) / H)));   // the month of each hour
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

/* Peers: the 20 listed coins that swung most like this one over the last 7 days. Wild coins usually trail the median coin and now and then
   shoot far past it, so against the whole list any signal that picks wild coins looks right when it says down and wrong when it says up. */
const vol = fill.map((p, s) => { const o = new Float32Array(N).fill(NaN); let a = 0, b = 0; const r = new Float64Array(N); for (let i = 1; i < N; i++) { r[i] = p[i - 1] > 0 ? Math.log(p[i] / p[i - 1]) : 0; a += r[i]; b += r[i] * r[i]; if (i > 168) { a -= r[i - 168]; b -= r[i - 168] ** 2; } if (i - born[s] >= 168) o[i] = Math.sqrt(Math.max(0, b / 168 - (a / 168) ** 2)); } return o; });
const order = new Array(N), byVol = i => order[i] ??= list[i].filter(s => vol[s][i] >= 0).sort((a, b) => vol[a][i] - vol[b][i]), PEERS = 20;
function peers(s, i) { const o = byVol(i), k = o.indexOf(s), n = o.length; if (k < 0 || n < PEERS + 1) return null; const a = Math.max(0, Math.min(k - PEERS / 2, n - 1 - PEERS)); return o.slice(a, a + PEERS + 1).filter(x => x !== s); }

const ranks = v => { const o = v.map((x, j) => [x, j]).sort((a, b) => a[0] - b[0]), r = new Float64Array(v.length); for (let a = 0; a < o.length;) { let b = a; while (b + 1 < o.length && o[b + 1][0] === o[a][0]) b++; for (let k = a; k <= b; k++) r[o[k][1]] = (a + b) / 2; a = b + 1; } return r; };
/* Twins: the 12 listed coins closest in volatility, 24 h return and 7 day return together. Tells whether a signal adds anything to "it moved a lot" */
const near = new Array(N), TWINS = 12;
function twins(s, i) {
  const e = near[i] ??= (() => { const m = [x => vol[x][i], x => ratio(fill[x], i, 24), x => ratio(fill[x], i, 168)], L = list[i].filter(x => m.every(f => Number.isFinite(f(x)))); return { L, R: m.map(f => ranks(L.map(f))) }; })(), k = e.L.indexOf(s);
  if (k < 0 || e.L.length < 30) return null; return e.L.map((x, j) => [x, e.R.reduce((a, r) => a + (r[j] - r[k]) ** 2, 0)]).filter(x => x[0] !== s).sort((a, b) => a[1] - b[1]).slice(0, TWINS).map(x => x[0]);
}

const median = v => { if (!v.length) return NaN; const a = Float64Array.from(v).sort(), n = a.length; return (a[(n - 1) >> 1] + a[n >> 1]) / 2; }, mean = v => v.reduce((a, b) => a + b, 0) / v.length;
const P = (v, d = 1) => v !== v ? '-' : (v > 0 ? '+' : '') + (v * 100).toFixed(d);
// ev: [coin, hour] pairs. dir: 1 when the signal says up. hit: how often the coin did better (or worse) than the median, mean: against the average.
// First against the whole list, then against its peers. z as on the page, t for means; both count whole stretches of the horizon, not single signals
function test(x, e, at, h) {
  const n = x.length, B = {}; if (!n) return null; let hit = 0; const mu = mean(e);
  for (let j = 0; j < n; j++) { const b = B[Math.floor(at[j] / h)] ??= [0, 0]; const w = x[j] > 0 ? 1 : x[j] < 0 ? 0 : .5; hit += w; b[0] += w - .5; b[1] += e[j] - mu; }
  const v = Object.values(B); return { n, hit: hit / n, med: median(x), mean: mu, z: (hit - n / 2) / Math.sqrt(Math.max(n / 4, v.reduce((a, b) => a + b[0] ** 2, 0))), t: mu / (Math.sqrt(v.reduce((a, b) => a + b[1] ** 2, 0)) / n) };
}
function grade(ev, dir, h) {
  const L = [[], [], []], Q = [[], [], []], K = [[], [], []], own = [], y = {};
  for (const [s, i] of ev) {
    if (i + h >= N || cnt[i] < 6) continue; const r = ret(s, i, h); L[0].push((r - mid(s, i, h)) * dir); L[1].push((r - avgOf(s, i, h)) * dir); L[2].push(i); own.push(r);
    const w = twins(s, i); if (w) { const v = w.map(q => ret(q, i, h)); K[0].push((r - median(v)) * dir); K[1].push((r - mean(v)) * dir); K[2].push(i); }
    const p = peers(s, i); if (!p) continue; const v = p.map(q => ret(q, i, h)), a = (r - median(v)) * dir, b = (r - mean(v)) * dir; Q[0].push(a); Q[1].push(b); Q[2].push(i); const Y = y[year(i)] ??= [0, 0, 0]; Y[0]++; Y[1] += a > 0; Y[2] += b;
  }
  return L[0].length ? { n: L[0].length, all: test(...L, h), peer: test(...Q, h), twin: test(...K, h), own: mean(own), up: own.filter(v => v > 0).length / own.length, y } : null;
}
const cell = g => g ? `hit ${(g.hit * 100).toFixed(1)}% z ${g.z.toFixed(1).padStart(5)} mean ${P(g.mean, 2).padStart(6)} t ${g.t.toFixed(1).padStart(5)}` : 'none';
const row = (name, h, g) => g ? `${name.padEnd(24)} ${String(h).padStart(3)}h n=${String(g.n).padStart(6)} | list ${cell(g.all)} | peers ${cell(g.peer)} med ${P(g.peer?.med, 2).padStart(6)} | twins ${cell(g.twin)} | coin ${P(g.own, 2)} up ${(g.up * 100).toFixed(0)}% | ${Object.entries(g.y).map(([y, v]) => `${y.slice(2)}: ${(v[1] / v[0] * 100).toFixed(0)}% ${P(v[2] / v[0], 1)} (${v[0]})`).join('  ')}` : `${name.padEnd(24)} ${h}h none`;
// new when it was not on during the last 24 hours, like the collector
function collect(cond, a = I0, b = N) { const last = new Int32Array(syms.length).fill(-1e6), ev = []; for (let i = a; i < b; i++) for (const s of list[i]) if (cond(s, i)) { if (i - last[s] > 24) ev.push([s, i]); last[s] = i; } return ev; }

/* measurements of one coin at one hour */
const roll = (a, n) => { const o = new Float64Array(N).fill(NaN); let t = 0, k = 0; for (let i = 0; i < N; i++) { if (a[i] === a[i]) { t += a[i]; k++; } if (i >= n && a[i - n] === a[i - n]) { t -= a[i - n]; k--; } if (k >= n * .9) o[i] = t; } return o; };
const share = n => D.tb.map((a, s) => { const x = roll(a, n), y = roll(D.qv[s], n); return x.map((v, i) => v / y[i]); }), tb24 = share(24), tb168 = share(168), hi30 = D.hi.map(a => slide(a, 720, true)), lo30 = D.lo.map(a => slide(a, 720, false));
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
  vol7: (s, i) => vol[s][i],
  tbP: (s, i) => rank(tb24[s], i, 720, 240), tbP7: (s, i) => rank(tb168[s], i, 720, 240), volP: (s, i) => rank(vol[s], i, 2160, 720), oiP: (s, i) => rank(D.oi[s], i, 720, 240), rng30: (s, i) => hi30[s][i - 1] / lo30[s][i - 1] - 1, up30: (s, i) => D.px[s][i] / hi30[s][i - 1] - 1 };

// The rules of index.html, run the way the site runs them. Binance's daily file with the long/short ratios comes out around 07:30 UTC the next day,
// so from 08:00 on the site knows yesterday, and before that the day before. All of these say the coin will fall behind the others.
function events(all, each, upbit, spot, fresh, bithumb) {   // all: every condition on every coin, whatever it traded; each: called with what the rules say about every coin at every hour; upbit, spot: what the site knows of a coin there, see upbit_test.mjs and spot_test.mjs; fresh: how long ago it was listed where, see listing_test.mjs; bithumb: as upbit, see bithumb_test.mjs
  const { sigs, keysOf, crowdShift } = RULES;
  // LATE=1: 숏 쏠림 by the funding and the open interest of the last midnight whose files are out, which is today's from 12:00 UTC on. This is how the collector knows them for a coin that is not on Hyperliquid (late_test.mjs)
  const d0 = (24 - (T0 / H) % 24) % 24, eve = process.env.LATE === '1' ? i => d0 + Math.floor((i - d0 - 12) / 24) * 24 : i => i, shift = syms.map((_, s) => { const at = t => { const i = Math.round((t - T0) / H), g = D.gl[s][i], p = D.tp[s][i]; return g > 0 && p > 0 ? { g, p } : null; }, out = []; for (let a = d0; a + 24 <= N; a += 24) out.push(crowdShift(at, Array.from({ length: 24 }, (_, k) => T0 + (a + k) * H))); return out; });
  const last = {}, ev = {}, see = (k, s, i) => { const L = last[k] ??= new Int32Array(syms.length).fill(-1e6); if (i - L[s] > 24) (ev[k] ??= []).push([s, i]); L[s] = i; };
  for (let i = I0; i < N; i++) { const day = Math.floor((i - d0 - 8) / 24) - 1; for (const s of list[i]) {
    const e = eve(i), oi = D.oi[s][e] * D.px[s][e] / D.px[s][i], fa = D.fund[s][i], f3 = FX.fund3d(s, e), q = sigs({ c: syms[s], px: D.px[s][i], p24: D.px[s][i - 24], oi: oi > 0 ? oi : 0, f: fa === fa ? fa / 8760 : 1.25e-5 }, { r90: r90(s, i), d3: f3 === f3 ? { px: D.px[s][i - 72], f: f3 } : null, cx: shift[s][day], bv: all ? Infinity : daily[mon[i]].get(s), ub: upbit?.(s, i), bs: spot?.(s, i), nl: fresh?.(s, i), bt: bithumb?.(s, i) }), w = q.high ? 'high' : 'below';
    each?.(s, i, q);
    for (const k of keysOf(q)) { see(k, s, i); see(k + ' ' + w, s, i); } if (q.down.length) see('any', s, i); for (const [, k] of q.down) if (!(k in RULES.TESTED)) { see(k, s, i); see(k + ' ' + w, s, i); }   // nl: just listed on Upbit, bs: a rush on Binance's spot market, both next to another condition
  } }
  return ev;
}
const COND = [...Object.keys(RULES.TESTED), 'two'];
function report(ev) {
  const K = ['any', ...COND.flatMap(k => [k, k + ' high', k + ' below']), 'nl', 'bs', 'bs high', 'bs below'];
  for (const [t, f] of [['all years', () => 1], ['before ' + SPLIT, e => e[1] < split], ['after ' + SPLIT, e => e[1] >= split]]) { console.log(`\n== rules, ${t} ==`); for (const k of K) for (const h of HZ) console.log(row(k, h, ev[k] ? grade(ev[k].filter(f), -1, h) : null)); }
  // for the page: how often it was right after 24 h, 3 days and 7 days, and how many times it came up
  const G = Object.fromEntries(K.filter(k => ev[k]).map(k => [k, HZ.map(h => grade(ev[k], -1, h))])), put = (name, f) => console.log(name + ' ' + JSON.stringify(Object.fromEntries(Object.entries(G).map(([k, g]) => [k, [...g.map(x => +(f(x) * 100).toFixed(1)), ev[k].length]]))));
  put('PAST', x => x.all.hit); put('DOWN', x => 1 - x.up);   // DOWN: how often the price itself was no higher than at the signal
  console.log('any coin, any hour, no higher later: ' + HZ.map(h => { let n = 0, d = 0; for (let i = I0; i + h < N; i++) for (const s of list[i]) { n++; if (!(ret(s, i, h) > 0)) d++; } return (d / n * 100).toFixed(1) + '%'; }).join(' '));
}
if (PARTS.includes('rules')) report(events());

// What a short on these coins paid (-) or got (+) in funding after the signal, and what is left of the average lead over the other coins.
// Nothing is picked here: it is the price of acting on rules that are already on the page
function cost(ev) {
  const sum = D.fund.map(f => { const o = new Float64Array(N + 1); for (let i = 0; i < N; i++) o[i + 1] = o[i] + (f[i] === f[i] ? f[i] / 8760 : 0); return o; }), got = (s, i, h) => sum[s][i + h + 1] - sum[s][i + 1];
  const q = (v, p) => { const a = Float64Array.from(v).sort(); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
  console.log('\n== what the funding does to it: a short held for so long, in % of the position ==');
  for (const k of [...COND, 'two high', 'two below']) for (const h of HZ) {
    const e = (ev[k] || []).filter(([, i]) => i + h < N && cnt[i] >= 6); if (!e.length) continue;
    const f = e.map(([s, i]) => got(s, i, h)), lead = e.map(([s, i]) => avgOf(s, i, h) - ret(s, i, h));
    const other = e.map(([s, i]) => (list[i].reduce((a, x) => a + got(x, i, h), 0) - got(s, i, h)) / (cnt[i] - 1)), net = lead.map((v, j) => v + f[j]), both = net.map((v, j) => v - other[j]), alone = e.map(([s, i], j) => f[j] - ret(s, i, h)), at = e.map(x => x[1]);
    const t = v => { const r = test(v, v, at, h); return `${P(mean(v), 2)} (t ${r.t.toFixed(1)})`; };
    console.log(`${k.padEnd(10)} ${String(h).padStart(3)}h n=${String(e.length).padStart(5)} | funding average ${P(mean(f), 2)}, middle ${P(q(f, .5), 2)}, worst tenth ${P(q(f, .1), 2)}, pays more than 0.3% in ${(f.filter(v => v < -.003).length / f.length * 100).toFixed(0)}% | lead over the others ${t(lead)}, after funding ${t(net)}, with the others' funding too ${t(both)} | short alone after funding ${t(alone)}`);
  }
}
if (PARTS.includes('cost')) cost(events());

/* The rules on coins they were never picked or tried on: places 81 to 200 by the volume of the month before (hist.bin made with TOP=200). Written before
   seeing any of it. A condition holds up in such a group when after 3 days it is right more often than the middle of its own group and than its peers,
   with z >= 2 against the group, and stays above 50% both before and after SPLIT. The site may then use it down to the smallest daily volume at which it does. */
if (PARTS.includes('wide')) {
  const ev = events(true);
  const place = uni.map(u => new Map(u.map((s, j) => [s, j + 1])));
  const [c1, c2, c3, c4] = (process.env.CUTS || '80,120,160,200').split(',').map(Number), G = Object.fromEntries([[`1-${c1}`, r => r <= c1], [`${c1 + 1}-${c4}`, r => r > c1], [`${c1 + 1}-${c2}`, r => r > c1 && r <= c2], [`${c2 + 1}-${c3}`, r => r > c2 && r <= c3], [`${c3 + 1}-${c4}`, r => r > c3],
    ['$50M+', (r, v) => v >= 50], ['$20-50M', (r, v) => v >= 20 && v < 50], ['$10-20M', (r, v) => v >= 10 && v < 20], ['$5-10M', (r, v) => v >= 5 && v < 10], ['under $5M', (r, v) => v < 5]].map(([k, f]) => [k, uni.map((u, m) => u.filter(s => f(place[m].get(s), daily[m].get(s) ?? 0)))]));
  const big = uni.map(u => u.slice(0, c1)), midOf = (L, s, i, h) => { const v = []; for (const x of L[mon[i]]) if (x !== s && D.px[x][i] > 0) v.push(ret(x, i, h)); return v.length >= 5 ? median(v) : NaN; };
  const inG = (g, s, i) => G[g][mon[i]].includes(s), pc = (a, n) => (a / n * 100).toFixed(1) + '%';
  console.log('\ncoins a month, first / middle / last month, and the daily volume of the last one in each cut'); for (const g in G) console.log(g.padEnd(10), [3, uni.length >> 1, uni.length - 1].map(m => G[g][m].length).join(' / ')); for (const m of [3, 15, 27, 39, uni.length - 1].filter(m => uni[m])) console.log(new Date(mStart[m]).toISOString().slice(0, 7), [c1, c2, c3, c4].map(r => uni[m][r - 1] == null ? '-' : '$' + daily[m].get(uni[m][r - 1]).toFixed(1) + 'M').join(' '));
  console.log('\n== any coin of the group at any time (once a day): how often it does worse than the middle of the whole list / of the first group, and is no higher itself ==');
  for (const g in G) console.log(g.padEnd(10), HZ.map(h => { let n = 0, a = 0, b = 0, d = 0; for (let i = Math.ceil(I0 / 24) * 24; i + h < N; i += 24) for (const s of G[g][mon[i]]) { if (!(D.px[s][i] > 0)) continue; const r = ret(s, i, h), q = midOf(big, s, i, h); n++; a += r < mid(s, i, h); b += r < q; d += !(r > 0); } return `${h}h n=${n} ${pc(a, n)} / ${pc(b, n)}, lower ${pc(d, n)}`; }).join('   '));
  for (const k of ['up', 'cx', 'sp', 'two', 'any', 'up high', 'up below']) { console.log(`\n== ${k} ==`); for (const g in G) { const E = (ev[k] || []).filter(e => inG(g, ...e)); for (const h of HZ) {
    const O = [[], [], []], B = [[], [], []], Y = {}; let dn = 0;
    for (const [s, i] of E) { if (i + h >= N) continue; const r = ret(s, i, h), a = midOf(G[g], s, i, h), b = midOf(big, s, i, h); if (a !== a || b !== b) continue; O[0].push(a - r); O[1].push(a - r); O[2].push(i); B[0].push(b - r); B[1].push(b - r); B[2].push(i); dn += !(r > 0); const y = Y[i < split ? 'before' : 'after'] ??= [0, 0]; y[0]++; y[1] += a > r; }
    const o = test(...O, h), b = test(...B, h), w = grade(E, -1, h); if (!o) { console.log(`${k} ${g} ${h}h none`); continue; }
    console.log(`${(k + ' ' + g).padEnd(18)} ${String(h).padStart(3)}h n=${String(o.n).padStart(5)} | own group ${pc(o.hit, 1)} z ${o.z.toFixed(1).padStart(4)} median ${P(o.med, 2).padStart(6)} mean ${P(o.mean, 2).padStart(6)} | first group ${pc(b.hit, 1)} z ${b.z.toFixed(1).padStart(4)} | peers ${w?.peer ? pc(w.peer.hit, 1) + ' z ' + w.peer.z.toFixed(1).padStart(4) : '-'} | twins ${w?.twin ? pc(w.twin.hit, 1) + ' z ' + w.twin.z.toFixed(1).padStart(4) : '-'} | lower ${pc(dn, o.n)} | ${Object.entries(Y).map(([y, v]) => `${y} ${pc(v[1], v[0])} (${v[0]})`).join('  ')}`);
  } } }
}

if (PARTS.includes('factors')) {
  const corr = (a, b) => { const n = a.length, A = mean([...a]), B = mean([...b]); let x = 0, y = 0, z = 0; for (let j = 0; j < n; j++) { const p = a[j] - A, q = b[j] - B; x += p * q; y += p * p; z += q * q; } return x / Math.sqrt(y * z); };
  const nw = (v, L) => { const n = v.length, m = mean(v); let g = 0; for (let l = 0; l <= L; l++) { let c = 0; for (let j = l; j < n; j++) c += (v[j] - m) * (v[j - l] - m); g += (l ? 2 * (1 - l / (L + 1)) : 1) * c / n; } return m / Math.sqrt(g / n); };
  // among: which coins to compare. all, or only those in the upper third of their 90-day range (where a top is called)
  for (const [name, among] of [['all coins', () => true], ['upper third of the 90-day range', (s, i) => FX.loc90(s, i) >= 2 / 3], ['lower third', (s, i) => FX.loc90(s, i) <= 1 / 3]]) {
    console.log(`\n== factors before ${SPLIT}: ${name} == rank correlation x100 with the return after 24 h / 3 days / 7 days (t), the same with volatility taken out, then mean % against peers of the top and bottom fifth after 3 days`);
    const days = []; for (let i = Math.ceil(I0 / 24) * 24; i < split; i += 24) { const L = list[i].filter(s => among(s, i)); if (L.length >= 10) days.push([i, L]); }
    for (const f in FX) {
      const ic = {}, pc = {}, q = [[], []]; for (const h of HZ) ic[h] = [], pc[h] = [];
      for (const [i, L] of days) { const S = [], v = []; for (const s of L) { const x = FX[f](s, i); if (Number.isFinite(x)) { S.push(s); v.push(x); } } if (S.length < 10) continue; const R = ranks(v), n = S.length, V = ranks(S.map(s => vol[s][i])), rv = corr(R, V);
        for (const h of HZ) { if (i + h >= split) continue; const y = S.map(s => ret(s, i, h)), c = corr(R, ranks(y)); if (c === c) { ic[h].push(c); const yv = corr(ranks(y), V), k = (c - rv * yv) / Math.sqrt((1 - rv * rv) * (1 - yv * yv)); if (Number.isFinite(k)) pc[h].push(k); } if (h === 72) S.forEach((_, j) => { const g = R[j] >= n * .8 ? 0 : R[j] < n * .2 ? 1 : -1; if (g < 0) return; const p = peers(S[j], i); if (p) q[g].push(y[j] - mean(p.map(x => ret(x, i, h)))); }); } }
      console.log(f.padEnd(8), HZ.map(h => `${(mean(ic[h]) * 100).toFixed(1).padStart(5)} (${nw(ic[h], h / 24).toFixed(1).padStart(4)})`).join('  '), ' | without volatility', HZ.map(h => `${(mean(pc[h]) * 100).toFixed(1).padStart(5)} (${nw(pc[h], h / 24).toFixed(1).padStart(4)})`).join('  '), ` | top ${P(mean(q[0]), 2)} / bottom ${P(mean(q[1]), 2)}`);
    }
  }
}

if (PARTS.includes('states')) {
  console.log(`\n== states, before ${SPLIT}: the top and bottom fifth of the list by one measurement, looked at once a day ==`);
  for (const f of ['vol7', 'r24', 'r72', 'r168', 'r720', 'oiv', 'vsurge', 'fund7d', 'size', 'loc90']) for (const top of [1, 0]) {
    const ev = []; for (let i = Math.ceil(I0 / 24) * 24; i < split; i += 24) { const L = list[i].map(s => [FX[f](s, i), s]).filter(x => Number.isFinite(x[0])).sort((a, b) => a[0] - b[0]), k = Math.floor(L.length / 5); for (const x of top ? L.slice(-k) : L.slice(0, k)) ev.push([x[1], i]); }
    for (const h of HZ) console.log(row(`${f} ${top ? 'top' : 'bottom'} fifth, up`, h, grade(ev.filter(e => e[1] + h < split), 1, h)));
  }
}

// Conditions written down before looking at any result. They are chosen on the years before SPLIT and then tried once on the years after it
if (PARTS.includes('grid')) {
  const f = FX, lo = (s, i) => f.loc90(s, i) <= 1 / 3, hi = (s, i) => f.loc90(s, i) >= 2 / 3 && i - born[s] >= 720;
  console.log(`\n== grid, before ${SPLIT}: crowd and top traders moving apart in 24 h ==`);
  for (const [dir, side, where, tag] of [[-1, 1, hi, 'high'], [-1, 1, (s, i) => !hi(s, i), 'not high'], [1, -1, hi, 'high'], [1, -1, (s, i) => !hi(s, i), 'not high'], [1, -1, lo, 'low']])
    for (const g of [.02, .03, .05, .08]) for (const t of [.01, .02, .03, .05]) {
      const ev = collect((s, i) => where(s, i) && f.dgl24(s, i) * side >= g && f.dtp24(s, i) * side <= -t, I0, split);
      for (const h of [24, 72]) console.log(row(`${dir < 0 ? 'crowd in, top out' : 'crowd out, top in'} ${tag} ${g * 100}/${t * 100}`, h, grade(ev.filter(e => e[1] + h < split), dir, h)));
    }
}
if (PARTS.includes('odd')) {
  const v = []; for (let i = I0; i + 72 < N; i += 24) for (const s of list[i]) v.push([ret(s, i, 72), s, i]); v.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]));
  console.log('\n== largest 3-day moves (daily samples), to spot broken prices =='); const seen = {}; for (const [r, s, i] of v) { if ((seen[s] = (seen[s] || 0) + 1) > 1) continue; if (Object.keys(seen).length > 40) break; let j = i, b = 0; for (let k = i + 1; k <= i + 72; k++) { const q = Math.abs(Math.log(fill[s][k] / fill[s][k - 1])); if (q > b) { b = q; j = k; } } console.log(syms[s], new Date(T0 + i * H).toISOString().slice(0, 10), P(r, 0) + '%', `biggest hour ${P(fill[s][j] / fill[s][j - 1] - 1, 0)}%, high/low that hour ${D.hi[s][j]}/${D.lo[s][j]}, volume $${(D.qv[s][j] / 1e6).toFixed(1)}M`); }
}
if (PARTS.includes('ideas') || PARTS.includes('more')) {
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
  if (!PARTS.includes('ideas')) for (const k in IDEAS) delete IDEAS[k];
  if (PARTS.includes('more')) { const low = (s, i) => f.loc90(s, i) <= 1 / 3; Object.assign(IDEAS, {   // second round, also written before seeing how they did
    'low, sold into but holds': [1, (s, i) => low(s, i) && f.r24(s, i) >= 0 && f.tbP(s, i) <= .1],
    'not high, sold into, holds': [1, (s, i) => !high(s, i) && f.r24(s, i) >= 0 && f.tbP(s, i) <= .1],
    'low, dried up': [1, (s, i) => low(s, i) && f.vsurge(s, i) <= .5 && f.volP(s, i) <= .1],
    'low, flat, taker buys 7d': [1, (s, i) => low(s, i) && Math.abs(f.r168(s, i)) <= .05 && f.tbP7(s, i) >= .9],
    'low, volume x3, no move': [1, (s, i) => low(s, i) && Math.abs(f.r24(s, i)) <= .02 && f.vsurge(s, i) >= 3],
    'low, OI at 30d low, flat': [1, (s, i) => low(s, i) && Math.abs(f.r168(s, i)) <= .05 && f.oiP(s, i) <= .05],
    'low, turning up, OI up': [1, (s, i) => low(s, i) && f.r720(s, i) <= -.2 && f.r168(s, i) >= 0 && f.r72(s, i) >= 0 && f.doi168(s, i) >= .1],
    'low, fell 15%, holds 24h': [1, (s, i) => low(s, i) && f.r168(s, i) <= -.15 && f.r24(s, i) >= 0],
    'low, top traders in 7d': [1, (s, i) => low(s, i) && f.dtp168(s, i) >= .05 && f.r168(s, i) <= .05],
    'low, crowd gives up 7d': [1, (s, i) => low(s, i) && f.dgl168(s, i) <= -.1],
    'low, both 7d': [1, (s, i) => low(s, i) && f.dgl168(s, i) <= -.05 && f.dtp168(s, i) >= .03],
    'shorts build, holds': [1, (s, i) => f.fund3d(s, i) <= -.1 && f.doi72(s, i) >= .15 && Math.abs(f.r72(s, i)) <= .03],
    'tight range breaks up': [1, (s, i) => f.rng30(s, i) <= .3 && f.up30(s, i) > 0 && f.vsurge(s, i) >= 2],
    'new 30d high, volume x2': [1, (s, i) => f.up30(s, i) > 0 && f.vsurge(s, i) >= 2],
    'any, crowd in, top out': [-1, (s, i) => f.dgl24(s, i) >= .05 && f.dtp24(s, i) <= -.03],
    'any, crowd in, tops out acct': [-1, (s, i) => f.dgl24(s, i) >= .05 && f.dta24(s, i) <= -.03],
    'any, top traders out': [-1, (s, i) => f.dtp24(s, i) <= -.03],
    'any, crowd piles in': [-1, (s, i) => f.dgl24(s, i) >= .05],
    'high, ran 30%, turns down': [-1, (s, i) => high(s, i) && f.r168(s, i) >= .3 && f.r24(s, i) <= -.05],
    'high, blow-off': [-1, (s, i) => high(s, i) && f.r24(s, i) >= .15 && f.vsurge(s, i) >= 5 && f.fund(s, i) >= .3],
    'high, OI leaves 3d': [-1, (s, i) => high(s, i) && f.r72(s, i) >= 0 && f.doi72(s, i) <= -.15],
    'high, top traders out 7d': [-1, (s, i) => high(s, i) && f.r168(s, i) >= 0 && f.dtp168(s, i) <= -.05],
    'high, crowd in 7d': [-1, (s, i) => high(s, i) && f.r168(s, i) >= 0 && f.dgl168(s, i) >= .1],
    'any, +25% in 24h': [-1, (s, i) => f.r24(s, i) >= .25],
    'any, +15%, volume x5': [-1, (s, i) => f.r24(s, i) >= .15 && f.vsurge(s, i) >= 5] }); }
  for (const [name, a, b] of [['before', I0, split], ...(process.env.CONFIRM ? [['after', split, N]] : [])]) {
    console.log(`\n== ideas, ${name} ${SPLIT} ==`);
    for (const k in IDEAS) { const [dir, c] = IDEAS[k], ev = collect(c, a, b); for (const h of HZ) console.log(row(k, h, grade(ev.filter(e => e[1] + h < b), dir, h))); }
  }
}

/* The short list, fixed on the results before SPLIT (this commit), then tried once on the years after it. A condition holds up when it is right more
   often than its twins with z >= 2 after 24 h or 3 days, points the same way at every horizon, and does so in both later years. */
if (PARTS.includes('confirm')) {
  const f = FX, loc = (a, b) => (s, i) => f.loc90(s, i) >= a && f.loc90(s, i) < b, low = loc(-1, 1 / 3), mid3 = loc(1 / 3, 2 / 3), hi3 = loc(2 / 3, 9), apart = (g, t) => (s, i) => f.dgl24(s, i) >= g && f.dtp24(s, i) <= -t, FINAL = {
    '1 crowd in, top out 5/3': [-1, apart(.05, .03)],
    '2 top traders out 3': [-1, (s, i) => f.dtp24(s, i) <= -.03],
    '3 +15% in 24h': [-1, (s, i) => f.r24(s, i) >= .15],
    '4 new 30d high, volume x2': [-1, (s, i) => f.up30(s, i) > 0 && f.vsurge(s, i) >= 2],
    '5 low, volume x3, no move': [-1, (s, i) => low(s, i) && Math.abs(f.r24(s, i)) <= .02 && f.vsurge(s, i) >= 3],
    '6 low, crowd gives up 7d': [-1, (s, i) => low(s, i) && f.dgl168(s, i) <= -.1],
    '7 shorts pay 3d, flat': [-1, (s, i) => f.fund3d(s, i) <= -.1 && Math.abs(f.r72(s, i)) <= .05],
    '8 quiet OI build 24h': [-1, (s, i) => Math.abs(f.r24(s, i)) <= .02 && f.doi24(s, i) >= .1 && !(hi3(s, i) && i - born[s] >= 720)],
    '9 quiet OI build 7d': [-1, (s, i) => Math.abs(f.r168(s, i)) <= .05 && f.doi168(s, i) >= .2 && !(hi3(s, i) && i - born[s] >= 720)],
    // the first one in more detail: stricter and looser, and by where the price sits
    '1a crowd in, top out 3/2': [-1, apart(.03, .02)], '1b crowd in, top out 3/3': [-1, apart(.03, .03)], '1c crowd in, top out 8/3': [-1, apart(.08, .03)],
    '1d 5/3 upper third': [-1, (s, i) => hi3(s, i) && apart(.05, .03)(s, i)], '1e 5/3 middle third': [-1, (s, i) => mid3(s, i) && apart(.05, .03)(s, i)], '1f 5/3 lower third': [-1, (s, i) => low(s, i) && apart(.05, .03)(s, i)],
    '1g the other way round 5/3': [1, (s, i) => f.dgl24(s, i) <= -.05 && f.dtp24(s, i) >= .03] };
  for (const [name, a, b] of [['before', I0, split], ['after', split, N]]) {
    console.log(`\n== short list, ${name} ${SPLIT} ==`);
    for (const k in FINAL) { const [dir, c] = FINAL[k], ev = collect(c, a, b); for (const h of HZ) console.log(row(k, h, grade(ev.filter(e => e[1] + h < b), dir, h))); }
    for (const [x, top, dir] of [['vol7', 1, -1], ['vol7', 0, 1], ['r24', 1, -1], ['r72', 1, -1], ['vsurge', 1, -1]]) {
      const ev = []; for (let i = Math.ceil(a / 24) * 24; i < b; i += 24) { const L = list[i].map(s => [f[x](s, i), s]).filter(v => Number.isFinite(v[0])).sort((p, q) => p[0] - q[0]), k = Math.floor(L.length / 5); for (const v of top ? L.slice(-k) : L.slice(0, k)) ev.push([v[1], i]); }
      for (const h of HZ) console.log(row(`${x} ${top ? 'top' : 'bottom'} fifth, ${dir > 0 ? 'up' : 'down'}`, h, grade(ev.filter(e => e[1] + h < b), dir, h)));
    }
  }
}

/* How the conditions that held up behave the way the site can use them. Nothing is chosen here, so all years are shown at once */
if (PARTS.includes('live')) {
  const f = FX, far = (s, i) => !(f.loc90(s, i) >= 2 / 3 && i - born[s] >= 720), hi3 = (s, i) => !far(s, i), C = {
    cx: (s, i) => f.dgl24(s, i) >= .05 && f.dtp24(s, i) <= -.03, up: (s, i) => f.r24(s, i) >= .15, sp: (s, i) => f.fund3d(s, i) <= -.1 && Math.abs(f.r72(s, i)) <= .05,
    q1: (s, i) => Math.abs(f.r24(s, i)) <= .02 && f.doi24(s, i) >= .1 && far(s, i), q7: (s, i) => Math.abs(f.r168(s, i)) <= .05 && f.doi168(s, i) >= .2 && far(s, i) };
  const on = {}; for (const k in C) { on[k] = syms.map(() => new Uint8Array(N)); for (let i = I0; i < N; i++) for (const s of list[i]) if (C[k](s, i)) on[k][s][i] = 1; }
  const show = (name, ev) => { for (const h of HZ) console.log(row(name, h, grade(ev, -1, h))); };
  console.log('\n== every hour of every coin: how often a coin is simply up later =='); for (const h of HZ) { let n = 0, u = 0; const yr = {}; for (let i = I0; i + h < N; i += 24) for (const s of list[i]) { const r = ret(s, i, h) > 0; n++; u += r; const y = yr[year(i)] ??= [0, 0]; y[0]++; y[1] += r; } console.log(h + 'h', (u / n * 100).toFixed(1) + '%', Object.entries(yr).map(([y, v]) => y + ': ' + (v[1] / v[0] * 100).toFixed(1) + '%').join('  ')); }
  console.log('\n== all years =='); for (const k in C) show(k, collect((s, i) => on[k][s][i]));
  // by size: place in the list by the last 30 days' volume
  const byQv = new Map(), rankOf = (s, i) => { const d = Math.floor(i / 24); let o = byQv.get(d); if (!o) { const v = list[i].map(x => [x, f.size(x, i) || 0]).sort((a, b) => b[1] - a[1]); byQv.set(d, o = new Map(v.map((x, j) => [x[0], j]))); } return o.get(s) ?? 99; };
  console.log('\n== by size: the 40 most traded coins, and the rest =='); for (const k in C) { const ev = collect((s, i) => on[k][s][i]); show(k + ' top 40', ev.filter(e => rankOf(...e) < 40)); show(k + ' 41-80', ev.filter(e => rankOf(...e) >= 40)); }
  // several at once. q1 and q7 say the same thing, so they count once
  const num = (s, i) => on.cx[s][i] + on.up[s][i] + on.sp[s][i] + (on.q1[s][i] | on.q7[s][i]);
  console.log('\n== how many are on at the same time =='); for (const n of [1, 2, 3]) show(n + ' or more', collect((s, i) => num(s, i) >= n)); show('exactly 1', collect((s, i) => num(s, i) === 1));
  console.log('\n== by place in the 90-day range =='); for (const k of ['cx', 'up', 'sp']) { show(k + ' upper third', collect((s, i) => on[k][s][i] && hi3(s, i))); show(k + ' below', collect((s, i) => on[k][s][i] && far(s, i))); }
  // the official daily files come out around 07:30 UTC the next day: what is left of the ratio signal at 08:00
  const D8 = Math.round(8 - (T0 / H) % 24 + 24) % 24, any = (s, i) => { for (let j = i - 31; j <= i - 8; j++) if (on.cx[s][j]) return 1; return 0; }, late = (g) => { const ev = []; for (let i = Math.ceil((I0 - D8) / 24) * 24 + D8; i < N; i += 24) for (const s of list[i]) if (g(s, i) && !(i - 24 >= I0 && g(s, i - 24))) ev.push([s, i]); return ev; };
  console.log('\n== crowd in, top traders out, read a day late from the daily files =='); show('any hour of yesterday', late(any)); show('end of yesterday', late((s, i) => on.cx[s][i - 8]));
  show('q1 near the high too', collect((s, i) => Math.abs(f.r24(s, i)) <= .02 && f.doi24(s, i) >= .1)); show('q7 near the high too', collect((s, i) => Math.abs(f.r168(s, i)) <= .05 && f.doi168(s, i) >= .2));
}

/* Questions on other data live in files of their own and get the same yardsticks: ALSO=./upbit_test.mjs */
if (process.env.ALSO) await (await import(new URL(process.env.ALSO, import.meta.url))).default({ T0, N, H, HZ, syms, D, uni, list, mon, mStart, fill, mid, grade, row, collect, events, FX, median, mean, ratio, ret, twins, peers, split, SPLIT, I0, year, P, report, cost });
