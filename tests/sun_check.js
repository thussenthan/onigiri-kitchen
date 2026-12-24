// Sunrise and sunset through the year (web/sun.js). Run: node tests/sun_check.js
'use strict';
process.env.TZ = 'America/New_York'; // (a clock with daylight saving)
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const win = { Date, Math };
win.window = win;
vm.createContext(win);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../onigiri_kitchen/web/sun.js'), 'utf8'), win);
const { times, hour, isNight } = win.OKSun;
const problems = [];
const check = (ok, what) => { if (!ok) problems.push(what); };
const near = (a, b, by) => Math.abs(a - b) <= by;

const dec = new Date(2026, 11, 21);
const jun = new Date(2026, 5, 21);
check(near(times(dec, false).set, 16.65, 0.2) && near(times(dec, false).rise, 7.35, 0.2), `December: ${JSON.stringify(times(dec, false))}`);
check(near(times(jun, false).set, 20.55, 0.2) && near(times(jun, false).rise, 5.45, 0.2), `June: ${JSON.stringify(times(jun, false))}`);
check(times(dec, true).set > times(jun, true).set, 'the south should have its long days in December');
check(isNight(hour(18, dec, false)) && !isNight(hour(18, jun, false)) && !isNight(hour(21, jun, false)), '6 pm is dark in December and light in June');
// every minute of the year: never jumps, never runs backwards, noon is day and 1 am is night
for (const south of [false, true]) for (let day = 0; day < 365; day++) {
  const d = new Date(2026, 0, 1 + day, 12);
  let last = null;
  for (let m = 0; m <= 1440; m += 5) {
    const s = hour(m / 60, d, south);
    const step = last === null ? 0 : ((s - last) % 24 + 24) % 24;
    if (!(s >= 0 && s < 24) || step > 0.2) { problems.push(`${d.toDateString()} ${m / 60}: ${last} to ${s}`); break; }
    last = s;
  }
  check(!isNight(hour(12, d, south)) && isNight(hour(1, d, south)), `${d.toDateString()}: noon or 1 am is wrong`);
}
if (problems.length) { console.error(problems.slice(0, 10).join('\n')); process.exit(1); }
console.log('the sun rises and sets through the year');
