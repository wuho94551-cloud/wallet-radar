// A notice of Bithumb about an end of trading: does its page say when, and does it answer a plain program? First what the site lets programs read, then one notice. Three requests, no tricks: a refusal is the answer
const get = async u => { const r = await fetch(u), t = await r.text(); console.log(r.status, r.headers.get('content-type'), r.headers.get('server'), t.length, r.url); return [r.status, t]; };
const [rs, robots] = await get('https://feed.bithumb.com/robots.txt'); console.log(rs === 200 ? robots.slice(0, 900) : '-');
const [s, html] = await get('https://feed.bithumb.com/notice/1656396'); if (s !== 200) { console.log(html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 400)); process.exit(0); }
const text = html.replace(/<script(?![^>]*json)[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]*>/g, '\n').replace(/&nbsp;/g, ' ').replace(/\n\s*\n+/g, '\n');
console.log('text', text.length); const L = text.split('\n').map(x => x.trim()).filter(Boolean); L.forEach((l, i) => { if (/일시|종료|출금|거래지원/.test(l) && l.length < 3000) console.log(i, l.slice(0, 260)); });
