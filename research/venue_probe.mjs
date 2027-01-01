// How far back do other futures exchanges give funding, daily candles and open interest, and how quickly may they be asked? Asked once from one of GitHub's machines, which is where the collector runs. Nothing is graded here.
// node research/venue_probe.mjs
// Why: the signals on coins that are not on Hyperliquid work better (research/results/42 and 44), but 38 of the 97 such coins a day have no price the collector can read, and none has funding. Binance's own futures turn GitHub's machines away and are not asked.
const H = 36e5, D = 24 * H, day = t => new Date(t).toISOString().slice(0, 10), sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url) { const s = Date.now(); try { const r = await fetch(url, { signal: AbortSignal.timeout(30000) }), x = await r.text(); let j = null; try { j = JSON.parse(x); } catch {} return { s: r.status, j, x, ms: Date.now() - s, h: Object.fromEntries([...r.headers].filter(([k]) => /limit|remain|reset|retry/i.test(k))) }; } catch (e) { return { s: 0, j: null, x: String(e.message || e), ms: Date.now() - s, h: {} }; } }
const list = (v, r) => ({ Gate: r.j, KuCoin: r.j?.data, Bitget: r.j?.data, OKX: r.j?.data, MEXC: r.j?.data?.resultList }[v]);
const V = {
  Gate: {
    fund: (c, a, b) => `https://api.gateio.ws/api/v4/futures/usdt/funding_rate?contract=${c}_USDT&limit=1000&from=${a / 1e3 | 0}&to=${b / 1e3 | 0}`, t: x => x.t * 1e3, r: x => +x.r,
    day: (c, a, b) => `https://api.gateio.ws/api/v4/futures/usdt/candlesticks?contract=${c}_USDT&interval=1d&from=${a / 1e3 | 0}&to=${b / 1e3 | 0}`,
    oi: (c, a) => `https://api.gateio.ws/api/v4/futures/usdt/contract_stats?contract=${c}_USDT&interval=1d&limit=100&from=${a / 1e3 | 0}`,
    now: 'https://api.gateio.ws/api/v4/futures/usdt/tickers', meta: 'https://api.gateio.ws/api/v4/futures/usdt/contracts' },
  KuCoin: {
    fund: (c, a, b) => `https://api-futures.kucoin.com/api/v1/contract/funding-rates?symbol=${c === 'BTC' ? 'XBT' : c}USDTM&from=${a}&to=${b}`, t: x => x.timepoint, r: x => +x.fundingRate,
    day: (c, a, b) => `https://api-futures.kucoin.com/api/v1/kline/query?symbol=${c === 'BTC' ? 'XBT' : c}USDTM&granularity=1440&from=${a}&to=${b}`,
    now: 'https://api-futures.kucoin.com/api/v1/contracts/active' },
  Bitget: {
    fund: c => `https://api.bitget.com/api/v2/mix/market/history-fund-rate?symbol=${c}USDT&productType=usdt-futures&pageSize=100&pageNo=4`, t: x => +x.fundingTime, r: x => +x.fundingRate,
    day: (c, a, b) => `https://api.bitget.com/api/v2/mix/market/history-candles?symbol=${c}USDT&productType=usdt-futures&granularity=1Dutc&startTime=${a}&endTime=${b}&limit=200`,
    now: 'https://api.bitget.com/api/v2/mix/market/tickers?productType=USDT-FUTURES' },
  OKX: {
    fund: (c, a, b) => `https://www.okx.com/api/v5/public/funding-rate-history?instId=${c}-USDT-SWAP&limit=400&after=${b}`, t: x => +x.fundingTime, r: x => +x.fundingRate,
    now: 'https://www.okx.com/api/v5/market/tickers?instType=SWAP' },
};
for (const [v, X] of Object.entries(V)) {
  console.log(`\n== ${v}`);
  const now = await get(X.now), rows = list(v, now); console.log(`all of them at once: HTTP ${now.s}, ${Array.isArray(rows) ? rows.length : 0} rows, ${now.ms} ms, ${JSON.stringify(now.h)}\n   one row: ${JSON.stringify(Array.isArray(rows) ? rows.find(x => /SHELL|XBT|BTC/.test(JSON.stringify(x))) ?? rows[0] : now.x).slice(0, 1300)}`);
  if (X.meta) { const m = await get(X.meta), r = list(v, m); console.log(`contracts: HTTP ${m.s}, ${Array.isArray(r) ? r.length : 0} rows, ${JSON.stringify(m.h)}\n   one row: ${JSON.stringify(Array.isArray(r) ? r[0] : m.x).slice(0, 1300)}`); }
  for (const c of ['BTC', 'SHELL', 'ACH']) for (const from of ['2022-12-01', '2024-02-01', '2025-06-01', '2026-10-01']) {
    const a = Date.parse(from), b = a + 60 * D, out = [];
    for (const what of ['fund', 'day', 'oi']) if (X[what]) { const r = await get(X[what](c, a, b)), l = list(v, r); out.push(`${what} HTTP ${r.s} ${Array.isArray(l) ? l.length + ' rows' + (l.length ? what === 'fund' ? ` ${day(Math.min(...l.map(X.t)))} to ${day(Math.max(...l.map(X.t)))}` : ' ' + JSON.stringify(l[0]).slice(0, 150) : '') : r.x.slice(0, 90).replace(/\s+/g, ' ')}`); await sleep(250); }
    console.log(`${c} 60 days from ${from}: ${out.join(' | ')}`);
  }
}
