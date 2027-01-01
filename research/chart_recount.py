# Finds the cases of chart_test.mjs again, written apart from it: the candles and indicators with pandas instead of loops. For taker_recount.py to grade.
#   CASES=cases.json chart_recount.py <hist.bin> <SPLIT, e.g. 2025-07-01> [js cases.json]
# Cases are named as in chart_test.mjs with B| (before SPLIT), S| (since) or A| (all years) in front. What says "ahead" has to be read the other way round there: 100% less what taker_recount.py gives.
# With the cases of chart_test.mjs as the third argument both lists are held against each other.
import os, sys, json, calendar, numpy as np, pandas as pd
np.seterr(all='ignore'); raw = open(sys.argv[1], 'rb').read(); k0 = int.from_bytes(raw[:4], 'little'); h = json.loads(raw[4:4 + k0]); N, S, H = h['N'], len(h['syms']), 36e5
D = np.frombuffer(raw, dtype='<f4', offset=4 + k0).reshape(S, len(h['F']), N); col = lambda s, f: D[s, h['F'].index(f)].astype('f8'); at = [round((t - h['T0']) / H) for t in h['mStart']]; hours = np.arange(N)
split = round((calendar.timegm(tuple(map(int, sys.argv[2].split('-'))) + (0, 0, 0)) * 1000 - h['T0']) / H); cases = {}
listing = np.zeros((S, N), bool)
for m in range(1, len(h['uni'])):
    for s in h['uni'][m]: e = at[m + 1] if m + 1 < len(h['uni']) else N; listing[s, at[m]:e] = (np.nansum(col(s, 'qv')[at[m - 1] + 1:at[m] + 1]) / (at[m] - at[m - 1]) * 24 >= 5e6) & (col(s, 'px')[at[m]:e] > 0)
def cut(name, s, yes):
    for tag, a, b in (('A', at[3], N), ('B', at[3], split), ('S', split, N)):
        was = -10 ** 9; L = cases.setdefault(f'{tag}|{name}', [])
        for i in np.flatnonzero(yes & listing[s] & (hours >= a) & (hours < min(b, N - 1))):   # the last row has nothing after it
            if i - was > 24: L.append((int(s), int(i)))
            was = i
def rsi(c):   # c without gaps
    d = c.diff().dropna()
    if len(d) < 14: return pd.Series(np.nan, index=c.index)
    def smooth(x): x = pd.concat([pd.Series([x.iloc[:14].mean()], index=[x.index[13]]), x.iloc[14:]]); return x.ewm(alpha=1 / 14, adjust=False).mean()
    u, d = smooth(d.clip(lower=0)), smooth((-d).clip(lower=0)); return (100 * u / (u + d)).where(u + d > 0, 50).reindex(c.index)
for s in range(S):
    if not listing[s].any(): continue
    px = pd.Series(col(s, 'px')).where(lambda x: x > 0); born = int(px.first_valid_index()); p = px.ffill(); day = np.ceil(np.arange(N) / 24).astype(int)   # row i belongs to the candle that closes in row 24 * day
    K = (N - 1) // 24 + 1; b = -(-born // 24); c = p.iloc[::24].reset_index(drop=True).iloc[b:]; g = lambda f, how: getattr(pd.Series(col(s, f)).where(lambda x: x > 0).groupby(day), how)().reindex(range(K))
    if len(c) < 62: continue
    hi, lo, v = pd.concat([g('hi', 'max'), c, c.shift()], axis=1).max(axis=1), pd.concat([g('lo', 'min'), c, c.shift()], axis=1).min(axis=1), g('qv', 'sum'); hi, lo, v = (x.where(x.index > b) for x in (hi, lo, v)); hi, lo, v = hi.loc[b:], lo.loc[b:], v.loc[b:]
    age = pd.Series(c.index - b, index=c.index); r = rsi(c); mean = {n: c.rolling(n).mean() for n in (5, 20, 50, 60, 200)}; z = (c - mean[20]) / c.rolling(20).std(ddof=0); far = c / mean[20] - 1
    macd = c.ewm(span=12, adjust=False).mean() - c.ewm(span=26, adjust=False).mean(); sig = macd.ewm(span=9, adjust=False).mean(); macd, sig = macd / c, sig / c
    fast = (c - lo.rolling(14).min()) / (hi.rolling(14).max() - lo.rolling(14).min()) * 100; sk = fast.rolling(3).mean(); sd = sk.rolling(3).mean(); span = hi / lo - 1; part = (hi - c) / (hi - lo); big = v >= 2 * v.rolling(20).mean().shift()
    def far_row(name, yes, need=60): full = np.zeros(N, bool); ok = (yes & (age >= need)).fillna(False); full[np.array(ok.index[ok.to_numpy(bool)], dtype=int) * 24] = True; cut(name, s, full)
    # divergence: the best close 5 to 30 days before
    x = c.to_numpy(); q = r.to_numpy(); div = {k: np.zeros(len(x), bool) for k in [(w, t) for w in (1, -1) for t in (3, 6, 10)]}
    for k in range(31, len(x)):
        for w in (1, -1):
            o = x[k - 30:k - 4] * w; j = k - 30 + int(o.argmax())
            if x[k] * w <= (x[k - 30:k] * w).max(): continue
            if (q[j] >= 60) if w > 0 else (q[j] <= 40):
                for t in (3, 6, 10): div[(w, t)][k] = (q[k] - q[j]) * w <= -t
    c4 = p.iloc[::4].reset_index(drop=True).iloc[-(-born // 4):]; r4 = rsi(c4); old4 = pd.Series(c4.index * 4 / 24 - b, index=c4.index) >= 60
    def four(name, yes): full = np.zeros(N, bool); ok = (yes & old4).fillna(False); full[np.array(ok.index[ok.to_numpy(bool)], dtype=int) * 4] = True; cut(name, s, full)
    for k in range(3):
        t = (70, 75, 80)[k]; far_row(f'RSI high {k + 1}', r >= t); far_row(f'RSI low {k + 1}', r <= (30, 25, 20)[k]); four(f'RSI 4h high {k + 1}', r4 >= (70, 80, 85)[k]); four(f'RSI 4h low {k + 1}', r4 <= (30, 20, 15)[k])
        far_row(f'bearish divergence {k + 1}', pd.Series(div[(1, (3, 6, 10)[k])], index=c.index)); far_row(f'bullish divergence {k + 1}', pd.Series(div[(-1, (3, 6, 10)[k])], index=c.index))
        t = (2, 2.5, 3)[k]; far_row(f'Bollinger above {k + 1}', z >= t); far_row(f'Bollinger back down {k + 1}', (z.shift() >= t) & (z < 2)); far_row(f'Bollinger below {k + 1}', z <= -t); far_row(f'Bollinger back up {k + 1}', (z.shift() <= -t) & (z > -2))
        far_row(f'far above MA20 {k + 1}', far >= (.2, .35, .5)[k]); far_row(f'far below MA20 {k + 1}', far <= -(.15, .25, .35)[k]); gap = macd - sig; t = (0, .02, .05)[k]
        far_row(f'MACD dead cross {k + 1}', (gap.shift() >= 0) & (gap < 0) & (macd >= t)); far_row(f'MACD golden cross {k + 1}', (gap.shift() <= 0) & (gap > 0) & (macd <= -t)); gap = sk - sd
        far_row(f'stochastic down {k + 1}', (gap.shift() >= 0) & (gap < 0) & (sd.shift() >= (80, 85, 90)[k])); far_row(f'stochastic up {k + 1}', (gap.shift() <= 0) & (gap > 0) & (sd.shift() <= (20, 15, 10)[k]))
        a, d = ((5, 20), (20, 60), (50, 200))[k]; gap = mean[a] - mean[d]; need = 201 if k == 2 else 61; far_row(f'death cross {k + 1}', (gap.shift() >= 0) & (gap < 0), need); far_row(f'golden cross {k + 1}', (gap.shift() <= 0) & (gap > 0), need)
        t = (.1, .15, .2)[k]; far_row(f'upper wick {k + 1}', big & (hi >= hi.rolling(30).max()) & (part >= .6) & (span >= t)); far_row(f'lower wick {k + 1}', big & (lo <= lo.rolling(30).min()) & (part <= .4) & (span >= t))
        fell = (p / p.shift(24) - 1).to_numpy(); oi = pd.Series(col(s, 'oi')); oi = (oi / oi.shift(24) - 1).to_numpy(); cut(f'crash 24h {k + 1}', s, fell <= -(.15, .2, .25)[k]); cut(f'flush 24h {k + 1}', s, (fell <= -.1) & (oi <= -(.1, .15, .25)[k]))
json.dump(cases, open(os.environ['CASES'], 'w')); print('cases', {k[2:]: len(v) for k, v in cases.items() if k[0] == 'A'})
if len(sys.argv) > 3:
    js = json.load(open(sys.argv[3])); bad = 0
    for k, v in js.items():
        a, b = set(map(tuple, v)), set(map(tuple, cases.get('A|' + k, [])))
        if a != b: bad += 1; print('not the same:', k, len(a), len(b), 'only the first', sorted(a - b)[:3], 'only the second', sorted(b - a)[:3])
    print(f'held against each other: {len(js)} conditions, {sum(map(len, js.values()))} cases, conditions that differ: {bad}')
