"""Wires the kitchen into Anki: hooks, menu, the kitchen window and the timer chip."""

from __future__ import annotations

import datetime
import json
import os
import shutil
from typing import Any, Callable, Dict, List, Optional, Tuple

from aqt import gui_hooks, mw
from aqt.deckbrowser import DeckBrowser
from aqt.overview import Overview
from aqt.qt import QAction, QDialog, QKeySequence, QShortcut, Qt, QTimer, QVBoxLayout
from aqt.reviewer import Reviewer
from aqt.utils import openLink, restoreGeom, saveGeom, tooltip
from aqt.webview import AnkiWebView

from . import diag, onigiri_link, savefile, time_left
from . import review_stats as rstats
from . import pet as petmod
from .pomodoro import Pomodoro
from .state import BIRD_COLORS, CATALOG, OUTFITS, ROOM_STYLES, TINTS, TINT_PRICE, PET_FOR_SPECIES, CATALOG_BY_ID, anki_today, earned_rewards, PUFFLE_COLOR_PRICE, PUFFLE_COLORS, PUFFLE_COLORS_BY_ID, KitchenState

ADDON_DIR = os.path.dirname(__file__)
PACKAGE = mw.addonManager.addonFromModule(__name__)
CMD_PREFIX = "okitchen:"
VERSION = "1.15.0"

# what's new, shown once (as a note when the kitchen opens) after updating to that version
WHATS_NEW = {
    "1.15.0": ["Start, pause or resume the focus timer from Anki's main window with Ctrl+Shift+F (Cmd+Shift+F on a Mac). Ctrl+Shift+K still opens the kitchen, and you can change both in the add-on's config."],
    "1.14.1": ["Studying something that isn't in Anki? Turn on \"Studying outside Anki\" in ⚙ and focus time brings guests too: one every 5 minutes, with no idle pause.",
               "The number of guests waiting is right when a break starts (it could show one too many)."],
    "1.14.0": ["Studying something that isn't in Anki? Turn on \"Studying outside Anki\" in ⚙ and focus time brings guests too: one every 5 minutes, with no idle pause."],
    "1.13.0": ["Go outside! Click the open doorway (or press O) for a walk along a road that grows with every card you've ever reviewed. Hold ↑ to fly, all the way up to the moon, and click the open sky up there to launch a firework.",
               "Each lantern on the road is a day you studied, and each star stands for 20 cards you know by heart.",
               "To shut the door for the night, click the sign beside it."],
    "1.12.3": ["You can turn the time left on the dango timer on or off in Settings."],
    "1.12.2": ["Time left no longer runs long: it leaves out sibling cards Anki buries, and counts only real study time (a pause over 30 seconds is a break)."],
    "1.12.1": ["Time left is much closer to the clock now: it goes by how long your answers really take, and counts every card still in its learning steps today.",
               "While you study, the dango timer shows the time left in that deck."],
    "1.12.0": ["Make it yours: the Shop has 10 interior styles (your Onigiri restaurant's style is free), colours for every part of the room, and 11 chef outfits.",
               "New decor too, and a Shared table for a sixth seat."],
    "1.11.2": ["Close up for the night: click the window to draw the curtains, and the doorway to slide the door shut. Guests still come in, and it all opens again at dawn."],
    "1.11.1": ["The restaurant works from the keyboard: Tab to the picture, arrow keys choose, Enter taps. Press ? for the letter shortcuts (S shop, P pets, T stats, F focus timer, M mute)."],
    "1.11.0": ["Guests who are mid-meal when you close the kitchen no longer lose their tip.",
               "Renaming a deck can't bring a second round of guests any more.",
               "Reviews you do on your phone and sync the next morning still bring takeout guests.",
               "Stats open without freezing Anki, even for a very large history."],
    "1.10.10": ["New: the envelope button next to the sound button makes a postcard of your restaurant to save or copy."],
    "1.10.9": ["Your kitchen is now backed up every day, and never overwritten if it can't be read.",
               "⚙ has Back up and Restore buttons, for moving your kitchen to another computer.",
               "Stats text is easier to read, and keyboard focus is clearer."],
}
REPO_URL = "https://github.com/thussenthan/onigiri-kitchen"
AUTHOR_NAME = "Thussenthan Walter-Angelo"
AUTHOR_URL = "https://github.com/thussenthan"

DEFAULT_CONF: Dict[str, Any] = {
    "focus_minutes": 25,
    "short_break_minutes": 5,
    "long_break_minutes": 15,
    "rounds_before_long_break": 4,
    "focus_card_goal": 0,
    "daily_card_goal": 100,
    "auto_open_kitchen_on_break": True,
    "auto_start_next_focus": False,
    "endless_focus": False,
    "clock_style": "analog",
    "hemisphere": "north",  # north or south: which way round the seasons go
    "theme_mode": "anki",  # anki, auto (light by day, dark at night), light or dark
    "widget_click_opens_kitchen": True,
    "show_timer_chip": True,
    "show_timer_chip_in_reviewer": True,
    "show_time_left_on_chip": True,
    "reviews_per_guest": 10,
    "sound": True,
    "volume": 0.5,
    "shortcut": "Ctrl+Shift+K",
    "focus_shortcut": "Ctrl+Shift+F",
    "show_home_widget_without_onigiri": True,
    "celebrate_deck_finish": True,
    "pause_focus_when_idle": True,
    "idle_pause_minutes": 2,
    "study_outside_anki": False,  # focus time brings guests too, for question banks, papers...
    "outside_minutes_per_guest": 5,
    "last_pet": "",  # which pet's tab the Pets card opened on last
    "radio_on": False,  # the shelf radio, if you left it playing
    "shop_closed": [],  # shop sections you folded away
    "shut_for_night": "",  # curtains/door you closed, and which night (they open at dawn)
    "seen_outside": False,  # the walk outside has shown you its keys once
    "show_map": True,  # the little map outside (its button folds it away)
    "onigiri_progress_popups": False,  # Onigiri's "Daily Special: 25% / 50% / 75% complete" pop-ups
}

state = KitchenState(ADDON_DIR)
_dialog: Optional["KitchenDialog"] = None


def conf() -> Dict[str, Any]:
    stored = mw.addonManager.getConfig(__name__) or {}
    merged = dict(DEFAULT_CONF)
    merged.update(stored)
    return merged


# sensible bounds for numbers typed into the settings (low, high)
CONF_RANGES: Dict[str, Tuple[float, float]] = {
    "focus_minutes": (1, 240),
    "short_break_minutes": (1, 120),
    "long_break_minutes": (1, 240),
    "rounds_before_long_break": (1, 12),
    "focus_card_goal": (0, 10000),
    "daily_card_goal": (0, 100000),
    "reviews_per_guest": (1, 1000),
    "volume": (0.0, 1.0),
    "idle_pause_minutes": (0.5, 60),
    "outside_minutes_per_guest": (1, 120),
}


def write_conf(updates: Dict[str, Any]) -> None:
    current = conf()
    for key, value in updates.items():
        if key not in DEFAULT_CONF:
            continue
        default = DEFAULT_CONF[key]
        try:
            if isinstance(default, bool):
                value = bool(value)
            elif isinstance(default, int):
                value = int(value)
            elif isinstance(default, float):
                value = float(value)
            elif key == "clock_style" and value not in ("analog", "flip"):
                continue
            elif key == "hemisphere" and value not in ("north", "south"):
                continue
            elif key == "theme_mode" and value not in ("anki", "auto", "light", "dark"):
                continue
        except (TypeError, ValueError):
            continue
        if key in CONF_RANGES and not isinstance(value, bool):
            low, high = CONF_RANGES[key]
            value = type(default)(max(low, min(high, value)))
        current[key] = value
    mw.addonManager.writeConfig(__name__, current)


def _script_json(value: Any) -> str:
    """JSON that is safe inside an inline <script> (no </script>, no <!--)."""
    return json.dumps(value, ensure_ascii=False).replace("<", "\\u003c")


# ------------------------------------------------------------ notifications
# Never interrupt a card in progress: while a question or answer is on screen,
# pop-ups (and the kitchen opening for a break) wait until you answer it.
_pending_notes: List[Tuple[Callable[[], None], Optional[Callable[[], bool]]]] = []


def _mid_card() -> bool:
    try:
        return mw.state == "review" and mw.reviewer.card is not None and mw.reviewer.state in ("question", "answer")
    except Exception:
        return False


def notify(show: Callable[[], None], still_relevant: Optional[Callable[[], bool]] = None) -> None:
    """Run `show` now, or right after your next answer if you're mid-card."""
    if _mid_card():
        _pending_notes.append((show, still_relevant))
    else:
        show()


def _flush_notes() -> None:
    notes = _pending_notes[:]
    del _pending_notes[:]
    for show, still_relevant in notes:
        try:
            if still_relevant is None or still_relevant():
                show()
        except Exception as e:
            diag.error("notification failed", e)


# --------------------------------------------------------------------- timer
def _on_timer_change() -> None:
    push_timer()


def _special_cheer(specials: Dict[str, Any]) -> bool:
    """True once a day, the first time the kitchen learns that today's
    special is done in Onigiri (the chef cheers and makes it for the tray)."""
    t = specials.get("today")
    today = state.data["today"]
    if not (t and t.get("done")) or today.get("special_cheered"):
        return False
    today["special_cheered"] = True
    state.save_soon()
    return True


def _focus_credit() -> Dict[str, Any]:
    """Credit a finished focus session, and tell the kitchen what it earned:
    the daruma's wish (4th session today) and whether today's special is
    done in Onigiri (golden guests tip more for it)."""
    daruma = state.focus_completed()
    _specials_cache["value"] = None  # re-read Onigiri for the golden guest's order
    specials = cached_specials()
    today = specials.get("today")
    return {
        "daruma": daruma,
        "specialCheer": _special_cheer(specials),
        "focusDone": int(state.data["today"].get("focus_done", 0)),
        "mon": state.data["mon"],
        "specialDone": bool(today and today.get("done")),
    }


def _on_timer_event(kind: str, info: Dict[str, Any]) -> None:
    c = conf()
    if kind == "focus_done":
        state.log_focus(info.get("seconds", 0), info.get("cards", 0), info.get("how", "f"))
        if info.get("credited"):
            info.update(_focus_credit())
        msg = "休憩 Short break! Your restaurant is open."
        if info.get("long"):
            msg = "休憩 Long break! Your restaurant is open."
        auto_open = c.get("auto_open_kitchen_on_break", True)

        def show_break() -> None:
            if _dialog is not None:
                # (a kitchen that opens now counts the golden guest itself)
                info["waiting"] = len(state.data["guests"])
            if auto_open:
                open_kitchen(reason="break")
            else:
                tooltip(msg, period=2500)
            _eval_kitchen(f"OK.onFocusDone({json.dumps(info)})")

        notify(show_break)
    elif kind == "endless_block":
        # Endless focus: a focus-length studied, credited quietly (no break,
        # no pop-up): a dango on the skewer and a golden guest.
        state.log_focus(info.get("seconds", 0), info.get("cards", 0), "e")
        info.update(_focus_credit())
        info["waiting"] = len(state.data["guests"])
        _eval_kitchen(f"window.OK && OK.onEndlessBlock({json.dumps(info)})")
    elif kind == "outside_guests":
        state.add_outside_guests(info.get("count", 0))
        _eval_kitchen(f"window.OK && OK.onGuests({len(state.data['guests'])})")
    elif kind == "idle_paused":
        state.log_count("idle")
        mins = info.get("minutes", 1)
        notify(
            lambda: tooltip(
                f"集中 Focus paused: no reviews for {mins:g} min.<br>It resumes when you answer your next card.",
                period=3000,
            ),
            lambda: pomo.idle_paused,
        )
    elif kind == "break_done":
        state.log_break(info.get("seconds", 0), bool(info.get("long")), bool(info.get("skipped")))
        if _dialog is not None:
            _eval_kitchen("OK.onBreakDone()")
        else:
            notify(lambda: tooltip("Break's over. Back to the books!<br><b>頑張って! (You've got this!)</b>", period=2500))


pomo = Pomodoro(conf, _on_timer_change, _on_timer_event)


def timer_payload() -> Dict[str, Any]:
    c = conf()
    return {
        "pomo": pomo.snapshot(),
        "kitchenOpen": _dialog is not None,
        "endlessMode": bool(c.get("endless_focus", False)),
        "sound": bool(c.get("sound", True)),
        "volume": float(c.get("volume", 0.5)),
    }


def push_timer() -> None:
    payload = json.dumps(timer_payload())
    for web in _main_webviews():
        try:
            web.eval(f"window.OKChip && OKChip.update({payload});")
        except Exception:
            pass
    _eval_kitchen(f"window.OK && OK.onTimer({payload})")


def _main_webviews():
    # deckBrowser, overview and reviewer usually share mw.web; dedupe so we
    # don't update (or chime) the same page three times.
    views = []
    for attr in ("deckBrowser", "overview", "reviewer"):
        obj = getattr(mw, attr, None)
        web = getattr(obj, "web", None) if obj else None
        if web is not None and all(web is not v for v in views):
            views.append(web)
    return views


def _eval_kitchen(js: str) -> None:
    if _dialog is not None:
        try:
            _dialog.web.eval(js)
        except Exception:
            pass


def chip_left() -> Optional[Dict[str, Any]]:
    """Time left today in the deck you're studying (with its subdecks), for
    the timer chip; None when it's turned off."""
    if not conf().get("show_time_left_on_chip", True):
        return None
    try:
        deck = mw.col.decks.current()
    except Exception:
        return None
    t = time_left_today(int(deck["id"]))
    if not t:
        return None
    return {"seconds": t["seconds"], "due": t["due"], "deck": str(deck["name"]).split("::")[-1]}


def push_chip_left() -> None:
    """After an answer (or undo), or a change in settings, the reviewer's chip
    shows the new estimate (or none, when it's turned off)."""
    web = getattr(getattr(mw, "reviewer", None), "web", None)
    if web is None or mw.state != "review":
        return
    try:
        web.eval(f"window.OKChip && OKChip.left({json.dumps(chip_left())});")
    except Exception:
        pass


# ------------------------------------------------------------------- reviews
def on_answer(reviewer: Reviewer, card: Any, ease: int) -> None:
    deck_id = card.odid or card.did
    try:
        deck = mw.col.decks.name(deck_id)
    except Exception:
        deck = "Deck"
    leech_success = False
    if ease > 1:
        try:
            leech_success = card.note().has_tag("leech")
        except Exception:
            leech_success = False
    counts = todays_reviews_by_deck()
    new_guest = state.add_review(deck, leech_success, conf().get("reviews_per_guest", 10),
                                 counts[0] if counts else None, deck_id, counts[1] if counts else None)
    pomo.on_review()
    check_daily_goal()
    push_chip_left()
    if _pending_notes:
        # you've just finished a card: now's a good moment for anything that waited
        QTimer.singleShot(400, _flush_notes)
    grew = getattr(state, "pet_grew", None)
    if grew is not None:
        stage = state.pet.stages()[grew]
        name = state.pet.d.get("name", "Tama")
        tooltip(f"🐾 {name} grew up! Now a {stage['jp']} {stage['name']}.", period=3000)
        _eval_kitchen(f"window.OK && OK.onPet({json.dumps(state.pet.snapshot())}, true, {json.dumps(state.pet_snapshots())})")
    push_reviews()
    if new_guest:
        _eval_kitchen(f"window.OK && OK.onGuests({len(state.data['guests'])})")


# -------------------------------------------------------------------- window
def _sync_with_log() -> None:
    counts = todays_reviews_by_deck()
    if counts is not None:
        state.sync_today(counts[0], conf().get("reviews_per_guest", 10), counts[1])


def push_reviews() -> None:
    """An open kitchen's world outside grows as you review."""
    today = state.data["today"]  # (which day it is too: a kitchen left open overnight starts a new lantern)
    _eval_kitchen(f"window.OK && OK.onReviews({int(today.get('reviews', 0))}, {json.dumps(str(today.get('date') or ''))})")


def push_road() -> None:
    """All of what the world outside grows from, afresh: older days too, for after a sync or a new day."""
    if _dialog is None:
        return
    today = state.data["today"]
    reviews = int(today.get("reviews", 0))
    life = lifetime_stats(reviews)
    if life is None:
        push_reviews()
        return
    road = {"total": int(life.get("total", 0) or 0), "days": life.get("recent", []), "known": cards_known(),
            "today": reviews, "day": str(today.get("date") or "")}
    _eval_kitchen(f"window.OK && OK.onRoad({json.dumps(road)})")


def check_new_day() -> None:
    """A kitchen left open past Anki's rollover: yesterday's lantern becomes yesterday's."""
    try:
        if state.path is None or mw.col is None or state.data["today"].get("date") == anki_today():
            return
        state.roll_day()
        push_road()
        _eval_kitchen(f"window.OK && OK.onGuests({len(state.data['guests'])})")
    except Exception as e:
        diag.error("new day", e)


def on_undo(*_args: Any) -> None:
    # An undone review disappears from Anki's log, so re-count from it.
    _sync_with_log()
    push_chip_left()
    push_reviews()
    _eval_kitchen(f"window.OK && OK.onGuests({len(state.data['guests'])})")


def todays_reviews_by_deck() -> Optional[Tuple[Dict[str, int], Dict[str, str]]]:
    """Today's reviews per deck id, and the deck names, from Anki's review log
    (respects the day rollover). None if the log couldn't be read (callers then
    skip syncing). Decks are counted by id so a rename doesn't look like new reviews."""
    try:
        start = (mw.col.sched.day_cutoff - 86400) * 1000
        rows = mw.col.db.all(
            "select case when c.odid != 0 then c.odid else c.did end as d, count() "
            "from revlog r join cards c on c.id = r.cid "
            "where r.id >= ? and r.type in (0, 1, 2, 3) group by d",
            start,
        )
    except Exception as e:
        diag.error("couldn't read today's reviews", e)
        return None
    out: Dict[str, int] = {}
    names: Dict[str, str] = {}
    for did, count in rows:
        key = str(did)
        out[key] = out.get(key, 0) + int(count)
        try:
            names[key] = mw.col.decks.name(did)
        except Exception:
            names[key] = "Deck"
    return out, names


def recent_days_reviews() -> Dict[str, int]:
    """Reviews in Anki's log for each of the last few days before today (date ->
    count), for reviews that arrived after those days closed (a phone, synced later)."""
    try:
        cutoff = int(mw.col.sched.day_cutoff)
        rows = mw.col.db.all(
            "select cast((id / 1000 - ?) / 86400.0 + 100000 as integer) as d, count() "
            "from revlog where id > ? and type in (0, 1, 2, 3) group by d",
            cutoff, (cutoff - 4 * 86400) * 1000,
        )
        today = datetime.date.fromisoformat(anki_today())
        return {(today - datetime.timedelta(days=99999 - int(d))).isoformat(): int(c) for d, c in rows if int(d) < 99999}
    except Exception as e:
        diag.error("couldn't read recent days", e)
        return {}


def backfill_recent() -> Dict[str, int]:
    return state.backfill(recent_days_reviews(), conf().get("reviews_per_guest", 10))


def on_sync_finished(*_args: Any) -> None:
    """After a sync, reviews done elsewhere are in the log: count them."""
    try:
        if state.path is None:
            return
        _stats_cache["key"] = None  # (older days may have changed, even if today's count hasn't)
        got = backfill_recent()
        _sync_with_log()
        push_road()
        _eval_kitchen(f"window.OK && OK.onGuests({len(state.data['guests'])})")
        if got["count"]:
            tooltip(f"Reviews from your other device brought {got['count']} takeout guests ({got['mon']} 文).", period=4000)
    except Exception as e:
        diag.error("after sync", e)


def check_daily_goal() -> None:
    """Reach your daily card goal and the restaurant throws a little party."""
    goal = int(conf().get("daily_card_goal", 0) or 0)
    today = state.data["today"]
    if goal <= 0 or today.get("goal_hit") or int(today.get("reviews", 0)) < goal:
        return
    today["goal_hit"] = goal
    state.save_soon()
    # No pop-up while you study: the party waits for your next visit (or
    # starts right away if the kitchen happens to be open).
    if _dialog is not None:
        today["goal_seen"] = True
        _eval_kitchen(f"window.OK && OK.onGoal({goal})")


def init_payload(reason: str = "") -> Dict[str, Any]:
    state.roll_day()
    state.release_serving()  # (anyone left seated by a window that closed)
    backfill_recent()
    _sync_with_log()
    check_daily_goal()
    today = state.data["today"]
    goal_party = int(today.get("goal_hit") or 0) if not today.get("goal_seen") else 0
    if goal_party:
        today["goal_seen"] = True
    # Onigiri: the Specials Book (the menu and its rewards) and level-ups
    _specials_cache["value"] = None
    specials = cached_specials()
    new_rewards = []  # rewards you've unlocked since your last visit (the chef tells you)
    for rid in earned_rewards(specials.get("book") or []):
        if rid not in state.data["owned"]:
            state.data["owned"].append(rid)
            new_rewards.append(rid)
    # dishes that joined the menu since your last visit (the chef announces
    # them); the first time, just remember what's already there
    names = [d["name"] for d in specials.get("book") or []]
    seen = state.data.get("menu_seen")
    new_dishes = [n for n in names if n not in seen] if isinstance(seen, list) else []
    state.data["menu_seen"] = names
    special_cheer = _special_cheer(specials)
    progress = restaurant_progress()
    last_version = state.data.get("last_version")
    state.data["last_version"] = VERSION
    whats_new = {"version": VERSION, "notes": WHATS_NEW[VERSION]} if last_version and last_version != VERSION and VERSION in WHATS_NEW else None
    last_level = state.data.get("last_level")
    state.data["last_level"] = int(progress.get("level", 0))
    level_up = {"from": int(last_level), "to": int(progress["level"])} if last_level is not None and progress.get("level", 0) > last_level else None
    away = state.pet.seen()
    # Anyone who already had all 12 keepsakes gets the set bonus once.
    set_bonus_now = False
    if state.pet.check_set_bonus():
        state.earn(petmod.SET_BONUS_MON, "keepsakes")
        if "takaramono" not in state.data["owned"]:
            state.data["owned"].append("takaramono")
        set_bonus_now = True
    state.save_soon()
    return {
        "reason": reason,
        "pet": state.pet.snapshot(),
        "pets": state.pet_snapshots(),
        "petAway": away,
        "petStages": state.pet.stages(),
        "petSpecies": petmod.species_payload(),
        "puffleColors": PUFFLE_COLORS,
        "birdColors": BIRD_COLORS,
        "puffleColorPrice": PUFFLE_COLOR_PRICE,
        "petGifts": petmod.GIFTS,
        "petRareGifts": petmod.RARE_GIFTS,
        "petMilestones": {k: {"kind": v[0], "need": v[1]} for k, v in petmod.MILESTONES.items()},
        "petsPerDay": petmod.PETS_PER_DAY,
        "setBonusNow": set_bonus_now,
        "onigiri": progress,
        "specials": specials,
        "levelUp": level_up,
        "whatsNew": whats_new,
        "newDishes": new_dishes,
        "specialCheer": special_cheer,
        "newRewards": new_rewards,
        "goalParty": goal_party,
        "state": state.snapshot(),
        "reviewsTotal": int((lifetime_stats(int(today.get("reviews", 0))) or {}).get("total", 0) or 0),  # the world outside grows with it
        "studyDays": (lifetime_stats(int(today.get("reviews", 0))) or {}).get("recent", []),  # the lanterns along the road outside
        "cardsKnown": cards_known(),  # the stars
        "takeout": state.pop_takeout(),
        "catalog": CATALOG,
        "roomStyles": ROOM_STYLES,
        "outfits": OUTFITS,
        "tints": TINTS,
        "tintPrice": TINT_PRICE,
        "conf": conf(),
        "timer": timer_payload(),
        "version": VERSION,
    }


class KitchenDialog(QDialog):
    def __init__(self, reason: str = "") -> None:
        super().__init__(mw)
        self._closed = False
        self._force_close = False
        self._asking = False
        self._ask_gen = 0
        self.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose)
        self.setWindowTitle("Onigiri Kitchen · おにぎり食堂")
        self.setMinimumSize(720, 520)
        self.resize(1000, 700)
        restoreGeom(self, "onigiriKitchen")

        self.web = AnkiWebView(self)
        self.web.set_bridge_command(self._on_bridge, self)
        # Cmd+W (Ctrl+W elsewhere) should close the window. Without this the web
        # page handles it and closes itself, leaving an empty grey dialog.
        self._close_shortcut = QShortcut(QKeySequence(QKeySequence.StandardKey.Close), self)
        self._close_shortcut.setContext(Qt.ShortcutContext.WindowShortcut)
        self._close_shortcut.activated.connect(self.close_soon)
        try:
            self.web.page().windowCloseRequested.connect(self.close_soon)
        except Exception:
            pass
        layout = QVBoxLayout()
        layout.setContentsMargins(0, 0, 0, 0)
        layout.addWidget(self.web)
        self.setLayout(layout)

        base = f"/_addons/{PACKAGE}/web"
        head = onigiri_link.theme_css() + (
            "<script>window.OK_INIT = "
            + _script_json(init_payload(reason))
            + ";</script>"
        )
        with open(os.path.join(ADDON_DIR, "web", "kitchen.html"), encoding="utf-8") as f:
            body = f.read()
        self.web.stdHtml(
            body,
            css=[f"{base}/kitchen.css"],
            js=[f"{base}/sound.js", f"{base}/sun.js", f"{base}/outdoors.js", f"{base}/kitchen.js"],
            head=head,
            context=self,
        )
        self._day_timer = QTimer(self)  # (left open overnight, it notices the new day)
        self._day_timer.timeout.connect(check_new_day)
        self._day_timer.start(60000)

    def _on_bridge(self, message: str) -> Any:
        if not message.startswith(CMD_PREFIX):
            return None
        cmd, _, arg = message[len(CMD_PREFIX):].partition(":")
        return handle_kitchen_cmd(cmd, arg, self)

    def close_soon(self, force: bool = False) -> None:
        """Close once the current event (e.g. a call from the web page) has
        finished. Closing synchronously from inside a page callback tears the
        page down mid-call and leaves an empty grey window (the Cmd+W bug).
        Unless forced, unsaved settings in the page get a chance to ask first."""
        if force:
            self._force_close = True
        QTimer.singleShot(0, self.close)

    def reject(self) -> None:
        # Esc closes the window (and frees it) instead of just hiding it.
        self.close_soon()

    def closeEvent(self, event: Any) -> None:
        if not self._force_close and not self._closed:
            # The page offers Save / Don't save / Cancel if settings are unsaved.
            event.ignore()
            if not self._asking:
                self._asking = True
                self._ask_gen += 1
                gen = self._ask_gen
                try:
                    self.web.evalWithCallback("window.OK && OK.askToSave ? OK.askToSave() : false", self._after_ask)
                except Exception:
                    self._after_ask(False)
                # (if the page never answers, don't leave the window stuck open)
                QTimer.singleShot(2000, lambda: self._after_ask(False) if self._asking and self._ask_gen == gen else None)
            return
        self._cleanup()
        # Accept directly: QDialog.closeEvent would call reject() again.
        event.accept()

    def _after_ask(self, pending: Any) -> None:
        if not self._asking:
            return
        self._asking = False
        if not pending:
            self.close_soon(force=True)

    def _cleanup(self) -> None:
        global _dialog
        if self._closed:
            return
        self._closed = True
        saveGeom(self, "onigiriKitchen")
        state.pet.seen()
        state.release_serving()  # (guests mid-meal keep their place, and their tip, for next time)
        state.save()
        if _dialog is self:
            _dialog = None
        try:
            self.web.cleanup()
        except Exception:
            pass


def _version_info() -> str:
    import platform

    try:
        from anki.buildinfo import version as anki_version
    except Exception:
        anki_version = "unknown"
    onigiri_pkg = onigiri_link.find_onigiri_package()
    onigiri_version = "not installed"
    if onigiri_pkg:
        onigiri_version = "installed"
        try:
            path = os.path.join(mw.addonManager.addonsFolder(), onigiri_pkg, "manifest.json")
            with open(path, encoding="utf-8") as f:
                onigiri_version = json.load(f).get("version") or onigiri_version
        except Exception:
            pass
    return (
        f"- Onigiri Kitchen: {VERSION}\n"
        f"- Anki: {anki_version}\n"
        f"- Onigiri: {onigiri_version} ({onigiri_link.health()})\n"
        f"- OS: {platform.system()} {platform.release()}\n"
    )


def feedback_url(kind: str) -> str:
    """A pre-filled GitHub issue. Only version info is included, nothing personal."""
    from urllib.parse import quote

    if kind == "idea":
        title, label = "Idea: ", "enhancement"
        body = (
            "**What would you like to see?**\n\n\n"
            "**Why would it help you?**\n\n\n"
            "---\n" + _version_info()
        )
    else:
        title, label = "Bug: ", "bug"
        body = (
            "**What happened?**\n\n\n"
            "**What did you expect?**\n\n\n"
            "**Steps to reproduce**\n1. \n2. \n\n"
            "_If you can, attach `user_files/debug_log.txt` from the add-on's folder (look it over first: it can contain file paths)._\n\n"
            "---\n" + _version_info()
        )
    return f"{REPO_URL}/issues/new?labels={label}&title={quote(title)}&body={quote(body)}"


def export_progress() -> None:
    """Save the whole kitchen (mon, decor, pets, logs) to a file you choose."""
    from aqt.qt import QFileDialog

    state.save()
    start = os.path.join(os.path.expanduser("~"), f"onigiri-kitchen-{datetime.date.today():%Y%m%d}.json")
    path, _ = QFileDialog.getSaveFileName(mw, "Back up your kitchen", start, "Onigiri Kitchen save (*.json)")
    if not path:
        return
    try:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(state.data, f, ensure_ascii=False, indent=1)
        tooltip(f"Kitchen saved to {os.path.basename(path)}")
    except OSError as e:
        diag.error("could not back up", e)
        tooltip("Couldn't write that file.")


def _postcard_bytes(b64: str) -> Optional[bytes]:
    import base64

    try:
        data = base64.b64decode(b64, validate=True)
    except (ValueError, TypeError):
        return None
    return data if data.startswith(b"\x89PNG") else None  # (only ever a PNG that the kitchen drew)


def save_postcard(b64: str) -> None:
    """Write the postcard the kitchen drew to a PNG you choose."""
    from aqt.qt import QFileDialog

    data = _postcard_bytes(b64)
    if data is None:
        tooltip("Couldn't make the postcard.")
        return
    pictures = os.path.join(os.path.expanduser("~"), "Pictures")
    start = os.path.join(pictures if os.path.isdir(pictures) else os.path.expanduser("~"), f"onigiri-kitchen-{datetime.date.today():%Y%m%d}.png")
    path, _ = QFileDialog.getSaveFileName(mw, "Save your postcard", start, "PNG image (*.png)")
    if not path:
        return
    try:
        with open(path, "wb") as f:
            f.write(data)
        tooltip(f"Postcard saved to {os.path.basename(path)}")
    except OSError as e:
        diag.error("could not save the postcard", e)
        tooltip("Couldn't write that file.")


def copy_postcard(b64: str) -> None:
    """Put the postcard on the clipboard, ready to paste into a message."""
    from aqt.qt import QApplication, QImage

    data = _postcard_bytes(b64)
    image = QImage.fromData(data) if data else QImage()
    if image.isNull():
        tooltip("Couldn't copy the postcard.")
        return
    QApplication.clipboard().setImage(image)
    tooltip("Postcard copied")


def import_progress() -> None:
    """Replace the kitchen with a backup (the current one is kept beside it first)."""
    from aqt.qt import QFileDialog
    from aqt.utils import askUser

    path, _ = QFileDialog.getOpenFileName(mw, "Restore your kitchen", os.path.expanduser("~"), "Onigiri Kitchen save (*.json)")
    if not path:
        return
    status, data = savefile.read(path)
    if status != "ok" or not savefile.looks_like_a_save(data):
        tooltip("That doesn't look like an Onigiri Kitchen save.")
        return
    if not askUser("Replace your kitchen with this backup?\n\nYour current kitchen is kept next to it, so you can go back.", parent=mw):
        return
    try:
        if state.path and os.path.exists(state.path):
            shutil.copy2(state.path, f"{state.path}.before-restore-{datetime.datetime.now():%Y%m%d-%H%M%S}")
        tmp = f"{state.path}.tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
        os.replace(tmp, state.path)
        state.load()
    except Exception as e:
        diag.error("could not restore", e)
        tooltip("Couldn't restore that backup. Your kitchen is unchanged.")
        return
    tooltip("Kitchen restored")
    if _dialog is not None:
        _dialog.close_soon(force=True)
    QTimer.singleShot(600, open_kitchen)


def open_kitchen(reason: str = "") -> None:
    global _dialog
    if _dialog is not None:
        if reason:
            _eval_kitchen(f"window.OK && OK.onReason({json.dumps(reason)})")
        _dialog.show()
        _dialog.raise_()
        _dialog.activateWindow()
        return
    try:
        _dialog = KitchenDialog(reason)
    except Exception as e:
        _dialog = None
        diag.error("couldn't open the kitchen", e)
        tooltip("Onigiri Kitchen couldn't open. Details are in its debug_log.txt.", period=5000)
        return
    _dialog.show()


def handle_kitchen_cmd(cmd: str, arg: str, dialog: Optional[KitchenDialog]) -> Any:
    if cmd == "claim":
        return state.claim_guest()
    if cmd == "pay":
        try:
            info = json.loads(arg or "{}")
        except ValueError:
            info = {}
        kind = info.get("kind") if info.get("kind") in ("regular", "golden", "leech") else "regular"
        try:
            if "base" in info:
                # the page rolled the base tip and picked the dish; the perks are worked out here
                amount = state.tip_for({"deck": info.get("deck"), "kind": kind}, base=int(info["base"]), dish_bonus=int(info.get("dishBonus", 0)))
            else:
                amount = int(info.get("amount", 0))
        except (TypeError, ValueError):
            amount = 0
        state.pay(amount, info.get("deck"), kind)
        snap = state.snapshot()
        snap["tip"] = max(0, min(amount, 100))
        return snap
    if cmd == "buy":
        level = restaurant_progress()["level"]
        result = state.buy(arg, level)
        result["state"] = state.snapshot()
        result["pets"] = state.pet_snapshots()
        return result
    if cmd == "toggle":
        state.toggle(arg)
        return state.snapshot()
    if cmd == "pet":
        kind, _, species = arg.partition("@")  # "feed@puffle": which of your pets
        return state.pet_action(kind, species or None)
    if cmd == "petgift":
        gift = state.pet_gift(arg or None, conf().get("hemisphere") == "south")
        return {"gift": gift, "pet": state.pet.snapshot(), "pets": state.pet_snapshots(), "state": state.snapshot()}
    if cmd == "petname":
        try:
            info = json.loads(arg or "{}")
        except ValueError:
            info = {"name": arg}
        return state.pet_rename(str(info.get("name", "")), info.get("species"))
    if cmd == "petstyle":
        try:
            info = json.loads(arg or "{}")
        except ValueError:
            info = {}
        return state.pet_style(str(info.get("key", "")), info.get("value"), info.get("species"))
    if cmd == "choose":
        try:
            info = json.loads(arg or "{}")
        except ValueError:
            info = {}
        ok = state.choose_starter(str(info.get("species", "")), str(info.get("color", "")))
        state.sync_pets()
        return {"ok": ok, "pet": state.pet.snapshot(), "pets": state.pet_snapshots(), "stages": state.pet.stages(), "state": state.snapshot()}
    if cmd == "pufflecolor":
        result = state.puffle_color(arg)
        result["state"] = state.snapshot()
        return result
    if cmd == "petcolor":
        try:
            info = json.loads(arg or "{}")
        except ValueError:
            info = {}
        result = state.pet_color(str(info.get("kind", "")), str(info.get("color", "")))
        result["state"] = state.snapshot()
        return result
    if cmd == "tint":
        try:
            info = json.loads(arg or "{}")
        except ValueError:
            info = {}
        info = info if isinstance(info, dict) else {}
        result = state.tint_set(str(info.get("part", "")), str(info.get("tint", "")))
        result["state"] = state.snapshot()
        return result
    if cmd in ("room", "roombuy", "outfit"):
        # what you own in Onigiri decides what's free (read fresh: you may have just bought something there)
        owned = onigiri_link.read_progress().get("owned") or ["default"]
        if cmd == "room":
            try:
                info = json.loads(arg or "{}")
            except ValueError:
                info = {}
            info = info if isinstance(info, dict) else {}
            result = state.room_set(str(info.get("part", "")), str(info.get("style", "")), owned)
        elif cmd == "roombuy":
            result = state.room_buy(str(arg or ""), owned)
        else:
            result = state.outfit_set(str(arg or ""), owned)
        result["state"] = state.snapshot()
        result["owned"] = owned
        return result
    if cmd == "bump":
        state.bump(arg)
        return None
    if cmd == "timer":
        action = {
            "start": pomo.start_focus,
            "pause": pomo.pause,
            "resume": pomo.resume,
            "skip": pomo.skip,
            "reset": pomo.reset,
            "extend": pomo.extend_break,
            "break": pomo.start_break,
        }.get(arg)
        if action:
            if arg == "reset" and pomo.phase != "idle":
                state.log_count("resets")
            action()
        elif arg == "endless":
            # the ∞ switch: remember the mode, and switch a running session over
            on = not bool(conf().get("endless_focus", False))
            write_conf({"endless_focus": on})
            pomo.set_endless(on)
            push_timer()
        return timer_payload()
    if cmd == "stats":
        open_stats()
        return None
    if cmd == "conf":
        try:
            write_conf(json.loads(arg or "{}"))
        except ValueError:
            pass
        if pomo.idle_paused and conf().get("study_outside_anki"):
            pomo.resume()  # (it was waiting for a card, and now it needn't)
        push_timer()
        push_chip_left()
        return conf()
    if cmd == "study":
        if dialog is not None:
            dialog.close_soon()
        if pomo.phase != "focus":
            pomo.start_focus()
        try:
            mw.moveToState("review")
        except Exception:
            mw.moveToState("overview")
        return None
    if cmd == "report":
        openLink(feedback_url("bug"))
        return None
    if cmd == "idea":
        openLink(feedback_url("idea"))
        return None
    if cmd == "postcard":
        QTimer.singleShot(0, lambda: save_postcard(arg))
        return None
    if cmd == "postcardcopy":
        QTimer.singleShot(0, lambda: copy_postcard(arg))
        return None
    if cmd == "export":
        export_progress()
        return None
    if cmd == "import":
        QTimer.singleShot(0, import_progress)  # (not from inside the page's own callback)
        return None
    if cmd == "serveall":
        result = state.serve_all()
        result["state"] = state.snapshot()
        result["pet"] = state.pet.snapshot()
        result["pets"] = state.pet_snapshots()
        return result
    if cmd == "tutorial":
        state.set_tutorial_done(arg != "reset")
        return None
    if cmd == "focustoast":
        state.data["today"]["focus_toast"] = True  # today's "Focus started" note has been shown
        state.save_soon()
        return None
    if cmd == "author":
        openLink(AUTHOR_URL)
        return None
    if cmd == "close":
        if dialog is not None:
            dialog.close_soon()
        return None
    if cmd == "closeforce":
        if dialog is not None:
            dialog.close_soon(force=True)
        return None
    return None


# --------------------------------------------------- Onigiri home-screen widget
_stats_cache: Dict[str, Any] = {"key": None, "value": None}
ROAD_DAYS = 140  # how many days back the lanterns along the road outside go (one lantern a day)


def cards_known() -> int:
    """Cards known by heart (Anki calls them mature: 21 days or more between reviews)."""
    try:
        return int(mw.col.db.scalar("select count() from cards where type = 2 and ivl >= 21") or 0)
    except Exception as e:
        diag.error("couldn't count mature cards", e)
        return 0


def recent_days(rows: List[Any]) -> List[int]:
    """Reviews on each of the last ROAD_DAYS Anki days, today first, going back no
    further than the first day ever studied. `rows` is (day, reviews); today is day 99999."""
    by_day = {int(d): int(c) for d, c in rows}
    if not by_day:
        return []
    first = max(min(by_day), 100000 - ROAD_DAYS)
    return [by_day.get(d, 0) for d in range(99999, first - 1, -1)]


def lifetime_stats(today_total: int) -> Optional[Dict[str, Any]]:
    """All-time reviews, days studied, the average per study day and the
    longest streak, from Anki's review log. Days follow Anki's own rollover.
    Cached until today's review count (or the day) changes."""
    try:
        cutoff = int(mw.col.sched.day_cutoff)
    except Exception:
        return None
    key = (cutoff, today_total)
    if _stats_cache["key"] == key:
        return _stats_cache["value"]
    try:
        # +100000 keeps the day index positive so the integer cast floors it.
        rows = mw.col.db.all(
            "select cast((id / 1000 - ?) / 86400.0 + 100000 as integer) as d, count() "
            "from revlog where type in (0, 1, 2, 3) group by d order by d",
            cutoff,
        )
    except Exception as e:
        diag.error("couldn't read review history", e)
        return None
    total = sum(int(c) for _, c in rows)
    days = len(rows)
    try:
        # every answer's time, as Anki recorded it
        total_ms = int(mw.col.db.scalar("select coalesce(sum(time), 0) from revlog where type in (0, 1, 2, 3)") or 0)
    except Exception:
        total_ms = 0
    best = run = 0
    prev = None
    for d, _ in rows:
        run = run + 1 if prev is not None and d == prev + 1 else 1
        best = max(best, run)
        prev = d
    try:
        rev30 = mw.col.db.first("select count(), sum(case when ease = 1 then 1 else 0 end) from revlog where type = 1 and id > ?", (cutoff - 30 * 86400) * 1000) or (0, 0)
        retention30 = round(100 * (1 - (rev30[1] or 0) / rev30[0])) if rev30[0] else None
    except Exception:
        retention30 = None
    value = {
        "retention30": retention30,
        "total": total,
        "days": days,
        "recent": recent_days(rows),
        "average": round(total / days) if days else 0,
        # share of the last 30 Anki days (today is index 99999) with a review
        "monthPct": round(100 * sum(1 for d, _ in rows if d >= 99970) / 30),
        "bestStreak": best,
        "hours": round(total_ms / 3600000, 1),
    }
    _stats_cache.update(key=key, value=value)
    return value


# ------------------------------------------------------------ 統計 stats
def _anki_day(ts: float, today: datetime.date, cutoff: Optional[int]) -> datetime.date:
    """The Anki day a moment belongs to (days roll over at Anki's hour, 4am by default)."""
    if cutoff:
        return today + datetime.timedelta(days=int((ts - cutoff) // 86400) + 1)
    return datetime.datetime.fromtimestamp(ts).date()


def _answers_between(start: float, end: float) -> List[int]:
    """Anki's answers in a time window: [review answers, of them Again, all answers' ms]."""
    try:
        row = mw.col.db.first(
            "select sum(case when type = 1 then 1 else 0 end), sum(case when type = 1 and ease = 1 then 1 else 0 end), "
            "coalesce(sum(time), 0) from revlog where type in (0, 1, 2, 3) and id between ? and ?",
            int(start * 1000), int(end * 1000),
        ) or (0, 0, 0)
        return [int(row[0] or 0), int(row[1] or 0), int(row[2] or 0)]
    except Exception:
        return [0, 0, 0]


def _valid_sessions(log: Dict[str, Any]) -> List[List[Any]]:
    return [f for f in log["focus"] if isinstance(f, list) and len(f) >= 4]


def _session_answers(focus: List[List[Any]]) -> List[List[int]]:
    """Anki's answers during each logged session (a query per session: run it off the UI thread)."""
    return [_answers_between(f[0] - f[1], f[0]) for f in focus]


def _pomo_stats(today: datetime.date, answers: Optional[List[List[int]]] = None) -> Dict[str, Any]:
    """The raw session and break log (the page works out every range itself)."""
    log = state._log()
    try:
        cutoff: Optional[int] = int(mw.col.sched.day_cutoff)
    except Exception:
        cutoff = None
    sessions = []
    focus = _valid_sessions(log)
    if answers is None or len(answers) != len(focus):
        answers = _session_answers(focus)
    for f, ans in zip(focus, answers):
        ts, secs, cards, how = f[:4]
        mid = ts - secs / 2  # the middle of the session
        moment = datetime.datetime.fromtimestamp(mid)
        day = _anki_day(mid, today, cutoff)
        sessions.append([day.isoformat(), moment.hour, day.weekday(), int(secs), int(cards), how, *ans])
    breaks = []
    for b in log["breaks"]:
        if isinstance(b, list) and len(b) >= 4:
            breaks.append([_anki_day(b[0], today, cutoff).isoformat(), int(b[1]), int(b[2]), int(b[3])])
    return {
        "since": log.get("since"),
        "sessions": sessions,  # [date, hour, weekday (Mon 0), seconds, cards, how, review answers, Again, answer ms]
        "breaks": breaks,  # [date, seconds, long, skipped]
        "idlePauses": int(log.get("idle", 0)),
        "resets": int(log.get("resets", 0)),
    }


def _kitchen_stats() -> Dict[str, Any]:
    d = state.data
    log = state._log()
    pet = state.pet.snapshot()
    all_pets = list(state.pet_snapshots().values())
    progress = restaurant_progress()
    try:
        book = len(cached_specials().get("book") or [])
    except Exception:
        book = 0
    decks = sorted((d.get("served_by_deck") or {}).items(), key=lambda kv: -kv[1])[:8]
    try:
        first = datetime.date.fromisoformat(d.get("first_seen") or "")
        days_open = (datetime.date.fromisoformat(anki_today()) - first).days + 1
    except ValueError:
        days_open = None
    owned = [i for i in d.get("owned", []) if i in CATALOG_BY_ID]
    days = sorted((k, v) for k, v in (log.get("days") or {}).items() if isinstance(v, dict))
    return {
        "since": log.get("since"),
        "days": [[k, int(v.get("guests", 0)), int(v.get("mon", 0)), int(v.get("spent", 0))] for k, v in days],
        "served": int(d.get("served_total", 0)),
        "byKind": log.get("guests_by_kind", {}),
        "mon": int(d.get("mon", 0)),
        "earned": int(log.get("mon_earned", 0)),
        "spent": int(log.get("mon_spent", 0)),
        "bySource": log.get("mon_by", {}),
        "topDecks": decks,
        "onigiriMade": int(d.get("onigiri_made", 0)),
        "fishFed": int(d.get("fish_fed", 0)),
        "daysOpen": days_open,
        "firstSeen": d.get("first_seen"),
        "items": len([i for i in owned if CATALOG_BY_ID[i].get("kind") not in ("pet", "reward", "animal")]),
        "animals": len([i for i in owned if CATALOG_BY_ID[i].get("kind") == "animal"]),
        "animalTotal": len([c for c in CATALOG if c.get("kind") == "animal"]),
        "rewards": len([i for i in owned if CATALOG_BY_ID[i].get("kind") == "reward"]),
        "catalog": len([c for c in CATALOG if c.get("kind") not in ("pet", "reward", "animal")]),
        "level": int(progress.get("level", 0)),
        "levelFrom": progress.get("levelFrom", "onigiri"),
        "specials": book,
        "pet": {
            # every pet you have: names joined, petting and keepsakes added up
            "name": " & ".join(str(p.get("name")) for p in all_pets) or pet.get("name"),
            "count": max(1, len(all_pets)),
            "species": pet.get("species"),
            "stage": f"{pet.get('stageJp', '')} {pet.get('stageName', '')}".strip(),
            "studyDays": pet.get("studyDays", 0),
            "petted": sum(int(p.get("timesPetted", 0)) for p in all_pets) or pet.get("timesPetted", 0),
            "gifts": sum(len([g for g, n in (p.get("gifts") or {}).items() if n]) for p in all_pets) or 0,
            "giftsTotal": (len(petmod.GIFTS) + len(petmod.RARE_GIFTS)) * max(1, len(all_pets)),
        },
    }


def stats_heavy(today: datetime.date, focus: List[List[Any]]) -> Dict[str, Any]:
    """The slow, database-only part of the Stats numbers. It reads nothing from the
    kitchen's own state, so it can run in the background while the window opens."""
    return {"reviews": rstats.review_stats(today), "answers": _session_answers(focus)}


def stats_payload(heavy: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    state.roll_day()
    today = datetime.date.fromisoformat(anki_today())
    heavy = heavy or stats_heavy(today, _valid_sessions(state._log()))
    try:
        fsrs = bool(mw.col.get_config("fsrs", False))
    except Exception:
        fsrs = False
    return {
        "today": today.isoformat(),
        "pomo": _pomo_stats(today, heavy["answers"]),
        "reviews": heavy["reviews"],
        "kitchen": _kitchen_stats(),
        "studyToday": study_today(),
        "themeMode": conf().get("theme_mode", "anki"),
        "south": conf().get("hemisphere") == "south",
        "fsrs": fsrs,  # (ease factors mean nothing under FSRS)
        "version": VERSION,
    }


_LOADING_HTML = "<body style='font:15px system-ui;text-align:center;padding-top:30vh;opacity:.7'>統計 Loading your numbers…</body>"


class StatsDialog(QDialog):
    """統計: every number the kitchen keeps, in its own window."""

    def __init__(self) -> None:
        super().__init__(mw)
        self.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose)
        self.setWindowTitle("Onigiri Kitchen · 統計 Stats")
        self.setMinimumSize(640, 480)
        self.resize(980, 760)
        restoreGeom(self, "onigiriKitchenStats")
        self._gone = False
        self.web = AnkiWebView(self)
        shortcut = QShortcut(QKeySequence(QKeySequence.StandardKey.Close), self)
        shortcut.activated.connect(self.close)
        layout = QVBoxLayout()
        layout.setContentsMargins(0, 0, 0, 0)
        layout.addWidget(self.web)
        self.setLayout(layout)
        self.web.stdHtml(_LOADING_HTML, context=self)
        # the heavy reads (the whole review history) run in the background, so Anki stays responsive
        state.roll_day()
        today = datetime.date.fromisoformat(anki_today())
        focus = [list(f) for f in _valid_sessions(state._log())]
        mw.taskman.run_in_background(lambda: stats_heavy(today, focus), self._loaded)

    def _loaded(self, future: Any) -> None:
        if self._gone:
            return
        try:
            payload = stats_payload(future.result())
        except Exception as e:
            diag.error("couldn't open Stats", e)
            self.web.stdHtml("<body style='font:15px system-ui;text-align:center;padding-top:30vh'>Couldn't read your numbers. Details are in debug_log.txt.</body>", context=self)
            return
        base = f"/_addons/{PACKAGE}/web"
        head = onigiri_link.theme_css() + "<script>window.OKS = " + _script_json(payload) + ";</script>"
        self.web.stdHtml(_read_web("stats.html"), css=[f"{base}/stats.css"], js=[f"{base}/sun.js", f"{base}/stats.js"], head=head, context=self)

    def closeEvent(self, event: Any) -> None:
        global _stats_dialog
        self._gone = True
        saveGeom(self, "onigiriKitchenStats")
        _stats_dialog = None
        try:
            self.web.cleanup()
        except Exception:
            pass
        super().closeEvent(event)


_stats_dialog: Optional[StatsDialog] = None


def open_stats() -> None:
    global _stats_dialog
    if _stats_dialog is not None:
        _stats_dialog.close()
    _stats_dialog = StatsDialog()
    _stats_dialog.show()


# Without Onigiri there's no restaurant level to read, so shop items that need
# a level would stay locked forever. Instead the level grows with the days
# you've studied (from Anki's review log): one level every DAYS_PER_LEVEL days.
DAYS_PER_LEVEL = 3
MAX_STUDY_LEVEL = 30


def restaurant_progress() -> Dict[str, Any]:
    progress = onigiri_link.read_progress()
    if progress.get("found"):
        return progress
    stats = lifetime_stats(int(state.data["today"].get("reviews", 0))) or {}
    days = int(stats.get("days", 0))
    level = min(MAX_STUDY_LEVEL, days // DAYS_PER_LEVEL)
    progress.update(
        level=level,
        xpInto=0 if level >= MAX_STUDY_LEVEL else days % DAYS_PER_LEVEL,
        xpNext=DAYS_PER_LEVEL,
        levelFrom="study",
        studyDays=days,
        daysPerLevel=DAYS_PER_LEVEL,
    )
    return progress


_today_cache: Dict[str, Any] = {"key": None, "value": None}
_params_cache: Dict[str, Any] = {"key": None, "value": None}


def _time_params(cutoff: int) -> Dict[str, Any]:
    """Pace and learning habits from up to 180 days before today (see
    time_left.fit for which part of it each uses). Once a day."""
    if _params_cache["key"] == cutoff:
        return _params_cache["value"]
    db = mw.col.db
    start_ms = (cutoff - 86400) * 1000
    last = int(db.scalar("select coalesce(max(id), 0) from revlog where id <= ?", start_ms) or 0)
    rows = db.all("select id, cid, type, ease, time from revlog where type in (0, 1, 2) and id > ? and id <= ? order by id",
                  last - 180 * 86400 * 1000, start_ms) if last else []
    value = time_left.fit(rows, cutoff)
    _params_cache.update(key=cutoff, value=value)
    return value


def _deck_node(node: Any, deck_id: int) -> Any:
    if int(getattr(node, "deck_id", -1)) == deck_id:
        return node
    for child in getattr(node, "children", []):
        found = _deck_node(child, deck_id)
        if found is not None:
            return found
    return None


def _after_burying(deck_id: Optional[int], new: int, review: int, where: str) -> Tuple[int, int]:
    """New and review cards you'll really see today: Anki's deck list counts
    every card, but answering one card of a note buries its siblings when the
    deck's options say so (one card per note shows up). For the deck you're
    studying, Anki's own study queue knows (the numbers under the card);
    elsewhere, count notes instead of cards where the deck's options bury."""
    col = mw.col
    try:
        if deck_id is not None and int(col.decks.current()["id"]) == int(deck_id):
            counts = col.sched.counts()
            return int(counts[0]), int(counts[2])
    except Exception:
        pass
    bury: Dict[int, Tuple[bool, bool]] = {}

    def flags(did: int) -> Tuple[bool, bool]:
        if did not in bury:
            try:
                c = col.decks.config_dict_for_deck_id(did)
                bury[did] = (bool(c["new"].get("bury")), bool(c["rev"].get("bury")))
            except Exception:
                bury[did] = (False, False)
        return bury[did]

    today = int(col.sched.today)
    rows = col.db.all("select c.nid, case when c.odid then c.odid else c.did end, c.queue from cards c "
                      "where ((c.queue = 2 and c.due <= ?) or c.queue = 0)" + where, today)
    taken = set(nid for nid, _d, q in col.db.all(
        "select c.nid, 0, c.queue from cards c where (c.queue = 1 and c.due < ?) or (c.queue = 3 and c.due <= ?)" + where,
        int(col.sched.day_cutoff), today))
    n_rev = 0
    for nid, did, q in rows:  # reviews come first in Anki's queue
        if q != 2:
            continue
        if flags(int(did))[1]:
            if nid in taken:
                continue
            taken.add(nid)
        n_rev += 1
    n_new = 0
    for nid, did, q in rows:
        if q != 0:
            continue
        if flags(int(did))[0]:
            if nid in taken:
                continue
            taken.add(nid)
        n_new += 1
    return min(new, n_new), min(review, n_rev)


def time_left_today(deck_id: Optional[int] = None) -> Optional[Dict[str, Any]]:
    """How long what's still due today will take at your own pace (see
    time_left.py): everything, or one deck with its subdecks."""
    try:
        cutoff = int(mw.col.sched.day_cutoff)
        db = mw.col.db
        start_ms = (cutoff - 86400) * 1000
        tree = mw.col.sched.deck_due_tree()
        where = ""
        if deck_id is not None:
            tree = _deck_node(tree, int(deck_id))
            if tree is None:
                return None
            where = " and c.did in (%s)" % ",".join(str(int(i)) for i in mw.col.decks.deck_and_child_ids(deck_id))
        due_new, due_review = _after_burying(deck_id, int(tree.new_count), int(tree.review_count), where)
        params = _time_params(cutoff)
        today_rows = db.all("select id, cid, type, ease, time from revlog where type in (0, 1, 2) and id > ? order by id", start_ms)
        per = time_left.blend_today(params, today_rows)
        # every card in learning that comes round again today (Anki's own count
        # has only those due in the next few minutes, so cards you've just
        # started vanish from it until their next step), with the learning
        # answers each has had since it was new or last failed
        learning = [(0 if int(ctype) == 1 else 2, int(k or 0)) for ctype, k in db.all(
            "select c.type, (select count() from revlog r where r.cid = c.id and r.type in (0, 2) and r.id > "
            "coalesce((select max(id) from revlog r2 where r2.cid = c.id and r2.type = 1), 0)) "
            "from cards c where ((c.queue = 1 and c.due < ?) or (c.queue = 3 and c.due <= ?))" + where,
            cutoff, int(mw.col.sched.today))]
    except Exception as e:
        diag.error("couldn't estimate today's time", e)
        return None
    return {
        "seconds": round(time_left.estimate(params, per, due_new, due_review, learning)),
        "due": {"new": due_new, "learn": len(learning), "review": due_review,
                "total": due_new + len(learning) + due_review},
        "params": params,
        "per": per,
    }


def study_today() -> Optional[Dict[str, Any]]:
    """Today's studying (cards, time, pace, retention) and what's still due,
    with an estimate of how long it will take at your own pace (see
    time_left.py)."""
    try:
        cutoff = int(mw.col.sched.day_cutoff)
        db = mw.col.db
        start_ms = (cutoff - 86400) * 1000
        today_n = int(db.scalar("select count() from revlog where type in (0, 1, 2, 3) and id > ?", start_ms) or 0)
    except Exception:
        return None
    key = (cutoff, today_n, mw.col.mod if hasattr(mw.col, "mod") else 0)
    if _today_cache["key"] == key:
        return _today_cache["value"]
    try:
        ms = int(db.scalar("select coalesce(sum(time), 0) from revlog where type in (0, 1, 2, 3) and id > ?", start_ms) or 0)
        rev = db.first("select count(), sum(case when ease = 1 then 1 else 0 end) from revlog where type = 1 and id > ?", start_ms) or (0, 0)
        new_today = int(db.scalar("select count(distinct cid) from revlog where type = 0 and id > ?", start_ms) or 0)
        today_types = {int(t): [int(c), int(m or 0), int(f or 0)] for t, c, m, f in db.all(
            "select type, count(), sum(time), sum(case when ease = 1 then 1 else 0 end) from revlog "
            "where type in (0, 1, 2, 3) and id > ? group by type", start_ms)}

        left = time_left_today()
        if left is None:
            return None
        params, per = left["params"], left["per"]
        due_new, due_learn, due_review = left["due"]["new"], left["due"]["learn"], left["due"]["review"]
    except Exception as e:
        diag.error("couldn't read today's studying", e)
        return None
    value = {
        "cards": today_n,
        "seconds": round(ms / 1000),
        "pace": round(ms / 1000 / today_n, 1) if today_n else None,
        "retention": round(100 * (1 - (rev[1] or 0) / rev[0]), 1) if rev[0] else None,
        "newCards": new_today,
        "byType": [today_types.get(t, [0, 0, 0]) for t in (0, 1, 2, 3)],
        "due": {"new": due_new, "learn": due_learn, "review": due_review, "total": due_new + due_learn + due_review},
        "estimateSeconds": left["seconds"],
        "paces": time_left.summary(params, per),
    }
    _today_cache.update(key=key, value=value)
    return value


def widget_payload() -> Dict[str, Any]:
    _sync_with_log()
    progress = onigiri_link.read_progress()
    per = max(1, int(conf().get("reviews_per_guest", 10)))
    pending = state.data.get("pending") or {}
    best = max(pending.values()) if pending else 0
    return {
        "guests": len(state.data.get("guests", [])),
        "nextIn": max(1, per - int(best)),
        "perGuest": per,
        "pets": [{"species": sp, "name": snap.get("name"), "tummy": snap["tummy"], "love": snap["love"], "energy": snap["energy"]}
                 for sp, snap in state.pet_snapshots().items()],
        "reviews": int(state.data["today"].get("reviews", 0)),
        "focusDone": int(state.data["today"].get("focus_done", 0)),
        "stats": lifetime_stats(int(state.data["today"].get("reviews", 0))),
        "studyToday": study_today(),
        "mon": int(state.data.get("mon", 0)),
        "pet": state.pet.snapshot(),
        # the shop pets standing beside your main pet (as species)
        "companions": [pid_species for pid_species in ("cat", "puffle", "bird")
                       if pid_species != state.pet.species and state.shown(PET_FOR_SPECIES[pid_species])],
        "puffleColor": (PUFFLE_COLORS_BY_ID.get(state.data.get("puffle_color") or "blue") or PUFFLE_COLORS[0])["hex"],
        "birdColor": state.data.get("bird_color") or "grey",
        "south": conf().get("hemisphere") == "south",  # (how long the days are)
        "theme": progress.get("themeColor") or onigiri_link.DEFAULT_THEME_COLOR,
        "timer": timer_payload(),
    }


def kitchen_widget(deck_browser: Any, content: Any) -> None:
    """With Onigiri: Onigiri collects this and lists it in its layout editor, so
    users place it on their home grid (or leave it archived).
    Without Onigiri: it shows under the deck list on Anki's main screen,
    unless turned off in the config."""
    plain = not onigiri_link.find_onigiri_package()
    if plain and not conf().get("show_home_widget_without_onigiri", True):
        return
    try:
        data = _script_json(widget_payload())
    except Exception as e:
        diag.error("widget failed", e)
        return
    content.stats += (
        f'<div class="okw{" okw-plain" if plain else ""}" role="button" tabindex="0" aria-label="Open Onigiri Kitchen">'
        f'<script type="application/json" class="okw-data">{data}</script>'
        '<div class="okw-in"><canvas class="okw-scene" width="64" height="40"></canvas>'
        '<div class="okw-info"></div></div></div>'
    )


# Onigiri's layout editor shows the text before the first "." as the widget's
# name; for AnkiWeb installs the real module is just a number, so name it here.
kitchen_widget.__module__ = "Onigiri Kitchen · おにぎり食堂.widget"


# ------------------------------------------------------ main-screen injection
_web_cache: Dict[str, str] = {}


def _read_web(name: str) -> str:
    """A file from web/, read once (the main screens inline several of them on every page load)."""
    if name not in _web_cache:
        try:
            with open(os.path.join(ADDON_DIR, "web", name), encoding="utf-8") as f:
                _web_cache[name] = f.read()
        except OSError:
            return ""
    return _web_cache[name]


def on_webview_content(web_content: Any, context: Any) -> None:
    is_deck_browser = isinstance(context, DeckBrowser)
    is_overview = isinstance(context, Overview)
    is_reviewer = isinstance(context, Reviewer)
    if not (is_deck_browser or is_overview or is_reviewer):
        return
    if is_overview and _finishing is not None and not _finishing["injected"]:
        # This is the congrats page being built right now: put the confetti in it.
        _finishing["injected"] = True
        web_content.head += "<script>" + _celebration_script(_finishing["opts"], on_load=True).replace("</", "<\\/") + "</script>"
        debug_log("confetti built into the congrats page")
    c = conf()
    show_chip = bool(c.get("show_timer_chip", True)) and (
        not is_reviewer or bool(c.get("show_timer_chip_in_reviewer", True))
    )
    init = {
        "chip": show_chip,
        "widget": is_deck_browser and bool(c.get("widget_click_opens_kitchen", True)),
        "timer": timer_payload(),
        # (the deck list has the widget for this; the chip carries it while you study)
        "left": chip_left() if show_chip and (is_reviewer or is_overview) else None,
    }
    web_content.head += (
        f"<style>{_read_web('chip.css')}</style>"
        f"<script>window.OK_CHIP_INIT = {json.dumps(init)};</script>"
        f"<script>{_read_web('sound.js')}</script>"
        f"<script>{_read_web('chip.js')}</script>"
    )
    if is_deck_browser:
        web_content.head += (
            f"<style>{_read_web('widget.css')}</style>"
            f"<script>{_read_web('sun.js')}</script>"
            f"<script>{_read_web('widget.js')}</script>"
        )


def on_js_message(handled: tuple, message: str, context: Any) -> tuple:
    if not isinstance(message, str) or not message.startswith(CMD_PREFIX):
        return handled
    cmd, _, arg = message[len(CMD_PREFIX):].partition(":")
    if cmd == "open":
        open_kitchen()
        return (True, None)
    if cmd == "timer":
        return (True, handle_kitchen_cmd("timer", arg, None))
    if cmd == "collectall":
        # the home-screen widget's "Collect all": serve everyone who's waiting
        # (only from the deck list, never from a card's own page)
        if not isinstance(context, DeckBrowser):
            return handled
        result = state.serve_all()
        _eval_kitchen(f"window.OK && OK.onGuests({len(state.data['guests'])})")
        return (True, {"count": result["count"], "mon": result["mon"], "widget": widget_payload()})
    return handled


# ------------------------------------------------ 紙吹雪 deck-finished confetti
_celebrate_next = False
_finishing: Optional[Dict[str, Any]] = None  # set while the finished screen is being drawn
# Anki redraws the congrats screen a couple of times right after a review
# session ends; the celebration stays armed briefly so it survives redraws.
_celebration: Optional[Dict[str, Any]] = None  # {"opts", "until", "id"}
CELEBRATION_WINDOW = 4.0


def debug_log(msg: str) -> None:
    diag.log(msg)


def on_state_will_change(new_state: str, old_state: str) -> None:
    if _pending_notes and old_state == "review":
        QTimer.singleShot(600, _flush_notes)  # left the reviewer: nothing to interrupt any more
    # Only celebrate when the congrats screen follows a review session, not
    # when you open a deck that's already finished.
    global _celebrate_next
    _celebrate_next = old_state == "review" and new_state == "overview"
    if old_state == "review" or new_state == "overview":
        debug_log(f"state {old_state} -> {new_state} (celebrate next: {_celebrate_next})")


def _celebration_script(opts: Dict[str, Any], on_load: bool) -> str:
    call = f"OKCelebrate({json.dumps(opts, ensure_ascii=False)});"
    if on_load:
        # built into the page: wait until it has loaded and laid out
        call = (
            "(function(){function go(){setTimeout(function(){" + call + "},350);}"
            "if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',go);}else{go();}})();"
        )
    return _read_web("sound.js") + "\n" + _read_web("celebrate.js") + "\n" + call


def _celebration_opts() -> Dict[str, Any]:
    c = conf()
    try:
        deck = mw.col.decks.current()["name"].split("::")[-1]
    except Exception:
        deck = ""
    accent = None
    try:
        theme = onigiri_link.read_theme()
        if theme:
            accent = theme["light"].get("--accent-color")
    except Exception:
        pass
    return {"deck": deck, "accent": accent, "sound": bool(c.get("sound", True)), "volume": float(c.get("volume", 0.5))}


def around_finished_screen(overview: Any, _old: Any) -> Any:
    """Wraps Anki's (or Onigiri's) 'Congratulations, you finished' screen."""
    global _celebrate_next, _finishing, _celebration
    import time as _time

    celebrate = _celebrate_next
    _celebrate_next = False
    now = _time.time()
    if celebrate:
        if state.shown("tsuru"):
            # 鶴 crane perk: every finished deck brings a golden guest
            state.add_guest({"deck": None, "kind": "golden", "reviews": 0})
            state.save_soon()
        if conf().get("celebrate_deck_finish", True):
            _celebration = {"opts": _celebration_opts(), "until": now + CELEBRATION_WINDOW, "id": str(int(now * 1000))}
    active = _celebration is not None and now <= _celebration["until"]
    if _celebration is not None and not active:
        _celebration = None
    debug_log(f"finished screen shown (after reviewing: {celebrate}, celebration armed: {active})")
    if active:
        opts = dict(_celebration["opts"], id=_celebration["id"])
        _finishing = {"opts": opts, "injected": False}
    try:
        return _old(overview)
    finally:
        pending, _finishing = _finishing, None
        if pending and not pending["injected"]:
            # The page wasn't built through stdHtml (e.g. plain Anki's own
            # congrats page), so send the script once it has loaded.
            try:
                overview.web.eval(_celebration_script(pending["opts"], on_load=False))
                debug_log("confetti sent to the page after it loaded (fallback)")
            except Exception as e:
                debug_log(f"confetti failed: {e!r}")


def _install_celebration() -> None:
    from anki.hooks import wrap

    if hasattr(Overview, "_show_finished_screen"):
        # "around" keeps Anki's (or Onigiri's) finished screen as-is and adds confetti on top.
        Overview._show_finished_screen = wrap(Overview._show_finished_screen, around_finished_screen, "around")
        debug_log("celebration hook installed")
    else:
        debug_log("Overview._show_finished_screen not found: no confetti hook")


# ------------------------------------------------------------- the menu
# Extra mon for rarer Onigiri specials, matching kitchen.js (RARITY bonus and
# how often each is ordered), for guests served in bulk or at day's end.
RARITY_BONUS = {"common": 0, "uncommon": 1, "rare": 2, "epic": 4, "legendary": 6}
# Golden guests tip this much more for today's special once you've finished it
# in Onigiri (kitchen.js TODAY_DONE_BONUS).
TODAY_DONE_BONUS = 3
RARITY_WEIGHT = {"common": 1, "uncommon": 0.8, "rare": 0.6, "epic": 0.45, "legendary": 0.3}
_specials_cache: Dict[str, Any] = {"at": 0.0, "value": None}


def cached_specials() -> Dict[str, Any]:
    import time as _time

    if _specials_cache["value"] is None or _time.time() - _specials_cache["at"] > 60:
        try:
            _specials_cache["value"] = onigiri_link.read_specials()
        except Exception:
            _specials_cache["value"] = {"found": False, "book": [], "today": None}
        _specials_cache["at"] = _time.time()
    return _specials_cache["value"]


def menu_bonus(guest: Dict[str, Any]) -> int:
    import random as _random

    sp = cached_specials()
    kind = guest.get("kind")
    if kind == "leech":
        return 0  # sour plums order a plum onigiri
    if kind == "golden":
        today = sp.get("today")
        if not today:
            return 0
        return RARITY_BONUS.get(today.get("rarity", ""), 0) + (TODAY_DONE_BONUS if today.get("done") else 0)
    book = sp.get("book") or []
    if not book or _random.random() >= 0.75:
        return 0  # a house onigiri
    weights = [RARITY_WEIGHT.get(d.get("rarity"), 1) for d in book]
    dish = _random.choices(book, weights=weights)[0]
    return RARITY_BONUS.get(dish.get("rarity"), 0)


# --------------------------------------------------------------------- setup
def on_profile_open() -> None:
    onigiri_link.hide_progress_popups(lambda: bool(conf().get("onigiri_progress_popups", False)))
    _stats_cache["key"] = None  # (another profile's reviews)
    state.load()
    state.menu_bonus = menu_bonus
    state.kitchen_open = lambda: _dialog is not None
    try:
        diag.log(f"Onigiri Kitchen {VERSION}; Onigiri: {onigiri_link.health()}")  # (so a bug report shows what could be read)
    except Exception:
        pass


def on_profile_close() -> None:
    del _pending_notes[:]  # a waiting pop-up must not turn up in the next profile
    if _dialog is not None:
        _dialog._force_close = True
        _dialog.close()
    pomo.reset()
    state.save()


def toggle_focus_timer() -> None:
    """Start, pause or resume, like the kitchen's own button (F): pressing it
    again never restarts a session that's under way."""
    snap = pomo.snapshot()
    what = "休憩 Break" if pomo.phase == "break" else "集中 Focus"
    if pomo.phase == "idle":
        pomo.start_focus()
        tooltip("集中 Focus started", period=1500)
    elif snap["paused"]:
        pomo.resume()
        tooltip(f"{what} resumed", period=1500)
    else:
        pomo.pause()
        tooltip(f"{what} paused", period=1500)


def _add_menu() -> None:
    for label, key, run in (
        ("Onigiri Kitchen", "shortcut", lambda: open_kitchen()),
        ("Onigiri Kitchen: Start or Pause Focus Timer", "focus_shortcut", toggle_focus_timer),
    ):
        action = QAction(label, mw)
        shortcut = str(conf().get(key) or "").strip()
        if shortcut:
            action.setShortcut(QKeySequence(shortcut))
        action.triggered.connect(lambda *_, run=run: run())
        mw.form.menuTools.addAction(action)


def setup() -> None:
    mw.addonManager.setWebExports(__name__, r"web/.*\.(css|js|html|png|svg)")
    gui_hooks.profile_did_open.append(on_profile_open)
    gui_hooks.profile_will_close.append(on_profile_close)
    gui_hooks.reviewer_did_answer_card.append(on_answer)
    gui_hooks.webview_will_set_content.append(on_webview_content)
    gui_hooks.webview_did_receive_js_message.append(on_js_message)
    gui_hooks.main_window_did_init.append(_add_menu)
    for name in ("sync_did_finish",):
        if hasattr(gui_hooks, name):
            getattr(gui_hooks, name).append(on_sync_finished)
    # Working in the editor, the browser or Add counts as studying for the focus timer's idle pause.
    for name in ("editor_did_load_note", "editor_did_fire_typing_timer", "browser_did_change_row", "add_cards_did_add_note"):
        if hasattr(gui_hooks, name):
            getattr(gui_hooks, name).append(lambda *a, **k: pomo.touch())
    gui_hooks.state_will_change.append(on_state_will_change)
    if hasattr(gui_hooks, "state_did_undo"):
        gui_hooks.state_did_undo.append(on_undo)
    # Seeing a question/answer counts as activity for the focus timer's idle pause.
    gui_hooks.reviewer_did_show_question.append(lambda card: pomo.touch())
    gui_hooks.reviewer_did_show_answer.append(lambda card: pomo.touch())
    # After all add-ons (including Onigiri) have set up their own congrats page.
    gui_hooks.main_window_did_init.append(_install_celebration)
    # Must be registered at load time so Onigiri can pick it up.
    gui_hooks.deck_browser_will_render_content.append(kitchen_widget)
