// A few coins' daily counts until the end of November, to try the page's new part on (the page asks for the same, for the days up to today)
import zlib from 'node:zlib';
const CM = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?metrics=CapMrktEstUSD,PriceUSD&frequency=1d&start_time=2026-05-13&end_time=2026-11-30&page_size=10000&ignore_unsupported_errors=true&ignore_forbidden_errors=true&assets=';
const o = []; for (const a of ['btc,arb,apt,sui,strk', 'ygg,shell,hype,pepe,lit', 'lit_lighter,tao_bittensor,sol,ena,tia', 'zro,eigen,w,pengu,op']) { const r = await (await fetch(CM + a)).json(); for (const d of r.data) o.push([d.asset, d.time.slice(0, 10), +(+d.CapMrktEstUSD).toPrecision(12), +(+d.PriceUSD).toPrecision(10)]); await new Promise(f => setTimeout(f, 700)); }
console.log('FIXTURE'); console.log(zlib.gzipSync(JSON.stringify(o)).toString('base64').match(/.{1,400}/g).join('\n')); console.log('END');
