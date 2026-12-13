# Destination photo slots

Rule: no people anywhere in the frame, including tiny distant figures and reflections. Check each photo at full size.
Landscape or square, at least 1600 px on the long side. One photo per slot, never reused.

| File name | Shows |
|---|---|
| `paris.jpg` | Paris: cards, routes, showcase |
| `paris-1.jpg` | Eiffel Tower |
| `paris-2.jpg` | Seine River Cruise |
| `tokyo.jpg` | Tokyo: cards, routes, showcase |
| `tokyo-1.jpg` | Tokyo Skytree |
| `tokyo-2.jpg` | Senso-ji Temple |
| `seoul.jpg` | Seoul: cards, routes, showcase |
| `seoul-1.jpg` | Gyeongbokgung Palace |
| `seoul-2.jpg` | N Seoul Tower |
| `switzerland.jpg` | Swiss Alps: cards, routes, showcase |
| `switzerland-1.jpg` | Matterhorn |
| `switzerland-2.jpg` | Lake Lucerne |
| `bali.jpg` | Bali: cards, routes, showcase |
| `bali-1.jpg` | Tanah Lot |
| `bali-2.jpg` | Tegallalang Rice Terraces |
| `rome.jpg` | Rome: cards, routes, showcase |
| `rome-1.jpg` | Colosseum |
| `rome-2.jpg` | Trevi Fountain |
| `london.jpg` | London: cards, routes, showcase |
| `london-1.jpg` | Tower Bridge |
| `london-2.jpg` | Big Ben & Westminster |
| `dubai.jpg` | Dubai: cards, routes, showcase |
| `dubai-1.jpg` | Burj Khalifa |
| `dubai-2.jpg` | Dubai Marina |
| `newyork.jpg` | New York: cards, routes, showcase |
| `newyork-1.jpg` | Central Park |
| `newyork-2.jpg` | Brooklyn Bridge |
| `sydney.jpg` | Sydney: cards, routes, showcase |
| `sydney-1.jpg` | Sydney Opera House |
| `sydney-2.jpg` | Bondi Beach |
| `singapore.jpg` | Singapore: cards, routes, showcase |
| `singapore-1.jpg` | Gardens by the Bay |
| `singapore-2.jpg` | Marina Bay Sands |
| `maldives.jpg` | Maldives: cards, routes, showcase |
| `maldives-1.jpg` | Overwater Villas |
| `maldives-2.jpg` | Coral reef, underwater, no snorkellers |
| `hongkong.jpg` | Hong Kong: cards, routes, showcase |
| `hongkong-1.jpg` | Victoria Peak |
| `hongkong-2.jpg` | Tian Tan Buddha |
| `bangkok.jpg` | Bangkok: cards, routes, showcase |
| `bangkok-1.jpg` | Grand Palace |
| `bangkok-2.jpg` | Wat Arun |
| `amsterdam.jpg` | Amsterdam: cards, routes, showcase |
| `amsterdam-1.jpg` | Canal Ring |
| `amsterdam-2.jpg` | Rijksmuseum |


## Travel guide slots (places and food)

Every destination has a guide with 4 places (`-p1` to `-p4`) and 4 foods (`-f1` to `-f4`).
Example: `tokyo-p1.jpg` (Senso-ji), `tokyo-f1.jpg` (ramen), `paris-p2.jpg` (the Louvre). The exact name of each place or dish is in `js/data/guides.js`.

Same rule as above: no people anywhere in the frame (no hands holding food either), at least 1600 px on the long side for places and 1000 px for food.
Until a slot has a checked photo, the page shows the Unsplash pick or the lead image of the Wikipedia article listed in `js/data/wiki.js` (with a credit link). Those automatic images have **not** been checked against the no-people rule; replace any that break it, or set `PHOTOS_VERIFIED_ONLY = true`. The emoji shows only if nothing loads.
Culture banners use `-culture` in `wiki.js`. Run `python3 tools/add-photos.py <folder>` to add them.
