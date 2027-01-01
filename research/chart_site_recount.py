# Counts what chart_site.mjs says again with other code: the five conditions come from recount_rules.py (with Bithumb's rushes, as bithumb_recount.py puts them in with JOIN=1), the candles and wicks from pandas.
#   HLD=<hd-0.json.gz,...> BITHUMB=<bt-0.bin,...> LISTINGS=research/listings.json LONG=24 LATE=0 CASES=cases.json chart_site_recount.py <hist.bin> 5,20,5,5,5 <up-0.bin,...> <spot.bin>
# LONG: how many hours it is on, LATE: how many hours after the close that begins. CASES gets every case for taker_recount.py and top_recount.py: '@single HL + 0' (so many hours after the close), '... free' with none of the five on, '... beside' with
# one or more, 'HL wk' as the site has it, 'HL one' next to exactly one of the five, 'HL two', 'HL any'; the same with BN for Binance's candles; 'one hot' and 'one cold': one of the five by itself with the 4-hour RSI at 70 or more, or not.
import os
here = os.path.dirname(os.path.abspath(__file__)); os.environ['JOIN'] = '1'
text = open(os.path.join(here, 'bithumb_recount.py')).read(); last = "exec(compile(src, 'recount_rules.py with Bithumb', 'exec'))"; assert text.count(last) == 1
__file__ = os.path.join(here, 'bithumb_recount.py'); exec(text.replace(last, ''))   # gives src and put
src = put(src, "P = np.empty((S, N)); on = np.zeros((S, N), bool); ev = {}\n", '''P = np.empty((S, N)); on = np.zeros((S, N), bool); ev = {}
import gzip, pandas as pd
parts = [json.load(gzip.open(f, 'rt')) for f in os.environ['HLD'].split(',')]; HLC = {k: v for p in parts for k, v in p['c'].items()}; LONG, LATE = int(os.environ.get('LONG', 24)), int(os.environ.get('LATE', 0)); ends = (parts[0]['D0'] - h['T0']) // 864e5 + 1; HOT = {}; WHICH = {}; found = []
def wicks(hi, lo, cl, v, first):   # all by day, the day's candle closing in row 24 * day
    big = v >= 2 * v.rolling(20).mean().shift(); w = (hi >= hi.rolling(30, min_periods=1).max()) & (hi / lo >= 1.15) & ((hi - cl) >= .6 * (hi - lo)) & big & (cl > 0) & (hi.index >= first + 60); return np.flatnonzero(w.to_numpy(bool)) * 24
def later(rows, a, k=1): o = np.zeros(N, bool); r = (np.asarray(rows, int)[:, None] + a + np.arange(k)).ravel(); o[r[r < N]] = True; return o
''')
src = put(src, "    c['two'] = many >= 2; c['any'] = many >= 1\n", '''    c['two'] = many >= 2; c['any'] = many >= 1
    K = (N - 1) // 24 + 1; day = np.ceil(hours / 24).astype(int); full = pd.Series(P[s]); cl = full.iloc[::24].reset_index(drop=True); b = -(-born // 24); by = lambda f, how: getattr(pd.Series(get(s, f)).where(lambda x: x > 0).groupby(day), how)().reindex(range(K))
    Hi, Lo = pd.concat([by('hi', 'max'), cl, cl.shift()], axis=1).max(axis=1), pd.concat([by('lo', 'min'), cl, cl.shift()], axis=1).min(axis=1); real = Hi.index > b; kinds = {'BN': wicks(Hi.where(real), Lo.where(real), cl, by('qv', 'sum').where(real), b)}
    name = h['syms'][s][:-4]; digits = len(name) - len(name.lstrip('0123456789')); pre = name[:digits]; cut = name[digits:] if len(pre) > 1 and set(pre[1:]) == {'0'} and pre[0] == '1' else name[2:] if name.startswith('1M') else None
    o = next((HLC[x] for x in ([name] if cut is None else ['k' + cut, cut] if pre == '1000' else [cut, name]) if x in HLC), None)
    if o:
        t = pd.DataFrame(o, dtype='f8'); t.index = (t.index + int(ends)).astype(int); t = t.where(t['c'] > 0).reindex(range(K)); r = (t['c'] / cl)[pd.Series(ok[::24])].dropna(); start = t['c'].first_valid_index()
        if len(r): scale = 10.0 ** round(float(np.log10(r.median()))); d = (r / scale - 1).abs()
        if len(r) and d.median() <= .03 and (d > .1).sum() <= len(d) / 20: kinds['HL'] = wicks(t['h'], t['l'], t['c'], t['v'], start); found.append(s)
    hi90 = ((px - np.fmin(window(get(s, 'lo'), 2160, np.fmin), px)) / (np.fmax(window(get(s, 'hi'), 2160, np.fmax), px) - np.fmin(window(get(s, 'lo'), 2160, np.fmin), px)) >= 2 / 3) & (hours - born >= 720)
    for k, rows in kinds.items():
        for a in (0, 10, 12, 23): x = later(rows, a); c[f'single {k} + {a}'] = x; c[f'single {k} + {a} free'] = x & (many == 0); c[f'single {k} + {a} beside'] = x & (many > 0)
        x = later(rows, LATE, LONG); c[f'single {k} wk'] = x; c[f'single {k} wk high'] = x & hi90; c[f'single {k} wk below'] = x & ~hi90; c[f'single {k} one'] = x & (many == 1)
    for k in ('HL', 'BN'): x = later(kinds.get(k, []), LATE, LONG); c[f'single {k} two'] = many + x >= 2; c[f'single {k} any'] = many + x >= 1; c[f'single {k} two high'] = (many + x >= 2) & hi90; c[f'single {k} two below'] = (many + x >= 2) & ~hi90
    q4 = full.iloc[::4]; q4 = q4[q4 > 0]; dd = q4.diff().dropna()
    if len(dd) > 14:
        sm = lambda v: pd.concat([pd.Series([v.iloc[:14].mean()], index=[v.index[13]]), v.iloc[14:]]).ewm(alpha=1 / 14, adjust=False).mean(); u, w = sm(dd.clip(lower=0)), sm((-dd).clip(lower=0)); HOT[s] = (100 * u / (u + w)).reindex(range(N)).ffill().to_numpy() >= 70
    c['single one'] = many == 1; WHICH[s] = {q: c[q] & (many == 1) for q in ('up', 'cx', 'sp', 'ub', 'nl') if q in c}
''')
src = put(src, "if os.environ.get('CASES'): json.dump(", '''for s, i in ev.get('single one', []): ev.setdefault('single one ' + next(q for q, v in WHICH[s].items() if v[i]) + (' hot' if s in HOT and HOT[s][i] else ' cold'), []).append((s, i))
if os.environ.get('CASES'): json.dump(''')
src = put(src, "for name, j in (('PAST', 0), ('DOWN', 1)): print(name, json.dumps({q: [round(x[j], 1) for x in R[q]] + [len(ev[q])] for q in R}))", '''print(len(found), 'contracts found on Hyperliquid')
for q in sorted(R):
    if q.startswith('single'): print(f"{q[7:]:18} n={len(ev[q]):5} | behind the list " + ' / '.join(f'{x[0]:.1f}' for x in R[q]) + ' | no higher itself ' + ' / '.join(f'{x[1]:.1f}' for x in R[q]))
w = [(q, [e for e in ev.get(f'single one {q} hot', []) if e[1] + 72 < N], [e for e in ev.get(f'single one {q} cold', []) if e[1] + 72 < N]) for q in ('up', 'cx', 'sp', 'ub', 'nl')]; n = sum(len(a) for _, a, _ in w)
if n: print(f"RSI 70 or more next to one: {sum(grade(a, 72)[0] * len(a) for _, a, _ in w if a) / n:.1f} of {n}, {sum((grade(a, 72)[0] - grade(b, 72)[0]) * len(a) for _, a, b in w if a and b) / n:.1f} points more than without")''')
exec(compile(src, 'recount_rules.py with the wick', 'exec'))
