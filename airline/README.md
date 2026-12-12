# Lakbay — flight booking demo (portfolio project)

Open `index.html` (works from file:// or any static host). No build step, no dependencies.

**Real reference data:** airports, countries (ISO via browser CLDR), time zones, airline hubs, aircraft types and airline fleets (public info, mid-2026).
**Simulated:** schedules, fares, seat availability, cabin layouts, gate/boarding times, bookings (stored in your browser only). No payment, no real reservation. QR codes contain only a demo reference.

Flow: Search → Flights → Cabin → Seats → Passengers → Summary → Confirmation (e-tickets, receipt, PDF download, print). Also: Destinations, Airlines directory, My Bookings, world map, currency estimates, light/dark.

External resources loaded at runtime (all with fallbacks): Google Fonts, flag-icons and world-atlas (jsDelivr), Unsplash photos, airline logos (pics.avs.io).
Embedded in the portfolio via `?embed=desktop|phone&theme=light|dark`.
