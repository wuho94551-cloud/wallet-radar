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
import record from './away_test.mjs';
import more from './away_more.mjs';

export default async function (ctx) {
  if (process.env.LATE !== '1') throw new Error('LATE=1 is missing');
  await record(ctx); await more(ctx);
}
