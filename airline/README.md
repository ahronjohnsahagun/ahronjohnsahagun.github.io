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
