// Does 매집 hold in a year on which nothing was chosen? 2025, by the same code and the same rule.
//   node research/buying_year.mjs 2025            writes year_test.mjs and year_recount.py: wallets_test.mjs and wallets_recount.py with their dates moved to that year, nothing else
//   node research/buying_year.mjs show <file>     of what year_test.mjs printed, only the lines about the site's weekly buying
//
// WRITTEN DOWN BEFORE ANY POSITION OF THAT YEAR WAS GATHERED (2027-01-01)
//
// Why. 매집 is the only signal on the site that says a coin may do better than the others. Its record (57.7% of 253 after 7 days) comes from 2026, the year in which it was found: it was one of two windows, next to selling and to other
// groups of wallets, and the market fell all year. Nothing was ever taken from 2025: not the rule, not the wallets, not the limits.
//
// 1. Graded is the site's rule as it is: the 300 wallets with the largest profit at the first of each month, net buying over a week of 5% and more of what they hold, price up 2% at most, several wallets, new longs (wallets_test.mjs, group
//    `site`, 7 days), for every new signal from 1 January to 31 December 2025. Right is a coin that does better over the next 7 days than the middle of the 20 coins that swing most like it. No other group, window or limit is looked at:
//    the program works them out too, but what it says about them is not printed.
// 2. 2025 by itself confirms 매집 when it is right at least 53% of the time with z >= 1.64 (one question, one side, counted by stretches of 7 days), and when random picks among the coins that could have shown it on the same days do as
//    well in less than 5% of 5,000 draws.
// 3. If it does not, both years together decide: 매집 stays a signal when they are right at least 53% of the time at 2 standard errors. If not even that, it is not called a signal any more, and the user is told before anything changes.
// 4. Whatever comes out goes on the page: both years together, and 2025 by itself in a sentence, with how often the price really rose.
// 5. What makes the past look better than it was: the wallets come from today's leaderboard. One that had earned a million by 2025 and has lost it since is only found if it traded $50M and more. The log counts how many of the group
//    come from between $50M and the $200M that were asked for in 2026. If these are many, more are missing below, and the result has to be read with that in mind.
// 6. Everything is counted a second time by the other code (year_recount.py).
//
// RESULT (runs 53113677194 and 53120267933, results/41; the second count is the same). 2025: 54.7% of 391 ahead of similar coins, z 1.634, random picks do as well in 4.6% of the draws: by the letter of 2 not confirmed on its own. Both years:
//   55.9% of 644, z 2.7, so 매집 stays a signal by 3. Against the middle of the list, as on the page: 53.2% in 2025, 55.0% in both years. At most one wallet a month of the group comes from below the old bar, so 5 is no worry.
import fs from 'node:fs';

const [, , what, file] = process.argv, here = new URL('.', import.meta.url).pathname;
if (what === 'show') {
  let sub = false;
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    const head = /^ site 7d 사는 신호/.test(l), more = / later:$|^ other limits/.test(l); sub = head || more || sub && /^ {3}/.test(l);
    if (sub || /^coins with \$|^\d+ wallets, |^wallets in each|^  site |^ site buying |^ \d+ coins; without|^ by month|^ upper third|^ below it|^ lowest third|^ any coin on|^ signals a week/.test(l)) console.log(l);
  }
} else {
  const Y = +what; if (!(Y > 2022)) throw new Error('which year?');
  const move = (name, out, pairs) => { let s = fs.readFileSync(here + name, 'utf8'); for (const [a, b] of pairs) { if (s.split(a).length !== 2) throw new Error(`${name}: not there once: ${a}`); s = s.replace(a, () => b); } fs.writeFileSync(here + out, s); };
  move('wallets_test.mjs', 'year_test.mjs', [['D0 = Date.UTC(2025, 9, 1)', `D0 = Date.UTC(${Y - 1}, 9, 1)`], ['D1 = Date.UTC(2026, 11, 14)', `D1 = Date.UTC(${Y}, 11, 31)`], ['(_, i) => Date.UTC(2026, i, 1)', `(_, i) => Date.UTC(${Y}, i, 1)`],
    ['P0 = Date.UTC(2025, 6, 1)', `P0 = Date.UTC(${Y - 1}, 6, 1)`], ['NP = Date.UTC(2026, 11, 26)', `NP = Date.UTC(${Y + 1}, 0, 12)`]]);
  move('wallets_recount.py', 'year_recount.py', [['dn(2025, 7, 1)', `dn(${Y - 1}, 7, 1)`], ['dn(2026, 12, 26)', `dn(${Y + 1}, 1, 12)`], ['dn(2025, 10, 1)', `dn(${Y - 1}, 10, 1)`], ['dn(2026, 12, 14)', `dn(${Y}, 12, 31)`], ['dn(2026, m, 1)', `dn(${Y}, m, 1)`]]);
  console.log(`year_test.mjs and year_recount.py: the year ${Y}`);
}
