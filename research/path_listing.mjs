// What does a coin's price do before and after its first trade on Bithumb?
//   TOP=200 ALSO=./path_listing.mjs node research/backtest.mjs <hist.bin> none
//
// Not a test. That coins fall behind after such a listing has been tested (listing_test.mjs, results/25), and the times in listings.json are used up for it. This only describes the hours around the first trade,
// so that the site can say something where Bithumb has told that it is going to list a coin and the trading has not begun (`곧 상장`). Bithumb tells it about two hours ahead: 24 December 2026 10:37 for 12:30,
// 17 December 12:15 for 15:00 (put off to 17:00), 15 December 10:51 for 12:30 (put off to 14:30). Written down before looking (2027-01-01):
//
// 1. The cases: first trades on Bithumb since 2023-01 of coins on the list. Hour 0 is the start of the hour with the first trade, so nobody had traded the coin there yet.
// 2. How far the coin moved from the hours before until hour 0, and from hour 0 on, and how often it was ahead of the middle of the other coins. Bought two hours before (about when the notice comes), after one, three and seven days.
// 3. In which of the 75 hours from three before until 72 after the first trade the price was highest, and the same for the other coins in those hours.
// 4. No rule comes of this. What the site says with it: the middle move over the three hours before, and the share that was behind three days after hour 0.
import fs from 'node:fs';

export default function ({ T0, N, H, D, list, fill, median, I0, split }) {
  const L = JSON.parse(fs.readFileSync(process.env.LISTINGS || new URL('listings.json', import.meta.url))), pc = v => (v * 100).toFixed(1) + '%', move = (s, a, b) => fill[s][b] / fill[s][a] - 1;
  const SPANS = [[-24, 0], [-12, 0], [-6, 0], [-3, 0], [-2, 0], [-1, 0], [0, 1], [0, 2], [0, 3], [0, 6], [0, 12], [0, 24], [0, 72], [0, 168], [-2, 1], [-2, 24], [-2, 72], [-2, 168], [1, 25], [1, 73], [1, 169]];
  const PARTS = [['3 h to 1 h before the first trade or earlier', -2, 0], ['hour 1', 1, 1], ['hours 2 and 3', 2, 3], ['hours 4 to 12', 4, 12], ['hours 13 to 24', 13, 24], ['hours 25 to 72', 25, 72]];
  const top = (s, i) => { let b = -Infinity, at = NaN; for (let r = i - 2; r <= i + 72; r++) if (D.hi[s][r] > b) { b = D.hi[s][r]; at = r - i; } return PARTS.findIndex(p => at >= p[1] && at <= p[2]); };
  const all = L.bithumb.map(o => [o.j, Math.round((o.first - T0) / H)]).filter(([s, i]) => i >= I0 && i + 169 < N && list[i].includes(s));
  for (const [name, E] of [['since 2023', all], ['until June 2025', all.filter(e => e[1] < split)], ['since July 2025', all.filter(e => e[1] >= split)]]) {
    console.log(`\n== Bithumb, ${name}: ${E.length} first trades ==`);
    for (const [a, b] of SPANS) { const own = E.map(([s, i]) => move(s, i + a, i + b)), x = E.map(([s, i], k) => own[k] - median(list[i].filter(o => o !== s).map(o => move(o, i + a, i + b)).filter(Number.isFinite)));
      console.log(`PATH ${name}, hour ${a} to ${b}: middle ${pc(median(own))}, against the middle of the others ${pc(median(x))}, ahead ${pc(x.filter(v => v > 0).length / x.length)}`); }
    const mine = PARTS.map(() => 0), rest = PARTS.map(() => 0); for (const [s, i] of E) { const k = top(s, i); if (k >= 0) mine[k]++; const O = list[i].filter(o => o !== s).map(o => top(o, i)).filter(q => q >= 0); for (const q of O) rest[q] += 1 / O.length; }
    PARTS.forEach((p, k) => console.log(`TOP ${name}, ${p[0]}: ${pc(mine[k] / E.length)}, other coins ${pc(rest[k] / E.length)}`));
  }
}
