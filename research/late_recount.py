# Finds the cases of late_test.mjs again with other code, for taker_recount.py to hold against the list and the peers.
#   HLD=<hd-0.json.gz,...> BITHUMB=<bt-0.bin,...> LISTINGS=research/listings.json late_recount.py <hist.bin> 5,20,5,5,5 <up-0.bin,...> <spot.bin> <cases.json> [the cases of late_test.mjs]
# Which coin is on Hyperliquid at which hour, and where its price could be read, comes from away_recount.py.
import sys, os, json, io, contextlib, numpy as np, pandas as pd
np.seterr(all='ignore'); here = os.path.dirname(os.path.abspath(__file__)); OUT, THEIRS = sys.argv[5], sys.argv[6] if len(sys.argv) > 6 else None; sys.argv = sys.argv[:5]
g = {'__file__': os.path.join(here, 'away_recount.py'), '__name__': 'away'}
with contextlib.redirect_stdout(io.StringIO()): exec(compile(open(g['__file__']).read(), 'away_recount.py', 'exec'), g)
h, get, P, on, look, there, N, S, at = (g[k] for k in ('h', 'get', 'P', 'on', 'look', 'there', 'N', 'S', 'at')); cases = {}; hours = np.arange(N)
for s in range(S):
    mine = on[s] & ~there[s] & (hours >= at[3])
    if not mine.any(): continue
    px, oi, f = (pd.Series(get(s, q)) for q in ('px', 'oi', 'fund')); avg = f.rolling(72, min_periods=65).mean().round(12); worth = oi * px; still = ((px / px.shift(72) - 1).abs() <= .05).to_numpy() & mine; can = look[s]
    # the values of midnight, known from noon on
    raw = avg.iloc[::24].to_numpy(), worth.iloc[::24].to_numpy(); day = (hours - 12) // 24; known = day >= 0; L, W = (np.where(known, r[np.clip(day, 0, len(r) - 1)], np.nan) for r in raw); a = avg.to_numpy(); big = W >= 5e6
    for name, v in {'late': (L <= -.2 + 1e-9) & big, 'late, can be read': (L <= -.2 + 1e-9) & big & can, 'late, cannot be read': (L <= -.2 + 1e-9) & big & ~can, 'at once': (a <= -.2 + 1e-9) & (worth >= 5e6).to_numpy(), 'at once, can be read': (a <= -.2 + 1e-9) & (worth >= 5e6).to_numpy() & can,
                    'late, -10 to -20%': (L > -.2 + 1e-9) & (L <= -.1 + 1e-9) & big, 'late, -50% or less': (L <= -.5 + 1e-9) & big, 'late, -20 to -50%': (L > -.5 + 1e-9) & (L <= -.2 + 1e-9) & big}.items():
        i = np.flatnonzero(v & still); cases.setdefault('single ' + name, []).extend((s, int(x)) for x in i[np.diff(i, prepend=-10**6) > 24])
json.dump(cases, open(OUT, 'w'))
if THEIRS:
    for k, v in json.load(open(THEIRS)).items(): a, b = set(map(tuple, v)), set(cases['single ' + k]); print(f'{k}: {len(a)} and {len(b)} cases, {len(a - b)} only in the first, {len(b - a)} only in the second')
def share(name):   # [stretch of three days, right or not] of every case
    o = []
    for s, i in cases['single ' + name]:
        L = np.flatnonzero(on[:, i])
        if i + 72 >= N or len(L) < 6: continue
        r = P[L, i + 72] / P[L, i] - 1; me, x = r[L == s][0], np.median(r[L != s]); o.append((i // 72, 1 if me < x else .5 if me == x else 0))
    return np.array(o)
A, B = share('late'), share('at once'); e = np.zeros(N // 72 + 1); [np.add.at(e, X[:, 0].astype(int), w * (X[:, 1] - X[:, 1].mean()) / len(X)) for X, w in ((A, 1), (B, -1))]; k = len(set(A[:, 0]) | set(B[:, 0])); d = A[:, 1].mean() - B[:, 1].mean()
print(f'late {A[:, 1].mean() * 100:.1f}% of {len(A)}, at once {B[:, 1].mean() * 100:.1f}% of {len(B)}: {d * 100:.1f} points, {d / np.sqrt((e ** 2).sum() * k / (k - 1)):.1f} standard errors')
