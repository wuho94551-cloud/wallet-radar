# What the other second counts of here.yml leave out, again with other code: the stretches before and since 2025 (backtest.mjs, report), what was left to a short after funding (cost) and how often a price jumped (listing_test.mjs, tail),
# and how often any coin was no higher later.   JOIN=1 BITHUMB=<..> LISTINGS=<..> here_more.py <hist.bin> 5,20,5,5,5 <up-0.bin,...> <spot.bin>
import os, runpy, calendar, numpy as np
np.seterr(all='ignore')
g = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bithumb_recount.py')); ev, on, P, get, N, S, at, h = (g[k] for k in ('ev', 'on', 'P', 'get', 'N', 'S', 'at', 'h')); split = round((calendar.timegm((2025, 1, 1, 0, 0, 0)) * 1000 - h['T0']) / 36e5)
F = np.zeros((S, N + 1)); who = {}
for s in range(S): F[s, 1:] = np.cumsum(np.nan_to_num(get(s, 'fund')) / 8760)
def look(s, i, k):   # right or wrong, the move of the price, the funding a short got
    L = who.get(i)
    if L is None: L = who[i] = np.flatnonzero(on[:, i])
    r = P[L, i + k] / P[L, i] - 1; me = r[L == s][0]; m = np.median(r[L != s]); return 1. if me < m else .5 if me == m else 0., me, F[s, i + k + 1] - F[s, i + 1]
ok = lambda s, i, k: i + k < N and on[:, i].sum() >= 6
for q in ('any', 'up', 'cx', 'sp', 'ub', 'nl', 'two', 'bs'):
    for tail in ('', ' high', ' below'):
        V = [(i, *look(s, i, 72)) for s, i in ev.get(q + tail, []) if ok(s, i, 72)]
        if not V: continue
        i, w, me, f = map(np.array, zip(*V)); a, b = i < split, i >= split
        print(f"MORE {q + tail:<9} n={len(V):>5} | behind the list after 3 days: until 2025 {w[a].mean() * 100:.1f}% of {a.sum()}, since {w[b].mean() * 100:.1f}% of {b.sum()} | short alone after funding {(f - me).mean() * 100:+.2f} | 20% up or more {(me >= .2).mean() * 100:.1f}%, 20% down or more {(me <= -.2).mean() * 100:.1f}%")
for k in (24, 72, 168):
    n = low = 0
    for i in range(at[3], N - k): L = on[:, i]; n += L.sum(); low += (~(P[L, i + k] / P[L, i] - 1 > 0)).sum()
    print(f'MORE any coin, any hour, no higher after {k} h: {low / n * 100:.1f}%')
