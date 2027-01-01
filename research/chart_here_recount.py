# Counts the record of the coins that are on Hyperliquid again with other code: recount_rules.py with Bithumb's rushes (bithumb_recount.py, JOIN=1) for the cases, Hyperliquid's daily candles for when a coin is there.
#   HLD=<hd-0.json.gz,...> BITHUMB=<bt-0.bin,...> LISTINGS=research/listings.json chart_here_recount.py <hist.bin> 5,20,5,5,5 <up-0.bin,...> <spot.bin>
import os
here = os.path.dirname(os.path.abspath(__file__)); os.environ['JOIN'] = '1'
text = open(os.path.join(here, 'bithumb_recount.py')).read(); last = "exec(compile(src, 'recount_rules.py with Bithumb', 'exec'))"; assert text.count(last) == 1
__file__ = os.path.join(here, 'bithumb_recount.py'); exec(text.replace(last, ''))   # gives src and put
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
listed_now, team = on & there, {}
def own(E, k):   # against the middle of the other coins that are there
    hit = low = cnt = 0
    for s, i in E:
        if i + k >= N: continue
        L = team.get(i)
        if L is None: L = team[i] = np.flatnonzero(listed_now[:, i])
        if len(L) < 6: continue
        r = P[L, i + k] / P[L, i] - 1; me = r[L == s][0]; m = np.median(r[L != s]); cnt += 1; hit += 1 if me < m else .5 if me == m else 0; low += not me > 0
    return (hit / cnt * 100, low / cnt * 100, cnt) if cnt else (np.nan, np.nan, 0)
split = at[h['months'].index('2025-07')] if '2025-07' in h['months'] else N
for q in ('any', 'up', 'cx', 'sp', 'ub', 'nl', 'two', 'bs'):
    E = [e for e in ev.get(q, []) if there[e[0], e[1]]]; a = [own(E, k) for k in (24, 72, 168)]; w = [grade(E, k) for k in (24, 72, 168)]; z = own([e for e in E if e[1] >= split], 72); hi, lo = ([own([e for e in ev.get(q + t, []) if there[e[0], e[1]]], k)[0] for k in (24, 72, 168)] for t in (' high', ' below'))
    print(f"HERE {q:4} n={len(E):5} | the whole list " + ' / '.join(f'{x[0]:.1f}' for x in w) + ' | those there ' + ' / '.join(f'{x[0]:.1f}' for x in a) + f' | since July 2025 {z[0]:.1f} of {z[2]} | high ' + ' / '.join(f'{x:.1f}' for x in hi) + ' | below ' + ' / '.join(f'{x:.1f}' for x in lo) + ' | no higher itself ' + ' / '.join(f'{x[1]:.1f}' for x in a))
if os.environ.get('CASES'): json.dump(''')
exec(compile(src, 'recount_rules.py with the coins on Hyperliquid', 'exec'))
