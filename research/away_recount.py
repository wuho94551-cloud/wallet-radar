# Counts the record of the coins that are not on Hyperliquid (away_test.mjs) again with other code: recount_rules.py with Bithumb's rushes (bithumb_recount.py, JOIN=1) for the cases, Hyperliquid's daily candles for when a coin is there.
#   HLD=<hd-0.json.gz,...> BITHUMB=<bt-0.bin,...> LISTINGS=research/listings.json away_recount.py <hist.bin> 5,20,5,5,5 <up-0.bin,...> <spot.bin>
# LATE=1 SHORTS=.2: with 숏 쏠림, by the funding that the archive tells a day late (late_site.mjs).
# Without that the conditions are counted without 숏 쏠림 ('free any', 'free two'), and only on coins whose price could have been read elsewhere: a pair on Binance's spot market, or a market on Upbit or Bithumb.
import os
here = os.path.dirname(os.path.abspath(__file__)); os.environ['JOIN'] = '1'; WITH = os.environ.get('LATE') == '1'
text = open(os.path.join(here, 'bithumb_recount.py')).read(); last = "exec(compile(src, 'recount_rules.py with Bithumb', 'exec'))"; assert text.count(last) == 1
__file__ = os.path.join(here, 'bithumb_recount.py'); exec(text.replace(last, ''))   # gives src and put
src = put(src, "spot = {}\n", "spot = {}; pair = {}\n")
src = put(src, "spot[m['j']] = (d >= 5e6) & (d / usual >= 5)", "spot[m['j']] = (d >= 5e6) & (d / usual >= 5); pair[m['j']] = ~np.isnan(d)")
src = put(src, "P = np.empty((S, N)); on = np.zeros((S, N), bool); ev = {}", "P = np.empty((S, N)); on = np.zeros((S, N), bool); ev = {}; look = np.zeros((S, N), bool)")
src = put(src, "    c['two'] = many >= 2; c['any'] = many >= 1\n", '''    c['two'] = many >= 2; c['any'] = many >= 1
    dark = np.zeros(N, bool); Z = lambda q: c.get(q, dark); free = sum(Z(q).astype(int) for q in ('up', 'cx', 'ub', 'nl') + (('sp',) if WITH else ())); c['free any'] = free >= 1; c['free two'] = free + ((Z('up') | Z('cx') | (Z('sp') & WITH)) & spot.get(s, dark)) >= 2
    look[s] = pair.get(s, dark) | ((upbit[s][0] >= 0) if s in upbit else dark) | ((bithumb[s][0] >= 0) if s in bithumb else dark)
''')
src = put(src, "if os.environ.get('CASES'): json.dump(", '''import gzip
parts = [json.load(gzip.open(f, 'rt')) for f in os.environ['HLD'].split(',')]; HLC = {k: v for p in parts for k, v in p['c'].items()}; ends = int((parts[0]['D0'] - h['T0']) // 864e5) + 1; there = np.zeros((S, N), bool)
for s, sym in enumerate(h['syms']):
    b = sym[:-4]; names = ['k' + b[4:], b[4:]] if b.startswith('1000') and not b[4:5].isdigit() else [b.lstrip('0123456789') if b.startswith('10') and not b.startswith('1000') or b[:5] == '10000' else b[2:] if b.startswith('1M') else b, b]
    o = next((HLC[x] for x in names if x in HLC), None)
    if not o: continue
    cl = np.array([x or np.nan for x in o['c']], 'f8'); row = (np.arange(len(cl)) + ends) * 24; fine = (row >= 0) & (row < N) & (cl > 0); real = get(s, 'px'); q = cl[fine] / real[row[fine]]; q = q[np.isfinite(q)]
    if not len(q): continue
    m = np.median(q)
    if abs(m / 10.0 ** round(float(np.log10(m))) - 1) > .1: continue
    got = row[cl > 0]; there[s, max(0, got[0]):N if got[-1] >= N - 30 else got[-1] + 1] = True
def full(E, k):   # against the middle of the other coins of the whole list, with the number of cases
    return (*grade(E, k), sum(i + k < N for _, i in E))
split = at[h['months'].index('2025-07')] if '2025-07' in h['months'] else N
for q, name in (('free any', 'any'), ('up', 'up'), ('cx', 'cx'), *((('sp', 'sp'),) if WITH else ()), ('ub', 'ub'), ('nl', 'nl'), ('free two', 'two')):
    mine = lambda key: [e for e in ev.get(key, []) if look[e[0], e[1]] and not there[e[0], e[1]]]; E = mine(q); a = [full(E, k) for k in (24, 72, 168)]; z = full([e for e in E if e[1] >= split], 72); hi, lo = ([grade(mine(q + t), k)[0] for k in (24, 72, 168)] for t in (' high', ' below'))
    print(f"AWAY {name:4} n={len(E)} | " + ' / '.join(f'{x[0]:.1f}' for x in a) + f' | since {z[0]:.1f} of {z[2]} | high ' + ' / '.join(f'{x:.1f}' for x in hi) + ' | below ' + ' / '.join(f'{x:.1f}' for x in lo) + ' | no higher itself ' + ' / '.join(f'{x[1]:.1f}' for x in a))
if os.environ.get('CASES'): json.dump(''')
exec(compile(src, 'recount_rules.py with the coins that are not on Hyperliquid', 'exec'))
