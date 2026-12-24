# Compares what the collector took from Upbit with a count made here from other calls. Usage: check_upbit.py index.json ub.json <index.json of before>
import json, sys, time, urllib.request, statistics as st
from datetime import datetime, timezone
idx = json.load(open(sys.argv[1])); ub = json.load(open(sys.argv[2])); T = idx['t'] / 1000; rows = {c['c']: c for c in idx['coins']}
last = 0
def get(q):
    global last
    for i in range(4):
        time.sleep(max(0, last + .13 - time.time())); last = time.time()
        try: return json.load(urllib.request.urlopen(urllib.request.Request('https://api.upbit.com/v1/' + q, headers={'accept': 'application/json'}), timeout=20))
        except Exception as e: err = e; time.sleep(2)
    raise err
def ts(s): return datetime.fromisoformat(s).replace(tzinfo=timezone.utc).timestamp()
markets = {m['market']: m for m in get('market/all?isDetails=false') if m['market'].startswith('KRW-')}
print(len(markets), 'markets in won;', len(rows), 'coins in the index;', sum(1 for c in rows.values() if c.get('ub')), 'with a row from Upbit')
usdt = get('ticker?markets=KRW-USDT')[0]['trade_price']; print('won a dollar by USDT', usdt)
def name(c): return c[1:] if len(c) > 1 and c[0] == 'k' and c[1].isupper() else c
def mult(c): return 1000 if name(c) != c else 1
# every coin that trades enough: on Upbit by name or not, taken or not
big = [c for c in rows.values() if (c.get('bv') or 0) >= 5 and ':' not in c['c']]
there = [c for c in big if 'KRW-' + name(c['c']) in markets]; taken = [c for c in there if c.get('ub')]
tick = {x['market']: x for x in get('ticker/all?quote_currencies=KRW')}
print(len(big), 'coins trade $5M a day,', len(there), 'have a market of that name,', len(taken), 'taken')
print('not taken:', [(c['c'], markets['KRW-' + name(c['c'])]['english_name'], round(tick['KRW-' + name(c['c'])]['trade_price'] * mult(c['c']) / c['px'] / usdt, 4)) for c in there if not c.get('ub')])
print('taken without a market of that name:', [c['c'] for c in big if c.get('ub') and c not in there], '| with a row but too small:', [c for c, r in rows.items() if r.get('ub') and (r.get('bv') or 0) < 5])
day = int(T // 86400); worst = []; bad = 0; n = 0; rat = []; firsts = []
for c in taken:
    m = 'KRW-' + name(c['c']); d = get(f'candles/days?market={m}&count=60'); v = {int(ts(k['candle_date_time_utc']) // 86400): k['candle_acc_trade_price'] for k in d}; first = min(v)
    use = [v.get(x, 0) for x in range(day - 31, day - 1)]; usual = sum(use) / 30 if first < day - 31 else None
    h = get(f'candles/minutes/60?market={m}&count=30'); cur = T // 3600 * 3600; hours = {ts(k['candle_date_time_utc']): k['candle_acc_trade_price'] for k in h}
    lo, hi = sum(hours.get(cur - 3600 * i, 0) for i in range(0, 24)), sum(hours.get(cur - 3600 * i, 0) for i in range(0, 25))   # the last 24 hours lie between 24 and 25 candles
    u = c['ub']; price = tick[m]['trade_price'] * mult(c['c']) / c['px']; rat.append(price); n += 1
    if first >= day - 31: firsts.append((c['c'], day - first, u, len(d)))
    fx = u.get('x'); got = fx and fx * usual / (u['v']) if usual else None   # should be the won per dollar the collector used, the same for all
    worst.append((c['c'], u['v'], round(lo / usdt), round(hi / usdt), got)); stored = ub['m'][c['c']]
    if stored[0] != day or (usual is None) != (stored[1] is None) or usual and abs(stored[1] / usual - 1) > 1e-4: bad += 1; print('usual day differs', c['c'], stored, day, usual)
won = [w[4] for w in worst if w[4]]
print('compared', n, 'coins, usual day wrong for', bad, '| won a dollar the collector used: ', round(min(won), 2), 'to', round(max(won), 2), '| by the middle of the prices', round(st.median(rat), 2))
off = [w for w in worst if not (min(w[2], w[3]) * .97 - 2000 <= w[1] <= max(w[2], w[3]) * 1.03 + 2000)]
print('24 hours outside what the hourly candles allow:', len(off), off[:12])
dev = sorted((abs(r / st.median(rat) - 1), c['c'], round(r, 2)) for r, c in zip(rat, taken))
print('prices furthest from the middle:', dev[-6:]); print('new within a month:', firsts)
top = sorted((c for c in taken if c['ub'].get('x')), key=lambda c: -c['ub']['x'])[:15]
print('busiest against the usual day:', [(c['c'], c['ub']) for c in top])
