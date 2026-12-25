# Counts conditions of upbit_test.mjs, rush_test.mjs, hl_test.mjs and spot_test.mjs again, written apart from them: how often each came up and how often it was right, against its twins and its peers.
# Usage: upbit_recount.py <hist.bin> <up-0.bin,up-1.bin,up-2.bin, or - without Upbit> <first day> <day after the last> <smallest daily volume on the list, $M> '<name;name;...>' [alone]
#        alone: only while none of 급등, 개인 몰림 and 숏 쏠림 was on (their smallest volumes: 5, 20 and 5), for `HL x5` and `spot x5` the rush on Upbit neither. `HL x5` needs HLV=<hl-0.json.gz,...>, `spot x5` SPOT=<spot.bin>
import sys, os, gzip, json, calendar, numpy as np
np.seterr(all='ignore')
def table(f):
    raw = open(f, 'rb').read(); n = int.from_bytes(raw[:4], 'little'); return json.loads(raw[4:4 + n]), np.frombuffer(raw, dtype='<f4', offset=4 + n)
def when(d, hour=0): y, m, q = map(int, d.split('-')); return calendar.timegm((y, m, q, hour, 0, 0)) * 1000
h, D = table(sys.argv[1]); N, T0, syms, H, DAY = h['N'], h['T0'], h['syms'], 36e5, 864e5; S = len(syms); D = D.reshape(S, len(h['F']), N); F = lambda s, f: D[s, h['F'].index(f)].astype('f8')
at = [round((t - T0) / H) for t in h['mStart']]; hours = np.arange(N); A, B = (max(at[3], min(N, round((when(d) - T0) / H))) for d in sys.argv[3:5]); least = float(sys.argv[5]); names = sys.argv[6].split(';'); alone = sys.argv[7:] == ['alone']
def back(a, k): o = np.full(a.shape, np.nan); o[..., k:] = a[..., :a.shape[-1] - k]; return o
def total(a, k, skip=0):   # of the k hours that ended `skip` hours ago; when up to a tenth of them is missing, as if the missing ones were like the rest
    ok = ~np.isnan(a); s, c = (np.concatenate([[0.0], np.cumsum(x)]) for x in (np.where(ok, a, 0), ok)); e = hours + 1 - skip; b = e - (k - skip); n = k - skip; o = np.full(N, np.nan); g = b >= 0
    v, m = s[e[g]] - s[b[g]], c[e[g]] - c[b[g]]; o[g] = np.where(m >= n * .9, v / m * n, np.nan); return o

# the list of each hour: that month's coins that traded enough in the month before
on, vol = np.zeros((S, N), bool), np.zeros((S, N), 'f4')
for m in range(1, len(h['uni'])):
    a, b = at[m], at[m + 1] if m + 1 < len(h['uni']) else N
    for s in h['uni'][m]: vol[s, a:b] = np.nansum(F(s, 'qv')[at[m - 1] + 1:at[m] + 1]) / (at[m] - at[m - 1]) * 24 / 1e6
P = np.full((S, N), np.nan)
for s in range(S):
    p = F(s, 'px'); ok = p > 0; j = np.maximum.accumulate(np.where(ok, hours, -1)); P[s] = np.where(j >= 0, p[np.maximum(j, 0)], np.nan); on[s] = ok & (vol[s] >= least)
born = np.array([int((F(s, 'px') > 0).argmax()) for s in range(S)])

# Upbit: the last trade if it is no more than three hours old, in dollars at the rate known since 15:00 UTC, against Binance's index
heads = [] if sys.argv[2] == '-' else [table(f) for f in sys.argv[2].split(',')]; rates = sorted((when(d, 15), v) for d, v in heads[0][0]['fx']) if heads else [(0, 1)]; won = np.array([v for _, v in rates])[np.maximum(0, np.searchsorted([t for t, _ in rates], T0 + hours * H, side='right') - 1)]
MONEY, NEWNAME = set('USDT USDC USD1 USDE USDS USDG RLUSD PYUSD EURC JPYC XAUT'.split()), set('A POL RENDER KAIA AWE BTT BEAM SKY G'.split()); of, allwon = {}, np.zeros(N)
for g, x in heads:
    p = 0
    def take(n): global p; o = x[p:p + n]; p += n; return o.astype('f8')
    for m in g['m']:
        day, px, qv = take(g['ND']), take(N), take(N); ix = [take(N) for _ in m['on']]; j = np.maximum.accumulate(np.where(px > 0, hours, -1)); held = np.where((j >= 0) & (hours - j <= 3), px[np.maximum(j, 0)], np.nan)
        if m['u'] not in MONEY:
            d = np.floor((T0 + hours * H - g['D0']) / DAY).astype(int) - 1; d24 = total(qv, 24); whole = np.where(d < g['ND'], day[np.clip(d, 0, g['ND'] - 1)], 0); allwon += np.where(hours >= 24, np.where(np.isnan(d24), whole, d24), 0)
        for (s, k), i in zip(m['on'], ix):
            e = held * k / (i * won) - 1; v = e[::6]; v = v[~np.isnan(v)]
            if not len(v) or abs(np.median(v)) >= .12 or (abs(v - np.median(v)) > .25).mean() > .1: continue
            if s not in of or abs(np.median(v)) < of[s][0]: of[s] = (abs(np.median(v)), m, e, qv, day, g['D0'])
U = {}; every = np.where(allwon > 0, allwon, np.nan)
for s, (_, m, e, qv, _, _) in of.items():
    b = F(s, 'qv'); u, u0 = total(qv, 24) / won, total(qv, 744, 24) / 30 / won; q, q0 = total(b, 24), total(b, 744, 24) / 30
    U[s] = dict(m=m, e=e, u=u, u0=u0, part=u / (u + q), part0=u0 / (u0 + q0), cut=u * won / allwon, cut0=u0 * won / (total(every, 744, 24) / 720))
if U: E = np.array([np.where(U[s]['u'] >= 1e6, U[s]['e'], np.nan) for s in U]); centre = np.where((~np.isnan(E)).sum(0) >= 10, np.nanmedian(E, 0), np.nan)
for s in U:
    x = U[s]['e'] - centre; U[s]['dear'] = total(x, 24) / 24; U[s]['up'] = total(x, 6) / 6 - total(x, 30, 24) / 6

big = lambda c: c['u'] >= 5e6
def dear(v): return lambda c: big(c) & (c['dear'] >= v)
def up(v): return lambda c: big(c) & (c['up'] >= v)
def moved(k): return lambda c: big(c) & (c['part'] >= .1) & (c['part'] / c['part0'] >= k)
def times(k): return lambda c: big(c) & (c['u'] / c['u0'] >= k)
def cut(v): return lambda c: big(c) & (c['cut'] >= v) & (c['cut'] / c['cut0'] >= 2)
def listed(k): return lambda c: (hours == c['m']['born'] + k - 1) & (c['m']['u'] not in NEWNAME) & ((c['m']['first'] or 0) > heads[0][0]['D0'] + 60 * DAY)
def two(a, b): return lambda c: a(c) & b(c)
C = {'share x2': moved(2), 'share x3': moved(3), 'share half': lambda c: big(c) & (c['part'] >= .5), 'Upbit x5': times(5), 'Upbit x10': times(10), 'slice 5%': cut(.05), 'slice 10%': cut(.1),
     'dearer 1%': dear(.01), 'dearer 2%': dear(.02), 'dearer 3%': dear(.03), 'dearer 5%': dear(.05), 'rise 1 point': up(.01), 'rise 2 points': up(.02), 'rise 3 points': up(.03),
     'share x2, dearer 1%': two(moved(2), dear(.01)), 'Upbit x5, dearer 1%': two(times(5), dear(.01)), 'slice 5%, dearer 1%': two(cut(.05), dear(.01)), 'listed 1 h ago': listed(1), 'listed 24 h ago': listed(24), 'listed 72 h ago': listed(72),
     'cheaper 1%': lambda c: big(c) & (c['dear'] <= -.01), 'cheaper 2%': lambda c: big(c) & (c['dear'] <= -.02), 'share halved': lambda c: (c['u0'] >= 5e6) & (c['part0'] >= .1) & (c['part'] / c['part0'] <= .5)}

def yesterday(k):   # on every coin: Binance's last whole day, known from 08:00 UTC of the next one, against the 30 days before it
    def f(s):
        n = (N - 1) // 24; v = F(s, 'qv')[1:n * 24 + 1].reshape(n, 24).sum(1); ok = ~np.isnan(v); c, m = (np.concatenate([[0.0], np.cumsum(x)]) for x in (np.where(ok, v, 0), ok)); a = np.arange(n); b = np.maximum(a - 30, 0)
        hot = (m[a] - m[b] >= 27) & (v >= 5e6) & (v / ((c[a] - c[b]) / (m[a] - m[b])) >= k); d = (hours - 8) // 24 - 1; return np.where((d >= 0) & (d < n), hot[np.clip(d, 0, n - 1)], False)
    return f
def own(k):   # Hyperliquid's own last 24 hours, seen every 4 hours, against the 30 whole days that ended before yesterday
    book = [json.loads(gzip.open(f, 'rt').read()) for f in os.environ.get('HLV', '').split(',') if f]
    def f(s):
        b, o = syms[s][:-4], np.zeros(N, bool); name = 'k' + b[4:] if b.startswith('1000') else b
        for g in book:
            if name not in g['c']: continue
            v = np.array([np.nan if x is None else x for x in g['c'][name]], 'f8'); start = round((g['T0'] - T0) / H)
            for e in range(31 * 6, len(v) + 1):
                i, today, last = start + 4 * e, e // 6 * 6, v[e - 6:e].sum(); before = v[today - 186:today - 6]; before = before[~np.isnan(before)]
                if i < N and len(before) >= 162 and last >= 1e6 and last >= k * before.mean() * 6: o[i] = True
        return o
    return f
def usual(a):   # the average day of the 30 whole days (UTC) that ended before yesterday, from hours
    e = (hours // 24 - 1) * 24; return np.where(e >= 720, total(a, 720)[np.maximum(e, 0)], np.nan) / 30
def spot(k):   # Binance's spot market, the last 24 hours against the usual day there
    if 'SPOT' not in os.environ: return None
    g, x = table(os.environ['SPOT']); x = x.reshape(len(g['m']), 2, N); line = {m['j']: x[q, 1].astype('f8') for q, m in enumerate(g['m'])}
    def f(s):
        if s not in line: return np.zeros(N, bool)
        v = total(line[s], 24); return (v >= 5e6) & (v / usual(line[s]) >= k)
    return f
EVERY = {'yesterday x5': yesterday(5), 'HL x5': own(5), 'spot x3': spot(3), 'spot x5': spot(5), 'spot x10': spot(10)}
def rushed(s):   # the rush on Upbit the way the site knows it, with whole days there
    _, m, _, qv, day, D0 = of[s]; first = round(((m['first'] or 0) - D0) / DAY); lo = np.floor((T0 + hours * H - D0) / DAY).astype(int) - 31; run = np.concatenate([[0.0], np.cumsum(day)])
    v = total(qv, 24); return (v / won >= 5e6) & (v / np.where((lo >= 0) & (lo > first), (run[np.maximum(lo + 30, 0)] - run[np.maximum(lo, 0)]) / 30, np.nan) >= 5) & (vol[s] >= 5)

def site(s):   # is 급등, 개인 몰림 or 숏 쏠림 on?
    px, fu, g, p = F(s, 'px'), F(s, 'fund'), F(s, 'gl'), F(s, 'tp'); f3 = np.where(total(np.where(np.isnan(fu), np.nan, 1.0), 72) >= 0, total(fu, 72) / 72, np.nan); g[~(g > 0)] = np.nan; p[~(p > 0)] = np.nan; days = N // 24; d = (hours - 8) // 24 - 1
    crowd = ((g - back(g, 24) >= .05) & (p - back(p, 24) <= -.03))[:days * 24].reshape(days, 24).any(1)
    return (px / back(px, 24) - 1 >= .15) & (vol[s] >= 5) | (f3 <= -.1) & (abs(px / back(px, 72) - 1) <= .05) & (F(s, 'oi') * px >= 5e6) & (vol[s] >= 5) | np.where((d >= 0) & (d < days), crowd[np.clip(d, 0, days - 1)], False) & (vol[s] >= 20)

L1 = np.zeros((S, N)); L1[:, 1:] = np.log(P[:, 1:] / P[:, :-1]); L1 = np.nan_to_num(L1); a1, a2 = np.cumsum(L1, 1), np.cumsum(L1 ** 2, 1); wide = np.sqrt(np.maximum(0, (a2 - np.nan_to_num(back(a2, 168))) / 168 - ((a1 - np.nan_to_num(back(a1, 168))) / 168) ** 2)); wide[hours[None] - born[:, None] < 168] = np.nan
def place(v): u, j, c = np.unique(v, return_inverse=True, return_counts=True); e = np.cumsum(c); return (e - (c + 1) / 2)[j]
def near(s, i):   # its twins and its peers
    L = np.flatnonzero(on[:, i]); w = wide[L, i]; r1, r7 = P[L, i] / P[L, i - 24] - 1, P[L, i] / P[L, i - 168] - 1; ok = np.isfinite(w) & np.isfinite(r1) & np.isfinite(r7); T = L[ok]; tw = pe = None
    if s in T and len(T) >= 30: R = np.array([place(x[ok]) for x in (w, r1, r7)]); k = list(T).index(s); d = ((R - R[:, [k]]) ** 2).sum(0); o = [T[q] for q in np.argsort(d, kind='stable') if T[q] != s]; tw = np.array(o[:12])
    V = L[~np.isnan(w)]; V = V[np.argsort(wide[V, i], kind='stable')]
    if s in V and len(V) >= 21: k = list(V).index(s); a = max(0, min(k - 10, len(V) - 21)); pe = np.array([x for x in V[a:a + 21] if x != s])
    return tw, pe
def z(w, t): b = {}; [b.__setitem__(q, b.get(q, 0) + x - .5) for x, q in zip(w, t)]; return (sum(w) - len(w) / 2) / max(len(w) / 4, sum(v * v for v in b.values())) ** .5

print(f'{len(U)} contracts found on Upbit; {sys.argv[3]} to {sys.argv[4]}' + (', only while none of the three was on' if alone else '')); known = {}; mates = {}
for name in names:
    way = 1 if name.startswith('cheaper') or name == 'share halved' else -1; ev = []
    for s in range(S) if name in EVERY else sorted(U):
        was = -10**9
        for i in np.flatnonzero((EVERY[name](s) if name in EVERY else C[name](U[s])) & on[s] & (hours >= (at[3] if name.startswith('spot') else A)) & (hours < B)):   # spot: one that was on already when the period began is not new
            if i - was > 24 and i >= A: ev.append((s, int(i)))
            was = i
    if alone:
        for s in {s for s, _ in ev}: known.setdefault(s, site(s))
        ev = [(s, i) for s, i in ev if not known[s][i]]
        if name.startswith('HL'): rush = {s: C['Upbit x5'](U[s]) for s in U}; ev = [(s, i) for s, i in ev if s not in rush or not rush[s][i]]
        if name.startswith('spot'): rush = {s: rushed(s) for s in {s for s, _ in ev} if s in of}; ev = [(s, i) for s, i in ev if s not in rush or not rush[s][i]]
    for k in (24, 72, 168):
        out = []; n = 0; W = ([], []); t = ([], []); years = {}
        for s, i in ev:
            if i + k >= min(N, B) or on[:, i].sum() < 6: continue
            n += 1; m = mates.get((s, i)) or mates.setdefault((s, i), near(s, i)); me = P[s, i + k] / P[s, i] - 1
            for q in (0, 1):
                if m[q] is None: continue
                d = (me - np.median(P[m[q], i + k] / P[m[q], i] - 1)) * way; W[q].append(1 if d > 0 else 0 if d < 0 else .5); t[q].append(i // k)
                if q == 0: y = years.setdefault(int(np.datetime64(int(T0 + i * H), 'ms').astype('datetime64[Y]').astype(int)) + 1970, [0, 0]); y[0] += 1; y[1] += W[q][-1]
        print(f'{name:<22} {k:>3}h n={n:>5}' + ''.join(f' | {q} {sum(w) / len(w) * 100:.1f}% z {z(w, b):.1f}' if w else f' | {q} -' for q, w, b in zip(('twins', 'peers'), W, t)) + ' | twins by year ' + ' '.join(f'{y}: {v[1] / v[0] * 100:.0f}% ({v[0]})' for y, v in sorted(years.items())))
