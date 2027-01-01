"""Counts the cases of young_test.mjs again with other code: python3 research/young_recount.py <hist.bin> <young.bin> [split]"""
import json, sys
import numpy as np

def table(path):
    f = open(path, 'rb'); n = int.from_bytes(f.read(4), 'little'); h = json.loads(f.read(n)); return h, np.memmap(path, dtype='<f4', mode='r', offset=4 + n) if (4 + n) % 4 == 0 else np.frombuffer(open(path, 'rb').read()[4 + n:], dtype='<f4')

h, raw = table(sys.argv[1]); N, H = h['N'], 36e5; S = len(h['syms']); raw = raw.reshape(S, len(h['F']), N)
px = np.array(raw[:, h['F'].index('px')], dtype=float).T; qv = np.array(raw[:, h['F'].index('qv')], dtype=float).T   # hours x coins
px[~(px > 0)] = np.nan; last = np.where(np.isnan(px), 0, np.arange(N)[:, None]); last = np.maximum.accumulate(last, 0); P = np.take_along_axis(px, last, 0); first = np.where(np.isnan(px).all(0), N, np.argmax(~np.isnan(px), 0))
hour = lambda t: round((t - h['T0']) / H); starts = [hour(t) for t in h['mStart']]
member = np.zeros((N, S), bool)
for m in range(1, len(h['uni'])):
    a, b = starts[m - 1] + 1, starts[m]; usd = np.nansum(np.where(qv[a:b + 1] >= 0, qv[a:b + 1], 0), 0) / (b - a + 1) * 24
    u = np.zeros(S, bool); u[h['uni'][m]] = True; member[starts[m]:min(N, starts[m + 1]), u & (usd >= 5e6)] = True
member &= ~np.isnan(px)
split = hour(np.datetime64((sys.argv[3] if len(sys.argv) > 3 else '2025-07-01') + 'T00:00').astype('datetime64[ms]').astype(float))

y, r = table(sys.argv[2]); L = y['LEN']; r = r.reshape(len(y['syms']), 3, L)
renamed = {s + 'USDT' for s in 'RENDER POL S A FORM GRAM NOM SKY COMBO FRAX DATAIP MANTRA G KAIA HEI D AWE'.split()}
weeks = {'first month': range(2, 24, 7), 'second and third month': range(30, 87, 7), 'fourth to sixth month': range(93, 178, 7)}
steps = np.diff(np.log(P), axis=0, prepend=np.nan)

def z(win, at, w):
    w = np.asarray(w, float) - .5; b = {}
    for i, v in zip(at, w): b[i // win] = b.get(i // win, 0) + v
    return w.sum() / np.sqrt(max(len(w) / 4, sum(v * v for v in b.values())))

got = {}
for j, s in enumerate(y['syms']):
    if s in renamed: continue
    p = r[j, 0].astype(float); q = r[j, 1].astype(float); p[~(p > 0)] = np.nan; i = np.maximum.accumulate(np.where(np.isnan(p), 0, np.arange(L))); g = p[i]; me = h['syms'].index(s) if s in h['syms'] else -1
    for band, days in weeks.items():
        for d in days:
            k = d * 24; t = y['at'][j] + k
            if t + 24 >= N or np.isnan(p[k]): continue
            n = min(168, k); usd = np.nansum(np.where(q[k - n + 1:k + 1] >= 0, q[k - n + 1:k + 1], 0)) / n * 24
            if usd < 5e6: continue
            on = np.flatnonzero(member[t]); on = on[on != me]; old = on[first[on] < t - n]; sd = steps[t - n + 1:t + 1, old].std(0); mine = np.diff(np.log(g[k - n:k + 1])).std(); o = old[np.argsort(sd, kind='stable')]; a = int((sd < mine).sum()); lo = max(0, min(a - 10, len(o) - 20)); near = o[lo:lo + 20]
            for w in (24, 72, 168):
                if t + w >= N or k + w >= L: continue
                x = g[k + w] / g[k] - 1; f = P[t + w] / P[t] - 1; got.setdefault((band, t >= split, w), []).append((t, np.median(f[on]) - x, np.median(f[near]) - x))
side = lambda v: 1. if v > 0 else 0. if v < 0 else .5
for band in weeks:
    for since in (False, True, None):
        for w in (24, 72, 168):
            e = got[band, since, w] if since is not None else got[band, False, w] + got[band, True, w]; at = [c[0] for c in e]; out = [f'{band}, {"all years" if since is None else "since" if since else "before"}'.ljust(38), f'{w:3d}h n={len(e):5d}']
            for name, c in (('list', 1), ('peers', 2)): v = [side(q[c]) for q in e]; out.append(f'{name} {np.mean(v) * 100:.1f}% z {z(w, at, v):.2f}')
            print(' | '.join(out))
