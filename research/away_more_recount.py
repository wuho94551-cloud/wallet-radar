# Counts what away_more.mjs says again with other code: away_recount.py finds the coins that are not on Hyperliquid and the conditions without 숏 쏠림, here the sentences that stand next to them are counted.
#   the environment of away.yml: CASES_FROM=away_more_recount.py top_recount.py <hist.bin> 5,20,5,5,5 <up-0.bin,...> <spot.bin>        (top_recount.py runs this file first and then counts what came first, 10% down or up)
import os
here = os.path.dirname(os.path.abspath(__file__))
text = open(os.path.join(here, 'away_recount.py')).read(); last = "exec(compile(src, 'recount_rules.py with the coins that are not on Hyperliquid', 'exec'))"; assert text.count(last) == 1
__file__ = os.path.join(here, 'away_recount.py'); exec(text.replace(last, ''))   # gives src, with the coins that are away, and put
# when a coin is on Hyperliquid has to be known before the walk through the coins
part = src[src.index("import gzip\n"):src.index("def full(E, k):")]; src = src.replace(part, '')
src = put(src, "look = np.zeros((S, N), bool)", "look = np.zeros((S, N), bool)\n" + part)
src = put(src, "    top, low = np.fmax(window(", '''    gone_to = look[s] & ~there[s]; mine = on[s] & (hours >= at[3]) & gone_to; three = Z('up') | Z('cx') | (Z('sp') & WITH); rush = three & spot.get(s, dark); many_free = free + rush
    c['free bs'] = rush; c['free not bs'] = three & ~rush; c['free sp bs'] = Z('sp') & rush; c['free sp not bs'] = Z('sp') & ~rush; c['masked any'] = (free >= 1) & gone_to
    latest = lambda v: np.maximum.accumulate(np.where(v, hours, -10**6)); none = mine & (many_free == 0); F = {'any': free >= 1, 'up': Z('up'), 'cx': Z('cx'), 'ub': Z('ub'), 'nl': Z('nl'), 'two': many_free >= 2, **({'sp': Z('sp')} if WITH else {})}
    for q, v in F.items():
        b = v & mine; l = latest(b); before = np.concatenate([[-10**6], l[:-1]]); start = latest(b & (hours - before > 24)); others = latest(mine & (many_free > 0) & ~b) if q != 'any' else np.full(N, -10**6)
        for a in (0, 6, 12, 24, 48, 96): ages.setdefault(f'{q} on {a}', []).extend((s, int(i)) for i in np.flatnonzero(b & (hours - start == a)))
        for a in (1, 6, 12, 24, 48, 72): ages.setdefault(f'{q} gone {a}', []).extend((s, int(i)) for i in np.flatnonzero(none & (hours - l == a) & (l > others)))
    st = mine & (F['two'] | F['nl']); ago = hours - np.concatenate([[-10**6], latest(st)[:-1]]); some = mine & (many_free > 0)
    def keep(name, v): ages.setdefault(name, []).extend((s, int(i)) for i in np.flatnonzero(v))
    keep('strong on 0', st & (ago > 24)); keep('one', some & ~st & (ago > 24) & (hours % 6 == 0))
    for a in (1, 6, 12, 24): w = mine & ~st & (ago == a); keep(f'strong both {a}', w); keep(f'strong faded {a}', w & some); keep(f'strong gone {a}', w & ~some)
    top, low = np.fmax(window(''')
src = put(src, "ev = {}; look = ", "ev = {}; ages = {}; look = ")
# the record itself was counted before; now the lines of away_more.mjs
src = src[:src.index("for q, name in (('free any', 'any')")] + '''
mine = lambda key: [e for e in ev.get(key, []) if look[e[0], e[1]] and not there[e[0], e[1]]]; sh = lambda E: ' / '.join(f'{grade(E, k)[0]:.1f}' for k in (24, 72, 168))
days = [(s, i) for i in range(-(-at[3] // 24) * 24, N - 72, 24) for s in np.flatnonzero(on[:, i] & look[:, i] & ~there[:, i])]
for t, E in (('all years', days), ('since 2025-07-01', [e for e in days if e[1] >= split])):
    b, n = grade(E, 72); j = np.mean([P[s, i + 72] / P[s, i] - 1 >= .2 for s, i in E]) * 100; print(f'{t}: {len(E)} coin-days, behind the middle of the list 3 days later {b:.1f}%, no higher itself {n:.1f}%, 20% higher {j:.1f}%')
for q in ('bs', 'not bs') + (('sp bs', 'sp not bs') if WITH else ()): print(f"MORE {q:6} n={len(mine('free ' + q))} | {sh(mine('free ' + q))} | high {sh(mine('free ' + q + ' high'))} | below {sh(mine('free ' + q + ' below'))}")
LATE = ['strong on 0', 'one'] + [f'strong {w} {g}' for g in (1, 6, 12, 24) for w in ('both', 'faded', 'gone')]
for q in ('any', 'up', 'cx') + (('sp',) if WITH else ()) + ('ub', 'nl', 'two', 'late'):
    for a in LATE if q == 'late' else [f'{q} on {x}' for x in (0, 6, 12, 24, 48, 96)] + [f'{q} gone {x}' for x in (1, 6, 12, 24, 48, 72)]: print(f"{a:12} n={len(ages.get(a, [])):5} | " + (sh(ages[a]) if ages.get(a) else 'none'))
ev = {name + w: mine(q + w) for q, name in (('free any', 'any'), ('up', 'up'), ('cx', 'cx'), *((('sp', 'sp'),) if WITH else ()), ('ub', 'ub'), ('nl', 'nl'), ('free two', 'two')) for w in ('', ' high', ' below')}
for w in (' high', ' below'): ev['any' + w] = cases_masked['masked any' + w]
'''
src = put(src, "for w in (' high', ' below'): ev['any' + w] = cases_masked['masked any' + w]\n", "")   # see the next line
src = put(src, "ev = {name + w: mine(q + w)", "masked = {w: ev.get('masked any' + w, []) for w in (' high', ' below')}\nev = {name + w: mine(q + w)") + "for w in masked: ev['any' + w] = masked[w]\n"
exec(compile(src, 'recount_rules.py with the sentences next to the coins that are not on Hyperliquid', 'exec'))
