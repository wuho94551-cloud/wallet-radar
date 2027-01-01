# Counts what top_test.mjs says about "10% down or 10% up, which came first?" again, written apart from it. The cases come from recount_rules.py, the second count of the rules.
# Usage: LISTINGS=<listings.json> top_recount.py <hist.bin> 5,20,5,5,5 <up-0.bin,up-1.bin,up-2.bin> <spot.bin>        the same arguments as recount_rules.py
import os, sys, runpy, numpy as np
np.seterr(all='ignore')
g = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), os.environ.get('CASES_FROM', 'recount_rules.py'))); ev, on, P, get, N, S, at = (g[k] for k in ('ev', 'on', 'P', 'get', 'N', 'S', 'at')); DAYS = 720
hours = np.arange(N); born = np.array([int((get(s, 'px') > 0).argmax()) for s in range(S)])
# how much each coin swings: the spread of its hourly moves over seven days
L = np.zeros((S, N)); L[:, 1:] = np.nan_to_num(np.log(P[:, 1:] / P[:, :-1])); a, b = np.cumsum(L, 1), np.cumsum(L * L, 1)
def ago(x, k): o = np.zeros_like(x); o[:, k:] = x[:, :-k]; return o
swing = np.sqrt(np.maximum(0, (b - ago(b, 168)) / 168 - ((a - ago(a, 168)) / 168) ** 2)); swing[hours[None] - born[:, None] < 168] = np.nan; del L, a, b
def like(s, i):   # the 20 that swing most like it
    V = np.flatnonzero(on[:, i] & ~np.isnan(swing[:, i])); V = V[np.argsort(swing[V, i], kind='stable')]
    if s not in V or len(V) < 21: return None
    k = list(V).index(s); a = max(0, min(k - 10, len(V) - 21)); return [x for x in V[a:a + 21] if x != s]
HI, LO, PX = {}, {}, {}
def first(s, i, x):   # 1: down first, 0: up first, .5: both in one hour or neither
    if s not in HI: HI[s], LO[s], PX[s] = get(s, 'hi'), get(s, 'lo'), get(s, 'px')
    p = PX[s][i]; u, d = HI[s][i + 1:i + 1 + DAYS] >= np.float64(p) * (1 + x), LO[s][i + 1:i + 1 + DAYS] <= np.float64(p) * (1 - x); ku, kd = (int(v.argmax()) if v.any() else 10 ** 6 for v in (u, d))
    return .5 if ku == kd else float(kd < ku)
for x in (.1,):
    for q in ('any', 'up', 'cx', 'sp', 'ub', 'nl', 'two'):
        for tail in ('', ' high', ' below'):
            R = []
            for s, i in ev.get(q + tail, []):
                if i + DAYS >= N: continue
                w = like(s, i)
                if w is None: continue
                o = [first(k, i, x) for k in w]; R.append((first(s, i, x), sum(v == 1 for v in o) / len(o), sum(v == 0 for v in o) / len(o), sum(o) / len(o), i // DAYS))
            if not R: continue
            v, pd, pu, m, when = map(np.array, zip(*R)); d = v - m; e = d - d.mean(); se = np.sqrt(sum(e[when == k].sum() ** 2 for k in np.unique(when))) / len(d)
            print(f'{q + tail:<10} n={len(R):>5} | down first {(v == 1).mean() * 100:.1f}%, up first {(v == 0).mean() * 100:.1f}% | similar coins {pd.mean() * 100:.1f}%, {pu.mean() * 100:.1f}% | ahead {d.mean() * 100:.1f} points, t {d.mean() / se:.1f}')
