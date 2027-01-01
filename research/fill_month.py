# Puts a graded month into the page: fill_month.py <output of month_test.mjs> <month, e.g. 2026-12> <index.html>. Appends [right, cases] to the six rows of MONTHS and adds to `after`.
# Where the output also has the count of month_new.mjs (새 상장, and a rush on Bithumb alone), that goes into `after` too
import sys, re, json
out, month, page = sys.argv[1:4]; t = open(out).read(); part = t.split(f'== {month}: ')[1]; part = part.split('\n== ')[0]; R = {}
for l in part.splitlines():
    m = re.match(r'^(\w+)\s+came up\s+(\d+)(?:, graded\s+(\d+) \| (.*?) \|)?', l)
    if m and m[1] in ('any', 'up', 'cx', 'sp', 'ub', 'two'): n = int(m[3] or 0); R[m[1]] = [round(float(m[4].split(' / ')[1][:-1]) / 100 * n) if n else 0, n]
assert len(R) == 6, R
two = re.search(r'>> rule 2: (met|NOT met) \((.*?)% of (\d+), z (-?[\d.]+)\)', part); z = float(two[4]); assert int(two[3]) == R['any'][1]
rule3 = dict(re.findall(r'>> rule 3, (\w+): (held|FAILED|too few cases)', part)); assert len(rule3) == 5, rule3
bad = [k for k, v in rule3.items() if v == 'FAILED']
new = {}; more = t.split(f'== {month} with the new rules')
for l in more[1].split('\n== ')[0].splitlines() if len(more) > 1 else []:
    m = re.match(r'^(nl|bt)\s+came up\s+(\d+)(?:, graded\s+(\d+) \| (.*?) \|)?', l)
    if m: n = int(m[3] or 0); new[m[1]] = [round(float(m[4].split(' / ')[1][:-1]) / 100 * n) if n else 0, n]
h = open(page).read(); a = h.index('const MONTHS={'); b = h.index('};', a) + 2; M = h[a:b]; old = M
for k, v in R.items():
    M, n = re.subn(rf'(\b{k}:\[(?:\[\d+,\d+\],?)+)\]', lambda m: m[1] + f',[{v[0]},{v[1]}]]', M); assert n == 1, k
e = M.rindex(']'); a0 = M.index('after:[') + 7; was = M[a0:e]; one = f'{{z:{z:g},bad:{json.dumps(bad)}' + ''.join(f',{k}:{json.dumps(v)}' for k, v in new.items()) + '}'; M = M[:a0] + (was + ',' if was else '') + one.replace('"', "'") + M[e:]
open(page, 'w').write(h[:a] + M + h[b:])
print(month, R, 'z', z, 'rule 2', two[1], rule3, 'bad', bad, 'new', new)
