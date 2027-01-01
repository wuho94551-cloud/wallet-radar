# Counts conditions of depth_test.mjs again, written apart from it: how often each came up and how often it was right, against the middle of the list, its twins and its peers.
# Usage: depth_recount.py <hist.bin> <the files of depth_fetch.mjs, with commas> <first day> <day after the last> '<name;name;...>'        names as in depth_test.mjs
import os, sys, json, calendar, numpy as np, pandas as pd
np.seterr(all='ignore')
def table(f):
    raw = open(f, 'rb').read(); n = int.from_bytes(raw[:4], 'little'); return json.loads(raw[4:4 + n]), np.frombuffer(raw, dtype='<f4', offset=4 + n)
def when(d): y, m, q = map(int, d.split('-')); return calendar.timegm((y, m, q, 0, 0, 0)) * 1000
h, D = table(sys.argv[1]); N, T0, syms, H = h['N'], h['T0'], h['syms'], 36e5; S = len(syms); D = D.reshape(S, len(h['F']), N); F = lambda s, f: D[s, h['F'].index(f)].astype('f8')
at = [round((t - T0) / H) for t in h['mStart']]; hours = np.arange(N); A, B = (max(at[3], min(N, round((when(d) - T0) / H))) for d in sys.argv[3:5])
def back(a, k): o = np.full(a.shape, np.nan); o[..., k:] = a[..., :a.shape[-1] - k]; return o

# the list of each hour: that month's coins that traded $5M a day or more in the month before
on = np.zeros((S, N), bool)
for m in range(1, len(h['uni'])):
    for s in h['uni'][m]: on[s, at[m]:at[m + 1] if m + 1 < len(h['uni']) else N] = np.nansum(F(s, 'qv')[at[m - 1] + 1:at[m] + 1]) / (at[m] - at[m - 1]) * 24 >= 5e6
P = np.full((S, N), np.nan); born = np.zeros(S, int)
for s in range(S): p = F(s, 'px'); ok = p > 0; born[s] = ok.argmax(); j = np.maximum.accumulate(np.where(ok, hours, -1)); P[s] = np.where(j >= 0, p[np.maximum(j, 0)], np.nan); on[s] &= ok

# the books: within 5% of the price, once a day, dollars of the bids and of the asks. The readings of a day are known at 01:00 UTC, or LATE hours after its midnight
C = {}
for f in sys.argv[2].split(','):
    g, x = table(f); W = len(g['cols']); x = x.reshape(len(g['m']), g['ND'], W); first, ND = g['D0'], g['ND']; c = {q: k for k, q in enumerate(g['cols'])}
    for (s, name), v in zip(g['m'], x):
        assert syms[s] == name; v = v.astype('f8'); bid, ask = v[:, c['b5']].copy(), v[:, c['a5']].copy(); none = ~((v[:, c['n']] >= 20) & (bid > 0) & (ask > 0)); bid[none] = ask[none] = np.nan
        there = np.flatnonzero(~none); again = there[1:][(np.diff(bid[there]) == 0) & (np.diff(ask[there]) == 0)]; bid[again] = ask[again] = np.nan; C[s] = (bid, ask)   # a reading that only repeats the last one is none
off = round(first * 24 - T0 / H); last = np.minimum(ND - 1, np.floor((hours - off - int(os.environ.get('LATE', 1))) / 24).astype(int))
def usual(v):   # the average of the 30 days before, of which 20 must be there
    return np.array([np.nanmean(v[max(0, d - 30):d]) if np.isfinite(v[max(0, d - 30):d]).sum() >= 20 else np.nan for d in range(ND)])
def state(s, name):   # on or off after the readings of each day; the price has its say at the hour itself
    bid, ask = C[s]; part = bid / (bid + ask)
    if name.startswith('bids only'): return part <= float(name.split()[2])
    if name.startswith('bids +'): return part - usual(part) >= float(name[6:].split(',')[0])
    if name.startswith('bids -'): return part - usual(part) <= -float(name[6:])
    if name.startswith('bids '): return part >= float(name.split()[1])
    if ' book ' in name: return np.isfinite(part)   # these two are settled hour by hour, next to what the coin has traded
    x = float(name.split()[-1])
    if name.startswith('thicker'): return np.log2((bid + ask) / usual(bid + ask)) >= x
    if name.startswith('thinner'): return np.log2((bid + ask) / usual(bid + ask)) <= -x
    if name.startswith('high, bids leaving'): return np.log2(bid / usual(bid)) <= -x
    raise ValueError(name)
def way(name): return -1 if name.startswith(('bids only', 'bids -', 'high', 'thinner', 'thin book')) else 1
def high(s):   # where the price stands between the lowest and the highest of 90 days
    hi, lo = (getattr(pd.Series(np.where(F(s, f) > 0, F(s, f), np.nan)).rolling(2160, min_periods=1), w)().to_numpy() for f, w in (('hi', 'max'), ('lo', 'min'))); return (F(s, 'px') - lo) / (hi - lo)

L1 = np.zeros((S, N)); L1[:, 1:] = np.log(P[:, 1:] / P[:, :-1]); L1 = np.nan_to_num(L1); a1, a2 = np.cumsum(L1, 1), np.cumsum(L1 ** 2, 1); wide = np.sqrt(np.maximum(0, (a2 - np.nan_to_num(back(a2, 168))) / 168 - ((a1 - np.nan_to_num(back(a1, 168))) / 168) ** 2)); wide[hours[None] - born[:, None] < 168] = np.nan; del L1, a1, a2
def place(v): u, j, c = np.unique(v, return_inverse=True, return_counts=True); e = np.cumsum(c); return (e - (c + 1) / 2)[j]
def near(s, i):   # the others on the list, in the order of the month's list, its twins and its peers
    L = np.array([x for x in h['uni'][np.searchsorted(at, i, side='right') - 1] if on[x, i]]); w = wide[L, i]; r1, r7 = P[L, i] / P[L, i - 24] - 1, P[L, i] / P[L, i - 168] - 1; ok = np.isfinite(w) & np.isfinite(r1) & np.isfinite(r7); T = L[ok]; tw = pe = None
    if s in T and len(T) >= 30: R = np.array([place(x[ok]) for x in (w, r1, r7)]); k = list(T).index(s); d = ((R - R[:, [k]]) ** 2).sum(0); tw = np.array([T[q] for q in np.argsort(d, kind='stable') if T[q] != s][:12])
    V = L[~np.isnan(w)]; V = V[np.argsort(wide[V, i], kind='stable')]
    if s in V and len(V) >= 21: k = list(V).index(s); a = max(0, min(k - 10, len(V) - 21)); pe = np.array([x for x in V[a:a + 21] if x != s])
    return L[L != s], tw, pe
def z(w, t): b = {}; [b.__setitem__(q, b.get(q, 0) + x - .5) for x, q in zip(w, t)]; return (sum(w) - len(w) / 2) / max(len(w) / 4, sum(v * v for v in b.values())) ** .5

print(f'{len(C)} coins; {sys.argv[3]} to {sys.argv[4]}'); mates = {}
for name in sys.argv[5].split(';'):
    ev = []
    for s in sorted(C):
        y = state(s, name); yes = np.where(last >= 0, y[np.maximum(last, 0)], False); was = -10 ** 9; week = P[s] / back(P[s], 168) - 1
        if name.endswith('flat'): yes &= np.abs(week) <= .05
        if name.startswith('high'): yes &= high(s) >= 2 / 3
        if ' book ' in name:
            q = F(s, 'qv'); ok = np.isfinite(q); c, k = (np.concatenate([[0.0], np.cumsum(v, dtype='f8')]) for v in (np.where(ok, q, 0), ok)); day = np.full(N, np.nan); day[719:] = np.where(k[720:] - k[:-720] >= 648, (c[720:] - c[:-720]) / 30, np.nan)
            there = np.where(last >= 0, (C[s][0] + C[s][1])[np.maximum(last, 0)], np.nan) / day; x = float(name.split()[-1]); yes &= there <= x if name.startswith('thin') else there >= x
        for i in np.flatnonzero(yes & on[s] & (hours >= A) & (hours < B)):
            if i - was > 24: ev.append((s, int(i)))
            was = i
    for k in (24, 72, 168):
        W, t, c = ([], [], []), ([], [], []), 0
        for s, i in ev:
            if i + k >= min(N, B) or on[:, i].sum() < 6: continue
            c += 1; M = mates.get((s, i)) or mates.setdefault((s, i), near(s, i)); me = P[s, i + k] / P[s, i] - 1
            for q in range(3):
                if M[q] is None: continue
                d = (me - np.median(P[M[q], i + k] / P[M[q], i] - 1)) * way(name); W[q].append(1 if d > 0 else 0 if d < 0 else .5); t[q].append(i // k)
        print(f'{name:<36} {k:>3}h n={c:>5}' + ''.join(f' | {q} {sum(w) / len(w) * 100:.1f}% z {z(w, b):.1f}' if w else f' | {q} -' for q, w, b in zip(('list', 'twins', 'peers'), W, t)))
