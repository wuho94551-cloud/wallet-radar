# The funding, open interest and price of three days ago that the collector wrote for the coins that are not on Hyperliquid, worked out once more from the archive, and against the funding that was really paid (the month's file).
# Usage: late.py <data dir> <month whose file of payments is out>
import csv, io, json, sys, time, urllib.request, urllib.error, zipfile
from concurrent.futures import ThreadPoolExecutor
D, MONTH = sys.argv[1], sys.argv[2]
ix, BASE, H = json.load(open(D + '/index.json')), 'https://data.binance.vision/data/futures/um/', 3600_000
def get(path):
    for k in range(4):
        try:
            with urllib.request.urlopen(BASE + path, timeout=30) as r: z = zipfile.ZipFile(io.BytesIO(r.read())); return list(csv.reader(io.TextIOWrapper(z.open(z.namelist()[0]), 'utf-8')))
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
        except Exception: pass
        time.sleep(2 * (k + 1))
    raise SystemExit('no answer: ' + path)
day = lambda t: time.strftime('%Y-%m-%d', time.gmtime(t / 1000))
sym = lambda c: ('1000' + c[1:] if c[0] == 'k' and c[1:2].isupper() else c) + 'USDT'
def one(x):
    s, d3, r = sym(x['c']), x.get('d3'), {'c': x['c']}
    end = d3['t'] if d3 else ix['t'] // (24 * H) * 24 * H
    prem = {}
    for k in (3, 2, 1):
        for l in get(f'daily/premiumIndexKlines/{s}/1m/{s}-1m-{day(end - k * 24 * H)}.zip') or []:
            if l[0].isdigit(): prem[int(l[0])] = (float(l[1]) + float(l[4])) / 2
    r['minutes'] = len(prem); rates = []
    for p in range(18):
        t1 = end - p * 4 * H; w = [(i + 1, prem.get(t1 - 4 * H + i * 60000)) for i in range(240)]; w = [(a - .5, v) for a, v in w if v is not None]
        if len(w) < 216: continue
        P = sum(a * v for a, v in w) / sum(a for a, v in w); rates.append((P + min(max(.0001 - P, -.0005), .0005)) * 3 * 365)
    r['f'], r['n'] = (sum(rates) / len(rates) if rates else None), len(rates)
    m = [l for l in get(f'daily/metrics/{s}/{s}-metrics-{day(end - 24 * H)}.zip') or [] if l[0][:2] == '20']
    r['oi'], r['oiAt'] = (float(max(m)[3]), max(m)[0]) if m else (None, None)
    pay = [(int(l[0]), int(l[1]), float(l[2])) for l in get(f'monthly/fundingRate/{s}/{s}-fundingRate-{MONTH}.zip') or [] if l[0].isdigit()]
    pay = [(t, n, v) for t, n, v in pay if end - 72 * H + 60000 < t <= end + 60000]; hours = sum(n for _, n, _ in pay)
    r['paid'], r['hours'] = (sum(v for _, _, v in pay) / hours * 8760 if hours else None), hours
    at = ix['t'] // H * H - 72 * H; k = [l for l in get(f'daily/klines/{s}/1h/{s}-1h-{day(at)}.zip') or [] if l[0] == str(at)]
    r['px'] = float(k[0][1]) if k else None
    return r
rows = ix['out']; got = list(ThreadPoolExecutor(8).map(one, rows)); bad = []; off = []; pr = []; n = agree = 0
for x, r in zip(rows, got):
    d3 = x.get('d3'); paid = '' if r['paid'] is None else f"{r['paid'] * 100:.1f}%"
    if not d3: print('no funding in the row:', x['c'], 'minutes', r['minutes'], 'payments', r['n'], 'open interest', r['oi'], 'paid', paid); bad += [x['c'] + ' left out'] if r['n'] >= 17 and r['oi'] else []; continue
    if abs(d3['f'] - r['f']) > 2e-5 or abs(x['oi'] * x['px'] / r['oi'] - 1) > 1e-4: bad.append(f"{x['c']} f {d3['f']} for {r['f']}, oi {x['oi'] * x['px']:.0f} for {r['oi']:.0f}")
    if r['px']: pr.append((d3['px'] / r['px'], x['c']))
    if r['hours'] >= 60: n += 1; agree += (r['paid'] <= -.2) == (d3['f'] <= -.2); off.append(abs(r['paid'] - d3['f']))
    mark = ' <<<' if d3['f'] <= -.2 and abs(x['px'] / d3['px'] - 1) <= .05 and x['oi'] * x['px'] >= 5e6 else ''
    print(f"{x['c']:<12} {x['out']:<3} worked out {d3['f'] * 100:7.1f}% a year, paid {paid:>7} over {r['hours']} h, until {day(d3['t'])}, open ${r['oi'] / 1e6:.1f}M ({r['oiAt']}), price 3 days ago {d3['px']} (contract {r['px']}), now {(x['px'] / d3['px'] - 1) * 100:+.1f}%{mark}")
pr.sort(); off.sort()
print('not the same as here:', '; '.join(bad) or 'none'); print(f'against what was paid: the same answer to 20% a year on {agree} of {n} coins, off by {off[len(off) // 2] * 100:.1f}% a year in the middle, most {off[-1] * 100:.1f}%' if off else 'no payments to compare with')
print('price of three days ago against the contract: lowest', pr[:3], 'highest', pr[-3:])
