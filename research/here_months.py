# The months of month_test.mjs (SERIES) again with other code, all at once: recount_rules.py as it is for the cases, with the four old conditions.
#   here_months.py <hist.bin> 5,20,5,5 <up-0.bin,...> <spot.bin>
import os, sys
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'recount_rules.py')).read(); k = src.index("if os.environ.get('CASES'): json.dump("); exec(compile(src[:k], 'recount_rules.py', 'exec'))
out = {'from': h['months'][3]}
for q in ('any', 'up', 'cx', 'sp', 'ub', 'two'):
    out[q] = []
    for m in range(3, len(h['uni'])):
        a, over = at[m], at[m + 1] if m + 1 < len(at) else N; E = [(s, i) for s, i in ev.get(q, []) if a <= i and i + 72 <= over and i < over and i + 72 < N]; hit = n = 0
        for s, i in E:
            L = np.flatnonzero(on[:, i])
            if len(L) < 6: continue
            r = P[L, i + 72] / P[L, i] - 1; me = r[L == s][0]; x = np.median(r[L != s]); n += 1; hit += 1 if me < x else .5 if me == x else 0
        out[q].append([int(hit + .5), n])
print('SERIES ' + json.dumps(out, separators=(',', ':')))
