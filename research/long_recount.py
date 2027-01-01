# Counts long_test.mjs again, written apart from it: the tenth of the coins with the highest and the lowest value of each measure, and how often they were ahead of similar coins 30 days later.
# Usage: long_recount.py <hist.bin> <first day> <day on which the last 30 days must be over> [taker.bin|-] [supply.bin|-] [hold.bin|-] [name;name]
import os, sys, json, calendar, warnings, numpy as np, pandas as pd
np.seterr(all='ignore'); warnings.simplefilter('ignore')
def table(f):
    raw = open(f, 'rb').read(); n = int.from_bytes(raw[:4], 'little'); return json.loads(raw[4:4 + n]), np.frombuffer(raw, dtype='<f4', offset=4 + n)
def when(d): y, m, q = map(int, d.split('-')); return calendar.timegm((y, m, q, 0, 0, 0)) * 1000
opt = dict(enumerate(sys.argv)); more = lambda k: opt.get(k) if opt.get(k, '-') != '-' else None
h, D = table(sys.argv[1]); N, T0, syms, H = h['N'], h['T0'], h['syms'], 36e5; S = len(syms); D = D.reshape(S, len(h['F']), N); F = lambda s, f: D[s, h['F'].index(f)].astype('f8'); at = [round((t - T0) / H) for t in h['mStart']]; hours = np.arange(N)

# the list of each month: coins that traded $5M a day or more in the month before; and prices carried over gaps
on = np.zeros((S, N), bool)
for m in range(1, len(h['uni'])):
    for s in h['uni'][m]: on[s, at[m]:at[m + 1] if m + 1 < len(h['uni']) else N] = np.nansum(F(s, 'qv')[at[m - 1] + 1:at[m] + 1]) / (at[m] - at[m - 1]) * 24 >= 5e6
P = np.full((S, N), np.nan)
for s in range(S): p = F(s, 'px'); ok = p > 0; j = np.maximum.accumulate(np.where(ok, hours, -1)); P[s] = np.where(j >= 0, p[np.maximum(j, 0)], np.nan); on[s] &= ok

# one column a day: the 24 rows that end at 10:00 UTC
ND = (N - 11) // 24 + 1; hr = 10 + 24 * np.arange(ND)
def days(a, ok, how):   # a: one coin by the hour; the first day has no 24 hours behind it
    x = np.where(ok, a, np.nan)[11:hr[-1] + 1].reshape(-1, 24); n = np.isfinite(x).sum(1); f = {'sum': np.nansum, 'mean': np.nanmean, 'max': np.nanmax, 'min': np.nanmin}[how](x, 1); return np.concatenate([[np.nan], np.where(n >= 20, f, np.nan)])
Z = lambda: np.full((S, ND), np.nan); q, hi, lo, fu, oi, ls, sq, sn = (Z() for _ in range(8)); px = P[:, hr].copy(); px[:, 0] = np.nan
for s in range(S):
    v, a, b, f = F(s, 'qv'), F(s, 'hi'), F(s, 'lo'), F(s, 'fund'); ok = np.isfinite(v) & (a > 0) & (b > 0); q[s], hi[s], lo[s], fu[s] = days(v, ok, 'sum'), days(a, ok, 'max'), days(b, ok, 'min'), days(f, np.isfinite(f), 'mean')
    for o, x in ((oi, F(s, 'oi')), (ls, F(s, 'gl'))): y = x[hr[1:] - 11]; o[s, 1:] = np.where(y > 0, y, np.nan)
ls = ls / (1 + ls); rng = np.log(hi / lo)
if more(4):
    g, X = table(more(4)); X = X.reshape(len(g['m']), len(g['cols']), N)
    for k, c in enumerate(g['m']): v, b = (X[k, g['cols'].index(n)].astype('f8') for n in ('qv', 'tb')); ok = np.isfinite(v) & np.isfinite(b); sq[c['j']] = days(v, ok, 'sum'); sn[c['j']] = days(2 * b - v, ok, 'sum')
def avg(a, n, least, full=True): o = pd.DataFrame(a.T).rolling(n, min_periods=least).mean().to_numpy().T.copy(); o[:, :n - 1] = np.nan; return o
def ago(a, n): o = np.full(a.shape, np.nan); o[:, n:] = a[:, :-n]; return o
def top(a, n, least): return pd.DataFrame(a.T).rolling(n, min_periods=least).max().to_numpy().T
def place(a): hi_, lo_ = top(a, 90, 85), -top(-a, 90, 85); return (a - lo_) / (hi_ - lo_)
wide, r7, r30 = avg(rng, 30, 27), px / ago(px, 7) - 1, px / ago(px, 30) - 1; rise = px / ago(px, 1) - 1; flow = np.zeros((S, ND)); flow[:, 1:] = np.nan_to_num(np.sign(px[:, 1:] - px[:, :-1]) * q[:, 1:]); obv = np.cumsum(flow, 1)
M = {'risen30': r30, 'risen90': px / ago(px, 90) - 1, 'jump': top(rise, 30, 30), 'high': px / top(hi, 90, 85), 'squeeze': wide / ago(avg(rng, 90, 80), 30), 'wakes': avg(q, 7, 6) / ago(avg(q, 90, 80), 7),
     'obv': np.where(avg(q, 90, 85) > 0, place(obv) - place(px), np.nan), 'bought': np.where(avg(sq, 30, 27) >= 1e6, avg(sn, 30, 27) / avg(sq, 30, 27), np.nan), 'funding': avg(fu, 30, 27), 'oi': oi / ago(oi, 30) - 1,
     'levered': oi * px / avg(q, 30, 27), 'crowd': avg(ls, 7, 5) - ago(avg(ls, 90, 80), 7), 'supply': Z(), 'held': Z()}
if more(5):
    g, X = table(more(5)); n = g['ND']; X = X.reshape(len(g['coins']), n).astype('f8'); e = np.floor((hr - round(g['D0'] * 24 - T0 / H) - 2) / 24).astype(int) - 1; ok = (e >= 90) & (e < n)
    for k, c in enumerate(g['coins']): x = np.where(X[k] > 0, X[k], np.nan); M['supply'][c['j'], ok] = x[e[ok]] / x[e[ok] - 90] - 1
if more(6):   # as in holdings_recount.py
    g, X = table(more(6)); cells, n = g['cells'], g['ND']; X = X.reshape(len(cells), n).astype('f8'); off = round(g['D0'] * 24 - T0 / H); step = np.full(X.shape, np.nan); step[:, 1:] = X[:, 1:] / X[:, :-1]; leap = np.zeros(X.shape, bool); groups, by = {}, {}
    for k, c in enumerate(cells): groups.setdefault((c['e'], c['chain']), []).append(k); groups.setdefault(c['e'], []).append(k); by.setdefault(c['j'], []).append(k)
    for l in groups.values():
        if len(l) >= 8: r = step[l]; c = (~np.isnan(r)).sum(0); hit = ((r > 1.2) | (r < .8)).sum(0); leap[np.ix_(l, np.flatnonzero((c >= 8) & (hit * 3 >= c)))] = True
    start = np.full(X.shape, -1)
    for k in range(len(cells)):
        seen, fell, now = None, None, -1; row = X[k]
        for d in np.flatnonzero(~np.isnan(row)):
            v = row[d]
            if seen is None or d - seen[1] > 7 or leap[k, d]: now = d
            elif v < seen[0] / 2: fell, now = (seen[0], d), d
            elif fell and d - fell[1] <= 10 and v > seen[0] * 1.25 and .9 < v / fell[0] < 1.1: fell, now = None, d
            seen = (v, d); start[k, d] = now
    read = np.maximum(0, np.array([w for w in g['when'] if w]).max(0)); known = np.searchsorted(np.maximum.accumulate(off + np.arange(n) * 24 + read + 2), hr, side='right') - 1; i = off + np.arange(n) * 24; there = (i >= 0) & (i < N)
    for s, l in by.items():
        x = X[l]; a = np.full(x.shape, np.nan); a[:, 30:] = x[:, :-30]; use = (a > 0) & (x > 0) & (start[l] <= np.arange(n) - 30); sa, sb = np.where(use, a, 0).sum(0), np.where(use, x, 0).sum(0); p = np.where(there, F(s, 'px')[np.clip(i, 0, N - 1)], np.nan)
        c = np.where((sa * p >= 2e6) & (sb >= np.nansum(x, 0) / 2), sb / sa - 1, np.nan); M['held'][s] = np.where(known >= 30, c[np.maximum(known, 0)], np.nan)

names = opt.get(7, '').split(';') if opt.get(7) else [f'{m} {e}' for m in M for e in ('high', 'low')]; A, B = (round((when(d) - T0) / H) for d in sys.argv[2:4]); A = max(A, at[3]) if at[3] <= A else A
def order(v): u, j, c = np.unique(v, return_inverse=True, return_counts=True); e = np.cumsum(c); return (e - (c + 1) / 2)[j]
R = {k: [] for k in names}
for d in range(ND):
    i = hr[d]
    if i < A or i + 720 >= min(B, N): continue
    u = h['uni'][np.searchsorted(at, i, side='right') - 1]; L = np.array([s for s in u if on[s, i] and np.isfinite(wide[s, d]) and np.isfinite(r30[s, d]) and np.isfinite(r7[s, d])])
    if len(L) < 30: continue
    n = len(L); got = P[L, i + 720] / P[L, i] - 1; W = wide[L, d]; o = np.argsort(W, kind='stable'); pos = np.empty(n, int); pos[o] = np.arange(n); K = np.array([order(x) for x in (W, r30[L, d], r7[L, d])]); mid = {}
    def similar(k, price):
        if (k, price) not in mid:
            if price: a = max(0, min(pos[k] - 10, n - 21)); z = [x for x in o[a:a + 21] if x != k]
            else: z = [x for x in np.argsort(((K - K[:, [k]]) ** 2).sum(0), kind='stable') if x != k][:12]
            mid[k, price] = np.median(got[z])
        return mid[k, price]
    for m in M:
        v = M[m][L, d]; v = np.where(v == 0, 0, np.round(v * 10 ** (6 - np.floor(np.log10(np.abs(v)))) ) / 10 ** (6 - np.floor(np.log10(np.abs(v))))); ok = np.flatnonzero(np.isfinite(v)); price = m in ('risen30', 'risen90', 'jump', 'high', 'squeeze')
        if len(ok) < int(os.environ.get('LEAST', 30)): continue
        x = np.sort(v[ok]); c = int(len(ok) / 10 + .5)
        for e, sel in (('high', ok[v[ok] > x[len(x) - 1 - c]]), ('low', ok[v[ok] < x[c]])):
            if f'{m} {e}' not in R or not len(sel): continue
            s = np.array([np.sign(got[k] - similar(k, price)) for k in sel]); l = np.array([np.sign(got[k] - np.median(np.delete(got, k))) for k in sel]); R[f'{m} {e}'].append((i, (s.mean() + 1) / 2, (l.mean() + 1) / 2, len(sel)))
for k, r in R.items():
    if not r: print(f'{k:<13} nothing'); continue
    i, a, b, c = map(np.array, zip(*r)); out = []
    for x in (a, b): g = pd.Series(x - x.mean()).groupby(i // 720).sum(); g = g.reindex(range(g.index.min(), g.index.max() + 1), fill_value=0).to_numpy(); v = max((g ** 2).sum(), (g ** 2).sum() + (g[1:] * g[:-1]).sum()); out += [x.mean() * 100, (x.mean() - .5) / (v ** .5 / len(x))]
    print(f'{k:<13} days={len(r):>4} n={c.sum():>6} | similar {out[0]:.1f}% t {out[1]:.1f} | list {out[2]:.1f}% t {out[3]:.1f}')
