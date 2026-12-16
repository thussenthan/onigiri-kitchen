"""Backtests ways of estimating "time left today" against a collection's own
review log, so the estimate in onigiri_kitchen/time_left.py can be checked
and tuned on real history:

    python3 dev/time_left_backtest.py <path to collection.anki2> [rollover hour, default 4]

(the collection is in Anki's profile folder: on a Mac, ~/Library/Application
Support/Anki2/<profile>/collection.anki2).

Opens the collection read-only (copy it first if Anki is running). Every
study day (100+ answers) is replayed at its start and 1/4, 1/2 and 3/4 of the
way through: each strategy, fitted only on what came before that day, predicts
how long the cards still answered that day would take, and is compared with
the time they really took (study time: a pause over 30 seconds is a break, and
the answer after it counts only its logged time; also shown against a 2-minute
cut-off). The cards are known in hindsight, so this judges timing
only; which cards Anki will show (daily limits, buried siblings) is left to
Anki's own counts. Strategy 13 is the one time_left.py uses, and "shipped"
runs time_left.py itself to show they agree."""
import sqlite3, sys, statistics as st, datetime as dt, bisect, os
from collections import defaultdict
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'onigiri_kitchen'))
import time_left as tl  # noqa: E402
if len(sys.argv) < 2:
    sys.exit(__doc__)
db = sqlite3.connect('file:' + sys.argv[1] + '?mode=ro', uri=True)
ROLLOVER = int(sys.argv[2]) if len(sys.argv) > 2 else 4
rows = db.execute('select id,cid,type,ease,time from revlog where type in (0,1,2) order by id').fetchall()
N = len(rows); ids = [r[0] for r in rows]
DAY = 86400; DMS = DAY * 1000
_end = dt.datetime.fromtimestamp(rows[-1][0] / 1000) - dt.timedelta(hours=ROLLOVER)
base = int((dt.datetime.combine(_end.date() + dt.timedelta(days=1), dt.time()) + dt.timedelta(hours=ROLLOVER)).timestamp())  # end of the last study day
dayof = [(r[0] - base * 1000) // DMS for r in rows]
gap = [None] + [rows[i][0] - rows[i-1][0] for i in range(1, N)]
def wall(cap): return [(g / 1000 if g is not None and 0 <= g <= cap else r[4] / 1000) for r, g in zip(rows, gap)]
W30, W2, W5 = wall(30_000), wall(120_000), wall(300_000)  # W30: the yardstick
LOG = [r[4] / 1000 for r in rows]
# k: learning answers behind the card (since new / last review)
ep = {}; K = []
for r in rows:
    if r[2] == 1: ep[r[1]] = 0; K.append(0)
    else: k = ep.get(r[1], 0); K.append(k); ep[r[1]] = k + 1
# same-day answers from here (this included), and same-day wall cost from here
remn = [0] * N; cost2 = [0.0] * N; acc = {}
for i in range(N - 1, -1, -1):
    key = (rows[i][1], dayof[i]); n, c = acc.get(key, (0, 0.0))
    n += 1; c += W30[i]; acc[key] = (n, c); remn[i] = n; cost2[i] = c
    if rows[i][2] == 1: acc[key] = (0, 0.0)  # a review starts a new chain (its relearns follow it)
def cat(i):
    t = rows[i][2]
    if t == 1: return 'rev'
    if t == 0 and K[i] == 0: return 'new'
    return ('l' if t == 0 else 'r') + str(min(K[i], 4))

def hist_idx(lo_ms, hi_ms): return range(bisect.bisect_right(ids, lo_ms), bisect.bisect_right(ids, hi_ms))

def answers_model(rng):
    """E[same-day answers | category] over a window."""
    s = defaultdict(list)
    for i in rng: s[cat(i)].append(remn[i])
    return {k: st.mean(v) for k, v in s.items() if len(v) >= 5}

def pace_from(vals_by_type):
    return {t: (st.mean(v) if v else None) for t, v in vals_by_type.items()}

def lastN(hi, w, Nn=2000, lo=None):
    out = {0: [], 1: [], 2: []}; i = bisect.bisect_right(ids, hi) - 1
    lo = lo if lo is not None else hi - 180 * DMS
    while i >= 0 and ids[i] > lo and min(len(v) for v in out.values()) < Nn:
        t = rows[i][2]
        if len(out[t]) < Nn: out[t].append(w[i])
        i -= 1
    return out

def predict_answers(A, c, fallback):
    for kk in ([c] if c in ('rev', 'new') else [c[0] + str(j) for j in range(int(c[1]), -1, -1)]):
        if kk in A: return A[kk]
    return fallback

# ---------- strategies: each returns f(remaining_cards, today_idx_before_checkpoint) -> seconds
def S_logged(t0, last):
    rng = hist_idx(last - 30 * DMS, last)
    v = {0: [], 1: [], 2: []}
    for i in rng: v[rows[i][2]].append(LOG[i])
    p = {t: (st.mean(x) if x else 8.0) for t, x in v.items()}
    newc = sum(1 for i in rng if rows[i][2] == 0 and K[i] == 0); lr = sum(1 for i in rng if rows[i][2] == 0)
    rv = [i for i in rng if rows[i][2] == 1]; lap = sum(1 for i in rv if rows[i][3] == 1)
    apn = lr / newc if newc else 2.5; lrate = lap / len(rv) if rv else .1
    apl = sum(1 for i in rng if rows[i][2] == 2) / lap if lap else 1.5
    def f(cards, today):
        s = 0
        for c in cards:
            if c == 'new': s += apn * p[0]
            elif c == 'rev': s += p[1] + lrate * apl * p[2]
            else: s += 1.3 * p[0]
        return s
    return f

def S_pace_x_answers(wvec, window, blend=True, weighting=None, perday_median=False):
    def make(t0, last):
        A = answers_model(hist_idx(last - 30 * DMS, last))
        rv = [i for i in hist_idx(last - 30 * DMS, last) if rows[i][2] == 1]
        lrate = sum(1 for i in rv if rows[i][3] == 1) / len(rv) if rv else .1
        if weighting:
            num = defaultdict(float); den = defaultdict(float)
            for i in hist_idx(last - 180 * DMS, last):
                wgt = 0.5 ** ((last - ids[i]) / (weighting * DMS)); num[rows[i][2]] += wgt * wvec[i]; den[rows[i][2]] += wgt
            p = {t: (num[t] / den[t] if den[t] else None) for t in (0, 1, 2)}
        elif perday_median:
            dm = defaultdict(lambda: defaultdict(list))
            for i in hist_idx(last - 90 * DMS, last): dm[rows[i][2]][dayof[i]].append(wvec[i])
            p = {t: (st.median([st.mean(v) for v in dm[t].values() if len(v) >= 20]) if any(len(v) >= 20 for v in dm[t].values()) else None) for t in (0, 1, 2)}
        elif window == 'd30':
            v = {0: [], 1: [], 2: []}
            for i in hist_idx(last - 30 * DMS, last): v[rows[i][2]].append(wvec[i])
            p = pace_from(v)
        else:
            p = pace_from(lastN(last, wvec, window))
        base_p = p[0] or 12.0
        p = {0: base_p, 1: p[1] or base_p, 2: p[2] or base_p}
        def f(cards, today):
            q = dict(p)
            if blend:
                for t in (0, 1, 2):
                    mine = [wvec[i] for i in today if rows[i][2] == t][1:]
                    if len(mine) >= 15:
                        b = min(.6, len(mine) / 100); q[t] = q[t] * (1 - b) + st.mean(mine) * b
            s = 0
            for c in cards:
                if c == 'rev': s += q[1] + lrate * predict_answers(A, 'r0', 1.5) * q[2]
                elif c == 'new': s += predict_answers(A, 'new', 2.5) * q[0]
                else: s += predict_answers(A, c, 1.5) * q[0 if c[0] == 'l' else 2]
            return s
        return f
    return make

def S_percard(blend):
    """Empirical seconds to clear a card of each category (all its same-day answers, wall 30s), last 90 days."""
    def make(t0, last):
        cc = defaultdict(list)
        for i in hist_idx(last - 90 * DMS, last): cc[cat(i)].append(cost2[i])
        C = {k: st.mean(v) for k, v in cc.items() if len(v) >= 10}
        def f(cards, today):
            ratio = 1.0
            if blend and len(today) >= 30:
                # today's speed vs what the model would have said for today's answers
                pred = sum(C.get(cat(i), 15) / max(1, remn[i]) for i in today[1:]); act = sum(W30[i] for i in today[1:])
                if pred > 0: b = min(.6, len(today) / 100); ratio = (1 - b) + b * act / pred
            return ratio * sum(predict_answers(C, c, 30.0) for c in cards)
        return f
    return make

def S_session(fallback_make):
    def make(t0, last):
        fb = fallback_make(t0, last)
        def f(cards, today):
            base = fb(cards, today)
            if len(today) < 30: return base
            pred_done = fb([cat(i) for i in today if remn[i] == max(remn[j] for j in today if rows[j][1] == rows[i][1])], [])
            act = sum(W30[i] for i in today[1:])
            return base * (act / pred_done) if pred_done else base
        return f
    return make

def S_calibrated(inner_make, ndays):
    """inner strategy x median(actual / predicted) over its own predictions for the last ndays study days
    (start-of-day, whole day), using today's fitted model as production would."""
    def make(t0, last):
        f = inner_make(t0, last)
        ratios = []
        for back in range(1, 60):
            ds = t0 - back * DMS; ix = list(hist_idx(ds, ds + DMS))
            if len(ix) < 50: continue
            seen = set(); cards = []
            for i in ix:
                if rows[i][1] in seen: continue
                seen.add(rows[i][1]); cards.append(cat(i))
            p = f(cards, []); t = sum(W30[i] for i in ix[1:]) + LOG[ix[0]]
            if p > 0: ratios.append(t / p)
            if len(ratios) >= ndays: break
        r = min(1.5, max(0.6, st.median(ratios))) if len(ratios) >= 3 else 1.0
        return lambda cards, today: r * f(cards, today)
    return make

def S_shipped(t0, last):
    hist = [rows[i] for i in hist_idx(last - 180 * DMS, last)]
    P = tl.fit(hist, t0 // 1000 + DAY)
    def f(cards, today):
        per = tl.blend_today(P, [rows[i] for i in today])
        learning = [((0 if c[0] == 'l' else 2), int(c[1])) for c in cards if c not in ('new', 'rev')]
        return tl.estimate(P, per, cards.count('new'), cards.count('rev'), learning)
    return f


STRATS = {
    '1 logged time, 30d (1.12.0)': S_logged,
    '2 wall 5m, 30d (1.12.1)': S_pace_x_answers(W5, 'd30'),
    '3 wall 2m, 30d': S_pace_x_answers(W2, 'd30'),
    '4 wall 2m, last 2000': S_pace_x_answers(W2, 2000),
    '5 wall 2m, recency-weighted 14d': S_pace_x_answers(W2, None, weighting=14),
    '6 wall 2m, median of daily paces': S_pace_x_answers(W2, None, perday_median=True),
    '7 per-card cost, 90d': S_percard(False),
    '8 per-card cost + today blend': S_percard(True),
    '9 last 2000, no today blend': S_pace_x_answers(W2, 2000, blend=False),
    '10 #4 self-calibrated, 7 days': S_calibrated(S_pace_x_answers(W2, 2000), 7),
    '11 #4 self-calibrated, 14 days': S_calibrated(S_pace_x_answers(W2, 2000), 14),
    '12 #5 self-calibrated, 14 days': S_calibrated(S_pace_x_answers(W2, None, weighting=14), 14),
    '13 wall 30s, last 2000': S_pace_x_answers(W30, 2000),
    '14 wall 30s, recency-weighted 14d': S_pace_x_answers(W30, None, weighting=14),
    '15 #13 self-calibrated, 14 days': S_calibrated(S_pace_x_answers(W30, 2000), 14),
    'shipped: time_left.py': S_shipped,
}
res = defaultdict(list)  # (strategy) -> list of (truth2, truth5, pred, kind, frac)
for d in range(1, 400):
    cutoff = base - (d - 1) * DAY; s = (cutoff - DAY) * 1000; e = cutoff * 1000
    ix = list(hist_idx(s, e))
    if len(ix) < 100: continue
    j = bisect.bisect_right(ids, s) - 1
    if j < 500: continue
    last = ids[j]
    revshare = sum(1 for i in ix if rows[i][2] == 1) / len(ix)
    kind = 'rev' if revshare >= .4 else 'lrn'
    makers = {k: m(s, last) for k, m in STRATS.items()}
    for frac in (0, .25, .5, .75):
        c = int(len(ix) * frac); after = ix[c:]
        seen = set(); cards = []
        for i in after:
            if rows[i][1] in seen: continue
            seen.add(rows[i][1]); cards.append(cat(i))
        t2 = sum(W30[i] for i in after[1:]) + LOG[after[0]]; t5 = sum(W2[i] for i in after[1:]) + LOG[after[0]]
        if t2 < 120: continue
        for k, f in makers.items():
            res[k].append((t2, t5, f(cards, ix[:c]), kind, frac))
def summ(v, ti):
    err = [(x[2] - x[ti]) / x[ti] for x in v]
    return f"bias {100*st.median(err):+4.0f}%  |err| {100*st.median(map(abs, err)):3.0f}%  ±20%: {100*sum(abs(x) <= .2 for x in err)/len(err):3.0f}%"
print(f"checkpoints: {len(next(iter(res.values())))} (start, 1/4, 1/2 and 3/4 through each study day)")
print("truth = study time (a pause over 30 s is a break)\n")
print(f"{'strategy':36s} {'ALL':38s} {'review-heavy days':38s} {'learning-heavy days':38s}  vs 2-min truth")
for k, v in res.items():
    print(f"{k:36s} {summ(v,0):38s} {summ([x for x in v if x[3]=='rev'],0):38s} {summ([x for x in v if x[3]=='lrn'],0):38s}  {summ(v,1)}")
print("\nby checkpoint (|err|):")
for k, v in res.items():
    print(f"{k:36s} " + "  ".join(f"{int(fr*100):2d}%: {100*st.median([abs(x[2]-x[0])/x[0] for x in v if x[4]==fr]):3.0f}%" for fr in (0, .25, .5, .75)))
