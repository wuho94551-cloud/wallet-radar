# Counts the numbers shown on the page (PAST and DOWN of `backtest.mjs <hist.bin> rules`, with Upbit those of upbit_test.mjs, with Binance's spot market too those of spot_test.mjs, part "page") again, written apart from it.
# Usage: recount_rules.py <hist.bin> <smallest daily volume in $M for: a jump, the crowd against the top traders, shorts paying, a rush on Upbit>, e.g. 5,20,5,5 [up-0.bin,up-1.bin,up-2.bin [spot.bin [taker.bin]]]
# With taker.bin a rise that spot did not follow (`late` of taker_site.mjs) is known too: BESIDE=up,cx,sp names the conditions next to which it counts, and CASES=<file> writes down when one
# of up, cx and sp was on by itself, with it and without it (taker_old.mjs), for taker_recount.py to grade against the other yardsticks. An empty name, '', stands for no file.
# With LISTINGS=<listings.json> (listing_fetch.mjs) CASES also gets the first trades on other exchanges: listed <exchange>, listed any, next to one condition in the first 12 h, and with none on (listing_test.mjs).
# A fifth number after the volumes, e.g. 5,20,5,5,5, makes a new listing on any of the four exchanges a condition of its own in the first 12 h (the rules of the page from January 2027 on).
# With MORE=<more.json> (okx_fetch.mjs) as well, CASES also gets the first trades on OKX and Kraken that no other exchange had within 48 hours before, all of them and those with none of the conditions on (okx_test.mjs).
# SHORTS=.2 for the rules since January 2027 (rules_strong.txt): the shorts have to pay 20% a year, not 10% (fund_strength_test.mjs).
# LATE=1: the shorts' funding and the open interest are those of the last midnight whose files are out, today's from 12:00 UTC on (late_test.mjs), as the collector knows them for a coin that is not on Hyperliquid.
# With MONTH=2026-12 in the environment only the cases that came up in that month, and only what was over by its end (month_test.mjs).
import os, sys, json, calendar, numpy as np
np.seterr(all='ignore')
raw = open(sys.argv[1], 'rb').read(); n = int.from_bytes(raw[:4], 'little'); h = json.loads(raw[4:4 + n]); N, S = h['N'], len(h['syms'])
D = np.frombuffer(raw, dtype='<f4', offset=4 + n).reshape(S, len(h['F']), N); get = lambda s, f: D[s, h['F'].index(f)].astype('f8')
lim = dict(zip(('up', 'cx', 'sp', 'ub', 'nl'), map(float, sys.argv[2].split(',')))); at = [round((t - h['T0']) / 36e5) for t in h['mStart']]; hours = np.arange(N)
month = os.environ.get('MONTH'); began, over = [at[h['months'].index(month) + d] for d in (0, 1)] if month else (at[3], N)   # the month's rows; its last price is in row `over`
def back(a, k): o = np.full(N, np.nan); o[k:] = a[:-k]; return o
def window(a, k, best):   # highest or lowest of the last k hours, by doubling
    o = np.where(a > 0, a, np.nan); w = 1
    while w < k: j = min(w, k - w); b = np.full(N, np.nan); b[j:] = o[:-j]; o = best(o, b); w += j
    return o

# Upbit: for every contract the dollars of the last 24 hours, how many times the usual day (the 30 whole days that ended before yesterday) that is, and the hours since its first trade there
upbit = {}
if len(sys.argv) > 3 and sys.argv[3]:
    when = lambda d: calendar.timegm((*map(int, d.split('-')), 15, 0, 0)) * 1000; H = 36e5; best = {}
    for f in sys.argv[3].split(','):
        raw2 = open(f, 'rb').read(); n2 = int.from_bytes(raw2[:4], 'little'); g = json.loads(raw2[4:4 + n2]); x = np.frombuffer(raw2, dtype='<f4', offset=4 + n2); p = 0
        r = sorted((when(d), v) for d, v in g['fx']); won = np.array([v for _, v in r])[np.maximum(0, np.searchsorted([t for t, _ in r], h['T0'] + hours * H, side='right') - 1)]
        for m in g['m']:
            day, px, qv = (x[p + a:p + b].astype('f8') for a, b in ((0, g['ND']), (g['ND'], g['ND'] + N), (g['ND'] + N, g['ND'] + 2 * N))); p += g['ND'] + 2 * N
            last = np.maximum.accumulate(np.where(px > 0, hours, -1)); held = np.where((last >= 0) & (hours - last <= 3), px[np.maximum(last, 0)], np.nan)
            for s, k in m['on']:
                v = (held * k / (x[p:p + N] * won) - 1)[::6]; p += N; v = v[~np.isnan(v)]
                if not len(v): continue
                c = abs(np.median(v))
                if c >= .12 or (abs(v - np.median(v)) > .25).mean() > .1 or (s in best and best[s] <= c): continue
                best[s] = c; ok = ~np.isnan(qv); t, k24 = np.cumsum(np.where(ok, qv, 0)), np.cumsum(ok)
                sum24, n24 = t - np.concatenate([np.zeros(24), t[:-24]]), k24 - np.concatenate([np.zeros(24), k24[:-24]]); d24 = np.where((n24 >= 21.6) & (hours >= 23), sum24 / n24 * 24, np.nan)
                D0 = g['D0']; today = np.floor((h['T0'] + hours * H - D0) / 864e5).astype(int); first = round(((m['first'] or 0) - D0) / 864e5); run = np.concatenate([[0], np.cumsum(day)]); lo = today - 31
                usual = np.where((lo >= 0) & (lo > first), (run[np.maximum(lo + 30, 0)] - run[np.maximum(lo, 0)]) / 30, np.nan); age = hours - m['born'] + 1
                fresh = (m['u'] not in 'A POL RENDER KAIA AWE BTT BEAM SKY G'.split()) and (m['first'] or 0) > D0 + 60 * 864e5
                upbit[s] = (d24 / won, d24 / usual, (age >= 1) & (age <= 12) & fresh, np.where(fresh, age, 0))
# Binance's spot market: where the last 24 hours had at least $5M and five times the average of the 30 whole days (UTC) that ended before yesterday
spot = {}
if len(sys.argv) > 4 and sys.argv[4]:
    raw3 = open(sys.argv[4], 'rb').read(); n3 = int.from_bytes(raw3[:4], 'little'); g = json.loads(raw3[4:4 + n3]); x = np.frombuffer(raw3, dtype='<f4', offset=4 + n3).reshape(len(g['m']), 2, N)
    for m, (_, q) in zip(g['m'], x):
        ok = ~np.isnan(q); t, k = (np.concatenate([[0.0], np.cumsum(v, dtype='f8')]) for v in (np.where(ok, q, 0), ok)); e = hours // 24 * 24 - 23; a = e - 720   # rows a .. e-1: the 30 days
        with24 = hours >= 23; d = np.where(with24 & (k[hours + 1] - k[np.maximum(hours - 23, 0)] >= 21.6), (t[hours + 1] - t[np.maximum(hours - 23, 0)]) / (k[hours + 1] - k[np.maximum(hours - 23, 0)]) * 24, np.nan)
        z = a >= 1; n30 = np.where(z, k[np.maximum(e, 0)] - k[np.maximum(a, 0)], 0); usual = np.where(n30 >= 648, (t[np.maximum(e, 0)] - t[np.maximum(a, 0)]) / n30 * 24, np.nan); spot[m['j']] = (d >= 5e6) & (d / usual >= 5)
# Binance's spot market against its futures: where spot had at most 1/1.3 of its usual part of the trading in the last three whole days whose files are out (10:00 UTC of the day after)
thin = {}
if len(sys.argv) > 5:
    raw4 = open(sys.argv[5], 'rb').read(); n4 = int.from_bytes(raw4[:4], 'little'); g = json.loads(raw4[4:4 + n4]); x = np.frombuffer(raw4, dtype='<f4', offset=4 + n4).reshape(len(g['m']), len(g['cols']), N)
    def last(v, k): c = np.concatenate([[0.0], np.cumsum(np.nan_to_num(v), dtype='f8')]); o = np.full(N, np.nan); o[k - 1:] = c[k:] - c[:-k]; return o
    for m, t in zip(g['m'], x):
        q, Q = t[g['cols'].index('qv')].astype('f8'), get(m['j'], 'qv'); two = (q >= 0) & (Q >= 0); a, b, k = last(np.where(two, q, 0), 72), last(np.where(two, Q, 0), 72), last(two, 72); A, B, K = (back(last(v, 2160), 72) for v in (np.where(two, q, 0), np.where(two, Q, 0), two))
        low = (k >= 64.8) & (K >= 720) & ((A / (A + B)) / (a / (a + b)) >= 1.3); row = (hours - 10) // 24 * 24; much = (last(q, 720) >= 30e6) & (last(q >= 0, 720) >= 648) & (hours >= 720); thin[m['j']] = (np.where(row >= 0, low[np.maximum(row, 0)], False), much)
beside = [q for q in os.environ.get('BESIDE', '').split(',') if q]; listed = {}
if os.environ.get('LISTINGS'): listed = {x: {o['j']: round((o['first'] - h['T0']) / 36e5) + 1 for o in v} for x, v in json.load(open(os.environ['LISTINGS'])).items() if x in ('bithumb', 'coinbase', 'binance')}
more = {x: {o['j']: round((o['first'] - h['T0']) / 36e5) + 1 for o in v} for x, v in json.load(open(os.environ['MORE'])).items() if x in ('okx', 'kraken')} if os.environ.get('MORE') else {}
P = np.empty((S, N)); on = np.zeros((S, N), bool); ev = {}
for s in range(S):
    px = get(s, 'px'); ok = px > 0; last = np.maximum.accumulate(np.where(ok, hours, -1)); P[s] = np.where(last >= 0, px[np.maximum(last, 0)], np.nan)
    if not ok.any(): continue
    born = int(ok.argmax()); vol = np.zeros(N); qv = np.nan_to_num(get(s, 'qv'))
    for m in range(1, len(h['uni'])):
        a, b = at[m], (at[m + 1] if m + 1 < len(h['uni']) else N)
        if s in h['uni'][m]: vol[a:b] = qv[at[m - 1] + 1:at[m] + 1].sum() / (at[m] - at[m - 1]) * 24 / 1e6
    on[s] = ok & (vol >= min(lim.values()))
    fu = get(s, 'fund'); k = (~np.isnan(fu)).cumsum(); t = np.nan_to_num(fu).cumsum(); have = k - np.concatenate([np.zeros(72), k[:-72]]); paid = (t - np.concatenate([np.zeros(72), t[:-72]])) / 72
    c = {'up': px / back(px, 24) - 1 >= .15, 'sp': (have >= 65) & (paid <= -float(os.environ.get('SHORTS', .1))) & (abs(px / back(px, 72) - 1) <= .05) & (get(s, 'oi') * px >= 5e6)}
    if os.environ.get('LATE') == '1':
        eve = (hours - 12) // 24 * 24; then = lambda v: np.where(eve >= 0, v[np.maximum(eve, 0)], np.nan); c['sp'] = (then(have) >= 65) & (then(paid) <= -float(os.environ.get('SHORTS', .1))) & (abs(px / back(px, 72) - 1) <= .05) & (then(get(s, 'oi') * px) >= 5e6)
    g, p = get(s, 'gl'), get(s, 'tp'); g[~(g > 0)] = np.nan; p[~(p > 0)] = np.nan
    days = N // 24; hit = ((g - back(g, 24) >= .05) & (p - back(p, 24) <= -.03))[:days * 24].reshape(days, 24).any(1); d = (hours - 8) // 24 - 1   # yesterday's file is out by 08:00 UTC
    c['cx'] = np.where((d >= 0) & (d < days), hit[np.clip(d, 0, days - 1)], False)
    if s in upbit: c['ub'] = (upbit[s][0] >= 5e6) & (upbit[s][1] >= 5)
    for q in c: c[q] = c[q] & (vol >= lim[q])
    many = sum(c[q].astype(int) for q in c)
    if 'nl' in lim: c['nl'] = np.any([(a >= 1) & (a <= 12) for a in [hours - v[s] + 1 for v in listed.values() if s in v] + ([upbit[s][3]] if s in upbit else [])] or [np.zeros(N, bool)], 0) & (vol >= lim['nl'])
    elif s in upbit: c['nl'] = (many > 0) & upbit[s][2]
    if s in spot: c['bs'] = (c['up'] | c['cx'] | c['sp']) & spot[s]
    for q in ('nl', 'bs'): many = many + c.get(q, 0)
    if s in thin:
        late = thin[s][0] & thin[s][1] & (P[s] / back(P[s], 72) - 1 >= .1); single = (many == 1) & (c['up'] | c['cx'] | c['sp']); c['single with'] = single & late; c['single without'] = single & thin[s][1] & ~late
        if beside: c['fo'] = np.any([c[q] for q in beside if q in c], 0) & late; many = many + c['fo']
    if listed and 'nl' not in lim:
        known = (upbit[s][3] >= 1) & (upbit[s][3] <= 48) if s in upbit else np.zeros(N, bool); age = {x: hours - v[s] + 1 if s in v else np.zeros(N) for x, v in listed.items()}; new = {x: (a == 1) & ~known for x, a in age.items()}
        for x in new: c['single listed ' + x] = new[x]
        some = np.any(list(new.values()), 0); c['single listed any'] = some; c['single listed beside'] = (many == 1) & ~known & np.any([(a >= 1) & (a <= 12) for a in age.values()], 0)
        c['single listed alone'] = (many == 0) & (some | ((upbit[s][3] == 1) if s in upbit else False))
    if more:
        known = np.zeros(N, bool); start = {x: np.zeros(N, bool) for x in more}
        for v in listed.values():
            if s in v: known |= (hours >= v[s]) & (hours < v[s] + 48)
        if s in upbit: known |= (upbit[s][3] >= 1) & (upbit[s][3] <= 48)
        for x, v in more.items():
            if s in v and v[s] < N: start[x][v[s]] = True
        start['either'] = start['okx'] | start['kraken']
        for x in start: c['single ' + x] = start[x] & ~known; c['single ' + x + ' alone'] = start[x] & ~known & (many == 0)
    c['two'] = many >= 2; c['any'] = many >= 1
    top, low = np.fmax(window(get(s, 'hi'), 2160, np.fmax), px), np.fmin(window(get(s, 'lo'), 2160, np.fmin), px); high = ((px - low) / (top - low) >= 2 / 3) & (hours - born >= 720)
    for q in [q for q in c if not q.startswith('single')]: c[q + ' high'] = c[q] & high; c[q + ' below'] = c[q] & ~high
    for q in c:
        was = -10**9
        for i in np.flatnonzero(c[q] & on[s] & (hours >= at[3])):
            if i - was > 24 and began <= i < over: ev.setdefault(q, []).append((s, i))
            was = i
members = {}
def grade(E, k):
    hit = low = cnt = 0
    for s, i in E:
        if i + k >= N or i + k > over: continue
        L = members.get(i)
        if L is None: L = members[i] = np.flatnonzero(on[:, i])
        if len(L) < 6: continue
        r = P[L, i + k] / P[L, i] - 1; me = r[L == s][0]; m = np.median(r[L != s]); cnt += 1; hit += 1 if me < m else .5 if me == m else 0; low += not me > 0
    return (hit / cnt * 100, low / cnt * 100) if cnt else (np.nan, np.nan)
if os.environ.get('CASES'): json.dump({q: [[int(s), int(i)] for s, i in ev[q]] for q in ev if q.startswith('single')}, open(os.environ['CASES'], 'w'))
R = {q: [grade(ev[q], k) for k in (24, 72, 168)] for q in sorted(ev)}
for name, j in (('PAST', 0), ('DOWN', 1)): print(name, json.dumps({q: [round(x[j], 1) for x in R[q]] + [len(ev[q])] for q in R}))
