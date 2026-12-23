# Counts some lines of `backtest.mjs <hist.bin> wide` again, written apart from it. Usage: recount_wide.py <hist.bin> [cuts, 80,120,160,200]
import sys, json, numpy as np
raw = open(sys.argv[1], 'rb').read(); n = int.from_bytes(raw[:4], 'little'); h = json.loads(raw[4:4 + n]); N, S = h['N'], len(h['syms'])
D = np.frombuffer(raw, dtype='<f4', offset=4 + n).reshape(S, len(h['F']), N); px, qv, oi, fu = (D[:, h['F'].index(f)] for f in ('px', 'qv', 'oi', 'fund'))
c = [int(x) for x in (sys.argv[2] if len(sys.argv) > 2 else '80,120,160,200').split(',')]; at = [round((t - h['T0']) / 36e5) for t in h['mStart']]
filled = px.copy()
for i in range(1, N): b = ~(filled[:, i] > 0); filled[b, i] = filled[b, i - 1]
def back(a, k): o = np.full_like(a, np.nan); o[:, k:] = a[:, :-k]; return o
with np.errstate(all='ignore'):
    up = px / back(px, 24) - 1 >= .15
    g = np.nan_to_num(fu).astype('f8').cumsum(1); k = (~np.isnan(fu)).cumsum(1); w = 72
    s72, n72 = g.copy(), k.copy(); s72[:, w:] -= g[:, :-w]; n72[:, w:] -= k[:, :-w]; f3 = np.where((n72 >= w * .9) & (np.arange(N) >= w - 1), s72 / np.maximum(n72, 1), np.nan)
    sp = (f3 <= -.1) & (np.abs(px / back(px, 72) - 1) <= .05) & (oi * px >= 5e6)
groups = {f'1-{c[0]}': (0, c[0]), f'{c[0]+1}-{c[3]}': (c[0], c[3]), f'{c[0]+1}-{c[1]}': (c[0], c[1]), f'{c[1]+1}-{c[2]}': (c[1], c[2]), f'{c[2]+1}-{c[3]}': (c[2], c[3])}
for name, on in (('up', up), ('sp', sp)):
    ev = []
    for s in range(S):
        last = -10**6
        for m in range(3, len(h['uni'])):
            if s not in h['uni'][m]: continue
            r = h['uni'][m].index(s) + 1; hrs = np.arange(at[m], at[m + 1])
            for i in hrs[(px[s, hrs] > 0) & on[s, hrs]]:
                if i - last > 24: ev.append((s, int(i), m, r))
                last = i
    for gname, (a, b) in groups.items():
        for q in (24, 72, 168):
            n = own = first = low = 0
            for s, i, m, r in ev:
                if not a < r <= b or i + q >= N: continue
                mv = lambda L: np.median([float(filled[x, i + q]) / float(filled[x, i]) - 1 for x in L if x != s and px[x, i] > 0])
                me = float(filled[s, i + q]) / float(filled[s, i]) - 1; L = h['uni'][m]
                if len([x for x in L[a:b] if x != s and px[x, i] > 0]) < 5: continue
                n += 1; own += me < mv(L[a:b]); first += me < mv(L[:c[0]]); low += me <= 0
            print(f'{name} {gname} {q}h n={n}' + (f' own group {own / n * 100:.1f}% first group {first / n * 100:.1f}% lower {low / n * 100:.1f}%' if n else ''))
