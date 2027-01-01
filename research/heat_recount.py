# Counts the lines of heat_test.mjs again, written apart from it. Usage: heat_recount.py <market.json.gz> <heat.json>
import sys, json, gzip, calendar, numpy as np
np.seterr(all='ignore'); import warnings; warnings.filterwarnings('ignore')
G, E = json.load(gzip.open(sys.argv[1])), json.load(open(sys.argv[2])); A, Z = G['D0'], G['D1']; N = Z - A; days = np.arange(N); names = list(G['bn'])
px, usd = np.full((len(names), N), np.nan), np.zeros((len(names), N))
for k, c in enumerate(names):
    for d, p, v in G['bn'][c]:
        if A <= d < Z: px[k, d - A], usd[k, d - A] = p, v
tot = np.cumsum(np.pad(usd, ((0, 0), (1, 0))), 1); week = np.full(px.shape, np.nan); week[:, 6:] = (tot[:, 7:] - tot[:, :-7]) / 7   # days without trading count as zero, so seven are always there
traded = week >= 5e6; j = np.maximum.accumulate(np.where(px > 0, days, -1), 1); held = np.where(j >= 0, np.take_along_axis(px, np.maximum(j, 0), 1), np.nan)
def line(rows): o = np.full(N, np.nan); [o.__setitem__(r[0] - A, r[1]) for r in rows if A <= r[0] < Z]; return o
coins = line([r for r in E['coins'] if r[0] >= calendar.timegm((2020, 6, 1, 0, 0, 0)) // 86400]); mint = np.full(N, np.nan); mint[30:] = coins[30:] / coins[:-30] - 1
wide, jump = np.full(N, np.nan), np.full(N, np.nan)
for d in range(1, N):
    L = np.flatnonzero(traded[:, d] & (px[:, d] > 0)); w = px[L, max(0, d - 89):d + 1]; ok = (w > 0).sum(1) >= 60; lo, hi = np.nanmin(w[ok], 1) if ok.any() else None, np.nanmax(w[ok], 1) if ok.any() else None
    if ok.sum() >= 10: wide[d] = np.where(hi > lo, (px[L[ok], d] - lo) / (hi - lo) >= 2 / 3, False).mean()
    if len(L) >= 10: jump[d] = np.nan_to_num(px[L, d] / px[L, d - 1] - 1 >= .15).mean()
j3 = np.full(N, np.nan); j3[2:] = np.where(np.isnan(jump[2:]) | np.isnan(jump[1:-1]) | np.isnan(jump[:-2]), np.nan, (jump[2:] + jump[1:-1] + jump[:-2]) / 3)
X = dict(greed=line(E['fng']), mint=mint, wide=wide, jump=j3, pay=line(E['pay']))
def end(x):   # 1 above nine tenths of the last 365 days, -1 below nine tenths of them
    o = np.full(N, np.nan)
    for d in range(N):
        w = x[max(0, d - 365):d]; w = w[~np.isnan(w)]
        if x[d] == x[d] and len(w) >= 180: o[d] = 1 if (w < x[d]).sum() / len(w) >= .9 else -1 if (w > x[d]).sum() / len(w) >= .9 else 0
    return o
S = {k: end(x) for k, x in X.items()}; btc = names.index('BTC'); R = {}
for h in (7, 30, 90):
    r = np.full(px.shape, np.nan); r[:, :N - h] = held[:, h:] / held[:, :N - h] - 1; g = np.where(traded & (held > 0), r, np.nan); R[h] = {'coin': np.where((~np.isnan(g)).sum(0) >= 5, np.nanmedian(g, 0), np.nan), 'BTC': r[btc]}
year = lambda y: calendar.timegm((y, 1, 1, 0, 0, 0)) // 86400 - A; f = lambda v: '-' if v != v else f'{v * 100:+.1f}%'
for k, e, way in (('greed', 1, -1), ('wide', 1, -1), ('jump', 1, -1), ('pay', 1, -1), ('mint', -1, -1), ('greed', -1, 1), ('wide', -1, 1), ('pay', -1, 1), ('mint', 1, 1)):
    cut = year(2024 if k in ('pay', 'mint') else 2022)
    for h in R:
        for w in ('coin', 'BTC'):
            d = np.flatnonzero(~np.isnan(S[k]) & ~np.isnan(R[h][w])); o, v = S[k][d] == e, R[h][w][d]; gap = lambda o, s=slice(None): v[s][o[s]].mean() - v[s][~o[s]].mean(); g = gap(o); s = np.array([gap(np.roll(o, -q)) for q in range(90, len(d) - 89)])
            print(f"{'high' if e > 0 else 'low'} {k} {h} {w} | {o.sum()} {f(v[o].mean())} | {(~o).sum()} {f(v[~o].mean())} | gap {f(g)} | {f(gap(o, d < cut))} {f(gap(o, d >= cut))} | {np.mean(s * way >= g * way) * 100:.1f}%")
