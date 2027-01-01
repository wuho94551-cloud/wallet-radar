# Are all files of the month out? Says how much of each series is there on the last day, for the coins on its list, and nothing about what came of it. Ends with an error when it is too early to grade.
# Usage: month_ready.py <hist.bin> <spot.bin>
import sys, json, numpy as np
def read(f): raw = open(f, 'rb').read(); n = int.from_bytes(raw[:4], 'little'); return json.loads(raw[4:4 + n]), np.frombuffer(raw, dtype='<f4', offset=4 + n)
h, x = read(sys.argv[1]); N, F = h['N'], h['F']; A = x.reshape(len(h['syms']), len(F), N); L = h['uni'][-1]; late = []
for f in ('px', 'qv', 'oi', 'gl', 'tp', 'fund'):
    v = (~np.isnan(A[L, F.index(f), N - 25:N - 1])).mean(); print(f'{f}: {v * 100:.1f}% of the last day for {len(L)} coins'); late += [f] if v < .95 else []
g, y = read(sys.argv[2]); B = y.reshape(len(g['m']), 2, N); on = [k for k, m in enumerate(g['m']) if m['j'] in L and not np.isnan(B[k, 1, N - 25 - 168:N - 25]).all()]
v = (~np.isnan(B[on, 1, N - 25:N - 1])).mean(); print(f'spot: {v * 100:.1f}% of the last day for {len(on)} pairs'); late += ['spot'] if v < .95 else []
if late: sys.exit('too early, not out yet: ' + ', '.join(late))
print('everything is there')
