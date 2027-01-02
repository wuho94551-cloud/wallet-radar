# Finds the cases of surge_test.mjs again with other code, recount_rules.py with Bithumb's rushes (bithumb_recount.py, JOIN=1), and counts them against the middle of the list. taker_recount.py then holds them against the coins that swing alike.
#   WHERE=here|away|both SHORTS=.2 BITHUMB=<..> LISTINGS=<..> [LATE=1 HLD=<hd-0.json.gz,...>] OUT=py.json [JS=js.json] surge_recount.py <hist.bin> 5,20,5,5,5 <up-0.bin,...> <spot.bin>
# OUT: the cases of the coins in question, JS: those that surge_test.mjs wrote down (CASES), to be compared one by one
import os
here = os.path.dirname(os.path.abspath(__file__)); os.environ['JOIN'] = '1'; WHERE = os.environ.get('WHERE', 'here')
text = open(os.path.join(here, 'bithumb_recount.py')).read(); last = "exec(compile(src, 'recount_rules.py with Bithumb', 'exec'))"; assert text.count(last) == 1
__file__ = os.path.join(here, 'bithumb_recount.py'); exec(text.replace(last, ''))   # gives src and put
src = put(src, "spot = {}\n", "spot = {}; pair = {}\n")
src = put(src, "spot[m['j']] = (d >= 5e6) & (d / usual >= 5)", "spot[m['j']] = (d >= 5e6) & (d / usual >= 5); pair[m['j']] = ~np.isnan(d)")
src = put(src, "P = np.empty((S, N)); on = np.zeros((S, N), bool); ev = {}", "P = np.empty((S, N)); on = np.zeros((S, N), bool); ev = {}; look = np.zeros((S, N), bool); still = np.zeros((S, N), bool); assert h['T0'] % 864e5 == 0")
src = put(src, "    c['two'] = many >= 2; c['any'] = many >= 1\n", '''    c['two'] = many >= 2; c['any'] = many >= 1
    traded = get(s, 'qv'); day = np.array([traded[a * 24 + 1:a * 24 + 25].sum() for a in range((N - 1) // 24)]); usual = np.full(N, np.nan); sum24 = np.full(N, np.nan); sum24[23:] = np.lib.stride_tricks.sliding_window_view(traded, 24).sum(1)   # NaN where an hour is missing
    for today in range(2, N // 24 + 1):
        known = day[max(0, today - 31):today - 1]; known = known[~np.isnan(known)]
        if len(known) >= 27: usual[today * 24:today * 24 + 24] = known.mean()
    dark = np.zeros(N, bool); Z = lambda q: c.get(q, dark); rush = (sum24 >= 5e6) & (sum24 >= 5 * usual) & (vol >= 5); three = Z('up') | Z('cx') | Z('sp'); strong = (many >= 2) | Z('nl'); still[s] = ~(three | Z('ub') | Z('nl'))
    c['fu'] = rush; c['a'] = rush & three & ~strong; c['b'] = rush & Z('ub') & ~three & ~strong; c['two a'] = c['two'] | c['a']; c['two b'] = c['two'] | c['b']; c['two ab'] = c['two a'] | c['b']; c['any fu'] = c['any'] | rush
    look[s] = pair.get(s, dark) | ((upbit[s][0] >= 0) if s in upbit else dark) | ((bithumb[s][0] >= 0) if s in bithumb else dark)
''')
src = put(src, "if os.environ.get('CASES'): json.dump(", '''import gzip
there = np.ones((S, N), bool)
if WHERE != 'here':
    parts = [json.load(gzip.open(f, 'rt')) for f in os.environ['HLD'].split(',')]; HLC = {k: v for p in parts for k, v in p['c'].items()}; ends = int((parts[0]['D0'] - h['T0']) // 864e5) + 1; there[:] = False
    for s, sym in enumerate(h['syms']):
        b = sym[:-4]; names = ['k' + b[4:], b[4:]] if b.startswith('1000') and not b[4:5].isdigit() else [b.lstrip('0123456789') if b.startswith('10') and not b.startswith('1000') or b[:5] == '10000' else b[2:] if b.startswith('1M') else b, b]
        o = next((HLC[x] for x in names if x in HLC), None)
        if not o: continue
        cl = np.array([x or np.nan for x in o['c']], 'f8'); row = (np.arange(len(cl)) + ends) * 24; fine = (row >= 0) & (row < N) & (cl > 0); real = get(s, 'px'); q = cl[fine] / real[row[fine]]; q = q[np.isfinite(q)]
        if not len(q): continue
        m = np.median(q)
        if abs(m / 10.0 ** round(float(np.log10(m))) - 1) > .1: continue
        got = row[cl > 0]; there[s, max(0, got[0]):N if got[-1] >= N - 30 else got[-1] + 1] = True
ev['fu alone'] = [(s, i) for s, i in ev.get('fu', []) if still[s, i]]; ev['fu with'] = [(s, i) for s, i in ev.get('fu', []) if not still[s, i]]
def full(E, k): return (*grade(E, k), sum(i + k < N and i + k <= over for _, i in E))
split = at[h['months'].index('2025-07')] if '2025-07' in h['months'] else N; out = {}
for g, mine in (('page', lambda s, i: there[s, i]), ('seen', lambda s, i: look[s, i] and not there[s, i])):
    if WHERE not in ('both', {'page': 'here', 'seen': 'away'}[g]): continue
    for name in ('fu', 'fu alone', 'fu with', 'a', 'b', 'two', 'two a', 'two b', 'two ab', 'any', 'any fu'):
        pick = lambda q: [e for e in ev.get(q, []) if mine(*e)]; E = pick(name); out[f'single {g} {name}'] = [[int(s), int(i)] for s, i in E]; a = [full(E, k) for k in (24, 72, 168)]; z = full([e for e in E if e[1] >= split], 72); hi, lo = ([grade(pick(name + t), k)[0] for k in (24, 72, 168)] for t in (' high', ' below'))
        print(f"SURGE {g} {name:8} n={len(E)} | " + ' / '.join(f'{x[0]:.1f} of {x[2]}' for x in a) + f' | since {z[0]:.1f} of {z[2]}' + ('' if ' high' not in ' '.join(k for k in ev if k.startswith(name + ' h')) else ' | high ' + ' / '.join(f'{x:.1f}' for x in hi) + ' | below ' + ' / '.join(f'{x:.1f}' for x in lo)) + ' | no higher itself ' + ' / '.join(f'{x[1]:.1f}' for x in a))
if os.environ.get('OUT'): json.dump(out, open(os.environ['OUT'], 'w'))
if os.environ.get('JS'):
    js = json.load(open(os.environ['JS']))
    for k, q in (('fu', 'fu'), ('fu high', 'fu high'), ('fu below', 'fu below'), ('fu alone', 'fu alone'), ('a', 'a'), ('b', 'b'), ('two now', 'two'), ('any now', 'any')): a, b = set(map(tuple, js[k])), {(int(s), int(i)) for s, i in ev.get(q, [])}; print(f'{k}: {len(a)} and {len(b)} cases, {len(a - b)} only in the first, {len(b - a)} only in the second')
raise SystemExit
if os.environ.get('CASES'): json.dump(''')
exec(compile(src, 'recount_rules.py with the rush on the futures', 'exec'))
