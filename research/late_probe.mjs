// Can the funding of Binance's futures be worked out from its public archive, a day late? The archive has the payments themselves only by the month, but the premium they are made from by the day. Nothing is graded here.
// node research/late_probe.mjs
const LIST = 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision', get = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); return [r.status, await r.text()]; };
const rows = x => [...x.matchAll(/<Contents><Key>([^<]+)<\/Key><LastModified>([^<]+)<\/LastModified>[\s\S]*?<Size>(\d+)<\/Size>/g)].map(m => [m[1].split('/').pop(), m[2], +m[3]]).filter(r => !r[0].endsWith('CHECKSUM')), dirs = x => [...x.matchAll(/<CommonPrefixes><Prefix>([^<]+)<\/Prefix>/g)].map(m => m[1].split('/').at(-2));
{ const [s, x] = await get(`${LIST}?delimiter=/&prefix=data/futures/um/daily/`); console.log('daily:', s, dirs(x).join(' ')); }
{ const [s, x] = await get(`${LIST}?delimiter=/&prefix=data/futures/um/daily/premiumIndexKlines/SHELLUSDT/`); console.log('of SHELL:', s, dirs(x).join(' ')); }
for (const [what, c, iv] of [['premiumIndexKlines', 'SHELLUSDT', '1m'], ['premiumIndexKlines', 'SHELLUSDT', '5m'], ['premiumIndexKlines', 'SHELLUSDT', '1h'], ['premiumIndexKlines', 'BTCUSDT', '5m'], ['klines', 'SHELLUSDT', '1d'], ['metrics', 'SHELLUSDT', '']]) {
  const dir = `data/futures/um/daily/${what}/${c}/${iv ? iv + '/' : ''}`, name = iv ? `${c}-${iv}-` : `${c}-metrics-`, out = []; for (const m of ['2026-11-28', '2026-12-1', '2026-12-2', '2026-12-3', '2027-01-0']) { const [s, x] = await get(`${LIST}?prefix=${encodeURIComponent(dir + name + m)}`); out.push(...(s === 200 ? rows(x) : [[m, s, 0]])); }
  console.log(`\n${what} ${c} ${iv}: ${out.length} files, middle size ${out.map(r => r[2]).sort((a, b) => a - b)[out.length >> 1]} bytes\n   ${out.filter((_, k) => k % 3 === 0 || k > out.length - 4).map(r => `${r[0].match(/\d{4}-\d\d-\d\d/)?.[0]} came ${r[1].slice(0, 16)}`).join(', ')}`);
}
