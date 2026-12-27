**Onigiri Kitchen settings**

Most of these can also be changed from the timer panel inside the kitchen (the dango button).

- `focus_minutes`: length of a focus session.
- `short_break_minutes` / `long_break_minutes`: break lengths.
- `rounds_before_long_break`: focus sessions per cycle (one dango each). The long break comes after the last one.
- `theme_mode`: light or dark for the kitchen and stats windows. `anki` follows Anki, `auto` is light by day and dark
  after sunset (by the date and your computer's clock), and `light` or `dark` stay put.
- `hemisphere`: `north` or `south`, so the seasons outside match yours. In the south, December to February is summer.
  It also sets how long the days are: dark early in winter, late in summer.
- `clock_style`: the restaurant clock, `analog` (wall clock) or `flip` (flip clock). Tap the clock to switch.
- `endless_focus`: study without breaks (the ∞ button): the timer counts up and every focus-length quietly counts as a finished session.
- `focus_card_goal`: end focus early after this many reviews (`0` = time only).
- `daily_card_goal`: reach this many reviews in a day and your restaurant throws a little party with fireworks the next time you visit (default `100`, `0` = off).
- `auto_open_kitchen_on_break`: open the restaurant automatically when a break starts.
- `auto_start_next_focus`: start the next focus session as soon as a break ends.
- `widget_click_opens_kitchen`: clicking the restaurant picture on Onigiri's main screen opens the kitchen. Shift-click still expands the widget the way Onigiri normally does.
- `show_timer_chip` / `show_timer_chip_in_reviewer`: show the small dango timer in the corner.
- `show_time_left_on_chip`: while you study (and on a deck's overview), the timer chip also shows about how long what's due today will take at your own pace, e.g. "~25m left". It updates after every card. Also in Settings: "Show the time left on the dango timer".
- `reviews_per_guest`: how many reviews in a deck bring one guest to your restaurant.
- `sound` / `volume`: soft koto sounds, chimes and meows (0.0–1.0).
- `shortcut` / `focus_shortcut`: keyboard shortcuts for Tools → Onigiri Kitchen (default `Ctrl+Shift+K`) and for starting, pausing or resuming the focus timer (default `Ctrl+Shift+F`). `Ctrl` means Cmd on a Mac. Leave one empty (`""`) for no shortcut. Restart Anki after changing them.
- `show_home_widget_without_onigiri`: without Onigiri, show the kitchen widget under the deck list on Anki's main screen. With Onigiri, place the widget with Onigiri's own layout editor instead (Onigiri settings → main menu layout; it's listed as "Onigiri Kitchen · おにぎり食堂").
- `celebrate_deck_finish`: confetti and a little fanfare when you finish a deck (the "Congratulations" screen right after reviewing). It's skipped if your system has "reduce motion" turned on.
- `onigiri_progress_popups`: show Onigiri's "Daily Special: 25% / 50% / 75% complete" pop-ups while you study (default off; the pop-up when you unlock the dish is unaffected).
- `pause_focus_when_idle` / `idle_pause_minutes`: the focus countdown pauses after this many minutes (default `2`) without reviewing (and gives that idle time back), then resumes when you answer your next card. (Studying outside Anki? Use the next setting instead.)
- `study_outside_anki` / `outside_minutes_per_guest`: for studying that isn't cards (a question bank, a paper). While it's on, focus never pauses for being idle, and every `5` minutes of focus brings a guest. Cards you answer still bring their own guests, and time spent on them (up to 2 minutes after your last answer) doesn't count as well, so nothing pays twice. Also in Settings: "Studying outside Anki".
