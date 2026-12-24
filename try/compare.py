# What a run of the changed collector did to the published data. Usage: compare.py <folder with before, data and second>
import json, os, sys
D = sys.argv[1]; R = lambda d, f: json.load(open(f'{D}/{d}/{f}')); DS = ('before', 'data', 'second')
b, a, s = [R(d, 'score.json') for d in DS]
k = lambda e: (e['c'], e['k'], e['t'], json.dumps(e.get('y')), e.get('hi'), e['px'])
print('versions', b['v'], a['v'], s['v'], '| events', len(b['ev']), len(a['ev']), len(s['ev']), '| the same events:', [k(e) for e in b['ev']] == [k(e) for e in a['ev']] == [k(e) for e in s['ev']])
res = lambda x: [(e.get('r24'), e.get('r72'), e.get('r168')) for e in x['ev']]
print('results kept:', all(not p or p == q for x, y in zip(res(b), res(a)) for p, q in zip(x, y)))
o = [R(d, 'snap/on.json') for d in DS]; print('on', *map(len, o), '| new', sorted(set(o[1]) - set(o[0]))[:8], '| gone', sorted(set(o[0]) - set(o[1]))[:8])
u, w = R('data', 'ub.json'), R('second', 'ub.json')
print('ub.json', len(u['m']), 'coins', os.path.getsize(f'{D}/data/ub.json'), 'bytes | the second run kept the usual days:', u['m'] == w['m'], '| newer:', u['t'] < w['t'])
i = [R(d, 'index.json') for d in DS]; f = [set().union(*map(set, x['coins'])) for x in i]
print('new fields', f[1] - f[0], '| lost', f[0] - f[1], '| index.json bytes', *[os.path.getsize(f'{D}/{d}/index.json') for d in DS])
fl = [{os.path.relpath(os.path.join(r, n), f'{D}/{d}') for r, _, ns in os.walk(f'{D}/{d}') for n in ns} for d in DS]; print('files added', sorted(fl[1] - fl[0])[:10], '| gone', sorted(fl[0] - fl[1])[:10])
print('stocks or PAXG with a row:', [c['c'] for c in i[1]['coins'] if c.get('ub') and (':' in c['c'] or c['c'] == 'PAXG')])
