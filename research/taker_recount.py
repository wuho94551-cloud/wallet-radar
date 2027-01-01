# Counts conditions of taker_test.mjs again, written apart from it: how often each came up and how often it was right, against the middle of the list, its twins and its peers.
# Usage: taker_recount.py <hist.bin> <taker.bin> <first day> <day after the last> '<name;name;...>'        names as in taker_test.mjs, `OBV high, price low 1` and so on
# A name that begins with @ is taken from the file CASES (recount_rules.py), e.g. '@single with;@single without'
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

# what the spot market did, hour by hour, next to the futures market
g, X = table(sys.argv[2]); K = len(g['cols']); X = X.reshape(len(g['m']), K, N); C = {m['j']: X[q] for q, m in enumerate(g['m'])}; B90 = 2160
def R(x, n): c = np.concatenate([[0], np.cumsum(np.nan_to_num(x))]); o = np.full(N, np.nan); o[n - 1:] = c[n:] - c[:-n]; return o     # the sum of the last n hours
def was(x, n): o = np.full(N, np.nan); o[n:] = x[:-n]; return o
def against(a, b, seen, n):   # a/b over n hours, and over the 90 days before them
    fine = (R(seen, n) >= .9 * n) & (was(R(seen, B90), n) >= B90 / 3); x, y = R(a, n) / R(b, n), was(R(a, B90), n) / was(R(b, B90), n); x[~fine] = np.nan; return x, y
def state(s, name):   # on or off at every hour
    what, x = name.rsplit(' ', 1); x = float(x); px, q, tb, cnt = C[s].astype('f8'); Q, T = F(s, 'qv'), F(s, 'tb'); p = P[s]; here = np.where(q >= 0, 1., np.nan); there = np.where((Q >= 0) & (T >= 0), 1., np.nan); both = np.where((q >= 0) & (Q >= 0), 1., np.nan)
    live = (R(q, 720) >= 30e6) & (R(here, 720) >= 648); mv = lambda n: p / was(p, n) - 1
    def spot(n): a, b = against(2 * tb - q, q, here, n); return a - b
    def fut(n): a, b = against(2 * T - Q, Q, there, n); return a - b
    def part(n): a, b = against(q * both, (q + Q) * both, both, n); return a / b
    def loc(): hi, lo = (getattr(pd.Series(np.where(F(s, f) > 0, F(s, f), np.nan)).rolling(B90, min_periods=1), w)().to_numpy() for f, w in (('hi', 'max'), ('lo', 'min'))); return (F(s, 'px') - lo) / (hi - lo)
    if what == 'bought 90d': m = np.where(R(here, B90) >= .9 * B90, R(2 * tb - q, B90) / R(q, B90), np.nan); on_ = np.ones(N, bool)
    elif what.startswith('bought'): n = {'3d': 72, '7d': 168, '30d': 720}[what.split()[1].strip(',')]; m = spot(n); on_ = mv(168) <= -.1 if 'falling' in what else np.abs(mv(n)) <= {72: .03, 168: .05, 720: .1}[n]
    elif what == 'sold 7d, holds': m = -spot(168); on_ = np.abs(mv(168)) <= .05
    elif what == 'more than futures 7d': m = spot(168) - fut(168); on_ = np.abs(mv(168)) <= .05
    elif what == 'spot share up 7d': m = part(168); on_ = np.abs(mv(168)) <= .05
    elif what == 'bigger trades 7d': a, b = against(q, cnt, here, 168); m = a / b; on_ = (np.abs(mv(168)) <= .05) & (spot(168) > 0)
    elif what == '매집봉': m = pd.Series(F(s, 'hi')).rolling(24, min_periods=1).max().to_numpy() / was(p, 24) - 1; on_ = (np.abs(mv(24)) <= .03) & (R(q, 24) / (was(R(q, 720), 24) / 30) >= 3)
    elif what == 'OBV high, price low':
        day = R(q, 24); step = np.sign(px - was(px, 24)) * day; m = np.full(N, np.nan); on_ = loc() <= .5
        for i in np.flatnonzero(on_ & live & on[s] & (np.arange(N) >= B90 + 24)):
            d = step[i - 24 * np.arange(89)]; d = d[np.isfinite(d)]; rest = -np.cumsum(d); m[i] = (1 + (rest <= 0).sum()) / (1 + len(d)) if len(d) >= 59 else np.nan
    elif what == 'high, sold 7d': m = -spot(168); on_ = (loc() >= 2 / 3) & (mv(168) >= .05)
    elif what == 'up without spot 3d': m = 1 / part(72); on_ = mv(72) >= .1
    elif what == 'up on futures 3d': m = fut(72) - spot(72); on_ = mv(72) >= .1
    return live & on_ & (m >= x)

L1 = np.zeros((S, N)); L1[:, 1:] = np.log(P[:, 1:] / P[:, :-1]); L1 = np.nan_to_num(L1); a1, a2 = np.cumsum(L1, 1), np.cumsum(L1 ** 2, 1); wide = np.sqrt(np.maximum(0, (a2 - np.nan_to_num(back(a2, 168))) / 168 - ((a1 - np.nan_to_num(back(a1, 168))) / 168) ** 2)); wide[hours[None] - born[:, None] < 168] = np.nan; del L1, a1, a2
def place(v): u, j, c = np.unique(v, return_inverse=True, return_counts=True); e = np.cumsum(c); return (e - (c + 1) / 2)[j]
def near(s, i):   # the others on the list, in the order of the month's list, so that of two coins as close to it the same one is taken as in backtest.mjs; its twins and its peers
    L = np.array([x for x in h['uni'][np.searchsorted(at, i, side='right') - 1] if on[x, i]]); w = wide[L, i]; r1, r7 = P[L, i] / P[L, i - 24] - 1, P[L, i] / P[L, i - 168] - 1; ok = np.isfinite(w) & np.isfinite(r1) & np.isfinite(r7); T = L[ok]; tw = pe = None
    if s in T and len(T) >= 30: R = np.array([place(x[ok]) for x in (w, r1, r7)]); k = list(T).index(s); d = ((R - R[:, [k]]) ** 2).sum(0); tw = np.array([T[q] for q in np.argsort(d, kind='stable') if T[q] != s][:12])
    V = L[~np.isnan(w)]; V = V[np.argsort(wide[V, i], kind='stable')]
    if s in V and len(V) >= 21: k = list(V).index(s); a = max(0, min(k - 10, len(V) - 21)); pe = np.array([x for x in V[a:a + 21] if x != s])
    return L[L != s], tw, pe
def z(w, t): b = {}; [b.__setitem__(q, b.get(q, 0) + x - .5) for x, q in zip(w, t)]; return (sum(w) - len(w) / 2) / max(len(w) / 4, sum(v * v for v in b.values())) ** .5

print(f'{len(C)} coins; {sys.argv[3]} to {sys.argv[4]}'); mates = {}
for name in sys.argv[5].split(';'):
    way = -1 if name.startswith(('high', 'up ', '@')) else 1; ev = [(s, i) for s, i in json.load(open(os.environ['CASES'])).get(name[1:], []) if A <= i < B] if name[0] == '@' else []
    for s in sorted(C) if name[0] != '@' else []:
        yes = state(s, name); was_ = -10 ** 9
        for i in np.flatnonzero(yes & on[s] & (hours >= A) & (hours < B)):
            if i - was_ > 24: ev.append((s, int(i)))
            was_ = i
    for k in (24, 72, 168):
        W, t, c = ([], [], []), ([], [], []), 0
        for s, i in ev:
            if i + k >= min(N, B) or on[:, i].sum() < 6: continue
            c += 1; M = mates.get((s, i)) or mates.setdefault((s, i), near(s, i)); me = P[s, i + k] / P[s, i] - 1
            for q in range(3):
                if M[q] is None: continue
                d = (me - np.median(P[M[q], i + k] / P[M[q], i] - 1)) * way; W[q].append(1 if d > 0 else 0 if d < 0 else .5); t[q].append(i // k)
        print(f'{name:<26} {k:>3}h n={c:>5}' + ''.join(f' | {q} {sum(w) / len(w) * 100:.1f}% z {z(w, b):.1f}' if w else f' | {q} -' for q, w, b in zip(('list', 'twins', 'peers'), W, t)))
