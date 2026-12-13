/* Featured destinations
   Photos are hot-linked from Unsplash (free to use under the Unsplash License). To swap a photo,
   change its `photo` id: the page builds https://images.unsplash.com/<id>?w=…&q=… from it.
   If a photo fails to load, the card falls back to a gradient in the destination's `tint`. */
window.DESTINATIONS = [
  { id: "paris", city: "Paris", cc: "FR", code: "CDG", tint: "#3b4a6b",
    photo: "photo-1502602898657-3e91760cbb34", tags: ["Culture", "Food", "Romance"],
    blurb: "Boulevards, bistros and the Louvre — the city that wrote the book on café life.",
    best: "Apr – Jun, Sep – Oct", info: "Paris CDG is 35 min from the centre by RER B. Orly serves most domestic and some European flights." },
  { id: "tokyo", city: "Tokyo", cc: "JP", code: "HND", tint: "#7a2a3a",
    photo: "photo-1754379446407-215d8afdd1ff", tags: ["City", "Food", "Culture"],
    blurb: "Neon crossings, quiet shrines and the best ramen of your life, often on the same street.",
    best: "Mar – May, Oct – Nov", info: "Haneda (HND) is closest to the city; Narita (NRT) is about an hour out by Skyliner or N'EX." },
  { id: "seoul", city: "Seoul", cc: "KR", code: "ICN", tint: "#2d4a6a",
    photo: "https://images.pexels.com/photos/16336376/pexels-photo-16336376.jpeg", tags: ["City", "Shopping", "Food"],
    blurb: "Palaces beside glass towers, late-night street food and K-culture at full volume.",
    best: "Apr – Jun, Sep – Nov", info: "Incheon (ICN) handles nearly all international flights; AREX express trains reach Seoul Station in 43 min." },
  { id: "switzerland", city: "Swiss Alps", cc: "CH", code: "ZRH", tint: "#2e5a4f",
    photo: "photo-1530122037265-a5f1f91d3b99", tags: ["Nature", "Mountains", "Rail"],
    blurb: "Glacier lakes, chocolate-box villages and panoramic trains that make the journey the trip.",
    best: "Jun – Sep, Dec – Mar", info: "Zurich (ZRH) has a station under the terminal with direct trains across the country." },
  { id: "bali", city: "Bali", cc: "ID", code: "DPS", tint: "#3f5a2a",
    photo: "photo-1537996194471-e657df975ab4", tags: ["Beach", "Nature", "Wellness"],
    blurb: "Temple gates, rice terraces and surf breaks, with Ubud's calm only an hour from the coast.",
    best: "Apr – Oct", info: "Ngurah Rai (DPS) is in the south near Kuta and Jimbaran. Ubud is 1–1.5 h by car." },
  { id: "rome", city: "Rome", cc: "IT", code: "FCO", tint: "#7a4a2a",
    photo: "photo-1552832230-c0197dd311b5", tags: ["History", "Food", "Art"],
    blurb: "Two thousand years of history underfoot and a perfect carbonara around every corner.",
    best: "Apr – Jun, Sep – Oct", info: "Fiumicino (FCO) links to Roma Termini by the Leonardo Express in 32 min." },
  { id: "london", city: "London", cc: "GB", code: "LHR", tint: "#3a3f55",
    photo: "photo-1513635269975-59663e0ac1ad", tags: ["City", "Culture", "Theatre"],
    blurb: "Royal parks, world-class free museums and a theatre district that never seems to sleep.",
    best: "May – Sep", info: "Heathrow (LHR) is 15 min to Paddington on the Heathrow Express, or take the Elizabeth line." },
  { id: "dubai", city: "Dubai", cc: "AE", code: "DXB", tint: "#8a6a3a",
    photo: "photo-1749273858638-ea678cb48e94", tags: ["Luxury", "Shopping", "Desert"],
    blurb: "Sky-high observation decks, desert dunes at sunset and one of the world's great stopovers.",
    best: "Nov – Mar", info: "Dubai International (DXB) is 15 min from Downtown; the Metro Red Line stops at Terminals 1 and 3." },
  { id: "newyork", city: "New York", cc: "US", code: "JFK", tint: "#2a3a5a",
    photo: "photo-1496442226666-8d4d0e62e6e9", tags: ["City", "Culture", "Food"],
    blurb: "Broadway, bagels and skyline views — every borough feels like a different city.",
    best: "Apr – Jun, Sep – Nov", info: "JFK connects to Manhattan via AirTrain + subway or LIRR. Newark (EWR) and LaGuardia (LGA) also serve NYC." },
  { id: "sydney", city: "Sydney", cc: "AU", code: "SYD", tint: "#1f5a7a",
    photo: "photo-1506973035872-a4ec16b8e8d9", tags: ["Beach", "City", "Outdoors"],
    blurb: "Harbour ferries, coastal walks from Bondi to Coogee and the most photographed opera house on earth.",
    best: "Sep – Nov, Mar – May", info: "Sydney Airport (SYD) is 13 min from Central by Airport Link train." },
  { id: "singapore", city: "Singapore", cc: "SG", code: "SIN", tint: "#2a5a5a",
    photo: "photo-1525625293386-3f8f99389edd", tags: ["City", "Food", "Gardens"],
    blurb: "Hawker centres, garden supertrees and an airport so good people visit it on purpose.",
    best: "Feb – Apr", info: "Changi (SIN) is 30 min from the city by MRT; don't miss the Jewel waterfall between terminals." },
  { id: "maldives", city: "Maldives", cc: "MV", code: "MLE", tint: "#1a6a7a",
    photo: "photo-1514282401047-d79a71a590e8", tags: ["Beach", "Luxury", "Diving"],
    blurb: "Overwater villas, house reefs and water so clear the seaplane ride is half the holiday.",
    best: "Nov – Apr", info: "Velana (MLE) is on its own island; resorts arrange speedboat or seaplane transfers." },
  { id: "hongkong", city: "Hong Kong", cc: "HK", code: "HKG", tint: "#5a2a4a",
    photo: "photo-1536599018102-9f803c140fc1", tags: ["City", "Food", "Hiking"],
    blurb: "Dim sum mornings, harbour-view nights and green hiking trails minutes from the skyscrapers.",
    best: "Oct – Dec", info: "HKG's Airport Express reaches Central in 24 min with in-town check-in for many airlines." },
  { id: "bangkok", city: "Bangkok", cc: "TH", code: "BKK", tint: "#7a5a1a",
    photo: "photo-1755251042986-91270ffd76f5", tags: ["Food", "Culture", "Nightlife"],
    blurb: "Golden temples, river boats and street food that turns every corner into a tasting menu.",
    best: "Nov – Feb", info: "Suvarnabhumi (BKK) handles full-service flights; many low-cost carriers use Don Mueang (DMK)." },
  { id: "amsterdam", city: "Amsterdam", cc: "NL", code: "AMS", tint: "#5a3a2a",
    photo: "photo-1534351590666-13e3e96b5017", tags: ["Culture", "Cycling", "Art"],
    blurb: "Canal-side gables, world-class museums and a bike for every resident (and then some).",
    best: "Apr – May, Sep", info: "Schiphol (AMS) has a railway station under the terminal; Amsterdam Centraal is 15 min away." }
];

/* Featured routes from Manila (the demo's home market). Fares are computed by the demo engine. */
window.FEATURED_ROUTES = [
  ["MNL", "HND", "tokyo"], ["MNL", "SIN", "singapore"], ["MNL", "ICN", "seoul"], ["MNL", "HKG", "hongkong"],
  ["MNL", "DXB", "dubai"], ["MNL", "LHR", "london"], ["MNL", "SYD", "sydney"], ["MNL", "BKK", "bangkok"]
];

window.HERO_PHOTO = "photo-1436491865332-7a61a109cc05";

/* Home-page hero spotlights (10). The big caption in the hero shows the current one, the dots at the top centre
   jump between them, and they rotate on their own (also swipe, ← → keys).
   `title` splits into lines with "|" (HTML allowed, <em> turns gold); leave it out for "Fly to|<em>Place.</em>".
   `dest` links to a featured destination (opens its details); `glow` tints the page glow while that slide shows. */
window.HERO_SLIDES = [
  { photo: "photo-1436491865332-7a61a109cc05", place: "Above the clouds", title: "Every journey starts|<em>with a lakbay.</em>", sub: "Your window seat is waiting. Pick a route and go.", dest: null, glow: "#f4b860", pos: "center 40%" },
  { photo: "photo-1514282401047-d79a71a590e8", place: "Maldives", sub: "Overwater villas and house reefs, a seaplane away.", dest: "maldives", glow: "#22c3c8", pos: "center 55%" },
  { photo: "photo-1754379446407-215d8afdd1ff", place: "Tokyo", sub: "Tokyo Tower over a sea of skyscrapers, and quiet shrines a short train ride away.", dest: "tokyo", glow: "#ff5f8f", pos: "center 50%" },
  { photo: "photo-1530122037265-a5f1f91d3b99", place: "Swiss Alps", sub: "Glacier lakes, chocolate-box villages, panoramic trains.", dest: "switzerland", glow: "#6fd39a", pos: "center 60%" },
  { photo: "photo-1537996194471-e657df975ab4", place: "Bali", sub: "Rice terraces, temple gates and surf-break sunsets.", dest: "bali", glow: "#9ad14b", pos: "center 50%" },
  { photo: "photo-1502602898657-3e91760cbb34", place: "Paris", sub: "Boulevards, bistros and the city that wrote café life.", dest: "paris", glow: "#8fa7ff", pos: "center 45%" },
  { photo: "photo-1749273858638-ea678cb48e94", place: "Dubai", sub: "Sky-high decks, desert dunes at sunset and a stopover worth staying for.", dest: "dubai", glow: "#e8a548", pos: "center 50%" },
  { photo: "photo-1496442226666-8d4d0e62e6e9", place: "New York", sub: "Broadway, bagels and a skyline that never sits still.", dest: "newyork", glow: "#7fb2ff", pos: "center 55%" },
  { photo: "photo-1506973035872-a4ec16b8e8d9", place: "Sydney", sub: "Harbour ferries, Bondi mornings and that famous opera house.", dest: "sydney", glow: "#35b6e8", pos: "center 55%" },
  { photo: "photo-1525625293386-3f8f99389edd", place: "Singapore", sub: "Hawker centres, garden supertrees and an airport worth visiting.", dest: "singapore", glow: "#4fd1b0", pos: "center 50%" }
];
