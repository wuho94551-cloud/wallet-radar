// What the page is to say once 숏 쏠림 is shown on coins that are not on Hyperliquid, by the funding that Binance's archive tells a day late (late_test.mjs, results/46): the record of those coins with it, and the sentences next to it.
//   the environment of late.yml with LATE=1 PAGE=research/rules_strong.txt LAST=./late_site.mjs: node research/backtest.mjs <hist.bin> none
// It is away_test.mjs and away_more.mjs, as they are, with 숏 쏠림 among the conditions. LATE=1 gives it the funding and the open interest of the last midnight whose files are out.
//
// WRITTEN DOWN BEFORE ANY OF IT WAS COUNTED (2027-01-01, 22:20 in Seoul). That 숏 쏠림 is shown there is settled by rules 3 and 5 of late_test.mjs and is not looked at again.
// 1. Its numbers, those of 둘 이상 겹침 and of a rush on the spot market stand on the page as they are counted here, whatever they are. 급등, 개인 몰림, 업비트·빗썸 급증 and 새 상장 have to come out as they stand there now (results/42), to the digit.
// 2. Two at once. With 숏 쏠림 among them it goes on being called 강함 if it is right more than half of the time after 3 days with z >= 2, also since July 2025, and is no more than 2 points below the 67.2% that stands on the page without it. If not, 숏 쏠림
//    is not counted towards two on these coins. Told besides: how those do that are two only because of it.
// 3. A rush on the spot market goes on making a signal 강함 as rule 3 of away_more.mjs has it, with 숏 쏠림 as one of the three. Told besides: 숏 쏠림 with such a rush and without.
// 4. Age, as rules 3a, 3b and 5 of age_test.mjs have it. 숏 쏠림 is named as wearing off when it is 2 standard errors below its first hour after one day or after two; on the coins of Hyperliquid it was, after two (52.4%).
// 5. Top, as rule 3 of top_test.mjs has it: the numbers of 고점 and 하락 주의, with what the coins most like them did.
// Counted again by away_recount.py and away_more_recount.py with LATE=1 SHORTS=.2.
//
// RESULT (run 53142945104, results/47; the second count says the same). 1: the four others come out as before. 숏 쏠림 56.8 / 59.1 / 60.4 of 1,562. 2: 66.6% of 1,583 (z 10.3), since July 2025 64.5% of 555: goes on being 강함; those that are two only because of
//   숏 쏠림 65.0% of 360. 3: with a rush 67.9% of 1,023, without 59.9%: goes on; 숏 쏠림 with one 71.0% of only 93, without 59.0%. 4: 숏 쏠림 does not wear off: 58.3% after a day, 56.3% after two (-0.4 and -0.9 standard errors). Any signal after a day 59.2%, gone for
//   12 h 56.7%, 강함 gone for up to 12 h 62.6%. 5: 고점 52.9 times out of 100, similar coins 51.5: no top. 하락 주의 52.3 and 48.9, 새 상장 58.3 and 44.9, 숏 쏠림 53.9 and 48.9 (t 3.3, on both sides of July 2025).
//   After funding a short of 3 days kept 0.56% on 숏 쏠림 (t 1.7) before fees, and 4.4 of 100 were 20% higher then.
import record from './away_test.mjs';
import more from './away_more.mjs';

export default async function (ctx) {
  if (process.env.LATE !== '1') throw new Error('LATE=1 is missing');
  await record(ctx); await more(ctx);
}
