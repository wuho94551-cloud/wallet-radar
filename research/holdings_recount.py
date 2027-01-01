# Counts conditions of holdings_test.mjs again, written apart from it: how often each came up and how often it was right, against the middle of the list, its twins and its peers.
# Usage: holdings_recount.py <hist.bin> <hold.bin> <first day> <day after the last> '<name;name;...>'        names as in holdings_test.mjs, without the calm and risen ones
import sys, re, json, calendar, numpy as np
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

# what the exchanges hold. start: the day on which a cell began anew, because many others of its exchange jumped, it fell by half, or it came back from such a fall
g, X = table(sys.argv[2]); cells, ND = g['cells'], g['ND']; X = X.reshape(len(cells), ND).astype('f8'); off = round(g['D0'] * 24 - T0 / H); step = np.full(X.shape, np.nan); step[:, 1:] = X[:, 1:] / X[:, :-1]
leap = np.zeros(X.shape, bool); groups = {}
for q, c in enumerate(cells): groups.setdefault((c['e'], c['chain']), []).append(q); groups.setdefault(c['e'], []).append(q)
for l in groups.values():
    if len(l) >= 8: r = step[l]; n = (~np.isnan(r)).sum(0); hit = ((r > 1.2) | (r < .8)).sum(0); leap[np.ix_(l, np.flatnonzero((n >= 8) & (hit * 3 >= n)))] = True
start = np.full(X.shape, -1)
for q in range(len(cells)):
    seen, fell, now = None, None, -1; row = X[q]
    for d in np.flatnonzero(~np.isnan(row)):
        v = row[d]
        if seen is None or d - seen[1] > 7 or leap[q, d]: now = d
        elif v < seen[0] / 2: fell, now = (seen[0], d), d
        elif fell and d - fell[1] <= 10 and v > seen[0] * 1.25 and .9 < v / fell[0] < 1.1: fell, now = None, d
        seen = (v, d); start[q, d] = now
read = np.maximum(0, np.array([w for w in g['when'] if w]).max(0)); from_hour = np.maximum.accumulate(off + np.arange(ND) * 24 + read + 2); day_at = np.searchsorted(from_hour, hours, side='right') - 1

by = {}
for q, c in enumerate(cells): by.setdefault(c['j'], []).append(q)
def change(s, n):   # over n days: in % of what was held, and in days of trading
    l = by[s]; x = X[l]; a, b = np.full(x.shape, np.nan), x; a[:, n:] = x[:, :-n]; t = np.full(ND, np.nan); i = off + np.arange(ND) * 24; ok = (i >= 0) & (i < N); px = np.where(ok, F(s, 'px')[np.clip(i, 0, N - 1)], np.nan)
    use = (a > 0) & (b > 0) & (start[l] <= np.arange(ND) - n); sa, sb, held = np.where(use, a, 0).sum(0), np.where(use, b, 0).sum(0), np.nansum(x, 0); good = (sa * px >= 2e6) & (sb >= held / 2)
    run = np.concatenate([[0.0], np.cumsum(np.nan_to_num(F(s, 'qv')))]); u = np.clip(i, 0, N - 1); usual = np.where(ok & (i >= 720), (run[u + 1] - run[np.maximum(u - 719, 0)]) / 30, np.nan)
    return np.where(good, sb / sa - 1, np.nan), np.where(good & (usual > 0), (sb - sa) * px / usual, np.nan)

L1 = np.zeros((S, N)); L1[:, 1:] = np.log(P[:, 1:] / P[:, :-1]); L1 = np.nan_to_num(L1); a1, a2 = np.cumsum(L1, 1), np.cumsum(L1 ** 2, 1); wide = np.sqrt(np.maximum(0, (a2 - np.nan_to_num(back(a2, 168))) / 168 - ((a1 - np.nan_to_num(back(a1, 168))) / 168) ** 2)); wide[hours[None] - born[:, None] < 168] = np.nan; del L1, a1, a2
def place(v): u, j, c = np.unique(v, return_inverse=True, return_counts=True); e = np.cumsum(c); return (e - (c + 1) / 2)[j]
def near(s, i):   # the others on the list, its twins and its peers
    L = np.flatnonzero(on[:, i]); w = wide[L, i]; r1, r7 = P[L, i] / P[L, i - 24] - 1, P[L, i] / P[L, i - 168] - 1; ok = np.isfinite(w) & np.isfinite(r1) & np.isfinite(r7); T = L[ok]; tw = pe = None
    if s in T and len(T) >= 30: R = np.array([place(x[ok]) for x in (w, r1, r7)]); k = list(T).index(s); d = ((R - R[:, [k]]) ** 2).sum(0); tw = np.array([T[q] for q in np.argsort(d, kind='stable') if T[q] != s][:12])
    V = L[~np.isnan(w)]; V = V[np.argsort(wide[V, i], kind='stable')]
    if s in V and len(V) >= 21: k = list(V).index(s); a = max(0, min(k - 10, len(V) - 21)); pe = np.array([x for x in V[a:a + 21] if x != s])
    return L[L != s], tw, pe
def z(w, t): b = {}; [b.__setitem__(q, b.get(q, 0) + x - .5) for x, q in zip(w, t)]; return (sum(w) - len(w) / 2) / max(len(w) / 4, sum(v * v for v in b.values())) ** .5

print(f'{len(cells)} cells of {len(by)} contracts; {sys.argv[3]} to {sys.argv[4]}'); mates = {}
for name in sys.argv[5].split(';'):
    m = re.fullmatch(r'(leaves|comes) (\d+)d(?: ([\d.]+)%|, ([\d.]+) of a day)', name); way, n, least = (1 if m[1] == 'leaves' else -1), int(m[2]), float(m[3]) / 100 if m[3] else float(m[4]); ev = []
    for s in sorted(by):
        x = change(s, n)[0 if m[3] else 1]; x = np.where(day_at >= 0, x[np.maximum(day_at, 0)], np.nan); yes = (x <= -least) if way > 0 else (x >= least); was = -10 ** 9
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
