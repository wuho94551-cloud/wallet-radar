// How often any of the conditions was right in the upper third of the range (고점) and below it (하락 주의), before and since 2025: the first count of two rows of here_more.py, which the other scripts do not print.
//   BITHUMB=<..> LISTINGS=<..> PAGE=research/rules_next.txt UPBIT=<..> SPOT=<..> UP=none SP=none ALSO=./upbit_test.mjs THEN=./spot_test.mjs LAST=./here_any.mjs node research/backtest.mjs <here.bin> none
import fs from 'node:fs';
import { read as readBithumb } from './bithumb_test.mjs';

export default function (ctx) {
  const { T0, N, H, syms, mid, ret, events, seen, spot } = ctx, { bt } = readBithumb(ctx), L = JSON.parse(fs.readFileSync(process.env.LISTINGS)), key = { bit: 'bithumb', cb: 'coinbase', bn: 'binance' }, at = {}, Y = Math.round((Date.UTC(2025, 0) - T0) / H);
  for (const k in key) at[k] = new Map(L[key[k]].map(o => [o.j, Math.round((o.first - T0) / H) + 1]));
  const where = (s, i) => { const o = {}, u = seen(s, i)?.h; if (u) o.up = u; for (const k in key) { const a = at[k].has(s) ? i - at[k].get(s) + 1 : 0; if (a >= 1) o[k] = a; } return o; };
  const E = { any: [], 'any high': [], 'any below': [] }, last = Object.fromEntries(Object.keys(E).map(k => [k, syms.map(() => -1e6)]));
  events(false, (s, i, q) => { if (!q.down.length) return; for (const k of ['any', q.high ? 'any high' : 'any below']) { if (i - last[k][s] > 24) E[k].push([s, i]); last[k][s] = i; } }, seen, spot, where, bt);
  const part = V => { const w = V.filter(([, i]) => i + 72 < N).map(([s, i]) => { const d = mid(s, i, 72) - ret(s, i, 72); return d > 0 ? 1 : d < 0 ? 0 : .5; }); return `${(w.reduce((a, x) => a + x, 0) / w.length * 100).toFixed(1)}% of ${w.length}`; };
  for (const k in E) console.log(`ANY ${k.padEnd(9)} | behind the list after 3 days: until 2025 ${part(E[k].filter(e => e[1] < Y))}, since ${part(E[k].filter(e => e[1] >= Y))}`);
}
