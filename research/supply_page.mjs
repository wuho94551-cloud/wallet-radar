// Does the page find how many coins are in circulation? Takes supplyOf and supplyFacts out of the page itself and asks Coin Metrics and Hyperliquid for real,
// once for every coin on the site's list. Nothing is graded here. Usage: supply_page.mjs <index.html>
import fs from 'node:fs';
const H=fs.readFileSync(process.argv[2],'utf8'),from=H.indexOf("const CMX='"),to=H.indexOf("// the card on a coin's page");if(from<0||to<from)throw new Error('the page has no supply part');
const fetchT=(u,o={},ms=15000)=>fetch(u,{...o,signal:AbortSignal.timeout(ms)}),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const {supplyOf,upct,utcDay}=new Function('fetchT','qty',H.slice(from,to)+';return {supplyOf,upct,utcDay}')(fetchT,String);
const idx=await(await fetchT('https://raw.githubusercontent.com/wuho94551-cloud/wallet-radar/data/index.json')).json(),coins=idx.coins.map(x=>x.c).filter(c=>!c.includes(':')),DAY=864e5,now=Date.now();
const none=[],lines=[],days={},ms=[],odd=[],keep=[];
for(const c of coins){
  const k=/^k[A-Z]/.test(c),day=await fetchT('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'candleSnapshot',req:{coin:c,interval:'1d',startTime:now-90*DAY,endTime:now}})}).then(r=>r.json()).catch(()=>[]);
  const P=new Map(day.map(x=>[x.t+DAY,+x.c/(k?1e3:1)])),t0=Date.now(),s=await supplyOf(k?c.slice(1):c,t=>P.get(t));ms.push(Date.now()-t0);
  if(!s)none.push(c+(day.length<5?' (no candles)':''));
  else{const j=s.jumps.at(-1),d=new Date(s.day).toISOString().slice(0,10);days[d]=(days[d]||0)+1;
    // a number that falls is no unlock: coins burned, or counted in another way from that day on
    const ch=s.v.slice(1).map(([t,x],i)=>[t,x/s.v[i][1]-1]).filter(x=>Math.abs(x[1])>=.02);if(ch.some(x=>x[1]<=-.02)||Math.abs(s.d90)>=.2)odd.push(`${c}: ${(s.v[0][1]/1e6).toFixed(1)}M > ${(s.now/1e6).toFixed(1)}M | `+ch.map(x=>`${new Date(x[0]).toISOString().slice(5,10)} ${upct(x[1])}`).join(', '));
    keep.push([c,s.v[0][0]/DAY,...s.v.map(x=>+x[1].toPrecision(6))]);
    lines.push([c,'30d '+(s.d30==null?'-':upct(s.d30)),'90d '+(s.d90==null?'-':upct(s.d90)),j?`last ${utcDay(j[0])} ${upct(j[1])}`:'no jump',s.due?`due ${utcDay(s.due[0])} ${upct(s.due[1])}`:''].join(' | '))}
  await sleep(650);
}
console.log(lines.join('\n'));
console.log(`\n${coins.length} coins, ${lines.length} found, none for ${none.length}: ${none.join(' ')}\nnewest day in the record: ${Object.entries(days).sort().map(x=>x.join(' ×')).join(', ')}\na request took ${ms.sort((a,b)=>a-b)[ms.length>>1]} ms, the slowest ${ms.at(-1)} ms`);
console.log('\nfell by 2% or more in a day, or changed by a fifth in 90 days:\n'+odd.join('\n'));
if(process.env.DUMP){const b=(await import('node:zlib')).gzipSync(JSON.stringify(keep)).toString('base64');console.log('DATA\n'+b.match(/.{1,4000}/g).join('\n')+'\nEND')}
