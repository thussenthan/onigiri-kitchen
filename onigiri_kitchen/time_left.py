"""Onigiri Kitchen: how long what's still due today will take you.

Pure functions over review-log rows, so they can be tested without Anki.
A row is (id, cid, type, ease, time): revlog's id (ms), card id, type
(0 learning, 1 review, 2 relearning), ease (1 is Again) and time (ms).

Two things make this close to the clock on the wall:
- Pace is wall-clock time between answers, not the answer time Anki logs.
  The logged time stops at the deck's "maximum answer seconds" and leaves out
  the moments between cards, so it runs well short of real time. A gap longer
  than BREAK (30 seconds) is a break, not study: that answer counts only its
  logged time. Each kind of answer's pace is the average of your last PACE_N
  of that kind, so a handful of slow days with few reviews in them can't set
  the review pace.
- A card in learning is worth the answers it still has to go today, learned
  from your own history: how many more answers a card took on the same day
  once it had k learning answers behind it.
dev/time_left_backtest.py replays a collection's history to check this
against 14 other ways of doing it. On a real one (study time, a pause over
30 seconds being a break) this came out best: typical error 18%, about half
of all estimates within 20%, leaning a little long (+10%). Logged time alone
was 25% off; a 2- or 5-minute break counted pauses as study and ran 30-57%
long; and correcting itself by its own recent misses didn't do better.
Which cards are left (daily limits, buried siblings) comes from Anki.
"""
from __future__ import annotations

from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

BREAK = 30_000  # ms: a longer gap between answers is a break, not study
PACE_N = 2000  # pace: the average of your last this-many answers of each kind
HABITS_DAYS = 30  # learning steps and lapse rate: the last this-many days you studied
MAX_K = 4  # learning answers behind a card: 4 or more are pooled
DAY_MS = 86_400_000

Row = Tuple[int, int, int, int, int]


def wall_seconds(rows: Sequence[Row]) -> List[float]:
    """Each answer's share of the clock: the gap since the answer before it,
    or its logged time after a break (or for the first answer)."""
    out = []
    prev = None
    for r in rows:
        gap = r[0] - prev if prev is not None else None
        out.append(gap / 1000 if gap is not None and 0 <= gap <= BREAK else r[4] / 1000)
        prev = r[0]
    return out


def fit(rows: Sequence[Row], cutoff: int) -> Dict[str, Any]:
    """Your pace and learning habits from past rows (oldest first; give a few
    months, so there are PACE_N of each kind). `cutoff` is the end of today in
    seconds; days end at the same time of day."""
    rows = [r for r in rows if r[2] in (0, 1, 2)]
    wall = wall_seconds(rows)
    recent = (rows[-1][0] - HABITS_DAYS * DAY_MS) if rows else 0

    def day(ms: int) -> int:
        return (ms - cutoff * 1000) // DAY_MS

    # k: learning answers the card had already had (since it was new, or since
    # its last review) when this answer was given
    ks: List[int] = []
    episode: Dict[int, int] = {}
    for _id, cid, t, _ease, _ms in rows:
        if t == 1:
            episode[cid] = 0
            ks.append(0)
        else:
            k = episode.get(cid, 0)
            ks.append(k)
            episode[cid] = k + 1
    # rem: answers the card went on to need the same day, this one included
    rem = [0] * len(rows)
    ahead: Dict[int, Tuple[int, int]] = {}
    for i in range(len(rows) - 1, -1, -1):
        _id, cid, t, _ease, _ms = rows[i]
        if t == 1:
            ahead[cid] = (0, -1)
            continue
        n, d = ahead.get(cid, (0, -1))
        d0 = day(_id)
        n = n + 1 if d == d0 else 1
        ahead[cid] = (n, d0)
        rem[i] = n

    secs: Dict[int, List[float]] = {0: [], 1: [], 2: []}
    for r, w in zip(rows, wall):
        secs[r[2]].append(w)
    pace = {t: (sum(v[-PACE_N:]) / len(v[-PACE_N:]) if v else None) for t, v in secs.items()}

    still: Dict[str, float] = {}
    for t in (0, 2):
        for k in range(MAX_K + 1):
            vals = [rem[i] for i in range(len(rows)) if rows[i][0] > recent and rows[i][2] == t and min(ks[i], MAX_K) == k]
            if len(vals) >= 5:
                still[f"{t}:{k}"] = sum(vals) / len(vals)
    reviews = [r for r in rows if r[2] == 1 and r[0] > recent]
    fails = sum(1 for r in reviews if r[3] == 1)
    return {
        "pace": pace,
        "still": still,
        "lapseRate": fails / len(reviews) if reviews else 0.1,
    }


def blend_today(params: Dict[str, Any], today_rows: Sequence[Row]) -> Dict[int, float]:
    """Seconds per answer by type: your usual pace, leaning towards today's
    once there's enough of it (faster or slower today, the rest of today will
    likely be the same)."""
    pace = params["pace"]
    learn = pace.get(0) or 12.0
    out = {0: learn, 1: pace.get(1) or learn, 2: pace.get(2) or learn}
    rows = [r for r in today_rows if r[2] in (0, 1, 2)]
    wall = wall_seconds(rows)
    for t in (0, 1, 2):
        mine = [w for r, w in zip(rows, wall) if r[2] == t][1:]
        if len(mine) >= 15:
            b = min(0.6, len(mine) / 100)
            out[t] = out[t] * (1 - b) + sum(mine) / len(mine) * b
    return out


def answers_left(params: Dict[str, Any], t: int, k: int) -> float:
    """Answers a card in learning (t 0) or relearning (t 2) still needs today,
    after k learning answers."""
    still = params["still"]
    k = min(max(0, k), MAX_K)
    for kk in range(k, -1, -1):  # fewer answers behind it: a little generous
        v = still.get(f"{t}:{kk}")
        if v is not None:
            return v
    return 2.5 if (t == 0 and k == 0) else 1.5


def estimate(params: Dict[str, Any], per: Dict[int, float], due_new: int, due_review: int,
             learning: Iterable[Tuple[int, int]]) -> float:
    """Seconds for what's due: new cards (each a fresh learning card),
    reviews (one answer, plus the relearning when one fails) and the cards in
    learning now, as (t, k) pairs."""
    new_each = answers_left(params, 0, 0) * per[0]
    review_each = per[1] + params["lapseRate"] * answers_left(params, 2, 0) * per[2]
    learning_s = sum(answers_left(params, t, k) * per[t] for t, k in learning)
    return due_new * new_each + due_review * review_each + learning_s


def summary(params: Dict[str, Any], per: Dict[int, float]) -> Dict[str, Optional[float]]:
    return {
        "learning": round(per[0], 1),
        "review": round(per[1], 1),
        "relearning": round(per[2], 1),
        "answersPerNew": round(answers_left(params, 0, 0), 1),
    }
