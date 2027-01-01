# Counts conditions of supply_test.mjs again, written apart from it: how often each came up and how often it was right, against the middle of the list, its twins and its peers.
# Usage: supply_recount.py <hist.bin> <supply.bin> <first day> <day after the last> '<name;name;...>'        names as in supply_test.mjs, and `top 90d`: every day the fifth that grew most
import sys, re, json, calendar, datetime as dt, numpy as np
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

# the number of coins at the end of each day, known two hours after midnight
g, X = table(sys.argv[2]); ND = g['ND']; X = X.reshape(len(g['coins']), ND).astype('f8'); off = round(g['D0'] * 24 - T0 / H); last = np.floor((hours - off - 2) / 24).astype(int) - 1; C = {c['j']: X[q] for q, c in enumerate(g['coins'])}
def more(x, n): o = np.full(ND, np.nan); o[n:] = x[n:] / x[:-n] - 1; o[~np.isfinite(o)] = np.nan; return o
def same(d, k):   # the same day of the month k months on, the month's last day when it has no such day
    t = dt.date(1970, 1, 1) + dt.timedelta(days=int(g['D0'] + d)); m = t.year * 12 + t.month - 1 + k; y, m = m // 12, m % 12 + 1; return (dt.date(y, m, min(t.day, calendar.monthrange(y, m)[1])) - dt.date(1970, 1, 1)).days - g['D0']
def due(x):   # day -> growth to expect on it
    one = more(x, 1); o = {}
    def around(d): v = [one[k] for k in range(d - 2, d + 3) if 0 <= k < ND and np.isfinite(one[k])]; return max(v) if v else None
    for d in range(ND):
        if not one[d] > 0: continue
        p, q = around(same(d, -1)), around(same(d, -2))
        if p is None or q is None: continue
        v = min(one[d], p, q)
        if v > 0: o[same(d, 1)] = max(v, o.get(same(d, 1), 0))
    return o
def state(s, name):   # on or off at the end of each day
    x = C[s]; m = re.fullmatch(r'(grew|shrank) (\d+)d (\d+)%', name)
    if m: v = more(x, int(m[2])); return v >= int(m[3]) / 100 if m[1] == 'grew' else v <= -int(m[3]) / 100
    m = re.fullmatch(r'due in (\d+)d (\d+)%', name); w = due(x); o = np.zeros(ND, bool)
    for d in range(ND): o[d] = any(w.get(d + k, 0) >= int(m[2]) / 100 for k in range(1, int(m[1]) + 1))
    return o

L1 = np.zeros((S, N)); L1[:, 1:] = np.log(P[:, 1:] / P[:, :-1]); L1 = np.nan_to_num(L1); a1, a2 = np.cumsum(L1, 1), np.cumsum(L1 ** 2, 1); wide = np.sqrt(np.maximum(0, (a2 - np.nan_to_num(back(a2, 168))) / 168 - ((a1 - np.nan_to_num(back(a1, 168))) / 168) ** 2)); wide[hours[None] - born[:, None] < 168] = np.nan; del L1, a1, a2
def place(v): u, j, c = np.unique(v, return_inverse=True, return_counts=True); e = np.cumsum(c); return (e - (c + 1) / 2)[j]
def near(s, i):   # the others on the list, its twins and its peers
    L = np.flatnonzero(on[:, i]); w = wide[L, i]; r1, r7 = P[L, i] / P[L, i - 24] - 1, P[L, i] / P[L, i - 168] - 1; ok = np.isfinite(w) & np.isfinite(r1) & np.isfinite(r7); T = L[ok]; tw = pe = None
    if s in T and len(T) >= 30: R = np.array([place(x[ok]) for x in (w, r1, r7)]); k = list(T).index(s); d = ((R - R[:, [k]]) ** 2).sum(0); tw = np.array([T[q] for q in np.argsort(d, kind='stable') if T[q] != s][:12])
    V = L[~np.isnan(w)]; V = V[np.argsort(wide[V, i], kind='stable')]
    if s in V and len(V) >= 21: k = list(V).index(s); a = max(0, min(k - 10, len(V) - 21)); pe = np.array([x for x in V[a:a + 21] if x != s])
    return L[L != s], tw, pe
def z(w, t): b = {}; [b.__setitem__(q, b.get(q, 0) + x - .5) for x, q in zip(w, t)]; return (sum(w) - len(w) / 2) / max(len(w) / 4, sum(v * v for v in b.values())) ** .5

print(f'{len(C)} coins; {sys.argv[3]} to {sys.argv[4]}'); mates = {}
for name in sys.argv[5].split(';'):
    way = 1 if name.startswith('shrank') else -1; ev = []
    if name.startswith('top '):
        n = int(name[4:-1]); G = {s: more(C[s], n) for s in C}
        for i in range(-(-A // 24) * 24 + 4, B, 24):
            L = sorted(((G[s][last[i]], s) for s in C if on[s, i] and last[i] >= 0 and np.isfinite(G[s][last[i]])), key=lambda x: -x[0]); ev += [(s, i) for _, s in L[:len(L) // 5]]
    else:
        for s in sorted(C):
            y = state(s, name); yes = np.where(last >= 0, y[np.maximum(last, 0)], False); was = -10 ** 9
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
                d = (me - np.median(P[M[q], i + k] / P[M[q], i] - 1)) * way; W[q].append(1 if d > 0 else 0 if d < 0 else .5); t[q].append(i // k)
        print(f'{name:<26} {k:>3}h n={c:>5}' + ''.join(f' | {q} {sum(w) / len(w) * 100:.1f}% z {z(w, b):.1f}' if w else f' | {q} -' for q, w, b in zip(('list', 'twins', 'peers'), W, t)))
