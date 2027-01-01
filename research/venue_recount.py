# Finds the cases of venue_test.mjs again with other code, from what KuCoin answered and not from the table that venue_cut.mjs made of it. taker_recount.py then holds them against the list and the peers.
#   KC=<kc-0.json.gz,...> HLD=<hd-0.json.gz,...> BITHUMB=<bt-0.bin,...> LISTINGS=research/listings.json venue_recount.py <hist.bin> 5,20,5,5,5 <up-0.bin,...> <spot.bin> <cases.json> [the cases of venue_test.mjs]
# Which coin is on Hyperliquid at which hour, and where its price could be read, comes from away_recount.py.
import sys, os, json, gzip, io, contextlib, numpy as np, pandas as pd
np.seterr(all='ignore'); here = os.path.dirname(os.path.abspath(__file__)); OUT, THEIRS = sys.argv[5], sys.argv[6] if len(sys.argv) > 6 else None; sys.argv = sys.argv[:5]
g = {'__file__': os.path.join(here, 'away_recount.py'), '__name__': 'away'}
with contextlib.redirect_stdout(io.StringIO()): exec(compile(open(g['__file__']).read(), 'away_recount.py', 'exec'), g)
h, get, P, on, look, there, N, S, at = (g[k] for k in ('h', 'get', 'P', 'on', 'look', 'there', 'N', 'S', 'at')); T0 = h['T0']
KC = {}; [KC.update(json.load(gzip.open(f))['c']) for f in os.environ['KC'].split(',')]
def paid(sym, px):   # KuCoin's funding per year at every hour, and the dollars traded there the day before
    best = None
    for o in KC.get(sym, []):
        d = pd.DataFrame(o['d'], columns=['day', 'close', 'usd']).drop_duplicates('day').set_index('day'); row = (d.index.to_numpy() + 1) * 24; d = d[row < N]; row = row[row < N]; d['real'] = px[row]; e = d[d.real > 0]
        if not len(e): continue
        q = e.close / e.real; same = (q / 10.0 ** round(float(np.log10(q.median()))) - 1).abs() <= .1
        if best is None or same.sum() > best[1].sum(): best = (o, same)
    if best is None: return np.full(N, np.nan)
    o, same = best; days = pd.Series(np.nan, index=range(N // 24 + 2)); days[same.index + 1] = same.astype(float); days = days.ffill(limit=3).fillna(0).to_numpy() > 0
    t = pd.Series(o['r'], index=o['t'], dtype='f8'); gap = pd.Series(t.index, index=t.index).diff().clip(upper=8); f = (t / 1e8 * 8760 / gap).iloc[1:].astype('f4').reindex(range(N)).ffill(limit=9).to_numpy(copy=True); f[~days[np.arange(N) // 24]] = np.nan; return f
cases = {}
for s, sym in enumerate(h['syms']):
    mine = on[s] & ~there[s] & (np.arange(N) >= at[3])
    if not mine.any(): continue
    px, oi = pd.Series(get(s, 'px')), pd.Series(get(s, 'oi')); still = ((px / px.shift(72) - 1).abs() <= .05).to_numpy() & mine; big = (oi * px >= 5e6).to_numpy(); avg = lambda f: pd.Series(np.asarray(f, 'f8')).rolling(72, min_periods=65).mean().round(12).to_numpy(); k, b = avg(paid(sym, get(s, 'px'))), avg(get(s, 'fund')); K, B, can = k <= -.2 + 1e-9, b <= -.2 + 1e-9, look[s]
    for name, v in {'KuCoin': K & big, 'Binance': B & big, 'Binance, KuCoin known': B & big & ~np.isnan(k), 'KuCoin, no open interest': K, 'KuCoin, cannot be read': K & big & ~can, 'Binance, cannot be read': B & big & ~can, 'KuCoin, can be read': K & big & can}.items():
        i = np.flatnonzero(v & still); cases.setdefault('single ' + name, []).extend((s, int(x)) for x in i[np.diff(i, prepend=-10**6) > 24])
json.dump(cases, open(OUT, 'w'))
if THEIRS:
    for k, v in json.load(open(THEIRS)).items(): a, b = set(map(tuple, v)), set(cases['single ' + k]); print(f'{k}: {len(a)} and {len(b)} cases, {len(a - b)} only in the first, {len(b - a)} only in the second')
def share(name):   # [stretch of three days, right or not] of every case
    o = []
    for s, i in cases['single ' + name]:
        L = np.flatnonzero(on[:, i])
        if i + 72 >= N or len(L) < 6: continue
        r = P[L, i + 72] / P[L, i] - 1; me, x = r[L == s][0], np.median(r[L != s]); o.append((i // 72, 1 if me < x else .5 if me == x else 0))
    return np.array(o)
A, B = share('KuCoin'), share('Binance'); e = np.zeros(N // 72 + 1); [np.add.at(e, X[:, 0].astype(int), w * (X[:, 1] - X[:, 1].mean()) / len(X)) for X, w in ((A, 1), (B, -1))]; k = len(set(A[:, 0]) | set(B[:, 0])); d = A[:, 1].mean() - B[:, 1].mean()
print(f'KuCoin {A[:, 1].mean() * 100:.1f}% of {len(A)}, Binance {B[:, 1].mean() * 100:.1f}% of {len(B)}: {d * 100:.1f} points, {d / np.sqrt((e ** 2).sum() * k / (k - 1)):.1f} standard errors')
