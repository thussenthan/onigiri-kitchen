# Changelog

What changed in each release. Newest first. (The last release's short note is also shown inside the kitchen, once, after you update.)

## 1.15.0

- **A shortcut for the focus timer.** Ctrl+Shift+F (Cmd+Shift+F on a Mac) starts, pauses or resumes it from Anki's main window, next to Ctrl+Shift+K for opening the kitchen. Change either in the add-on's config (`focus_shortcut`, `shortcut`).
- **The Tools menu's focus timer item no longer restarts a running session.** Choosing it again pauses, then resumes.

## 1.14.1

- **The right number of guests at a break.** When the restaurant opened by itself for a break, it counted the golden guest twice, so it said one more was waiting than really was, until somebody paid. Only the number was wrong: guests and tips were always right.

## 1.14.0

- **Studying outside Anki.** A new setting for question banks, papers and anything else that isn't cards. While "Studying outside Anki" is on, the focus timer doesn't pause for being idle, and every 5 minutes of focus brings a guest (you can change how many), on top of the golden guest for finishing the session. Works with endless focus too. Cards you answer still bring guests as always, and time spent on them doesn't count as well, so nothing pays twice. It's off unless you turn it on.

## 1.13.0

The world outside (散歩道).

- **Go out for a walk.** Click the open doorway, the new 外 Outside button, or press **O**. You stroll by yourself along a road that loops round to your own shop, with your pets behind you. **← →** walk, **↓** sits, **Enter** greets whatever is nearest, **Esc** goes back in; there are on-screen arrows too. Nothing pops up as you pass: click a thing and it moves and shows its name. The restaurant waits while you're out, so no guest or tip is lost.
- **It grows with every card you've ever reviewed.** Trees are planted as your all-time count climbs, start small and grow up, and new kinds join over time (17 in all, from pines and cherries to persimmons, pampas grass and clipped bushes). Garden pieces fill the gaps (mossy rocks, a water basin, a wayside shrine, and one that changes with the season), animals move in (9 kinds), and 17 landmarks arrive one by one, from Jizō statues at 100 reviews to a castle at 100,000 and a golden pavilion at 150,000. The signpost by the shop says what's next.
- **A lantern for every day.** Paper lanterns along the road are your last 140 days, today's nearest the shop. Days in a row are tied together with a red cord. A day off is a mossy stone, and the lanterns you've lit stay lit.
- **The stars mean something.** One for every 20 cards you know by heart (Anki's mature cards), and six constellations that join up as you learn more.
- **Fly.** Hold **↑** for the steam jetpack: past kites and cranes, through the sea of clouds beside Fuji, up to the aurora, orbit and the moon. There's plenty to find on the way, and shooting stars to wish on.
- **A map.** While you fly, a little round planet in the bottom right corner shows the whole loop and who's up there, with you at the top. Click a spot and you drift there by yourself. The map button folds it away.
- **Fireworks in flight.** Click the open sky while you fly and a firework shoots off that way and bursts. You and the shell push off each other, so it nudges you back: low down the air soon stops you, in space you drift on. They open as rings, flowers, hearts and golden willows, and once in a while as an onigiri.
- **Fireworks.** Set some off from the stand by the shop. On days you reach your daily goal they go up by themselves after dark.
- **The window and doorway show the same world:** the same trees, landmarks, lanterns, season, weather and time of day. Everything is still drawn in code.
- **Seasons for either hemisphere.** A new Seasons setting: in the southern hemisphere, December is summer, outside and in the window.
- **Days get shorter and longer.** Sunrise and sunset follow the date: dark by about 5:40 pm in December, 9:30 pm in June where clocks go forward (or the other way round in the south). The sky, the lanterns and the day-and-night theme all go by it.
- To shut the door for the night, click the 営業中 sign beside it (or the edge of the door), since the doorway now leads outside.

## 1.12.3

- **Turn time left on or off in Settings.** A new checkbox, "Show the time left on the dango timer", sits under the timer options. Unticking it clears the time from the chip straight away.

## 1.12.2

- **Time left no longer runs long.** 1.12.1 could come out nearly twice the real time:
  - It counted sibling cards that Anki buries once you've answered one card of a note. It now uses the counts Anki's own study queue shows for the deck you're studying, and for the deck list and Stats it counts notes instead of cards wherever a deck's options bury siblings. (Checked against Anki's queue in 75 real decks: an exact match in every one.)
  - It counted pauses of up to 5 minutes as studying. Now a pause over 30 seconds is a break, and pace comes from your last 2000 answers of each kind rather than the last 30 days, so a few slow days can't set it.
- Picked by replaying a real review history against 15 ways of estimating: this one was off by 18% in a typical case, against 57% for 1.12.1. The replay is in `dev/time_left_backtest.py`, to check it against your own collection.

## 1.12.1

- **Time left is much more accurate.** It used Anki's logged answer time, which stops at the deck's maximum answer seconds and leaves out the moments between cards, so it came out about a quarter short. It now goes by the real time between your answers, and counts every card in its learning steps that comes round again today (Anki's own count only has the ones due in the next few minutes, so cards you had just started used to vanish from the estimate). Each learning card counts for the answers it still needs today, learned from your own history. Checked against a real review history, the typical error went from 35% to 21%.
- **Time left on the dango timer.** While you study (and on a deck's overview), the corner timer shows about how long that deck and its subdecks will take, e.g. "~26m left", updated after every card. Hover for the breakdown. Turn it off with `show_time_left_on_chip`.

## 1.12.0

Make the restaurant your own (ideas from GitHub issues #1 and #2).

- **Interior styles (内装).** Ten looks for the walls, floor and tables: 食堂 Japanese diner, 茶屋 Tea house, 喫茶 Café, 洋菓子店 Pâtisserie, タピオカ Boba bar, 市場 Market, 春節 New Year festival, 庭園 Garden palace, 天空 Sky hall and 宇宙 Space station. By default the room matches the restaurant you have equipped in Onigiri (Coffee & Co. gives the café). Every style that goes with a restaurant you own in Onigiri is free; you can also unlock one sooner with mon. Mix and match: walls from one style, floor from another, tables from a third.
- **Colours (色).** Tint the walls, floor, tables or seat cushions of any style with one of eight colours (150 mon unlocks a colour everywhere). Cushions can also wear your Onigiri colour, for free.
- **Chef outfits (衣装).** Eleven, worn one at a time: hachimaki, sushi chef's cap, barista, baker's toque, beret, bandana, Santa hat, happi coat, winter scarf, head chef's hat and astronaut helmet. The ones that go with an Onigiri restaurant are free when you own it.
- **A sixth seat.** The new 相席 Shared table (level 10) makes the third table longer, so one more guest can eat at a time.
- **New decor:** a retro poster, fairy lights (they twinkle after dark; tap to change their colours), a potted fern, a coffee machine (tap for a fresh cup) and a cake stand.
- Kitchen reads which restaurants you own from Onigiri's save, read-only as before.

## 1.11.2

- Close up for the night: the window has curtains (click to draw or open them) and the doorway a sliding door (click to shut it). With the door shut the noren is taken in and the sign reads 閉店中 (closed); guests waiting outside show as shadows on the paper, and the door still slides open to let them in. Both stay as you left them until dawn, then open by themselves. Suggested in an AnkiWeb review.

## 1.11.1

- Keyboard: Tab to the restaurant picture, then the arrow keys step through everything you can tap, Enter or Space taps it and Esc lets go (it is read out to screen readers too). Plain letters open the buttons: **S** shop, **P** pets, **T** stats, **F** focus timer, **,** timer settings, **M** mute, **C** postcard, **?** the list. Nothing with Ctrl, Cmd or Alt is used, and none work while you're typing or in a pop-up.
- An animated demo (`docs/kitchen.gif`) at the top of the README.

## 1.11.0

**Fixes**

- Guests who are mid-meal when you close the kitchen (or when Anki quits) are put back in the queue, so their tip is never lost. Tips are now worked out in one place (Python); the page only rolls the base tip and picks the dish.
- Reviews are counted by deck id, so renaming or moving a deck mid-day no longer brings a second round of guests.
- Each save is named by a stable id kept in the profile's collection settings, so renaming a profile no longer starts a fresh kitchen. An older name-based save is carried over (and left in place as a backup).
- A save with the wrong kind of value in a field (a hand-edited file, a restored backup) is repaired when loaded instead of failing later. Saves now carry a schema version.
- Reviews that reach Anki's log after their day closed (a phone synced the next morning) bring takeout guests, and a sync refreshes an open kitchen.
- The daily petting cap and the day boundary follow Anki's day (not the calendar day). The Anki day is now clock-change safe.
- A computer that sleeps mid-focus no longer credits the sleeping time when the idle pause is off.
- Working in the editor, the browser or Add counts as activity for the focus timer's idle pause.
- A page script can no longer break out of its `<script>` tag through a deck name (`<` is escaped).
- If the kitchen fails to open you get a message (and a debug-log line) instead of nothing.
- The Stats window releases its web view when it closes.
- Settings numbers are kept in sensible bounds.

**Faster**

- Stats open without freezing Anki: the review history is read in the background, and the Records page only reads answers added since last time.
- A save no longer re-reads and parses the whole save file just to check whether today's backup exists.
- Web files for the main screens are read from disk once, and a kitchen window you're not looking at redraws slowly.

**For Anki's newer scheduler**

- Average ease is hidden when FSRS is on (ease factors mean nothing there).

**For people who help**

- The bug-report info says which parts of Onigiri's data could be read.
- Many more tests (guests and tips, the Pomodoro state machine, reading Onigiri's files, the page itself in a headless browser, and a check against a real `aqt`). `dev/release_check.py` checks the version is the same everywhere.

## 1.10.10

- A postcard of your restaurant, to save as a PNG or copy

## 1.10.9

- Safer saves (daily backups, never overwrite an unreadable save), Back up and Restore, a What's new note, tests and CI, review stats in its own module, accessibility and readability fixes

## 1.10.8

- New-record note on Today, change vs the previous period on Reviews, faster Stats, reduced-motion support

## 1.10.7

- Grouped, foldable Stats tiles, a Records tab with personal bests for any range, no quiet-moment status line

## 1.10.6

- Leaner widget (30-day studied %, daily average, 30-day retention, time left), cleared-day streaks and percentages in Stats for reviews and all cards, focus and kitchen totals on every Reviews range, Onigiri 2.0 level difficulty

## 1.10.5

- Mount Fuji grows to peer over the forest, shop Buy buttons bottom-aligned, no Saved popup

## 1.10.4

- A forest outside the window and a bonsai that grows for a year, unlock notices for what unlocks by itself, hunger thought bubbles you can read and tap, widget text that fits, slimmer pet tabs, tidier credit and settings buttons

## 1.10.3

- Timer chip: even left and right padding, no blank gap when idle, and a hover tint that matches the pill's curve

## 1.10.2

- Remembers shop folds, radio, last pet and the daily focus note; pets in adoption order; slimmer Pets tabs; Reviews before Pomodoro, a year by default; no hover text on the widget

## 1.10.1

- Stats in separate pages (Today first), widget tiles in one row, panels aligned right, themed scroll bars, tidier Pets card, stats fixes

## 1.10.0

- Each pet has its own care and keepsakes, pet tabs, bowls and beds per pet, new 2x2 widget, Stats button, foldable shop

## 1.9.0

- Quieter notifications, pet switching, collect all on the widget, shorter tour

## 1.8.0

- 統計 Stats, with pomodoro stats recorded from now on

## 1.7.3

- Daruma grants its wish, finished specials tip more

## 1.7.2

- お品書き menu, real-time clock, quieter wind chime

## 1.7.1

- Endless focus (no breaks), chef announces new dishes, koto radio phrases

## 1.7.0

- Your Onigiri Specials Book is the menu; daily goal party; fixes

## 1.6.2

- Java sparrow colours and redraw, candles on tables, fixes

## 1.6.0

- Choose a starter pet (cat, puffle or Java sparrow), shop pets, candles

## 1.5.8

- A little variety in each celebration (piece counts, cannon spots, petal timing)

## 1.5.7

- Confetti spreads a little wider

## 1.5.6

- Confetti falls fully off screen; petals from the top, paper from the sides

## 1.5.5

- Count reviews from Anki's log (fixes overcounting after undo)

## 1.5.4

- Confetti survives Anki redrawing the congrats page

## 1.5.3

- More reliable deck-finished confetti + diagnostic log

## 1.5.2

- Feather toy button toggles; no overlay

## 1.5.1

- Stop the feather toy any time

## 1.5.0

- Rewards for caring for Tama, test-confetti menu item

## 1.4.0

- Focus timer pauses when you stop reviewing

## 1.3.2

- A little randomness in tips

## 1.3.1

- Companions are long-term milestones

## 1.3.0

- Animal companions, deck-finished confetti, sound tip in tour

## 1.2.2

- Fix kitten Tama rendering

## 1.2.1

- Fix Cmd+W, remove style mixing, widget shows today's progress

## 1.2.0

- Home-screen widget

## 1.1.0

- Batch catch-up, tutorial, suggestion box, style mixing
