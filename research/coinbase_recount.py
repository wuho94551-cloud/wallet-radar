# Finds the cases of coinbase_test.mjs again, written apart from it, for taker_recount.py to grade: recount_rules.py with Bithumb joined to Upbit (bithumb_recount.py, JOIN=1) says when Korea showed a rush.
#   COINBASE=<cb-0.bin,...> TAKER=<taker.bin> BITHUMB=<bt-0.bin,...> LISTINGS=research/listings.json SPLIT=2025-07-01 CASES=cases.json coinbase_recount.py <hist.bin> 5,20,5,5,5 <up-0.bin,...> <spot.bin>
# Cases are named as in coinbase_test.mjs with B| (before SPLIT), S| (since) or A| (all years) in front. What says "ahead" has to be read the other way round there: 100% less what taker_recount.py gives.
# The thresholds are worked out here as well, and printed, to be held against the others.
import os, sys, json, calendar, numpy as np
np.seterr(all='ignore'); os.environ['JOIN'] = '1'
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bithumb_recount.py')).read().rsplit('exec(compile(', 1)[0])   # leaves the text of recount_rules.py in src
src = put(src, "    c['two'] = many >= 2;", "    KOREA[s] = c['ub'] & on[s] & (hours >= at[3]) if 'ub' in c else np.zeros(N, bool); MANY[s] = many + c.get('nl', np.zeros(N, bool)).astype(int)\n    c['two'] = many >= 2;")
KOREA, MANY = {}, {}; keep = os.environ.pop('CASES'); exec(compile(src, 'recount_rules.py with Bithumb', 'exec'))

def table(f): b = open(f, 'rb').read(); k = int.from_bytes(b[:4], 'little'); return json.loads(b[4:4 + k]), np.frombuffer(b, dtype='<f4', offset=4 + k)
def total(v, k): c = np.concatenate([[0.0], np.cumsum(np.nan_to_num(v), dtype='f8')]); o = np.full(N, np.nan); o[k - 1:] = c[k:] - c[:-k]; return o   # of the last k rows
def old(v, k): o = np.full(N, np.nan); o[k:] = v[:-k]; return o
listing = np.zeros((S, N), bool)
for m in range(1, len(h['uni'])):
    for s in h['uni'][m]: e = at[m + 1] if m + 1 < len(h['uni']) else N; listing[s, at[m]:e] = (np.nansum(get(s, 'qv')[at[m - 1] + 1:at[m] + 1]) / (at[m] - at[m - 1]) * 24 >= 5e6) & (get(s, 'px')[at[m]:e] > 0)
# Coinbase's markets, a renamed coin's two put together
price, money, start = {}, {}, {}
for f in os.environ['COINBASE'].split(','):
    g, x = table(f); x = x.reshape(len(g['m']), 2, N)
    for m, (px, qv) in zip(g['m'], x):
        for s, k in m['on']:
            d = px.astype('f8') * k / get(s, 'px') - 1; d = d[~np.isnan(d)]
            if len(d) < 8 or abs(np.median(d)) >= .12 or (abs(d - np.median(d)) > .25).mean() > .1: continue
            q = qv.astype('f8').copy(); q[:m['born'] if m['seen'] else 0] = np.nan; p = px.astype('f8') * k
            if s in money: big = np.nan_to_num(q) > np.nan_to_num(money[s]); price[s] = np.where(np.isnan(price[s]) | (big & ~np.isnan(p)), p, price[s]); money[s] = np.where(np.isnan(q), money[s], np.nan_to_num(money[s]) + q); start[s] = min(start[s], m['born'] if m['seen'] else -1)
            else: price[s], money[s], start[s] = p, q, (m['born'] if m['seen'] else -1)
g, x = table(os.environ['TAKER']); x = x.reshape(len(g['m']), len(g['cols']), N); spt = {m['j']: (x[q, g['cols'].index('px')].astype('f8'), x[q, g['cols'].index('qv')].astype('f8')) for q, m in enumerate(g['m'])}
both = [s for s in sorted(money) if s in spt]; over = np.full((S, N), np.nan)
for s in both: d = price[s] / spt[s][0] - 1; over[s] = np.where(abs(d) < .2, d, np.nan)
v = np.where(listing, over, np.nan); n = (~np.isnan(v)).sum(0); middle = np.full(N, np.nan); k = n >= 20; middle[k] = np.nanmedian(v[:, k], axis=0); del v
split = round((calendar.timegm(tuple(map(int, os.environ['SPLIT'].split('-'))) + (0, 0, 0)) * 1000 - h['T0']) / 36e5); noon = (hours - at[3]) % 24 == (12 - at[3] % 24 + 24) % 24; noon &= (hours >= -(-at[3] // 24) * 24 + 12) & (hours < split)
def move(s, k): p = P[s]; return p / old(p, k) - 1
def dearer(s, k): d = over[s] - middle; c = total(~np.isnan(d), k); return np.where(c >= .75 * k, total(d, k) / c, np.nan)
def share(s, k):
    a, b = money[s], spt[s][1]; ok = (a >= 0) & (b >= 0); a, b = np.where(ok, a, 0), np.where(ok, b, 0); now = total(a, k) / (total(a, k) + total(b, k)); was = old(total(a, 2160) / (total(a, 2160) + total(b, 2160)), k)
    return np.where((total(ok, k) >= .9 * k) & (old(total(ok, 2160), k) >= 720), now / was, np.nan)
ALL = lambda s: np.ones(N, bool); FLAT = lambda s: abs(move(s, 168)) <= .05; FAM = {'dearer 24h': (ALL, lambda s: dearer(s, 24)), 'dearer 7d': (ALL, lambda s: dearer(s, 168)), 'dearer 7d, flat': (FLAT, lambda s: dearer(s, 168)), 'cheaper 24h': (ALL, lambda s: -dearer(s, 24)), 'cheaper 7d': (ALL, lambda s: -dearer(s, 168)),
    'part up 7d, flat': (FLAT, lambda s: share(s, 168)), 'up with Coinbase 3d': (lambda s: move(s, 72) >= .1, lambda s: share(s, 72))}
cases = {}
def cut(name, s, r, fine=None):   # the first hour of each time it was on (none within 24 hours before), counted anew in each stretch
    for tag, a, b in (('A', at[3], N), ('B', at[3], split), ('S', split, N)):
        was = -10 ** 9
        for i in np.flatnonzero(r & listing[s] & (hours >= a) & (hours < b)):
            if i - was > 24 and (fine is None or fine[i]): cases.setdefault(f'{tag}|{name}', []).append((int(s), int(i)))
            was = i
for name, (when, what) in FAM.items():
    M = {}; pool = []
    for s in both: live = (total(money[s], 720) >= 15e6) & (total(price[s] > 0, 720) >= 648) & when(s); z = what(s); M[s] = (live, z); w = live & listing[s] & noon; pool.append(z[w & np.isfinite(z)])
    pool = np.sort(np.concatenate(pool)); lines = [float(f'{pool[min(len(pool) - 1, int(p * len(pool)))]:.2g}') for p in (.9, .96, .985)]; print(f'{name}: {len(pool)} measured, from {lines}')
    for k, line in enumerate(lines):
        for s in both: cut(f'{name} {k + 1}', s, M[s][0] & (M[s][1] >= line))
for s in sorted(money):
    q = money[s]; day = np.where(total(~np.isnan(q), 24) == 24, total(q, 24), np.nan); e = hours // 24 * 24 - 24; full = np.where(total(~np.isnan(q), 720) == 720, total(q, 720) / 30, np.nan); usual = np.where((e >= 720) & (start[s] <= e - 720), full[np.maximum(e, 0)], np.nan); times = np.where(usual > 0, day / usual, np.nan)
    seen24 = np.cumsum(KOREA.get(s, np.zeros(N, bool))); calm = seen24 - np.concatenate([np.zeros(25, int), seen24[:-25]]) == 0
    for most in (5, 2):
        r = (day >= most * 1e6) & (times >= 5); cut(f'급증 x5, ${most}M', s, r, calm)
        for tag in 'ABS': cases[f'{tag}|급증 x5, ${most}M alone'] = [(a, i) for a, i in cases.get(f'{tag}|급증 x5, ${most}M', []) if MANY[a][i] == 0]
json.dump(cases, open(keep, 'w')); print('cases', {k: len(v) for k, v in cases.items()})
