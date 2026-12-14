# Lakbay — flight booking demo (portfolio project)

Open `index.html` (works from file:// or any static host). No build step, no dependencies.

**Real reference data:** airports, countries (ISO via browser CLDR), time zones, airline hubs, aircraft types and airline fleets (public info, mid-2026).
**Simulated:** schedules, fares, seat availability, cabin layouts, gate/boarding times, bookings (stored in your browser only). No payment, no real reservation. QR codes contain only a demo reference.

Flow: Search → Flights → Cabin → Seats → Passengers → Summary → Confirmation (e-tickets, receipt, PDF download, print). Also: Destinations, Airlines directory, My Bookings, world map, currency estimates, light/dark.

External resources loaded at runtime (all with fallbacks): Google Fonts, flag-icons and world-atlas (jsDelivr), Unsplash photos, Wikipedia/Wikimedia guide photos, airline logos (pics.avs.io).

Destination photos: see `PHOTOS.md`. Add checked photos with `python3 tools/add-photos.py <folder>` (needs Pillow).
Embedded in the portfolio via `?embed=desktop|phone&theme=light|dark`.

## Map and hero (v10)
- **World map** (`js/map.js`): dotted land (`js/data/landdots.js`, generated from Natural Earth by `tools/build-landdots.mjs`), one red pin per country in the airport data (199), pins merge into numbered clusters that split as you zoom. Flying from Manila by default; switch to any airport, or "Anywhere". Pins turn grey when a country is only reachable with a connection (same `canFly()` rules as the search engine). Search a country or city, tap a pin for airports, distance, sample fares and a "Search flights" shortcut.
- **Hero spotlights** (`window.HERO_SLIDES` in `js/data/destinations.js`): destination photos rotate automatically (progress shown on the active thumbnail). The big caption changes with each one. Visitors can use the thumbnails, swipe, or ← → keys; hovering the dots or caption holds the slide. Add/remove slides by editing that array.

## Local destinations (Philippines)
Home section "Discover the Philippines" with eight places. Each card has Fly here (drawer), Details (modal) and Travel guide (page at `#/local/<id>`).
- Content: `js/data/philippines.js` (overview, attractions, guide, airports, photo file names, all costs marked as estimates).
- Code: `js/local.js`. Styles: `css/local.css`.
- Photos come from Wikimedia Commons by exact file name, with fallbacks per slot. If one looks wrong, edit its `files` list in the data file, or add `"local:img/local/<id>.jpg"` first to use your own photo.
- Flights: no schedules, fares or airline availability are stored. The Fly panel shows airports, distance, an estimated flight time, links to airline sites, and opens the demo flight search.

Hero photos for Manila, Iloilo, Boracay, Palawan, Siargao and Bohol are the site owner's own files in `img/local/`. Cebu and Leyte still use Wikimedia Commons photos until local files are added: drop `cebu.jpg` / `leyte.jpg` into `img/local/` and prepend `"local:img/local/<id>.jpg"` to that destination's hero `files` in `js/data/philippines.js`.

## Performance notes
- The portfolio opens Lakbay as its own site in a new tab (`airline/index.html`) instead of embedding it, so only one copy of the app runs.
- No blur filters, backdrop-filter or blend modes on large or scrolling surfaces (see the Performance block at the end of `css/polish.css`).
- `js/perf.js` pauses looping animations (hero, airline marquee) while they are off-screen.

## Aircraft and cabin pictures (Cabin step)
- `js/data/aircraft-ref.js`: manufacturer figures (seats, height, published range, official page link) per aircraft type, from airbus.com and boeing.com. Edit a row to correct a number.
- Aircraft cards are text only: a plane icon, the aircraft type name, category and ICAO code, and the specs. There is no drawing or photo of the aircraft.
- Cabin cards use the four photos in `img/cabin/` (`Y.jpg` economy, `W.jpg` premium economy, `J.jpg` business, `F.jpg` first) for every airline, with the drawn illustration as fallback if a file is missing. Replace a file to change that class everywhere.
- Cabin cards that the journey cannot offer stay readable and say which flight/aircraft lacks that cabin.

## Smart features (v47)
All on-device: no API, no server, works from `file://`. Fares are the demo's sample fare model, and the UI says so.
- `js/brain.js` (pure logic, no DOM): `parseTrip` (plain-language search, e.g. "family of 4 to Hong Kong Dec 26 to Dec 30 under 60k"), `analyze` (0-100 flight score with reasons, connection risk and bag-inclusive true cost), `picks`, `priceInsight` (is this date cheap? cheaper days nearby, sample-model outlook), preference memory (`learn`/`profile`, stored in this browser only, can be forgotten or turned off), `autoSeats` (seat assistant) and `tripCheck` (pre-booking check).
- `js/smart-ui.js` + `css/smart.css`: the on-screen parts. "Ask Lakbay" bar in the search form (shows what it understood, assumed values are dashed, nothing is searched until you confirm); results page: request banner, priority switch (Balanced / Lowest price / Fastest / Most comfortable), smart picks, price insight chart, score and reasons on every flight; seat step: seat assistant (window/aisle, sit together, legroom, near front, lowest cost, optional "every flight"); summary step: smart trip check.
- Tests: `node tools/test-brain.mjs` (35 checks, needs Node only).

## Booking layout and tickets (v47)
- `css/steps.css` (loaded last): stepper, two-column layout, ticket-style trip summary, text aircraft card, action bar. The stepper collapses to "Step n of 7" with a progress bar on phones.
- Boarding pass and e-ticket (screen and PDF) were redesigned: carrier-colour header, direction and cabin pills, route with plane line, details grid, QR stub.
