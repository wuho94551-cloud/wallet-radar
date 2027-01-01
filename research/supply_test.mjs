// Does a coin fall behind when new coins come into circulation (언락)?
//   SUPPLY=<supply.bin> ALSO=./supply_test.mjs SU=check SPLIT=2025-07-01 node research/backtest.mjs <hist.bin> none        (from supply_fetch.mjs and fetch.mjs)
import fs from 'node:fs';

export default async function (ctx) {
  const { T0, N, H, HZ, syms, D, list, grade, row, collect, FX, median, ret, twins, split, SPLIT, I0 } = ctx, PARTS = (process.env.SU || 'check').split(',');
  const raw = fs.readFileSync(process.env.SUPPLY), hl = raw.readUInt32LE(0), { D0, ND, coins } = JSON.parse(raw.subarray(4, 4 + hl)), M = {}; { let p = raw.byteOffset + 4 + hl; for (const c of coins) { M[c.j] = { ...c, s: new Float32Array(raw.buffer.slice(p, p + ND * 4)) }; p += ND * 4; } }
  const iso = d => new Date((D0 + d) * 864e5).toISOString().slice(0, 10), pc = v => (v * 100).toFixed(1) + '%', h0 = Math.round(D0 * 24 - T0 / H), nan = () => new Float32Array(ND).fill(NaN);
  const known = i => Math.floor((i - h0 - 2) / 24) - 1;   // the last day that is known at an hour: a day is over at midnight and comes out within two hours

  /* per coin and day: growth over n days, the growth of one day in dollars against a usual day of trading, days until the same jump is due again, and the age */
  const qd = syms.map((_, j) => { const c = new Float64Array(N + 1); for (let i = 0; i < N; i++) c[i + 1] = c[i] + (D.qv[j][i] > 0 ? D.qv[j][i] : 0); return i => i >= 720 && i < N ? (c[i + 1] - c[i - 719]) / 30 : NaN; });
  const W = [1, 7, 30, 90, 365];
  for (const j in M) {
    const m = M[j], s = m.s; m.g = Object.fromEntries(W.map(n => [n, nan()])); m.usd = nan(); m.due = nan();
    for (let d = 0; d < ND; d++) { for (const n of W) if (s[d] > 0 && s[d - n] > 0) m.g[n][d] = s[d] / s[d - n] - 1; const i = h0 + (d + 1) * 24, p = D.px[j][i], v = qd[j](i); if (p > 0 && v > 0 && s[d - 1] > 0) m.usd[d] = (s[d] - s[d - 1]) * p / v; }
    // due[d]: the growth to be expected on day d, the smallest of the jumps one, two and three months before it, two days around
    const near = (d, b) => { let x = NaN; for (let k = -2; k <= 2; k++) { const v = m.g[1][d - b + k]; if (v === v && !(v <= x)) x = v; } return x; };
    m.due = Float32Array.from({ length: ND + 20 }, (_, d) => Math.min(near(d, 30), near(d, 61), near(d, 91)));
  }
  const g = n => (s, i) => M[s]?.g[n][known(i)] ?? NaN, usd = (s, i) => M[s]?.usd[known(i)] ?? NaN, age = (s, i) => M[s] && M[s].first > 10 ? known(i) + 1 - M[s].first : NaN;
  const ahead = (n, x) => (s, i) => { const m = M[s], d = known(i); if (!m || d < 0) return false; for (let k = 1; k <= n; k++) if (m.due[d + k] >= x) return true; return false; };
  const C = {};   // [family, direction, condition, the thresholds next to it, judged after so many hours]
  const fam = (f, dir, h, name, xs, mk) => xs.forEach((x, k) => { C[name(x)] = [f, dir, mk(x), [xs[k - 1], xs[k + 1]].filter(v => v != null).map(name), h]; }), P = x => +(x * 100).toFixed(1) + '%';
  fam('grew in a day', -1, 72, x => `grew 1d ${P(x)}`, [.01, .02, .05], x => (s, i) => g(1)(s, i) >= x);
  fam('grew in a week', -1, 72, x => `grew 7d ${P(x)}`, [.02, .05, .1], x => (s, i) => g(7)(s, i) >= x);
  fam('grew, trading', -1, 72, x => `grew 1d, ${x} of a day`, [.1, .3, 1], x => (s, i) => usd(s, i) >= x);
  fam('grew for long', -1, 72, x => `grew 30d ${P(x)}`, [.05, .1, .2], x => (s, i) => g(30)(s, i) >= x); fam('grew for long', -1, 72, x => `grew 90d ${P(x)}`, [.1, .2, .4], x => (s, i) => g(90)(s, i) >= x);
  for (const [n, h] of [[3, 72], [7, 168], [14, 168]]) fam('due', -1, h, x => `due in ${n}d ${P(x)}`, [.01, .02, .04], x => ahead(n, x));
  fam('first birthday', -1, 168, n => `a year old in ${n}d`, [7, 14, 30], n => (s, i) => { const a = age(s, i); return a >= 365 - n && a < 365; });
  fam('two weeks after', 1, 168, x => `14d after ${P(x)}`, [.02, .05, .1], x => (s, i) => (M[s]?.g[1][known(i) - 14] ?? NaN) >= x);
  fam('shrank', 1, 168, x => `shrank 30d ${P(x)}`, [.01, .03, .1], x => (s, i) => g(30)(s, i) <= -x);
  const show = (name, dir, ev, b) => { const o = {}; for (const h of HZ) { o[h] = grade(ev.filter(e => e[1] + h < b), dir, h); console.log(row(name, h, o[h])); } return o; }, has = (s, i) => g(7)(s, i) === g(7)(s, i), NAMES = (process.env.NAMES || '').split(';').filter(Boolean);

  if (PARTS.includes('events')) for (const k of NAMES) console.log(k + ': ' + collect(C[k][2]).map(([s, i]) => `${syms[s]} ${new Date(T0 + i * H).toISOString().slice(0, 13)} ${pc(g(1)(s, i))}`).join(', '));
  if (PARTS.includes('check')) {   // the record only, nothing of what the price did
    console.log(`\n== check: ${coins.length} coins, ${iso(0)} to ${iso(ND - 1)} ==`); const by = {}, half = d => iso(d).slice(0, 4) + (iso(d).slice(5, 7) < '07' ? 'a' : 'b'), miss = {};
    for (let i = Math.ceil(I0 / 24) * 24 + 12; i < N; i += 24) { const d = known(i), o = by[half(d)] ??= { d: 0, l: 0, h: 0, j: [0, 0, 0, 0, 0], f: 0, due: 0, big: [] }; o.d++; o.l += list[i].length; for (const s of list[i]) { if (!has(s, i)) { miss[syms[s]] = (miss[syms[s]] || 0) + 1; continue; } o.h++; const v = g(1)(s, i); [.005, .01, .02, .05, .2].forEach((x, k) => { o.j[k] += v >= x; }); o.f += v <= -.005; o.due += M[s].due[d] >= .01 && !(v >= .005); o.big.push(g(90)(s, i)); } }
    for (const [k, o] of Object.entries(by)) { const b = o.big.filter(v => v === v).sort((x, y) => x - y), q = x => pc(b[Math.floor(x * b.length)]); console.log(`${k}: on the list ${(o.l / o.d).toFixed(0)}, with a count ${(o.h / o.d).toFixed(0)} | days on which a coin grew by 0.5% ${o.j[0]}, 1% ${o.j[1]}, 2% ${o.j[2]}, 5% ${o.j[3]}, 20% ${o.j[4]}; fell by 0.5% ${o.f} | growth over 90 days: 10% of coins under ${q(.1)}, half ${q(.5)}, the top quarter ${q(.75)}, the top tenth ${q(.9)}`); }
    console.log('listed for the most days without a count: ' + Object.entries(miss).sort((a, b) => b[1] - a[1]).slice(0, 40).map(x => x.join(' ')).join(', '));
    // how good is the guess of what is due: of the days on which a jump of 1% was due, how often one came within two days, and how many of the jumps were announced that way
    let a = 0, b = 0, c = 0, e = 0; for (const j in M) for (let d = 95; d < ND - 3; d++) { const m = M[j], v = m.g[1]; if (m.due[d] >= .01 && !(m.due[d - 1] >= .01) ) { a++; for (let k = -2; k <= 4; k++) if (v[d + k] >= .005) { b++; break; } } if (v[d] >= .01 && v[d] < .2) { c++; let y = false; for (let k = -4; k <= 2; k++) y ||= m.due[d + k] >= .005; e += y; } } console.log(`\na jump of 1% due ${a} times, one of 0.5% or more came ${b} times (${pc(b / a)}); of ${c} jumps between 1% and 20% ${e} were due (${pc(e / c)})`);
    console.log(`\nhow often each condition came up before ${SPLIT} and since`); for (const k in C) { const e = collect(C[k][2]), a = e.filter(x => x[1] < split); console.log(`${k.padEnd(26)} ${String(a.length).padStart(5)} ${String(e.length - a.length).padStart(5)}`); }
  }
}
