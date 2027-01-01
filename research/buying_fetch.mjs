// Collects what the most profitable Hyperliquid wallets held, day by day, in one past year, for the question in buying_year.mjs: does 매집 hold in a year on which nothing was chosen?
//   YEAR=2025 node research/buying_fetch.mjs pick <cand.json>
//   YEAR=2025 node research/buying_fetch.mjs prices <prices.json.gz>
//   YEAR=2025 node research/buying_fetch.mjs positions <cand.json> <shard> <shards> <pos.jsonl.gz>
// The same as wallets_fetch.mjs (see there how past positions are rebuilt from funding payments and why wallets are picked by what was known then), with these differences:
// - another year, and coins only
// - only wallets that could have been in the site's own group (the 300 with the largest profit since they began) in one of its months
// - who could have been in it is asked of more wallets: the further back, the more of them have lost their profit since, and leaving those out would make the group look better than it was.
//   A wallet counts as a candidate from $50M ever traded (it was $200M). The log says how many of those that fit would have been missed with the old bar
import fs from 'node:fs';
import zlib from 'node:zlib';

const HL = process.env.HL || 'https://api.hyperliquid.xyz/info', STATS = process.env.STATS || 'https://stats-data.hyperliquid.xyz/Mainnet', DAY = 864e5, YEAR = +process.env.YEAR;
const FROM = Date.UTC(YEAR - 1, 9, 1), TO = Date.UTC(YEAR + 1, 0, 1);                    // positions, 90 days of run-up included
const MONTHS = Array.from({ length: 12 }, (_, i) => Date.UTC(YEAR, i, 1));         // when groups are picked
const [, , what, ...arg] = process.argv, LIMIT = +(process.env.LIMIT || 1e9);

const sleep = ms => new Promise(r => setTimeout(r, ms));
// 1200 weight a minute per address is the limit; this stays under 1000
const used = []; let sum = 0;
async function spend(w) {
  for (;;) {
    const t = Date.now();
    while (used.length && t - used[0][0] > 60000) sum -= used.shift()[1];
    if (sum + w <= 1000) { used.push([t, w]); sum += w; return; }
    await sleep(Math.max(100, 60050 - (t - used[0][0])));
  }
}
async function getJSON(url, opt = {}, ms = 30000) {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(ms) });
  if (!r.ok) { const e = new Error(url + ' ' + r.status); e.status = r.status; throw e; }
  return r.json();
}
let busy = 0;
async function info(body, w) {
  for (let i = 0; ; i++) {
    await spend(w);
    try { return await getJSON(HL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch (e) { if (e.status === 429) busy++; if (i >= 6) throw e; await sleep((e.status === 429 ? 8000 : 2000) * (i + 1)); }
  }
}
async function pool(items, n, fn) {
  let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
}

if (what === 'pick') {
  const [lb, vaults] = await Promise.all([getJSON(STATS + '/leaderboard', {}, 120000), getJSON(STATS + '/vaults', {}, 120000)]), skip = new Set();
  for (const v of vaults) { const s = v.summary || {}; if (s.vaultAddress) skip.add(s.vaultAddress.toLowerCase()); for (const c of s.relationship?.data?.childAddresses || []) skip.add(c.toLowerCase()); }
  const rows = lb.leaderboardRows.map(x => { const w = Object.fromEntries(x.windowPerformances); return [x.ethAddress.toLowerCase(), +w.allTime.pnl, +w.allTime.vlm]; }).filter(x => !skip.has(x[0]));
  // whoever might have had a profit of $1M at some point: they still do, or they traded enough to have lost it. 1 behind those that the old bar leaves out
  const cand = rows.filter(([, pnl, vlm]) => vlm > 0 && (pnl >= 1e6 || pnl <= -5e5 || vlm >= 5e7)).map(([a, pnl, vlm]) => [a, pnl >= 1e6 || pnl <= -5e5 || vlm >= 2e8 ? 0 : 1]).sort();
  fs.writeFileSync(arg[0], JSON.stringify(cand));
  console.log(`leaderboard ${rows.length} wallets without ${skip.size} vaults, ${cand.length} candidates, ${cand.filter(x => x[1]).length} of them below the old bar`);
}

if (what === 'prices') {
  const out = {};
  for (const dex of ['']) {
    const meta = await info(dex ? { type: 'meta', dex } : { type: 'meta' }, 20);
    await pool(meta.universe, 6, async u => {
      const v = await info({ type: 'candleSnapshot', req: { coin: u.name, interval: '1d', startTime: Date.UTC(YEAR - 1, 6, 1), endTime: Date.UTC(YEAR + 1, 0, 12) - 1 } }, 30).catch(e => (console.log('no candles', u.name, e.message), []));
      if (v.length) out[u.name] = { gone: u.isDelisted ? 1 : 0, r: v.map(k => [k.t / DAY, +k.o, +k.h, +k.l, +k.c, Math.round(+k.v * +k.c)]) };   // day, open, high, low, close, dollars traded
    });
  }
  fs.writeFileSync(arg[0], zlib.gzipSync(JSON.stringify(out)));
  const v = Object.values(out); console.log(`${v.length} markets, ${v.filter(x => x.gone).length} of them delisted, ${v.reduce((a, x) => a + x.r.length, 0)} days`);
}

if (what === 'positions') {
  const [file, shard, shards, dst] = arg, list = JSON.parse(fs.readFileSync(file)).filter((_, i) => i % +shards === +shard).slice(0, LIMIT);
  const at = (h, t) => { let v = null; for (const [x, y] of h) { if (x > t) break; v = y; } return v; };
  const num = h => (h || []).map(([t, v]) => [t, +v]);
  // could this wallet have been in the group in any month?
  const fits = (pnl, av) => MONTHS.some(T => { const p = at(pnl, T), a = at(av, T); return p != null && a != null && a >= 1e5 && p >= 1e6; });
  const t0 = Date.now(), n = { seen: 0, fit: 0, below: 0, mm: 0, failed: 0, rec: 0, pages: 0 }; let buf = [];
  const flush = () => { if (buf.length) fs.appendFileSync(dst, zlib.gzipSync(buf.join('\n') + '\n')); buf = []; };
  fs.writeFileSync(dst, '');
  await pool(list, 10, async ([a, below]) => {
    try {
      const pf = Object.fromEntries(await info({ type: 'portfolio', user: a }, 20)), pnl = num(pf.allTime?.pnlHistory), av = num(pf.allTime?.accountValueHistory), pp = num(pf.perpAllTime?.pnlHistory);
      if (fits(pnl, av)) {
        n.fit++; n.below += below;
        const got = new Map(); let from = FROM, mm = 0;
        for (;;) {
          const r = await info({ type: 'userFunding', user: a, startTime: from, endTime: TO - 1 }, 45); n.pages++;
          for (const x of r) got.set(x.time + '|' + x.delta.coin, x);
          if (r.length < 500) break;
          const last = r.at(-1).time;
          if (last - r[0].time < 500 / 45 * DAY || last === from) { mm = 1; break; }   // more than 45 coins at once: market making, which the site leaves out too
          from = last;   // the page may have ended in the middle of that day
        }
        const day = {}, coins = [], id = {};
        for (const x of got.values()) { const d = Math.floor(x.time / DAY), c = x.delta.coin, m = x.delta.nSamples ?? 1, k = d + '|' + (id[c] ??= coins.push(c) - 1), y = day[k] ??= [d, id[c], 0, 0]; y[2] += +x.delta.szi * m; y[3] += m; }
        const rows = Object.values(day).sort((x, y) => x[0] - y[0] || x[1] - y[1]); n.rec += rows.length; n.mm += mm;
        buf.push(JSON.stringify({ a, below, mm, coins, av: av.map(([t, v], i) => [Math.round(t / 36e5), Math.round(v), Math.round(pnl[i]?.[1] ?? 0)]), pp: pp.map(([t, v]) => [Math.round(t / 36e5), Math.round(v)]), rows: rows.map(([d, c, q, m]) => [d, c, +(q / 24).toPrecision(7), m]) }));
      }
    } catch (e) { if (++n.failed <= 5) console.log('failed', a, e.message); }
    if (++n.seen % 100 === 0) { flush(); console.log(`${n.seen}/${list.length} wallets, ${n.fit} could have been in the group (${n.below} below the old bar), ${n.mm} market makers, ${n.rec} records, ${n.pages} pages, ${n.failed} failed, ${busy} times too fast, ${((Date.now() - t0) / 6e4).toFixed(1)} min`); }
  });
  flush();
  console.log(`done: ${JSON.stringify(n)} in ${((Date.now() - t0) / 6e4).toFixed(1)} min, ${(fs.statSync(dst).size / 1e6).toFixed(1)} MB`);
  if (n.failed > list.length * .01) process.exit(1);
}
