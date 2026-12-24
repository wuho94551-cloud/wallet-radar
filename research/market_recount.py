# Counts the lines of market_test.mjs again, written apart from it. Usage: market_recount.py <market.json.gz>
import sys, json, gzip, calendar, numpy as np
np.seterr(all='ignore')
G = json.load(gzip.open(sys.argv[1])); A, Z = G['D0'], G['D1']; N = Z - A; days = np.arange(N); MONEY = set('USDT USDC USD1 USDE USDS USDG RLUSD PYUSD EURC JPYC XAUT'.split())
def grid(rows):
    p, q = np.full(N, np.nan), np.zeros(N)
    for d, a, b in rows:
        if A <= d < Z: p[d - A], q[d - A] = a, b
    return p, q
Up, Bn = ({c: grid(r) for c, r in G[k].items()} for k in ('up', 'bn'))
r = sorted((calendar.timegm((*map(int, d.split('-')), 0, 0, 0)) // 86400 - A, v) for d, v in G['fx'].items()); k = np.searchsorted([d for d, _ in r], days, side='right') - 1; won = np.array([v for _, v in r])[k]
def tail(a, n):   # average of the last n days, nine of ten of them needed
    ok = ~np.isnan(a); s, c = np.concatenate([[0.0], np.cumsum(np.where(ok, a, 0))]), np.concatenate([[0], np.cumsum(ok)]); b = np.maximum(days + 1 - n, 0); m = c[days + 1] - c[b]; return np.where(m >= n * .9, (s[days + 1] - s[b]) / m, np.nan)
def held(p): j = np.maximum.accumulate(np.where(p > 0, days, -1)); return np.where(j >= 0, p[np.maximum(j, 0)], np.nan)
prem = {c: Up[c][0] / (Bn[c][0] * won) - 1 for c in Up if c in Bn and c not in MONEY}; prem = {c: p for c, p in prem.items() if abs(np.nanmedian(p)) < .12}
q = {c: tail(Bn[c][1], 7) for c in Bn}; names = [c for c in prem if c != 'BTC']; T = np.array([np.where((tail(Up[c][1], 7) / won >= 1e6) & (q[c] >= 1e6), prem[c], np.nan) for c in names]); alts = np.where((~np.isnan(T)).sum(0) >= 5, np.nanmedian(T, 0), np.nan)
ua, ba = sum(v for c, (_, v) in Up.items() if c not in MONEY), sum(v for _, v in Bn.values()); nz = lambda a: np.where(a > 0, a, np.nan); u7 = tail(nz(ua), 7); prev = np.full(N, np.nan); prev[7:] = tail(nz(ua), 90)[:-7]
X = {'btc': tail(prem['BTC'], 3), 'alts': tail(alts, 3), 'won': u7 / prev, 'part': u7 / won / tail(nz(ba), 7)}
def top(x):
    o = np.full(N, np.nan)
    for d in range(N):
        w = x[max(0, d - 365):d]; w = w[~np.isnan(w)]
        if x[d] == x[d] and len(w) >= 180: o[d] = (w < x[d]).mean() >= .9
    return o
H = {c: held(Bn[c][0]) for c in Bn}; cut = calendar.timegm((2022, 1, 1, 0, 0, 0)) // 86400 - A
def later(h):
    m, b = np.full(N, np.nan), np.full(N, np.nan); M, Q = np.array([H[c] for c in H]), np.array([q[c] for c in H]); e = days[:N - h]; g = np.where((Q[:, e] >= 5e6) & (M[:, e] > 0), M[:, e + h] / M[:, e] - 1, np.nan)
    m[e] = np.where((~np.isnan(g)).sum(0) >= 5, np.nanmedian(g, 0), np.nan); b[e] = H['BTC'][e + h] / H['BTC'][e] - 1; return {'coin': m, 'BTC': b}
R = {h: later(h) for h in (7, 30, 90)}
for name, x in X.items():
    hi = top(x)
    for h in R:
        for w in ('coin', 'BTC'):
            d = np.flatnonzero(~np.isnan(hi) & ~np.isnan(R[h][w])); o, v = hi[d].astype(bool), R[h][w][d]; gap = lambda o, s=slice(None): v[s][o[s]].mean() - v[s][~o[s]].mean(); g = gap(o); L = len(d)
            s = [gap(np.roll(o, -k)) for k in range(90, L - 89)]; f = lambda v: '-' if v != v else f'{v * 100:+.1f}%'
            print(f'{name:<5} {h:>2} days {w:<4} high {o.sum()} {f(v[o].mean())} others {(~o).sum()} {f(v[~o].mean())} gap {f(g)} until 2021 {f(gap(o, d < cut))} since 2022 {f(gap(o, d >= cut))} shifts as bad {np.mean(np.array(s) <= g) * 100:.1f}%')
