"""Persistent kitchen state: mon (coins), decor, and the guest queue.

Stored per Anki profile in this add-on's own user_files folder, which Anki
keeps when the add-on is updated.
"""

from __future__ import annotations

import copy
import datetime
import json
import os
import random
import re
import shutil
import time
import uuid
from typing import Any, Dict, List, Optional

from aqt import mw
from aqt.qt import QTimer

from . import diag, savefile
from . import pet as petmod

# There's no cap on waiting guests: people can study in one big batch and
# catch up later. Guests last for the Anki day; at rollover anyone still
# waiting takes their food to go and leaves their tip, so nothing is lost.
MAX_LEECH_GUESTS_PER_DAY = 3

# Decor you can buy with mon. `level` is the Onigiri restaurant level needed.
CATALOG: List[Dict[str, Any]] = [
    {"id": "bonsai", "name": "Bonsai", "jp": "盆栽", "level": 0, "price": 15,
     "desc": "A patient little pine. Grows taller and fuller for most of a year, with a new tuft every few weeks."},
    {"id": "furin", "name": "Wind chime", "jp": "風鈴", "level": 2, "price": 25,
     "desc": "Glass fūrin by the window. Tap it, or let the breeze ring it."},
    {"id": "kakejiku", "name": "Hanging scroll", "jp": "掛け軸", "level": 4, "price": 35,
     "desc": "Calligraphy of 継続 (keizoku), meaning 'keep going'."},
    {"id": "maneki", "name": "Maneki-neko", "jp": "招き猫", "level": 6, "price": 50,
     "desc": "The beckoning cat. Every guest tips +1 mon."},
    {"id": "daruma", "name": "Daruma", "jp": "達磨", "level": 8, "price": 45,
     "desc": "Paints one eye after your first focus session today, both after four: a wish granted, +30 mon."},
    {"id": "kingyo", "name": "Goldfish bowl", "jp": "金魚鉢", "level": 10, "price": 60,
     "desc": "Two goldfish. Tap to feed them."},
    {"id": "sakura", "name": "Sakura branch", "jp": "桜の枝", "level": 12, "price": 70,
     "desc": "A blossoming branch by the door. Petals drift through the shop."},
    {"id": "radio", "name": "Radio", "jp": "ラジオ", "level": 15, "price": 80,
     "desc": "Plays a soft, endless koto melody while it's switched on."},
    {"id": "matsuri", "name": "Festival lanterns", "jp": "祭り提灯", "level": 18, "price": 90,
     "desc": "A second string of lanterns, festival style."},
    {"id": "tanuki", "name": "Tanuki statue", "jp": "信楽狸", "level": 20, "price": 120,
     "desc": "A Shigaraki tanuki for good fortune. Golden guests tip double."},
    # "puffle": only sold once you have a puffle (part of the puffle extras).
    {"id": "poster", "name": "Retro poster", "jp": "ポスター", "level": 3, "price": 60,
     "desc": "An old Shōwa-era poster for onigiri, by the door."},
    {"id": "denshoku", "name": "Fairy lights", "jp": "電飾", "level": 5, "price": 75,
     "desc": "A string of little bulbs along the wall. They twinkle after dark; tap to change their colours."},
    {"id": "shida", "name": "Potted fern", "jp": "シダ", "level": 7, "price": 55,
     "desc": "A leafy fern at the end of the counter."},
    {"id": "coffee", "name": "Coffee machine", "jp": "珈琲機", "level": 9, "price": 85,
     "desc": "A little espresso machine by the chef. Tap for a fresh cup."},
    {"id": "cakestand", "name": "Cake stand", "jp": "ケーキスタンド", "level": 11, "price": 95,
     "desc": "A glass dome over today's cake, at the end of the counter."},
    {"id": "aiseki", "name": "Shared table", "jp": "相席", "level": 10, "price": 1500,
     "desc": "The third table grows longer: one more seat, so one more guest can eat at a time."},
    {"id": "kamakura", "name": "Igloo lamp", "jp": "かまくら", "level": 0, "price": 40, "puffle": True,
     "desc": "A little kamakura snow hut for the counter, igloo style. A candle glows inside after dark."},
]
# The three starter pets are also sold as companions, so everyone can have
# all three. The one matching your starter isn't sold (you already have it).
PETS: List[Dict[str, Any]] = [
    {"id": "mike", "kind": "pet", "species": "cat", "name": "Calico cat", "jp": "三毛猫", "level": 0, "price": 1000,
     "desc": "A calico who loves a sunny spot and a nap.",
     "perk": "An extra treat is saved for your pet with every guest you serve."},
    {"id": "puffle", "kind": "pet", "species": "puffle", "name": "Puffle", "jp": "パフル", "level": 0, "price": 1000,
     "desc": "A round, fluffy puffle that bounces around the shop. Comes in the colour of your choice.",
     "perk": "Your pet's energy never drops below 40."},
    {"id": "buncho", "kind": "pet", "species": "bird", "name": "Java sparrow", "jp": "文鳥", "level": 0, "price": 1000,
     "desc": "A buncho with a big pink beak who flies about and sings. Comes in the colour of your choice.",
     "perk": "Your pet's tummy never drops below 40."},
]
PET_FOR_SPECIES = {p["species"]: p["id"] for p in PETS}
SPECIES_ORDER = ("cat", "puffle", "bird")

# Puffle colours. The first one is free (picked with the puffle); more cost
# PUFFLE_COLOR_PRICE each and can be swapped any time once owned.
PUFFLE_COLOR_PRICE = 250
PUFFLE_COLORS: List[Dict[str, Any]] = [
    {"id": "blue", "name": "Blue", "jp": "青", "hex": "#3d7fd6", "starter": True},
    {"id": "red", "name": "Red", "jp": "赤", "hex": "#d8403a", "starter": True},
    {"id": "pink", "name": "Pink", "jp": "桃", "hex": "#f28dbb", "starter": True},
    {"id": "black", "name": "Black", "jp": "黒", "hex": "#34343c", "starter": True},
    {"id": "green", "name": "Green", "jp": "緑", "hex": "#4fb04a", "starter": True},
    {"id": "purple", "name": "Purple", "jp": "紫", "hex": "#9a5bc8", "starter": True},
    {"id": "yellow", "name": "Yellow", "jp": "黄", "hex": "#f6de3c", "starter": True},
    {"id": "white", "name": "White", "jp": "白", "hex": "#eef2f6", "starter": True},
    {"id": "orange", "name": "Orange", "jp": "橙", "hex": "#f08a2e", "starter": True},
    {"id": "brown", "name": "Brown", "jp": "茶", "hex": "#8a5a34", "starter": True},
    {"id": "gold", "name": "Gold", "jp": "金", "hex": "#dbaa2a", "starter": False},
    {"id": "rainbow", "name": "Rainbow", "jp": "虹", "hex": "#e0508a", "starter": False},
]
PUFFLE_COLORS_BY_ID = {c["id"]: c for c in PUFFLE_COLORS}

# Java sparrow (文鳥) colours, after the real buncho varieties. Same deal as
# the puffle: the first is free, more cost PUFFLE_COLOR_PRICE each.
BIRD_COLORS: List[Dict[str, Any]] = [
    {"id": "grey", "name": "Grey", "jp": "並", "hex": "#8f949f", "starter": True},
    {"id": "white", "name": "White", "jp": "白", "hex": "#f4f1ea", "starter": True},
    {"id": "sakura", "name": "Sakura", "jp": "桜", "hex": "#c9c3bd", "starter": True},
    {"id": "cinnamon", "name": "Cinnamon", "jp": "シナモン", "hex": "#c9a58a", "starter": True},
    {"id": "silver", "name": "Silver", "jp": "シルバー", "hex": "#b8bfcc", "starter": False},
    {"id": "cream", "name": "Cream", "jp": "クリーム", "hex": "#eadcc4", "starter": False},
]
BIRD_COLORS_BY_ID = {c["id"]: c for c in BIRD_COLORS}

# kind -> (colours by id, owned key, current key, shop pet id, default, noun)
COLOR_KINDS = {
    "puffle": (PUFFLE_COLORS_BY_ID, "puffle_colors", "puffle_color", "puffle", "blue", "puffle"),
    "bird": (BIRD_COLORS_BY_ID, "bird_colors", "bird_color", "buncho", "grey", "Java sparrow"),
}
# Animal companions: big milestone purchases that live in the restaurant.
# A review earns about 0.35 mon on average (a ~3-mon guest per 10 reviews,
# plus golden/sour-plum guests), so prices are set so the rabbit takes about
# 4k reviews and the whole set (37,000 mon) takes about 3 months at 1,200
# reviews a day, and under a year at 300 a day.
# Each has a small perk (applied in tip_for / focus_completed / roll_day /
# pet love floor, and the golden guest per finished deck in main.py).
ANIMALS: List[Dict[str, Any]] = [
    {"id": "usagi", "kind": "animal", "name": "Rabbit", "jp": "兎", "level": 0, "price": 1500,
     "desc": "A fluffy white rabbit who hops about the tatami.",
     "perk": "+5 mon for every finished focus session (she pounds celebration mochi)."},
    {"id": "kuro", "kind": "animal", "name": "Black cat", "jp": "黒猫", "level": 3, "price": 2500,
     "desc": "Your pet's best friend. They nap together.",
     "perk": "Your pet's love never drops below 40."},
    {"id": "shiba", "kind": "animal", "name": "Shiba", "jp": "柴犬", "level": 5, "price": 4000,
     "desc": "A cheerful shiba inu who greets everyone at the door.",
     "perk": "+1 tip from every guest."},
    {"id": "kitsune", "kind": "animal", "name": "Fox", "jp": "狐", "level": 10, "price": 6000,
     "desc": "A clever kitsune with a snow-tipped tail.",
     "perk": "Sour-plum (leech) guests tip double."},
    {"id": "tanuki_friend", "kind": "animal", "name": "Tanuki", "jp": "狸", "level": 15, "price": 9000,
     "desc": "A round, mischievous tanuki who drums on its belly.",
     "perk": "End-of-day takeout tips are doubled."},
    {"id": "tsuru", "kind": "animal", "name": "Crane", "jp": "鶴", "level": 20, "price": 14000,
     "desc": "An elegant red-crowned crane, a symbol of luck and long life.",
     "perk": "Every deck you finish brings a golden guest."},
]
# The 達磨 daruma (decor) gets its second eye after this many focus sessions
# in a day, and grants the wish: a one-time bonus (about 2.5 golden guests' worth).
DARUMA_SESSIONS = 4
DARUMA_BONUS = 30

# Earned (not bought) by collecting Onigiri Daily Specials in its Specials Book.
REWARDS: List[Dict[str, Any]] = [
    {"id": "shinagaki", "kind": "reward", "name": "Specials board", "jp": "品書き", "level": 0, "price": 0,
     "need": {"total": 10}, "desc": "A wooden board by the door listing how many specials you've collected."},
    {"id": "kin_hachimaki", "kind": "reward", "name": "Golden headband", "jp": "金の鉢巻", "level": 0, "price": 0,
     "need": {"total": 25}, "desc": "The chef ties on a golden hachimaki."},
    {"id": "kin_gaku", "kind": "reward", "name": "Golden frame", "jp": "金の額", "level": 0, "price": 0,
     "need": {"epic": 1}, "desc": "Your first Epic special, framed in gold on the wall."},
    {"id": "densetsu_bocho", "kind": "reward", "name": "Legendary knife", "jp": "伝説の包丁", "level": 0, "price": 0,
     "need": {"legendary": 1}, "desc": "A gleaming knife on display, for your first Legendary special."},
]
REWARDS_BY_ID = {r["id"]: r for r in REWARDS}


def earned_rewards(book: List[Dict[str, Any]]) -> List[str]:
    total = len(book)
    count = {}
    for d in book:
        count[d.get("rarity")] = count.get(d.get("rarity"), 0) + 1
    out = []
    for r in REWARDS:
        need = r["need"]
        if all((total if k == "total" else count.get(k, 0)) >= v for k, v in need.items()):
            out.append(r["id"])
    return out


# Room styles (内装): walls, floor and tables you can mix and match. Each one
# matches some of Onigiri's restaurants: if you own one of those in Onigiri,
# the style is free here; otherwise it can be bought with mon to get it sooner.
# The kitchen follows the restaurant you have equipped in Onigiri unless you
# pick a part yourself. 食堂 is the original look, free for everyone.
ROOM_STYLES: List[Dict[str, Any]] = [
    {"id": "washoku", "from": "Free for everyone", "name": "Japanese diner", "jp": "食堂", "price": 0,
     "onigiri": ["default", "restaurant_evo_i", "restaurant_evo_ii", "restaurant_evo_iii", "restaurant_evo_iv", "prev_onigiri_heaven"],
     "desc": "Wooden walls, an earth floor and tatami. Where it all began."},
    {"id": "chaya", "from": "Focus Dango, Motivated Mochi or Matcha Delights", "name": "Tea house", "jp": "茶屋", "price": 600,
     "onigiri": ["focus_dango", "motivated_mochi", "macha_delights"],
     "desc": "Shoji walls, a stone floor and low dark tables."},
    {"id": "kissa", "from": "Coffee & Co. or Santa's Coffee", "name": "Café", "jp": "喫茶", "price": 800,
     "onigiri": ["coffee_co", "santas_coffee"],
     "desc": "Brick and cream walls, herringbone planks and round café tables."},
    {"id": "patisserie", "from": "Macaron Maison or Bakery Heaven", "name": "Pâtisserie", "jp": "洋菓子店", "price": 900,
     "onigiri": ["macaron_maison", "bakery_heaven"],
     "desc": "Pastel striped wallpaper, checker tiles and marble tables."},
    {"id": "boba", "from": "Awesome Boba or Shiny Awesome Boba", "name": "Boba bar", "jp": "タピオカ", "price": 1000,
     "onigiri": ["awesome_boba", "awesome_shiny_boba"],
     "desc": "Candy-pastel walls, a terrazzo floor and bright tables."},
    {"id": "ichiba", "from": "Grocery Store", "name": "Market", "jp": "市場", "price": 800,
     "onigiri": ["grocery_store"],
     "desc": "Crate shelves on the walls, a concrete floor and wooden trestles."},
    {"id": "shunsetsu", "from": "Lunar New Year Feast", "name": "New Year festival", "jp": "春節", "price": 1200,
     "onigiri": ["lunar_new_year"],
     "desc": "Red and gold walls and red lacquer tables."},
    {"id": "teien", "from": "Garden Palace or Legendary Restaurant", "name": "Garden palace", "jp": "庭園", "price": 2500,
     "onigiri": ["restaurant_evo_garden", "restaurant_evo_legendary"],
     "desc": "Green lattice walls and a stepping-stone floor."},
    {"id": "tenku", "from": "Heaven or Paradise Restaurant", "name": "Sky hall", "jp": "天空", "price": 3500,
     "onigiri": ["restaurant_evo_heaven", "restaurant_evo_paradise"],
     "desc": "Cloud-white walls with gold trim and a pale marble floor."},
    {"id": "uchu", "from": "Astronigiri", "name": "Space station", "jp": "宇宙", "price": 5000,
     "onigiri": ["astronigiri"],
     "desc": "Steel panels with portholes and a grid floor."},
]
ROOM_STYLES_BY_ID = {r["id"]: r for r in ROOM_STYLES}
STYLE_FOR_RESTAURANT = {rid: r["id"] for r in ROOM_STYLES for rid in r["onigiri"]}
ROOM_PARTS = ("walls", "floor", "tables")


def style_for_restaurant(restaurant_id: str) -> str:
    """The room style that matches an Onigiri restaurant (食堂 for one we don't know)."""
    return STYLE_FOR_RESTAURANT.get(str(restaurant_id or ""), "washoku")


# Chef outfits (衣装): worn one at a time. One that goes with an Onigiri
# restaurant is free when you own that restaurant, like the room styles.
OUTFITS: List[Dict[str, Any]] = [
    {"id": "hachimaki", "name": "Hachimaki", "jp": "鉢巻", "price": 0, "onigiri": [],
     "desc": "The classic headband with a red rising sun (golden once you've earned it)."},
    {"id": "itamae", "from": "a Restaurant evolution", "name": "Sushi chef's cap", "jp": "板前", "price": 300,
     "onigiri": ["restaurant_evo_i", "restaurant_evo_ii", "restaurant_evo_iii", "restaurant_evo_iv", "restaurant_evo_legendary"],
     "desc": "A crisp white itamae cap, for a counter-side master."},
    {"id": "barista", "from": "Coffee & Co.", "name": "Barista", "jp": "バリスタ", "price": 400, "onigiri": ["coffee_co"],
     "desc": "A flat cap and a brown apron."},
    {"id": "toque", "from": "Bakery Heaven", "name": "Baker's toque", "jp": "コック帽", "price": 400, "onigiri": ["bakery_heaven"],
     "desc": "A tall white chef's hat, dusted with flour."},
    {"id": "beret", "from": "Macaron Maison", "name": "Beret", "jp": "ベレー帽", "price": 350, "onigiri": ["macaron_maison"],
     "desc": "A soft red beret, très chic."},
    {"id": "bandana", "from": "Grocery Store", "name": "Bandana", "jp": "バンダナ", "price": 300, "onigiri": ["grocery_store"],
     "desc": "A green market bandana, knotted at the back."},
    {"id": "santa", "from": "Santa's Coffee", "name": "Santa hat", "jp": "サンタ帽", "price": 400, "onigiri": ["santas_coffee"],
     "desc": "Red and white, with a bobble that bounces."},
    {"id": "happi", "from": "Lunar New Year", "name": "Happi coat", "jp": "法被", "price": 500, "onigiri": ["lunar_new_year"],
     "desc": "A festival coat and a twisted headband."},
    {"id": "muffler", "name": "Winter scarf", "jp": "マフラー", "price": 400, "onigiri": [],
     "desc": "A striped scarf and fluffy earmuffs."},
    {"id": "ryoricho", "name": "Head chef's hat", "jp": "料理長", "price": 1200, "onigiri": [],
     "desc": "A tall hat trimmed in gold, for a chef at the top of their game."},
    {"id": "uchufuku", "from": "Astronigiri", "name": "Astronaut helmet", "jp": "宇宙服", "price": 2000, "onigiri": ["astronigiri"],
     "desc": "A round glass helmet. Cooking in zero gravity is harder than it looks."},
]
OUTFITS_BY_ID = {o["id"]: o for o in OUTFITS}

# Colour tints (色): recolour the walls, floor or tables of any style (its light
# and shade stay), or colour the seat cushions. Buying a tint unlocks it for
# every part. Cushions can also use your Onigiri colour, for free.
TINT_PRICE = 150
TINTS: List[Dict[str, Any]] = [
    {"id": "sakura", "name": "Sakura", "jp": "桜", "hex": "#e98aa8"},
    {"id": "beni", "name": "Crimson", "jp": "紅", "hex": "#c8412f"},
    {"id": "yuzu", "name": "Yuzu", "jp": "柚子", "hex": "#e8c23a"},
    {"id": "matcha", "name": "Matcha", "jp": "抹茶", "hex": "#7aa84f"},
    {"id": "sora", "name": "Sky", "jp": "空", "hex": "#5b9bd5"},
    {"id": "fuji", "name": "Wisteria", "jp": "藤", "hex": "#9a7ac8"},
    {"id": "kinari", "name": "Cream", "jp": "生成", "hex": "#e8dcc0"},
    {"id": "sumi", "name": "Charcoal", "jp": "墨", "hex": "#3f3f46"},
]
TINTS_BY_ID = {t["id"]: t for t in TINTS}
TINT_PARTS = ("walls", "floor", "tables", "cushions")

CATALOG += PETS + ANIMALS + REWARDS
CATALOG_BY_ID = {item["id"]: item for item in CATALOG}


def anki_today() -> str:
    try:
        cutoff = mw.col.sched.day_cutoff
        # (half a day before the rollover is always inside the day, even on a clock-change day)
        return datetime.date.fromtimestamp(cutoff - 43200).isoformat()
    except Exception:
        return datetime.date.today().isoformat()


# Bumped when the save's shape changes. 2: today's reviews and the guests-in-
# progress are counted by deck id (not name), and unpaid guests are kept.
SAVE_VERSION = 2


petmod.today_fn = anki_today


def _defaults() -> Dict[str, Any]:
    return {
        "version": SAVE_VERSION,
        "mon": 0,
        "owned": [],
        "hidden": [],
        "pending": {},  # deck id -> reviews not yet turned into a guest
        "guests": [],  # queue of guests waiting outside
        "serving": [],  # guests seated in the kitchen who haven't paid yet (put back if the window closes)
        "credited": {},  # date -> reviews already turned into guests, so reviews synced in later still count
        "takeout": {"count": 0, "mon": 0},  # overflow while the queue was full
        "served_total": 0,
        "served_by_deck": {},
        "onigiri_made": 0,
        "fish_fed": 0,
        "first_seen": anki_today(),
        "tutorial_done": False,
        "puffle_colors": [],  # owned puffle colours
        "puffle_color": "",
        "bird_colors": [],  # owned Java sparrow colours
        "bird_color": "",
        "room_styles": [],  # room styles bought with mon (ones owned in Onigiri are free and aren't listed)
        "room": {"walls": "", "floor": "", "tables": ""},  # "" follows your Onigiri restaurant
        "tints": [],  # colour tints bought with mon
        "room_tint": {"walls": "", "floor": "", "tables": "", "cushions": ""},  # "" is the style's own; cushions may be "onigiri"
        "outfits": [],  # chef outfits bought with mon
        "outfit": "",  # "" is the hachimaki
        "today": {"date": "", "reviews": 0, "focus_done": 0, "leech_guests": 0},
        "pet": petmod.defaults(),
        # for the 統計 Stats window, recorded from this version on
        "log": {
            "since": anki_today(),
            "focus": [],  # [end time, seconds studied, cards, how]: f full, g card goal, x ended early, e endless
            "breaks": [],  # [end time, seconds, long 0/1, skipped 0/1]
            "idle": 0,
            "resets": 0,
            "mon_earned": 0,
            "mon_spent": 0,
            "mon_by": {},  # where mon came from: tips, takeout, daruma, rabbit, gifts, keepsakes
            "guests_by_kind": {},
            "days": {},  # date -> {guests, mon, spent}
        },
    }


def _coerce(stored: Dict[str, Any], defaults: Dict[str, Any]) -> Dict[str, Any]:
    """Keep what a save says only where it has the right kind of value, so a
    hand-edited or damaged file can't break the kitchen later (a mon of "5",
    a guests list that is a number). Unknown keys are kept as they are."""
    out: Dict[str, Any] = {}
    for key, value in stored.items():
        if key not in defaults:
            out[key] = value
            continue
        default = defaults[key]
        if isinstance(default, bool):
            out[key] = bool(value) if isinstance(value, (bool, int)) else default
        elif isinstance(default, (int, float)):
            try:
                if isinstance(value, bool) or value is None:
                    raise ValueError
                out[key] = type(default)(value)
            except (TypeError, ValueError, OverflowError):
                out[key] = default
        elif isinstance(default, dict):
            if isinstance(value, dict):
                merged = copy.deepcopy(default)
                merged.update(value)
                out[key] = merged
            else:
                out[key] = copy.deepcopy(default)
        elif isinstance(default, list):
            out[key] = value if isinstance(value, list) else []
        elif isinstance(default, str):
            out[key] = value if isinstance(value, str) else default
        else:
            out[key] = value
    return out


class KitchenState:
    def __init__(self, addon_dir: str) -> None:
        self.addon_dir = addon_dir
        self.data: Dict[str, Any] = _defaults()
        self.path: Optional[str] = None
        self.protect = False  # a save that couldn't be read is never written over
        self.pet = petmod.Pet(self.data["pet"])
        self.extra: Dict[str, "petmod.Pet"] = {}  # the other pets you've adopted, by species
        self._save_timer: Optional[QTimer] = None
        # Extra tip for what a guest orders (rarer Onigiri specials pay more);
        # set by main.py, used when guests are served in bulk or take out.
        self.menu_bonus: Optional[Any] = None
        self.kitchen_open: Any = lambda: False  # (set by main.py)

    # ------------------------------------------------------------------ io
    def load(self) -> None:
        folder = os.path.join(self.addon_dir, "user_files")
        os.makedirs(folder, exist_ok=True)
        self.path = os.path.join(folder, f"kitchen_{self.profile_key(folder)}.json")

        data = _defaults()
        self.protect = False
        status, stored = savefile.read(self.path)
        if status == "corrupt":
            # not a kitchen save: keep it aside, and carry on from the newest backup (or fresh)
            kept = savefile.set_aside(self.path)
            diag.log(f"save file was damaged, kept as {os.path.basename(kept)}")
            found = savefile.newest_good_backup(self.path)
            if found:
                diag.log(f"restored from {os.path.basename(found[0])}")
                status, stored = "ok", found[1]
        elif status == "unreadable":
            # locked or unreachable right now: say nothing about what's in it, and don't overwrite it
            self.protect = True
            diag.log("save file couldn't be opened; not saving this session so it isn't overwritten")
            try:
                from aqt.utils import tooltip

                tooltip("Onigiri Kitchen couldn't open its save file, so it won't save this session. Your progress is untouched.", period=6000)
            except Exception:
                pass
        if status == "ok" and isinstance(stored, dict):
            if isinstance(stored.get("pet"), dict) and "species" not in stored["pet"]:
                # Saves from before the starter choice already have Tama.
                stored["pet"]["species"] = "cat"
            if int(stored.get("version") or 1) < 2 and isinstance(stored.get("today"), dict):
                # Version 1 counted a day's reviews by deck name: start counting by deck id
                # from here, without counting what was already seen again.
                stored["today"].pop("by_deck", None)
                stored["pending"] = {}
            data.update(_coerce(stored, data))
            data["version"] = SAVE_VERSION
        self.data = data
        self.pet = petmod.Pet(self.data["pet"])
        # (colour lists from older or hand-edited saves: keep only colours that exist)
        for _kind, (by_id, owned_key, current_key, _pid, _default, _noun) in COLOR_KINDS.items():
            owned = [c for c in (self.data.get(owned_key) or []) if c in by_id]
            self.data[owned_key] = owned
            if self.data.get(current_key) not in owned:
                self.data[current_key] = owned[0] if owned else ""
        # (room styles and outfits from older or hand-edited saves: keep only real ones)
        self.data["room_styles"] = [r for r in self.data.get("room_styles") or [] if r in ROOM_STYLES_BY_ID and r != "washoku"]
        room = self.data.get("room") if isinstance(self.data.get("room"), dict) else {}
        self.data["room"] = {p: room.get(p) if room.get(p) in ROOM_STYLES_BY_ID else "" for p in ROOM_PARTS}
        self.data["tints"] = [t for t in self.data.get("tints") or [] if t in TINTS_BY_ID]
        tint = self.data.get("room_tint") if isinstance(self.data.get("room_tint"), dict) else {}
        self.data["room_tint"] = {p: tint.get(p) if tint.get(p) in TINTS_BY_ID or (p == "cushions" and tint.get(p) == "onigiri") else "" for p in TINT_PARTS}
        self.data["outfits"] = [o for o in self.data.get("outfits") or [] if o in OUTFITS_BY_ID]
        if self.data.get("outfit") not in OUTFITS_BY_ID:
            self.data["outfit"] = ""
        if not isinstance(self.data.get("pets_extra"), dict):
            self.data["pets_extra"] = {}
        self.sync_pets()
        self.apply_companion_perks()
        self.roll_day()

    @staticmethod
    def profile_key(folder: str) -> str:
        """What this profile's save file is called. A short id kept in the profile's
        own collection settings, so renaming the profile (or two profiles whose names
        only differ in punctuation) never swaps or loses a kitchen; falls back to the
        profile's name, and an older name-based save is moved to the id."""
        try:
            name = mw.pm.name or "default"
        except Exception:
            name = "default"
        legacy = re.sub(r"[^\w\-]+", "_", name)
        try:
            key = mw.col.get_config("onigiri_kitchen_id", None)
            if not (isinstance(key, str) and re.fullmatch(r"[0-9a-f]{12}", key)):
                key = uuid.uuid4().hex[:12]
                mw.col.set_config("onigiri_kitchen_id", key)
                old = os.path.join(folder, f"kitchen_{legacy}.json")
                if os.path.exists(old):
                    shutil.copy2(old, os.path.join(folder, f"kitchen_{key}.json"))  # (the old file stays as a backup)
            return key
        except Exception:
            return legacy

    def save(self) -> None:
        if not self.path or self.protect:
            return
        tmp = self.path + ".tmp"
        try:
            savefile.rotate_backup(self.path)  # (the save as of the last session, once a day)
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(self.data, f, ensure_ascii=False, indent=1)
            os.replace(tmp, self.path)
        except Exception as e:
            diag.error("could not save", e)

    def save_soon(self) -> None:
        """Debounced save so reviewing quickly doesn't write on every card."""
        if self._save_timer is None:
            self._save_timer = QTimer(mw)
            self._save_timer.setSingleShot(True)
            self._save_timer.timeout.connect(self.save)
        self._save_timer.start(1500)

    # --------------------------------------------------------------- daily
    def roll_day(self) -> None:
        today = anki_today()
        if self.data["today"].get("date") == today:
            return
        # Yesterday's guests go home with takeout, tips still count (so do any
        # who were seated but hadn't paid yet).
        # A meal lasts well under a minute: anyone seated for longer is from a window
        # that closed. (Someone still eating as the day turns over pays for themselves. So does
        # everyone in an open kitchen: they wait at the table while you're out for a walk.)
        seated = self.data.get("serving") or []
        stale = [] if self.kitchen_open() else [g for g in seated if time.time() - float(g.get("claimed", 0)) > 300]
        leftover = stale + (self.data.get("guests") or [])
        prev = self.data["today"].get("date")
        if prev:
            self.data.setdefault("credited", {})[prev] = int(self.data["today"].get("reviews", 0))
            for old in sorted(self.data["credited"])[:-14]:
                del self.data["credited"][old]
        if leftover and self.data["today"].get("date"):
            tips = sum(self.tip_for(g) for g in leftover)
            if self.shown("tanuki_friend"):
                tips *= 2
            self.earn(tips, "takeout")
            self.data["takeout"]["count"] += len(leftover)
            self.data["takeout"]["mon"] += tips
        self.data["guests"] = []
        self.data["serving"] = [g for g in seated if g not in stale]
        self.data["pending"] = {}
        self.data["today"] = {"date": today, "reviews": 0, "focus_done": 0, "leech_guests": 0, "by_deck": {}}
        self.save_soon()

    # -------------------------------------------------------------- guests
    def add_guest(self, guest: Dict[str, Any]) -> bool:
        """Queue a guest (no limit; they last until Anki's day rolls over)."""
        guests = self.data["guests"]
        guest.setdefault("ts", int(time.time()))
        if guest.get("kind") == "golden":
            guests.insert(0, guest)
        else:
            guests.append(guest)
        return True

    def add_outside_guests(self, count: int) -> None:
        """Guests brought by time spent studying outside Anki (no deck, no cards)."""
        self.roll_day()
        for _ in range(max(0, int(count))):
            # (each gets a look of its own, since there's no deck to take one from)
            self.add_guest({"deck": None, "kind": "regular", "reviews": 0, "from": "focus", "look": random.randrange(1 << 30)})
        self.save_soon()

    def add_review(self, deck: str, leech_success: bool, reviews_per_guest: int,
                   db_counts: Optional[Dict[str, int]] = None, deck_id: Any = None,
                   names: Optional[Dict[str, str]] = None) -> bool:
        """A card was just answered. Anki's review log (`db_counts`, today's
        reviews per deck) is the source of truth for counting; this only adds
        what the log can't tell us (leech guests). Returns True if a guest arrived."""
        self.roll_day()
        self.pet_grew = None
        today = self.data["today"]
        new_guest = False
        if leech_success:
            for p in self.all_pets():
                p.d["leeches"] = int(p.d.get("leeches", 0)) + 1
            if today["leech_guests"] < MAX_LEECH_GUESTS_PER_DAY:
                today["leech_guests"] += 1
                self.add_guest({"deck": deck, "kind": "leech", "reviews": 1})
                new_guest = True
        if db_counts is not None:
            if self.sync_today(db_counts, reviews_per_guest, names) > 0:
                new_guest = True
        else:
            # Couldn't read the review log: count this one answer directly.
            self._pets_review(today["date"])
            today["reviews"] += 1
            key = str(deck_id if deck_id is not None else deck)
            by_deck = today.get("by_deck")
            if isinstance(by_deck, dict):
                by_deck[key] = by_deck.get(key, 0) + 1
            pending = self.data["pending"]
            pending[key] = pending.get(key, 0) + 1
            n = max(1, int(reviews_per_guest))
            if pending[key] >= n:
                pending[key] -= n
                self.add_guest({"deck": deck, "kind": "regular", "reviews": n})
                new_guest = True
        self.save_soon()
        return new_guest

    def claim_guest(self) -> Optional[Dict[str, Any]]:
        if not self.data["guests"]:
            return None
        guest = self.data["guests"].pop(0)
        guest["claimed"] = int(time.time())
        # until they've paid they're only seated: a closed window puts them back
        self.data.setdefault("serving", []).append(guest)
        self.save_soon()
        return guest

    def release_serving(self) -> int:
        """Guests who were seated but never paid (the window closed, or Anki
        quit mid-meal) go back to the front of the queue, so their tip isn't lost."""
        seated = self.data.get("serving") or []
        if seated:
            self.data["guests"] = seated + self.data["guests"]
            self.data["serving"] = []
            self.save_soon()
        return len(seated)

    def pop_takeout(self) -> Dict[str, int]:
        takeout = copy.deepcopy(self.data["takeout"])
        self.data["takeout"] = {"count": 0, "mon": 0}
        if takeout["count"]:
            self.save_soon()
        return takeout

    # ---------------------------------------------------------------- mon
    # ---------------------------------------------------------- stats log
    MAX_LOG = 20000

    def _log(self) -> Dict[str, Any]:
        log = self.data.setdefault("log", {})
        for key, empty in (("focus", []), ("breaks", []), ("mon_by", {}), ("guests_by_kind", {}), ("days", {})):
            if not isinstance(log.get(key), type(empty)):
                log[key] = empty
        log.setdefault("since", anki_today())
        return log

    def _log_day(self) -> Dict[str, Any]:
        return self._log()["days"].setdefault(anki_today(), {})

    def earn(self, amount: int, source: str) -> None:
        amount = int(amount)
        if amount <= 0:
            return
        self.data["mon"] += amount
        log = self._log()
        log["mon_earned"] = int(log.get("mon_earned", 0)) + amount
        log["mon_by"][source] = int(log["mon_by"].get(source, 0)) + amount
        day = self._log_day()
        day["mon"] = int(day.get("mon", 0)) + amount

    def spend(self, amount: int) -> None:
        self.data["mon"] -= amount
        log = self._log()
        log["mon_spent"] = int(log.get("mon_spent", 0)) + amount
        day = self._log_day()
        day["spent"] = int(day.get("spent", 0)) + amount

    def log_focus(self, seconds: float, cards: int, how: str) -> None:
        focus = self._log()["focus"]
        focus.append([int(time.time()), int(round(seconds)), int(cards), how])
        del focus[: max(0, len(focus) - self.MAX_LOG)]
        self.save_soon()

    def log_break(self, seconds: float, long: bool, skipped: bool) -> None:
        breaks = self._log()["breaks"]
        breaks.append([int(time.time()), int(round(seconds)), int(bool(long)), int(bool(skipped))])
        del breaks[: max(0, len(breaks) - self.MAX_LOG)]
        self.save_soon()

    def log_count(self, key: str) -> None:
        log = self._log()
        log[key] = int(log.get(key, 0)) + 1
        self.save_soon()

    def pay(self, amount: int, deck: Optional[str], kind: Optional[str] = None) -> None:
        amount = max(0, min(int(amount), 100))
        self.earn(amount, "tips")
        kind = kind if kind in ("regular", "golden", "leech") else "regular"
        seated = self.data.get("serving") or []
        for i, g in enumerate(seated):
            if (g.get("deck") or None) == (deck or None) and g.get("kind", "regular") == kind:
                del seated[i]  # (this guest has paid)
                break
        by_kind = self._log()["guests_by_kind"]
        by_kind[kind] = int(by_kind.get(kind, 0)) + 1
        day = self._log_day()
        day["guests"] = int(day.get("guests", 0)) + 1
        self.data["served_total"] += 1
        for p in self.all_pets():
            p.on_guest_served()  # every pet gets its own treat with every guest
        if self.shown("mike"):
            self.pet.on_guest_served()  # 三毛猫 perk: an extra treat
        if deck:
            by_deck = self.data["served_by_deck"]
            by_deck[deck] = by_deck.get(deck, 0) + 1
        self.save_soon()

    def buy(self, item_id: str, onigiri_level: int) -> Dict[str, Any]:
        item = CATALOG_BY_ID.get(item_id)
        if not item:
            return {"ok": False, "msg": "That item doesn't exist."}
        if item.get("kind") == "reward":
            return {"ok": False, "msg": "Earned by collecting specials in Onigiri, not bought."}
        if item_id in self.data["owned"]:
            return {"ok": False, "msg": "Already in your restaurant."}
        if item.get("puffle") and not self.has_puffle():
            return {"ok": False, "msg": "Adopt a puffle first!"}
        if item.get("kind") == "pet" and item.get("species") == self.pet.species:
            return {"ok": False, "msg": "That's your starter pet: already in your restaurant."}
        if onigiri_level < item["level"]:
            return {"ok": False, "msg": f"Reach restaurant level {item['level']} to unlock."}
        if self.data["mon"] < item["price"]:
            return {"ok": False, "msg": "Not enough mon yet. Keep serving guests!"}
        self.spend(item["price"])
        self.data["owned"].append(item_id)
        self.data.setdefault("owned_on", {})[item_id] = anki_today()  # (the bonsai grows from this day)
        self.sync_pets()
        self.apply_companion_perks()
        self.save()
        return {"ok": True, "msg": f"{item['jp']} {item['name']} added!"}

    def toggle(self, item_id: str) -> None:
        hidden = self.data["hidden"]
        if item_id in hidden:
            hidden.remove(item_id)
        elif item_id in self.data["owned"]:
            hidden.append(item_id)
        self.apply_companion_perks()
        self.save_soon()

    def sync_today(self, db_counts: Dict[str, int], reviews_per_guest: int,
                   names: Optional[Dict[str, str]] = None) -> int:
        """Match today's reviews and guests to Anki's review log, which is the
        source of truth: it includes reviews from other devices (once synced)
        and drops reviews you undid. `db_counts` is today's reviews per deck id
        (so renaming or moving a deck doesn't look like new reviews), `names`
        the deck names for the guests. Returns the change in waiting guests."""
        names = names or {}
        self.roll_day()
        today = self.data["today"]
        if not isinstance(today.get("by_deck"), dict):
            # Save from an older version: start tracking from here without
            # double-counting the reviews it already saw today.
            today["by_deck"] = {d: int(c) for d, c in db_counts.items()}
            today["reviews"] = sum(today["by_deck"].values())
            self.save_soon()
            return 0
        by_deck = today["by_deck"]
        n = max(1, int(reviews_per_guest))
        before = len(self.data["guests"])
        pending = self.data["pending"]
        changed = False
        for deck in set(db_counts) | set(by_deck):
            count = int(db_counts.get(deck, 0))
            diff = count - int(by_deck.get(deck, 0))
            if diff == 0:
                continue
            changed = True
            if count:
                by_deck[deck] = count
            else:
                by_deck.pop(deck, None)
            pending[deck] = pending.get(deck, 0) + diff
            if diff > 0:
                for _ in range(diff):
                    self._pets_review(today["date"])
                while pending[deck] >= n:
                    pending[deck] -= n
                    self.add_guest({"deck": names.get(deck) or "Deck", "kind": "regular", "reviews": n})
            else:
                # Reviews were undone: if that un-earns a guest who hasn't been
                # seated yet, they leave the queue. Nothing else is taken away.
                while pending[deck] < 0:
                    name = names.get(deck) or "Deck"
                    idx = next((i for i in range(len(self.data["guests"]) - 1, -1, -1)
                                if self.data["guests"][i].get("deck") == name
                                and self.data["guests"][i].get("kind") == "regular"), None)
                    if idx is None:
                        pending[deck] = 0
                        break
                    self.data["guests"].pop(idx)
                    pending[deck] += n
            if pending.get(deck) == 0:
                pending.pop(deck, None)
        total = sum(int(c) for c in db_counts.values())
        if today.get("reviews") != total:
            today["reviews"] = total
            changed = True
        if changed:
            self.save_soon()
        return len(self.data["guests"]) - before

    def backfill(self, past: Dict[str, int], reviews_per_guest: int) -> Dict[str, int]:
        """Reviews that reached Anki's log for a recent past day after that day
        closed here (done on a phone, synced the next morning). Each day's extra
        reviews become guests who already left: takeout tips, as if they'd been
        waiting at the end of the day. `past` is date -> reviews in the log.
        Only days the kitchen watched are paid, never the history from before
        it was installed. Returns {"count", "mon"} of what was added."""
        credited = self.data.setdefault("credited", {})
        n = max(1, int(reviews_per_guest))
        count = mon = 0
        for day, total in sorted(past.items()):
            if day not in credited:
                continue
            extra = int(total) - int(credited[day])
            if extra <= 0:
                continue
            credited[day] = int(total)
            for _ in range(extra // n):
                tip = self.tip_for({"kind": "regular"})
                if self.shown("tanuki_friend"):
                    tip *= 2
                self.earn(tip, "takeout")
                count += 1
                mon += tip
        if count:
            self.data["takeout"]["count"] += count
            self.data["takeout"]["mon"] += mon
            self.save_soon()
        return {"count": count, "mon": mon}

    # --------------------------------------------------------- catch-up
    def shown(self, item_id: str) -> bool:
        return item_id in self.data["owned"] and item_id not in self.data["hidden"]

    def tip_for(self, guest: Dict[str, Any], base: Optional[int] = None, dish_bonus: Optional[int] = None) -> int:
        """What a guest tips, perks included. The kitchen page rolls the base tip
        (and picks the dish, so its bonus) for the animated service; this is the
        one place the perks are worked out, and what is actually paid.

        Tips vary a little (averages: regular ~3, sour plum 6.5, golden 12.5),
        with a rare generous regular who leaves 8."""
        kind = guest.get("kind")
        if base is not None:
            lo, hi = {"golden": (10, 15), "leech": (5, 8)}.get(kind, (2, 8))
            amount = max(lo, min(hi, int(base)))
        elif kind == "golden":
            amount = random.randint(10, 15)
        elif kind == "leech":
            amount = random.randint(5, 8)
        else:
            amount = random.choices([2, 3, 4, 8], weights=[35, 45, 15, 5])[0]
        if kind == "golden" and self.shown("tanuki"):
            amount *= 2
        if kind == "leech" and self.shown("kitsune"):
            amount *= 2
        if self.shown("maneki"):
            amount += 1
        if self.shown("shiba"):
            amount += 1
        if any(p.happy() for p in self.all_pets()):
            amount += 1  # happy-pet bonus: a happy pet beckons guests in
        if dish_bonus is not None:
            amount += max(0, min(int(dish_bonus), 12))
        elif self.menu_bonus:
            try:
                amount += int(self.menu_bonus(guest))
            except Exception:
                pass
        return amount

    def apply_companion_perks(self) -> None:
        """Perks that live outside tips (kept in sync whenever ownership changes)."""
        floors = {}
        if self.shown("kuro"):
            floors["love"] = 40
        if self.shown("puffle"):
            floors["energy"] = 40
        if self.shown("buncho"):
            floors["tummy"] = 40
        for p in self.all_pets():
            p.floors = floors

    def serve_all(self) -> Dict[str, Any]:
        """Serve every waiting guest at once (after a big study session)."""
        guests = self.data["guests"]
        self.data["guests"] = []
        total = 0
        kinds: Dict[str, int] = {}
        decks: Dict[str, int] = {}
        for g in guests:
            tip = self.tip_for(g)
            total += tip
            kinds[g.get("kind", "regular")] = kinds.get(g.get("kind", "regular"), 0) + 1
            if g.get("deck"):
                decks[g["deck"]] = decks.get(g["deck"], 0) + 1
            self.pay(tip, g.get("deck"), g.get("kind"))
        self.save()
        return {"count": len(guests), "mon": total, "kinds": kinds, "decks": decks}

    def set_tutorial_done(self, done: bool = True) -> None:
        self.data["tutorial_done"] = bool(done)
        self.save_soon()

    def bump(self, key: str) -> None:
        if key in ("onigiri_made", "fish_fed"):
            self.data[key] = int(self.data.get(key, 0)) + 1
            self.save_soon()

    def focus_completed(self) -> int:
        """A focus session was finished. Returns the 達磨 daruma bonus paid
        (once a day, when the second eye is painted), or 0."""
        self.roll_day()
        self.data["today"]["focus_done"] += 1
        for p in self.all_pets():
            p.on_focus_done()
        if self.shown("usagi"):
            self.earn(5, "rabbit")
        self.add_guest({"deck": None, "kind": "golden", "reviews": 0})
        bonus = 0
        if self.shown("daruma") and self.data["today"]["focus_done"] == DARUMA_SESSIONS:
            bonus = DARUMA_BONUS
            self.earn(bonus, "daruma")
        self.save_soon()
        return bonus

    # ---------------------------------------------------------------- pet
    # ---- all your pets: the one you started with, plus any you adopt from the shop
    def sync_pets(self) -> None:
        main_sp = self.pet.d.get("species")
        self.extra = {}
        if not main_sp:
            return
        store = self.data.setdefault("pets_extra", {})
        names = self.data.get("pet_names") or {}
        for sp in SPECIES_ORDER:
            if sp == main_sp or PET_FOR_SPECIES[sp] not in self.data["owned"]:
                continue
            d = store.get(sp)
            if not isinstance(d, dict):
                d = petmod.defaults()
                d["species"] = sp
                d["name"] = names.get(sp) or petmod.species_info(sp)["defaultName"]
                for k in ("study_days", "last_study_day", "total_reviews"):  # growth carries over
                    d[k] = self.pet.d.get(k, d.get(k))
                store[sp] = d
            self.extra[sp] = petmod.Pet(d)
        self.apply_companion_perks()

    def all_pets(self) -> List["petmod.Pet"]:
        # your first pet, then the others in the order you adopted them
        order = sorted(self.extra, key=lambda sp: self.data["owned"].index(PET_FOR_SPECIES[sp]) if PET_FOR_SPECIES[sp] in self.data["owned"] else 99)
        return [self.pet] + [self.extra[sp] for sp in order]

    def get_pet(self, species: Optional[str]) -> "petmod.Pet":
        return self.extra.get(species or "") or self.pet

    def pet_snapshots(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        for p in self.all_pets():
            snap = p.snapshot()
            snap["isMain"] = p is self.pet
            if snap.get("species"):
                out[snap["species"]] = snap
        return out

    def _pets_review(self, today: str) -> None:
        for p in self.all_pets():
            grew = p.on_review(today, False)
            if grew is not None and p is self.pet:
                self.pet_grew = grew

    def pet_action(self, kind: str, species: Optional[str] = None) -> Dict[str, Any]:
        if species and species not in [q.species for q in self.all_pets()]:
            # a stale page asking about a pet you no longer have in that slot
            return {"ok": False, "msg": "You don't have that pet.", "species": species,
                    "pet": self.pet.snapshot(), "pets": self.pet_snapshots()}
        p = self.get_pet(species)
        result = p.action(kind)
        self.save_soon()
        result["species"] = p.species
        result["pet"] = self.pet.snapshot()
        result["pets"] = self.pet_snapshots()
        return result

    def pet_gift(self, species: Optional[str] = None, south: bool = False) -> Optional[Dict[str, Any]]:
        p = self.get_pet(species)
        gift = p.maybe_gift(south)
        if gift:
            gift["species"] = p.species
            if gift["id"] == "kosen":
                self.earn(5, "gifts")
            if gift["id"] == "koban":
                self.earn(25, "gifts")
            if gift.get("setBonus"):
                # all 12 keepsakes: one-time mon + the treasure shelf (every pet earns its own)
                self.earn(int(gift["setBonus"]), "keepsakes")
                if "takaramono" not in self.data["owned"]:
                    self.data["owned"].append("takaramono")
            self.save_soon()
        return gift

    # ------------------------------------------- starter & pet colours
    def choose_starter(self, species: str, color: str = "") -> bool:
        if not self.pet.choose(species):
            return False
        if species in COLOR_KINDS:
            by_id, *_rest = COLOR_KINDS[species]
            c = by_id.get(color)
            self.grant_first_color(species, color if c and c["starter"] else COLOR_KINDS[species][4])
        self.save()
        return True

    def has_kind(self, kind: str) -> bool:
        """You have a puffle / Java sparrow (as your starter or from the shop)."""
        return self.pet.species == kind or COLOR_KINDS[kind][3] in self.data["owned"]

    def has_puffle(self) -> bool:
        return self.has_kind("puffle")

    def grant_first_color(self, kind: str, color: str) -> bool:
        """The first colour comes free with the pet (starter colours only)."""
        by_id, owned_key, current_key, *_rest = COLOR_KINDS[kind]
        c = by_id.get(color)
        if not c or not c["starter"] or self.data.get(owned_key) or not self.has_kind(kind):
            return False
        self.data[owned_key] = [color]
        self.data[current_key] = color
        return True

    def pet_color(self, kind: str, color: str) -> Dict[str, Any]:
        """Wear an owned colour, take the free first one, or buy a new one."""
        if kind not in COLOR_KINDS:
            return {"ok": False, "msg": "That pet doesn't come in colours."}
        by_id, owned_key, current_key, _pid, _default, noun = COLOR_KINDS[kind]
        c = by_id.get(color)
        if not c:
            return {"ok": False, "msg": "That colour doesn't exist."}
        if not self.has_kind(kind):
            return {"ok": False, "msg": f"Get a {noun} first!"}
        owned = self.data.setdefault(owned_key, [])
        if color in owned:
            self.data[current_key] = color
            self.save_soon()
            return {"ok": True, "msg": f"{c['jp']} {c['name']} {noun}!"}
        if self.grant_first_color(kind, color):
            self.save()
            return {"ok": True, "msg": f"{c['jp']} {c['name']} {noun}!"}
        if self.data["mon"] < PUFFLE_COLOR_PRICE:
            return {"ok": False, "msg": "Not enough mon yet. Keep serving guests!"}
        self.spend(PUFFLE_COLOR_PRICE)
        owned.append(color)
        self.data[current_key] = color
        self.save()
        return {"ok": True, "msg": f"{c['jp']} {c['name']} unlocked!"}

    # ------------------------------------------------------------ room styles
    def style_free(self, style: str, onigiri_owned: List[str]) -> bool:
        """Free to use: 食堂, or a style matching a restaurant you own in Onigiri."""
        item = ROOM_STYLES_BY_ID.get(style)
        return bool(item) and (style == "washoku" or any(r in item["onigiri"] for r in onigiri_owned or []))

    def style_have(self, style: str, onigiri_owned: List[str]) -> bool:
        return self.style_free(style, onigiri_owned) or style in self.data["room_styles"]

    def room_buy(self, style: str, onigiri_owned: List[str]) -> Dict[str, Any]:
        item = ROOM_STYLES_BY_ID.get(style)
        if not item:
            return {"ok": False, "msg": "That style doesn't exist."}
        if self.style_have(style, onigiri_owned):
            return {"ok": True, "msg": f"{item['jp']} {item['name']} is already yours."}
        if self.data["mon"] < item["price"]:
            return {"ok": False, "msg": "Not enough mon yet. Keep serving guests!"}
        self.spend(item["price"])
        self.data["room_styles"].append(style)
        self.save()
        return {"ok": True, "msg": f"{item['jp']} {item['name']} unlocked!"}

    def room_set(self, part: str, style: str, onigiri_owned: List[str]) -> Dict[str, Any]:
        """Use a style for one part of the room ("walls", "floor", "tables") or
        all of it ("all"). An empty style goes back to following Onigiri."""
        parts = ROOM_PARTS if part == "all" else (part,) if part in ROOM_PARTS else ()
        if not parts:
            return {"ok": False, "msg": "That isn't part of the room."}
        if style and style not in ROOM_STYLES_BY_ID:
            return {"ok": False, "msg": "That style doesn't exist."}
        if style and not self.style_have(style, onigiri_owned):
            return {"ok": False, "msg": "Unlock that style first."}
        for p in parts:
            self.data["room"][p] = style
        self.save_soon()
        if not style:
            return {"ok": True, "msg": "Matching your Onigiri restaurant."}
        item = ROOM_STYLES_BY_ID[style]
        return {"ok": True, "msg": f"{item['jp']} {item['name']}" + ("" if part == "all" else f" {part}") + "!"}

    def outfit_free(self, outfit: str, onigiri_owned: List[str]) -> bool:
        item = OUTFITS_BY_ID.get(outfit)
        return bool(item) and (item["price"] == 0 or any(r in item["onigiri"] for r in onigiri_owned or []))

    def tint_set(self, part: str, tint: str) -> Dict[str, Any]:
        """Colour one part of the room with a tint you own, or buy the tint
        first. An empty tint goes back to the style's own colours."""
        if part not in TINT_PARTS:
            return {"ok": False, "msg": "That isn't part of the room."}
        if not tint or (part == "cushions" and tint == "onigiri"):
            self.data["room_tint"][part] = tint
            self.save_soon()
            return {"ok": True, "msg": "Your Onigiri colour!" if tint else "Back to the style's own colours."}
        item = TINTS_BY_ID.get(tint)
        if not item:
            return {"ok": False, "msg": "That colour doesn't exist."}
        name = f"{item['jp']} {item['name']}"
        if tint not in self.data["tints"]:
            if self.data["mon"] < TINT_PRICE:
                return {"ok": False, "msg": "Not enough mon yet. Keep serving guests!"}
            self.spend(TINT_PRICE)
            self.data["tints"].append(tint)
            self.data["room_tint"][part] = tint
            self.save()
            return {"ok": True, "msg": f"{name} unlocked for every part of the room!"}
        self.data["room_tint"][part] = tint
        self.save_soon()
        return {"ok": True, "msg": f"{name} {part}!"}

    def outfit_set(self, outfit: str, onigiri_owned: List[str]) -> Dict[str, Any]:
        """Wear an outfit you have, or buy it first."""
        item = OUTFITS_BY_ID.get(outfit)
        if not item:
            return {"ok": False, "msg": "That outfit doesn't exist."}
        name = f"{item['jp']} {item['name']}"
        if not self.outfit_free(outfit, onigiri_owned) and outfit not in self.data["outfits"]:
            if self.data["mon"] < item["price"]:
                return {"ok": False, "msg": "Not enough mon yet. Keep serving guests!"}
            self.spend(item["price"])
            self.data["outfits"].append(outfit)
            self.data["outfit"] = "" if outfit == "hachimaki" else outfit
            self.save()
            return {"ok": True, "msg": f"{name} unlocked!"}
        self.data["outfit"] = "" if outfit == "hachimaki" else outfit
        self.save_soon()
        return {"ok": True, "msg": f"The chef is wearing the {item['name'].lower()}."}

    def puffle_color(self, color: str) -> Dict[str, Any]:
        return self.pet_color("puffle", color)

    def pet_style(self, key: str, value: Any, species: Optional[str] = None) -> Dict[str, Any]:
        self.get_pet(species).set_style(key, value)
        self.save_soon()
        return {"pet": self.pet.snapshot(), "pets": self.pet_snapshots()}

    def pet_rename(self, name: str, species: Optional[str] = None) -> Dict[str, Any]:
        self.get_pet(species).rename(name)
        self.save_soon()
        return {"pet": self.pet.snapshot(), "pets": self.pet_snapshots()}

    def snapshot(self) -> Dict[str, Any]:
        d = self.data
        return {
            "mon": d["mon"],
            "owned": list(d["owned"]),
            "hidden": list(d["hidden"]),
            "guestsWaiting": len(d["guests"]),
            "servedTotal": d["served_total"],
            "onigiriMade": d.get("onigiri_made", 0),
            "today": dict(d["today"]),
            "firstSeen": d.get("first_seen"),
            "ownedOn": dict(d.get("owned_on") or {}),
            "tutorialDone": bool(d.get("tutorial_done", False)),
            "puffleColor": d.get("puffle_color") or "",
            "puffleColors": list(d.get("puffle_colors") or []),
            "birdColor": d.get("bird_color") or "",
            "birdColors": list(d.get("bird_colors") or []),
            "petNames": dict(d.get("pet_names") or {}),
            "room": dict(d.get("room") or {}),
            "roomStyles": list(d.get("room_styles") or []),
            "tints": list(d.get("tints") or []),
            "roomTint": dict(d.get("room_tint") or {}),
            "outfit": d.get("outfit") or "",
            "outfits": list(d.get("outfits") or []),
        }
