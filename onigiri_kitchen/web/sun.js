/* Onigiri Kitchen - where the sun is. The art (sky colours, lanterns, "is it night?") is
   drawn for an even day: sunrise at 6, sunset at 18:30, dark by 19:30. This turns the real
   time into that day's, by the date, so it gets dark early in winter and late in summer.
   There's no location to go by: it's worked out for the middle latitudes (about 40°), in the
   northern or southern hemisphere, with daylight saving if the computer's clock has it. */
(function () {
  if (window.OKSun) return;

  const DAY = 864e5;
  // Sunrise and sunset on date `d`, in hours on the clock.
  function times(d, south) {
    const y = d.getFullYear();
    const n = (Date.UTC(y, d.getMonth(), d.getDate()) - Date.UTC(y, 0, 1)) / DAY; // day of the year
    const tilt = Math.cos(((n - 171) / 365.25) * Math.PI * 2) * (south ? -1 : 1);
    const length = 12.2 + 2.9 * tilt; // from about 9 h 20 to 15 h
    const winterOffset = Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset());
    const noon = 12 + (winterOffset - d.getTimezoneOffset()) / 60;
    return { rise: noon - length / 2, set: noon + length / 2 };
  }
  // The hour of the art's day at clock hour `h` (0 to 24) on date `d`.
  function hour(h, d, south) {
    const { rise, set } = times(d, south);
    // [on the clock, in the art]: dawn and dusk last as long as they do, noon and midnight stretch
    const at = [[set - 24, -5.5], [set - 22, -3.5], [rise - 1.5, 4.5], [rise + 1.5, 7.5], [set - 2, 16.5], [set + 2, 20.5], [rise + 22.5, 28.5], [rise + 25.5, 31.5]];
    for (let i = 0; i < at.length - 1; i++) {
      const [a, x] = at[i];
      const [b, z] = at[i + 1];
      if (h >= a && h <= b) return (((x + ((h - a) / (b - a)) * (z - x)) % 24) + 24) % 24;
    }
    return h;
  }
  const isNight = (sun) => sun < 5.5 || sun >= 19.5;
  function now(south) {
    const d = new Date();
    return hour(d.getHours() + d.getMinutes() / 60, d, south);
  }
  window.OKSun = { times, hour, now, isNight };
})();
