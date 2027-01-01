# Puts a graded month into the page: fill_month.py <log of month.yml, job days, without the times in front> <month, e.g. 2026-12> <index.html>
# Appends [right, cases] to the six rows of MONTHS and one entry to `after`. The rows are the coins on the page (the part of the log after ONLY THE COINS ON THE PAGE). What the criteria ask for, all coins that trade enough on
# Binance's futures, is in the first part: how many were right (all), z, and the conditions that failed rule 3 (bad). y: the same z for the coins on the page alone. nl, bt: 새 상장 and a rush on Bithumb alone in that month (month_new.mjs), the coins on the page
import sys, re, json
log, month, page = sys.argv[1:4]; t = open(log).read().split('\nONLY THE COINS ON THE PAGE\n'); assert len(t) == 2, 'the log must have both parts'
def rows(text, head, names):
    part = text.split(head); assert len(part) > 1, head; out = {}
    for l in part[1].split('\n== ')[0].splitlines():
        m = re.match(r'^(\w+)\s+came up\s+(\d+)(?:, graded\s+(\d+) \| (.*?) \|)?', l)
        if m and m[1] in names: n = int(m[3] or 0); out[m[1]] = [round(float(m[4].split(' / ')[1][:-1]) / 100 * n) if n else 0, n]
    return out
six = ('any', 'up', 'cx', 'sp', 'ub', 'two'); old = f'== {month}: '; new = f'== {month} with the new rules'
al, R, more = rows(t[0], old, six), rows(t[1], old, six), rows(t[1], new, ('nl', 'bt')); assert len(al) == len(R) == 6, (al, R)
part = t[0].split(old)[1].split('\n== ')[0]; two = re.search(r'>> rule 2: (met|NOT met) \((.*?)% of (\d+), z (-?[\d.]+)\)', part); z = float(two[4]); assert int(two[3]) == al['any'][1]
here = re.search(r'>> rule 2: (?:met|NOT met) \((.*?)% of (\d+), z (-?[\d.]+)\)', t[1].split(old)[1].split('\n== ')[0]); y = float(here[3]); assert int(here[2]) == R['any'][1]
rule3 = dict(re.findall(r'>> rule 3, (\w+): (held|FAILED|too few cases)', part)); assert len(rule3) == 5, rule3
bad = [k for k, v in rule3.items() if v == 'FAILED']
h = open(page).read(); a = h.index('const MONTHS={'); b = h.index('};', a) + 2; M = h[a:b]
for k, v in R.items():
    M, n = re.subn(rf'(\b{k}:\[(?:\[\d+,\d+\],?)+)\]', lambda m: m[1] + f',[{v[0]},{v[1]}]]', M); assert n == 1, k
e = M.rindex(']'); a0 = M.index('after:[') + 7; was = M[a0:e]; J = lambda v: json.dumps(v, separators=(',', ':'))
one = f"{{z:{z:g},y:{y:g},bad:{J(bad)},all:{J(al['any'])}" + ''.join(f',{k}:{J(v)}' for k, v in more.items()) + '}'; M = M[:a0] + (was + ',' if was else '') + one.replace('"', "'") + M[e:]
open(page, 'w').write(h[:a] + M + h[b:])
print(month, 'on the page', R, more, 'y', y, '| all coins', al, 'z', z, 'rule 2', two[1], rule3, 'bad', bad)
