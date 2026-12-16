from onigiri_kitchen import time_left as tl

CUTOFF = 1_800_000_000  # end of "today", seconds
DAY = 86_400_000


def row(ms, cid, t, ease=3, time=5000):
    return (ms, cid, t, ease, time)


def test_wall_seconds_uses_gaps_and_logged_time_after_breaks():
    rows = [row(0, 1, 0, time=4000), row(12_000, 2, 0, time=30_000), row(12_000 + 600_000, 3, 1, time=7000)]
    # first answer and the one after a 10-minute break count their logged time
    assert tl.wall_seconds(rows) == [4.0, 12.0, 7.0]


def test_fit_learns_how_many_answers_a_new_card_takes_the_same_day():
    start = (CUTOFF - 2 * 86400) * 1000  # yesterday
    rows = []
    ms = start
    for cid in range(10):  # each new card: three learning answers, then tomorrow a review
        for _ in range(3):
            ms += 10_000
            rows.append(row(ms, cid, 0))
    params = tl.fit(rows, CUTOFF)
    assert params["still"]["0:0"] == 3
    assert params["still"]["0:1"] == 2
    assert params["still"]["0:2"] == 1
    assert 9.8 < params["pace"][0] <= 10.0  # wall gaps, not the 5 s logged (the first answer has no gap)


def test_learning_answers_do_not_carry_over_to_the_next_day():
    day1 = (CUTOFF - 3 * 86400) * 1000
    rows = []
    for cid in range(6):
        rows.append(row(day1 + cid * 1000, cid, 0))
        rows.append(row(day1 + DAY + cid * 1000, cid, 0))  # its next step is tomorrow
    params = tl.fit(rows, CUTOFF)
    assert params["still"]["0:0"] == 1


def test_estimate_counts_cards_in_learning_by_what_they_still_need():
    params = {"pace": {0: 10.0, 1: 8.0, 2: 12.0}, "still": {"0:0": 3.0, "0:1": 2.0, "0:2": 1.0, "2:0": 1.5}, "lapseRate": 0.1}
    per = tl.blend_today(params, [])
    assert per == {0: 10.0, 1: 8.0, 2: 12.0}
    # 2 new (3 answers each), 10 reviews (+10% relearning), cards with 1 and 2 learning answers behind them
    got = tl.estimate(params, per, 2, 10, [(0, 1), (0, 2)])
    assert abs(got - (2 * 30 + 10 * (8 + 0.1 * 1.5 * 12) + 20 + 10)) < 1e-9
    # k past what history knows falls back to the nearest smaller k
    assert tl.answers_left(params, 0, 9) == 1.0
    assert tl.answers_left({"still": {}}, 0, 0) == 2.5


def test_todays_pace_pulls_the_estimate_once_there_is_enough_of_it():
    params = {"pace": {0: 10.0, 1: 10.0, 2: 10.0}, "still": {}, "lapseRate": 0.1}
    today = [row(i * 20_000, i, 1) for i in range(51)]  # 20 s a review today
    per = tl.blend_today(params, today)
    assert 14 < per[1] < 16  # half-way-ish towards today's pace
    assert per[0] == 10.0


def test_pace_is_the_last_pace_n_answers_of_each_kind():
    old = [row(i * 30_000, 100 + i, 1) for i in range(50)]  # slow reviews long ago: 30 s apart
    start = 50 * 30_000 + 10 * DAY
    new = [row(start + i * 10_000, 200 + i, 1) for i in range(30)]  # recent ones: 10 s apart
    saved = tl.PACE_N
    try:
        tl.PACE_N = 29
        assert tl.fit(old + new, CUTOFF)["pace"][1] == 10.0  # only the recent ones count
    finally:
        tl.PACE_N = saved


def test_pauses_over_thirty_seconds_are_breaks():
    rows = [row(0, 1, 1, time=6000), row(45_000, 2, 1, time=6000), row(55_000, 3, 1, time=6000)]
    assert tl.wall_seconds(rows) == [6.0, 6.0, 10.0]


def test_lapse_rate_and_learning_steps_come_from_the_last_30_days():
    long_ago = [row(i * 1000, i, 1, ease=1) for i in range(20)]  # all failed, months ago
    recent = [row(100 * DAY + i * 1000, 100 + i, 1, ease=3) for i in range(20)]  # all passed
    assert tl.fit(long_ago + recent, CUTOFF)["lapseRate"] == 0
