// What does DefiLlama know about the coins exchanges hold: which exchanges, which coins, how far back, how often, how large is the answer? Only looks at what is there.
const get = async u => { const t = Date.now(); try { const r = await fetch(u, { signal: AbortSignal.timeout(120000) }), x = await r.text(); let j = null; try { j = JSON.parse(x); } catch {} return { ms: Date.now() - t, mb: x.length / 1e6, s: r.status, j, h: r.headers, x: x.slice(0, 120) }; } catch (e) { return { ms: Date.now() - t, e: e.message.slice(0, 80) }; } };
const day = s => new Date(s * 1000).toISOString().slice(0, 16);
const list = await get('https://api.llama.fi/protocols'), cex = (list.j || []).filter(p => p.category === 'CEX').sort((a, b) => (b.tvl || 0) - (a.tvl || 0));
console.log(`protocols: ${list.s} ${list.mb?.toFixed(1)} MB ${list.ms} ms, cors ${list.h?.get('access-control-allow-origin')} | exchanges ${cex.length}`);
for (const p of cex.slice(0, 40)) console.log(`  ${p.slug} ${((p.tvl || 0) / 1e9).toFixed(2)}B listed ${p.listedAt ? day(p.listedAt) : '-'} chains ${(p.chains || []).length}`);
for (const p of cex.slice(0, 14)) {
  const r = await get('https://api.llama.fi/protocol/' + p.slug); if (!r.j) { console.log(`== ${p.slug}: ${r.s ?? ''} ${r.e ?? r.x}`); continue; }
  const T = r.j.tokens || [], U = r.j.tokensInUsd || [], C = r.j.chainTvls || {}; console.log(`== ${p.slug}: ${r.mb.toFixed(1)} MB ${r.ms} ms, cors ${r.h.get('access-control-allow-origin')} | days ${T.length} from ${T[0] ? day(T[0].date) : '-'} to ${T.at(-1) ? day(T.at(-1).date) : '-'} | coins first ${Object.keys(T[0]?.tokens || {}).length} last ${Object.keys(T.at(-1)?.tokens || {}).length} | chains ${Object.entries(C).map(([k, v]) => k + ' ' + (v.tokens?.length || 0)).join(', ').slice(0, 260)}`);
  const last = T.at(-2)?.tokens || {}, usd = U.at(-2)?.tokensInUsd || U.at(-2)?.tokens || {}; console.log('   largest: ' + Object.entries(usd).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${k} ${(v / 1e6).toFixed(1)}M (${(+last[k]).toPrecision(5)})`).join(', '));
  let gaps = 0, big = 0; for (let i = 1; i < T.length; i++) { const g = (T[i].date - T[i - 1].date) / 86400; if (g > 1.5) gaps++; big = Math.max(big, g); } console.log(`   missing days: ${gaps} gaps, the longest ${big.toFixed(1)} days`);
  for (const k of ['LINK', 'PEPE', 'YGG', 'ENA', 'ONDO']) { const s = T.slice(-15).map(x => x.tokens?.[k]); if (s.some(v => v != null)) console.log(`   ${k}: ` + s.map(v => v == null ? '-' : (+v).toPrecision(5)).join(' ')); }
}
