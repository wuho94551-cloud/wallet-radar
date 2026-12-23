# Counts the numbers shown on the page (PAST and DOWN of `backtest.mjs <hist.bin> rules`) again, written apart from it.
# Usage: recount_rules.py <hist.bin> <smallest daily volume in $M for: a jump, the crowd against the top traders, shorts paying>, e.g. 5,20,5
import sys, json, numpy as np
np.seterr(all='ignore')
raw = open(sys.argv[1], 'rb').read(); n = int.from_bytes(raw[:4], 'little'); h = json.loads(raw[4:4 + n]); N, S = h['N'], len(h['syms'])
D = np.frombuffer(raw, dtype='<f4', offset=4 + n).reshape(S, len(h['F']), N); get = lambda s, f: D[s, h['F'].index(f)].astype('f8')
lim = dict(zip(('up', 'cx', 'sp'), map(float, sys.argv[2].split(',')))); at = [round((t - h['T0']) / 36e5) for t in h['mStart']]; hours = np.arange(N)
def back(a, k): o = np.full(N, np.nan); o[k:] = a[:-k]; return o
def window(a, k, best):   # highest or lowest of the last k hours, by doubling
    o = np.where(a > 0, a, np.nan); w = 1
    while w < k: j = min(w, k - w); b = np.full(N, np.nan); b[j:] = o[:-j]; o = best(o, b); w += j
    return o
P = np.empty((S, N)); on = np.zeros((S, N), bool); ev = {}
for s in range(S):
    px = get(s, 'px'); ok = px > 0; last = np.maximum.accumulate(np.where(ok, hours, -1)); P[s] = np.where(last >= 0, px[np.maximum(last, 0)], np.nan)
    if not ok.any(): continue
    born = int(ok.argmax()); vol = np.zeros(N); qv = np.nan_to_num(get(s, 'qv'))
    for m in range(1, len(h['uni'])):
        a, b = at[m], (at[m + 1] if m + 1 < len(h['uni']) else N)
        if s in h['uni'][m]: vol[a:b] = qv[at[m - 1] + 1:at[m] + 1].sum() / (at[m] - at[m - 1]) * 24 / 1e6
    on[s] = ok & (vol >= min(lim.values()))
    fu = get(s, 'fund'); k = (~np.isnan(fu)).cumsum(); t = np.nan_to_num(fu).cumsum(); have = k - np.concatenate([np.zeros(72), k[:-72]]); paid = (t - np.concatenate([np.zeros(72), t[:-72]])) / 72
    c = {'up': px / back(px, 24) - 1 >= .15, 'sp': (have >= 65) & (paid <= -.1) & (abs(px / back(px, 72) - 1) <= .05) & (get(s, 'oi') * px >= 5e6)}
    g, p = get(s, 'gl'), get(s, 'tp'); g[~(g > 0)] = np.nan; p[~(p > 0)] = np.nan
    days = N // 24; hit = ((g - back(g, 24) >= .05) & (p - back(p, 24) <= -.03))[:days * 24].reshape(days, 24).any(1); d = (hours - 8) // 24 - 1   # yesterday's file is out by 08:00 UTC
    c['cx'] = np.where((d >= 0) & (d < days), hit[np.clip(d, 0, days - 1)], False)
    for q in c: c[q] = c[q] & (vol >= lim[q])
    c['two'] = c['up'].astype(int) + c['cx'] + c['sp'] >= 2
    top, low = np.fmax(window(get(s, 'hi'), 2160, np.fmax), px), np.fmin(window(get(s, 'lo'), 2160, np.fmin), px); high = ((px - low) / (top - low) >= 2 / 3) & (hours - born >= 720)
    for q in list(c): c[q + ' high'] = c[q] & high; c[q + ' below'] = c[q] & ~high
    for q in c:
        was = -10**9
        for i in np.flatnonzero(c[q] & on[s] & (hours >= at[3])):
            if i - was > 24: ev.setdefault(q, []).append((s, i))
            was = i
members = {}
def grade(E, k):
    hit = low = cnt = 0
    for s, i in E:
        if i + k >= N: continue
        L = members.get(i)
        if L is None: L = members[i] = np.flatnonzero(on[:, i])
        if len(L) < 6: continue
        r = P[L, i + k] / P[L, i] - 1; me = r[L == s][0]; m = np.median(r[L != s]); cnt += 1; hit += 1 if me < m else .5 if me == m else 0; low += not me > 0
    return hit / cnt * 100, low / cnt * 100
R = {q: [grade(ev[q], k) for k in (24, 72, 168)] for q in sorted(ev)}
for name, j in (('PAST', 0), ('DOWN', 1)): print(name, json.dumps({q: [round(x[j], 1) for x in R[q]] + [len(ev[q])] for q in R}))
