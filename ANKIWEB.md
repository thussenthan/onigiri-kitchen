# AnkiWeb listing

Live at <https://ankiweb.net/shared/info/427107295> (install code `427107295`).
To publish an update: run `./build.sh`, open the AnkiWeb page while logged in, choose **Update**, and upload the new zip.

| Field | Value |
|---|---|
| **File** | `dist/onigiri_kitchen-ankiweb.zip` (run `./build.sh` first) |
| **Title** | Onigiri Kitchen · おにぎり食堂 |
| **Tags** | `onigiri gamification pomodoro timer pet cozy pixel motivation` |
| **Support page** | https://github.com/thussenthan/onigiri-kitchen/issues |
| **Branches** | minimum `23.10.0`, maximum the newest Anki you've tested (from Help → About, e.g. `25.09.2`; no `-` prefix, so newer versions can still download it). A blank maximum gives "invalid version range". |

Anki names AnkiWeb installs after the download's file name, which AnkiWeb makes from the title with anything non-ASCII removed (`Onigiri_Kitchen__.ankiaddon`), so the add-on list shows plain "Onigiri Kitchen". The title still shows in full on AnkiWeb, so keep the Japanese in it.


## Description (paste into the description box, which accepts Markdown)

```markdown
**A cozy pixel-art restaurant, pomodoro timer and shop pets. Made as a companion to [Onigiri](https://ankiweb.net/shared/info/1011095603).**

You study, guests arrive. You take a break, you get to enjoy them.

![The restaurant, in motion](https://raw.githubusercontent.com/thussenthan/onigiri-kitchen/main/docs/kitchen.gif)

### Features
- **A living pixel restaurant.** Click Onigiri's restaurant widget to open it. Lanterns, a noren curtain in your theme colour, and a window onto Mt. Fuji that follows your real clock and the seasons. At bedtime, draw the curtains and slide the door shut.
- **Make it yours.** Ten interior styles (café, pâtisserie, tea house, space station and more) that match your Onigiri restaurant, colours for the walls, floor, tables and cushions, and eleven chef outfits. Anything that goes with a restaurant you own in Onigiri is free.
- **Guests come from studying.** Every 10 reviews in a deck brings a guest from that deck, and each deck has its own look. Getting a leech right sends a grumpy sour-plum guest who cheers up once fed.
- **Your Onigiri Specials are on the menu:** guests order dishes from your Specials Book, so the menu grows with every Daily Special you finish, and golden guests order today's special. Rarer specials tip more (and once you've finished today's special in Onigiri, golden guests tip extra, the chef cheers and the 本日 tag gets a 済 seal), collecting them earns rewards for your restaurant (including a お品書き menu board), the chef announces each new dish, and he cheers when your Onigiri restaurant levels up.
- **A daily goal party:** reach your daily card goal (100 by default, change it in settings) and your restaurant throws a little fireworks party the next time you visit.
- **Study in one big batch.** No limit on waiting guests. After a big session, serve everyone at 4× speed or collect every tip at once. Reviews from your phone count too once synced (even the next morning, as takeout guests).
- **Pomodoro timer.** One dango per focus session. It only counts while you're reviewing (it pauses after a couple of minutes idle: 2 by default, change it in ⚙). The restaurant opens when your break starts, and nudges you back when it ends. Long breaks are festival nights with fireworks. While you study, it also shows about how long that deck has left today, at your own pace (turn that off in ⚙). Prefer no breaks? Tap ∞ for endless focus: it counts up and every session still counts.
- **Studying outside Anki?** For question banks, papers and anything else, turn on "Studying outside Anki" in ⚙. Focus stops pausing when idle, and every 5 minutes of it brings a guest. Just keep Anki open.
- **Pick a starter pet:** Tama the cat, a puffle in your favourite colour, or a Java sparrow (grey, white, sakura or cinnamon) that flies around the restaurant. Adopt the others later from the shop.
- **Your shop pet.** A gentle virtual pet. Studying feeds it, and it grows with total study days (never streaks), develops a personality, learns tricks and brings you gifts. Caring for it unlocks accessories, a happy-pet tip bonus, rare keepsakes and a treasure shelf. It can't get sick, run away or die.
- **The shop.** Guests tip in mon. Spend it on a bonsai, wind chime, maneki-neko, daruma (4 focus sessions in a day grants its wish: +30 mon), goldfish and more. Some items unlock at higher restaurant levels (without Onigiri, you level up every 3 days you study). Puffle owners also get puffle colours, an igloo lamp and penguins strolling past the window.
- **More pets:** milestone buys that move in, each with a perk. A rabbit, a black cat, a shiba, a fox, a tanuki and a crane. Tap the bed to tuck everyone in; it grows with every pet.
- **A world outside your door.** Click the open doorway and go for a walk on a road that loops back to your shop. Every card you've ever reviewed grows it: trees, animals and 17 landmarks, from Jizō statues at 100 reviews to a castle at 100,000. Each paper lantern is a day you studied (days in a row are tied together with a red cord), and there's a star for every 20 cards you know by heart. You stroll by yourself or use the arrow keys, and holding ↑ flies you through the clouds, past the aurora and up to the moon. While you fly, click the open sky to launch a firework (it pushes you back a little), or a spot on the round map to drift there. It follows the seasons, your clock and the weather, and the window shows the same trees. The bonsai on the floor grows for most of a year from the day you buy it.
- **A real-time clock:** a wooden wall clock, or tap it for a flip clock.
- **Candles on the tables and a green and red pair on the shelf:** click one to light or snuff it. Lanterns and candles light themselves at dusk and go out at dawn.
- **Confetti and sakura petals** when you finish a deck: 紙吹雪 bursts in from the sides and petals drift down over the "Congratulations" screen, with a little fanfare.
- **統計 Stats, lots of them:** The Stats button at the bottom of the kitchen ("You in numbers") opens a window with a page each for Today, Reviews, Pomodoro, Kitchen and Records (all but Today show a year by default, or 7 days, 30 days or all time). Stats are grouped under headings you can fold, and Records keeps your personal bests (most cards in a day, longest session, best streak, best retention and more) for any range and all time. Today flags a new record the day you set one, and Reviews shows how you're doing against the period just before. Today's cards, time, pace and how long what's due will take at your pace; cleared-day streaks and percentages (reviews only, or all cards) for every range, with focus and kitchen totals on the Reviews page too; pomodoro focus time, streaks, completion rate, best days and time-of-day patterns; your Anki reviews with a year heatmap, retention, answer buttons and your collection's new, young and mature cards; and the kitchen's guests, mon and pet.
- **Home-screen widget** with the share of the last 30 days you studied, your daily average, 30-day retention and how long what's still due will take at your pace (big 2×2 widgets add a scene with all your pets (they nap while you focus), and progress to the next guest): add it to your Onigiri main menu from Onigiri's layout editor (or see it under your decks without Onigiri).
- **Several pets, your pick.** Adopt more than one and flip between them on the Pets card: each has its own care, keepsakes and food dish. A hungry pet shows a thought bubble with the food it wants; tap it to feed. You're told when something unlocks by itself (Specials Book rewards, pet accessories, new shop items). **Collect all** is on the home-screen widget too, and unsaved settings ask before they're lost.
- **Your kitchen is safe.** It's backed up every day, a save that can't be read is never overwritten, and ⚙ has Back up and Restore buttons for moving it to another computer.
- **A postcard of your restaurant:** the envelope button makes a picture of the kitchen as it is right now, with your level, guests served and pets, to save or copy. Nothing is uploaded.
- **Keyboard friendly:** Tab to the picture, arrow keys choose, Enter taps; plain letters go outside (O) and open the shop (S), pets (P), stats (T) and the focus timer (F), and ? lists them. Anki's own shortcuts are never taken.
- **A guided tour** the first time you open it, and a **目安箱 suggestion box** for ideas and bug reports.
- **Matches your Onigiri theme:** your colours, font and dark mode, or light by day and dark at night by your clock.

![Night and festival](https://raw.githubusercontent.com/thussenthan/onigiri-kitchen/main/docs/night.png)

![Out for a walk](https://raw.githubusercontent.com/thussenthan/onigiri-kitchen/main/docs/outside.png)

![Up in space](https://raw.githubusercontent.com/thussenthan/onigiri-kitchen/main/docs/space.png)

![Make it yours](https://raw.githubusercontent.com/thussenthan/onigiri-kitchen/main/docs/styles.png)

### How to open it
Click the restaurant picture on Onigiri's main screen (Shift-click keeps Onigiri's normal view), click the shop-front icon next to Onigiri's buttons, click the dango timer in the corner, or use **Tools → Onigiri Kitchen** (Ctrl+Shift+K, or Cmd+Shift+K on a Mac). Start, pause or resume the focus timer from Anki's main window with Ctrl+Shift+F (Cmd+Shift+F).

### Your data
Onigiri Kitchen never changes Onigiri's files. It reads your restaurant name, level, theme, which restaurants you own and your Specials Book, and (unless you turn them back on in ⚙) hides Onigiri's 25% / 50% / 75% daily-special pop-ups while Anki is open. Your XP and Taiyaki coins are untouched. Onigiri is recommended but not required.

### Bugs & ideas
Click the 目安箱 suggestion box on the restaurant wall, or use **⚙ → Suggest a feature / Report a bug**, or open an issue on [GitHub](https://github.com/thussenthan/onigiri-kitchen). Please report problems there rather than in AnkiWeb reviews, since I can't reply to reviews.
```
