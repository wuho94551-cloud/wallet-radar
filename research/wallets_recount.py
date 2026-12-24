# Second count of wallets_test.mjs, written from its wording (numpy, no shared code): the groups, their net buying, the rank correlations
# and the site's signals. python3 wallets_recount.py <numbers.json from wallets_test.mjs> <prices.json.gz> <pos-*.jsonl.gz ...>
import datetime as dt, gzip, json, sys, numpy as np
want = json.load(open(sys.argv[1])); raw = json.load(gzip.open(sys.argv[2]))
dn = lambda y, m, d: (dt.date(y, m, d) - dt.date(1970, 1, 1)).days
A, Z = dn(2025, 7, 1), dn(2026, 12, 26); Q0, Q1 = dn(2025, 10, 1), dn(2026, 12, 14); today = want['today']
names = [c for c in raw if c != 'PAXG']; ix = {c: i for i, c in enumerate(names)}; N = len(names)
P = np.full((N, Z - A), np.nan); V = np.zeros((N, Z - A))
for c in names:
    for d, o, h, l, cl, v in raw[c]['r']:
        if A <= d < min(Z, today): P[ix[c], d - A] = cl; V[ix[c], d - A] = v
stock = np.array([':' in c for c in names]); LR = np.full_like(P, np.nan); LR[:, 1:] = np.log(P[:, 1:] / P[:, :-1])
months = [dn(2026, m, 1) for m in range(1, 13)]; T = np.arange(months[0], Q1 + 1)
def ranks_avg(x):
    o = np.argsort(x, kind='stable'); r = np.empty(len(x)); s = x[o]; i = 0
    while i < len(x):
        j = i
        while j + 1 < len(x) and s[j + 1] == s[i]: j += 1
        r[o[i:j + 1]] = (i + j) / 2; i = j + 1
    return r
uni, place, rel = {}, {}, {}
for d in T:
    k = d - A; vol30 = V[:, k - 29:k + 1].mean(1); w = LR[:, k - 29:k + 1]; ok = (np.isfinite(w).sum(1) >= 20)
    with np.errstate(all='ignore'): sd = np.sqrt(np.nanmean(w ** 2, 1) - np.nanmean(w, 1) ** 2)
    L = np.flatnonzero(~stock & (P[:, k] > 0) & (vol30 >= 2e6) & ok & (sd > 0)); L = L[np.argsort(sd[L], kind='stable')]; uni[d] = (set(L.tolist()), vol30)
    for h in (1, 3, 7):
        r = P[L, k + h] / P[L, k] - 1; g = np.isfinite(r); M = L[g]; r = r[g]; n = len(M); allm = np.median(r); w = min(20, n - 1)
        for a in range(n):
            b = max(0, min(a - w // 2, n - 1 - w)); pe = np.delete(r[b:b + w + 1], a - b)
            place[h, d, M[a]] = (r[a] > pe).mean() + (r[a] == pe).mean() / 2 - .5; rel[h, d, M[a]] = (r[a] - allm, r[a] - np.median(pe))
wal = []
for f in sys.argv[3:]:
    for line in gzip.open(f, 'rt'):
        w = json.loads(line); q = {}
        for d, c, v, _ in w['rows']:
            i = ix.get(w['coins'][c])
            if i is not None and Q0 <= d <= Q1: q.setdefault(i, np.zeros(Q1 - Q0 + 1))[d - Q0] += v
        held = np.sum([a != 0 for a in q.values()], 0) if q else np.zeros(Q1 - Q0 + 1)
        wal.append((w['mm'], np.array(w['av'], float).reshape(-1, 3), np.array(w['pp'], float).reshape(-1, 2), q, held))
def asof(t, col, d):
    k = np.searchsorted(t[:, 0], d * 24, side='right') - 1
    return t[k, col] if k >= 0 else None
def group(name, m):
    R = []
    for mm, av, pp, q, held in wal:
        a, p = asof(av, 1, m), asof(av, 2, m)
        if a is None or p is None: continue
        h = held[m - 30 - Q0:m - Q0]; on = (h > 0).sum(); mk = mm or (on and h.sum() / on > 40); g = [asof(pp, 1, m - x) or 0 for x in (0, 30, 60, 90)]
        gain = g[0] - g[3]; act = on > 0 and not mk
        rule = {'site': (a >= 1e5 and p >= 1e6, p), 'loser': (a >= 5e4 and p <= -5e5, -p), 'active': (act and a >= 1e5 and p >= 1e6, p), 'loserA': (act and a >= 5e4 and p <= -5e5, -p),
                'perp': (act and a >= 1e5 and g[0] >= 1e6, g[0]), 'q90': (act and a >= 1e5 and gain >= 5e5, gain), 'loser90': (act and a >= 5e4 and gain <= -5e5, -gain),
                'steady': (act and a >= 1e5 and gain >= 2.5e5 and g[0] > g[1] > g[2] > g[3], gain)}[name]
        if rule[0]: R.append((-rule[1], len(R), mk, q))
    R.sort(key=lambda x: x[:2]); return [q for _, _, mk, q in R[:300] if not mk]
def special(m, sign):
    by = {}
    for mm, av, pp, q, held in wal:
        a = asof(av, 1, m)
        if a is None or asof(av, 2, m) is None: continue
        h = held[m - 30 - Q0:m - Q0]; on = (h > 0).sum()
        if mm or (on and h.sum() / on > 40): continue
        for i, x in q.items():
            s = np.nansum(x[m - 90 - Q0:m - Q0] * (P[i, m - 90 - A:m - A] - P[i, m - 91 - A:m - 1 - A]))
            if abs(s) >= 5e4: by.setdefault(i, []).append((s * sign, x))
    out = []
    for i, l in by.items():
        l = sorted((x for x in l if x[0] > 0), key=lambda x: -x[0])[:15]
        if len(l) >= 5: out += [{i: x} for _, x in l]
    return out
flow = {}
def flows(name):
    if name in flow: return flow[name]
    F = {}
    for n, m in enumerate(months):
        end = months[n + 1] if n < 11 else Q1 + 1; G = special(m, 1) if name == 'coin' else special(m, -1) if name == 'coinL' else group(name, m); by = {}
        for q in G:
            for i, x in q.items(): by.setdefault(i, []).append(x)
        for i, l in by.items():
            X = np.array(l)
            for d in range(m, end):
                p = P[i, d - A]; x = X[:, d - Q0]
                if not p > 0: continue
                F[i, d] = {'long': x[x > 0].sum() * p, 'short': -x[x < 0].sum() * p}
                for k in (1, 3, 7):
                    y = X[:, d - k - Q0]; e = (x - y) * p; l1, l0, s1, s0 = np.maximum(x, 0), np.maximum(y, 0), np.minimum(x, 0), np.minimum(y, 0); dl = (l1 - l0) * p; ds = (s1 - s0) * p
                    F[i, d][k] = (e.sum(), (e >= 1e4).sum(), (e <= -1e4).sum(), dl[dl > 0].sum(), ds[ds > 0].sum(), np.abs(e).sum(), np.abs(e).max() if len(e) else 0)
    flow[name] = F; return F
def scores(name, m, k):
    if name == 'mix':
        a, b = scores('active', m, k), scores('loserA', m, k); out = {}
        for d in a:
            c = [i for i in a[d] if i in b.get(d, {})]
            if len(c) >= 8:
                x = np.array([a[d][i] - b[d][i] for i in c]); s = x.std()
                if s: out[d] = dict(zip(c, (x - x.mean()) / s))
        return out
    F = flows(name); out = {}
    for d in T:
        c, x = [], []
        for i in uni[d][0]:
            f = F.get((i, d)); g = f['long'] + f['short'] if f else 0
            if g < 5e5: continue
            e = f[k]; n = e[1] + e[2]; c.append(i); x.append((f['long'] - f['short']) / g if m == 'side' else e[0] / g if m == 'money' else (e[1] - e[2]) / n * min(1, n / 4) if n else 0.)
        if len(c) >= 8:
            r = ranks_avg(np.array(x)); r -= (len(r) - 1) / 2
            if r.std(): out[d] = dict(zip(c, r / np.sqrt((r ** 2).mean())))
    return out
SD = np.sqrt(1 / 12 * 1.1); worst = 0; checked = 0
for g, m, k, half, hz, val, n in want['corr']:
    lo, hi = (months[0], months[6] - 4) if half == 0 else (months[6], Q1); S = scores(g, m, k); t = [v * place[hz, d, i] for d, c in S.items() if lo <= d <= hi for i, v in c.items() if (hz, d, i) in place]
    mine = np.mean(t) / SD; worst = max(worst, abs(mine - val)); checked += 1
    if abs(mine - val) > 2e-3 or len(t) != n: print('different', g, m, k, half, hz, val, n, 'here', round(mine, 4), len(t))
print(f'rank correlations: {checked} counted again, largest difference {worst:.5f}')
bad = 0
for g, k, kind, hz, n, hits_all, hits_peer in want['events']:
    F = flows(g); ev = []
    prev = {}
    for d in T:
        for i in uni[d][0]:
            f = F.get((i, d))
            if not f or f['long'] + f['short'] < 1e6: continue
            e = f[k]; q, u, w = e[0], e[1], e[2]; gross = f['long'] + f['short']; dp = P[i, d - A] / P[i, d - k - A] - 1
            weak = (e[6] >= .6 * e[5] and abs(int(u) - int(w)) < 2) or (w > u if q > 0 else u > w) or abs(q) < max(25e4, uni[d][1][i] * .005) or (q > 0 and e[4] > e[3])
            s = ('bw' if weak else 'b') if q / gross >= .05 and dp <= .02 else ('sw' if weak else 's') if q / gross <= -.05 and dp >= -.02 else None
            if s == kind:
                if prev.get(i) != d - 1: ev.append((i, d))
                prev[i] = d
    sign = want['sign'][g] * (1 if kind[0] == 'b' else -1); r = [rel[hz, d, i] for i, d in ev if (hz, d, i) in rel]; mine = (len(r), sum(x[0] * sign > 0 for x in r), sum(x[1] * sign > 0 for x in r))
    if mine != (n, hits_all, hits_peer): bad += 1; print('different', g, k, kind, hz, (n, hits_all, hits_peer), 'here', mine)
print(f"signals: {len(want['events'])} lines counted again, {bad} different")
# the weekly signals against the coins that could have given one: shares ahead of the coins of similar volatility, 7 days later
for g, kind, ne, nh, n, h in want.get('base', []):
    F = flows(g); prev = {}; ev = []; can = []
    for d in T:
        for i in uni[d][0]:
            f = F.get((i, d))
            if not f or f['long'] + f['short'] < 1e6: continue
            dp = P[i, d - A] / P[i, d - 7 - A] - 1; e = f[7]; gross = f['long'] + f['short']; r = rel.get((7, d, i)); sg = 1 if kind == 'b' else -1
            if dp * sg > .02: continue
            if r is not None: can.append(r[1] > 0)
            weak = (e[6] >= .6 * e[5] and abs(int(e[1]) - int(e[2])) < 2) or (e[2] > e[1] if e[0] > 0 else e[1] > e[2]) or abs(e[0]) < max(25e4, uni[d][1][i] * .005) or (e[0] > 0 and e[4] > e[3])
            if e[0] / gross * sg >= .05 and not weak:
                if prev.get(i) != d - 1 and r is not None: ev.append(r[1] > 0)
                prev[i] = d
    mine = (len(ev), int(sum(ev)), len(can), int(sum(can)))
    if mine != (ne, nh, n, h): bad += 1; print('different', g, kind, (ne, nh, n, h), 'here', mine)
if want.get('base'): print(f"weekly signals against the coins that could have given one: {len(want['base'])} lines counted again, {bad} different in all")
sys.exit(1 if bad or worst > 2e-3 else 0)
