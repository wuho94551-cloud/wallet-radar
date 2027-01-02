// The mail about new signals. Runs after a collection and writes two texts. The workflow puts new.md as a comment under one issue of this repository, and GitHub mails
// that to the owner, who is named in it. So there is no address, no key and no service to set up, and closing the issue ends the mails.
// Usage: node collector/tell.mjs <index.json from before the collection> <dataDir> <outDir>
// Writes into <outDir>:
//   new.md    only when something is new: 매집, 강함 (two conditions at once, or a new listing), or a listing or an end of trading that Bithumb has announced. One condition alone comes up
//             several times a day and was right less often, so that stays on the page
//   open.md   the text of the issue itself, with what is on right now
// New is what the scorecard logged in this collection, so nothing is told twice and nothing that was on before anyone looked. A notice is new when the rows of the collection before did not have it.
import fs from 'node:fs';
import path from 'node:path';

const [before, data, out] = process.argv.slice(2), rd = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const [owner, repo] = (process.env.GITHUB_REPOSITORY || 'owner/wallet-radar').split('/'), site = `https://${owner}.github.io/${repo}/`;
process.env.TZ = 'Asia/Seoul';   // the page's own words for a time, in the reader's zone

// The rules and the words of the page
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const cut = re => { const m = html.match(re); if (!m) throw new Error('index.html has no ' + re.source); return m[0]; };
const W = new Function([cut(/^function usd\(.*$/m), cut(/^function px\(.*$/m), cut(/^const pct=.*$/m), cut(/\/\* <signal-rules>[\s\S]*?\/\* <\/signal-words>/) + ' */',
  'return { usd, px, sigs, optsOf, keysOf, listed, isTrad, recOf, kindOf, downName, p0, PAST, SC, soonOf, soonTxt, soonRec, soonTop, endTxt, endDo };'].join('\n'))();

const was = (() => { try { return rd(before); } catch { return null; } })(), index = rd(path.join(data, 'index.json')), score = rd(path.join(data, 'score.json'));
// as the page does it: coins that are not on Hyperliquid have no wallets to show
const Z7 = [0, 0, 0, 0, 0, null, null], rows = [...index.coins, ...(index.out || []).map(x => ({ ...x, out: 1, S: Z7, L: Z7 }))].filter(x => !W.isTrad(x.c));
const MAILED = ['A', 'two', 'nl'], fresh = new Set(score.t === index.t ? score.ev.filter(e => e.t === index.t && MAILED.includes(e.k)).map(e => e.c) : []);
const told = new Set([...(was?.coins || []), ...(was?.out || [])].flatMap(x => [x.so, x.en].filter(Boolean).map(n => x.c + n[1])));

const link = (c, t) => `[${t}](${site}#coin/${encodeURIComponent(c)})`, at = new Date(index.t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
// a coin with a new signal: what it is, every reason, and how often that was right
function signal(x, s) {
  const ks = s.down.map(r => r[1]), q = ks.includes('nl') ? 'nl' : s.strong ? 'two' : ks[0], rec = [];
  if (s.acc) rec.push(`매집은 7일 뒤 100번 중 ${W.p0(W.PAST.A.hit[2])}번 다른 코인들보다 나았어요(값이 실제로 오른 건 ${W.p0(W.PAST.A.real[2])}번).`);
  if (q) rec.push(`${q === 'nl' ? '새로 상장한 코인은' : q === 'two' ? '이렇게 겹친 코인은' : '이 조건에 걸린 코인은'} 3일 뒤 100번 중 ${W.p0(W.recOf(x)[q].hit[1])}번 다른 코인들보다 뒤처졌어요.`);
  return `**${x.c} ${W.kindOf(s)}** · ${W.px(x.px)}\n${[s.acc, ...s.down.map(r => r[0])].filter(Boolean).map(t => `- ${t}`).join('\n')}\n\n지난 기록에서 ${rec.join(' ')} ${link(x.c, '코인 페이지')}`;
}
const notice = n => `[공지](https://feed.bithumb.com/notice/${+n[1]})`;
const coming = x => `**${x.c} 곧 상장**\n- ${W.soonTxt(x)}\n\n${W.soonRec(W.soonOf(x))} ${W.soonTop(W.soonOf(x))} 이름만 같은 다른 코인일 수도 있으니 ${notice(x.so)}를 확인하세요. ${link(x.c, '코인 페이지')}`;
const ending = x => `**${x.c} 빗썸 거래 종료 예고**\n- ${W.endTxt(x)}\n\n${W.endDo(notice(x.en))} ${link(x.c, '코인 페이지')}`;

const on = rows.filter(W.listed).map(x => [x, W.sigs(x, W.optsOf(x))]), big = on.filter(([, s]) => s.acc || s.strong), order = ([, s]) => s.acc ? 0 : 1;
// what is about to happen goes first
const soon = was ? rows.filter(x => x.so && !told.has(x.c + x.so[1])) : [], ends = was ? rows.filter(x => x.en && index.t - x.en[0] < 864e5 && !told.has(x.c + x.en[1])) : [], now = big.filter(([x]) => fresh.has(x.c)).sort((a, b) => order(a) - order(b));
const parts = [...soon.map(coming), ...ends.map(ending), ...now.map(([x, s]) => signal(x, s))], records = soon.length + now.length;   // the end of a coin comes without a record
// how the ones before turned out, once the days they are judged on are over: the latest three. A new listing with a second condition is in the log twice
const days = e => W.SC[e.k][3], over = e => e.t + days(e) * 36e5, moved = v => `${(Math.abs(v) * 100).toFixed(1)}% ${v < 0 ? '내림' : '오름'}`;
const past = score.ev.filter(e => MAILED.includes(e.k) && e['r' + days(e)] && !(e.k === 'two' && e.y?.includes('nl'))).sort((a, b) => over(b) - over(a)).slice(0, 3).map(e => {
  const [coin, others] = e['r' + days(e)], right = (coin - others) * W.SC[e.k][1] > 0;
  return `- ${new Date(e.t).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })} **${e.c}** ${e.k === 'A' ? '매집' : W.downName(e.hi) + ' 강함'}: ${days(e) / 24}일 뒤 ${moved(coin)}, 다른 코인들은 ${moved(others)} (${right ? '맞음' : '틀림'})`;
});
const FACT = '매매 추천이 아니라 판단 재료로 봐 주세요.', END = '오르거나 내린다는 뜻이 아니라 다른 코인들과 견준 기록이에요. ' + FACT;
const REPLY = '이 메일에 답장하면 누구나 볼 수 있는 댓글이 되니 답장은 하지 마세요.';   // GitHub's own footer invites to reply, and this repository is public

fs.mkdirSync(out, { recursive: true });
if (parts.length) fs.writeFileSync(path.join(out, 'new.md'), `${parts.join('\n\n---\n\n')}\n\n---\n\n${records && past.length ? `지난 신호는 이렇게 됐어요.\n${past.join('\n')}\n\n` : ''}${at} 수집에서 새로 떴어요. ${records ? END : FACT} [목록 보기](${site}#signals)\n\n@${owner} 그만 받으려면 이 글을 닫으면(Close issue) 돼요. ${REPLY}\n`);
fs.writeFileSync(path.join(out, 'open.md'), `@${owner} 새 신호가 뜨면 여기에 댓글이 달리고, GitHub이 그 댓글을 메일로 보내 드려요.

- **알려 드리는 것**: 매집, 강함(조건이 둘 이상 겹치거나 새로 상장한 코인), 빗썸이 공지한 곧 상장과 거래 종료. 하나만 걸린 고점과 하락 주의는 하루에도 여러 번 떠서 [목록](${site}#signals)에서만 보여요.
- **언제**: 수집이 끝날 때예요. 한 시간에 한 번쯤이에요.
- **그만 받으려면**: 이 글을 닫으면(Close issue) 되고, 다시 열면(Reopen issue) 다시 와요. ${REPLY}

지금(${at}) 켜져 있는 것: ${big.map(([x, s]) => `**${x.c}** ${W.kindOf(s)}`).join(', ') || '없음'}.

${END}
`);
console.log(`to tell: ${[...soon.map(x => x.c + ' coming'), ...ends.map(x => x.c + ' ending'), ...now.map(([x]) => x.c)].join(', ') || 'nothing new'}`);
