// What a collection did to the scorecard, and which coins have shorts that pay. Usage: short.mjs <data before> <data after>
import fs from 'node:fs';
const [, , A, B] = process.argv, rd = (d, f) => { try { return JSON.parse(fs.readFileSync(d + '/' + f)); } catch { return null; } }, a = rd(A, 'score.json'), b = rd(B, 'score.json'), ix = rd(B, 'index.json'), t = x => x ? new Date(x + 324e5).toISOString().slice(5, 16) : '?';
const key = e => [e.c, e.k, e.t].join('|'), K = new Map(b.ev.map(e => [key(e), e])), P = new Map(a.ev.map(e => [key(e), e])), n = E => Object.entries(E.reduce((o, e) => (o[e.k] = (o[e.k] || 0) + 1, o), {})).map(x => x.join(' ')).join(', '), res = e => e.r72 ? (e.r72[0] < e.r72[1] ? ' right' : ' wrong') : '', s = e => `${e.c} ${e.k} ${t(e.t)} [${e.y || ''}]${res(e)}`;
console.log('version', a.v, '->', b.v, '| events', a.ev.length, '(' + n(a.ev) + ') ->', b.ev.length, '(' + n(b.ev) + ')');
console.log('went out:', a.ev.filter(e => !K.has(key(e))).map(s).join('; ') || 'none'); console.log('came in:', b.ev.filter(e => !P.has(key(e))).map(s).join('; ') || 'none');
console.log('other conditions noted than before:', b.ev.filter(e => P.has(key(e)) && String(P.get(key(e)).y) !== String(e.y)).map(s).join('; ') || 'none');
console.log('results that changed:', b.ev.filter(e => P.has(key(e)) && ['r24', 'r72', 'r168'].some(f => P.get(key(e))[f] != null && String(P.get(key(e))[f]) !== String(e[f]))).map(s).join('; ') || 'none');
console.log('on:', Object.entries(b.on).map(([k, v]) => `${k} ${t(v[0])}${v[1] === b.t ? '' : ' to ' + t(v[1])}`).join(', '));
console.log('shorts that pay 10% and more, price still:', ix.coins.filter(c => c.d3 && c.d3.f <= -.1 && c.bv >= 5 && Math.abs(c.px / c.d3.px - 1) <= .05).map(c => `${c.c} ${(c.d3.f * 100).toFixed(1)}%, $${(c.oi * c.px / 1e6).toFixed(1)}M open`).join('; ') || 'none');
console.log('rows', ix.coins.length, '| not on Hyperliquid', ix.out?.length);
