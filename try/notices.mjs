// What Bithumb's last 20 notices look like: category, title, when. Is the end of trading announced there the way a start is? One request
const r = await fetch('https://api.bithumb.com/v1/notices?count=20'), t = await r.text(); console.log(r.status, t.length);
const a = JSON.parse(t), n = {}; for (const x of a) for (const c of x.categories || ['-']) n[c] = (n[c] || 0) + 1;
console.log(JSON.stringify(n)); console.log(Object.keys(a[0]).join(' ')); for (const x of a) console.log([(x.categories || []).join('/'), x.title, x.published_at, x.modified_at ?? '', x.pc_url].join(' | '));
// and the marks on coins that may be taken off
const m = await (await fetch('https://api.bithumb.com/v1/market/all?isDetails=true')).json(), w = m.filter(x => x.market_warning && x.market_warning !== 'NONE'); console.log('markets', m.length, 'keys', Object.keys(m[0]).join(' ')); console.log('warnings', w.map(x => x.market + ' ' + x.market_warning).join(', '));
