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
  for (const [part, x, y] of [['curtains', 15, 50], ['door', 277, 100]]) { // a tied-back curtain, the doorway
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
}

main().catch((e) => { console.error(e); process.exit(1); });
