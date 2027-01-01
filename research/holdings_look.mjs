// Is the record of what exchanges hold good enough to test? Looks at the record only, never at what the price did afterwards.
// node research/holdings_look.mjs <hist.bin> <hold.bin>
import fs from 'node:fs';
const [, , HIST, HOLD] = process.argv, open = f => { const fd = fs.openSync(f), rd = (n, at) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; }, hl = rd(4, 0).readUInt32LE(0); return { rd, hl, head: JSON.parse(rd(hl, 4)) }; };
const A = open(HIST), B = open(HOLD), { T0, mStart, months, syms, uni } = A.head, { D0, ND, slugs, cells } = B.head, body = fs.readFileSync(HOLD); let p = 4 + B.hl; for (const c of cells) { c.a = new Float32Array(body.buffer.slice(body.byteOffset + p, body.byteOffset + p + ND * 4)); p += ND * 4; }
const iso = d => new Date((D0 + d) * 864e5).toISOString().slice(0, 10), q = (v, x) => { const a = Float64Array.from(v).sort(); return a.length ? a[Math.min(a.length - 1, Math.floor(x * a.length))] : NaN; }, pc = x => (x * 100).toFixed(1), ok = x => x === x;
const half = d => iso(d).slice(0, 4) + (iso(d).slice(5, 7) < '07' ? 'a' : 'b'), month = d => { const t = (D0 + d) * 864e5; let m = 0; while (m + 1 < months.length && mStart[m + 1] <= t) m++; return m; };
const of = new Map(); for (const c of cells) (of.get(c.j) ?? of.set(c.j, []).get(c.j)).push(c);

console.log('\n== how many coins of the month\'s list are held somewhere =='); const H = {};
for (let d = 0; d < ND; d += 7) { const o = H[half(d)] ??= [0, 0, 0, 0, []], u = uni[month(d)] || []; o[0]++; o[1] += u.length; for (const j of u) { const k = (of.get(j) || []).filter(c => ok(c.a[d])); o[2] += k.length > 0; o[3] += new Set(k.map(c => c.e)).size > 2; if (k.length) o[4].push(k.length); } }
for (const [k, o] of Object.entries(H)) console.log(`${k}: on the list ${(o[1] / o[0]).toFixed(0)}, held at one exchange or more ${(o[2] / o[0]).toFixed(0)}, at three or more ${(o[3] / o[0]).toFixed(0)}, cells of the middle coin ${q(o[4], .5)}`);
console.log('\n== cells by exchange: first day, last day, how many, share of the days between with a reading ==');
slugs.forEach((s, e) => { const c = cells.filter(x => x.e === e); if (!c.length) return; let a = ND, b = 0, n = 0, m = 0; for (const x of c) { let f = -1, l = -1; for (let d = 0; d < ND; d++) if (ok(x.a[d])) { if (f < 0) f = d; l = d; n++; } if (f >= 0) { a = Math.min(a, f); b = Math.max(b, l); m += l - f + 1; } } const by = {}; for (const x of c) by[x.chain] = (by[x.chain] || 0) + 1; console.log(`${s}: ${iso(a)} to ${iso(b)}, ${c.length} cells, ${pc(n / m)}% | ${Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 9).map(x => x.join(' ')).join(', ')}`); });

console.log('\n== days on which many cells of one exchange and chain jump at once (20% or more, a third of at least 8) ==');
const G = new Map(); for (const c of cells) { const k = c.e + '|' + c.chain; (G.get(k) ?? G.set(k, []).get(k)).push(c); }
const jumps = []; for (const [k, l] of G) for (let d = 1; d < ND; d++) { let n = 0, up = 0, dn = 0; for (const c of l) { const r = c.a[d] / c.a[d - 1]; if (r !== r) continue; n++; if (r > 1.2) up++; if (r < .8) dn++; } if (n >= 8 && (up + dn) / n >= 1 / 3) jumps.push([d, k, n, up, dn]); }
const J = {}; for (const [d, k, n, u, w] of jumps) { const o = J[slugs[+k.split('|')[0]]] ??= []; o.push(`${iso(d)} ${k.split('|')[1]} ${u}+ ${w}- of ${n}`); } for (const [k, v] of Object.entries(J)) console.log(`${k}: ${v.length} | ${v.slice(0, 10).join(', ')}${v.length > 10 ? ' ...' : ''}`);
let born = 0, gone = 0, dip = 0, steps = 0, same = 0; for (const c of cells) for (let d = 1; d < ND; d++) { const a = c.a[d - 1], b = c.a[d]; if (!ok(a) && ok(b)) born++; if (ok(a) && !ok(b)) gone++; if (ok(a) && ok(b)) { steps++; same += a === b; if (b < a * .5) for (let k = 1; k <= 5 && d + k < ND; k++) if (Math.abs(c.a[d + k] / a - 1) < .1) { dip++; break; } } }
console.log(`steps ${steps}, of them without any change ${pc(same / steps)}%; cells that begin ${born}, stop ${gone}, fall by half and come back within 5 days ${dip}`);

console.log('\n== change of all cells of a coin that are there on both days: percentiles 1 5 10 25 50 75 90 95 99 ==');
for (const n of [1, 7, 30]) { const by = {}; for (let d = n; d < ND; d++) for (const j of uni[month(d)] || []) { let x = 0, y = 0; for (const c of of.get(j) || []) if (ok(c.a[d]) && ok(c.a[d - n])) { x += c.a[d - n]; y += c.a[d]; } if (x > 0) (by[iso(d).slice(0, 4)] ??= []).push(y / x - 1); } for (const [k, v] of Object.entries(by)) console.log(`${n} days, ${k}: ${[.01, .05, .1, .25, .5, .75, .9, .95, .99].map(x => pc(q(v, x))).join(' ')} (${v.length})`); }
