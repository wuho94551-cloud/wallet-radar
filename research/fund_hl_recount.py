# Finds the cases of fund_hl_test.mjs again with other code, for taker_recount.py to hold against the list, the twins and the peers.
#   fund_hl_recount.py <hl.bin> <cases.json> [the cases of fund_hl_test.mjs]
import sys, json, numpy as np, pandas as pd
np.seterr(all='ignore')
raw = open(sys.argv[1], 'rb').read(); n = int.from_bytes(raw[:4], 'little'); h = json.loads(raw[4:4 + n]); N, S = h['N'], len(h['syms']); D = np.frombuffer(raw, dtype='<f4', offset=4 + n).reshape(S, len(h['F']), N)
get = lambda s, f: pd.Series(D[s, h['F'].index(f)].astype('f8')); at = [round((t - h['T0']) / 36e5) for t in h['mStart']] + [N]; cases = {}
for s in range(S):
    here = np.zeros(N, bool); qv = get(s, 'qv').fillna(0).to_numpy()
    for m in range(3, len(h['uni'])):
        if s in h['uni'][m]: here[at[m]:at[m + 1]] = qv[at[m - 1] + 1:at[m] + 1].sum() * 24 / (at[m] - at[m - 1]) >= 5e6   # a list begins with its month, and the first three are only history
    px = get(s, 'px'); here &= (px > 0).to_numpy()
    if not here.any(): continue
    mean = lambda f: get(s, f).rolling(72, min_periods=65).mean(); hl, bn = mean('fund'), mean('fundB'); calm = (px / px.shift(72) - 1).abs() <= .05; here_oi, oi = (get(s, f) * px >= 5e6 for f in ('oi', 'oiB')); edge = -.1 + 1e-9
    for name, v in {'as on the page': (hl <= edge) & calm & here_oi, "HL, Binance's OI": (hl <= edge) & calm & oi, 'HL, neither': (hl <= edge) & calm, 'the record': (bn <= edge) & calm & oi, 'record, same hours': (bn <= edge) & calm & oi & hl.notna(), 'BN, HL volume': (bn <= edge) & calm & here_oi & hl.notna()}.items():
        i = np.flatnonzero(v.to_numpy() & here); cases.setdefault('single ' + name, []).extend((s, int(x)) for x in i[np.diff(i, prepend=-10**6) > 24])   # new: not on within the 24 hours before
json.dump(cases, open(sys.argv[2], 'w'))
if len(sys.argv) > 3:
    js = json.load(open(sys.argv[3]))
    for k, v in js.items(): a, b = set(map(tuple, v)), set(cases['single ' + k]); print(f'{k}: {len(a)} and {len(b)} cases, {len(a - b)} only in the first, {len(b - a)} only in the second')
