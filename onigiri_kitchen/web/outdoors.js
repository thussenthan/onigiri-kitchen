/* Onigiri Kitchen - 散歩道, the world outside the door.
   A road that loops: walk far enough and you come back to your own shop. What grows along
   it comes from every card you've ever reviewed (trees, landmarks, animals), and the paper
   lanterns at the roadside are your study days, one a day. It follows the same clock, season
   and weather as the window, and up above it are the clouds, the stratosphere and space.

   kitchen.js calls OKOutdoors(kit) with its drawing helpers, and then update(dt) and
   render(ctx, top) while you're out. Everything is drawn in code, on the same 320x180 canvas. */
(function () {
  'use strict';

  const ROAD = 3840; // once round, in pixels
  const FEET = 160; // where your feet are on the road
  const BACK = 148; // where the things behind the road stand
  const SKY_TOP = 3000; // as high as the jetpack goes
  const AX = 146; // you stay about here on the screen; the world moves

  // ------------------------------------------------------------ what grows
  // One of each along the road, in this order. `at`: all-time reviews it arrives at.
  const LANDMARKS = [
    { id: 'jizo', at: 100, jp: '地蔵', en: 'Jizō statues', w: 44, h: 18 },
    { id: 'toro', at: 250, jp: '石灯籠', en: 'Stone lantern', w: 20, h: 32 },
    { id: 'nodate', at: 500, jp: '野点', en: 'Tea under a red umbrella', w: 50, h: 40 },
    { id: 'pond', at: 1000, jp: '鯉の池', en: 'Koi pond', w: 70, h: 14 },
    { id: 'bridge', at: 2000, jp: '太鼓橋', en: 'Arched bridge', w: 72, h: 24 },
    { id: 'torii', at: 3500, jp: '鳥居', en: 'Torii gate', w: 72, h: 60 },
    { id: 'shishi', at: 5000, jp: '鹿威し', en: 'Shishi-odoshi', w: 44, h: 24 },
    { id: 'chikurin', at: 7500, jp: '竹林', en: 'Bamboo grove', w: 84, h: 84 },
    { id: 'karesansui', at: 10000, jp: '枯山水', en: 'Rock garden', w: 88, h: 18 },
    { id: 'chashitsu', at: 15000, jp: '茶室', en: 'Tea house', w: 74, h: 50 },
    { id: 'fujidana', at: 20000, jp: '藤棚', en: 'Wisteria trellis', w: 78, h: 46 },
    { id: 'suisha', at: 30000, jp: '水車小屋', en: 'Water mill', w: 78, h: 46 },
    { id: 'senbon', at: 40000, jp: '千本鳥居', en: 'A thousand torii', w: 110, h: 54 },
    { id: 'onsen', at: 60000, jp: '温泉', en: 'Hot spring', w: 80, h: 24 },
    { id: 'pagoda', at: 80000, jp: '五重塔', en: 'Five-storey pagoda', w: 60, h: 100 },
    { id: 'castle', at: 100000, jp: '城', en: 'Castle', w: 104, h: 92 },
    { id: 'kinkaku', at: 150000, jp: '金閣', en: 'Golden pavilion', w: 96, h: 62 },
  ];
  LANDMARKS.forEach((m, i) => { m.x = 190 + i * 186; });

  // Little garden things, in the gaps between the landmarks, scattered so there's always one not far off.
  const GARDEN = [
    { id: 'iwa', at: 50, jp: '石組', en: 'Mossy rocks', w: 34, h: 15 },
    { id: 'kisetsu', at: 150, w: 26, h: 44 }, // changes with the season
    { id: 'tsukubai', at: 350, jp: '蹲踞', en: 'Water basin', w: 34, h: 20 },
    { id: 'endai', at: 750, jp: '縁台', en: 'Bench with tea', w: 38, h: 16 },
    { id: 'takegaki', at: 1500, jp: '竹垣', en: 'Bamboo fence', w: 56, h: 18 },
    { id: 'yukimi', at: 2700, jp: '雪見灯籠', en: 'Snow-viewing lantern', w: 26, h: 20 },
    { id: 'hokora', at: 4200, jp: '祠', en: 'Wayside shrine', w: 26, h: 28 },
    { id: 'iwa', at: 5500, jp: '石組', en: 'Mossy rocks', w: 34, h: 15 },
    { id: 'tanuki', at: 9000, jp: '信楽狸', en: 'Tanuki statue', w: 18, h: 24 },
    { id: 'ema', at: 12500, jp: '絵馬', en: 'Wishing plaques', w: 42, h: 28 },
    { id: 'kisetsu', at: 17500, w: 26, h: 44 },
    { id: 'kitsune', at: 25000, jp: '狐の像', en: 'Fox statues', w: 40, h: 22 },
    { id: 'tsukubai', at: 35000, jp: '蹲踞', en: 'Water basin', w: 34, h: 20 },
    { id: 'hokora', at: 50000, jp: '祠', en: 'Wayside shrine', w: 26, h: 28 },
    { id: 'yukimi', at: 70000, jp: '雪見灯籠', en: 'Snow-viewing lantern', w: 26, h: 20 },
    { id: 'endai', at: 90000, jp: '縁台', en: 'Bench with tea', w: 38, h: 16 },
  ];
  const KISETSU = { spring: ['鯉のぼり', 'Carp streamers'], summer: ['風鈴', 'Wind chimes'], autumn: ['案山子', 'Scarecrow'], winter: ['雪だるま', 'Snowman'] };
  GARDEN.forEach((m, i) => { m.x = 283 + ((i * 7) % 17) * 186; m.key = m.id + i; });

  // Trees: a few from the start, then ever more, quickly at first and slower later.
  // A tree keeps its place, and the kinds on offer when it was planted decide what it is,
  // so the variety grows along with the forest. Young ones are small and grow up.
  const FIRST_TREES = 8;
  const treesFor = (n) => FIRST_TREES + Math.min(340, Math.floor(1.1 * Math.sqrt(Math.max(0, n))));
  const plantedAt = (i) => (i < FIRST_TREES ? 0 : Math.ceil(Math.pow((i - FIRST_TREES + 1) / 1.1, 2)));
  const TREES = {
    pine: { at: 0, jp: '松', en: 'Pine' },
    maple: { at: 0, jp: '楓', en: 'Maple' },
    azalea: { at: 0, jp: '躑躅', en: 'Azalea', low: true },
    cedar: { at: 200, jp: '杉', en: 'Cedar' },
    hydrangea: { at: 400, jp: '紫陽花', en: 'Hydrangea', low: true },
    sakura: { at: 700, jp: '桜', en: 'Cherry' },
    bamboo: { at: 1200, jp: '竹', en: 'Bamboo' },
    ume: { at: 2000, jp: '梅', en: 'Plum' },
    ginkgo: { at: 3500, jp: '銀杏', en: 'Ginkgo' },
    camellia: { at: 6000, jp: '椿', en: 'Camellia', low: true },
    willow: { at: 10000, jp: '柳', en: 'Willow' },
    kusabana: { at: 0, jp: '草花', en: 'Wild flowers', low: true },
    karikomi: { at: 100, jp: '刈込', en: 'Clipped bushes', low: true },
    susuki: { at: 900, jp: '芒', en: 'Pampas grass', low: true },
    keyaki: { at: 1600, jp: '欅', en: 'Zelkova' },
    kobushi: { at: 2700, jp: '辛夷', en: 'Magnolia' },
    kaki: { at: 5000, jp: '柿', en: 'Persimmon' },
  };
  const FIRST_ANIMALS = 4;
  const animalsFor = (n) => FIRST_ANIMALS + Math.min(32, Math.floor(Math.sqrt(Math.max(0, n)) / 9));
  const animalAt = (i) => (i < FIRST_ANIMALS ? 0 : Math.pow((i - FIRST_ANIMALS + 1) * 9, 2));
  const ANIMALS = {
    frog: { at: 0, jp: '蛙', en: 'Frog', w: 10, h: 8 },
    duck: { at: 0, jp: '鴨', en: 'Duck', w: 14, h: 11 },
    squirrel: { at: 150, jp: '栗鼠', en: 'Squirrel', w: 13, h: 12 },
    turtle: { at: 600, jp: '亀', en: 'Turtle', w: 15, h: 9 },
    hare: { at: 1500, jp: '野兎', en: 'Wild hare', w: 14, h: 16 },
    deer: { at: 3000, jp: '鹿', en: 'Deer', w: 24, h: 28 },
    heron: { at: 6000, jp: '鷺', en: 'Heron', w: 16, h: 26 },
    monkey: { at: 12000, jp: '猿', en: 'Snow monkey', w: 14, h: 16 },
    boar: { at: 25000, jp: '猪', en: 'Wild boar', w: 20, h: 13 },
  };
  // Up in the sky. `alt` how high, `n` how many round the world, `p` how fast they pass by.
  const SKYLIFE = [
    { id: 'kite', at: 0, alt: 96, n: 5, p: 1, jp: '凧', en: 'Kite', w: 18, h: 24 },
    { id: 'swallow', at: 0, alt: 190, n: 5, p: 1, jp: '燕', en: 'Swallows', w: 34, h: 16 },
    { id: 'skylantern', at: 250, alt: 250, n: 9, p: 1, night: true, jp: '天灯', en: 'Sky lantern', w: 12, h: 14 },
    { id: 'balloon', at: 1000, alt: 350, n: 4, p: 1, jp: '気球', en: 'Onigiri balloon', w: 36, h: 52 },
    { id: 'cranes', at: 3000, alt: 460, n: 3, p: 1, jp: '鶴', en: 'Cranes', w: 54, h: 26 },
    { id: 'raijin', at: 5000, alt: 610, n: 3, p: 1, jp: '雷神', en: "Raijin's drums", w: 52, h: 30 },
    { id: 'dragon', at: 10000, alt: 800, n: 2, p: 0.6, jp: '龍', en: 'Cloud dragon', w: 96, h: 34 },
    { id: 'plane', at: 0, alt: 960, n: 3, p: 0.6, jp: '飛行機', en: 'Night flight home', w: 40, h: 14 },
    { id: 'sonde', at: 0, alt: 1130, n: 4, p: 0.6, jp: '気象気球', en: 'Weather balloon', w: 16, h: 34 },
    { id: 'satellite', at: 0, alt: 1880, n: 4, p: 0.5, jp: '人工衛星', en: 'Satellite', w: 34, h: 14 },
    { id: 'station', at: 20000, alt: 2130, n: 1, p: 0.2, jp: '宇宙食堂', en: 'Space diner', w: 84, h: 36 },
    { id: 'ufo', at: 40000, alt: 2330, n: 1, p: 0.2, jp: '未確認飛行おにぎり', en: 'Unidentified flying onigiri', w: 34, h: 24 },
    { id: 'card', at: 0, alt: 1330, n: 3, p: 0.5, jp: '迷子カード', en: 'A lost flashcard', w: 20, h: 26 },
    { id: 'rocket', at: 0, alt: 1500, n: 2, p: 0.5, jp: 'ロケット', en: 'Rocket', w: 18, h: 40 },
    { id: 'daruma', at: 500, alt: 1690, n: 2, p: 0.5, jp: '達磨隕石', en: 'Daruma meteorite', w: 22, h: 22 },
    { id: 'neko', at: 0, alt: 2010, n: 2, p: 0.4, jp: '宇宙猫', en: 'Astronaut cat', w: 26, h: 28 },
    { id: 'hayabusa', at: 2000, alt: 2250, n: 1, p: 0.25, jp: 'はやぶさ', en: 'Asteroid explorer', w: 60, h: 30 },
    { id: 'comet', at: 0, alt: 2420, n: 1, p: 0.25, jp: '彗星', en: 'Comet', w: 50, h: 24 },
    { id: 'kaguya', at: 7500, alt: 2790, n: 1, p: 0.2, jp: 'かぐや姫', en: 'Princess Kaguya, going home', w: 58, h: 32 },
    { id: 'dango', at: 0, alt: 2510, n: 1, p: 0.18, jp: '団子星', en: 'Dango planets', w: 70, h: 26 },
    { id: 'saturn', at: 0, alt: 2690, n: 1, p: 0.2, jp: '土星', en: 'Saturn', w: 56, h: 32 },
    { id: 'moon', at: 0, alt: 3000, n: 1, p: 0.15, jp: '月の兎', en: 'The rabbit in the moon', w: 88, h: 88 },
  ];
  // 星: a star for every STAR_CARDS cards you know by heart (due 21 days or more apart), and
  // constellations that join up as you learn more. Points are [x, y] on the star sheet.
  const STAR_CARDS = 20;
  const STAR_MAX = 420;
  const STAR_W = 480; // how wide the sheet of stars is before it repeats
  const starsFor = (known) => 12 + Math.min(STAR_MAX, Math.floor(Math.max(0, known) / STAR_CARDS));
  const CONSTELLATIONS = [
    { id: 'hokuto', at: 50, jp: '北斗七星', en: 'The Big Dipper', pts: [[30, 30], [44, 24], [57, 30], [70, 38], [74, 52], [94, 54], [96, 38]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]] },
    { id: 'subaru', at: 200, jp: '昴', en: 'Subaru, the Pleiades', pts: [[176, 22], [184, 18], [190, 24], [182, 28], [196, 19], [188, 32]], lines: [[0, 1], [1, 2], [2, 3], [3, 0], [2, 4], [3, 5]] },
    { id: 'ikari', at: 500, jp: '錨星', en: 'Cassiopeia, the anchor', pts: [[128, 50], [138, 64], [150, 52], [162, 66], [174, 56]], lines: [[0, 1], [1, 2], [2, 3], [3, 4]] },
    { id: 'tsuzumi', at: 1200, jp: '鼓星', en: 'Orion, the hand drum', pts: [[232, 20], [260, 24], [240, 42], [246, 44], [252, 46], [234, 68], [264, 70]], lines: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6]] },
    { id: 'tanabata', at: 3000, jp: '七夕', en: 'Orihime and Hikoboshi', pts: [[310, 22], [356, 58], [362, 20]], lines: [[0, 1], [1, 2], [2, 0]] },
    { id: 'onigiri', at: 6000, jp: 'おにぎり座', en: 'The Great Onigiri', pts: [[424, 16], [406, 48], [400, 62], [448, 62], [442, 48], [416, 62], [416, 50], [432, 50], [432, 62]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [5, 6], [6, 7], [7, 8]] },
  ];
  const ZONES = [
    [16, '散歩道', 'On the road'], [560, '空', 'Sky'], [900, '雲海', 'Sea of clouds'], [1250, '成層圏', 'Stratosphere'],
    [1600, '中間圏', 'Mesosphere'], [2050, '熱圏', 'Thermosphere'], [2840, '宇宙', 'Space'], [Infinity, '月', 'The Moon'],
  ];
  // the jetpack's height in pixels, and what that is for real, in km
  const KM = [[0, 0], [560, 3.8], [900, 12], [1250, 50], [1600, 85], [2050, 400], [2500, 36000], [3000, 384400]];

  const OKOutdoors = function (K) {
    const { W, H, C, rand, pick, clamp, lerp, shade, mix, SEASON, REDUCED_MOTION } = K;
    const R = (x, y, w, h, c) => K.R(x, y, w, h, c);
    const P = (x, y, c) => K.R(x, y, 1, 1, c);
    const E = (cx, cy, rx, ry, c) => K.ellipse(cx, cy, Math.max(0, Math.round(rx)), Math.max(0, Math.round(ry)), c);
    const line = (x0, y0, x1, y1, c) => K.line(x0, y0, x1, y1, c);
    const winter = SEASON === 'winter';
    const SNOW = '#f4f8fc';
    const hr = (i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }; // a steady "random"
    const golden = (i, k) => { const f = (i + 1) * (k || 0.6180339887); return f - Math.floor(f); }; // fills gaps evenly
    // how far x is from the camera, the short way round a loop of length `len`
    const near = (dx, len) => { const m = ((dx % len) + len) % len; return m > len / 2 ? m - len : m; };
    const fmt = (n) => Math.round(n).toLocaleString();
    const plural = (n, what) => `${fmt(n)} ${what}${n === 1 ? '' : 's'}`;

    let time = 0;
    let trees = [];
    let animals = [];
    let sky = [];
    let parts = [];
    let grown = { reviews: -1 };
    const me = { x: 34, alt: 0, kx: 0, ky: 0, vx: 0, vy: 0, dir: 1, rest: false, hop: 0, hopV: 0, happy: 0, blink: 2, pause: 0, thrust: false, step: 0 };
    let camAlt = 0;
    let friends = [];
    const lit = {}; // lanterns and lamps you've switched by hand
    const shake = {}; // things that wobble after a tap
    let shootT = 2;
    let fireT = 1;
    let night = false;
    let texts = [];
    const anchor = { x: AX, y: 110 }; // where your own speech bubble points

    const bridge = LANDMARKS.find((m) => m.id === 'bridge');
    const has = (m) => K.reviews() >= m.at;
    // the road rises over the arched bridge
    function lift(x) {
      if (!has(bridge)) return 0;
      const d = near(x - bridge.x, ROAD);
      return Math.abs(d) < 36 ? Math.round(12 * Math.cos((d / 36) * (Math.PI / 2))) : 0;
    }

    // ------------------------------------------------------- growing the world
    const GROVE = [ROAD - 345, ROAD - 80]; // the trees you see from the window, just beside the shop
    function reserved(x) {
      if (x < 160 || x > GROVE[0] - 14) return true;
      return LANDMARKS.some((m) => Math.abs(x - m.x) < m.w / 2 + 12) || GARDEN.some((m) => Math.abs(x - m.x) < m.w / 2 + 6);
    }
    const size = (from, n) => clamp(Math.floor(((n - from) / (150 + from * 0.12)) * 3), 0, 3);
    function grow() {
      const n = K.reviews();
      if (grown.reviews === n) return;
      const first = grown.reviews < 0;
      const before = grown;
      trees = [];
      const count = treesFor(n);
      for (let i = 0; i < count; i++) {
        const from = plantedAt(i);
        const kinds = Object.keys(TREES).filter((t) => TREES[t].at <= from);
        const x = golden(i) * ROAD;
        const back = i % 5 > 2 || reserved(x);
        const type = kinds[Math.floor(hr(i + 3) * kinds.length)];
        trees.push({ type, v: i % 3, s: i < FIRST_TREES ? Math.min(3, 1 + size(from, n)) : size(from, n), back, from,
          x: back ? golden(i, 0.7548776662) * ROAD * 0.6 : x, y: back ? 0 : -Math.floor(hr(i + 9) * 5), id: 't' + i });
      }
      // the window's own trees, at the same steps and in the same order
      K.FOREST.slice(0, K.forestSize()).forEach(([fx, type, hgt], i) => trees.push({ type, v: i % 3, s: hgt > 12 ? 3 : 2, back: false, x: GROVE[0] + 12 + fx * 3.15, y: 0, id: 'w' + i, from: K.FOREST_STEPS[i], window: true }));
      trees.sort((a, b) => a.y - b.y || a.s - b.s);
      const na = animalsFor(n);
      for (let i = animals.length; i < na; i++) {
        const from = animalAt(i);
        const kinds = Object.keys(ANIMALS).filter((t) => ANIMALS[t].at <= from);
        const kind = kinds[Math.floor(hr(i + 41) * kinds.length)];
        const x = 120 + golden(i, 0.5698402910) * (ROAD - 260);
        animals.push({ kind, home: x, x, dir: hr(i) < 0.5 ? 1 : -1, y: BACK + 1 + Math.floor(hr(i + 5) * 5), t: rand(0, 4), walk: false, react: 0, i });
      }
      animals.length = na;
      // (whoever is up there already stays where they've got to)
      const up = sky;
      sky = [];
      SKYLIFE.forEach((k, ki) => {
        if (n < k.at) return;
        const same = up.filter((e) => e.k === k);
        if (same.length) { sky.push(...same); return; }
        const len = ROAD * k.p;
        for (let i = 0; i < k.n; i++) sky.push({ k, x: (i / k.n + hr(ki * 7 + i) * (0.4 / k.n)) * len, alt: k.alt + (k.n > 1 ? (hr(ki * 13 + i) - 0.5) * 50 : 0), dir: hr(ki + i) < 0.5 ? 1 : -1, t: i * 2.3, react: 0 });
      });
      grown = { reviews: n, trees: trees.length, marks: LANDMARKS.filter(has).length };
      if (!first && before.reviews < n) {
        // something new while you were out here
        const fresh = LANDMARKS.filter((m) => m.at > before.reviews && m.at <= n).pop();
        if (fresh) K.bigToast(fresh.jp[0], `New outside: ${fresh.en}`, `You've reviewed ${fmt(fresh.at)} cards.`);
      }
    }
    const nextMark = () => LANDMARKS.find((m) => !has(m));
    function nextTree() {
      const n = K.reviews();
      const have = treesFor(n);
      return treesFor(1e9) > have ? Math.max(1, plantedAt(have) - n) : 0;
    }
    function summary() {
      grow();
      return { stars: starsFor(K.known()), trees: grown.trees, marks: grown.marks, nextTree: nextTree(), next: nextMark() || null };
    }

    // --------------------------------------------------------------- sprites
    // Trees are drawn once and kept: there can be a hundred of them in view.
    const kept = new Map();
    function sprite(key, w, h, draw) {
      let cv = kept.get(key);
      if (!cv) {
        cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        K.paintOn(cv.getContext('2d'), draw);
        kept.set(key, cv);
      }
      return cv;
    }
    const GREEN = { spring: ['#5f9a46', '#7fb95a', '#a4d472'], summer: ['#2f6a34', '#468a42', '#6aa852'], autumn: ['#6a7a3a', '#8a9448', '#a8ac58'], winter: ['#2f5a3a', '#43724a', '#5a8a58'] };
    const LEAF = {
      maple: { spring: GREEN.spring, summer: GREEN.summer, autumn: ['#9a2f22', '#d04a2c', '#f0803a'] },
      sakura: { spring: ['#e58fb0', '#f6b8cd', '#fde2ea'], summer: ['#3f7440', '#5a9a4a', '#80b860'], autumn: ['#a34f2a', '#c96f34', '#e39a4e'] },
      ginkgo: { spring: ['#7aa848', '#98c65c', '#bcdc7c'], summer: ['#4a8a3a', '#6aa84a', '#8cc460'], autumn: ['#c99a2a', '#ecc24a', '#fae28a'] },
      keyaki: { spring: ['#6f9e44', '#90bc58', '#b4d87a'], summer: ['#38733a', '#4f9048', '#74b25c'], autumn: ['#9a5a26', '#c47c34', '#dea254'] },
      kobushi: { spring: ['#d8cdd4', '#f4ecef', '#ffffff'], summer: GREEN.summer, autumn: ['#a08a3a', '#c4a848', '#dcc870'] },
      kaki: { spring: GREEN.spring, summer: ['#3a7038', '#558c44', '#7cae5a'], autumn: ['#8a4a26', '#b8662e', '#d88c40'] },
      ume: { spring: ['#5f9a46', '#7fb95a', '#a4d472'], summer: GREEN.summer, autumn: ['#a87a3a', '#c89a4a', '#dcb868'] },
    };
    // a clump of leaves: dark below, lit from the upper left, a few loose ones round the edge
    function clump(cx, cy, r, pal, seed) {
      E(cx, cy + 1, r, r * 0.72, pal[0]);
      E(cx - r * 0.1, cy, r * 0.88, r * 0.6, pal[1]);
      E(cx - r * 0.3, cy - r * 0.28, r * 0.45, r * 0.26, pal[2]);
      for (let i = 0; i < r; i++) {
        const a = hr(seed + i) * Math.PI * 2;
        const d = 0.55 + hr(seed + i * 3) * 0.5;
        P(cx + Math.cos(a) * r * d, cy + Math.sin(a) * r * 0.7 * d, pal[i % 3]);
      }
    }
    function bareBranches(x, y, len, ang, depth, col, tips) {
      const x1 = x + Math.cos(ang) * len;
      const y1 = y + Math.sin(ang) * len;
      line(x, y, x1, y1, col);
      if (depth > 2) line(x + 1, y, x1 + 1, y1, col);
      if (depth <= 0) { tips.push([x1, y1]); return; }
      tips.push([(x + x1) / 2, (y + y1) / 2 - 1]);
      bareBranches(x1, y1, len * 0.72, ang - 0.42 - hr(depth + x) * 0.2, depth - 1, col, tips);
      bareBranches(x1, y1, len * 0.72, ang + 0.42 + hr(depth + y) * 0.2, depth - 1, col, tips);
    }
    function paintTree(type, v, s) {
      const cx = 36;
      const by = 86;
      const h = [16, 31, 47, 61][s] + v * 3;
      const bark = type === 'sakura' || type === 'ume' ? '#5a4038' : '#5a3a22';
      const barkHi = shade(bark, 0.2);
      const seed = v * 31 + s * 7;
      const pal = (LEAF[type] || {})[SEASON];
      if (LEAF[type] && (!pal || (type === 'ume' && winter))) {
        // bare in winter; the plum flowers in the snow
        const tips = [];
        const tw = Math.max(1, s);
        R(cx - Math.floor(tw / 2), by - h * 0.42, tw, h * 0.42, bark);
        bareBranches(cx, by - h * 0.4, h * 0.24, -Math.PI / 2 - 0.12 + v * 0.12, s > 1 ? 3 : 2, bark, tips);
        tips.forEach(([tx, ty], i) => {
          if (type === 'kaki' && i % 3 === 0 && s) { R(tx - 1, ty, 3, 3, '#e8782a'); R(tx - 1, ty - 1, 3, 1, SNOW); } else if (type === 'ume') { if (i % 2) R(tx, ty, 2, 2, i % 3 ? '#e87a9a' : '#fbd3de'); else P(tx, ty - 1, SNOW); } else if (i % 2) R(tx - 1, ty - 1, 2, 1, SNOW);
        });
      } else if (LEAF[type]) {
        const tw = Math.max(1, Math.round(s * 1.3));
        for (let i = 0; i < h * 0.6; i++) { R(cx - Math.floor(tw / 2) + Math.round(Math.sin(i / 9 + v) * 1.2), by - i, tw, 1, bark); if (tw > 2) P(cx - Math.floor(tw / 2) + Math.round(Math.sin(i / 9 + v) * 1.2), by - i, barkHi); }
        const r = h * (type === 'ginkgo' ? 0.2 : type === 'keyaki' ? 0.3 : 0.26);
        const cy = by - h * 0.68;
        const tall = type === 'ginkgo' ? 1.35 : type === 'keyaki' ? 0.62 : 0.8;
        if (s > 1) { line(cx, by - h * 0.4, cx - r, cy + r * 0.4, bark); line(cx, by - h * 0.45, cx + r, cy + r * 0.3, bark); }
        clump(cx + r * 0.8, cy + r * 0.45, r * 0.85, pal, seed);
        clump(cx - r * 0.85, cy + r * 0.35, r * 0.9, pal, seed + 5);
        clump(cx + r * 0.35, cy - r * 0.35 * tall, r * 0.95, pal, seed + 9);
        clump(cx - r * 0.3, cy - r * 0.8 * tall, r * 0.8, pal, seed + 13);
        if (type === 'kaki' && SEASON === 'autumn' && s) for (let i = 0; i < 5 + s * 2; i++) { const a = hr(seed + i * 3) * 6.28; const d = 0.3 + hr(seed + i * 7) * 1.1; const fx = Math.round(cx + Math.cos(a) * r * d); const fy = Math.round(cy + Math.sin(a) * r * 0.8 * d); R(fx - 1, fy, 3, 3, '#f08a2c'); P(fx - 1, fy, '#ffc070'); P(fx, fy - 1, '#4a6a30'); }
      } else if (type === 'pine') {
        const lean = v === 1 ? -1 : 1;
        const at = (f) => cx + lean * Math.round(Math.sin(f * 3.4) * h * 0.09);
        for (let i = 0; i < h * 0.86; i++) { const f = i / h; const tw = Math.max(1, Math.round((s + 1) * (1 - f) * 1.1)); R(at(f) - tw / 2, by - i, tw, 1, bark); if (tw > 2) P(at(f) - tw / 2, by - i, barkHi); }
        const pads = [[0.95, 0, 0.2], [0.76, 0.2, 0.2], [0.68, -0.24, 0.21], [0.5, 0.26, 0.18]].slice(0, 2 + Math.min(2, s));
        pads.reverse().forEach(([f, dx, r]) => {
          const px = at(f) + dx * h * lean;
          const py = by - f * h;
          line(at(f - 0.08), by - (f - 0.08) * h, px, py + 1, bark);
          E(px, py + 1, r * h, r * h * 0.32, '#234a30');
          E(px, py, r * h - 1, r * h * 0.26, '#356b40');
          E(px - 1, py - r * h * 0.12, r * h * 0.6, r * h * 0.12, '#548c50');
          if (winter) E(px, py - r * h * 0.24, r * h * 0.7, r * h * 0.08, SNOW);
        });
      } else if (type === 'cedar') {
        R(cx - 1, by - 5, Math.max(1, s), 5, bark);
        const layers = 3 + s;
        for (let l = 0; l < layers; l++) {
          const top = by - h + (l * (h - 5)) / layers;
          const hh = ((h - 5) / layers) * 1.45;
          const w = 2 + ((l + 1) / layers) * h * 0.19;
          for (let r = 0; r < hh && top + r < by - 4; r++) {
            const hw = Math.round((r / hh) * w);
            R(cx - hw, top + r, hw * 2 + 1, 1, r > hh * 0.75 ? '#1f4a30' : '#2f6440');
            R(cx - hw, top + r, Math.max(1, Math.round(hw * 0.6)), 1, r > hh * 0.75 ? '#2a5a3a' : '#437c4c');
          }
          if (winter) for (let r = 0; r < hh * 0.35; r++) R(cx - Math.round((r / hh) * w), top + r, Math.round((r / hh) * w) * 2 + 1, 1, SNOW);
        }
      } else if (type === 'bamboo') {
        for (let i = 0; i < 3 + s; i++) {
          const x = cx - 8 + ((i * 7 + v * 3) % 17);
          const hh = h * (0.8 + hr(seed + i) * 0.45);
          stalk(x, by, hh, i % 2 ? '#7fae5a' : '#94bf68', seed + i);
        }
      } else if (type === 'willow') {
        const tw = Math.max(1, s);
        R(cx - 1, by - h * 0.7, tw, h * 0.7, bark);
        const col = winter ? ['#8a7a5a', '#a08f6a', '#b8a880'] : SEASON === 'autumn' ? ['#a8a042', '#c4b84e', '#dcd06c'] : ['#6a9a48', '#86b85a', '#a8d078'];
        if (!winter) clump(cx, by - h * 0.8, h * 0.2, col, seed);
        for (let i = -6; i <= 6; i++) {
          const sx = cx + i * h * 0.05;
          const top = by - h * (0.92 - Math.abs(i) * 0.03);
          const len = h * (0.5 + hr(seed + i) * 0.22);
          for (let r = 0; r < len; r++) P(sx + Math.sign(i) * Math.sqrt(r) * 0.8, top + r, col[(r + i + 6) % 7 === 0 ? 2 : Math.abs(i) % 2]);
        }
      } else if (type === 'karikomi') {
        // rounds, clipped smooth, one tucked behind the next
        const g = winter ? ['#2a5236', '#3d6c46', '#568656'] : [shade(GREEN[SEASON][0], -0.1), GREEN[SEASON][0], GREEN[SEASON][1]];
        [[-0.9, 0.75], [1, 0.85], [0.05, 1.1]].slice(3 - Math.min(3, 1 + s)).forEach(([dx, k], i) => {
          const r = Math.round((5 + s * 1.7) * k);
          const x = cx + Math.round(dx * (5 + s * 2.2)) * (v % 2 ? -1 : 1);
          for (let y = 0; y < r; y++) { const hw = Math.round(r * 1.25 * Math.sqrt(1 - ((r - y) / (r + 0.5)) ** 2)); R(x - hw, by - r + y, hw * 2 + 1, 1, y > r * 0.72 ? g[0] : g[1]); if (y < r * 0.5) R(x - hw + 1, by - r + y, Math.max(1, hw), 1, winter && y < 2 ? SNOW : g[2]); }
          if (i === 2 && v === 2 && SEASON === 'spring') for (let k2 = 0; k2 < 6; k2++) P(x - r + hr(seed + k2) * r * 2, by - 2 - hr(seed + k2 * 3) * r * 0.6, '#f58ab4');
        });
      } else if (type === 'susuki') {
        const g = SEASON === 'autumn' || winter ? ['#a89050', '#c4ac68'] : ['#5f9a46', '#8cc05e'];
        const n = 7 + s * 3;
        const hh = 9 + s * 4 + v;
        for (let i = 0; i < n; i++) {
          const lean = ((i / (n - 1)) - 0.5) * 2;
          const l = hh * (0.7 + hr(seed + i) * 0.4);
          for (let k = 0; k < l; k++) P(cx + lean * (2 + (k / l) ** 2 * hh * 0.55), by - k, g[i % 2]);
          if ((SEASON === 'autumn' || winter) && i % 2 === 0) for (let k = 0; k < 5; k++) { const f = 1 + k * 0.06; R(cx + lean * (2 + f * f * hh * 0.55), by - l - k + 1 + (k > 3 ? 1 : 0), k % 2 ? 2 : 1, 1, k % 2 ? '#f6ecd4' : '#e4d2ac'); }
        }
      } else if (type === 'kusabana') {
        // a patch of whatever is in flower
        const n = 5 + s * 3;
        for (let i = 0; i < n; i++) {
          const x = cx + Math.round(((i / (n - 1)) - 0.5) * (12 + s * 6));
          const l = Math.round((winter ? 2 : 5 + s * 1.5) + hr(seed + i) * 4);
          R(x, by - l, 1, l, i % 2 ? '#4f8a3e' : '#6aa850');
          if (SEASON !== 'autumn') P(x + (i % 2 ? 1 : -1), by - Math.ceil(l / 2), '#6aa850');
          const t = by - l;
          if (SEASON === 'spring') { R(x - 1, t - 1, 3, 2, '#f6d63c'); P(x, t - 2, '#fbe98a'); } // nanohana
          else if (SEASON === 'summer') { const c = [['#6a4ab8', '#a08ae0'], ['#4a68c8', '#90acf0'], ['#f0ecf8', '#ffffff']][(i + v) % 3]; R(x - 1, t - 2, 3, 2, c[0]); P(x - 2, t, c[0]); P(x + 2, t, c[0]); P(x, t - 3, c[1]); P(x, t - 1, '#f6d63c'); } // irises
          else if (SEASON === 'autumn') { R(x - 1, t - 1, 3, 2, '#d8302a'); P(x - 3, t - 2, '#e8483a'); P(x + 3, t - 2, '#e8483a'); P(x - 2, t - 3, '#f07060'); P(x + 2, t - 3, '#f07060'); P(x, t - 3, '#e8483a'); } // spider lilies
          else { R(x - 1, t - 1, 3, 2, '#f2c42e'); P(x, t - 1, '#fbe98a'); } // adonis, out through the snow
        }
      } else {
        // shrubs: azalea, hydrangea, camellia
        const r = 5 + s * 2.2 + v * 0.6;
        const g = winter && type === 'hydrangea' ? ['#7a6a4a', '#948260', '#a89874'] : type === 'camellia' ? ['#1f4a30', '#2f6440', '#4a8252'] : GREEN[SEASON];
        const cy = by - r * 0.62;
        clump(cx + r * 0.6, cy + 1, r * 0.75, g, seed);
        clump(cx - r * 0.5, cy, r * 0.9, g, seed + 3);
        const bloom = type === 'azalea' ? (SEASON === 'spring' ? ['#e0508a', '#f58ab4'] : null)
          : type === 'hydrangea' ? (SEASON === 'summer' ? [['#5a78d0', '#9ab4f0'], ['#8a60c0', '#c0a0ec'], ['#d078a8', '#f0b4d0']][v] : SEASON === 'spring' ? ['#a8c890', '#c8dcb0'] : null)
            : winter || SEASON === 'spring' ? ['#c8304a', '#f07888'] : null;
        if (bloom) for (let i = 0; i < 4 + s * 3; i++) {
          const a = hr(seed + i * 5) * Math.PI * 2;
          const d = Math.sqrt(hr(seed + i * 9)) * 0.85;
          const bx = cx + Math.cos(a) * r * 1.25 * d;
          const y1 = cy + Math.sin(a) * r * 0.6 * d;
          if (type === 'hydrangea') { E(bx, y1, 2, 1, bloom[0]); R(bx - 1, y1 - 1, 2, 1, bloom[1]); } else { R(bx - 1, y1, 2, 2, bloom[0]); P(bx, y1, type === 'camellia' ? '#f2cf3a' : bloom[1]); }
        }
        if (winter) { E(cx - r * 0.5, cy - r * 0.55, r * 0.55, 1, SNOW); E(cx + r * 0.7, cy - r * 0.35, r * 0.4, 1, SNOW); }
      }
    }
    function stalk(x, by, h, col, seed) {
      R(x, by - h, 2, h, col);
      R(x, by - h, 1, h, shade(col, 0.25));
      for (let j = 6; j < h; j += 7) R(x, by - j, 2, 1, '#4f7a3a');
      for (let i = 0; i < 5; i++) {
        const ly = by - h * (0.62 + hr(seed + i) * 0.42);
        const d = i % 2 ? 1 : -1;
        for (let r = 0; r < 5; r++) R(x + d * r + (d > 0 ? 1 : 0), ly + Math.floor(r / 2), 2, 1, i % 3 ? '#5a9a46' : '#7ab858');
      }
      if (winter) R(x - 1, by - h - 1, 4, 1, SNOW);
    }
    const treeCanvas = (t) => sprite(`${t.type}${t.v}${t.s}${t.back ? 'b' : ''}`, 72, 88, (ctx) => {
      paintTree(t.type, t.v, t.back ? Math.max(0, t.s - 1) : t.s);
      if (t.back) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = winter ? 'rgba(214,226,238,0.42)' : 'rgba(196,216,222,0.36)'; ctx.fillRect(0, 0, 72, 88); ctx.globalCompositeOperation = 'source-over'; }
    });

    // ------------------------------------------------------------ landmarks
    // Each draws itself standing at (x, by); some answer a tap with more than a wobble.
    const STONE = '#8f918e';
    const STONE_HI = '#b0b2ae';
    const STONE_DK = '#6a6c6a';
    const RED = '#c8412f';
    const RED_DK = '#8f2c20';
    const ROOF = '#4a5262';
    const ROOF_HI = '#6a7488';
    const PLASTER = '#f3ecdc';
    const lampOn = (id) => (lit[id] == null ? night : lit[id]);
    const wob = (id, amp) => (shake[id] > 0 ? Math.round(Math.sin(shake[id] * 26) * (amp || 1)) : 0);
    // a tiled roof: wide eaves that turn up at the ends
    function roof(cx, y, half, h, col, hi) {
      for (let r = 0; r < h; r++) {
        const hw = Math.round(lerp(half * 0.35, half, Math.pow((r + 1) / h, 0.8)));
        R(cx - hw, y + r, hw * 2 + 1, 1, r % 2 ? col : hi);
      }
      R(cx - half - 1, y + h - 2, 2, 1, hi);
      R(cx + half, y + h - 2, 2, 1, hi);
      R(cx - half, y + h, half * 2 + 1, 1, shade(col, -0.35));
      if (winter) { R(cx - half * 0.35, y - 1, half * 0.7, 1, SNOW); for (let r = 0; r < h * 0.5; r++) R(cx - Math.round(lerp(half * 0.35, half, Math.pow((r + 1) / h, 0.8))), y + r, Math.round(lerp(half * 0.35, half, Math.pow((r + 1) / h, 0.8))) * 2 + 1, 1, SNOW); }
    }
    function gate(cx, by, w, h) {
      const hw = Math.round(w / 2);
      const post = Math.max(1, Math.round(w / 14));
      const px = Math.round(hw * 0.68);
      R(cx - px - post / 2, by - h + 3, post, h - 3, RED);
      R(cx + px - post / 2, by - h + 3, post, h - 3, RED);
      if (post > 2) { R(cx - px - post / 2, by - h + 3, 1, h - 3, '#e0604b'); R(cx + px - post / 2, by - h + 3, 1, h - 3, '#e0604b'); R(cx - px - post / 2 - 1, by - 4, post + 2, 4, '#2b2320'); R(cx + px - post / 2 - 1, by - 4, post + 2, 4, '#2b2320'); }
      R(cx - hw * 0.82, by - h * 0.74, hw * 1.64, post, RED_DK);
      R(cx - hw, by - h, hw * 2, post + 1, RED);
      R(cx - hw - 1, by - h - 1, hw * 2 + 2, Math.max(1, post - 1), '#2b2320');
      P(cx - hw - 1, by - h - 2, '#2b2320'); P(cx + hw, by - h - 2, '#2b2320');
      if (winter) R(cx - hw, by - h - 2, hw * 2, 1, SNOW);
    }
    const LANDMARK_ART = {
      jizo(x, by) {
        [-13, 0, 13].forEach((dx, i) => {
          const cx = x + dx;
          const y = by - (shake.jizo > 0 && Math.floor(time * 6) % 3 === i ? 1 : 0);
          R(cx - 5, by - 2, 11, 2, STONE_DK);
          R(cx - 3, y - 10, 7, 8, STONE); R(cx - 3, y - 10, 2, 8, STONE_HI);
          E(cx, y - 12, 3, 3, STONE); P(cx - 2, y - 14, STONE_HI);
          P(cx - 1, y - 12, C.ink); P(cx + 1, y - 12, C.ink);
          R(cx - 3, y - 9, 7, 2, RED); R(cx - 2, y - 7, 5, 1, RED);
          if (winter) R(cx - 2, y - 16, 5, 1, SNOW);
          if (shake.jizo > 0) K.miniOnigiri(cx - 2, by - 5);
        });
      },
      toro(x, by) {
        const on = lampOn('toro');
        R(x - 7, by - 3, 15, 3, STONE_DK); R(x - 5, by - 5, 11, 2, STONE);
        R(x - 2, by - 15, 5, 10, STONE); R(x - 2, by - 15, 1, 10, STONE_HI);
        R(x - 6, by - 17, 13, 2, STONE); R(x - 4, by - 24, 9, 7, STONE);
        R(x - 2, by - 23, 5, 5, on ? '#ffd27a' : '#3a3c3a');
        R(x, by - 23, 1, 5, STONE_DK);
        R(x - 8, by - 26, 17, 2, STONE_DK); R(x - 6, by - 28, 13, 2, STONE); R(x - 3, by - 30, 7, 2, STONE_HI); R(x, by - 32, 1, 2, STONE);
        if (winter) { R(x - 6, by - 29, 13, 1, SNOW); R(x - 3, by - 31, 7, 1, SNOW); }
        if (on) glow(x, by - 21, 18);
      },
      nodate(x, by) {
        const w = wob('nodate');
        R(x + 13, by - 34, 1, 34, '#6b4a2e');
        for (let r = 0; r < 9; r++) R(x + 13 - Math.round(4 + r * 2.1) + w, by - 40 + r, Math.round(4 + r * 2.1) * 2 + 1, 1, r === 8 ? RED_DK : r % 3 === 2 ? '#d85a44' : RED);
        R(x + 12 + w, by - 42, 3, 2, C.gold);
        for (let i = -2; i <= 2; i++) R(x + 13 + i * 9 + w, by - 31, 1, 2, '#fbf7ee');
        R(x - 22, by - 9, 34, 3, RED); R(x - 22, by - 9, 34, 1, '#e0604b'); R(x - 22, by - 6, 34, 2, RED_DK);
        R(x - 20, by - 4, 2, 4, C.woodDk); R(x + 8, by - 4, 2, 4, C.woodDk);
        R(x - 16, by - 12, 5, 3, '#4a5a4a'); R(x - 15, by - 12, 3, 1, '#9ac46a'); // matcha
        R(x - 6, by - 10, 9, 1, '#fbf7ee'); [['#f2a9c0', -5], ['#fbf7ee', -2], ['#9ac46a', 1]].forEach(([c, dx]) => R(x + dx, by - 12, 2, 2, c)); // dango
        if (Math.random() < 0.05) puff(x - 13, by - 14, 'steam');
      },
      pond(x, by) {
        E(x, by - 4, 35, 5, STONE_DK);
        E(x, by - 4, 32, 4, winter ? '#8fb4c8' : night ? '#3a5a80' : '#5a9ab8');
        E(x - 6, by - 5, 18, 1, winter ? '#b8d4e0' : night ? '#4f74a0' : '#8cc4d8');
        const spl = shake.pond > 0;
        for (let i = 0; i < 4; i++) {
          const a = time * (0.25 + i * 0.06) + i * 1.7;
          const kx = x + Math.round(Math.cos(a) * (12 + i * 4));
          const ky = by - 4 + Math.round(Math.sin(a) * 2);
          const d = Math.sin(a) > 0 ? -1 : 1;
          const up = spl && i === 1 ? Math.round(Math.sin(clamp(shake.pond, 0, 1) * Math.PI) * 14) : 0;
          const col = ['#f0803a', '#fbf7ee', '#e0a13a', '#d8402f'][i];
          R(kx - 2, ky - up, 5, 2, col); P(kx - 3 * d, ky - up, shade(col, -0.15)); P(kx + d, ky - up, i === 1 ? '#d8402f' : '#fbf7ee');
        }
        if (!winter) { E(x + 20, by - 5, 3, 1, '#4f8a46'); E(x - 24, by - 3, 3, 1, '#4f8a46'); if (SEASON === 'summer') { R(x + 19, by - 8, 3, 2, '#f2a9c0'); P(x + 20, by - 9, '#fbd8e4'); } }
        [[-33, 3], [-20, 2], [30, 3], [10, 2]].forEach(([dx, r]) => { E(x + dx, by - (Math.abs(dx) > 25 ? 3 : 0), r, r - 1, STONE); P(x + dx - 1, by - r - (Math.abs(dx) > 25 ? 2 : -1), STONE_HI); });
      },
      bridge() { /* (drawn with the road: see drawStream) */ },
      torii(x, by) {
        gate(x + wob('torii', 0.6), by, 70, 58);
        // the rice-straw rope, with paper streamers
        for (let i = -17; i <= 17; i++) R(x + i, by - 38 + Math.round((1 - (i / 17) ** 2) * 4), 1, 2, i % 3 ? '#d8b868' : '#b8944a');
        [-10, 0, 10].forEach((dx) => { const y = by - 36 + Math.round((1 - (dx / 17) ** 2) * 4); R(x + dx, y + 1, 2, 2, '#ffffff'); R(x + dx + 1, y + 3, 2, 2, '#ffffff'); R(x + dx, y + 5, 2, 2, '#ffffff'); });
        R(x - 4, by - 53, 9, 9, '#2b2320'); R(x - 3, by - 52, 7, 7, C.gold);
      },
      shishi(x, by) {
        // water fills the bamboo until it tips: tok
        const cyc = shake.shishi > 0 ? 5.4 + (0.9 - shake.shishi) : time % 6;
        const down = cyc > 5.4;
        E(x + 8, by - 2, 14, 3, STONE_DK); E(x + 8, by - 3, 11, 2, '#6aa4bc'); E(x + 6, by - 3, 5, 1, '#a4d0e0');
        R(x - 18, by - 22, 2, 22, '#94bf68'); R(x - 18, by - 20, 12, 2, '#7fae5a'); // spout
        for (let i = 0; i < 9; i++) P(x - 6, by - 18 + ((i * 2 + Math.floor(time * 14)) % 8), '#cfe8f2');
        R(x - 1, by - 12, 2, 12, '#6b4a2e');
        const a = down ? 0.55 : -0.42;
        for (let i = -11; i <= 11; i++) R(x + Math.cos(a) * i, by - 10 + Math.sin(a) * i, 2, 3, i === -4 || i === 5 ? '#4f7a3a' : '#a8c878');
        if (winter) E(x + 18, by - 5, 3, 1, SNOW);
      },
      chikurin(x, by) {
        for (let i = 0; i < 17; i++) {
          const sx = x - 40 + ((i * 29) % 81);
          const hh = 58 + hr(i) * 24;
          const s = shake.chikurin > 0 ? Math.sin(time * 9 + i) * 1.5 : Math.sin(time * 0.8 + i * 0.6) * 0.7;
          const cv = sprite('stalk' + (i % 6), 24, 90, () => stalk(11, 88, 60 + (i % 6) * 4, i % 2 ? '#6f9e4e' : '#8aba60', i));
          K.blit(cv, Math.round(sx + s) - 12, by - 88 + Math.round(60 + (i % 6) * 4 - hh > 0 ? 6 : 0) - (i % 3));
        }
      },
      karesansui(x, by) {
        E(x, by - 4, 44, 6, '#8a7a5a'); E(x, by - 4, 42, 5, winter ? '#f4f6f8' : '#ece6d8');
        const cr = winter ? '#d4dce4' : '#cfc6b2';
        for (let r = -3; r <= 3; r += 2) for (let i = -38; i < 38; i++) if (Math.abs(i) < 42 * Math.sqrt(1 - (r / 5.5) ** 2) - 2) P(x + i, by - 4 + r + (shake.karesansui > 0 ? Math.round(Math.sin(i / 4 + time * 6)) : Math.round(Math.sin(i / 7) * 0.6)), cr);
        [[-20, 9, 6], [-9, 5, 4], [18, 11, 5]].forEach(([dx, h, r]) => { for (let i = 0; i < h; i++) R(x + dx - Math.round(r * Math.sqrt(1 - (i / h) ** 2)), by - 4 - i, Math.round(r * Math.sqrt(1 - (i / h) ** 2)) * 2 + 1, 1, i > h * 0.6 ? STONE_HI : STONE); E(x + dx, by - 3, r + 2, 1, winter ? SNOW : '#6f9a5c'); });
      },
      chashitsu(x, by) {
        const on = lampOn('chashitsu');
        R(x - 28, by - 28, 57, 28, '#d8c49a'); R(x - 28, by - 28, 57, 1, C.woodDk);
        R(x - 28, by - 3, 57, 3, C.woodMd);
        [-28, -8, 12, 28].forEach((dx) => R(x + dx, by - 28, 1, 28, C.woodDk));
        E(x - 18, by - 15, 6, 6, C.woodDk); E(x - 18, by - 15, 5, 5, on ? '#ffdf9a' : '#f3e6c8'); R(x - 18, by - 20, 1, 11, C.wood); R(x - 23, by - 15, 11, 1, C.wood);
        R(x - 6, by - 21, 17, 18, on ? '#ffdf9a' : '#f3e6c8'); for (let i = 0; i < 17; i += 4) R(x - 6 + i, by - 21, 1, 18, C.wood); R(x - 6, by - 12, 17, 1, C.wood);
        R(x + 16, by - 12, 9, 9, C.woodDk); R(x + 17, by - 11, 7, 8, '#6b4a2e'); // the little crawl-in door
        for (let r = 0; r < 19; r++) { const hw = 13 + Math.round(r * 1.35); R(x - hw, by - 47 + r, hw * 2 + 1, 1, winter && r < 9 ? SNOW : r % 3 ? '#a88a54' : '#8f7444'); }
        R(x - 14, by - 49, 29, 3, winter ? SNOW : '#6b5430');
        if (on) glow(x - 4, by - 14, 26);
      },
      fujidana(x, by) {
        [-34, -11, 12, 34].forEach((dx) => R(x + dx, by - 40, 2, 40, C.woodMd));
        R(x - 38, by - 42, 77, 2, C.wood); R(x - 38, by - 46, 77, 1, C.woodLt);
        for (let i = -36; i < 38; i += 7) R(x + i, by - 46, 1, 5, C.woodLt);
        const pal = SEASON === 'spring' ? ['#8a68c0', '#a98adc', '#d0baf0'] : winter ? null : GREEN[SEASON];
        for (let i = -35; i < 38; i += 4) {
          const len = pal ? 9 + Math.round(hr(i + 50) * 12) : 5;
          const s = Math.round(Math.sin(time * 1.3 + i * 0.4) * (shake.fujidana > 0 ? 2 : 0.6));
          for (let r = 0; r < len; r++) {
            if (pal) R(x + i + Math.round((r / len) * s) - (r < len * 0.6 ? 1 : 0), by - 40 + r, r < len * 0.6 ? 3 : 1, 1, pal[(r + i + 70) % 3]);
            else if (r < 3) P(x + i, by - 40 + r, '#8a7a5a');
          }
          if (pal) R(x + i - 2, by - 44, 5, 3, GREEN[SEASON][Math.abs(i) % 3]); else R(x + i - 2, by - 47, 5, 1, SNOW);
        }
        R(x - 6, by - 7, 14, 2, C.woodLt); R(x - 5, by - 5, 1, 5, C.woodDk); R(x + 6, by - 5, 1, 5, C.woodDk);
      },
      suisha(x, by) {
        R(x - 34, by - 26, 42, 26, '#b8996a'); for (let i = 0; i < 26; i += 5) R(x - 34, by - i, 42, 1, '#9a7c50');
        R(x - 26, by - 18, 10, 18, C.woodDk); R(x - 8, by - 19, 9, 8, lampOn('suisha') ? '#ffdf9a' : '#4a3a2a'); R(x - 4, by - 19, 1, 8, C.wood);
        roof(x - 13, by - 41, 27, 14, '#8f7444', '#a88a54');
        const wx = x + 20;
        const wy = by - 17;
        const spin = time * (shake.suisha > 0 ? 4 : 0.7);
        for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; R(wx + Math.cos(a) * 16, wy + Math.sin(a) * 16, 2, 2, C.wood); }
        for (let i = 0; i < 8; i++) { const a = spin + (i / 8) * Math.PI * 2; line(wx, wy, wx + Math.cos(a) * 16, wy + Math.sin(a) * 16, C.woodMd); R(wx + Math.cos(a) * 17 - 1, wy + Math.sin(a) * 17 - 1, 4, 3, C.woodLt); }
        R(wx - 1, wy - 1, 4, 4, C.woodDk);
        E(wx, by - 1, 21, 2, night ? '#3a5a80' : '#5a9ab8'); R(wx - 10 + Math.round(Math.sin(time * 5) * 3), by - 2, 9, 1, '#d4ecf4');
      },
      senbon(x, by) {
        // gate after gate up the hill, the far ones first
        for (let r = 0; r < 14; r++) { const hw = Math.round(44 * Math.sqrt(1 - ((14 - r) / 14.5) ** 2)); R(x + 22 - hw, by - 14 + r, hw * 2, 1, r < 2 ? GRASS[2] : GRASS[0]); }
        for (let i = 6; i >= 0; i--) gate(x - 26 + i * 11 + wob('senbon' + (Math.floor(time * 10) % 7 === i ? '' : 'x')), by - i * 2.1, 50 - i * 5, 48 - i * 4.6);
      },
      onsen(x, by) {
        E(x, by - 4, 40, 7, STONE_DK); E(x, by - 4, 35, 5, '#7fc4c0'); E(x - 5, by - 5, 22, 2, '#b4e2dc');
        for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2; E(x + Math.cos(a) * 38, by - 4 + Math.sin(a) * 6, 4, 2, i % 2 ? STONE : STONE_HI); }
        [[-15, 0], [2, 1], [18, 0]].forEach(([dx, w], i) => {
          const y = by - 7 - (shake.onsen > 0 ? Math.round(Math.abs(Math.sin(time * 7 + i)) * 2) : 0) + Math.round(Math.sin(time * 1.4 + i) * 0.6);
          E(x + dx, y - 3, 4, 4, '#a08468'); E(x + dx, y - 3, 2, 3, '#e8a08c');
          P(x + dx - 1, y - 4, C.ink); P(x + dx + 1, y - 4, C.ink); R(x + dx - 2, y - 8, 5, 2, w ? '#fbf7ee' : '#f2a9c0');
        });
        if (Math.random() < 0.25) puff(x + rand(-28, 28), by - 9, 'steam');
      },
      pagoda(x, by) {
        const on = lampOn('pagoda');
        R(x - 24, by - 4, 49, 4, STONE); R(x - 24, by - 4, 49, 1, STONE_HI);
        for (let i = 0; i < 5; i++) {
          const y = by - 4 - i * 17;
          const hw = 17 - i * 2;
          R(x - hw, y - 11, hw * 2 + 1, 11, i % 2 ? PLASTER : '#f7f1e4');
          for (let d = -hw; d <= hw; d += Math.max(4, Math.round(hw / 2))) R(x + d, y - 11, 1, 11, RED);
          R(x - 3, y - 9, 7, 9, i ? RED_DK : C.woodDk); if (on) R(x - 2, y - 8, 5, 6, '#ffd27a');
          R(x - hw - 2, y - 2, hw * 2 + 5, 1, RED);
          roof(x, y - 18, hw + 9, 7, ROOF, ROOF_HI);
        }
        R(x, by - 106, 1, 18, C.goldDk); for (let i = 0; i < 5; i++) R(x - 1, by - 103 + i * 3, 3, 1, C.gold); P(x, by - 107, C.gold);
        if (on) glow(x, by - 40, 34);
      },
      castle(x, by) {
        const on = lampOn('castle');
        for (let r = 0; r < 20; r++) { const hw = 50 - Math.round(Math.sqrt(20 - r) * 1.0 + (20 - r) * 0.4); R(x - hw, by - 20 + r, hw * 2, 1, r % 5 === 4 ? STONE_DK : STONE); }
        for (let i = 0; i < 26; i++) R(x - 40 + ((i * 17) % 80), by - 18 + ((i * 7) % 17), 1, 3, i % 2 ? STONE_DK : STONE_HI);
        [[38, 17, 20], [28, 15, 45], [18, 13, 66]].forEach(([hw, h, up], i) => {
          const y = by - up;
          R(x - hw + 4, y - h, hw * 2 - 7, h, '#fbfaf4'); R(x - hw + 4, y - 3, hw * 2 - 7, 3, '#d8d4c8');
          for (let d = -hw + 10; d < hw - 7; d += 9) { R(x + d, y - h + 6, 4, 5, on ? '#ffd27a' : '#3a4050'); }
          roof(x, y - h - 6, hw + 3, 8, '#4f6a6a', '#6f8e8c');
          if (i < 2) { for (let r = 0; r < 6; r++) R(x - r, y - h - 8 + r, r * 2 + 1, 1, r > 3 ? '#fbfaf4' : '#4f6a6a'); }
        });
        [-9, 8].forEach((d) => { R(x + d, by - 88, 2, 3, C.gold); P(x + d + (d < 0 ? -1 : 2), by - 89, C.gold); }); // golden shachihoko
        if (on) glow(x, by - 48, 40);
      },
      kinkaku(x, by) {
        E(x, by - 2, 48, 5, night ? '#3a5a80' : winter ? '#a8c8d4' : '#5a9a8a');
        for (let i = 0; i < 6; i++) R(x - 28 + i * 10 + Math.round(Math.sin(time + i) * 2), by - 1 + (i % 3), 8, 1, '#e8c85a');
        R(x - 32, by - 6, 65, 3, C.woodDk);
        const s = shake.kinkaku > 0 && Math.floor(time * 8) % 2;
        R(x - 28, by - 20, 57, 14, PLASTER); [-28, -14, 0, 14, 28].forEach((d) => R(x + d, by - 20, 1, 14, C.woodDk));
        roof(x, by - 27, 35, 7, '#6b5a40', '#85704f');
        R(x - 24, by - 38, 49, 11, s ? '#fff0b0' : '#eec84e'); [-24, -12, 0, 12, 24].forEach((d) => R(x + d, by - 38, 1, 11, '#b8902e')); R(x - 26, by - 29, 53, 1, '#b8902e');
        roof(x, by - 44, 30, 6, '#6b5a40', '#85704f');
        R(x - 13, by - 53, 27, 9, s ? '#fff0b0' : '#f4d466'); [-6, 6].forEach((d) => R(x + d - 1, by - 51, 3, 6, '#fbf2d0'));
        roof(x, by - 60, 20, 7, '#6b5a40', '#85704f');
        R(x - 1, by - 65, 3, 3, C.gold); R(x + 2, by - 67, 2, 2, C.gold); R(x - 3, by - 66, 2, 1, C.gold); // the phoenix
      },
    };
    // what happens when you stop by
    const LANDMARK_SAY = {
      jizo: ['お供え', 'You leave an onigiri for each of them'],
      toro: null,
      nodate: ['一服どうぞ', 'A bowl of matcha, on the house'],
      pond: ['ぽちゃん!', 'A koi leaps out of the water'],
      bridge: ['いい眺め', 'What a view from up here'],
      torii: ['二礼二拍手一礼', 'Two bows, two claps, one bow'],
      shishi: ['カコン…', 'Tok… goes the bamboo'],
      chikurin: ['さらさら', 'The bamboo rustles all around you'],
      karesansui: ['静けさ', 'You rake the gravel into waves'],
      chashitsu: ['和敬清寂', 'Harmony, respect, purity, calm'],
      fujidana: ['そよそよ', 'The trellis sways in the breeze'],
      suisha: ['ごとごと', 'The mill wheel picks up speed'],
      senbon: ['一歩ずつ', 'One gate at a time, just like cards'],
      onsen: ['いい湯だな', 'The monkeys make room for you'],
      pagoda: ['一段ずつ', 'Built one storey at a time'],
      castle: ['天守', 'Every stone here is a card you reviewed'],
      kinkaku: ['きらきら', 'It shines back at you'],
    };
    let said = new Set();
    // What a tap has to say goes on the name tag kitchen.js puts up (one tag, no second bubble).
    // `note`: words for it, or false for no tag at all.
    let note = null;
    const takeNote = () => { const n = note; note = null; return n; };
    function sayOnce(id, words) { if (said.has(id)) return; said.add(id); note = words; }
    const GARDEN_ART = {
      iwa(x, by, m) {
        const w = wob(m.key);
        [[-9, 8, 7], [8, 6, 5], [0, 9, 12]].forEach(([d, rx, h], i) => { for (let r = 0; r < h; r++) { const hw = Math.round(rx * Math.sqrt(1 - ((h - r) / (h + 1)) ** 2)); R(x + d + w - hw, by - h + r, hw * 2 + 1, 1, r > h * 0.7 ? STONE_DK : STONE); if (r < h * 0.6) R(x + d + w - hw + 1, by - h + r, Math.max(1, Math.round(hw * 0.6)), 1, STONE_HI); if (r < 2 + (i === 2 ? 1 : 0)) R(x + d + w - hw, by - h + r, hw * 2, 1, winter ? SNOW : '#7fa456'); } });
        if (!winter) for (let i = 0; i < 8; i++) P(x - 16 + i * 4, by - 1, '#6f9048');
      },
      kisetsu(x, by, m) {
        const quick = shake[m.key] > 0 ? 3 : 1;
        if (SEASON === 'spring') {
          R(x - 8, by - 44, 1, 44, C.woodLt); R(x - 9, by - 45, 3, 1, C.gold);
          [['#2b3550', '#5a6a90', 17], [RED, '#f0907a', 14], ['#3a78c0', '#90bce8', 11]].forEach(([c, hi, len], i) => { for (let k = 0; k < len; k++) { const dy = Math.round(Math.sin(time * 1.6 * quick - k * 0.35 + i) * (k / len) * 2); const tail = k > len - 4; R(x - 7 + k, by - 42 + i * 8 + dy + (tail ? 1 : 0), 1, tail ? 3 : 5, k % 4 === 3 ? hi : c); } R(x - 6, by - 41 + i * 8, 2, 2, '#ffffff'); P(x - 5, by - 41 + i * 8, C.ink); });
        } else if (SEASON === 'summer') {
          [-12, 11].forEach((d) => R(x + d, by - 28, 2, 28, C.woodDk)); R(x - 14, by - 29, 29, 2, C.woodMd);
          ['#8fd0ea', '#f2a9c0', '#b8e08a'].forEach((c, i) => { const d = -7 + i * 7; const s = Math.round(Math.sin(time * 1.5 * quick + i) * 1.2); R(x + d, by - 27, 1, 3, C.woodDk); E(x + d, by - 22, 2, 2, c); P(x + d - 1, by - 23, '#ffffff'); R(x + d + s, by - 19, 1, 3, C.woodDk); R(x + d - 1 + s, by - 16, 3, 6, '#fbf7ee'); P(x + d + s, by - 14, RED); });
        } else if (SEASON === 'autumn') {
          const w = wob(m.key, 2);
          R(x, by - 24, 2, 24, C.woodDk); R(x - 11 + w, by - 19, 24, 2, C.woodLt); R(x - 5 + w, by - 20, 12, 11, '#3b5a8a'); R(x - 5 + w, by - 20, 12, 1, '#5a7ab0'); R(x + w, by - 20, 2, 11, '#2b4468'); R(x - 9 + w, by - 20, 4, 5, '#3b5a8a'); R(x + 7 + w, by - 20, 4, 5, '#3b5a8a');
          E(x + 1 + w, by - 25, 4, 4, '#f3e6c8'); P(x - 1 + w, by - 26, C.ink); P(x + 3 + w, by - 26, C.ink); R(x + w, by - 23, 3, 1, C.ink); for (let r = 0; r < 5; r++) R(x - 1 - r * 2 + w, by - 33 + r, 4 + r * 4, 1, r % 2 ? '#c8a050' : '#e0bc6a');
        } else {
          const w = wob(m.key);
          E(x, by - 7, 9, 8, '#dfe8f0'); E(x - 1, by - 8, 8, 6, '#ffffff'); E(x + w, by - 19, 6, 6, '#dfe8f0'); E(x - 1 + w, by - 20, 5, 5, '#ffffff');
          R(x - 3 + w, by - 21, 2, 2, C.ink); R(x + 2 + w, by - 21, 2, 2, C.ink); R(x - 1 + w, by - 17, 3, 1, RED); R(x - 5 + w, by - 14, 11, 2, RED); R(x + 3 + w, by - 13, 2, 5, RED); R(x - 5 + w, by - 27, 11, 3, '#3b6ea5'); R(x - 3 + w, by - 29, 7, 2, '#4f86c0'); line(x + 8, by - 9, x + 14, by - 14, C.woodDk);
        }
      },
      tsukubai(x, by, m) {
        E(x + 2, by - 4, 9, 4, STONE_DK); R(x - 7, by - 9, 19, 6, STONE); R(x - 7, by - 9, 3, 6, STONE_HI); E(x + 2, by - 9, 9, 2, STONE_HI); E(x + 2, by - 9, 7, 1, winter ? '#b8d4e0' : '#5a9ab8');
        R(x - 13, by - 17, 2, 17, '#7fae5a'); R(x - 13, by - 17, 15, 2, '#94bf68'); R(x - 6, by - 17, 1, 2, '#4f7a3a');
        const n = shake[m.key] > 0 ? 6 : 3; for (let i = 0; i < n; i++) P(x + 1 + (i % 2), by - 15 + ((time * 9 + i * 2.2) % 6), '#cfe8f2');
        E(x + 14, by - 2, 3, 2, STONE); if (!winter) R(x - 10, by - 1, 24, 1, '#6f9048');
      },
      endai(x, by, m) {
        R(x - 18, by - 7, 37, 2, RED); R(x - 18, by - 7, 37, 1, '#e0604b'); R(x - 18, by - 5, 37, 2, RED_DK); [-15, 13].forEach((d) => R(x + d, by - 5, 2, 5, C.woodDk));
        const w = wob(m.key);
        R(x - 11 + w, by - 10, 4, 3, '#5a7a4a'); R(x + 3, by - 8, 9, 1, C.woodDk); ['#f2a9c0', '#fbf7ee', '#9ac46a'].forEach((c, i) => R(x + 4 + i * 3 - w, by - 10, 2, 2, c));
        for (let i = 0; i < 3; i++) P(x - 9 + Math.round(Math.sin(time * 1.2 + i)), by - 12 - ((time * 2 + i * 1.6) % 5), 'rgba(255,255,255,0.6)');
      },
      takegaki(x, by, m) {
        const w = wob(m.key);
        for (let d = -27; d <= 27; d += 3) { const h = 14 + (d % 2 ? 1 : 0); R(x + d + (d > -10 && d < 10 ? w : 0), by - h, 2, h, d % 2 ? '#a8b068' : '#bcc47c'); P(x + d, by - h, '#e0e4b0'); if (winter) R(x + d, by - h - 1, 2, 1, SNOW); }
        [-12, -5].forEach((d) => { R(x - 28, by + d, 58, 2, '#8a944e'); for (let k = -24; k <= 26; k += 9) R(x + k, by + d, 1, 2, '#3b3030'); });
      },
      yukimi(x, by, m) {
        const on = lampOn(m.key);
        [-8, 7].forEach((d) => { R(x + d, by - 6, 2, 6, STONE_DK); }); R(x - 1, by - 5, 3, 3, STONE_DK); R(x - 8, by - 8, 17, 2, STONE); R(x - 5, by - 13, 11, 5, STONE); R(x - 3, by - 12, 7, 3, on ? '#ffd27a' : '#3a3c3a'); R(x, by - 12, 1, 3, STONE_DK);
        for (let r = 0; r < 4; r++) R(x - 4 - r * 3, by - 17 + r, 9 + r * 6, 1, winter && r < 2 ? SNOW : r < 2 ? STONE_HI : STONE); R(x - 1, by - 19, 3, 2, STONE_HI);
        if (on) glow(x, by - 10, 18);
      },
      hokora(x, by, m) {
        R(x - 9, by - 4, 19, 4, STONE); R(x - 9, by - 4, 19, 1, STONE_HI); R(x - 6, by - 16, 13, 12, C.woodMd); R(x - 6, by - 16, 1, 12, C.woodDk); R(x + 6, by - 16, 1, 12, C.woodDk); R(x - 3, by - 13, 7, 9, C.woodDk); R(x - 2, by - 12, 5, 7, night ? '#ffd27a' : '#e8dcc0'); R(x, by - 12, 1, 7, C.wood);
        roof(x, by - 23, 11, 6, '#6b5a40', '#85704f'); const w = wob(m.key); [-3, 0, 3].forEach((d) => { R(x + d + w, by - 16, 1, 2, '#e8dcc0'); P(x + d + 1 + w, by - 14, '#ffffff'); }); if (night) glow(x, by - 9, 13);
      },
      tanuki(x, by, m) {
        const y = by - (shake[m.key] > 0 ? Math.round(Math.abs(Math.sin(shake[m.key] * 7)) * 2) : 0);
        E(x, y - 6, 7, 6, '#7a5a40'); E(x, y - 5, 5, 4, '#f0e2c4'); E(x, y - 15, 5, 4, '#7a5a40'); R(x - 4, y - 15, 3, 3, '#3b2c22'); R(x + 2, y - 15, 3, 3, '#3b2c22'); P(x - 3, y - 14, '#ffffff'); P(x + 3, y - 14, '#ffffff'); R(x - 1, y - 13, 3, 2, '#f0e2c4'); P(x, y - 13, C.ink); R(x - 5, y - 1, 4, 1, '#5a4030'); R(x + 2, y - 1, 4, 1, '#5a4030');
        for (let r = 0; r < 4; r++) R(x - 1 - r * 2, y - 23 + r, 3 + r * 4, 1, r % 2 ? '#c8a050' : '#e0bc6a'); R(x + 7, y - 9, 3, 6, '#e8dcc0'); R(x + 8, y - 11, 1, 2, '#e8dcc0'); P(x + 8, y - 6, RED);
      },
      ema(x, by, m) {
        [-18, 17].forEach((d) => R(x + d, by - 22, 2, 22, RED)); R(x - 18, by - 19, 36, 1, C.woodDk); R(x - 18, by - 11, 36, 1, C.woodDk); roof(x, by - 28, 21, 5, ROOF, ROOF_HI);
        for (let i = 0; i < 10; i++) { const d = -15 + (i % 5) * 7; const y = by - (i < 5 ? 18 : 10); const s = shake[m.key] > 0 ? Math.round(Math.sin(shake[m.key] * 14 + i) * 1.4) : 0; R(x + d + s, y + 1, 5, 4, i % 3 ? '#e0bc84' : '#ecd0a0'); R(x + d + 1 + s, y, 3, 1, '#c89a5a'); P(x + d + 2 + s, y + 2, i % 2 ? RED : '#3b3030'); }
      },
      kitsune(x, by, m) {
        [-1, 1].forEach((k) => { const r = art(x - k * 12, by - (shake[m.key] > 0 && Math.floor(time * 5) % 2 === (k > 0 ? 1 : 0) ? 1 : 0), k); r(-6, -5, 12, 5, STONE); r(-6, -5, 12, 1, STONE_HI); r(-3, -13, 6, 8, '#eef0f0'); r(-1, -18, 6, 5, '#fbfbf8'); r(-1, -21, 1, 3, '#fbfbf8'); r(2, -21, 1, 3, '#fbfbf8'); r(5, -16, 2, 2, '#fbfbf8'); r(3, -16, 1, 1, C.ink); r(-6, -17, 3, 9, '#dfe3e4'); r(-1, -12, 5, 2, RED); });
      },
    };
    const gardenLabel = (m) => { const [jp, en] = m.id === 'kisetsu' ? KISETSU[SEASON] : [m.jp, m.en]; return `<b>${jp}</b> ${en}\n${m.id === 'kisetsu' ? 'Changes with the season' : `Here since ${plural(m.at, 'review')}`}`; };
    function tapGarden(m) {
      shake[m.key] = 1.4;
      stop();
      me.happy = 1.2;
      if (m.id === 'yukimi') lit[m.key] = !lampOn(m.key);
      if (m.id === 'tsukubai') splash(sx(m.x) + 2, BACK - 9);
      if (m.id === 'hokora' || m.id === 'ema' || (m.id === 'kisetsu' && SEASON === 'summer')) K.sound.chime(); else K.sound.pluck(GARDEN.indexOf(m) % 9);
      if (m.id !== 'yukimi' && m.id !== 'tsukubai') hearts(sx(m.x), BACK - m.h, 1);
    }
    function tapLandmark(m) {
      shake[m.id] = m.id === 'suisha' || m.id === 'chikurin' ? 2.4 : 0.9;
      stop();
      me.happy = 1.6;
      if (m.id === 'toro' || m.id === 'chashitsu' || m.id === 'pagoda' || m.id === 'castle' || m.id === 'suisha') lit[m.id] = !lampOn(m.id);
      if (m.id === 'shishi') { K.sound.koto(196, 0.1, 0.18); K.sound.koto(147, 0.12, 0.2); } else if (m.id === 'torii' || m.id === 'senbon') { K.sound.pop(); setTimeout(() => K.sound.pop(), 220); setTimeout(() => K.sound.chime(), 480); } else if (m.id === 'pond') { K.sound.pop(); splash(sx(m.x), BACK - 6); } else if (m.id === 'kinkaku') K.sound.chime();
      else K.sound.pluck(LANDMARKS.indexOf(m) % 9);
      if (m.id === 'jizo') hearts(sx(m.x), BACK - 18, 2);
      const line0 = LANDMARK_SAY[m.id] || (lampOn(m.id) ? ['灯り', 'A warm light for the road'] : ['おやすみ', 'You put the light out']);
      sayOnce(m.id, line0);
    }

    // -------------------------------------------------------------- animals
    const art = (cx, by, dir) => (dx, dy, w, h, c) => R(dir > 0 ? cx + dx : cx - dx - w + 1, by + dy, w, h, c);
    const ANIMAL_ART = {
      frog(r, f, up) { r(-4, -4 - up, 8, 4, '#6aa84a'); r(-3, -5 - up, 6, 1, '#7fbf5a'); r(1, -7 - up, 2, 2, '#7fbf5a'); r(2, -6 - up, 1, 1, C.ink); r(-3, -1 - up, 7, 1, '#dceab8'); if (up) { r(-6, -2 - up, 3, 1, '#5a9440'); r(-6, -1, 2, 1, '#5a9440'); } },
      duck(r, f, up) { r(-6, -6 - up, 11, 4, '#8a6a4a'); r(-5, -7 - up, 8, 1, '#a08060'); r(-7, -7 - up, 2, 2, '#e8dcc8'); r(-2, -6 - up, 4, 2, '#6b5038'); r(3, -10 - up, 4, 4, '#2f7a50'); r(3, -7 - up, 4, 1, '#fbf7ee'); r(7, -9 - up, 2, 1, '#e8b23a'); r(5, -9 - up, 1, 1, C.ink); r(f ? -1 : 0, -2 - up, 1, 2, '#e8903a'); r(f ? 2 : 1, -2 - up, 1, 2, '#e8903a'); },
      squirrel(r, f, up) { r(-2, -6 - up, 6, 5, '#a0643a'); r(3, -9 - up, 4, 4, '#a0643a'); r(4, -10 - up, 1, 1, '#8a5230'); r(5, -8 - up, 1, 1, C.ink); r(1, -3 - up, 3, 2, '#f0dcc0'); r(-6, -11 - up, 4, 8, '#b87848'); r(-5, -12 - up, 4, 2, '#c88a58'); r(-3, -10 - up, 2, 3, '#b87848'); r(-1, -1, 2, 1, '#8a5230'); r(f ? 3 : 2, -1, 1, 1, '#8a5230'); },
      turtle(r, f, up) { r(-5, -6 - up, 10, 4, '#5a7a3a'); r(-4, -7 - up, 8, 1, '#6f9048'); r(-3, -6 - up, 2, 2, '#7fa456'); r(1, -6 - up, 2, 2, '#7fa456'); r(5, -5 - up, 4, 3, '#a4b870'); r(7, -5 - up, 1, 1, C.ink); r(-4, -2, 2, f ? 1 : 2, '#a4b870'); r(2, -2, 2, f ? 2 : 1, '#a4b870'); r(-7, -3 - up, 2, 1, '#a4b870'); },
      hare(r, f, up) { const c = winter ? '#f4f0ea' : '#a8845c'; const d = winter ? '#dcd4c8' : '#8a6a48'; r(-5, -7 - up, 9, 5, c); r(-6, -6 - up, 2, 2, '#fbf7ee'); r(2, -11 - up, 5, 5, c); r(3, -16 - up, 1, 5, d); r(5, -16 - up, 1, 5, c); P(0, 0, 'rgba(0,0,0,0)'); r(5, -10 - up, 1, 1, C.ink); r(-4, -2 - (f ? 1 : 0), 3, 2, d); r(1, -2, 2, 2, d); },
      deer(r, f, up) { r(-8, -16 - up, 15, 6, '#b07a48'); r(-7, -11 - up, 13, 1, '#e8d0a8'); [[-6, -15], [-3, -13], [0, -15], [3, -13]].forEach(([a, b]) => r(a, b - up, 1, 1, '#f3e6c8')); r(-9, -16 - up, 2, 3, '#fbf7ee'); r(-7, -10 - up, 1, 10, '#8a5c34'); r(-4, -10 - up, 1, f ? 9 : 10, '#a06c3e'); r(3, -10 - up, 1, f ? 10 : 9, '#8a5c34'); r(5, -10 - up, 1, 10, '#a06c3e'); r(5, -22 - up, 3, 8, '#b07a48'); r(6, -25 - up, 6, 4, '#b07a48'); r(11, -23 - up, 1, 1, C.ink); r(9, -24 - up, 1, 1, C.ink); r(5, -26 - up, 1, 2, '#8a5c34'); r(7, -29 - up, 1, 4, '#d8c090'); r(8, -31 - up, 1, 3, '#d8c090'); r(9, -28 - up, 1, 3, '#d8c090'); },
      heron(r, f, up) { r(0, -9, 1, 9, '#8a8a6a'); r(2, f ? -9 : -7, 1, f ? 9 : 4, '#8a8a6a'); r(-6, -15 - up, 10, 6, '#dfe6ec'); r(-7, -13 - up, 5, 3, '#8a9cb0'); r(3, -23 - up, 2, 9, '#eef2f6'); r(3, -26 - up, 4, 3, '#fbfbf8'); r(1, -26 - up, 3, 1, '#3a4658'); r(7, -25 - up, 5, 1, '#e8b23a'); r(5, -25 - up, 1, 1, C.ink); },
      monkey(r, f, up) { r(-4, -9 - up, 8, 8, '#a89078'); r(-4, -9 - up, 2, 8, '#bca48c'); r(-3, -16 - up, 8, 7, '#a89078'); r(-1, -14 - up, 5, 5, '#e89a88'); r(0, -13 - up, 1, 1, C.ink); r(3, -13 - up, 1, 1, C.ink); r(1, -11 - up, 2, 1, '#b8685c'); r(-4, -1, 3, 1, '#8a745e'); r(1, -1, 3, 1, '#8a745e'); r(up ? 5 : 3, up ? -13 - up : -6, 2, 4, '#a89078'); },
      boar(r, f, up) { r(-8, -10 - up, 15, 7, '#6b5040'); r(-7, -11 - up, 11, 1, '#4e3a2e'); r(5, -9 - up, 5, 5, '#7a5c48'); r(10, -7 - up, 1, 2, '#c89a88'); r(8, -5 - up, 2, 1, '#fbf7ee'); r(7, -8 - up, 1, 1, C.ink); r(4, -11 - up, 2, 2, '#4e3a2e'); [-6, -3, 3, 5].forEach((d, i) => r(d, -3 - up, 1, (i % 2) === f ? 2 : 3, '#4e3a2e')); },
    };
    function tapAnimal(a) {
      a.react = 1.4;
      a.walk = false;
      stop();
      hearts(sx(a.x), a.y - ANIMALS[a.kind].h - 2, 2);
      if (a.kind === 'frog') { K.sound.koto(233, 0, 0.12); K.sound.koto(196, 0.12, 0.14); } else if (a.kind === 'duck' || a.kind === 'heron') K.sound.chirp();
      else if (a.kind === 'monkey' || a.kind === 'squirrel') K.sound.squeak();
      else K.sound.pluck(5 + (a.i % 5));
    }

    // -------------------------------------------------------------- the sky
    const SKY_ART = {
      kite(x, y, e) {
        const s = Math.round(Math.sin(time * 1.5 + e.t) * 3);
        for (let i = 0; i < 60; i++) P(x + Math.round(s * (1 - i / 60) - i * 0.35), y + 12 + i, 'rgba(255,255,255,0.35)');
        R(x - 7 + s, y - 10, 15, 20, '#fbf7ee'); R(x - 7 + s, y - 10, 15, 4, RED); R(x - 7 + s, y + 6, 15, 4, '#34466e'); E(x + s, y, 4, 4, RED); R(x + s, y - 10, 1, 20, C.woodLt);
        [-5, 5].forEach((d) => { for (let i = 0; i < 9; i++) P(x + d + s + Math.round(Math.sin(time * 5 + i * 0.7) * 1.4), y + 10 + i, '#fbf7ee'); });
      },
      swallow(x, y, e) {
        [[0, 0], [-13, 6], [12, 8], [-22, -2]].forEach(([dx, dy], i) => { const f = Math.floor(time * 7 + i * 0.6) % 2; const r = art(x + dx, y + dy + Math.round(Math.sin(time * 1.7 + i) * 2), e.dir); r(-2, 0, 5, 2, '#2b3550'); r(1, 1, 2, 1, '#fbf7ee'); r(3, 0, 1, 1, '#b8442f'); r(-4, 0, 2, 1, '#2b3550'); r(-1, f ? -3 : 2, 2, 3, '#3b4a70'); });
      },
      skylantern(x, y, e) {
        const yy = y + Math.round(Math.sin(time * 0.7 + e.t) * 3);
        R(x - 4, yy - 6, 9, 10, '#ffb85a'); R(x - 3, yy - 8, 7, 2, '#ffd08a'); R(x - 3, yy + 1, 7, 3, '#ffe6a8'); R(x - 3, yy + 4, 7, 1, '#8a5a2a'); glow(x, yy, 14);
      },
      balloon(x, y, e) {
        const yy = y + Math.round(Math.sin(time * 0.8 + e.t) * 2);
        const s = K.onigiriShape(x - 17, yy - 28, 35, 34, { seed: 5, nori: shade(K.theme, -0.1), noriFlap: K.theme, noriHi: shade(K.theme, 0.3) });
        K.face(s.cx, yy - 12, 5, { mood: e.react > 0 ? 'happy' : undefined, blink: Math.floor(time * 10 + e.t) % 43 === 0 });
        [-9, 9].forEach((d) => line(x + d, yy + 7, x + Math.sign(d) * 5, yy + 15, C.woodDk));
        R(x - 6, yy + 15, 13, 8, '#b8863a'); R(x - 6, yy + 15, 13, 2, '#d8a85a'); for (let i = -4; i < 6; i += 3) R(x + i, yy + 17, 1, 6, '#9a6c2a');
        if (Math.floor(time * 2 + e.t) % 3 === 0) R(x - 1, yy + 9, 3, 4, '#ffb03a');
      },
      cranes(x, y, e) {
        [[0, 0], [-16, 8], [-32, 16], [16, 9]].forEach(([dx, dy], i) => { const r = art(x + (dx + 8) * e.dir, y + dy - 8, e.dir); const f = Math.floor(time * 3 + i * 0.6) % 2; r(-5, 0, 10, 3, '#fbfbf8'); r(5, -1, 6, 1, '#1e1e22'); r(10, -2, 2, 2, '#fbfbf8'); r(11, -3, 1, 1, '#d93a2e'); r(12, -1, 3, 1, '#c9b28a'); r(-10, 1, 5, 1, '#8b8b8b'); r(-3, f ? -6 : 3, 5, f ? 6 : 5, '#fbfbf8'); r(-3, f ? -7 : 7, 4, 2, '#1e1e22'); });
      },
      raijin(x, y, e) {
        const hit = e.react > 0;
        [-14, 0, 14].forEach((d, i) => { E(x + d, y + 10 - (i % 2) * 3, 14, 6, hit ? '#6a6e88' : '#7d8298'); });
        for (let i = 0; i < 5; i++) { const a = Math.PI * (1.12 + i * 0.19); const dx = x + Math.cos(a) * 21; const dy = y + 6 + Math.sin(a) * 20; E(dx, dy, 4, 4, RED); E(dx, dy, 3, 3, hit && Math.floor(time * 9) % 5 === i ? '#fff6cc' : '#f3e6c8'); }
        E(x, y - 1, 6, 6, '#4fa06a'); R(x - 6, y - 8, 13, 3, '#f0f0e8'); R(x - 4, y - 10, 2, 3, C.gold); R(x + 3, y - 10, 2, 3, C.gold); P(x - 2, y - 1, C.ink); P(x + 2, y - 1, C.ink); R(x - 2, y + 2, 5, 1, C.ink); P(x - 2, y + 3, '#ffffff'); P(x + 2, y + 3, '#ffffff');
        if (hit && Math.floor(time * 12) % 2) { let lx = x; for (let i = 0; i < 34; i++) { lx += Math.floor(i / 6) % 2 ? 1 : -1; R(lx, y + 15 + i, 2, 1, '#fff2a0'); } }
      },
      dragon(x, y, e) {
        const d = e.dir;
        const at = (i) => [x + (36 - i * 2.1) * d, y + Math.sin(time * 2 - i * 0.24 + e.t) * (4 + i * 0.12)];
        for (let i = 38; i >= 0; i--) { const [px, py] = at(i); const r = i > 28 ? 2 : i > 4 ? 4 : 3; E(px, py, r, r, i % 2 ? '#2f8a6a' : '#3a9c78'); R(px - 1, py + r - 1, 3, 1, '#f0dca0'); if (i % 3 === 0) R(px, py - r - 2, 2, 2, C.gold); if (i === 10 || i === 24) { R(px, py + r, 2, 4, '#2f8a6a'); R(px - 1, py + r + 4, 4, 1, C.gold); } }
        const [hx, hy] = at(-2);
        const r = art(Math.round(hx), Math.round(hy), d);
        r(-4, -5, 9, 9, '#3a9c78'); r(4, -2, 6, 5, '#3a9c78'); r(4, 2, 6, 1, '#f0dca0'); r(9, -3, 1, 1, '#1f5a44'); r(1, -3, 2, 2, '#ffffff'); r(2, -3, 1, 2, C.ink); r(-3, -10, 1, 5, '#d8b868'); r(-5, -11, 2, 1, '#d8b868'); r(0, -9, 1, 4, '#d8b868'); r(-7, -4, 3, 7, '#f3f0e0');
        for (let i = 0; i < 8; i++) r(9 + i, 1 + Math.round(Math.sin(time * 4 + i * 0.6) * 1.5), 1, 1, '#f0dca0');
        if (e.react > 0) { const [ox, oy] = [Math.round(hx + 18 * d), Math.round(hy - 6)]; E(ox, oy, 3, 3, '#ffd27a'); P(ox - 1, oy - 1, '#ffffff'); }
      },
      plane(x, y, e) {
        const r = art(x, y, e.dir);
        for (let i = 0; i < 60; i++) if (i % 2) R(x - (22 + i) * e.dir, y - 1, 1, 1, `rgba(255,255,255,${0.6 - i / 110})`);
        r(-16, -3, 32, 5, '#fbfbf8'); r(16, -2, 3, 3, '#fbfbf8'); r(-16, 1, 32, 1, '#c8ccd4'); r(-18, -9, 5, 7, RED); r(-3, 1, 9, 2, '#a8b0bc'); r(-6, 3, 7, 2, '#a8b0bc'); r(14, -2, 3, 1, '#34466e'); for (let i = -11; i < 12; i += 3) r(i, -2, 1, 1, '#34466e'); if (Math.floor(time * 2) % 2) r(-18, -10, 1, 1, '#ff6a5a');
      },
      sonde(x, y, e) {
        const s = Math.round(Math.sin(time + e.t) * 2);
        E(x + s, y - 8, 7, 8, '#f3f0ea'); E(x + s - 2, y - 11, 3, 3, '#ffffff'); for (let i = 0; i < 12; i++) P(x + s, y + 1 + i, '#c8ccd4'); R(x + s - 3, y + 13, 7, 6, '#e8903a'); R(x + s - 2, y + 14, 3, 2, '#3b3030');
      },
      satellite(x, y, e) {
        const yy = y + Math.round(Math.sin(time * 0.6 + e.t) * 2);
        R(x - 4, yy - 4, 9, 9, '#d8c08a'); R(x - 4, yy - 4, 9, 2, '#f0dca8'); [-16, 6].forEach((d) => { R(x + d, yy - 3, 11, 7, '#2f5aa0'); for (let i = 0; i < 11; i += 3) R(x + d + i, yy - 3, 1, 7, '#7aa0dc'); }); R(x, yy + 5, 1, 4, '#c8ccd4'); E(x, yy + 9, 3, 1, '#fbfbf8'); if (Math.floor(time * 1.5 + e.t) % 2) P(x, yy - 5, '#ff6a5a');
      },
      station(x, y, e) {
        [-40, 24].forEach((d) => { for (const dy of [-12, 3]) { R(x + d, y + dy, 17, 9, '#2f4a8a'); for (let i = 0; i < 17; i += 4) R(x + d + i, y + dy, 1, 9, '#8aa8e0'); } R(x + (d < 0 ? -30 : 20), y - 1, 12, 2, '#a8b0bc'); });
        R(x - 21, y - 11, 43, 22, '#e8ebf0'); R(x - 21, y - 11, 43, 2, '#ffffff'); R(x - 21, y + 8, 43, 3, '#a8b0bc');
        for (let i = 0; i < 3; i++) { R(x - 17 + i * 6, y - 6, 5, 9, K.theme); R(x - 17 + i * 6, y - 6, 5, 1, shade(K.theme, -0.25)); }
        E(x + 11, y - 1, 5, 5, '#34466e'); E(x + 11, y - 1, 4, 4, '#ffdf9a'); K.miniOnigiri(x + 9, y - 3);
        [-12, 12].forEach((d) => { R(x + d - 2, y - 17, 5, 5, e.react > 0 && Math.floor(time * 6) % 2 ? '#ffe6a8' : RED); R(x + d, y - 19, 1, 2, '#6a7080'); });
      },
      ufo(x, y, e) {
        const yy = y + Math.round(Math.sin(time * 2) * 2);
        E(x, yy - 6, 8, 7, 'rgba(190,230,255,0.45)'); const s = K.onigiriShape(x - 5, yy - 12, 11, 11, { seed: 2 }); K.face(s.cx, yy - 7, 2, { mood: 'happy' });
        E(x, yy + 1, 16, 4, '#a8b0c4'); E(x, yy, 14, 2, '#d0d6e4'); for (let i = 0; i < 5; i++) R(x - 12 + i * 6, yy + 1, 2, 2, Math.floor(time * 4 + i) % 3 ? '#ffd27a' : '#f07a8a');
        if (e.react > 0) for (let r = 0; r < 24; r++) R(x - 3 - r * 0.4, yy + 5 + r, 7 + r * 0.8, 1, 'rgba(255,240,170,0.28)');
      },
      card(x, y, e) {
        // it turns over when you tap it
        const w = Math.max(1, Math.round(8 * Math.abs(e.react > 0 ? Math.cos(e.react * 4) : Math.cos(time * 0.5 + e.t))));
        const yy = y + Math.round(Math.sin(time + e.t) * 3);
        R(x - w - 1, yy - 12, w * 2 + 3, 25, C.woodDk); R(x - w, yy - 11, w * 2 + 1, 23, '#fbf7ee');
        if (w > 5) { R(x - 4, yy - 7, 9, 1, C.ink); R(x - 3, yy - 5, 7, 1, '#8b7b69'); R(x - w, yy, w * 2 + 1, 1, C.riceSh); if (e.react > 0) K.miniOnigiri(x - 2, yy + 3); else R(x - 1, yy + 4, 3, 3, RED); }
      },
      rocket(x, y, e) {
        const yy = y - Math.round((e.react > 0 ? 2 - e.react : 0) * 40);
        for (let r = 0; r < 9; r++) R(x - Math.round(r * 0.6), yy - 18 + r, Math.round(r * 0.6) * 2 + 1, 1, RED);
        R(x - 5, yy - 9, 11, 19, '#fbf7ee'); R(x + 3, yy - 9, 3, 19, C.riceSh); R(x - 5, yy + 4, 11, 2, RED); E(x, yy - 3, 3, 3, '#34466e'); E(x, yy - 3, 2, 2, '#9fd0ea');
        R(x - 9, yy + 5, 4, 7, RED_DK); R(x + 6, yy + 5, 4, 7, RED_DK);
        for (let i = 0; i < 9; i++) R(x - 3 + Math.floor(i / 3), yy + 10 + i, Math.max(1, 7 - i + (Math.floor(time * 14) % 2)), 1, i < 4 ? '#ffd27a' : '#f0803a');
      },
      daruma(x, y, e) {
        const s = Math.round(Math.sin(time * (e.react > 0 ? 9 : 1.2) + e.t) * 2);
        for (let i = 0; i < 16; i++) P(x + 9 + i + s, y - 8 - i * 0.5 + (i % 3) * 3, i < 8 ? '#ffd27a' : '#f0803a');
        E(x + s, y, 9, 9, RED); E(x + s - 1, y - 1, 7, 7, '#d85a44'); E(x + s, y - 2, 6, 4, '#f6e2cc'); R(x + s - 4, y - 4, 3, 3, '#ffffff'); R(x + s + 2, y - 4, 3, 3, '#ffffff'); P(x + s - 3, y - 3, C.ink); if (e.react > 0) P(x + s + 3, y - 3, C.ink); R(x + s - 1, y + 1, 3, 1, C.ink); R(x + s - 3, y + 5, 7, 1, C.gold);
      },
      neko(x, y, e) {
        const yy = y + Math.round(Math.sin(time * 0.9 + e.t) * 3);
        const r = art(x, yy, e.dir);
        r(-5, -1, 10, 9, '#e8ebf0'); r(-5, -1, 2, 9, '#ffffff'); r(-2, 2, 4, 3, RED); r(-8, 0 - (e.react > 0 && Math.floor(time * 7) % 2 ? 4 : 0), 3, 5, '#e8ebf0'); r(5, 1, 3, 5, '#e8ebf0'); r(-4, 8, 3, 4, '#e8ebf0'); r(1, 8, 3, 4, '#e8ebf0');
        E(x, yy - 7, 8, 7, 'rgba(190,230,255,0.4)'); E(x, yy - 6, 5, 4, '#fbf7ee'); r(-5, -12, 3, 3, '#e0a13a'); r(3, -12, 3, 3, C.ink); r(-3, -7, 1, 2, C.ink); r(2, -7, 1, 2, C.ink); P(x, yy - 5, '#f3aaa0');
        for (let i = 0; i < 16; i++) P(x - (8 + i) * e.dir, yy + 6 + Math.sin(time + i * 0.4) * 3, '#c8ccd4');
      },
      hayabusa(x, y, e) {
        for (const [dx, dy, r] of [[-14, 4, 9], [-22, 6, 6], [-7, 8, 6]]) { E(x + dx, y + dy, r, r - 1, STONE_DK); E(x + dx - 1, y + dy - 1, r - 1, r - 2, STONE); } E(x - 16, y + 1, 2, 1, STONE_DK);
        const yy = y - 6 + Math.round(Math.sin(time * 1.2) * 2) + (e.react > 0 ? 4 : 0);
        R(x + 13, yy - 3, 8, 7, C.gold); R(x + 13, yy - 3, 8, 2, '#fff0b0'); [2, 22].forEach((d) => { R(x + d, yy - 2, 10, 5, '#2f5aa0'); R(x + d + 3, yy - 2, 1, 5, '#7aa0dc'); R(x + d + 7, yy - 2, 1, 5, '#7aa0dc'); }); R(x + 16, yy + 4, 1, 4, '#c8ccd4');
        if (e.react > 0) line(x + 15, yy + 8, x - 6, y + 3, '#a8f0b0');
      },
      comet(x, y, e) {
        const c = K.ctx();
        for (let i = 0; i < 44; i++) { c.globalAlpha = (1 - i / 44) * 0.7; R(x + i, y - i * 0.35 - 2 - i * 0.08, 1, 4 + i * 0.16, i % 5 ? '#a8d8ff' : '#ffffff'); }
        c.globalAlpha = 1;
        E(x, y, 5, 5, '#d8f0ff'); E(x - 1, y - 1, 3, 3, '#ffffff'); if (e.react > 0) { P(x - 2, y, C.ink); P(x + 2, y, C.ink); P(x, y + 1, C.ink); }
      },
      kaguya(x, y, e) {
        // the ox-drawn carriage that takes her back to the moon, on a cloud
        [-22, -8, 8, 22].forEach((d, i) => E(x + d, y + 13 + (i % 2), 10, 4, i % 2 ? '#fdeef4' : '#e8d8ee'));
        R(x - 24, y - 6, 24, 15, '#7a3a5a'); R(x - 22, y - 4, 20, 11, '#a04a70'); R(x - 26, y - 9, 28, 3, C.woodDk); R(x - 26, y - 9, 28, 1, C.gold); R(x - 18, y - 3, 11, 9, '#ffe6a8');
        R(x - 15, y - 2, 5, 3, '#2b2320'); R(x - 14, y, 3, 3, '#f6e2cc'); R(x - 16, y + 3, 7, 3, e.react > 0 ? '#f2a9c0' : '#e58fb0'); R(x - 16, y + 1, 1, 5, '#2b2320'); R(x - 10, y + 1, 1, 5, '#2b2320');
        for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; R(x - 12 + Math.cos(a) * 6, y + 9 + Math.sin(a) * 6, 1, 1, C.gold); }
        R(x, y + 3, 8, 1, C.woodDk); const r = art(x + 15, y + 11, 1); r(-7, -9, 13, 6, '#3b3030'); r(5, -11, 5, 5, '#3b3030'); r(6, -13, 1, 2, '#e8dcc0'); r(9, -13, 1, 2, '#e8dcc0'); r(8, -9, 1, 1, '#ffffff'); r(-5, -3, 2, 3, '#2b2320'); r(3, -3, 2, 3, '#2b2320');
      },
      dango(x, y, e) {
        line(x - 38, y + 7, x + 38, y - 7, '#c89464'); [['#f2a9c0', -21], ['#fbf7ee', 0], ['#9ac46a', 21]].forEach(([c, d], i) => { const yy = y - d / 5.4; E(x + d, yy, 10, 10, shade(c, -0.18)); E(x + d - 1, yy - 1, 9, 9, c); E(x + d - 4, yy - 4, 3, 2, shade(c, 0.5)); if (e.react > 0 || i === 1) { P(x + d - 3, yy, C.ink); P(x + d + 3, yy, C.ink); P(x + d, yy + 2, C.ink); } });
      },
      saturn(x, y) {
        E(x, y, 13, 13, '#d8b070'); [[-6, '#e8c890'], [-1, '#c89a5a'], [5, '#e0bc80']].forEach(([d, c]) => R(x - 11, y + d, 23, 2, c)); E(x - 4, y - 6, 4, 3, '#f4e0b4');
        for (let i = -27; i <= 27; i++) { const yy = y - i * 0.22; if (Math.abs(i) > 12) R(x + i, yy, 1, 2, Math.abs(i) > 22 ? '#b89a70' : '#f0dcb0'); else R(x + i, yy + 4, 1, 2, '#f0dcb0'); }
      },
      moon(x, y, e) {
        E(x, y, 42, 42, '#e8dfb8'); E(x - 1, y - 1, 41, 41, '#f7efd0'); [[-20, -14, 7], [16, -22, 5], [24, 8, 8], [-24, 14, 5], [2, 28, 6]].forEach(([dx, dy, r]) => { E(x + dx, y + dy, r, r - 1, '#e2d8ae'); E(x + dx + 1, y + dy + 1, r - 2, r - 2, '#ece3c0'); });
        // 餅つき: the rabbit pounds mochi
        const up = Math.floor(time * (e.react > 0 ? 6 : 2)) % 2;
        const G = '#b4a878';
        R(x + 5, y + 5, 11, 3, G); R(x + 7, y + 8, 7, 5, G); R(x + 4, y + 13, 13, 2, G); E(x + 10, y + 4, 4, 1, '#ffffff');
        R(x - 12, y, 8, 11, G); R(x - 13, y + 10, 10, 4, G); R(x - 11, y - 7, 8, 7, G); R(x - 11, y - 16, 2, 10, G); R(x - 7, y - 15, 2, 9, G); P(x - 5, y - 4, '#7a6e48');
        if (up) { line(x - 5, y + 3, x + 6, y - 10, G); R(x + 3, y - 14, 8, 4, G); } else { line(x - 5, y + 3, x + 8, y - 1, G); R(x + 7, y - 3, 5, 7, G); }
      },
    };
    const SKY_SAY = {
      kite: ['高く高く', 'Higher and higher'], swallow: ['ツバメ', 'Swallows bring good luck to a shop'], skylantern: ['願いごと', 'Someone wished to pass their exam'],
      balloon: ['ふわふわ', 'The onigiri balloon beams at you'], cranes: ['千羽鶴', 'A thousand cranes grant one wish'], raijin: ['ドンドン!', 'Raijin plays you a drum roll'],
      dragon: ['昇り龍', 'A rising dragon: your luck is climbing'], plane: ['いってきます', 'The passengers wave at you'], sonde: ['観測中', 'Clear skies ahead, it says'],
      satellite: ['ピピッ', 'It beeps hello'], station: ['宇宙営業中', 'Open for business, all 24 orbits'], ufo: ['ワレワレハ…', 'We come in rice'],
      card: ['継続は…', '…力なり! You turned it over and got it right'], rocket: ['行ってらっしゃい!', 'Off it goes, higher still'], daruma: ['七転び八起き', 'It wobbles, but never falls over'],
      neko: ['にゃーん', 'One small step for a cat'], hayabusa: ['おかえり', 'It picks up a pebble to bring home'], comet: ['またね', 'See you again in 76 years'], kaguya: ['かぐや姫', 'She waves a sleeve from the carriage'],
      dango: ['花より団子', 'Dumplings over flowers, even here'], saturn: ['くるくる', 'You wave as you drift by the rings'], moon: ['ぺったん!', 'Fresh mochi from the moon'],
    };
    function tapSky(e) {
      e.react = 2;
      me.happy = 1.6;
      stop();
      const id = e.k.id;
      if (id === 'neko') K.sound.meow();
      else if (id === 'raijin') [0, 0.14, 0.28, 0.36, 0.44].forEach((t) => K.sound.koto(82, t, 0.25));
      else if (id === 'swallow' || id === 'cranes') K.sound.chirp();
      else if (id === 'satellite' || id === 'ufo') { K.sound.blip(); setTimeout(() => K.sound.blip(), 140); } else if (id === 'dragon') K.sound.phraseUp();
      else K.sound.chime();
      hearts(skyX(e), scrY(e.alt) - 16, 2);
      note = SKY_SAY[id];
    }

    // ------------------------------------------------------------ particles
    // Kept in screen pixels, and carried along as the world moves past.
    function hearts(x, y, n) { for (let i = 0; i < n; i++) parts.push({ type: 'heart', x: x + rand(-4, 4), y: y - i * 4, vx: rand(-2, 2), vy: -rand(9, 13), life: 1.3 }); }
    function puff(x, y, type) { parts.push({ type, x, y, vx: rand(-3, 3), vy: -rand(5, 10), life: rand(0.8, 1.5) }); }
    function splash(x, y) { for (let i = 0; i < 12; i++) parts.push({ type: 'dot', g: 90, x, y, vx: rand(-22, 22), vy: -rand(20, 46), life: 0.9, c: '#cfe8f2' }); }
    function leaves(x, y, t) {
      const c = winter ? [SNOW, '#ffffff'] : ((LEAF[t.type] || {})[SEASON] || GREEN[SEASON]).slice(1);
      for (let i = 0; i < 12; i++) parts.push({ type: 'leaf', x: x + rand(-14, 14), y: y - rand(0, 16), vx: rand(-8, 8), vy: rand(6, 14), life: 2.4, c: pick(c) });
    }
    function weather(dt) {
      if (camAlt > 420) return;
      let type = null;
      let rate = 0;
      if (K.raining() && !winter) { type = 'rain'; rate = 110; } else if (winter) { type = 'snow'; rate = K.raining() ? 40 : 17; } else if (SEASON === 'autumn') { type = 'leaf'; rate = 3; } else if (SEASON === 'spring') { type = 'petal'; rate = 5; } else if (night) { type = 'firefly'; rate = 2.5; }
      for (let n = rate * dt; Math.random() < n; n--) {
        const p = { type, x: rand(-10, W + 40), y: -4, life: 9 };
        if (type === 'rain') Object.assign(p, { vx: -24, vy: 210, life: 1.1 });
        if (type === 'snow') Object.assign(p, { vx: rand(-6, 4), vy: rand(12, 23) });
        if (type === 'leaf') Object.assign(p, { vx: rand(-14, -2), vy: rand(12, 20), c: pick(['#d9542f', '#e8883a', '#ecc24a']) });
        if (type === 'petal') Object.assign(p, { vx: rand(-16, -4), vy: rand(10, 18), c: pick(['#f7c6d4', '#f2a9c0']) });
        if (type === 'firefly') Object.assign(p, { x: rand(0, W), y: rand(100, 158), vx: rand(-4, 4), vy: rand(-3, 3), life: 4 });
        parts.push(p);
      }
    }
    let wishes = 0;
    function wishOn(p) {
      p.wished = true;
      wishes++;
      K.sound.chime();
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; parts.push({ type: 'spark', x: p.x, y: p.y, vx: Math.cos(a) * 24, vy: Math.sin(a) * 24, life: 1.1, c: '#fff6cc' }); }
      K.say(wishes % 7 === 0 ? ['七つの願い', 'Seven wishes! The stars are listening'] : pick([['願いごと', 'You make a wish on it'], ['流れ星!', 'May every card stick'], ['合格祈願', 'A wish for your next exam']]), anchor);
    }
    const SHELLS = [['#ffd27a', '#f07a8a'], ['#8fd0ff', '#ffffff'], ['#b8f07a', '#ffd27a'], ['#f2a9c0', '#ffffff'], ['#e8c25a', '#c8412f']];
    // 花火: a shell climbs, then opens. `x`, `y`: where it opens.
    function firework(x, y, from) {
      if (REDUCED_MOTION) return;
      const c = pick(SHELLS);
      parts.push({ type: 'shell', x, y: from, vx: 0, vy: -(from - y) / 0.9, life: 0.9, c: c[0], burst: c });
      K.sound.koto(294, 0, 0.12);
    }
    // The shapes one can open into: which way each spark goes, how fast, and its color.
    // Whatever the shape, the sparks balance out, so the middle of it carries on as the shell did.
    const round = (n, speed) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; const v = speed(a, i); return { x: Math.cos(a) * v, y: Math.sin(a) * v }; });
    const ONIGIRI = [ // (a row at a time: # rice, o nori, r the plum)
      '.....#.....', '....#.#....', '...#...#...', '...#.r.#...', '..#.....#..', '.#..ooo..#.', '.#..ooo..#.', '#...ooo...#', '##..ooo..##', '.#########.'];
    const SHAPES = {
      double: () => round(44, (a, i) => (i % 2 ? 52 : 30)),
      ring: () => round(44, () => 46),
      flower: () => round(44, (a) => 32 + 20 * Math.abs(Math.sin(a * 2))),
      // 柳: gold, thrown wide, then hanging down in long trails (in space there's no down, so they don't)
      willow: () => round(26, (a, i) => [96, 60, 78][i % 3]).map((q, i) => ({ ...q, c: i % 4 ? '#f2c14e' : '#ffe9a8', life: rand(2.1, 2.7), drag: 3.4, g: 120, trail: [] })),
      heart: () => Array.from({ length: 40 }, (_, i) => { const t = (i / 40) * Math.PI * 2; return { x: 3 * 16 * Math.sin(t) ** 3, y: -3 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)), c: i % 2 ? '#ff6b8a' : '#ffb3c6', life: 1.7 }; }),
      onigiri: () => ONIGIRI.flatMap((row, y) => [...row].map((ch, x) => ch !== '.' && { x: (x - 5) * 10, y: (y - 5) * 10, c: { '#': '#ffffff', o: '#3f8a5a', r: '#ff5a4a' }[ch], life: 2 }).filter(Boolean)),
    };
    const anyShape = () => { const r = Math.random(); return r < 0.05 ? 'onigiri' : r < 0.2 ? 'heart' : r < 0.4 ? 'willow' : pick(['double', 'ring', 'flower']); };
    function sparksOf(shape) {
      const list = SHAPES[shape]();
      const mx = list.reduce((t, q) => t + q.x, 0) / list.length;
      const my = list.reduce((t, q) => t + q.y, 0) / list.length;
      return list.map((q) => ({ ...q, x: q.x - mx, y: q.y - my }));
    }
    function bloom(p, vx, vy, air) {
      const shape = p.shape || anyShape();
      sparksOf(shape).forEach((q, i) => {
        const life = q.life || rand(1, 1.6);
        parts.push({ type: 'spark', big: true, drag: (q.drag || 1.5) * air, g: (q.g || (q.life ? 14 : 34)) * air, x: p.x, y: p.y, vx: vx + q.x, vy: vy + q.y, life, white: q.life ? life - 0.2 : 1, trail: q.trail, c: q.c || p.burst[i % 2] });
      });
      if (shape === 'onigiri') K.sound.chime();
    }
    // Up in the air, a click launches one from your hands, that way. Newton's third law: you and
    // the shell push off each other, so what it gains in momentum you lose, and it starts out
    // with the speed you already had. Low down the air soon stops you; in space you drift on.
    const SHELL = 1; // what a shell weighs, and what you do
    const RICE = 4;
    const KICK = 150; // how fast it leaves you, in pixels a second
    const airAt = (alt) => Math.exp(-alt / 500);
    const shove = (ax, ay) => { // (`ay`: up)
      me.kx += ax;
      me.ky += ay;
      const v = Math.hypot(me.kx, me.ky);
      if (v > 130) { me.kx *= 130 / v; me.ky *= 130 / v; }
    };
    function launch(at, shape) {
      if (REDUCED_MOTION) { jump(); return null; }
      const y0 = scrY(me.alt) - 16;
      const far = Math.hypot(at.x - AX, at.y - y0) || 1;
      const ux = (at.x - AX) / far;
      const uy = (at.y - y0) / far;
      const c = pick(SHELLS);
      const v = (KICK * RICE) / (RICE + SHELL);
      // the fuse is cut so it goes off about where you clicked (the air slows it on the way)
      const drag = 0.7 * airAt(camAlt) + 0.01;
      const fuse = -Math.log(1 - Math.min(0.9, (Math.max(0, far - 15) * drag) / KICK)) / drag;
      const p = { type: 'shell', own: true, shape, x: AX + ux * 15, y: y0 + uy * 15, vx: me.vx + me.kx + ux * v, vy: -(me.vy + me.ky) + uy * v, life: clamp(fuse, 0.25, 1.4), c: c[0], burst: c };
      const back = (KICK * SHELL) / (RICE + SHELL);
      shove(-ux * back, uy * back);
      parts.push(p);
      for (let i = 0; i < 5; i++) parts.push({ type: 'steam', x: p.x, y: p.y, vx: me.vx - ux * rand(8, 26) + rand(-8, 8), vy: -uy * rand(8, 26) + rand(-8, 8), life: rand(0.35, 0.7) });
      K.sound.koto(294, 0, 0.16);
      return p;
    }
    // It goes off: the sparks fly out evenly from a shell that was still moving, so the whole
    // flower drifts on a little. Low down the air slows them and they fall; in space they just
    // keep going. Too close, and the blast gives you a nudge.
    function burstOwn(p) {
      const air = airAt(camAlt);
      // (the empty casing flies on ahead with most of the speed, so the sparks stay about where it burst)
      bloom(p, p.vx * 0.4, p.vy * 0.4, air);
      parts.push({ type: 'dot', x: p.x, y: p.y, vx: p.vx * 1.6, vy: p.vy * 1.6, g: 40 * air, life: 1.2, c: '#c9b48a' });
      const dx = AX - p.x;
      const dy = scrY(me.alt) - 16 - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const push = (16000 / (d * d + 400)) * (0.3 + 0.7 * air);
      if (me.alt > 1) shove((dx / d) * push, -(dy / d) * push);
      friends.forEach((f) => { if (Math.hypot(AX + near(f.x - me.x, ROAD) - p.x, scrY(f.alt) - 8 - p.y) < 50) f.react = Math.max(f.react, 0.7); });
      K.sound.koto(pick([98, 110, 147]), 0, 0.12 + 0.28 * air); // (hardly a sound where there's no air)
    }
    function burst(p) {
      if (p.own) { burstOwn(p); return; }
      bloom(p, 0, 0, airAt(camAlt)); // (it opens at the top of its climb)
      K.sound.koto(pick([98, 110, 147]), 0, 0.35);
    }
    function drawParts() {
      const c = K.ctx();
      for (const p of parts) {
        const x = Math.round(p.x);
        const y = Math.round(p.y);
        if (p.type === 'heart') { c.globalAlpha = clamp(p.life, 0, 1); R(x, y, 2, 1, '#f07a8a'); R(x + 3, y, 2, 1, '#f07a8a'); R(x, y + 1, 5, 1, '#f07a8a'); R(x + 1, y + 2, 3, 1, '#f07a8a'); P(x + 2, y + 3, '#f07a8a'); } else if (p.type === 'rain') R(x, y, 1, 5, 'rgba(200,215,235,0.6)');
        else if (p.type === 'steam' || p.type === 'jet') { c.globalAlpha = clamp(p.life, 0, 1) * 0.75; const s = p.type === 'jet' ? 2 + Math.round((1 - p.life) * 3) : 2; R(x - s / 2, y - s / 2, s, s, '#ffffff'); } else if (p.type === 'firefly') { if (Math.floor(time * 3 + p.seed) % 3) { R(x, y, 1, 1, '#e8ff9a'); c.globalAlpha = 0.25; R(x - 1, y - 1, 3, 3, '#d8f57a'); } } else if (p.own) { for (let i = 5; i >= 0; i--) { c.globalAlpha = 1 - i * 0.16; R(p.x - p.vx * i * 0.012, p.y - p.vy * i * 0.012, i < 3 ? 2 : 1, i < 3 ? 2 : 1, i ? p.c : '#fff6cc'); } } else if (p.type === 'shell') { R(x, y, 1, 3, p.c); P(x, y + 4, '#fff6cc'); } else if (p.type === 'star') { if (!p.wished) spot(x - 12, y - 12, 30, 24, '<b>流れ星</b> Shooting star\nQuick, make a wish!', () => wishOn(p)); for (let i = 0; i < 14; i++) { c.globalAlpha = clamp(p.life, 0, 1) * (1 - i / 14); P(x - (p.vx / 22) * i * 0.3, y - (p.vy / 22) * i * 0.3, '#ffffff'); } } else if (p.type === 'spark') { c.globalAlpha = clamp(p.life / 1.1, 0, 1); if (p.trail) { const a = c.globalAlpha; p.trail.forEach(([tx, ty], i) => { c.globalAlpha = a * ((i + 1) / p.trail.length) * 0.8; P(tx, ty, p.c); }); c.globalAlpha = a; R(x, y, 1, 1, '#fff6dc'); } else if (p.big) { R(x, y, 2, 2, p.life > p.white ? '#fff6dc' : p.c); c.globalAlpha *= 0.5; P(p.x - p.vx * 0.07, p.y - p.vy * 0.07, p.c); P(p.x - p.vx * 0.14, p.y - p.vy * 0.14, p.c); } else P(x, y, p.c); } else R(x, y, p.type === 'dot' ? 1 : 2, p.type === 'snow' ? 2 : 1, p.c || SNOW);
        c.globalAlpha = 1;
      }
    }

    // ------------------------------------------------------------- moving
    const keys = new Set();
    let sinceInput = 9;
    let goal = null; // somewhere picked on the map, to drift over to by yourself
    function stop() { me.pause = Math.max(me.pause, 2.2); }
    function press(k, on) {
      if (on) { keys.add(k); goal = null; sinceInput = 0; if (k !== 'down') me.rest = false; } else keys.delete(k);
      if (on && k === 'down' && me.alt < 1) me.rest = !me.rest; // sit down for a while
    }
    // ---------------------------------------------------------------- map
    // The whole world as a little round planet, for finding your way in the air: the road runs
    // round its edge, the higher something is the further out it's drawn, and you're always at
    // the top. Far things pass by slower, so `awayX` says how far *you* have to go to be level.
    const MAP = 84;
    const MAP_C = MAP / 2;
    const MAP_LAND = 13; // the planet's radius
    const seen = new Set(); // who you've been close to
    const awayX = (o) => (o.sky ? near(o.sky.x - me.x * o.sky.k.p, ROAD * o.sky.k.p) / o.sky.k.p : near(o.x - me.x, ROAD));
    const standAt = (o) => (o.sky ? clamp(o.sky.alt - 14, 8, SKY_TOP) : 0);
    const mapR = (alt) => MAP_LAND + 3 + (alt / SKY_TOP) * 21;
    function mapThings() {
      const list = [{ key: 'home', jp: '食堂', en: 'Your restaurant', x: 0, alt: 0, w: 40 }];
      LANDMARKS.forEach((m) => { if (has(m)) list.push({ key: m.id, jp: m.jp, en: m.en, x: m.x, alt: 0, w: m.w }); });
      sky.forEach((e, i) => { if (!e.k.night || night) list.push({ key: 'sky' + i, jp: e.k.jp, en: e.k.en, sky: e, alt: e.alt, w: e.k.w }); });
      return list;
    }
    function onMap(o) {
      const a = (awayX(o) / ROAD) * Math.PI * 2;
      const r = o.sky ? mapR(o.alt) : MAP_LAND + 1;
      return [Math.round(MAP_C + Math.sin(a) * r), Math.round(MAP_C - Math.cos(a) * r)];
    }
    function pickOnMap(list, at) {
      let best = null;
      let bd = 6;
      for (const o of list) { const [x, y] = onMap(o); const d = Math.hypot(x - at.x, y - at.y) - (o.sky && o.sky.k.id === 'moon' ? 2 : 0); if (d < bd) { bd = d; best = o; } }
      return best;
    }
    // Draws it. `at`: where the pointer is on it. Returns what it's over, if anything.
    function drawMap(ctx, h, at) {
      const list = mapThings();
      for (const o of list) if (Math.abs(awayX(o)) * (o.sky ? o.sky.k.p : 1) < 75 && Math.abs(standAt(o) - me.alt) < 70) seen.add(o.key);
      const over = at ? pickOnMap(list, at) : null;
      K.paintOn(ctx, () => {
        const c = K.ctx();
        const spin = (me.x / ROAD) * Math.PI * 2;
        const put = (a, r, w, col) => R(Math.round(MAP_C + Math.sin(a) * r) - (w > 1 ? 1 : 0), Math.round(MAP_C - Math.cos(a) * r) - (w > 1 ? 1 : 0), w, w, col);
        // the sky, darker the further out
        const [, low] = K.skyColors(h);
        for (let r = MAP_C; r > MAP_LAND; r -= 2) E(MAP_C, MAP_C, r, r, mix(low, '#0b0d22', clamp((r - MAP_LAND) / 13, 0, 1)));
        for (let i = 0; i < 40; i++) if (hr(i) > 0.35) put((i / 40) * Math.PI * 2 - spin, mapR(700), 1, night ? 'rgba(170,180,215,0.5)' : 'rgba(255,255,255,0.7)');
        // the planet: sea and land in the middle, and the ground you walk on round it
        E(MAP_C, MAP_C, MAP_LAND, MAP_LAND, GRASS[night ? 1 : 0]);
        E(MAP_C, MAP_C, MAP_LAND - 3, MAP_LAND - 3, night ? '#26406e' : '#5a9ab8');
        [[0.4, 5, 4], [2.6, 6, 3], [4.4, 5, 4]].forEach(([a, r, s]) => E(MAP_C + Math.sin(a - spin) * r, MAP_C - Math.cos(a - spin) * r, s, s - 1, night ? '#2f5a48' : '#7fae5a'));
        for (const o of list) {
          const [x, y] = onMap(o);
          if (o.key === 'home') { R(x - 2, y - 2, 5, 5, C.woodDk); R(x - 1, y - 1, 3, 3, '#ffdf9a'); } else if (o.sky && o.sky.k.id === 'moon') { E(x, y, 4, 4, '#f7efd0'); P(x - 1, y - 1, '#d8cea4'); P(x + 1, y + 1, '#d8cea4'); } else if (o.sky) { const col = seen.has(o.key) ? '#ffc85a' : '#cfe0ff'; if (o.sky.k.n < 3) R(x - 1, y - 1, 2, 2, col); else { c.globalAlpha = seen.has(o.key) ? 0.9 : 0.55; P(x, y, col); c.globalAlpha = 1; } } else R(x - 1, y - 1, 2, 2, seen.has(o.key) ? '#ffc85a' : RED);
        }
        // a ring round what you point at, or where you're off to
        const ring = over || goal;
        if (ring) { const [x, y] = onMap(ring); const d = ring.key === 'home' || (ring.sky && ring.sky.k.id === 'moon') ? 6 : 4; for (let i = 0; i < 16; i++) P(Math.round(x + Math.cos(i * 0.3927) * d), Math.round(y + Math.sin(i * 0.3927) * d), '#fff6cc'); }
        // you
        const my = Math.round(MAP_C - mapR(me.alt)) + 2;
        const mx = MAP_C;
        R(mx - 1, my - 6, 3, 1, C.ink); R(mx - 2, my - 5, 5, 2, C.ink); R(mx - 3, my - 3, 7, 3, C.ink); R(mx - 1, my, 3, 1, C.ink);
        P(mx, my - 4, '#ffffff'); R(mx - 1, my - 3, 3, 1, '#ffffff'); R(mx - 2, my - 2, 5, 2, '#ffffff'); R(mx - 1, my - 1, 3, 1, C.nori || '#2b3a30'); P(mx, my - 5, RED);
      });
      return over;
    }
    // Off to a spot on the map (`there`: straight to one of mapThings, for tests).
    function goTo(at, there) {
      const list = mapThings();
      const o = there || pickOnMap(list, at);
      if (!o) return null;
      me.rest = false;
      goal = o;
      K.sound.pluck(4);
      return seen.has(o.key) || !o.sky ? o.en : 'someone new'; // (no spoilers)
    }
    function jump() {
      me.rest = false;
      if (me.alt < 1 && me.hop <= 0) { me.hopV = 74; K.sound.pop(); } else { me.happy = 1; hearts(AX, scrY(me.alt) - 36, 1); }
    }
    // (whole pixels, all on the same beat: things that stand still never shimmer against each other)
    const sx = (x) => AX + near(Math.round(x) - Math.round(me.x), ROAD);
    const skyX = (e) => Math.round(AX + near(e.x - me.x * e.k.p, ROAD * e.k.p));
    const scrY = (alt) => Math.round(FEET - (alt - camAlt));
    function moveMe(dt) {
      sinceInput += dt;
      const h = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
      const flying = me.alt > 1;
      let want = 0;
      let rise = null;
      if (goal) {
        const gx = awayX(goal);
        const ga = standAt(goal) - me.alt;
        const beside = Math.min(30, goal.w / 2 + 14);
        if (Math.abs(gx) < beside + 3 && Math.abs(ga) < 5) { if (goal.alt === 0) me.alt = 0; me.happy = 1.6; me.pause = 5; goal = null; } else {
          const go = Math.abs(gx) < beside ? 0 : gx - Math.sign(gx) * (beside - 4);
          want = clamp(go * 1.3, -1, 1) * Math.min(155, 16 + Math.abs(go) * 1.2);
          if (want) me.dir = Math.sign(want);
          rise = clamp(ga * 1.2, -(100 + me.alt * 0.16), 88 + me.alt * 0.158);
          if (goal.alt === 0 && flying) rise = Math.min(rise, -22);
          me.pause = 0;
        }
      }
      if (goal) { /* (on the way) */ } else if (h) { want = h * (flying ? 110 + me.alt * 0.027 : 76); me.dir = h; me.pause = 0; } else if (!me.rest && me.pause <= 0 && !REDUCED_MOTION) want = me.dir * (flying ? 27 + me.alt * 0.01 : 21); // with no keys held, you just stroll on
      if (!h) me.pause = Math.max(0, me.pause - dt);
      me.vx += (want - me.vx) * Math.min(1, dt * (h ? 7 : 3));
      if (Math.abs(me.vx) < 0.5 && !want) me.vx = 0;
      // whatever a firework has pushed you with, on top; the air wears it off, fast low down
      // and hardly at all in space (the jetpack steadies you a little)
      if (me.kx || me.ky) {
        const k = Math.exp(-(0.3 + 1.5 * airAt(me.alt)) * dt);
        me.kx *= k;
        me.ky *= k;
        if (me.alt <= 0 || Math.hypot(me.kx, me.ky) < 0.4) { me.kx = 0; me.ky = 0; }
      }
      const dx = (me.vx + me.kx) * dt;
      me.x += dx;
      if (me.x >= ROAD || me.x < 0) {
        // (the far layers have loops of their own that fit a whole number of times, so nothing jumps)
        me.x = ((me.x % ROAD) + ROAD) % ROAD;
        friends.forEach((f) => { f.x -= Math.sign(dx) * ROAD; });
        laps++;
      }
      // the jetpack: hold up to climb (faster the higher you are), down to come back
      const up = keys.has('up') || (rise > 8);
      const down = keys.has('down') && flying;
      const top = 88 + me.alt * 0.158;
      const wantV = rise != null ? rise : up ? top : down ? -top * 1.15 : 0;
      me.vy += (wantV - me.vy) * Math.min(1, dt * (wantV ? 3.2 : 3.8));
      if (me.alt >= SKY_TOP) { me.vy = Math.min(0, me.vy); me.ky = Math.min(0, me.ky); }
      const was = me.alt;
      me.alt = clamp(me.alt + (me.vy + me.ky) * dt, 0, SKY_TOP);
      if (me.alt < 1 && !up) {
        if (was >= 1) { K.sound.pop(); for (let i = 0; i < 6; i++) parts.push({ type: 'steam', x: AX + rand(-10, 10), y: FEET, vx: rand(-14, 14), vy: -rand(1, 5), life: 0.6 }); }
        me.alt = 0;
        me.vy = 0;
      }
      me.thrust = up;
      if (up && was < 1) K.sound.phraseUp();
      if (me.hopV || me.hop > 0) { me.hopV -= 230 * dt; me.hop += me.hopV * dt; if (me.hop <= 0) { me.hop = 0; me.hopV = 0; } }
      me.step += Math.abs(dx) * 0.11;
      if ((up || (flying && Math.random() < dt * 9)) && me.alt > 0) for (const d of [-13, 13]) if (Math.random() < dt * 24) parts.push({ type: 'jet', x: AX + d + rand(-1, 1), y: scrY(me.alt) - 5, vx: rand(-4, 4), vy: rand(16, 34) + Math.max(0, me.vy) * 0.25, life: rand(0.5, 1) });
      const c0 = camAlt;
      const camGoal = Math.max(0, me.alt - 58);
      camAlt += (camGoal - camAlt) * Math.min(1, dt * 9);
      if (me.alt === 0 && camAlt < 0.4) camAlt = 0;
      return [dx, camAlt - c0];
    }
    let laps = 0;

    // Everyone who lives with you comes along, in a line behind you.
    function syncFriends() {
      const want = K.companions().slice(0, 6);
      friends = want.map((id, i) => friends.find((f) => f.id === id) || { id, x: me.x - (24 + i * 17), alt: 0, dir: 1, react: 0, moving: false });
    }
    function moveFriends(dt) {
      friends.forEach((f, i) => {
        const to = me.x - me.dir * (27 + i * 18);
        const d = to - f.x;
        // (at your pace, plus a little to close the gap, so nobody darts about)
        const cap = 72 + Math.abs(me.vx) * 0.5;
        const v = me.vx + clamp(d * 2.6, -cap, cap);
        f.moving = Math.abs(v) > 5;
        f.step = (f.step == null ? i * 0.37 : f.step) + (f.moving ? Math.min(7, 2.3 + Math.abs(v) * 0.07) * dt : 0);
        if (f.moving) f.dir = Math.sign(v);
        else f.dir = me.dir;
        f.x += v * dt;
        if (Math.abs(d) > 400) f.x = to;
        const goal = me.alt > 1 ? Math.max(0, me.alt - 4 + Math.sin(time * 1.7 + i) * 5) : 0;
        f.alt += (goal - f.alt) * Math.min(1, dt * (5 - i * 0.4));
        if (f.alt < 0.8 && goal === 0) f.alt = 0;
        f.react = Math.max(0, f.react - dt);
      });
    }

    function moveAnimals(dt) {
      for (const a of animals) {
        if (Math.abs(near(a.x - me.x, ROAD)) > 260) continue;
        a.react = Math.max(0, a.react - dt);
        a.t -= dt;
        if (a.t <= 0) { a.walk = !a.walk; a.t = a.walk ? rand(1.2, 3.2) : rand(3, 8); if (a.walk) a.dir = Math.abs(a.x - a.home) > 22 ? Math.sign(a.home - a.x) : pick([-1, 1]); }
        if (a.walk && !a.react) a.x += a.dir * dt * ({ turtle: 2.5, hare: 14, deer: 9, boar: 10 }[a.kind] || 6);
      }
      for (const w of walkers) {
        w.react = Math.max(0, w.react - dt);
        if (!w.react) w.x = (w.x + w.dir * dt * w.v + ROAD) % ROAD;
      }
      for (const e of sky) {
        e.react = Math.max(0, e.react - dt);
        const v = { swallow: 22, cranes: 13, plane: 28, dragon: 8, balloon: 3, satellite: 7, ufo: 4, comet: -8, neko: 2 }[e.k.id];
        if (v) e.x += (e.k.id === 'comet' ? 1 : e.dir) * v * dt;
      }
    }
    // Other onigiri out for a stroll.
    const walkers = Array.from({ length: 7 }, (_, i) => ({ x: 260 + i * 510 + hr(i) * 160, dir: i % 2 ? 1 : -1, v: 6 + hr(i + 2) * 4, react: 0, i, c: { id: i, guest: { kind: 'regular' }, look: K.guestLook({ deck: 'walker' + i * 7 }) } }));

    function update(dt) {
      time += dt;
      night = K.night();
      grow();
      for (const k of Object.keys(shake)) shake[k] = Math.max(0, shake[k] - dt);
      me.happy = Math.max(0, me.happy - dt);
      me.blink -= dt;
      if (me.blink < 0) me.blink = rand(2.5, 5);
      const [dx, dy] = moveMe(dt);
      moveFriends(dt);
      moveAnimals(dt);
      weather(dt);
      if (camAlt > 950 && camAlt < 2200 || (night && camAlt < 400)) {
        shootT -= dt;
        if (shootT < 0) { shootT = camAlt > 950 ? rand(1.4, 4) : rand(10, 22); parts.push({ type: 'star', x: rand(40, W + 60), y: rand(-6, 60), vx: -rand(120, 190), vy: rand(50, 90), life: 0.9 }); }
      }
      if (K.festive() && !REDUCED_MOTION && camAlt < 500) {
        fireT -= dt;
        if (fireT < 0) { fireT = rand(1.2, 2.8); firework(rand(40, W - 40), rand(18, 66), 142); }
      }
      const popped = [];
      for (const p of parts) {
        p.life -= dt;
        if (p.type === 'shell' && p.life <= 0) popped.push(p);
        if (p.own) { const air = airAt(camAlt); p.g = 40 * air; p.drag = 0.7 * air; }
        if (p.g) p.vy += p.g * dt;
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
        if (p.seed == null) p.seed = rand(0, 9);
        if (p.type === 'snow' || p.type === 'leaf' || p.type === 'petal') p.vx += Math.sin(time * 2 + p.seed * 7) * 8 * dt;
        if (p.trail) { p.trail.forEach((q) => { q[0] -= dx; q[1] += dy; }); p.beat = (p.beat || 0) - dt; if (p.beat <= 0) { p.beat = 0.05; p.trail.push([p.x, p.y]); if (p.trail.length > 16) p.trail.shift(); } }
        p.x += p.vx * dt - (p.type === 'star' ? 0 : dx);
        p.y += p.vy * dt + (p.type === 'star' ? 0 : dy);
        if ((p.type === 'snow' || p.type === 'leaf' || p.type === 'petal' || p.type === 'rain') && p.y > 172 + camAlt) p.life = 0;
      }
      parts = parts.filter((p) => p.life > 0 && p.x > -60 && p.x < W + 90 && p.y < H + 50);
      popped.forEach(burst);
      if (parts.length > 700) parts.splice(0, parts.length - 700);
      anchor.x = AX;
      anchor.y = clamp(scrY(me.alt + me.hop) - 40, 40, 140);
    }

    // ------------------------------------------------------------- drawing
    // Things on the ground go on their own layer, so night can darken them without the sky.
    const land = document.createElement('canvas');
    land.width = W;
    land.height = H;
    const gl = land.getContext('2d');
    let glows = [];
    const glow = (x, y, r) => glows.push([x, y, r]);
    const spot = (x, y, w, h, label, click) => { if (x + w > 0 && x < W && y + h > 0 && y < H) K.region({ x, y, w, h, label, click }); };

    function drawSky(h) {
      const [top0, bottom0] = K.skyColors(h);
      const a = camAlt;
      const step = (from, to) => clamp((a - from) / (to - from), 0, 1);
      const top = mix(mix(mix(top0, '#2f62a8', step(300, 950) * (night ? 0.1 : 0.6)), '#0e1744', step(900, 1500)), '#05060f', step(1500, 2100));
      const bottom = mix(mix(mix(bottom0, '#a8d0ea', step(500, 1000) * (night ? 0.1 : 0.7)), '#22347c', step(1100, 1750)), '#090a1a', step(1750, 2300));
      const bands = 14;
      for (let i = 0; i < bands; i++) R(0, Math.floor((H * i) / bands), W, Math.ceil(H / bands) + 1, mix(top, bottom, i / (bands - 1)));
      const grey = K.raining() && !winter ? 1 - step(350, 650) : 0;
      if (grey > 0) R(0, 0, W, H, `rgba(70,80,100,${0.35 * grey})`);
      // stars: at night, or by day from the stratosphere up
      const sa = Math.max(night && !grey ? 1 : 0, step(950, 1500));
      const c = K.ctx();
      if (sa > 0) {
        drawStars(c, sa, a);
        c.globalAlpha = 1;
      }
      // the sun by day and a small moon by night (the real one is further up)
      if (!grey) {
        if (h >= 6 && h < 19) {
          const t = (h - 6) / 13;
          const x = 34 + t * (W - 68);
          const y = 96 - Math.sin(t * Math.PI) * 70;
          E(x, y, 12, 12, 'rgba(255,241,184,0.35)'); E(x, y, 9, 9, h > 17 ? '#f6b26b' : '#fff1b8');
        } else if (a < 1900) { E(W - 58, 30, 10, 10, '#f7efd0'); E(W - 53, 27, 8, 8, mix(top, bottom, 0.12)); }
      }
      if (a > 1450 && a < 2350) aurora(Math.sin(clamp((a - 1450) / 900, 0, 1) * Math.PI));
    }
    function drawStars(c, sa, a) {
      const n = starsFor(K.known());
      const ox = me.x * (STAR_W / ROAD); // (once round the road is once round the sky)
      const at = (x) => Math.round(AX + near(x - ox, STAR_W));
      const low = a > 1200 ? H : 122;
      const what = `One for every ${STAR_CARDS} cards you know by heart\n${plural(K.known(), 'card')} so far`;
      for (let i = 0; i < n; i++) {
        const x = at(hr(i) * STAR_W);
        const y = Math.round(hr(i + 900) * (H - 6));
        if (x < 0 || x > W || y > low) continue;
        const big = i % 11 === 0;
        c.globalAlpha = sa * (Math.floor(time * 1.5 + i) % 7 === 0 ? 0.35 : big ? 1 : 0.8);
        R(x, y, big ? 2 : 1, big ? 2 : 1, i % 5 === 0 ? '#ffe2b8' : i % 7 === 0 ? '#bcd4ff' : '#f5f0d8');
        if (big && sa > 0.5) spot(x - 3, y - 3, 8, 8, `<b>星</b> A star\n${what}`, () => { K.sound.koto(K.sound.scaleNote(5 + (i % 6)), 0, 1.2); parts.push({ type: 'spark', x, y, vx: 0, vy: -6, life: 1, c: '#fff6cc' }); });
      }
      for (const k of CONSTELLATIONS) {
        if (K.known() < k.at) continue;
        const pts = k.pts.map(([x, y]) => [at(k.pts[0][0]) + x - k.pts[0][0], y]);
        const x0 = Math.min(...pts.map((p) => p[0]));
        const x1 = Math.max(...pts.map((p) => p[0]));
        if (x1 < 0 || x0 > W) continue;
        const y0 = Math.min(...pts.map((p) => p[1]));
        const y1 = Math.max(...pts.map((p) => p[1]));
        const on = shake['c_' + k.id] > 0;
        c.globalAlpha = sa * (on ? 0.9 : 0.28);
        k.lines.forEach(([p, q]) => line(pts[p][0], pts[p][1], pts[q][0], pts[q][1], on ? '#ffe6a8' : '#bcd4ff'));
        c.globalAlpha = sa;
        pts.forEach(([x, y]) => { R(x - 1, y, 3, 1, '#fff6cc'); R(x, y - 1, 1, 3, '#fff6cc'); });
        if (sa > 0.5) spot(x0 - 3, y0 - 3, x1 - x0 + 7, y1 - y0 + 7, `<b>${k.jp}</b> ${k.en}\nJoined up at ${fmt(k.at)} cards known by heart`, () => { shake['c_' + k.id] = 2.5; k.pts.forEach((p, i) => K.sound.koto(K.sound.scaleNote(i + 2), i * 0.12, 1)); });
      }
      c.globalAlpha = 1;
    }
    function aurora(k) {
      const c = K.ctx();
      for (let x = 0; x < W; x += 2) {
        const u = (x + me.x * 0.2) * 0.02;
        const y = 44 + Math.sin(u + time * 0.3) * 16 + Math.sin(u * 2.7 - time * 0.2) * 7;
        const len = 34 + Math.sin(u * 5 + time) * 12;
        c.globalAlpha = 0.16 * k * (0.7 + 0.3 * Math.sin(u * 9 + time * 1.4));
        R(x, y, 2, len, '#6af0b0'); R(x, y - len * 0.4, 2, len * 0.5, '#9a7af0'); R(x, y + len * 0.5, 2, len * 0.3, '#b8ffd8');
      }
      c.globalAlpha = 1;
    }

    function drawFar() {
      if (camAlt > 1050) return;
      // 富士山, the same one as in the window
      const fx = Math.round(AX + near(95 - me.x * 0.1875, ROAD * 0.1875));
      const fy = Math.round(142 + camAlt * 0.1 + Math.max(0, camAlt - 680) * 0.35);
      const top = K.skyColors(K.hour())[0];
      const mcol = night ? '#2c2f55' : mix('#6a6fa8', top, 0.35);
      const cap = night ? '#c9cbe6' : '#fbfbff';
      if (camAlt > 20) {
        // the plains around it, hazy from up here
        const haze = mix(winter ? '#dfe8f0' : GREEN[SEASON][0], K.skyColors(K.hour())[1], 0.55);
        const plain = night ? '#26344a' : haze;
        for (let x = 0; x < W; x += 4) R(x, fy - 3 - Math.round(Math.sin((x + me.x * 0.1875) * 0.05) * 2), 4, H + 10 - fy, plain);
        for (let i = 0; i < 26; i++) { const x = AX + near(golden(i) * 720 - me.x * 0.1875, 720); E(x, fy + 6 + (i % 6) * 6, 14 + (i % 4) * 5, 2, shade(plain, i % 2 ? 0.1 : -0.07)); }
      }
      for (let r = 0; r < 92; r++) {
        const hw = Math.round(7 + r * 0.9 + (r * r) / 130);
        const y = fy - 92 + r;
        R(fx - hw, y, hw * 2, 1, mcol);
        R(fx + Math.round(hw * 0.2), y, Math.round(hw * 0.8), 1, shade(mcol, -0.07));
        if (r < (winter ? 34 : SEASON === 'summer' ? 12 : 22)) {
          // the snow's ragged edge
          const edge = (winter ? 34 : SEASON === 'summer' ? 12 : 22) - 9;
          for (let i = -hw; i < hw; i++) if (r < edge + Math.abs(Math.sin(i * 0.45)) * 9) P(fx + i, y, i > hw * 0.3 ? shade(cap, -0.08) : cap);
        }
      }
      // hills, then a line of far-off trees
      if (camAlt < 420) {
        const hy = Math.round(140 + camAlt * 0.45);
        const hill = winter ? (night ? '#5a6484' : '#c4d2e0') : night ? '#26344a' : mix(GREEN[SEASON][0], top, 0.45);
        for (let x = 0; x < W; x += 2) {
          const u = ((x - AX + me.x * 0.25) / (ROAD * 0.25)) * Math.PI * 2;
          const y = Math.round(hy - 15 - Math.sin(u * 5) * 6 - Math.sin(u * 11 + 1) * 4 - Math.sin(u * 23 + 2) * 1.5);
          R(x, y, 2, 190 - y, hill);
        }
        const ty = Math.round(141 + camAlt * 0.62);
        const tcol = winter ? (night ? '#6a7490' : '#dde6ef') : night ? '#1e2a2a' : SEASON === 'autumn' ? '#b5562f' : SEASON === 'spring' ? '#e7a7bd' : '#4f7a3a';
        const len = ROAD * 0.4;
        for (let i = 0; i < 128; i++) {
          const x = AX + near(i * 12 - me.x * 0.4, len);
          if (x < -10 || x > W + 10) continue;
          E(x, ty, 8, 5 + hr(i) * 4, i % 2 ? tcol : shade(tcol, -0.12));
        }
      }
    }
    function drawClouds() {
      const len = ROAD * 0.5;
      const day = K.raining() && !winter ? '#9aa3b3' : '#ffffff';
      const col = night ? '#3a3d62' : day;
      for (let i = 0; i < 40; i++) {
        const alt = 104 + golden(i, 0.754877) * 1000;
        const y = scrY(alt);
        if (y < -14 || y > H + 14) continue;
        const x = AX + near(golden(i) * len + time * (1 + (i % 3)) - me.x * 0.5, len);
        const s = 1 + (i % 3) * 0.35;
        E(x, y, 15 * s, 4 * s, col); E(x + 9 * s, y - 3 * s, 9 * s, 4 * s, col); E(x - 7 * s, y - 3 * s, 7 * s, 3 * s, col);
        E(x + 2, y + 3 * s, 11 * s, 1, shade(col, -0.08));
      }
    }
    // 雲海: a floor of cloud with Fuji's summit above it
    function drawCloudSea() {
      const y = Math.round(FEET - (730 - camAlt) * 0.38);
      if (y < -90 || y > H + 20) return;
      const base = night ? '#4a4e78' : K.hour() > 16.5 || K.hour() < 7 ? '#f6d9c8' : '#f4f8fc';
      for (let l = 0; l < 3; l++) {
        const len = ROAD * [0.3, 0.45, 0.6][l];
        const n = Math.round(len / 24);
        const col = shade(base, [-0.1, -0.05, 0][l]);
        const yy = y + l * 15;
        for (let i = 0; i < n; i++) {
          const x = AX + near((i / n) * len - me.x * [0.3, 0.45, 0.6][l], len);
          if (x > -26 && x < W + 26) E(x, yy + Math.sin(i * 2.4 + time * 0.4) * 2, 20, 9 + hr(i + l) * 5, col);
        }
        // (from below it's a bank of clouds; it closes up into a floor as you come through)
        const floor = clamp((camAlt - 500) / 130, 0, 1);
        if (floor > 0) R(0, yy + 4, W, (l === 2 ? H + 90 - yy : 16) * floor, col);
      }
    }
    // the planet's edge, from high up: land and sea turning as you go
    function drawEarth() {
      if (camAlt < 1000) return;
      const u = clamp((camAlt - 1000) / 1900, 0, 1);
      const rad = lerp(1100, 210, Math.pow(u, 0.7));
      const top = lerp(196, 148, Math.min(1, u * 2.2));
      const c = K.ctx();
      for (let x = 0; x < W; x += 2) {
        const dx = x - W / 2;
        if (Math.abs(dx) >= rad) continue;
        const y = Math.round(top + rad - Math.sqrt(rad * rad - dx * dx));
        if (y > H) continue;
        c.globalAlpha = 0.35;
        R(x, y - 3, 2, 3, '#8fd0ff');
        c.globalAlpha = 1;
        R(x, y, 2, H - y, night ? '#16264e' : '#2f6fb0');
        R(x, y, 2, 1, night ? '#5a80c0' : '#a8dcff');
        const lon = (dx / rad) * 1.2 + (me.x / ROAD) * Math.PI * 2;
        for (let r = 3; r < H - y; r += 3) {
          const n = Math.sin(lon * 3 + r * 0.05) + Math.sin(lon * 7 - r * 0.11 + 1) * 0.7 + Math.sin(lon * 13 + r * 0.21) * 0.4;
          if (n > 0.55) { R(x, y + r, 2, 3, night ? '#1e3a38' : n > 1.2 ? '#6aa858' : '#4f8f52'); if (night && hr(Math.round(lon * 90) + r) > 0.86) P(x, y + r, '#ffd27a'); } else if (Math.sin(lon * 5 + r * 0.16 + time * 0.05) + Math.sin(lon * 11 - r * 0.2) > 1.35) R(x, y + r, 2, 3, night ? '#4a5a88' : '#e8f4ff');
        }
      }
    }

    // the ground dips away to either side, as if the world were small and round
    const curve = (x) => Math.round(((x - W / 2) / 160) ** 2 * (4 + Math.min(24, camAlt * 0.12)));
    const GRASS = { spring: ['#8cbc5e', '#7aac50', '#a8d078'], summer: ['#66a04c', '#568e40', '#80b85e'], autumn: ['#b0a052', '#9e8c44', '#c8b468'], winter: ['#e8eef5', '#d8e2ec', '#ffffff'] }[SEASON];
    function drawGround() {
      const road = winter ? ['#cfcfcc', '#dfe0de', '#b8b8b6'] : ['#b8a88e', '#cbbca2', '#a49478'];
      const oy = Math.round(camAlt);
      const cam = Math.round(me.x) - AX;
      for (let x = -(((cam % 2) + 2) % 2); x < W; x += 2) {
        const y = oy + curve(x);
        const wx = (((cam + x) % ROAD) + ROAD) % ROAD / 2;
        R(x, 139 + y - (hr(wx) > 0.7 ? 1 : 0), 2, 60, GRASS[0]);
        if (hr(wx + 7000) > 0.8) R(x, 142 + y + Math.floor(hr(wx) * 6), 1, 2, GRASS[1]);
        R(x, 151 + y, 2, 14, road[0]);
        R(x, 151 + y, 2, 1, road[1]);
        R(x, 164 + y, 2, 1, road[2]);
        if (hr(wx + 3000) > 0.86) R(x, 153 + y + Math.floor(hr(wx + 1) * 10), 2, 1, hr(wx) > 0.5 ? road[1] : road[2]);
        if (hr(wx + 9000) > 0.72) R(x, 165 + y + Math.floor(hr(wx + 4) * 12), 1, 2, hr(wx) > 0.5 ? GRASS[1] : GRASS[2]);
        // wild flowers: more kinds of them the more you've reviewed
        if (!winter && hr(wx + 5000) > 0.94) P(x, (hr(wx + 2) > 0.5 ? 166 : 141) + y + Math.floor(hr(wx + 6) * 6), ['#ffffff', '#f2cf3a', '#f2a9c0', '#8a9ae0', '#e0604b'][Math.floor(hr(wx + 8) * Math.min(5, 1 + Math.sqrt(K.reviews()) / 20))]);
      }
    }
    function drawStream() {
      if (!has(bridge)) return;
      const x = sx(bridge.x);
      if (x < -70 || x > W + 70) return;
      const y0 = Math.round(camAlt) + curve(x);
      const wcol = night ? '#3a5a80' : winter ? '#8fb4c8' : '#5a9ab8';
      for (let r = 0; r < 42; r++) { const m = Math.round(Math.sin(r / 7) * 3); R(x - 22 + m, 139 + y0 + r, 44, 1, wcol); if (r % 4 === 0) R(x - 16 + m + ((r * 5 + Math.floor(time * 9)) % 26), 139 + y0 + r, 6, 1, shade(wcol, 0.35)); R(x - 23 + m, 139 + y0 + r, 2, 1, STONE); R(x + 21 + m, 139 + y0 + r, 2, 1, STONE); }
      bridgePart(x, y0, false);
      spot(x - 34, 134 + y0, 68, 28, label(bridge), () => tapLandmark(bridge));
    }
    function bridgePart(x, y0, front) {
      for (let i = -36; i <= 36; i++) {
        const l = Math.round(12 * Math.cos((i / 36) * (Math.PI / 2)));
        const y = 151 + y0 - l;
        if (!front) { R(x + i, y, 1, 13, i % 4 ? '#a8602f' : '#8a4c24'); R(x + i, y - 8, 1, 2, RED); if (i % 9 === 0) R(x + i, y - 9, 2, 10, RED_DK); } else { R(x + i, y + 12, 1, 3, RED); R(x + i, y + 5, 1, 2, '#e0604b'); if (i % 9 === 0) { R(x + i, y + 3, 2, 11, RED); if (i % 18 === 0) R(x + i, y + 2, 2, 1, C.gold); } }
      }
    }

    const label = (m) => `<b>${m.jp}</b> ${m.en}\nHere since ${fmt(m.at)} reviews`;
    function blitTree(t, x, y) {
      const s = shake[t.id] > 0 ? Math.round(Math.sin(shake[t.id] * 30)) : 0;
      K.blit(treeCanvas(t), x - 36 + s, y - 86);
    }
    function drawTrees(oy) {
      const len = ROAD * 0.6;
      for (const t of trees) {
        if (!t.back) continue;
        const x = AX + near(Math.round(t.x) - Math.round(me.x * 0.6), len);
        if (x > -36 && x < W + 36) blitTree(t, x, 141 + Math.round(oy * 0.85) + curve(x));
      }
    }
    function treeLabel(t) {
      const k = TREES[t.type];
      return `<b>${k.jp}</b> ${k.en}\n${t.from ? `Planted at ${fmt(t.from)} reviews` : 'Here from the start'}`;
    }
    function drawShop(oy) {
      // your own restaurant, from the street
      const x = sx(0);
      if (x < -90 || x > W + 90) return;
      const by = BACK + 2 + oy + curve(x);
      const th = K.theme;
      const on = K.lanternsOn();
      R(x - 58, by - 46, 117, 46, '#d8c49a');
      R(x - 58, by - 14, 117, 14, C.woodMd); for (let i = -56; i < 58; i += 6) R(x + i, by - 14, 1, 14, C.wood);
      [-58, -14, 13, 57].forEach((d) => R(x + d, by - 46, 2, 46, C.woodDk));
      // the window, with whatever the curtains are doing
      R(x - 50, by - 38, 31, 22, C.woodDk); R(x - 49, by - 37, 29, 20, K.curtainsShut() ? '#34466e' : on ? '#ffdf9a' : '#f3e6c8');
      for (let i = 1; i < 3; i++) R(x - 49 + i * 10, by - 37, 1, 20, C.wood); R(x - 49, by - 28, 29, 1, C.wood);
      // the doorway and noren
      R(x - 12, by - 38, 25, 38, on ? '#e8b868' : '#4a3422');
      if (K.doorShut()) { R(x - 11, by - 37, 23, 24, '#efe3c4'); for (let i = 0; i < 23; i += 6) R(x - 11 + i, by - 37, 1, 24, C.wood); R(x - 11, by - 13, 23, 13, C.woodMd); } else for (let i = 0; i < 3; i++) { const s = Math.round(Math.sin(time * 1.6 + i) * 0.7); R(x - 11 + i * 8, by - 38, 7, 8, th); R(x - 11 + i * 8 + s, by - 30, 7, 6, th); R(x - 11 + i * 8, by - 38, 7, 1, shade(th, -0.25)); }
      R(x + 21, by - 38, 30, 20, C.woodDk); R(x + 22, by - 37, 28, 18, on ? '#ffdf9a' : '#f3e6c8'); for (let i = 5; i < 28; i += 6) R(x + 22 + i, by - 37, 1, 18, C.wood); R(x + 22, by - 28, 28, 1, C.wood);
      // roofs and the sign
      for (let r = 0; r < 7; r++) R(x - 60 - r, by - 53 + r, 121 + r * 2, 1, r % 2 ? ROOF : ROOF_HI);
      R(x - 67, by - 46, 135, 1, shade(ROOF, -0.35));
      R(x - 40, by - 66, 81, 13, '#cdb788'); R(x - 40, by - 66, 1, 13, C.woodDk); R(x + 40, by - 66, 1, 13, C.woodDk);
      roof(x, by - 80, 52, 14, ROOF, ROOF_HI);
      R(x - 24, by - 65, 49, 12, '#5a3a22'); R(x - 23, by - 64, 47, 10, '#6b4428');
      '食堂'.split('').forEach((ch, i) => texts.push([ch, x - 6 + i * 13, by - 58.6, 8.5, '#fff3dc']));
      if (winter) R(x - 61, by - 54, 123, 2, SNOW);
      [-17, 18].forEach((d) => { R(x + d - 1, by - 46, 2, 2, C.woodDk); E(x + d, by - 39, 4, 5, on ? '#e8604a' : RED); R(x + d - 4, by - 40, 9, 1, RED_DK); R(x + d - 4, by - 37, 9, 1, RED_DK); if (on) glow(x + d, by - 39, 20); });
      spot(x - 60, by - 80, 121, 80, `<b>食堂</b> ${K.esc(K.shopName)}\nYour restaurant. Click to go back inside`, () => K.goIn());
      // 花火: mortars and a crate of shells
      const fxx = x - 79;
      const fh = by + 3;
      R(fxx - 9, fh - 8, 9, 8, C.woodLt); R(fxx - 9, fh - 8, 9, 1, C.woodTopHi); E(fxx - 6, fh - 10, 2, 2, RED); E(fxx - 2, fh - 10, 2, 2, '#e0a13a');
      [[2, 13], [6, 17], [10, 11]].forEach(([d, hh]) => { R(fxx + d, fh - hh, 3, hh, '#4a5262'); R(fxx + d, fh - hh, 3, 1, '#6a7488'); R(fxx + d, fh - Math.round(hh / 2), 3, 1, RED); });
      spot(fxx - 10, fh - 18, 24, 19, `<b>花火</b> Fireworks\n${K.goalMet() ? 'You reached your goal today!' : 'Reach your daily goal and they go up by themselves after dark'}`, () => { stop(); me.happy = 2; if (REDUCED_MOTION) { hearts(fxx, fh - 20, 3); K.sound.chime(); return; } for (let i = 0; i < 3; i++) setTimeout(() => firework(clamp(sx(0) - 79 + [3, 7, 11][i] + rand(-26, 26), 14, W - 14), rand(20, 60), 132), i * 330); sayOnce('hanabi', ['たまや〜!', 'Tamaya! Kagiya!']); });
      // guests lining up for a table
      const waiting = Math.min(6, K.waiting());
      for (let i = 0; i < waiting; i++) {
        const qx = x + 32 + i * 16;
        K.drawGuest(qx, by + 4, queue[i], { hop: Math.floor(time * 1.8 + i * 3) % 8 === 0 ? 1 : 0, blink: Math.floor(time * 10 + i * 9) % 37 === 0, look: -1 });
        spot(qx - 8, by - 12, 16, 17, `<b>行列</b> ${plural(K.waiting(), 'guest')} waiting\nGo inside to seat them`, () => { K.sound.pop(); hearts(qx, by - 16, 1); sayOnce('queue', ['もうすぐ!', 'Your table is nearly ready!']); });
      }
      // the sign for what comes next
      const px = x + 82 + Math.max(0, waiting - 2) * 16;
      const s = summary();
      R(px, by - 20, 2, 20, C.woodDk); R(px - 12, by - 27, 26, 11, C.woodLt); R(px - 12, by - 27, 26, 1, C.woodTop); if (winter) R(px - 12, by - 28, 26, 1, SNOW);
      texts.push(['道標', px + 1, by - 21.2, 6, '#fff3dc']);
      spot(px - 13, by - 28, 28, 28, `<b>道標</b> Signpost\n${plural(s.trees, 'tree')} and ${plural(s.marks, 'landmark')} so far, from ${plural(K.reviews(), 'review')}\n${s.nextTree ? `Next tree in ${plural(s.nextTree, 'review')}` : 'The forest is full grown'}${s.next ? `\nNext landmark: ${s.next.en}, in ${fmt(s.next.at - K.reviews())}` : ''}`, () => { K.sound.pluck(3); stop(); });
    }
    const queue = Array.from({ length: 6 }, (_, i) => ({ id: i, guest: { kind: 'regular' }, look: K.guestLook({ deck: 'queue' + i * 5 }) }));

    function drawLand() {
      const oy = Math.round(camAlt);
      drawTrees(oy);
      drawGround();
      drawStream();
      for (const m of LANDMARKS) {
        const x = sx(m.x);
        if (x < -70 || x > W + 70 || m === bridge) continue;
        const by = BACK + oy + curve(x);
        if (has(m)) { LANDMARK_ART[m.id](x, by); spot(x - m.w / 2, by - m.h, m.w, m.h, label(m), () => tapLandmark(m)); } else if (m === nextMark()) plot(m, x, by);
      }
      if (nextMark() === bridge) { const x = sx(bridge.x); if (x > -40 && x < W + 40) plot(bridge, x, BACK + oy + curve(x)); }
      for (const m of GARDEN) {
        const x = sx(m.x);
        if (!has(m) || x < -40 || x > W + 40) continue;
        const by = BACK + oy + curve(x);
        GARDEN_ART[m.id](x, by, m);
        spot(x - m.w / 2, by - m.h, m.w, m.h, gardenLabel(m), () => tapGarden(m));
      }
      drawShop(oy);
      for (const t of trees) {
        if (t.back) continue;
        const x = sx(t.x);
        if (x < -36 || x > W + 36) continue;
        const y = BACK + t.y + oy + curve(x);
        blitTree(t, x, y);
        const hh = TREES[t.type].low ? 9 + t.s * 4 : [18, 32, 48, 60][t.s];
        spot(x - 9, y - hh, 18, hh, treeLabel(t), () => { shake[t.id] = 0.7; leaves(x, y - hh * 0.7, t); K.sound.pluck(2 + (Math.round(t.x) % 7)); stop(); });
      }
      for (const a of animals) {
        const x = sx(a.x);
        if (x < -20 || x > W + 20) continue;
        const k = ANIMALS[a.kind];
        const f = a.walk ? Math.floor(time * 5 + a.i * 0.4) % 2 : 0;
        const up = a.react > 0 ? Math.round(Math.abs(Math.sin(a.react * 9)) * 5) : a.walk && (a.kind === 'frog' || a.kind === 'hare') ? f * 2 : 0;
        const y = a.y + oy + curve(x);
        ANIMAL_ART[a.kind](art(x, y, a.dir), f, up);
        spot(x - k.w / 2 - 1, y - k.h - 1, k.w + 2, k.h + 2, `<b>${k.jp}</b> ${k.en}`, () => tapAnimal(a));
      }
      for (const w of walkers) {
        const x = sx(w.x);
        if (x < -20 || x > W + 20) continue;
        const y = 157 - lift(w.x) + oy + curve(x);
        K.drawGuest(x, y, w.c, { hop: w.react > 0 ? Math.round(Math.abs(Math.sin(w.react * 8)) * 4) : Math.floor(time * 3.6 + w.i * 0.6) % 2, mood: w.react > 0 ? 'happy' : undefined, blink: Math.floor(time * 10 + w.i * 7) % 41 === 0, look: w.dir });
        if (K.raining() && !winter) umbrella(x, y - 17, ['#3b6ea5', '#e0a13a', RED][w.i % 3]);
        spot(x - 8, y - 17, 16, 18, '<b>お客さん</b> A regular, out for a walk', () => { w.react = 1.6; stop(); hearts(x, y - 18, 1); K.sound.pop(); note = false; K.say(pick([['こんにちは!', 'Hello! Lovely day for it'], ['いい天気ですね', 'Nice weather, isn’t it?'], ['また食べに行きます', 'I’ll be in for lunch soon'], ['勉強お疲れ様!', 'Good work with your studying!']]), { x, y: y - 20 }); });
      }
    }
    function umbrella(x, y, c) { for (let r = 0; r < 5; r++) { const hw = [2, 6, 9, 11, 12][r]; R(x - hw, y - 6 + r, hw * 2 + 1, 1, r === 4 ? shade(c, -0.25) : c); } R(x, y - 8, 1, 2, C.woodDk); }
    function plot(m, x, by) {
      // where the next landmark will stand
      const left = m.at - K.reviews();
      [-20, 20].forEach((d) => { R(x + d, by - 9, 2, 9, C.woodLt); }); for (let i = -19; i < 20; i++) P(x + i, by - 7 + Math.round((1 - (i / 20) ** 2) * 2), '#e8dcc0');
      R(x, by - 14, 2, 14, C.woodDk); R(x - 9, by - 20, 20, 9, C.woodTop); R(x - 9, by - 20, 20, 1, C.woodTopHi);
      texts.push(['予定', x + 1, by - 15.4, 5.4, '#3e2717']);
      spot(x - 21, by - 21, 43, 22, `<b>予定地</b> Coming soon: ${m.en}\n${fmt(left)} more ${left === 1 ? 'review' : 'reviews'} to go`, () => { K.sound.pluck(4); stop(); });
    }

    // 日めくり行灯: the lanterns at the roadside, one for each day, today's nearest the shop.
    // Days in a row are tied together with a red cord. Don't break the chain, but if you
    // do, the lanterns you've lit stay lit.
    const DAY_GAP = 26;
    const DAY_X = 60;
    function chainAt(days, i) {
      if (!days[i]) return null;
      let a = i;
      let b = i;
      while (days[a - 1]) a--;
      while (days[b + 1]) b++;
      return { length: b - a + 1, now: a === 0 || (a === 1 && !days[0]), nth: b - i + 1 };
    }
    // Writing out a date is slow, so each is kept until the day turns over. The day is Anki's
    // own (it begins at the hour you've set there), the one the lanterns are counted by.
    let dates = {};
    let datesFor = null;
    function dateOf(i) {
      const day = K.today();
      if (day !== datesFor) { dates = {}; datesFor = day; }
      if (!dates[i]) {
        const [y, m, d] = (day || '').split('-').map(Number);
        const t = d ? new Date(y, m - 1, d - i, 12) : new Date(Date.now() - i * 864e5 - 4 * 36e5);
        dates[i] = i === 0 ? 'Today' : i === 1 ? 'Yesterday' : t.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
      }
      return dates[i];
    }
    function drawDays() {
      const days = K.days();
      const oy = Math.round(camAlt);
      if (oy > 60) return;
      days.forEach((n, i) => {
        if (DAY_X + i * DAY_GAP > ROAD - 60) return;
        const x = sx(DAY_X + i * DAY_GAP);
        if (x < -30 || x > W + 10) return;
        const y = 178 + oy + Math.round(curve(x) * 0.4);
        const c = chainAt(days, i);
        const date = dateOf(i);
        // the cord to the day before
        if (n && days[i + 1]) for (let k = 4; k < DAY_GAP - 3; k++) R(x + k, y - 9 + Math.round(Math.sin(((k - 4) / (DAY_GAP - 7)) * Math.PI) * 3), 1, 1, RED);
        if (n) {
          const tall = n >= 150 ? 2 : n >= 60 ? 1 : 0;
          const on = lit['day' + i] !== false;
          R(x - 4, y - 11 - tall, 9, 11 + tall, C.woodDk); R(x - 3, y - 10 - tall, 7, 8 + tall, on ? '#ffdf9a' : '#e6dccb'); R(x - 1, y - 8 - tall, 3, 4 + tall, on ? '#fff6d8' : '#efe6d4');
          R(x - 5, y - 12 - tall, 11, 1, c.nth % 7 === 0 ? C.gold : C.wood); R(x, y - 10 - tall, 1, 8 + tall, 'rgba(90,58,34,0.35)');
          if (night && on) glow(x, y - 7, 13);
          spot(x - 7, y - 14, 15, 14, `<b>${date}</b> · ${plural(n, 'review')}\nDay ${fmt(c.nth)} of a ${c.length === days.length && days.length >= 140 ? `${fmt(c.length)}+` : fmt(c.length)}-day chain${c.now ? ', still going' : ''}`, () => { lit['day' + i] = !on; K.sound.koto(K.sound.scaleNote((i * 2) % 10), 0, 0.8); if (!on) hearts(x, y - 16, 1); });
        } else if (i === 0) {
          // today's, waiting to be lit
          const p = Math.floor(time * 1.5) % 2;
          R(x - 4, y - 11, 9, 11, C.woodDk); R(x - 3, y - 10, 7, 8, '#b8b0a0'); R(x - 5, y - 12, 11, 1, p ? C.gold : C.wood);
          spot(x - 7, y - 14, 15, 14, `<b>Today</b>\nReview a card to light this lantern${days[1] ? ' and add a day to your chain' : ''}`, () => { K.sound.pop(); });
        } else {
          // a day off is a mossy stone, nothing more
          E(x, y - 2, 4, 2, STONE); E(x - 1, y - 3, 2, 1, winter ? SNOW : '#7fa456');
          spot(x - 6, y - 7, 12, 7, `<b>${date}</b> · a day of rest`, () => { K.sound.pluck(1); hearts(x, y - 8, 1); });
        }
      });
    }

    function drawSkylife() {
      for (const e of sky) {
        const k = e.k;
        if (k.night && !night) continue;
        const y = scrY(e.alt);
        if (y < -60 || y > H + 60) continue;
        const x = skyX(e);
        if (x < -110 || x > W + 110) continue;
        SKY_ART[k.id](x, y, e);
        spot(x - k.w / 2, y - k.h / 2 - (k.id === 'balloon' ? 4 : 0), k.w, k.h, `<b>${k.jp}</b> ${k.en}`, () => tapSky(e));
      }
    }

    function drawFriends() {
      friends.slice().reverse().forEach((f) => {
        const x = Math.round(AX + (f.x - me.x));
        if (x < -20 || x > W + 20) return;
        const air = f.alt > 3;
        const y = scrY(f.alt) - (air ? 0 : lift(f.x));
        const flies = f.id === 'buncho' || f.id === 'tsuru';
        const pose = f.react > 0 ? 'react' : air ? (f.id === 'tsuru' ? 'react' : 'rest') : f.moving ? 'walk' : me.rest ? 'sleep' : 'rest';
        // the ones without wings ride a little cloud
        if (air && !flies) { E(x, y, 10, 3, '#ffffff'); E(x - 6, y + 1, 5, 2, '#e6eef6'); E(x + 6, y + 1, 5, 2, '#f4f8fc'); }
        if (air && f.id === 'buncho') K.flyBird(x, y, f.dir); else K.animal(f.id, x, y - (air && !flies ? 2 : 0), f.dir, pose, Math.floor(f.react > 0 ? time * 6 : f.step || 0) % 2);
        const info = K.animalInfo(f.id);
        spot(x - 9, y - 18, 18, 19, `<b>${K.esc(info.jp)}</b> ${K.esc(info.name)}\nOut for a walk with you`, () => { f.react = 1.5; hearts(x, y - 20, 2); K.voice(f.id); });
      });
    }
    function drawMe() {
      const hop = Math.round(me.hop);
      const air = me.alt > 1;
      const moving = Math.abs(me.vx) > 4 && !air && !hop;
      const feet = scrY(me.alt) - hop - (air ? Math.round(Math.sin(time * 2.4) * 1.5) : lift(me.x));
      const f = Math.floor(me.step) % 4;
      const sit = me.rest && !air;
      const y = feet - 33 + (moving && f % 2 ? 1 : 0) + (sit ? 3 : 0);
      const cx = AX;
      // 湯気ジェット: two bamboo steamers strapped on, only out when you fly
      if (air) for (const d of [-17, 12]) { R(cx + d, y + 10, 6, 16, '#8aba60'); R(cx + d, y + 10, 2, 16, '#b4d88a'); R(cx + d, y + 14, 6, 1, '#4f7a3a'); R(cx + d, y + 20, 6, 1, '#4f7a3a'); R(cx + d + 1, y + 26, 4, 2, C.woodDk); if (me.thrust) R(cx + d + 1, y + 28, 4, 2 + Math.floor(time * 20) % 3, '#ffd27a'); }
      if (!sit) { const s = moving ? [2, 0, -2, 0][f] : 0; const dangle = air ? 1 : 0; R(cx - 6 + s, feet - 4 + dangle, 4, 4 - (moving && f === 1 ? 1 : 0), C.rice); R(cx - 6 + s, feet - 1 + dangle, 4, 1, C.riceSh); R(cx + 3 - s, feet - 4 + dangle, 4, 4 - (moving && f === 3 ? 1 : 0), C.rice); R(cx + 3 - s, feet - 1 + dangle, 4, 1, C.riceSh); }
      const shape = K.onigiriShape(cx - 12, y, 25, 30, { seed: 11 });
      const outfit = K.outfit();
      K.outfitBack(outfit, shape, y);
      K.face(shape.cx + (moving || air ? me.dir : 0), y + 14, 5, { blink: me.blink < 0.12 || sit, look: moving || air ? me.dir : 0, mood: me.happy > 0 ? 'happy' : undefined });
      K.outfitFront(outfit, shape, y);
      if (camAlt > 1200 && outfit !== 'uchufuku') K.outfitFront('uchufuku', shape, y); // (it's thin air up here)
      if (K.raining() && !winter && camAlt < 480) { R(cx + 14, y - 12, 1, 30, C.woodDk); umbrella(cx + 6, y - 12, RED); }
      spot(cx - 12, y, 25, 33, `<b>大将</b> You, out for a walk\n${air ? 'Hold ↑ to climb, ↓ to come down' : 'Arrow keys walk and fly. ↓ to sit down'}`, () => { note = false; me.happy = 1.6; hearts(cx, y - 4, 2); jump(); });
    }

    function render(g, top, h) {
      texts = [];
      glows = [];
      drawSky(h);
      const haveLand = camAlt < 330;
      drawEarth();
      drawFar();
      drawClouds();
      drawCloudSea();
      gl.clearRect(0, 0, W, H);
      K.paintOn(gl, () => { if (haveLand) drawLand(); drawSkylife(); });
      const dark = K.darkness(h) * clamp(1 - (camAlt - 500) / 700, 0, 1);
      const dim = (ctx) => {
        if (dark <= 0) return;
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = `rgba(22,14,50,${dark * 1.25})`;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
      };
      dim(gl);
      g.drawImage(land, 0, 0);
      K.paintOn(top, () => {
        drawFriends();
        drawMe();
        if (has(bridge) && haveLand) { const x = sx(bridge.x); if (x > -60 && x < W + 60) bridgePart(x, Math.round(camAlt) + curve(x), true); }
        drawDays();
      });
      if (dark > 0) { top.globalCompositeOperation = 'source-atop'; top.fillStyle = `rgba(22,14,50,${dark * 0.55})`; top.fillRect(0, 0, W, H); top.globalCompositeOperation = 'source-over'; }
      K.paintOn(top, () => {
        drawParts();
        if (glows.length && (night || dark > 0)) {
          top.globalCompositeOperation = 'lighter';
          for (const [x, y, r] of glows) for (let k = 3; k >= 1; k--) E(x, y, (r * k) / 3, (r * k) / 3.4, 'rgba(255,160,70,0.06)');
          top.globalCompositeOperation = 'source-over';
        }
      });
    }
    // Kanji on signs, in real type over the scaled-up picture.
    function drawTexts(put) {
      const fade = clamp(1 - camAlt / 200, 0, 1);
      if (fade > 0) texts.forEach(([ch, x, y, s, c]) => put(ch, x, y, s, c));
    }

    // where you are, for the plate in the corner
    function place() {
      const alt = me.alt;
      const z = ZONES.find((k) => alt < k[0]);
      let km = 0;
      for (let i = 0; i < KM.length - 1; i++) if (alt >= KM[i][0]) km = lerp(KM[i][1], KM[i + 1][1], clamp((alt - KM[i][0]) / (KM[i + 1][0] - KM[i][0]), 0, 1));
      if (alt < 16) {
        const m = LANDMARKS.find((k) => has(k) && Math.abs(near(k.x - me.x, ROAD)) < k.w / 2 + 14);
        if (m) return { jp: m.jp, en: m.en, sub: '' };
        if (Math.abs(near(me.x, ROAD)) < 74) return { jp: '食堂前', en: 'Outside your shop', sub: '' };
        return { jp: z[1], en: z[2], sub: '' };
      }
      return { jp: z[1], en: z[2], sub: km < 1 ? `${fmt(Math.round(km * 100) * 10)} m` : `${km < 20 ? km.toFixed(1) : fmt(km < 1000 ? km : Math.round(km / 100) * 100)} km` };
    }

    // Enter: whatever is nearest to you
    function useNearest(regions) {
      const cy = scrY(me.alt) - 16;
      let best = null;
      let bd = 78;
      for (const r of regions) {
        if (!r.click || (r.x <= AX && r.x + r.w >= AX && r.w === 25)) continue; // (not yourself)
        const dx = Math.max(r.x - AX, 0, AX - (r.x + r.w));
        const dy = Math.max(r.y - cy, 0, cy - (r.y + r.h));
        const d = Math.hypot(dx, dy) + (r.y > 160 ? 30 : 0) + (r.w > 100 ? 12 : 0);
        if (d < bd) { bd = d; best = r; }
      }
      if (best) { best.click(); return best; }
      if (me.alt > 1) launch({ x: AX + me.dir * 70, y: cy - 50 }); else jump();
      return null;
    }

    function enter() {
      grow();
      syncFriends();
      Object.assign(me, { x: 34, alt: 0, kx: 0, ky: 0, vx: 0, vy: 0, dir: 1, rest: false, hop: 0, hopV: 0, happy: 1.2, pause: 1.2 });
      camAlt = 0;
      night = K.night();
      friends.forEach((f, i) => { f.x = 34 - (20 + i * 14); f.alt = 0; });
      parts = [];
      goal = null;
      said = new Set();
      keys.clear();
      // already falling when you step out
      for (let i = 0; i < 60; i++) { weather(0.12); parts.forEach((p) => { p.x += p.vx * 0.12; p.y += p.vy * 0.12; }); }
    }
    function leave() { keys.clear(); parts = []; }

    // ------------------------------------------------- the same world, indoors
    // In the window: the landmarks you have, small and far off, and your last few days as
    // lanterns along the road. (The trees there are kitchen.js's own: the same ones as beside the shop.)
    function drawInWindow(ix, by, dark) {
      const c = (col) => (dark ? shade(col, -0.45) : col);
      const on = (id) => has(LANDMARKS.find((m) => m.id === id));
      if (on('castle')) { R(ix + 61, by - 15, 11, 4, c(STONE)); R(ix + 62, by - 19, 9, 4, c('#fbfaf4')); R(ix + 60, by - 20, 13, 1, c(ROOF)); R(ix + 64, by - 23, 5, 3, c('#fbfaf4')); R(ix + 62, by - 24, 9, 1, c(ROOF)); if (dark) P(ix + 66, by - 18, '#ffd27a'); }
      if (on('pagoda')) for (let i = 0; i < 5; i++) { R(ix + 13 - (i < 3 ? 1 : 0), by - 11 - i * 3, i < 3 ? 4 : 2, 2, dark && i % 2 ? '#ffd27a' : c(RED)); R(ix + 10 + Math.floor(i / 2), by - 12 - i * 3, 9 - Math.floor(i / 2) * 2, 1, c(ROOF)); }
      if (on('torii')) { R(ix + 29, by - 8, 1, 8, c(RED)); R(ix + 35, by - 8, 1, 8, c(RED)); R(ix + 27, by - 9, 11, 1, c(RED)); R(ix + 29, by - 6, 7, 1, c(RED)); }
      if (on('toro')) { R(ix + 44, by - 3, 1, 3, c(STONE)); R(ix + 43, by - 5, 3, 2, dark ? '#ffd27a' : c(STONE)); R(ix + 42, by - 6, 5, 1, c(STONE_DK)); }
    }
    function drawWindowDays(ix, by, dark) {
      K.days().slice(0, 13).forEach((n, i) => {
        if (n) { R(ix + 2 + i * 6, by - 2, 2, 2, dark ? '#ffd27a' : '#fbeecb'); P(ix + 2 + i * 6, by - 3, C.woodDk); P(ix + 3 + i * 6, by - 3, C.woodDk); }
      });
    }
    // Through the open doorway: the road and the first trees across it.
    function drawInDoorway(x, by) {
      grow();
      const c = K.ctx();
      const seen = K.FOREST.slice(0, K.forestSize());
      const kinds = seen.length ? [seen[Math.min(1, seen.length - 1)][1], seen[0][1]] : ['azalea', 'azalea'];
      kinds.forEach((type, i) => { c.drawImage(treeCanvas({ type, v: i, s: Math.min(3, 1 + Math.floor(seen.length / 3)), back: true }), x + 13 + i * 22 - 36, by - 86); });
    }

    return { update, render, drawTexts, enter, leave, press, jump, launch, SHAPES, sparksOf, useNearest, place, summary, anchor, GARDEN, takeNote, drawMap, goTo, going: () => !!goal, mapThings, MAP, drawInWindow, drawWindowDays, drawInDoorway, syncFriends,
      stopAll: () => { keys.clear(); goal = null; }, flying: () => me.alt > 1, me, LANDMARKS, jumpTo: (x, alt) => { parts = []; me.kx = 0; me.ky = 0; me.x = x; me.alt = alt || 0; camAlt = Math.max(0, me.alt - 58); friends.forEach((f, i) => { f.x = x - (27 + i * 18); f.alt = me.alt; }); } };
  };
  OKOutdoors.LANDMARKS = LANDMARKS;
  OKOutdoors.treesFor = treesFor;
  OKOutdoors.plantedAt = plantedAt;
  window.OKOutdoors = OKOutdoors;
})();
