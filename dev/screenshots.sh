#!/bin/sh
# Retakes the README / AnkiWeb screenshots from the dev preview with headless
# Chrome. Start the preview server first:
#   python3 dev/make_preview.py && python3 -m http.server 8791
set -e
cd "$(dirname "$0")/.."
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
BASE="http://localhost:8791/dev"
shot() { # name width height url [scale]
  "$CH" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor="${5:-2}" \
    --window-size="$2,$3" --virtual-time-budget=9000 --screenshot="docs/$1.png" "$4" 2>/dev/null
  echo "docs/$1.png"
}
DECOR="bonsai,furin,kakejiku,maneki,daruma,kingyo,sakura,radio,tanuki,kamakura"
shot day 1000 655 "$BASE/anki_order.html?hour=11&rain=0&clean=1&species=puffle&puffle=blue&stage=2&owned=$DECOR,buncho,mike,shiba&guests=6&ff=14&energy=85"
shot night 1000 655 "$BASE/anki_order.html?hour=21&night=1&rain=0&clean=1&long=1&phase=break&species=cat&stage=3&owned=$DECOR,matsuri,usagi,kuro,puffle&puffle=pink&guests=5&ff=10&noanim=1"
shot starter 1000 655 "$BASE/anki_order.html?hour=10&rain=0&clean=1&fresh=1&noanim=1&js=setTimeout(()=>{document.querySelector('[data-species=puffle]').click();document.querySelector('[data-color=pink]').click()},200)"
shot pet 1000 655 "$BASE/anki_order.html?hour=15&rain=0&clean=1&species=puffle&puffle=blue&puffles=blue,pink,gold&stage=2&happy=1&owned=$DECOR&noanim=1&guests=0&panel=ok-b-pet"
shot shop 1000 655 "$BASE/anki_order.html?hour=15&rain=0&clean=1&species=cat&stage=2&mon=5200&owned=$DECOR,puffle,usagi&puffle=green&puffles=green&noanim=1&guests=0&panel=ok-b-decor"
shot styles 1000 655 "$BASE/anki_order.html?hour=16&rain=0&clean=1&species=cat&stage=2&owned=$DECOR,poster,denshoku,coffee,cakestand,aiseki&theme=coffee_co&floor=patisserie&tcushions=onigiri&outfit=barista&guests=6&ff=14&noanim=1"
shot menu 1000 655 "$BASE/anki_order.html?hour=15&rain=0&clean=1&species=cat&stage=2&owned=$DECOR,shinagaki&noanim=1&guests=0&js=OKD.openOshinagaki()"
# out through the door, along to a spot (x, height), and a second of walking (stepped by hand: headless Chrome barely animates)
walk() { echo "setTimeout(()=>{OKD.goOut(true);OKD.step(30);OKD.OUT.jumpTo($1,$2);OKD.step(30);OKD.hitAt(0,0)},900)"; }
shot outside 1000 655 "$BASE/anki_order.html?hour=10&season=spring&rain=0&clean=1&species=cat&stage=2&owned=$DECOR,usagi,shiba&trees=30000&guests=0&noanim=1&js=$(walk 740 0)"
shot space 1000 655 "$BASE/anki_order.html?hour=21&night=1&season=autumn&rain=0&clean=1&species=puffle&puffle=blue&stage=2&owned=$DECOR,usagi&trees=30000&known=9000&guests=0&noanim=1&js=$(walk 1100 2960)"
shot confetti 1400 815 "$BASE/celebrate.html?t=0&el=1.4&banner=1" 1 # caught up 1.4 s in, petals and all
shot stats 1000 1100 "$BASE/stats_order.html?page=rev"
shot widget 1000 560 "$BASE/widget.html?at=2&hour=11"
sips --cropOffset 60 20 -c 820 1960 docs/widget.png >/dev/null # just the grid
