# Finds the cases of fund_strength_test.mjs again with other code, for taker_recount.py to hold against the list and the peers, and how far apart strong and weak are.
#   fund_strength_recount.py <hist.bin or hl.bin> <hd-0.json.gz,...> <away or here> <cases.json> [the cases of fund_strength_test.mjs]
import sys, json, gzip, re, numpy as np, pandas as pd
np.seterr(all='ignore')
raw = open(sys.argv[1], 'rb').read(); n = int.from_bytes(raw[:4], 'little'); h = json.loads(raw[4:4 + n]); N, S, T0 = h['N'], len(h['syms']), h['T0']; D = np.frombuffer(raw, dtype='<f4', offset=4 + n).reshape(S, len(h['F']), N)
get = lambda s, f: pd.Series(D[s, h['F'].index(f)].astype('f8')); at = [round((t - T0) / 36e5) for t in h['mStart']] + [N]; files = [json.load(gzip.open(f)) for f in sys.argv[2].split(',')]; coins = {k: v['c'] for f in files for k, v in f['c'].items()}; D0 = files[0]['D0']
def there(sym, px):   # the hours at which Hyperliquid had this coin: from its first daily close to its last, if the price is the same up to a power of ten
    base = sym[:-4]; m = re.match(r'(10+|1M)(?=[A-Z])', base); m = m and m.group(1); tries = ['k' + base[4:], base[4:]] if m == '1000' else [base[len(m):], base] if m else [base]
    c = next((coins[t] for t in tries if t in coins), None); o = np.zeros(N, bool)
    if c is None: return o
    days = np.array([np.nan if x is None else x for x in c], 'f8'); k = np.flatnonzero(days > 0)
    if not len(k): return o
    rows = np.round((D0 - T0) / 36e5 + (k + 1) * 24).astype(int); ok = (rows >= 0) & (rows < N); q = days[k[ok]] / px[rows[ok]]; q = np.sort(q[q > 0])
    if not len(q): return o
    mid = (q[(len(q) - 1) // 2] + q[len(q) // 2]) / 2; z = mid / 10 ** np.round(np.log10(mid))
    if abs(z - 1) > .1: return o
    o[max(rows[0], 0):N if rows[-1] >= N - 30 else rows[-1] + 1] = True; return o
cases, P, lists = {}, np.full((S, N), np.nan), np.zeros((S, N), bool)
for s in range(S):
    px = get(s, 'px'); P[s] = px.where(px > 0).ffill().to_numpy(); qv = get(s, 'qv').fillna(0).to_numpy()
    for m in range(3, len(h['uni'])):
        if s in h['uni'][m]: lists[s, at[m]:at[m + 1]] = qv[at[m - 1] + 1:at[m] + 1].sum() * 24 / (at[m] - at[m - 1]) >= 5e6
    lists[s] &= (px > 0).to_numpy(); mine = lists[s] if sys.argv[3] == 'here' else lists[s] & ~there(h['syms'][s], px.to_numpy())
    if not mine.any(): continue
    f = get(s, 'fund').rolling(72, min_periods=65).mean().round(12); still = ((px / px.shift(72) - 1).abs() <= .05) & (get(s, 'oi') * px >= 5e6)
    for name, v in {'as today, -10%': f <= -.1 + 1e-9, 'strong, -20%': f <= -.2 + 1e-9, 'weak, -10 to -20%': (f <= -.1 + 1e-9) & (f > -.2 + 1e-9), '-50%': f <= -.5 + 1e-9, '-20 to -50%': (f <= -.2 + 1e-9) & (f > -.5 + 1e-9)}.items():
        i = np.flatnonzero((v & still).to_numpy() & mine); cases.setdefault('single ' + name, []).extend((s, int(x)) for x in i[np.diff(i, prepend=-10**6) > 24])
json.dump(cases, open(sys.argv[4], 'w'))
if len(sys.argv) > 5:
    js = json.load(open(sys.argv[5]))
    for k, v in js.items(): a, b = set(map(tuple, v)), set(cases['single ' + k]); print(f'{k}: {len(a)} and {len(b)} cases, {len(a - b)} only in the first, {len(b - a)} only in the second')
def share(name):   # [stretch of three days, right or not] of every case
    o = []
    for s, i in cases['single ' + name]:
        if i + 72 >= N: continue
        L = np.flatnonzero(lists[:, i]); r = P[L, i + 72] / P[L, i] - 1
        if len(L) < 6: continue
        me, x = r[L == s][0], np.median(r[L != s]); o.append((i // 72, 1 if me < x else .5 if me == x else 0))
    return np.array(o)
for a, b in (('strong, -20%', 'weak, -10 to -20%'), ('-50%', '-20 to -50%')):
    A, B = share(a), share(b); e = np.zeros(N // 72 + 1); [np.add.at(e, X[:, 0].astype(int), g * (X[:, 1] - X[:, 1].mean()) / len(X)) for X, g in ((A, 1), (B, -1))]; k = len(set(A[:, 0]) | set(B[:, 0])); d = A[:, 1].mean() - B[:, 1].mean()
    print(f'{a} {A[:, 1].mean() * 100:.1f}% of {len(A)}, {b} {B[:, 1].mean() * 100:.1f}% of {len(B)}: {d * 100:.1f} points, {d / np.sqrt((e ** 2).sum() * k / (k - 1)):.1f} standard errors')
