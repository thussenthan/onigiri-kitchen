import json
import types


def cmd(main, name, arg=""):
    return main.handle_kitchen_cmd(name, arg, None)


def test_the_hooks_are_registered(main):
    hooks = main._env.hooks
    assert main.on_sync_finished in hooks.sync_did_finish
    assert main.on_answer in hooks.reviewer_did_answer_card
    assert len(hooks.editor_did_load_note) == 1 and len(hooks.browser_did_change_row) == 1


def test_json_in_a_script_cannot_close_it_or_open_a_comment(main):
    out = main._script_json({"deck": "</script><!--<script>alert(1)"})
    assert "<" not in out and json.loads(out)["deck"] == "</script><!--<script>alert(1)"


def test_settings_are_kept_inside_sensible_bounds(main):
    saved = {}
    main.mw.addonManager.writeConfig = lambda n, c: saved.update(c)
    main.write_conf({"focus_minutes": -5, "volume": 7, "reviews_per_guest": 0, "idle_pause_minutes": 9999,
                     "theme_mode": "neon", "clock_style": "flip", "sound": 0, "bogus": 1})
    assert saved["focus_minutes"] == 1 and saved["volume"] == 1.0 and saved["reviews_per_guest"] == 1
    assert saved["idle_pause_minutes"] == 60 and saved["theme_mode"] == "anki" and saved["clock_style"] == "flip"
    assert saved["sound"] is False and "bogus" not in saved


def test_the_curtains_and_door_you_closed_are_remembered(main):
    saved = {}
    main.mw.addonManager.writeConfig = lambda n, c: saved.update(c)
    main.write_conf({"shut_for_night": "2026-12-14 curtains door"})
    assert saved["shut_for_night"] == "2026-12-14 curtains door"


def test_the_kitchen_works_out_the_tip_and_pays_a_seated_guest_once(main):
    main.state.add_guest({"deck": "Spanish", "kind": "regular"})
    guest = cmd(main, "claim")
    assert guest["deck"] == "Spanish" and len(main.state.data["serving"]) == 1
    snap = cmd(main, "pay", json.dumps({"base": 3, "dishBonus": 2, "deck": "Spanish", "kind": "regular"}))
    assert snap["tip"] == 5 and snap["mon"] == 5 and main.state.data["serving"] == []


def test_a_page_cannot_make_up_a_kind_or_an_amount(main):
    snap = cmd(main, "pay", json.dumps({"base": "lots", "kind": "emperor", "deck": None}))
    assert snap["tip"] == 0
    snap = cmd(main, "pay", "{not json")
    assert snap["tip"] == 0


def test_the_old_page_protocol_still_works(main):
    assert cmd(main, "pay", json.dumps({"amount": 4, "kind": "regular"}))["mon"] == 4
    assert cmd(main, "pay", json.dumps({"amount": 4000, "kind": "regular"}))["tip"] == 100


def test_opening_the_kitchen_again_seats_nobody_who_never_paid(main):
    main.state.add_guest({"deck": "A", "kind": "regular"})
    cmd(main, "claim")
    payload = main.init_payload("test")
    assert main.state.data["serving"] == [] and payload["state"]["guestsWaiting"] == 1


def test_answering_a_card_counts_it_by_deck_id(main):
    mw = main.mw
    mw.col.db.all = lambda *a: [(42, 10)]
    mw.col.decks.name = lambda did: "Spanish" if did == 42 else "Deck"
    note = types.SimpleNamespace(has_tag=lambda t: False)
    card = types.SimpleNamespace(did=42, odid=0, note=lambda: note)
    main.on_answer(None, card, 3)
    assert [g["deck"] for g in main.state.data["guests"]] == ["Spanish"]
    mw.decks_renamed = True
    mw.col.decks.name = lambda did: "Spanish 2" if did == 42 else "Deck"
    main.on_answer(None, card, 3)
    assert len(main.state.data["guests"]) == 1  # (a rename is not a new round of guests)


def test_reviews_done_elsewhere_and_synced_later_bring_takeout(main):
    mw = main.mw
    today = main.datetime.date.fromisoformat(main.anki_today())
    day = (today - main.datetime.timedelta(days=1)).isoformat()
    main.state.data["credited"][day] = 20
    mw.col.db.all = lambda *a: [(99998, 50)]  # (index 99998 is yesterday)
    shown = []
    main.tooltip = lambda text, **k: shown.append(text)
    main.on_sync_finished()
    assert main.state.data["takeout"]["count"] == 3 and shown and "3 takeout guests" in shown[0]


def test_a_page_that_fails_to_build_does_not_leave_a_broken_window(main):
    main.KitchenDialog = lambda reason: (_ for _ in ()).throw(RuntimeError("boom"))
    shown = []
    main.tooltip = lambda text, **k: shown.append(text)
    main.open_kitchen()
    assert main._dialog is None and shown and "couldn't open" in shown[0]


def test_web_files_are_read_once(main):
    first = main._read_web("chip.js")
    assert first and main._read_web("chip.js") is first and main._read_web("missing.js") == ""


def test_room_styles_and_outfits_go_through_the_kitchen_commands(main, monkeypatch):
    monkeypatch.setattr(main.onigiri_link, "read_progress", lambda: {"owned": ["default", "coffee_co"]})
    r = cmd(main, "room", json.dumps({"part": "walls", "style": "kissa"}))
    assert r["ok"] and r["state"]["room"]["walls"] == "kissa" and r["owned"] == ["default", "coffee_co"]
    assert not cmd(main, "room", json.dumps({"part": "walls", "style": "uchu"}))["ok"]
    assert not cmd(main, "room", "not json")["ok"]
    main.state.data["mon"] = 5000
    assert cmd(main, "roombuy", "uchu")["ok"] and main.state.data["mon"] == 0
    r = cmd(main, "outfit", "barista")
    assert r["ok"] and r["state"]["outfit"] == "barista"
    main.state.data["mon"] = 150
    r = cmd(main, "tint", json.dumps({"part": "floor", "tint": "matcha"}))
    assert r["ok"] and r["state"]["roomTint"]["floor"] == "matcha" and r["state"]["tints"] == ["matcha"]


def test_the_lanterns_outside_go_back_to_the_first_study_day(main):
    # today (day 99999) nothing yet, two days in a row, a day off, then the first day ever
    assert main.recent_days([(99995, 12), (99997, 30), (99998, 5)]) == [0, 5, 30, 0, 12]
    assert main.recent_days([]) == []
    assert len(main.recent_days([(99000, 1), (99999, 2)])) == main.ROAD_DAYS


def test_an_open_kitchen_hears_about_each_review(main):
    sent = []
    main._eval_kitchen = sent.append
    main.state.data["today"]["reviews"] = 7
    main.push_reviews()
    assert sent == [f"window.OK && OK.onReviews(7, {json.dumps(main.state.data['today']['date'])})"]


def test_a_sync_or_a_new_day_sends_the_older_days_again(main):
    sent = []
    main._eval_kitchen = sent.append
    main._dialog = object()
    main.cards_known = lambda: 40
    asked = []

    def life(n):
        asked.append(main._stats_cache["key"])
        return {"total": 90, "recent": [n, 50, 20]}

    main.lifetime_stats = life
    main.backfill_recent = lambda: {"count": 0, "mon": 0}
    main._sync_with_log = lambda: None
    main._stats_cache["key"] = ("old", 0)
    main.on_sync_finished()
    assert asked == [None]  # (what was read before the sync is thrown away)
    road = [json.loads(s[s.index("onRoad(") + 7:-1]) for s in sent if "onRoad(" in s]
    assert len(road) == 1 and road[0]["total"] == 90 and road[0]["days"][1] == 50 and road[0]["known"] == 40
    del sent[:]
    main.check_new_day()
    assert sent == []  # the same day still
    main.state.data["today"]["date"] = "2000-01-01"
    main.check_new_day()
    assert any("onRoad(" in s for s in sent) and main.state.data["today"]["date"] != "2000-01-01"


def test_seeing_the_walk_once_is_remembered(main):
    saved = {}
    main.mw.addonManager.writeConfig = lambda n, c: saved.update(c)
    main.write_conf({"seen_outside": True})
    assert saved["seen_outside"] is True


def test_the_hemisphere_setting_only_takes_north_or_south(main):
    saved = {}
    main.mw.addonManager.writeConfig = lambda n, c: saved.update(c)
    main.write_conf({"hemisphere": "south"})
    assert saved["hemisphere"] == "south"
    saved.clear()
    main.write_conf({"hemisphere": "east"})
    assert saved["hemisphere"] in ("north", "south")


def test_seasonal_keepsakes_follow_the_hemisphere(main):
    import random
    from datetime import datetime as real

    petmod = main.petmod

    class October:
        @staticmethod
        def now():
            return real(2026, 10, 15)  # autumn in the north, spring in the south

    def pools(south):
        seen = []
        pet = object.__new__(petmod.Pet)
        pet.d = {"love": 60, "tummy": 60, "last_gift": 0, "gifts": {}}
        pet.tick = lambda: None
        pet.check_set_bonus = lambda: False
        keep = petmod.datetime, random.random, random.choice
        petmod.datetime, random.random, random.choice = October, (lambda: 0.1), (lambda p: seen.append([g["id"] for g in p]) or p[0] if isinstance(p[0], dict) else p[0])
        try:
            pet.maybe_gift(south)
        finally:
            petmod.datetime, random.random, random.choice = keep
        return seen[0]

    assert "momiji" in pools(False) and "hanabira" not in pools(False)
    assert "hanabira" in pools(True) and "momiji" not in pools(True)


def test_studying_outside_anki_seats_a_guest_with_no_deck(main):
    main._on_timer_event("outside_guests", {"count": 2})
    waiting = main.state.data["guests"]
    assert len(waiting) == 2 and all(g["kind"] == "regular" and g["deck"] is None for g in waiting)
    cmd(main, "claim")
    snap = cmd(main, "pay", json.dumps({"base": 3, "dishBonus": 0, "deck": None, "kind": "regular"}))
    assert snap["tip"] == 3 and main.state.data["serving"] == []
    main.state.sync_today({"42": 10}, 10, {"42": "Spanish"})
    main.state.sync_today({}, 10, {"42": "Spanish"})  # (undoing cards only takes back the cards' own guest)
    assert [g.get("from") for g in main.state.data["guests"]] == ["focus"]


def test_turning_on_studying_outside_anki_wakes_an_idle_pause(main):
    saved = {}
    main.mw.addonManager.writeConfig = lambda n, c: saved.update(c)
    main.mw.addonManager.getConfig = lambda n: dict(saved)
    main.pomo.start_focus()
    main.pomo.paused_remaining, main.pomo.ends_at, main.pomo.idle_paused = 600, None, True
    cmd(main, "conf", json.dumps({"study_outside_anki": True, "outside_minutes_per_guest": 0}))
    assert saved["study_outside_anki"] is True and saved["outside_minutes_per_guest"] == 1
    assert not main.pomo.idle_paused and main.pomo.ends_at is not None


def test_a_break_never_counts_the_golden_guest_twice(main):
    sent = []
    main._eval_kitchen = sent.append
    main._mid_card = lambda: False
    done = {"credited": True, "cards": 0, "seconds": 1500, "how": "f"}

    def told():
        s = next(s for s in reversed(sent) if "onFocusDone(" in s)
        return json.loads(s[s.index("onFocusDone(") + 12:-1])

    # a kitchen that opens for the break has the golden guest in its own count already
    main.open_kitchen = lambda reason: None
    main._on_timer_event("focus_done", dict(done))
    assert "waiting" not in told()
    # one that was open already is told how many there really are
    main._dialog = object()
    main._on_timer_event("focus_done", dict(done))
    assert told()["waiting"] == len(main.state.data["guests"]) == 2
    main._on_timer_event("endless_block", dict(done))
    assert '"waiting": 3' in sent[-1]


def test_both_menu_items_have_their_shortcut(main):
    made = []

    class Action:
        def __init__(self, label, parent):
            self.label, self.key = label, None
            self.triggered = types.SimpleNamespace(connect=lambda f: setattr(self, "run", f))

        def setShortcut(self, key):
            self.key = key

    main.QAction, main.QKeySequence = Action, lambda s: s
    main.mw.form.menuTools.addAction = made.append
    main._add_menu()
    assert [a.key for a in made] == ["Ctrl+Shift+K", "Ctrl+Shift+F"]
    made[1].run(False)  # (Qt passes "checked")
    assert main.pomo.phase == "focus"


def test_the_focus_shortcut_pauses_and_resumes_but_never_restarts(main):
    main.toggle_focus_timer()
    assert main.pomo.phase == "focus" and not main.pomo.snapshot()["paused"]
    main.pomo.focus_cards = 7
    main.toggle_focus_timer()
    assert main.pomo.snapshot()["paused"]
    main.toggle_focus_timer()
    assert not main.pomo.snapshot()["paused"] and main.pomo.focus_cards == 7


def test_the_focus_shortcut_says_break_during_a_break(main):
    said = []
    main.tooltip = lambda msg, **k: said.append(msg)
    main.pomo.start_break()
    main.toggle_focus_timer()
    main.toggle_focus_timer()
    assert said == ["休憩 Break paused", "休憩 Break resumed"] and main.pomo.phase == "break"
