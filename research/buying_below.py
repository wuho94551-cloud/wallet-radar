# How much hangs on the wallets that were asked for in addition (from $50M ever traded, it was $200M in 2026)? Says how many of them are in the group at the first of each month, and writes the positions once more without them, so that
# year_test.mjs can be run on what the old bar would have found. buying_below.py <year> <folder for the copies> <pos-*.jsonl.gz ...>
import sys, gzip, json, os, datetime as dt
Y, out = int(sys.argv[1]), sys.argv[2]; os.makedirs(out, exist_ok=True); W = []
for f in sys.argv[3:]:
    with gzip.open(f, 'rt') as i, gzip.open(os.path.join(out, os.path.basename(f)), 'wt') as o:
        for l in i:
            w = json.loads(l); W.append((w['below'], w['mm'], w['av']))
            if not w['below']: o.write(l)
def asof(h, t, j):
    v = None
    for x in h:
        if x[0] > t: break
        v = x[j]
    return v
for m in range(1, 13):
    t = (dt.date(Y, m, 1) - dt.date(1970, 1, 1)).days * 24; R = [(asof(av, t, 2), b, mm) for b, mm, av in W if (asof(av, t, 1) or 0) >= 1e5 and (asof(av, t, 2) or 0) >= 1e6]; R.sort(key=lambda x: -x[0]); G = [x for x in R[:300] if not x[2]]
    print(f'{Y}-{m:02d}: {len(R)} wallets with a profit of $1M and more, {len(G)} in the group (the last one of the 300 had ${R[:300][-1][0] / 1e6:.1f}M), {sum(x[1] for x in G)} of them below the old bar')
