# Counts path_listing.mjs again, written apart from it. Usage: path_recount.py <hist.bin> <listings.json>
import sys, json, calendar, numpy as np
raw = open(sys.argv[1], 'rb').read(); n = int.from_bytes(raw[:4], 'little'); h = json.loads(raw[4:4 + n]); D = np.frombuffer(raw, dtype='<f4', offset=4 + n); N, T0, S, H = h['N'], h['T0'], len(h['syms']), 3600000
D = D.reshape(S, len(h['F']), N); px, hi, qv = (D[:, h['F'].index(k)].astype('f8') for k in ('px', 'hi', 'qv')); at = [round((t - T0) / H) for t in h['mStart']]
def month(r): return max(m for m in range(len(at)) if at[m] <= r)
def listed(r): m = month(r); return [s for s in h['uni'][m] if px[s, r] > 0 and np.nansum(qv[s, at[m - 1] + 1:at[m] + 1]) / (at[m] - at[m - 1]) * 24 >= 5e6]
P = px.copy()
for s in range(S):
    good = np.where(px[s] > 0)[0]
    if len(good): j = np.searchsorted(good, np.arange(N), side='right') - 1; P[s] = np.where(j >= 0, px[s, good[np.maximum(j, 0)]], np.nan)
day = lambda y, m: round((calendar.timegm((y, m, 1, 0, 0, 0)) * 1000 - T0) / H); first, cut = day(2023, 1), day(2025, 7)
E = [(o['j'], round((o['first'] - T0) / H)) for o in json.load(open(sys.argv[2]))['bithumb']]; E = [(s, r, listed(r)) for s, r in E if r >= first and r + 169 < N]; E = [e for e in E if e[0] in e[2]]
spans = [(-24, 0), (-12, 0), (-6, 0), (-3, 0), (-2, 0), (-1, 0), (0, 1), (0, 2), (0, 3), (0, 6), (0, 12), (0, 24), (0, 72), (0, 168), (-2, 1), (-2, 24), (-2, 72), (-2, 168), (1, 25), (1, 73), (1, 169)]
parts = [('3 h to 1 h before the first trade or earlier', -2, 0), ('hour 1', 1, 1), ('hours 2 and 3', 2, 3), ('hours 4 to 12', 4, 12), ('hours 13 to 24', 13, 24), ('hours 25 to 72', 25, 72)]
pc = lambda v: f'{v * 100:.1f}%'
def part(s, r): w = np.where(np.isfinite(hi[s, r - 2:r + 73]), hi[s, r - 2:r + 73], -1); return None if w.max() <= 0 else next(k for k, p in enumerate(parts) if p[1] <= int(w.argmax()) - 2 <= p[2])
for name, G in (('since 2023', E), ('until June 2025', [e for e in E if e[1] < cut]), ('since July 2025', [e for e in E if e[1] >= cut])):
    print(f'\n== Bithumb, {name}: {len(G)} first trades ==')
    for a, b in spans:
        own = np.array([P[s, r + b] / P[s, r + a] - 1 for s, r, _ in G]); rest = np.array([np.nanmedian([P[o, r + b] / P[o, r + a] - 1 for o in l if o != s]) for s, r, l in G]); x = own - rest
        print(f'PATH {name}, hour {a} to {b}: middle {pc(np.median(own))}, against the middle of the others {pc(np.median(x))}, ahead {pc((x > 0).mean())}')
    mine, rest = np.zeros(6), np.zeros(6)
    for s, r, l in G:
        k = part(s, r)
        if k is not None: mine[k] += 1
        o = [q for q in (part(c, r) for c in l if c != s) if q is not None]; rest += np.bincount(o, minlength=6) / len(o)
    for k, p in enumerate(parts): print(f'TOP {name}, {p[0]}: {pc(mine[k] / len(G))}, other coins {pc(rest[k] / len(G))}')
