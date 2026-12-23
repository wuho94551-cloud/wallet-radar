# Second count of the surviving conditions, written from their wording (numpy and pandas, no shared code with backtest.mjs).
# python3 indep2.py hist.bin 2025-01-01
import json, struct, sys, warnings, numpy as np, pandas as pd
warnings.filterwarnings('ignore')
raw = open(sys.argv[1], 'rb').read(); hl = struct.unpack('<I', raw[:4])[0]; h = json.loads(raw[4:4+hl]); N = h['N']; S = len(h['syms']); F = h['F']
A = np.frombuffer(raw, dtype='<f4', offset=4+hl).reshape(S, len(F), N); D = {f: pd.DataFrame(A[:, k, :].T.astype('f8')) for k, f in enumerate(F)}
hour = 3600000; T0 = h['T0']; ms = [round((m-T0)/hour) for m in h['mStart']]; start = ms[3]; split = round((pd.Timestamp(sys.argv[2], tz='UTC').value/1e6-T0)/hour)
on = np.zeros((N, S), bool)
for m, u in enumerate(h['uni']): on[ms[m]:min(N, ms[m+1]), u] = True
px = D['px']; on &= (px > 0).values; P = px.where(px > 0).ffill()
born = np.where((px > 0).any(), (px > 0).values.argmax(0), 10**9); age = np.arange(N)[:, None]-born[None, :]
up = lambda n: P/P.shift(n)-1
oi = D['oi'].where(D['oi'] > 0); doi = lambda n: oi/oi.shift(n)-1
hi = D['hi'].where(D['hi'] > 0).rolling(2160, min_periods=1).max(); lo = D['lo'].where(D['lo'] > 0).rolling(2160, min_periods=1).min()
high = ((px-lo)/(hi-lo) >= 2/3).values & (age >= 720)
fu = D['fund'].rolling(72, min_periods=65).sum()/72
lr = np.log(P/P.shift(1)).where(np.arange(N)[:, None] > born[None, :], 0); vol = (lr.rolling(168).var(ddof=0)**.5).where(age >= 168).values
C = {'cx': ((D['gl']-D['gl'].shift(24) >= .05) & (D['tp']-D['tp'].shift(24) <= -.03)).values, 'up15': (up(24) >= .15).values, 'sp': ((fu <= -.1) & (up(72).abs() <= .05)).values,
     'qo24': ((up(24).abs() <= .02) & (doi(24) >= .1)).values & ~high, 'qo7': ((up(168).abs() <= .05) & (doi(168) >= .2)).values & ~high}
Pv = P.values
def grade(ev, hz):
    a = []; blk = []; pe = []; pm = []; am = []
    for i, s in ev:
        L = np.flatnonzero(on[i]); r = Pv[i+hz, L]/Pv[i, L]-1; me = r[L == s][0]; ot = r[L != s]; a.append(me-np.median(ot)); am.append(me-ot.mean()); blk.append(i//hz)
        v = vol[i, L]; ok = v >= 0; Lv = L[ok]; rv = r[ok]
        if s not in Lv or len(Lv) < 21: pe.append(np.nan); pm.append(np.nan); continue
        o = np.argsort(v[ok], kind='stable'); k = int(np.flatnonzero(Lv[o] == s)[0]); b = max(0, min(k-10, len(o)-21)); q = [x for x in o[b:b+21] if Lv[x] != s]; pe.append(me-np.median(rv[q])); pm.append(me-rv[q].mean())
    def st(x, m):
        x = np.array(x); m = np.array(m); g = ~np.isnan(x); x = -x[g]; m = -m[g]; b = np.array(blk)[g]; w = np.where(x > 0, 1, np.where(x < 0, 0, .5))-.5; n = len(x); mu = m.mean()
        gb = pd.DataFrame({'b': b, 'w': w, 'm': m-mu}).groupby('b').sum()
        return f"hit {50+100*w.mean():.1f}% z {w.sum()/np.sqrt(max(n/4,(gb.w**2).sum())):5.1f} mean {100*mu:+.2f} t {mu/(np.sqrt((gb.m**2).sum())/n):5.1f}"
    return f"n={len(a):6d} | list {st(a, am)} | peers {st(pe, pm)}"
for nm, a, b in (('before', start, split), ('after', split, N)):
    print('==', nm)
    for k, c in C.items():
        ev = []
        for s in range(S):
            last = -10**9
            for i in np.flatnonzero(c[a:b, s] & on[a:b, s])+a:
                if i-last > 24: ev.append((i, s))
                last = i
        ev.sort()
        for hz in (24, 72, 168): print(k.ljust(5), f'{hz:3d}h', grade([e for e in ev if e[0]+hz < b], hz))
