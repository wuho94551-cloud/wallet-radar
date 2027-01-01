# Are two tables of fetch.mjs or spot_fetch.mjs the same? Says for every series in how many rows they differ. Usage: month_same.py <a.bin> <b.bin>
import sys, json, numpy as np
def read(f):
    raw = open(f, 'rb').read(); n = int.from_bytes(raw[:4], 'little'); h = json.loads(raw[4:4 + n]); N = h['N']
    if 'F' in h: names, F = h['syms'], h['F']
    else: names, F = [str(m['j']) + '=' + '+'.join(m['from']) for m in h['m']], ['px', 'qv']
    return h, names, F, np.frombuffer(raw, dtype='<f4', offset=4 + n).reshape(len(names), len(F), N)
a, x, F, A = read(sys.argv[1]); b, y, _, B = read(sys.argv[2]); print(f'{len(x)} and {len(y)} names, only in one: {sorted(set(x) ^ set(y)) or "none"}; lists of the months {"the same" if a.get("uni") == b.get("uni") else "DIFFERENT"}'); bad = 0
for j, f in enumerate(F):
    u, v = (np.array([T[n.index(s), j] for s in x if s in y]) for T, n in ((A, x), (B, y))); only = (np.isnan(u) != np.isnan(v)).sum(); d = ~np.isnan(u) & ~np.isnan(v) & (u != v); bad += only + d.sum()
    print(f'{f}: {(~np.isnan(u)).sum()} values, {only} in one table only, {d.sum()} differ' + (f', at most by {np.max(abs(u[d] / v[d] - 1)) * 100:.3g}%' if d.any() else ''))
print('THE SAME' if not bad and x == y and a.get('uni') == b.get('uni') else 'NOT THE SAME')
