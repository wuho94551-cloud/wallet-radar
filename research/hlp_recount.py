# Counts conditions of hlp_test.mjs again, written apart from it: how often each came up and how often it was right, against the middle of the list, its twins and its peers.
# Usage: hlp_recount.py <hist.bin> <directory of hlp_fetch.mjs> <first day> <day after the last> '<name;name;...>'        names as in hlp_test.mjs
import sys, re, json, gzip, glob, calendar, numpy as np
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

# what HLP held: day by day, all vaults together, in coins; the price and the trading on Hyperliquid next to it. A day is known one hour after midnight
first, ND = when('2023-05-01') // 86400000, (when('2026-12-01') - when('2023-05-01')) // 86400000; off = round(first * 24 - T0 / H); last = np.minimum(ND - 1, np.floor((hours - off - 1) / 24).astype(int) - 1)
load = lambda f: json.load(gzip.open(f)); vol = load(sys.argv[2] + '/volume.json.gz'); held = {}
for f in sorted(glob.glob(sys.argv[2] + '/hlp-*.json.gz')):
    k = load(f)
    for d, c, q, _ in k['rows']:
        if 0 <= d - first < ND: a = held.setdefault(k['coins'][c], np.full(ND, np.nan)); a[d - first] = np.nan_to_num(a[d - first]) + q
C = {}
for c, p in held.items():
    if c not in vol: continue
    kilo = bool(re.match('k[A-Z]', c)); tries = ['1000' + c[1:], c[1:]] if kilo else [c, '1000' + c]; s = next((syms.index(n + 'USDT') for n in tries if n + 'USDT' in syms), None)
    if s is None: continue
    px, usd = np.full(ND, np.nan), np.full(ND, np.nan)
    for d, x, v in vol[c]:
        if 0 <= d - first < ND: px[d - first], usd[d - first] = x, v
    ends = off + (np.arange(ND) + 1) * 24; ok = (ends >= 0) & (ends < N); ref = np.where(ok, F(s, 'px')[np.clip(ends, 0, N - 1)], np.nan); r = np.log10(px / ref)[(px > 0) & (ref > 0)]
    if not len(r) or abs(np.median(r) - np.round(np.median(r))) > .02: continue
    usual = np.array([np.nanmean(usd[max(0, d - 29):d + 1]) if np.isfinite(usd[max(0, d - 29):d + 1]).sum() >= 20 else np.nan for d in range(ND)]); usual[~(usual > 0)] = np.nan
    C[s] = dict(name=c, held=p, px=px, usual=usual)
def moved(c, n): return (c['held'] - back(c['held'], n)) * c['px'] / c['usual']
def edge(c, K):   # -1: lower than on each of the K days before, 1: higher
    p = c['held']; o = np.zeros(ND)
    for d in range(K, ND):
        w = p[d - K:d]; w = w[np.isfinite(w)]
        if len(w) >= K * .8 and np.isfinite(p[d]): o[d] = -1 if p[d] < w.min() else 1 if p[d] > w.max() else 0
    return o
def state(s, name):   # on or off after each day, and whether the price has a say at the hour itself
    c = C[s]; size = c['held'] * c['px'] / c['usual']
    m = re.fullmatch(r'crowd (long|short) ([\d.]+)', name)
    if m: return size <= -float(m[2]) if m[1] == 'long' else size >= float(m[2])
    m = re.fullmatch(r'crowd (long|short) as never in (\d+)d', name)
    if m: return (edge(c, int(m[2])) < 0) & (size < 0) if m[1] == 'long' else (edge(c, int(m[2])) > 0) & (size > 0)
    m = re.fullmatch(r'crowd (bought|sold) ([\d.]+) in (\d)d(?:, price (?:flat|held))?', name); v = moved(c, int(m[3])); return v <= -float(m[2]) if m[1] == 'bought' else v >= float(m[2])
def way(name): return 1 if 'short' in name or 'sold' in name or 'flat' in name else -1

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
    ev = []
    for s in sorted(C):
        y = state(s, name); yes = np.where(last >= 0, y[np.maximum(last, 0)], False); was = -10 ** 9; week = P[s] / back(P[s], 168) - 1
        if name.endswith('flat'): yes &= np.abs(week) <= .05
        if name.endswith('held'): yes &= week >= -.02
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
