// Builds one hourly table of Binance USDT perpetuals from the public archive (data.binance.vision), for research/backtest.mjs.
// node research/fetch.mjs <out.bin>
//
// Each month keeps the coins that traded most in the month before, delisted ones included, so the list is what could be
// seen at that time and not today's survivors. Row i of a series is the state at T0 + i hours: px is the close of the hour
// that just ended, open interest and ratios are the reading at that moment, fund is the last rate that was paid (per year).
// A month's file of prices comes out days after its end. DAILY=2026-12 reads the files of that month's days instead, and END=2026-12-31 stops before that day.
import fs from 'node:fs';
import zlib from 'node:zlib';

const BASE = process.env.BASE || 'https://data.binance.vision/', LIST = process.env.LIST || 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision';
const FROM = process.env.FROM || '2022-10', TO = process.env.TO || '2026-11', TOP = +(process.env.TOP || 80), POOL = +(process.env.POOL || 80);
const DAILY = (process.env.DAILY || '').split(',').filter(Boolean), OUT = process.argv[2] || 'hist.bin', H = 36e5, UM = 'data/futures/um/';
// not coins: stocks, commodities, FX and indices (from exchangeInfo, 2026-12-23), plus stablecoins and gold tokens
const SKIP = new Set(('DEFI,BTCDOM,ALL,FOOTBALL,BLUEBIRD,USDC,FDUSD,TUSD,USDE,USD1,USDP,BUSD,EUR,PAXG,XAUT,' +
  'XAU,XAG,XPT,XPD,COPPER,CL,BZ,NATGAS,TSLA,INTC,HOOD,MSTR,AMZN,CRCL,COIN,PLTR,EWY,EWJ,PAYP,META,NVDA,GOOGL,QQQ,SPY,AAPL,TSM,MU,SNDK,MSFT,AVGO,BABA,AMD,QCOM,USAR,LITE,ORCL,DIS,UBER,CSCO,HD,SOXL,MRVL,CRWV,WMT,JPM,V,BRKB,FLNC,DRAM,RKLB,CBRS,SPCX,NBIS,WDC,ARM,BE,COHR,QNTX,LLY,NVO,BBX,NOK,EWT,ASTS,DELL,IBM,NOW,CRM,IREN,ONDS,BX,HPE,AMAT,CRWD,CRDO,AAOI,IWM,AXTI,NFLX,COST,URNM,HIMS,EBAY,ZM,DKNG,RIVN,GME,XLE,EWZ,BMNR,UVXY,ADBE,GLW,STXX,ASML,LRCX,KLAC,ALAB,SMCI,CIEN,KORU,SONY,MVLL,TQQQ,SQQQ,STRC,CAT,TXN,FLEX,TER,TTWO,KSTR,BSP,BOT,WEN,INTW,SNXX,XBI,BNC,FWDI,GEV,VRT,SNOW,APP,SKHY,MUU,SOXS,TZA,SHAZ,SOFI,PANW,PENG,TMF,TBT,BITO,PYPL,GS,SMH,KO,RDDT,GDX,NET,VST,SHOP,LYTE,SKUU,SKDD,RAM,DJT,MRNA,TEM,MRK,IONQ,MARA,PDD,NVDL,TSLL,DDOG,TEAM,MDB,ZS,GTLB,GPRO,PATH,AMC,CYPH,ANET,HUT,APLD,AGPU,OKLO,TWST,CVNA,RUM,XOM,CRML,BWET,ACN,MP,SECZ,UNH,NKE,USDEX,VKTX,MCD,AKAM,ZCSH,MSTU,SNPS,RDW,CEG,BAC,IBKR,MDT,EIDO,EQT,STM,ABBV,EWZS,SMR,OXY,AMGN,PFE,MELI,NU,FRHC,ANT,SOXX,IGV,ARTY,IBIT,CCJ,ETN,JNJ,AMDL,NIO,DAMD,NVDU,ANDD,ANUU,RBLX,FTNT,IVV,' +
  'OPENAI,ANTHROPIC,MOONSHOT,OURA,SKHYNIX,SAMSUNG,HYUNDAI,SAMSUNGEM,HANMI,LGELECTRONICS,NAVER,KODEX200,MINIMAX,ZHIPU,HK0700,HK1810,TENCENT,POPMART,GIGADEV,KUAISHOU,MEITUAN,CSOPSKHYNIX2L,CSOPSAMSUNG2L,ZHONGJI,HK0625,BYD,HK0992,XIAOMI,HK1888,JD,CXMT,UNITREE,USDBRL,MEDIATEK,FOXCONN,ASE,TSMC').split(',').map(s => s + 'USDT'));

const months = []; for (let [y, m] = FROM.split('-').map(Number); `${y}-${String(m).padStart(2, '0')}` <= TO; m === 12 ? (y++, m = 1) : m++) months.push(`${y}-${String(m).padStart(2, '0')}`);
const mStart = months.map(s => Date.parse(s + '-01T00:00Z')), T0 = mStart[0], [ly, lm] = TO.split('-').map(Number), T1 = process.env.END ? Date.parse(process.env.END + 'T00:00Z') : Date.UTC(ly, lm, 1), N = (T1 - T0) / H + 1;
mStart.push(T1);
const idx = t => Math.round((t - T0) / H), nan = () => new Float32Array(N).fill(NaN);

let reqs = 0, bytes = 0, missing = 0;
async function get(url, tries = 5) {
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60000) }); reqs++;
      if (r.status === 404) { missing++; await r.arrayBuffer(); return null; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = Buffer.from(await r.arrayBuffer()); bytes += b.length; return b;
    } catch (e) { if (k >= tries - 1) throw new Error(`${url}: ${e.message}`); await new Promise(f => setTimeout(f, 500 * 2 ** k)); }
  }
}
function unzip(b) {
  let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--;
  const cd = b.readUInt32LE(e + 16), size = b.readUInt32LE(cd + 20), p = 30 + b.readUInt16LE(26) + b.readUInt16LE(28), raw = b.subarray(p, p + size);
  return (b.readUInt16LE(8) ? zlib.inflateRawSync(raw) : raw).toString('latin1');
}
async function pool(jobs, name) {
  const t = Date.now(), n = jobs.length; let i = 0, err = 0;
  await Promise.all(Array.from({ length: Math.min(POOL, n) }, async () => { while (i < n) { const j = jobs[i++]; try { await j(); } catch (e) { if (++err <= 5) console.log('failed', e.message); } } }));
  console.log(`${name}: ${n} files, ${err} failed, ${((Date.now() - t) / 1000).toFixed(0)} s, ${(bytes / 1e6).toFixed(0)} MB so far`);
  if (err > n * .002) throw new Error(name + ': too many failures');
}
async function ls(prefix, tag) {
  const out = []; let marker = '';
  for (;;) {
    const x = (await get(`${LIST}?delimiter=/&prefix=${encodeURIComponent(prefix)}${marker ? '&marker=' + encodeURIComponent(marker) : ''}`)).toString();
    const got = [...x.matchAll(tag === 'dir' ? /<CommonPrefixes><Prefix>([^<]+)<\/Prefix>/g : /<Key>([^<]+)<\/Key>/g)].map(m => m[1]); out.push(...got);
    if (!/<IsTruncated>true/.test(x)) return out;
    marker = x.match(/<NextMarker>([^<]+)</)?.[1] || got.at(-1); if (!marker) return out;
  }
}

/* prices and volume of every coin */
const all = (await ls(UM + 'monthly/klines/', 'dir')).map(p => p.split('/').at(-2)).filter(s => /^[^_]+USDT$/.test(s) && !SKIP.has(s));
console.log(`${all.length} coins ever listed, ${months.length} months, ${N} hours`);
const C = {}, files = [];
await pool(all.map(s => async () => { for (const k of await ls(`${UM}monthly/klines/${s}/1h/`)) { const m = k.match(/-1h-(\d{4}-\d{2})\.zip$/)?.[1]; if (m && m >= FROM && m <= TO && !DAILY.includes(m)) files.push([s, k]); } for (const m of DAILY) for (const k of await ls(`${UM}daily/klines/${s}/1h/${s}-1h-${m}-`)) if (k.endsWith('.zip')) files.push([s, k]); }), 'price lists');
await pool(files.map(([s, k]) => async () => {
  const b = await get(BASE + k); if (!b) return;
  const c = C[s] ??= { px: nan(), hi: nan(), lo: nan(), qv: nan(), tb: nan() };
  for (const l of unzip(b).split('\n')) {
    if (!(l.charCodeAt(0) >= 48 && l.charCodeAt(0) <= 57)) continue;
    const v = l.split(','); let t = +v[0]; if (t > 1e14) t /= 1000;
    const i = idx(t) + 1; if (i < 0 || i >= N) continue;   // the hour that opened at t is known one hour later
    c.px[i] = +v[4]; c.hi[i] = +v[2]; c.lo[i] = +v[3]; c.qv[i] = +v[7]; c.tb[i] = +v[10];
  }
}), 'prices');

/* the list of each month: most traded in the month before, with at least 30 days of prices */
const uni = [[]], need = {};
for (let m = 1; m < months.length; m++) {
  const a = idx(mStart[m - 1]) + 1, b = idx(mStart[m]), v = [];
  for (const s in C) { const c = C[s]; let q = 0, n = 0; for (let i = a; i <= b; i++) if (c.qv[i] >= 0) { q += c.qv[i]; n++; } if (n >= (b - a) * .95 && c.px[b] > 0) v.push([q, s]); }
  v.sort((x, y) => y[0] - x[0]); uni.push(v.slice(0, TOP).map(x => x[1]));
  for (const [, s] of v.slice(0, TOP)) (need[s] ??= new Set()).add(m).add(m - 1);
}
console.log(`listed at some point: ${Object.keys(need).length} coins, ${uni.at(-1).length} in the last month: ${uni.at(-1).slice(0, 40).join(' ')}`);
for (const s in C) if (!need[s]) delete C[s];

/* open interest and long/short ratios (5-minute files, one a day), and funding */
const jobs = [];
for (const s in need) {
  Object.assign(C[s], { oi: nan(), gl: nan(), tp: nan(), ta: nan(), fund: nan() });
  for (const m of need[s]) {
    for (let t = mStart[m]; t < mStart[m + 1]; t += 864e5) { const d = new Date(t).toISOString().slice(0, 10); jobs.push(async () => {
      const b = await get(`${BASE}${UM}daily/metrics/${s}/${s}-metrics-${d}.zip`); if (!b) return;
      const c = C[s], best = c.off ??= new Float32Array(N).fill(1e9), share = r => r > 0 ? r / (1 + r) : NaN;   // the reading closest to the hour. Midnight is in the files of two days, so what is there already counts too
      for (const l of unzip(b).split('\n')) {
        const mm = l.slice(14, 16); if (mm !== '00' && mm !== '05' && mm !== '10' && mm !== '50' && mm !== '55') continue;
        const v = l.split(','), ms = Date.parse(v[0].replace(' ', 'T') + 'Z'), i = idx(ms), off = Math.abs(ms - T0 - i * H);
        if (!(i >= 0 && i < N) || off >= best[i] || !(+v[2] > 0)) continue;
        best[i] = off; c.oi[i] = +v[2]; c.tp[i] = share(+v[5]); c.ta[i] = share(+v[4]); c.gl[i] = share(+v[6]);
      }
    }); }
    jobs.push(async () => {
      const b = await get(`${BASE}${UM}monthly/fundingRate/${s}/${s}-fundingRate-${months[m]}.zip`); if (!b) return;
      for (const l of unzip(b).split('\n')) { const v = l.split(','); if (!(+v[0] > 1e12)) continue; const i = idx(+v[0]); if (i >= 0 && i < N) C[s].fund[i] = +v[2] * 8760 / (+v[1] || 8); }
    });
  }
}
await pool(jobs, 'open interest, ratios, funding');
for (const s in C) { const f = C[s].fund; let last = NaN, at = -99; for (let i = 0; i < N; i++) { if (f[i] === f[i]) { last = f[i]; at = i; } else if (i - at <= 9) f[i] = last; } }   // carried until the next payment

const syms = Object.keys(C).sort(), F = ['px', 'hi', 'lo', 'qv', 'tb', 'oi', 'gl', 'tp', 'ta', 'fund'], w = fs.openSync(OUT, 'w');
const head = Buffer.from(JSON.stringify({ T0, N, months, mStart, syms, F, uni: uni.map(u => u.map(s => syms.indexOf(s))) })), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
fs.writeSync(w, len); fs.writeSync(w, head); for (const s of syms) for (const f of F) fs.writeSync(w, Buffer.from(C[s][f].buffer));
fs.closeSync(w); console.log(`wrote ${syms.length} coins x ${F.length} series x ${N} hours, ${(fs.statSync(OUT).size / 1e6).toFixed(0)} MB; ${reqs} requests, ${missing} missing files`);
