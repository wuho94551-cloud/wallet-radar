# Finds the cases of bithumb_test.mjs again with other code: recount_rules.py as it is, with Bithumb's rushes put in as further cases, for taker_recount.py to grade.
#   BITHUMB=<bt-0.bin,...> LISTINGS=research/listings.json CASES=cases.json bithumb_recount.py <hist.bin> 5,20,5,5,5 <up-0.bin,...> <spot.bin>
# Cases: '@single bithumb 5' and '@single bithumb 2' (at least $5M, $2M), '... alone' with none of the five conditions on, '... beside' with one or more on, and 'one with 5', 'one without' for a condition that is on by itself.
import os, re
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'recount_rules.py')).read()
def put(text, old, new, times=1):
    assert text.count(old) == times, (old, text.count(old)); return text.replace(old, new)
# 1. Bithumb's files are read by the same lines as Upbit's. Only its days are other ones: they begin at midnight in Seoul, 15:00 UTC of the day before
block = re.search(r"^if len\(sys\.argv\) > 3 and sys\.argv\[3\]:\n(?:    .*\n)+", src, re.M).group(0)
mine = put(put(put(put(block, "if len(sys.argv) > 3 and sys.argv[3]:", "bithumb = {}\nif True:"), "sys.argv[3].split(',')", "os.environ['BITHUMB'].split(',')"), "hours * H - D0) / 864e5)", "hours * H - D0 + 324e5) / 864e5)"), "upbit[s] = (", "bithumb[s] = (")
src = put(src, "# Binance's spot market: where", mine + "# Binance's spot market: where")
# With JOIN=1 Bithumb's rush (at least $2M) is part of the condition of Upbit's, as on the page, and this counts the page's numbers again
if os.environ.get('JOIN'): src = put(src, "    for q in c: c[q] = c[q] & (vol >= lim[q])", "    if s in bithumb: c['ub'] = c.get('ub', np.zeros(N, bool)) | (bithumb[s][0] >= 2e6) & (bithumb[s][1] >= 5)\n    for q in c: c[q] = c[q] & (vol >= lim[q])")
# 2. a case is the first hour of a rush (none within 24 hours before) if Upbit's was not on then nor within the 24 hours before
else: src = put(src, "    c['two'] = many >= 2;", '''    if s in bithumb:
        here = on[s] & (hours >= at[3]); ub = np.cumsum(c['ub'] & here) if 'ub' in c else np.zeros(N, int); quiet = ub - np.concatenate([np.zeros(25, int), ub[:-25]]) == 0
        for most in (5, 2):
            r = (bithumb[s][0] >= most * 1e6) & (bithumb[s][1] >= 5); first = np.zeros(N, bool); was = -10**9
            for i in np.flatnonzero(r & here):
                if i - was > 24: first[i] = True
                was = i
            first &= quiet; c[f'single bithumb {most}'] = first; c[f'single bithumb {most} alone'] = first & (many == 0); c[f'single bithumb {most} beside'] = first & (many > 0)
            c[f'single one with {most}'] = (many == 1) & r; c[f'single one without {most}'] = (many == 1) & ~r & (bithumb[s][0] >= 0)
    c['two'] = many >= 2;''')
exec(compile(src, 'recount_rules.py with Bithumb', 'exec'))
