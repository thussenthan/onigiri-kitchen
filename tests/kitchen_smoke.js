// Opens the kitchen in a real (headless) browser the way Anki loads it, lets guests
// arrive, eat and pay, opens the panels, and fails on any script error. CI runs this;
// it needs playwright (npm i --no-save playwright && npx playwright install chromium).
//   python3 dev/make_preview.py && node tests/kitchen_smoke.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };

function serve() {
  const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, () => ok(server)));
}

async function main() {
  const server = await serve();
  const base = `http://localhost:${server.address().port}/dev`;
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const problems = [];
  const check = (cond, what) => { if (!cond) problems.push(what); };

  async function open(url, name) {
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
    page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`${name} console: ${m.text()}`); });
    page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) problems.push(`${name}: ${r.status()} ${r.url()}`); });
    await page.goto(url);
    return page;
  }

  // 1. the restaurant: guests arrive, are seated, eat and pay (the page talks to Python through pycmd)
  // (log every message the page sends, and still let the preview's own stand-in for Python answer it)
  let page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  page.on('pageerror', (e) => problems.push(`kitchen: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`kitchen console: ${m.text()}`); });
  await page.addInitScript(() => {
    window.__sent = [];
    let real = null;
    Object.defineProperty(window, 'pycmd', {
      configurable: true,
      set(f) { real = f; },
      get() { return real && ((msg, cb) => { window.__sent.push(msg); return real(msg, cb); }); },
    });
  });
  await page.goto(`${base}/anki_order.html?hour=21&night=1&ff=60`);
  await page.waitForFunction(() => window.__sent.some((m) => m.startsWith('okitchen:pay')), null, { timeout: 90000 }).catch(() => {});
  const sent = await page.evaluate(() => window.__sent);
  const pay = sent.find((m) => m.startsWith('okitchen:pay:'));
  check(sent.some((m) => m.startsWith('okitchen:claim')), 'kitchen: no guest was ever claimed');
  check(!!pay, 'kitchen: no guest ever paid');
  if (pay) {
    const info = JSON.parse(pay.slice('okitchen:pay:'.length));
    check(Number.isInteger(info.base) && Number.isInteger(info.dishBonus) && ['regular', 'golden', 'leech'].includes(info.kind), `kitchen: odd pay message ${pay}`);
  }
  const mon = await page.evaluate(() => document.getElementById('ok-mon').textContent);
  check(/^[\d,. ]+$/.test(mon.trim()), `kitchen: the purse shows "${mon}" after tips were paid`);
  // closing up for the night: the curtains and the door are remembered
  const box = await page.locator('#ok-canvas').boundingBox();
  const at = (x, y) => page.mouse.click(box.x + (x / 320) * box.width, box.y + (y / 180) * box.height);
  const lastShut = () => page.evaluate(() => window.__sent.filter((m) => m.includes('shut_for_night')).pop() || '');
  // (a click toggles, and on a slow machine one can land before the kitchen takes taps: click again only
  // while that part still isn't closed)
  for (const [part, x, y] of [['curtains', 15, 50], ['door', 245, 72]]) { // a tied-back curtain, the 営業中 sign by the door
    for (let i = 0; i < 10 && !(await lastShut()).includes(part); i++) {
      await at(x, y);
      await page.waitForTimeout(300);
    }
  }
  const shut = await lastShut();
  check(/shut_for_night":"\d+-\d+-\d+ curtains door"/.test(shut), `kitchen: closing the curtains and door saved ${shut || 'nothing'}`);
  // the keyboard: arrows pick something to tap, letters open the buttons, and typing isn't hijacked
  await page.focus('#ok-canvas');
  // (the things to tap are rebuilt every frame: on a slow machine the first press can come before the first one)
  let chose = false;
  for (let i = 0; i < 30 && !chose; i++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(250);
    chose = await page.evaluate(() => !document.getElementById('ok-tip').hidden && document.querySelector('.ok-sr').textContent.length > 0);
  }
  check(chose, 'keyboard: arrow key chose nothing');
  await page.keyboard.press('Escape');
  await page.keyboard.press('s');
  check(await page.evaluate(() => !document.getElementById('ok-decor').hidden), 'keyboard: S did not open the shop');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+s');
  check(await page.evaluate(() => document.getElementById('ok-decor').hidden), 'keyboard: Ctrl+S must be left alone');
  await page.click('#ok-t-set');
  await page.focus('#ok-form input');
  await page.keyboard.press('p');
  check(await page.evaluate(() => document.getElementById('ok-pet').hidden), 'keyboard: a letter typed in a field opened a panel');
  await page.keyboard.press('Escape');
  for (const id of ['ok-b-decor', 'ok-b-pet', 'ok-t-set']) {
    await page.click(`#${id}`);
    await page.waitForTimeout(300);
    check(await page.evaluate(() => !!document.querySelector('.ok-panel:not([hidden])')), `kitchen: ${id} opened no panel`);
    await page.keyboard.press('Escape');
  }
  await page.close();

  // 1b. room styles, colours, outfits and the new decor
  page = await open(`${base}/anki_order.html?hour=21&night=1&noanim=1&mon=99999&level=24&theme=coffee_co&owned=aiseki,poster,denshoku,shida,coffee,cakestand`, 'interior');
  await page.waitForTimeout(1200);
  check(await page.evaluate(() => window.OKD.roomPart('walls')) === 'kissa', 'interior: Coffee & Co. in Onigiri did not give the café walls');
  check(await page.evaluate(() => window.OKD.seats.length) === 6, 'interior: the shared table did not give a sixth seat');
  await page.click('#ok-b-decor');
  await page.waitForTimeout(300);
  for (const id of await page.evaluate(() => [...document.querySelectorAll('.ok-room')].map((c) => c.dataset.style))) {
    await page.evaluate((st) => {
      const card = document.querySelector(`.ok-room[data-style=${st}]`);
      card.querySelector('.ok-room-foot button').click();
    }, id);
    await page.waitForTimeout(120);
    await page.evaluate((st) => document.querySelector(`.ok-room[data-style=${st}] .ok-room-foot button`).click(), id);
    await page.waitForTimeout(120);
    check(await page.evaluate(() => ['walls', 'floor', 'tables'].map(window.OKD.roomPart).join()) === [id, id, id].join(), `interior: "All" did not put on ${id}`);
  }
  for (const part of ['walls', 'floor', 'tables', 'cushions']) {
    await page.click(`.ok-tint-row[data-part=${part}] .ok-tint[data-tint=fuji]`);
    await page.waitForTimeout(120);
  }
  check(await page.evaluate(() => Object.values(window.OK_INIT.state.roomTint).every((t) => t === 'fuji')), 'interior: the colours did not stick');
  for (const id of await page.evaluate(() => [...document.querySelectorAll('.ok-outfit')].map((b) => b.dataset.outfit))) {
    await page.click(`.ok-outfit[data-outfit=${id}]`);
    await page.waitForTimeout(120);
    check(await page.evaluate(() => window.OKD.getOutfit()) === id, `interior: could not wear ${id}`);
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await page.close();

  // 1b2. a session ends: the golden guest is counted once, whether the kitchen just opened or was open
  page = await open(`${base}/anki_order.html?hour=11&noanim=1&guests=4&clean=1`, 'break');
  await page.waitForTimeout(800);
  const counts = await page.evaluate(() => {
    const n = () => Number((document.getElementById('ok-status').textContent.match(/(\d+) guests? waiting/) || [])[1] || 0);
    window.OK.onGuests(4);
    window.OK.onFocusDone({ credited: true });
    const opened = n();
    window.OK.onFocusDone({ credited: true, waiting: 5 });
    return [opened, n()];
  });
  check(counts.join() === '4,5', `break: the guests waiting read ${counts.join(' then ')}, not 4 then 5`);
  await page.close();

  // 1c. out through the doorway: stroll, fly up to space and back, tap whatever is there, once round, home again
  page = await open(`${base}/anki_order.html?hour=21&clean=1&rain=0&trees=160000&known=9000&animals=1&guests=4`, 'outside');
  await page.waitForTimeout(1200);
  const stage = await page.locator('#ok-canvas').boundingBox();
  const isOut = () => page.evaluate(() => window.OKD.scene() === 'out');
  for (let i = 0; i < 8 && !(await isOut()); i++) { await page.mouse.click(stage.x + (282 / 320) * stage.width, stage.y + (100 / 180) * stage.height); await page.waitForTimeout(900); }
  check(await isOut(), 'outside: the open doorway did not lead outside');
  await page.mouse.move(2, 2);
  const at0 = await page.evaluate(() => window.OKD.OUT.me.x);
  await page.waitForFunction((x) => window.OKD.OUT.me.x > x + 8, at0, { timeout: 15000 }).catch(() => problems.push('outside: you do not stroll by yourself'));
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => window.OKD.OUT.me.vx < -30, null, { timeout: 8000 }).catch(() => problems.push('outside: the left arrow does not walk left'));
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => window.OKD.OUT.me.alt > 60, null, { timeout: 15000 }).catch(() => problems.push('outside: the up arrow does not fly'));
  // (the rest at the test's own pace: `step` runs the clock)
  const flight = await page.evaluate(() => {
    const { OUT } = window.OKD;
    const seen = new Set();
    for (let i = 0; i < 40; i++) { window.OKD.step(30); window.OKD.hitAt(0, 0); seen.add(OUT.place().en); window.OKD.regions().filter((r) => r.click && !/shop|restaurant/i.test(r.label)).forEach((r) => r.click()); }
    return { alt: OUT.me.alt, seen: [...seen] };
  });
  await page.keyboard.up('ArrowUp');
  check(flight.alt === 3000 && flight.seen.includes('Stratosphere') && flight.seen.includes('The Moon'), `outside: flying up reached ${flight.alt} by way of ${flight.seen}`);
  const tour = await page.evaluate(() => {
    const { OUT } = window.OKD;
    const labels = new Set();
    for (const alt of [0, 96, 250, 460, 610, 800, 960, 1130, 1330, 1500, 1690, 1880, 2010, 2130, 2250, 2330, 2420, 2510, 2690, 2790, 3000]) {
      for (let x = 0; x < 3840; x += alt ? 640 : 160) {
        OUT.jumpTo(x, alt);
        window.OKD.step(2);
        window.OKD.hitAt(0, 0);
        window.OKD.regions().filter((r) => r.click && !/Your restaurant/.test(r.label)).forEach((r) => { labels.add(r.label.split('\n')[0].replace(/<b>.*?<\/b> ?/, '')); r.click(); });
      }
    }
    return { labels: [...labels], missing: OUT.LANDMARKS.map((m) => m.en).filter((n) => !labels.has(n)), out: window.OKD.scene() };
  });
  check(!tour.missing.length && tour.out === 'out', `outside: landmarks not found on the road: ${tour.missing}`);
  for (const what of ['Cloud dragon', 'Space diner', 'The rabbit in the moon', 'Comet', 'A lost flashcard', 'Deer', 'Fireworks', 'Orion, the hand drum']) check(tour.labels.includes(what), `outside: never met ${what}`);
  // nothing pops up as you point; a click puts up one name tag, and no speech bubble with it
  await page.evaluate(() => { window.OKD.OUT.jumpTo(440, 0); window.OKD.OUT.press('down', true); window.OKD.OUT.press('down', false); });
  await page.waitForTimeout(3600);
  const spotAt = await page.evaluate(() => { window.OKD.hitAt(0, 0); const r = window.OKD.regions().find((q) => /Stone lantern/.test(q.label)); return r && { x: r.x + r.w / 2, y: r.y + 6 }; });
  const pic = await page.locator('#ok-canvas').boundingBox();
  const px = spotAt && [pic.x + (spotAt.x / 320) * pic.width, pic.y + (spotAt.y / 180) * pic.height];
  check(px, 'outside: no stone lantern to point at');
  if (px) {
    await page.mouse.move(px[0], px[1]);
    await page.waitForTimeout(700);
    check(await page.locator('#ok-tip').isHidden(), 'outside: pointing at something put up a pop-up');
    await page.mouse.click(px[0], px[1]);
    check(await page.locator('#ok-tip').isVisible(), 'outside: a click showed no name tag');
    check(!/Click/.test(await page.locator('#ok-tip').innerText()), 'outside: the name tag says to click what was just clicked');
    check(await page.locator('#ok-bubble').isHidden(), 'outside: a click put up a tag and a bubble');
  }
  // the map: pick the moon and you drift up to it, then home again; any arrow key takes over
  const trip = await page.evaluate(() => {
    const { OUT, step } = window.OKD;
    const go = (key) => { const o = OUT.mapThings().find((q) => q.key === key || (q.sky && q.sky.k.id === key)); OUT.goTo(null, o); let n = 0; while (OUT.going() && n < 90) { step(30); n++; } return { n, alt: OUT.me.alt, x: OUT.me.x }; };
    const all = {};
    for (const id of ['moon', 'dragon', 'castle', 'saturn', 'comet', 'home']) all[id] = go(id);
    OUT.goTo(null, OUT.mapThings().find((q) => q.key === 'castle'));
    OUT.press('left', true); OUT.press('left', false);
    return { all, cancelled: !OUT.going() };
  });
  for (const [id, r] of Object.entries(trip.all)) check(r.n < 60, `outside: the map never got you to: ${id} ${JSON.stringify(r)}`);
  check(trip.all.moon.alt > 2900 && trip.all.home.alt === 0 && trip.cancelled, `outside: map trip went wrong ${JSON.stringify(trip)}`);
  if (process.env.TRIP) console.log(JSON.stringify(trip));
  // the map is there in the air, not on the ground, and its button folds it away
  await page.evaluate(() => { window.OKD.OUT.jumpTo(600, 0); });
  await page.waitForTimeout(700);
  check(await page.locator('#ok-out-card').isHidden() && await page.locator('#ok-out-mapbtn').isHidden(), 'outside: the map shows on the ground');
  await page.evaluate(() => { window.OKD.OUT.jumpTo(600, 400); });
  await page.waitForTimeout(700);
  check(await page.locator('#ok-out-card').isVisible(), 'outside: no map in the air');
  await page.locator('#ok-out-mapbtn').click();
  await page.waitForTimeout(500);
  check(await page.locator('#ok-out-card').isHidden(), 'outside: the map button did not fold the map away');
  await page.locator('#ok-out-mapbtn').click();
  await page.waitForTimeout(500);
  const card = await page.locator('#ok-out-map').boundingBox();
  await page.mouse.click(card.x + card.width / 2 - 20, card.y + card.height / 2 - 6); // (the near side of the road, left of the top)
  check(await page.evaluate(() => window.OKD.OUT.going()), 'outside: a click on the map did not set you off');
  await page.mouse.move(2, 2);
  // a firework in the air: you and the shell push off each other, and space doesn't stop you
  const shots = await page.evaluate(() => {
    const { OUT, step } = window.OKD;
    const me = OUT.me;
    const shoot = (alt, dx, dy) => {
      OUT.stopAll(); OUT.jumpTo(600, alt); me.rest = true; me.vx = 0; me.vy = 0;
      const before = [me.vx + me.kx, me.vy + me.ky];
      const p = OUT.launch({ x: OUT.anchor.x + dx, y: OUT.anchor.y + dy });
      const at = [me.vx + me.kx, me.vy + me.ky];
      const total = Math.hypot(4 * (at[0] - before[0]) + (p.vx - before[0]), 4 * (at[1] - before[1]) + (-p.vy - before[1]));
      step(40);
      const r = { kx: at[0], ky: at[1], total, moved: me.x - 600, rose: me.alt - alt };
      me.rest = false;
      return r;
    };
    return { right: shoot(300, 90, -16), down: shoot(300, 0, 80), space: shoot(2400, 90, -16) };
  });
  for (const r of Object.values(shots)) check(r.total < 0.01, `outside: momentum is not conserved ${JSON.stringify(shots)}`);
  check(shots.right.kx < -10 && shots.right.moved < -5 && shots.down.ky > 10 && shots.down.rose > 5, `outside: a firework did not push you back ${JSON.stringify(shots)}`);
  check(shots.space.moved < shots.right.moved * 1.5, `outside: space slowed you like air ${JSON.stringify(shots)}`);
  // every shape goes off, and its sparks balance out
  const shapes = await page.evaluate(() => {
    const { OUT, step } = window.OKD;
    return Object.keys(OUT.SHAPES).map((shape) => {
      const q = OUT.sparksOf(shape);
      OUT.launch({ x: OUT.anchor.x + 60, y: OUT.anchor.y - 20 }, shape); step(25); window.OKD.hitAt(0, 0);
      return { shape, n: q.length, off: Math.hypot(q.reduce((t, s) => t + s.x, 0), q.reduce((t, s) => t + s.y, 0)) };
    });
  });
  check(shapes.length === 6 && shapes.every((s) => s.n > 20 && s.off < 0.001), `outside: a firework shape is off ${JSON.stringify(shapes)}`);
  // and a real click on open sky launches one
  await page.evaluate(() => { window.OKD.OUT.stopAll(); window.OKD.OUT.jumpTo(600, 420); });
  await page.waitForTimeout(200);
  const open1 = await page.evaluate(() => { for (let y = 40; y < 150; y += 6) for (let x = 40; x < 280; x += 8) { const r = window.OKD.hitAt(x, y); if (!r && Math.abs(x - 145) > 40) return { x, y }; } return null; });
  await page.mouse.click(pic.x + (open1.x / 320) * pic.width, pic.y + (open1.y / 180) * pic.height);
  check(await page.evaluate(() => Math.hypot(window.OKD.OUT.me.kx, window.OKD.OUT.me.ky) > 5), 'outside: a click on open sky launched nothing');
  // once round the road is back where you started, with everyone still behind you
  const lap = await page.evaluate(() => { const { OUT } = window.OKD; OUT.jumpTo(3830, 0); OUT.press('right', true); window.OKD.step(30); OUT.press('right', false); return OUT.me.x; });
  check(lap >= 0 && lap < 300, `outside: a lap of the road ended at ${lap}`);
  // a review while you're out: the world counts it
  check(await page.evaluate(() => { const n = window.OKD.OUT.summary().nextTree; window.OK.onReviews(143); const m = window.OKD.OUT.summary().nextTree; return n === 0 || m === n - 1 || m > n; }), 'outside: a review did not count');
  // left open overnight: the count starts again, but nothing that grew is lost, and yesterday keeps its lantern
  const night = await page.evaluate(() => {
    const trees = () => window.OKD.OUT.summary().trees;
    window.OK.onReviews(900, '2031-05-01');
    const [t0, d0] = [trees(), window.OK_INIT.studyDays.slice(0, 2)];
    window.OK.onReviews(1, '2031-05-03');
    return { t0, t1: trees(), d0, d1: window.OK_INIT.studyDays.slice(0, 4) };
  });
  check(night.t1 >= night.t0 && night.d1[0] === 1 && night.d1[1] === 0 && night.d1[2] === 900, `outside: a new day went wrong ${JSON.stringify(night)}`);
  // a sync sends it all afresh, and the lanterns are dated by Anki's own day, whatever the clock says
  const dated = await page.evaluate(() => {
    window.OK.onRoad({ total: 5000, days: [3, 50, 20, 9], known: 400, today: 3, day: '2031-03-02' });
    window.OKD.OUT.jumpTo(100, 0); window.OKD.hitAt(0, 0);
    const label = window.OKD.regions().map((r) => r.label).find((l) => /· 20 reviews/.test(l)) || '';
    return { label, want: new Date(2031, 1, 28).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }), marks: window.OKD.OUT.summary().marks };
  });
  check(dated.label.includes(dated.want) && dated.marks === 7, `outside: after a sync ${JSON.stringify(dated)}`);
  // the on-screen arrows work from the keyboard too
  await page.focus('#ok-out [data-go="up"]');
  await page.keyboard.down('Enter');
  await page.waitForFunction(() => window.OKD.OUT.me.alt > 5, null, { timeout: 8000 }).catch(() => problems.push('outside: holding Enter on the Fly button did not fly'));
  await page.keyboard.up('Enter');
  await page.focus('#ok-canvas');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.OKD.scene() === 'in', null, { timeout: 8000 }).catch(() => problems.push('outside: Esc did not go back in'));
  await page.close();
  // the hemisphere setting turns the seasons round at once, indoors and out, and you stay where you were
  page = await open(`${base}/anki_order.html?hour=11&clean=1&trees=160000`, 'hemisphere');
  await page.waitForTimeout(1200);
  const seasonNow = () => page.evaluate(() => { window.OKD.hitAt(0, 0); const r = window.OKD.regions().find((q) => /Window\n/.test(q.label) || /Changes with the season/.test(q.label)); return r && r.label; });
  const setHemisphere = async (h) => { await page.click('#ok-t-set'); await page.selectOption('[name=hemisphere]', h); await page.evaluate(() => document.getElementById('ok-form').requestSubmit()); await page.waitForTimeout(400); };
  const indoorsNorth = await seasonNow();
  await setHemisphere('south');
  const indoorsSouth = await seasonNow();
  const opposite = { Winter: 'Summer', Summer: 'Winter', Spring: 'Autumn', Autumn: 'Spring' };
  const word = (l) => (/(Winter|Summer|Spring|Autumn)/.exec(l || '') || [])[1];
  check(word(indoorsNorth) && word(indoorsSouth) === opposite[word(indoorsNorth)], `hemisphere: the window went from ${indoorsNorth} to ${indoorsSouth}`);
  await page.evaluate(() => { window.OKD.goOut(true); window.OKD.step(30); window.OKD.OUT.jumpTo(1585, 0); });
  const outSouth = await seasonNow();
  await setHemisphere('north');
  const outNorth = await seasonNow();
  const still = await page.evaluate(() => window.OKD.OUT.me.x);
  check(outSouth && outNorth && outSouth !== outNorth && Math.abs(still - 1585) < 60, `hemisphere: outside went from ${outSouth} to ${outNorth}, at ${still}`);
  if (process.env.TRIP) console.log(word(indoorsNorth), word(indoorsSouth), outSouth, outNorth);
  await page.close();
  // on a first day there's little there yet, and nothing breaks
  page = await open(`${base}/anki_order.html?hour=10&clean=1&trees=0&days=0&known=0`, 'first day outside');
  await page.waitForTimeout(1200);
  await page.keyboard.press('o');
  await page.waitForFunction(() => window.OKD.scene() === 'out', null, { timeout: 8000 }).catch(() => problems.push('outside: the O key did not go out'));
  check(await page.evaluate(() => { window.OKD.step(60); window.OKD.hitAt(0, 0); const s = window.OKD.OUT.summary(); return s.marks === 0 && s.trees >= 1 && s.next.at === 100; }), 'outside: an empty history should give a few trees and no landmarks');
  await page.close();

  // 2. the starter chooser on a first visit
  page = await open(`${base}/anki_order.html?hour=10&fresh=1&noanim=1`, 'chooser');
  await page.waitForTimeout(1500);
  check(await page.evaluate(() => !!document.querySelector('.ok-starter-opt')), 'chooser: no starter pets shown');
  await page.close();

  // 3. the Stats window with the demo data
  page = await open(`${base}/stats_order.html?page=rev`, 'stats');
  await page.waitForTimeout(800);
  await page.close();

  await browser.close();
  server.close();
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log('kitchen page runs: guests claimed and paid, panels open, no script errors');
  process.exit(0); // (a connection the browser left open must not keep the test waiting)
}

main().catch((e) => { console.error(e); process.exit(1); });
