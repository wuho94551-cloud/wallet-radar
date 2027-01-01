# Counts what age_test.mjs says again with other code: the conditions come from recount_rules.py (with Bithumb's rushes in 업비트·빗썸 급증, as bithumb_recount.py puts them in with JOIN=1), the hours after they came on and after they
# went off are found with running maxima instead of a walk through the hours, and every share is counted by recount_rules.py's own yardstick.
#   BITHUMB=<bt-0.bin,...> LISTINGS=research/listings.json CASES=cases.json age_recount.py <hist.bin> 5,20,5,5,5 <up-0.bin,...> <spot.bin>
# CASES gets every case under '@single <condition> on <hours>' and '@single <condition> gone <hours>', for taker_recount.py to hold against similar coins.
import os
here = os.path.dirname(os.path.abspath(__file__)); os.environ['JOIN'] = '1'
text = open(os.path.join(here, 'bithumb_recount.py')).read(); last = "exec(compile(src, 'recount_rules.py with Bithumb', 'exec'))"; assert text.count(last) == 1
__file__ = os.path.join(here, 'bithumb_recount.py'); exec(text.replace(last, ''))   # gives src and put
src = put(src, "    c['two'] = many >= 2; c['any'] = many >= 1\n", '''    c['two'] = many >= 2; c['any'] = many >= 1
    seen = on[s] & (hours >= at[3]); none = seen & (many == 0); latest = lambda v: np.maximum.accumulate(np.where(v, hours, -10**6))
    for q in ('any', 'up', 'cx', 'sp', 'ub', 'nl', 'two'):
        b = c[q] & seen if q in c else np.zeros(N, bool); l = latest(b); before = np.concatenate([[-10**6], l[:-1]]); start = latest(b & (hours - before > 24)); others = latest(seen & (many > 0) & ~b) if q != 'any' else np.full(N, -10**6)
        for a in (0, 6, 12, 24, 48, 96): ev.setdefault(f'single {q} on {a}', []).extend((s, int(i)) for i in np.flatnonzero(b & (hours - start == a)))
        for a in (1, 6, 12, 24, 48, 72): ev.setdefault(f'single {q} gone {a}', []).extend((s, int(i)) for i in np.flatnonzero(none & (hours - l == a) & (l > others)))
    st = seen & (c['two'] | (c['nl'] if 'nl' in c else False)); ago = hours - np.concatenate([[-10**6], latest(st)[:-1]]); some = seen & (many > 0)   # hours since 강함 was on before this hour
    put_in = lambda name, v: ev.setdefault('single ' + name, []).extend((s, int(i)) for i in np.flatnonzero(v))
    put_in('strong on 0', st & (ago > 24)); put_in('one', some & ~st & (ago > 24) & (hours % 6 == 0))
    for a in (1, 6, 12, 24): at_a = seen & ~st & (ago == a); put_in(f'strong both {a}', at_a); put_in(f'strong faded {a}', at_a & some); put_in(f'strong gone {a}', at_a & ~some)
''')
src = put(src, "for name, j in (('PAST', 0), ('DOWN', 1)): print(name, json.dumps({q: [round(x[j], 1) for x in R[q]] + [len(ev[q])] for q in R}))", '''LATE = ['strong on 0', 'one'] + [f'strong {w} {g}' for g in (1, 6, 12, 24) for w in ('both', 'faded', 'gone')]
for q in ('any', 'up', 'cx', 'sp', 'ub', 'nl', 'two', 'late'):
    for a in LATE if q == 'late' else [f'{q} on {x}' for x in (0, 6, 12, 24, 48, 96)] + [f'{q} gone {x}' for x in (1, 6, 12, 24, 48, 72)]:
        k = 'single ' + a; print(f"{a:12} n={len(ev.get(k, [])):5} | " + (' / '.join(f'{x[0]:.1f}' for x in R[k]) if ev.get(k) else 'none'))''')
exec(compile(src, 'recount_rules.py with the age of the signals', 'exec'))
