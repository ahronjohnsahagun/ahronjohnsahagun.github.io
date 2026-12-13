/* Local destinations: Philippines
   Eight places, each with its own overview, attractions, guide, gateways and photos.

   PHOTOS: hot-linked from Wikimedia Commons by exact file name (Special:FilePath), so every photo is tied to a named
   subject. Each slot lists fallbacks in order; if the first file fails to load the next is tried, then the lead image of
   the Wikipedia article named in `wiki`, then a plain colour panel. To use your own photo instead, put it in
   img/local/<id>.jpg and add it first in `files` as "local:img/local/<id>.jpg". Manila, Iloilo, Boracay, Palawan, Siargao and Bohol already use supplied photos this way.

   MONTHS: 12 letters, Jan to Dec. p = best, g = good, s = shoulder (mixed weather), w = wet / typhoon risk.
   This is a general climate guide, not a forecast.

   MONEY: every amount is a rough estimate in Philippine pesos. Prices change by season, operator and group size.
   Flights: no schedules or fares are stored here on purpose; the Fly panel only shows airports, distances and links. */
window.PH_DESTS = [
  {
    id: "manila", name: "Manila", area: "Metro Manila · Luzon", tint: "#1b2a4a", code: "MNL",
    scene: "Bonifacio Global City at night", tag: "City lights & old walls",
    layout: { span: 6, feat: true },
    blurb: "Skyline nights in BGC, walled-city history in Intramuros and the country’s best food crawl in one capital.",
    overview: "Manila is a metro of sixteen cities and the Philippines’ main gateway. Spanish-era Intramuros sits a short ride from the glass towers of Makati and Bonifacio Global City, so one trip covers fort walls at breakfast, a museum in the afternoon and a rooftop skyline at night.",
    best: "Dec – Feb", months: "ppggswwwwsgp",
    bestNote: "December to February is the coolest and driest stretch. March to May is hot and humid. June to October is the rainy and typhoon season, when flooding can slow the city down.",
    stay: "2–4 days",
    wiki: "Bonifacio Global City",
    photos: {
      hero: { files: ["local:img/local/manila.jpg", "Bonifacio Global City skyline close-up Kapitolyo night view (Taguig City; 12-29-2023).jpg", "Bonifacio night.JPG", "Bonifacio Global City skyline.jpg"], pos: "50% 78%", cap: "Bonifacio Global City skyline at night" },
      gallery: [
        { files: ["Fort Santiago, Intramuros, Manila.jpg", "Fort Santiago-Manila.JPG"], cap: "Fort Santiago, Intramuros" },
        { files: ["The Manila Cathedral, Intramuros, Manila.jpg", "Manila Cathedral Dome and Bell Tower.jpg"], cap: "Manila Cathedral, Intramuros" }
      ]
    },
    attractions: [
      ["Intramuros & Fort Santiago", "The 16th-century walled city, with cobbled streets, restored gates and the fort where national hero José Rizal was held before his execution in 1896."],
      ["San Agustin Church", "A UNESCO World Heritage baroque church finished in 1607, with a museum of colonial-era religious art next door."],
      ["National Museum complex", "Fine arts, anthropology and natural history galleries near Rizal Park. Juan Luna’s huge Spoliarium is the one to stop for."],
      ["Binondo", "Founded in 1594 and often called the world’s oldest Chinatown. Come hungry: it is best explored one dumpling shop at a time."],
      ["Bonifacio Global City", "A planned district of murals, parks and rooftop bars that looks its best at dusk when the towers light up."]
    ],
    mustVisit: ["Fort Santiago · Intramuros", "Rizal Park · Ermita", "Binondo food trail · Chinatown", "Ayala Museum · Makati", "Manila Bay sunset · Roxas Boulevard"],
    activities: ["Walk or bike Intramuros", "Binondo food crawl", "Museum-hopping near Rizal Park", "Rooftop skyline in BGC", "Corregidor day trip", "Calesa ride along the walls"],
    highlights: [
      "Painted jeepneys still run many routes: a rolling folk-art gallery you can ride for a few pesos.",
      "Filipinos start Christmas in September, so malls and plazas light up early in the ‘ber’ months.",
      "Sunset over Manila Bay is an evening ritual along the Baywalk.",
      "Makati and BGC dining mixes modern Filipino cooking with century-old noodle houses in Binondo."
    ],
    fly: {
      origin: "CEB",
      airports: [
        { code: "MNL", role: "Main gateway", note: "Ninoy Aquino International serves most domestic and international flights. Allow 45–90 minutes by road to BGC or Makati depending on traffic." }
      ],
      note: "Manila is the country’s main hub, so most domestic routes pass through it. Terminal assignments change, so check your airline for the right terminal before you leave for the airport."
    },
    guide: {
      tagline: "Old stone walls by day, skyline bars by night.",
      itinerary: [
        { t: "Day 1 · Old Manila", s: ["Morning: Walk Intramuros, then Fort Santiago and San Agustin Church before the heat builds.", "Afternoon: Manila Cathedral and a calesa or bike ride along the walls.", "Evening: Sunset at the Manila Bay Baywalk, dinner in Ermita or Malate."] },
        { t: "Day 2 · Museums & Chinatown", s: ["Morning: National Museum of Fine Arts and Anthropology around Rizal Park.", "Afternoon: A Binondo food crawl: hopia, dumplings, noodles and fried siopao.", "Evening: Head to Makati for Greenbelt park and dinner."] },
        { t: "Day 3 · Modern Manila", s: ["Morning: Ayala Museum in Makati, or a coffee crawl around Poblacion.", "Afternoon: BGC’s high street and the murals along its streets.", "Evening: Rooftop views as the BGC towers light up."] }
      ],
      places: [
        ["Heritage", "Intramuros", "Spanish-era walled city, best on foot or by bike before 9 am."],
        ["Heritage", "San Agustin Church", "One of the oldest stone churches in the country and a UNESCO site."],
        ["Culture", "National Museum complex", "Three museums within walking distance of Rizal Park."],
        ["Food", "Binondo", "Chinatown streets lined with dumpling shops, bakeries and noodle houses."],
        ["Day trip", "Corregidor Island", "Wartime island fortress reached by ferry from the CCP Complex, usually a guided half- or full-day tour."],
        ["Day trip", "Tagaytay & Taal Lake", "A cool ridge town roughly two hours south, with views over Taal Lake and volcano."]
      ],
      transport: [
        ["Trains", "MRT-3 runs along EDSA, LRT-1 along Taft Avenue and LRT-2 from Recto to Antipolo. Tap-in cards speed up entry."],
        ["Ride-hailing", "Apps such as Grab are the easiest way into BGC and Makati. Expect surge prices at rush hour."],
        ["Buses", "The EDSA Busway and point-to-point buses link Makati, BGC and the airport areas without sitting in car traffic."],
        ["Jeepneys & tricycles", "Cheap and local, best for short hops. Ask your hotel which signboard to look for."]
      ],
      tips: [
        "Avoid 7–9 am and 5–8 pm on EDSA and Roxas Boulevard; the same trip can double in length.",
        "Start Intramuros before 9 am. The walls have little shade at noon.",
        "Bring a light layer: malls, museums and trains are aggressively air-conditioned.",
        "Book Corregidor ferry tours ahead on weekends and holidays.",
        "Keep phones and wallets zipped away in crowded trains and markets."
      ],
      budget: [
        ["Hostel or budget hotel", "₱700–1,800 per night"],
        ["Mid-range hotel (Makati / BGC)", "₱3,500–7,500 per night"],
        ["Meals, casual", "₱500–1,200 per day"],
        ["Local transport", "₱150–500 per day"],
        ["Sights and museums", "₱0–500 per entry"]
      ],
      stayAreas: [
        ["Makati", "Central business district with the widest hotel choice, Greenbelt dining and easy rides to everywhere."],
        ["Bonifacio Global City", "Modern, walkable and well lit at night, with the best rooftop views."],
        ["Ermita · Malate · Intramuros", "Close to museums and the walled city, with more budget options and an older feel."]
      ],
      food: [
        ["Sisig", "Sizzling chopped pork, a Pampanga classic found all over the capital."],
        ["Binondo dumplings and hopia", "Hand-folded dumplings, fried siopao and mung-bean pastries from old family bakeries."],
        ["Sinigang and adobo", "Sour tamarind soup and soy-vinegar braise, the dishes to try at a traditional Filipino restaurant."],
        ["Halo-halo", "Shaved ice layered with beans, jelly, fruit and leche flan, ideal after a hot walk."],
        ["Street snacks", "Kwek-kwek, fish balls and isaw from evening carts; go where the queue is."]
      ],
      reminders: [
        "Carry a valid government ID: hotels and some attractions ask for it.",
        "Check typhoon bulletins from June to November; NAIA flights can be delayed or cancelled.",
        "At the airport use official taxi queues or ride-hailing, not unmarked drivers.",
        "Dress modestly in churches, with shoulders and knees covered.",
        "Keep small bills for jeepneys, tricycles and market stalls."
      ]
    }
  },

  {
    id: "cebu", name: "Cebu", area: "Central Visayas", tint: "#0e5c6e", code: "CEB",
    scene: "Kawasan Falls", tag: "Waterfalls & reef",
    layout: { span: 2 },
    blurb: "Turquoise canyon pools at Kawasan Falls, a sardine-filled reef and the country’s oldest city.",
    overview: "Cebu is a long, narrow island with the country’s oldest city, founded in 1565, and a major airport hub. Spend a day in the heritage core, then drive south for turquoise waterfalls, canyoneering and snorkelling over reefs that start a few strokes from shore.",
    best: "Jan – May", months: "ppppgssssssg",
    bestNote: "January to May is the driest window, with clearer water at the falls and calmer seas. The rest of the year brings more rain and typhoon risk. Sinulog in mid-January fills hotels months ahead.",
    stay: "4–6 days",
    wiki: "Kawasan Falls",
    photos: {
      hero: { files: ["Badian Kawasan Falls Cebu.jpg", "Kawasan Falls, Cebu, Philippines1.jpg", "Kawasan Falls Cebu Island.jpg"], pos: "50% 50%", cap: "Kawasan Falls, Badian" },
      gallery: [
        { files: ["Magellan's Cross (Cebu City; 09-07-2022).jpg", "Magellan's Cross Cebu.jpg", "Magellan's Cross of Cebu City.jpg"], cap: "Magellan’s Cross, Cebu City" },
        { files: ["Kawasan Falls Cebu Island.jpg", "Badian Cebu.JPG"], cap: "Kawasan Falls, Badian" }
      ]
    },
    attractions: [
      ["Kawasan Falls, Badian", "Multi-tier falls on the Matutinao River that spill into milky-turquoise pools. Canyoneering routes start further upstream."],
      ["Moalboal sardine run", "Millions of sardines shimmer close to Panagsama Beach, and you can snorkel out to them straight from the sand."],
      ["Basilica del Santo Niño & Magellan’s Cross", "The basilica keeps the Santo Niño image given in 1521, the oldest Catholic relic in the country, steps from the cross."],
      ["Osmeña Peak, Dalaguete", "The island’s highest point at about 1,000 m, with a jagged ridge and sweeping views over the hills and coast."],
      ["Malapascua Island", "A small island off Cebu’s northern tip, known for diving with thresher sharks at dawn."]
    ],
    mustVisit: ["Kawasan Falls · Badian", "Panagsama Beach · Moalboal", "Basilica del Santo Niño · Cebu City", "Osmeña Peak · Dalaguete", "Simala Shrine · Sibonga"],
    activities: ["Canyoneering in Badian", "Snorkel with the sardines", "Island hopping off Mactan", "Sunrise hike at Osmeña Peak", "Heritage walk in the old city", "Thresher shark dives"],
    highlights: [
      "Sinulog, held on the third Sunday of January, is one of the country’s biggest festivals, with drumming street dancers honouring the Santo Niño.",
      "Cebu lechon, whole roast pig stuffed with lemongrass, is famous enough to be flown home as pasalubong.",
      "Mactan Island has a long guitar-making tradition, and workshops sell hand-built ukuleles and guitars.",
      "Danggit (dried rabbitfish) and dried mangoes are the classic things to bring back."
    ],
    fly: {
      origin: "MNL",
      airports: [
        { code: "CEB", role: "Main gateway", note: "Mactan–Cebu International is on Mactan Island. Cebu City is roughly 30–60 minutes away by taxi or ride-hailing. Kawasan Falls is about 3 hours by road, so most people leave early or stay in the south." }
      ],
      note: "Cebu is a major domestic hub with many connections to Visayas and Mindanao, which also makes it a good place to change planes."
    },
    guide: {
      tagline: "Falls in the morning, reef by afternoon.",
      itinerary: [
        { t: "Day 1 · Cebu City heritage", s: ["Morning: Basilica del Santo Niño, Magellan’s Cross and Fort San Pedro, all within a short walk.", "Afternoon: Colon Street and the Parian district; a taste of Cebu lechon for lunch.", "Evening: Barbecue street food, or head to Mactan for seafood by the water."] },
        { t: "Day 2 · Badian & Moalboal", s: ["Morning: An early van south to Kawasan Falls before the tour buses arrive.", "Afternoon: Canyoneering or a swim in the pools, then continue to Moalboal.", "Evening: Sunset on Panagsama Beach and a sardine-run snorkel the next morning."] },
        { t: "Day 3 · Mountains & coast", s: ["Morning: Osmeña Peak for views over the ridge.", "Afternoon: Drive back up the east coast, stopping in Carcar for chicharon.", "Evening: Last-night seafood in Mactan."] }
      ],
      places: [
        ["Heritage", "Fort San Pedro", "Spanish triangular fort at the harbour mouth, built in 1738."],
        ["Pilgrimage", "Simala Shrine", "A hilltop Marian shrine in Sibonga with a castle-like facade."],
        ["Town", "Carcar", "A heritage town with colonial houses, famed for chicharon."],
        ["Island", "Bantayan Island", "Long white beaches in the north, reached by ferry from Hagnaya port."],
        ["Island", "Camotes Islands", "A quiet island group east of Cebu, known for caves and lagoons."],
        ["Dive", "Malapascua", "Dawn thresher shark dives and a laid-back beach scene."]
      ],
      transport: [
        ["Airport", "Mactan–Cebu is on Mactan Island; taxis and ride-hailing reach Cebu City in roughly 30–60 minutes."],
        ["South trips", "Ceres buses from the South Bus Terminal run to Moalboal and Badian. Vans and private cars are faster for day trips."],
        ["Ferries", "Fast ferries connect Cebu City with Bohol and other Visayan islands. Book ahead on weekends."],
        ["In the city", "Jeepneys, taxis and ride-hailing cover most trips; traffic can be heavy at rush hour."]
      ],
      tips: [
        "Start Kawasan trips by 5–6 am to beat the tour buses and the midday heat.",
        "Water clarity drops after heavy rain, so check recent conditions before canyoneering.",
        "Wear water shoes at Kawasan; the rocks are slippery.",
        "Whale-shark viewing at Oslob relies on feeding, which many conservation groups discourage. Moalboal’s sardines are an easier-conscience alternative.",
        "Carry cash on the south coast; ATMs thin out beyond Carcar."
      ],
      budget: [
        ["Hostel or guesthouse", "₱800–1,800 per night"],
        ["Mid-range hotel or resort", "₱2,800–6,500 per night"],
        ["Meals, casual", "₱500–1,300 per day"],
        ["Kawasan canyoneering package", "₱1,500–3,000 per person"],
        ["Private van for a south-coast day", "₱3,500–6,000 per vehicle"]
      ],
      stayAreas: [
        ["Cebu City (IT Park · Lahug · Fuente)", "Cafés and nightlife in the north, central and near heritage sites at Fuente."],
        ["Mactan Island", "Beach resorts a short drive from the airport, good for a first or last night."],
        ["Moalboal (Panagsama)", "A relaxed diving and snorkelling village with the sardine run just offshore."],
        ["Badian", "The best base for an early start at Kawasan Falls."]
      ],
      food: [
        ["Cebu lechon", "Crisp-skinned roast pig seasoned with lemongrass and spices, eaten with puso, hanging rice."],
        ["Sutukil", "Sugba (grill), tula (soup) and kilaw: pick fresh fish and have it done three ways in Mactan."],
        ["Ngohiong", "A spiced Cebuano spring roll, best from a roadside stand with a vinegar dip."],
        ["Carcar chicharon", "Crackling pork skin from the town of Carcar, sold in bags by the road."],
        ["Dried mango and danggit", "Pasalubong staples sold at airport and market stalls."]
      ],
      reminders: [
        "Typhoon season runs roughly June to November; ferries are the first to be cancelled.",
        "Pre-book Kawasan canyoneering on weekends and public holidays.",
        "Use reef-safe sunscreen and never stand on coral at Moalboal.",
        "Sinulog week in January needs hotels booked months ahead.",
        "Bring cash for the south coast, tips and small entrance fees."
      ]
    }
  },

  {
    id: "iloilo", name: "Iloilo", area: "Western Visayas", tint: "#6a4a2a", code: "ILO",
    scene: "Islas de Gigantes", tag: "Heritage & island escapes",
    layout: { span: 2 },
    blurb: "Heritage churches and La Paz batchoy in the city, boulder-ringed islands and scallops in the Gigantes.",
    overview: "Iloilo City pairs Spanish-era churches and a riverside esplanade with some of the best food in the Visayas. To the north-east, the Gigantes Islands off Carles offer limestone cliffs, a saltwater lagoon and white sandbars within a day’s journey of the mainland.",
    best: "Jan – May", months: "ppppgwwwwssg",
    bestNote: "January to May is drier and brings calmer seas for the boat crossing to the Gigantes. June to September is rainy and rough. The Dinagyang festival in late January draws big crowds to the city.",
    stay: "3–5 days",
    wiki: "Gigantes Islands",
    photos: {
      hero: { files: ["local:img/local/iloilo.jpg", "North-South Gigante.JPG", "Floating Happiness at Tangke Salt Water Lagoon Iloilo.jpg", "Bancal Port, Carles.jpg"], pos: "50% 55%", cap: "Islas de Gigantes" },
      gallery: [
        { files: ["Floating Happiness at Tangke Salt Water Lagoon Iloilo.jpg", "Tangke.jpg"], cap: "Tangke saltwater lagoon, Gigantes Sur" },
        { files: ["Miagao Church (Santo Tomás de Villanueva Parish Church).jpg", "Church of Santo Tomas de Villanueva Miagao, Iloilo.jpg", "Baroque-Romanesque Style Miag-ao Church.jpg"], cap: "Miag-ao Church, a UNESCO World Heritage site" }
      ]
    },
    attractions: [
      ["Islas de Gigantes", "Gigantes Norte and Sur sit off Carles, with boulder-strewn coasts, sea caves, white-sand coves such as Cabugao Gamay and a famed scallop harvest."],
      ["Tangke Saltwater Lagoon", "A hidden emerald lagoon fed by the sea and ringed by limestone, reached by a short climb and ideal for a swim."],
      ["Miag-ao Church", "A UNESCO World Heritage baroque church about 40 km west of the city, with a golden facade carved with a coconut-and-papaya relief."],
      ["Jaro Cathedral & belfry", "The seat of the archdiocese, with a separate bell tower across the plaza in the heart of the Jaro district."],
      ["Iloilo River Esplanade", "A long riverside promenade, popular for evening walks and bike rides, linking the city’s newer districts."]
    ],
    mustVisit: ["Gigantes Sur · Carles", "Tangke Lagoon · Gigantes Sur", "Miag-ao Church · Miag-ao", "Molo Church · Molo district", "La Paz Public Market · La Paz"],
    activities: ["Island hopping in the Gigantes", "Heritage church trail", "Batchoy and biscocho food crawl", "Esplanade sunset stroll", "Scallop feast on the islands", "Guimaras mango day trip"],
    highlights: [
      "Dinagyang, held on the last weekend of January, features drum-driven tribe dance competitions through the streets.",
      "Hiligaynon is the local language: ‘Maayong aga’ is good morning, and the Ilonggo are known for their gentle speech.",
      "Biscocho and barquillos are the traditional sweets to take home from the city’s bakeries.",
      "Calle Real in the old downtown still has a row of early-20th-century commercial buildings."
    ],
    fly: {
      origin: "MNL",
      airports: [
        { code: "ILO", role: "Main gateway", note: "Iloilo International is in Cabatuan, roughly 35–50 minutes by shuttle van or taxi to the city centre." }
      ],
      note: "The Gigantes have no airport. From Iloilo City it is roughly 3 hours by road to Bancal port in Carles, then about an hour or more by boat to the islands. Plan at least one night on Gigantes."
    },
    guide: {
      tagline: "Church bells in the city, boulders and scallops on the islands.",
      itinerary: [
        { t: "Day 1 · City heritage", s: ["Morning: Jaro Cathedral and belfry, then Jaro Plaza.", "Afternoon: Molo Church, then a bowl of pancit molo.", "Evening: Stroll the Iloilo River Esplanade and have dinner nearby."] },
        { t: "Day 2 · Miag-ao & sweets", s: ["Morning: Drive west to Miag-ao Church and the surrounding coast.", "Afternoon: Biscocho and barquillos shopping on the way back.", "Evening: La Paz batchoy and KBL for dinner."] },
        { t: "Day 3 · To the Gigantes", s: ["Morning: Early van to Carles, then a boat to Gigantes Sur.", "Afternoon: Check in, then island hopping, starting with Cabugao Gamay.", "Evening: A scallop dinner and a night of stars."] },
        { t: "Day 4 · Lagoon & home", s: ["Morning: Climb to Tangke saltwater lagoon for a swim.", "Afternoon: Boat back to Carles, then the van to Iloilo City.", "Evening: Buffer time for the return and a last batchoy."] }
      ],
      places: [
        ["Heritage", "Molo Church", "A Gothic-Renaissance church known for its all-female line of saints."],
        ["Heritage", "Jaro Cathedral", "A 19th-century cathedral with a separate belfry in the Jaro district."],
        ["Museum", "Museo Iloilo", "Archaeology and history of Panay in a compact museum near the Provincial Capitol."],
        ["Island", "Guimaras", "A short ferry from the city; known for sweet mangoes and quiet beaches."],
        ["Island", "Bantigue Island Sandbar", "A white sandbar near Estancia, a common add-on when travelling in the north of the province."],
        ["Nature", "Cabugao Gamay", "A small beach on Gigantes Sur with powdery sand and clear shallows."]
      ],
      transport: [
        ["Airport transfer", "Shuttle vans and taxis connect the airport in Cabatuan with the city in roughly 35–50 minutes."],
        ["In the city", "Jeepneys, taxis and tricycles cover most routes. The centre is compact enough for walks and rides along the Esplanade."],
        ["To the Gigantes", "Vans from Iloilo City to Carles, then public or chartered boats. Sea conditions can cancel crossings."],
        ["To Guimaras", "A short ferry from the Ortiz wharf area in Iloilo City."]
      ],
      tips: [
        "Go to the Gigantes in the drier months; boat crossings can be rough from June to September.",
        "Plan at least one overnight on Gigantes: a day trip from Iloilo City is very long.",
        "Dinagyang weekend books hotels early; reserve before the last week of January.",
        "Buy biscocho and barquillos fresh from the bakeries for the best texture.",
        "Carry cash on the islands; cards and mobile signal are limited."
      ],
      budget: [
        ["Hostel or budget hotel", "₱700–1,500 per night"],
        ["Mid-range hotel", "₱2,200–4,500 per night"],
        ["Meals, casual", "₱400–1,000 per day"],
        ["Van or bus to Carles", "₱200–400 one way"],
        ["Boat charter for island hopping", "₱3,000–6,000 per boat, usually shared"]
      ],
      stayAreas: [
        ["Mandurriao & Smallville", "Restaurants, bars and quick access to the airport road, a good modern base."],
        ["Jaro & City Proper", "Closer to churches, Calle Real and the old market area."],
        ["Gigantes Sur", "Simple guesthouses and homestays, close to the boats and the beaches."]
      ],
      food: [
        ["La Paz batchoy", "Iloilo’s signature noodle soup with pork, innards, chicharon and a raw egg stirred in."],
        ["Pancit molo", "A comforting dumpling soup from the Molo district."],
        ["KBL", "Kadyos, baboy and langka: a sour pork-and-jackfruit soup that tastes of the region."],
        ["Gigantes scallops", "Fresh scallops grilled or steamed in the islands where they are harvested."],
        ["Biscocho & barquillos", "Crisp bread and rolled wafers sold as classic pasalubong."]
      ],
      reminders: [
        "Ask your boat operator about life jackets and sea conditions before departure.",
        "Typhoon season can stop boats from June to November; leave a buffer day.",
        "Cash is king in Carles and on the islands; ATMs are limited.",
        "Tangke lagoon needs a short rock climb, so wear grippy shoes.",
        "Dress modestly in Miag-ao, Jaro and Molo churches."
      ]
    }
  },

  {
    id: "boracay", name: "Boracay", area: "Aklan · Western Visayas", tint: "#b85a2a", code: "MPH",
    scene: "White Beach at sunset", tag: "Powder sand & sunsets",
    layout: { span: 6, feat: true },
    blurb: "Four kilometres of powder-white sand, paraw sailboats and sunsets that draw the whole island to the water.",
    overview: "Boracay is a small island off the northern tip of Panay, famous for White Beach, a crescent of powder-fine sand about four kilometres long. After a six-month closure for rehabilitation in 2018, the island runs under stricter environmental rules and is quieter and cleaner than it was a decade ago.",
    best: "Nov – May", months: "ppppgwwwwsgp",
    bestNote: "November to May (the Amihan season) brings calm seas and clear skies on White Beach. From June to October the Habagat winds make the west coast rougher, while kite-surfers gather at Bulabog on the east side.",
    stay: "3–5 days",
    wiki: "Boracay",
    photos: {
      hero: { files: ["local:img/local/boracay.jpg", "Sunset portrait White Sands Beach Boracay Philippines.jpg", "Sunset in Boracay Island March 2013.jpg", "Boracay sunset.jpg", "Boracay Sun Setting.JPG"], pos: "50% 72%", cap: "White Beach at sunset" },
      gallery: [
        { files: ["Paraw boats in Boracay sunset.jpg", "Boracay boat sunset.jpg"], cap: "Paraw sailboats at sunset" },
        { files: ["WV banner Visayas Boracay white beach.jpg", "Boracay banner.jpg"], cap: "White Beach by day" }
      ]
    },
    attractions: [
      ["White Beach", "Split into Stations 1, 2 and 3: Station 1 is the quietest and most upscale, Station 2 is the hub with D’Mall, Station 3 is more relaxed and budget-friendly."],
      ["Puka Shell Beach", "A quieter beach on the north tip, with coarser sand and crushed puka shells, away from the main crowds."],
      ["Mount Luho viewpoint", "The island’s highest viewpoint, with a panorama over White Beach and the long island shape."],
      ["Ariel’s Point", "A boat trip to cliffs with jump platforms at different heights, a favourite for day-trippers."],
      ["Bulabog Beach", "The windy east coast, a hub for kite-surfing and windsurfing during the Amihan season."]
    ],
    mustVisit: ["White Beach Station 1 · sunset", "Puka Shell Beach · north tip", "Mount Luho · viewpoint", "D’Talipapa · Station 2", "Willy’s Rock · Station 1"],
    activities: ["Paraw sailing at sunset", "Helmet diving or snorkelling", "Kite-surfing at Bulabog (Nov–Mar)", "Island hopping", "Sunset drinks on the sand", "Parasailing"],
    highlights: [
      "Paraw sailboats are the island’s signature; an hour’s sail at golden hour is the classic Boracay evening.",
      "The whole beach faces west, so the sunset gathers crowds from around 5 pm.",
      "Environmental rules now limit smoking, plastics and some beach activities near the shore.",
      "Each station has its own feel: Station 1 for calm, Station 2 for energy, Station 3 for budget stays."
    ],
    fly: {
      origin: "MNL",
      airports: [
        { code: "MPH", role: "Closest airport (Caticlan)", note: "Godofredo P. Ramos Airport is a few minutes from Caticlan jetty port. From there it is a short boat crossing of roughly 15–30 minutes to Boracay." },
        { code: "KLO", role: "Alternative (Kalibo)", note: "Kalibo International is farther away, roughly 1.5–2 hours by van to Caticlan, then the same boat crossing. It can offer other flight options but a longer transfer." }
      ],
      note: "Boracay itself has no airport. Check the current entry requirements before you travel, as the island asks visitors for proof of a confirmed booking."
    },
    guide: {
      tagline: "Walk the whole beach once, then choose your station.",
      itinerary: [
        { t: "Day 1 · White Beach", s: ["Morning: Arrive, settle in and take a first walk along the sand.", "Afternoon: Swim and relax at Station 1.", "Evening: A paraw sail or sunset drinks, then dinner at D’Talipapa."] },
        { t: "Day 2 · Island hopping", s: ["Morning: Boat trip to Crystal Cove and Magic Island with snorkelling stops.", "Afternoon: Puka Shell Beach on the north tip.", "Evening: D’Mall stroll and late-night snacks."] },
        { t: "Day 3 · Views & wind", s: ["Morning: Mount Luho viewpoint or an Ariel’s Point trip.", "Afternoon: Kite-surf lesson at Bulabog in the windy season.", "Evening: A final sunset at Station 1 before departing."] }
      ],
      places: [
        ["Island", "Crystal Cove Island", "A small island with caves and snorkelling just off the coast."],
        ["Island", "Magic Island", "Cliff-jump platforms and clear water near the south-west tip."],
        ["Beach", "Ilig-Iligan Beach", "A quiet, rocky-ended beach on the north coast with clear water."],
        ["Beach", "Diniwid Beach", "A small, sheltered cove just north of Station 1."],
        ["Beach", "Bulabog Beach", "Wide east-facing beach for wind sports during Amihan."],
        ["Day trip", "Ariel’s Point", "A boat trip to cliff-jump platforms and a snorkelling area."]
      ],
      transport: [
        ["Getting in", "Cross from Caticlan jetty port to the Boracay side by boat. Port, terminal and environmental fees are collected on the way; check the amounts at the port."],
        ["On the island", "Walk the beach path, or take tricycles and e-trikes for longer trips. Large vehicles are limited."],
        ["Mainland link", "Vans and buses connect Caticlan with Kalibo; arrange transfers in advance in peak season."],
        ["Boat tours", "Island-hopping boats leave from the beach in front of most hotels."]
      ],
      tips: [
        "Bring proof of a confirmed hotel booking and a valid ID for port checks.",
        "Arrive at the sunset spot by around 4:30 pm; the beach fills up quickly.",
        "If the west coast is rough in the Habagat season, switch to Puka or Bulabog for calmer or windier activities.",
        "Pick a station by mood: Station 1 quiet, Station 2 lively, Station 3 relaxed.",
        "Keep cash for small shops, tricycles and some beach vendors."
      ],
      budget: [
        ["Hostel or guesthouse", "₱900–2,800 per night"],
        ["Mid-range hotel (beachside)", "₱4,500–10,000 per night"],
        ["Meals, casual", "₱700–1,800 per day"],
        ["Island-hopping tour", "₱1,000–2,500 per person, shared boat"],
        ["Helmet diving or parasailing", "₱1,000–2,500 per activity"]
      ],
      stayAreas: [
        ["Station 1", "The quietest stretch with the best sunset views and the most polished resorts."],
        ["Station 2", "The central hub with D’Mall, restaurants and nightlife within walking distance."],
        ["Station 3", "A more budget-friendly and relaxed end of White Beach."],
        ["Bulabog", "The windy east side, best for kite-surfers and quieter evenings."]
      ],
      food: [
        ["D’Talipapa seafood", "Pick fresh fish and shellfish at the market stalls and have a nearby restaurant cook them to order."],
        ["Kinilaw", "Raw fish cured in vinegar and calamansi, the Filipino cousin of ceviche."],
        ["Grilled fish and prawns", "Beachfront grills do daily catches with rice and a calamansi-soy dip."],
        ["Mango shakes", "Sweet Philippine mangoes blended thick; sold at stalls along the path."],
        ["Smoothie bowls and cafés", "A thriving café scene around Station 2 and Station 3 for breakfast and brunch."]
      ],
      reminders: [
        "Follow Boracay’s environmental rules: no littering, limited plastics and smoking only in designated areas.",
        "Heed lifeguard warnings from June to October when currents on White Beach can be strong.",
        "Reef-safe sunscreen only; avoid touching corals and marine life.",
        "Check the current entry rules and port fees before you travel.",
        "Carry cash for tricycles and small stalls."
      ]
    }
  },

  {
    id: "palawan", name: "Palawan", area: "El Nido · MIMAROPA", tint: "#0f6a5c", code: "PPS",
    scene: "Big Lagoon, El Nido", tag: "Limestone lagoons",
    layout: { span: 2 },
    blurb: "Limestone karst, hidden lagoons and island-hopping routes across Bacuit Bay.",
    overview: "Palawan stretches along the western edge of the Philippines, and its two big draws are far apart: the Puerto Princesa Underground River near the capital, and the lagoons and cliffs of El Nido about five to six hours north by road. Plan both ends, or choose one: either is worth the journey.",
    best: "Dec – May", months: "ppppgswwwwsg",
    bestNote: "December to May is the dry season and the best window for island tours. From July to October rough seas often cancel boat trips, so leave buffer days if you travel then.",
    stay: "5–7 days",
    wiki: "El Nido, Palawan",
    photos: {
      hero: { files: ["local:img/local/palawan.jpg", "Big Lagoon at El Nido, Palawan, Philippines.jpg", "El Nido Palawan Big Lagoon.jpg"], pos: "50% 55%", cap: "Big Lagoon, El Nido" },
      gallery: [
        { files: ["Island lagoon in Bacuit Bay, El Nido, Palawan, Philippines.jpg", "Lagoon in Bacuit Bay, El Nido, Palawan, Philippines.jpg"], cap: "A lagoon in Bacuit Bay, El Nido" },
        { files: ["Tropical lagoon in Bacuit Bay, Palawan, Philippines.jpg", "Lagoon in Bacuit Bay, El Nido, Palawan, Philippines.jpg"], cap: "Bacuit Bay, Palawan" }
      ]
    },
    attractions: [
      ["Big Lagoon, Miniloc Island", "A turquoise lagoon framed by tall limestone cliffs, explored by kayak or paddle board. A highlight of the popular Tour A."],
      ["Small Lagoon & Secret Lagoon", "A tighter lagoon you paddle into, and a hidden pool reached through a narrow rock opening at low water."],
      ["Puerto Princesa Underground River", "A UNESCO World Heritage cave river inside a national park; timed boat tours need a permit booked ahead."],
      ["Nacpan Beach", "A long, open beach north of El Nido town with soft sand and room to wander, a half-day escape from the island tours."],
      ["Taraw Cliff", "The limestone wall above El Nido town, with a viewpoint hike and a via ferrata route for climbers."]
    ],
    mustVisit: ["Big & Small Lagoon · Miniloc Island", "Secret Lagoon · Miniloc Island", "Underground River · Sabang", "Nacpan Beach · north of El Nido", "Corong-Corong sunset · El Nido"],
    activities: ["Island hopping, Tours A–D", "Kayak the lagoons", "Underground River boat ride", "Snorkel at Shimizu Island", "Beach day at Nacpan", "Via ferrata at Taraw Cliff"],
    highlights: [
      "El Nido’s island tours are standardised into lettered routes, A to D; Tours A and C are the most popular.",
      "Palawan is nicknamed the Last Frontier, and a large part of it is still forest and protected area.",
      "The Tagbanwa people of Palawan keep one of the Philippines’ surviving ancient scripts alive.",
      "Evenings in El Nido mean beach barbecues, with the day’s catch grilled on the sand."
    ],
    fly: {
      origin: "MNL",
      airports: [
        { code: "PPS", role: "Main gateway", note: "Puerto Princesa International is close to the city centre. The Underground River is roughly 2 hours north, and El Nido is roughly 5–6 hours by van." }
      ],
      note: "El Nido also has its own small airport (Lio, ENI) with limited services. It is not covered by this demo’s flight search, so check regional carriers for current flights."
    },
    guide: {
      tagline: "Two very different ends of one long island.",
      itinerary: [
        { t: "Day 1 · Puerto Princesa", s: ["Morning: Arrive and settle in; a short walk through the old city.", "Afternoon: Plaza Cuartel and the Immaculate Conception Cathedral.", "Evening: Baywalk sunset and a seafood dinner."] },
        { t: "Day 2 · Underground River", s: ["Morning: Early start for the Underground River boat tour in Sabang.", "Afternoon: Return to the city, or stay in Sabang for the night.", "Evening: Rest; the next day is a long drive."] },
        { t: "Day 3 · To El Nido", s: ["Morning: Shared van north to El Nido, a long scenic ride.", "Afternoon: Check in, then wander the town.", "Evening: Sunset at Corong-Corong beach."] },
        { t: "Day 4 · Tour A", s: ["Morning: Small Lagoon and Big Lagoon by kayak.", "Afternoon: Secret Lagoon and a beach lunch on Shimizu Island.", "Evening: Beach barbecue and an early night. Add a Tour C or Nacpan day if you can."] }
      ],
      places: [
        ["Island hopping", "Honda Bay", "Near Puerto Princesa: Starfish, Luli and Pandan islands for an easy day of sandbars and snorkelling."],
        ["Beach", "Las Cabañas Beach", "A sunset beach near El Nido town."],
        ["Tour C", "Hidden Beach & Matinloc Shrine", "A beach tucked behind cliffs and a hilltop shrine on a nearby island."],
        ["Beach", "Nacpan & Calitang", "A long double beach north of El Nido, reached by tricycle or motorbike."],
        ["Extension", "Coron", "Kayangan Lake and shipwreck diving in northern Palawan, reached via Busuanga."],
        ["Nature", "Sabang mangroves", "A mangrove paddle near the Underground River entrance."]
      ],
      transport: [
        ["Puerto Princesa to El Nido", "Shared vans, private cars or buses take roughly 5–6 hours. Book a morning departure."],
        ["In El Nido", "The town is compact; use tricycles for Nacpan and nearby beaches. Island tours run by boat from the beach."],
        ["Island hopping", "Operators in town sell routes Tour A to D on standard itineraries; the boat is the main way around the bay."],
        ["By air", "Direct flights to El Nido (Lio) may be available; check regional carriers for current service."]
      ],
      tips: [
        "Book Underground River permits well in advance; daily visitor numbers are limited.",
        "Pay the El Nido environmental fee through your tour operator or the tourism office.",
        "Leave buffer days: rough seas can cancel boat tours at short notice.",
        "El Nido has few ATMs and card terminals can fail with power cuts; bring enough cash.",
        "Take motion-sickness tablets for the winding van ride north."
      ],
      budget: [
        ["Hostel or guesthouse", "₱800–2,000 per night"],
        ["Mid-range hotel or resort", "₱3,000–7,500 per night"],
        ["Meals, casual", "₱500–1,300 per day"],
        ["El Nido island-hopping tour (A–D)", "₱1,300–2,500 per person plus fees"],
        ["Underground River day tour", "₱1,800–3,500 per person"],
        ["Shared van, Puerto Princesa to El Nido", "₱600–1,200 per person"]
      ],
      stayAreas: [
        ["El Nido town (Poblacion)", "Closest to tours, restaurants and bars, and lively at night."],
        ["Corong-Corong", "A quieter beachfront strip with sunsets and easy access to town."],
        ["Nacpan & Calitang", "Remote beach cabins for an off-grid feel."],
        ["Puerto Princesa & Sabang", "City comforts, or a night near the Underground River."]
      ],
      food: [
        ["Beach-grilled seafood", "Fish, squid and prawns on the grill every evening in El Nido."],
        ["Kinilaw na tanguingue", "Spanish mackerel cured in vinegar and calamansi."],
        ["Tamilok", "An adventurous local delicacy of woodworm, usually served with vinegar."],
        ["Palawan cashews", "Roasted and flavoured cashews, a common Puerto Princesa pasalubong."],
        ["Honey and polvoron", "Local honey and soft milk candies sold at city markets."]
      ],
      reminders: [
        "Check weather and sea advisories; tours are cancelled when seas are rough.",
        "Plan cash: ATMs run dry in El Nido and some businesses are cash-only.",
        "Bring reef-safe sunscreen and a dry bag for the island tours.",
        "Follow rangers’ instructions at the Underground River and other protected areas.",
        "Keep a spare day before onward flights."
      ]
    }
  },

  {
    id: "siargao", name: "Siargao", area: "Surigao del Norte · Mindanao", tint: "#2a7a8c", code: "IAO",
    scene: "Sugba Lagoon", tag: "Surf island & lagoons",
    layout: { span: 2 },
    blurb: "The country’s surf capital, with island-hopping day trips and a turquoise lagoon hidden in the mangroves.",
    overview: "Siargao is a teardrop-shaped island off north-eastern Mindanao, known for Cloud 9, one of the Philippines’ most famous surf breaks. Away from the waves you’ll find coconut-palm roads, tidal rock pools and Sugba Lagoon, a quiet turquoise basin reached by boat through the mangroves of Del Carmen.",
    best: "Mar – Oct", months: "wspppgggggsw",
    bestNote: "March to October is generally drier and calmer for island hopping. Surf at Cloud 9 peaks from around August to November. December to February is the wettest period.",
    stay: "4–6 days",
    wiki: "Siargao",
    photos: {
      hero: { files: ["local:img/local/siargao.jpg", "SUGBA LAGOON (MAY 2019).jpg"], pos: "50% 50%", cap: "Sugba Lagoon, Del Carmen" },
      gallery: [
        { files: ["Siargao Cloud 9.jpg", "The calm sea of cloud 9 siargao island philippines.jpg"], cap: "Cloud 9, General Luna" },
        { files: ["Siargao Island.jpg", "Siargao 18.jpg"], cap: "Siargao Island" }
      ]
    },
    attractions: [
      ["Cloud 9", "The island’s signature right-hand reef break, with a boardwalk and viewing platform that doubles as the town’s social hub."],
      ["Sugba Lagoon", "A boat ride from Del Carmen through the mangroves leads to a jade-coloured lagoon for swimming and paddle-boarding."],
      ["Magpupungko Rock Pools", "Tidal pools at Pilar that fill at low tide, creating natural swimming pools between rocky terraces."],
      ["Naked, Daku & Guyam islands", "The classic three-island hop from General Luna: a sandbar, a larger island and a tiny palm-fringed one."],
      ["Sohoton Cove, Bucas Grande", "Sea caves and lagoons on the neighbouring island, famous for its stingless jellyfish, reached by boat from Socorro."]
    ],
    mustVisit: ["Cloud 9 boardwalk · General Luna", "Sugba Lagoon · Del Carmen", "Magpupungko Rock Pools · Pilar", "Tayangban Cave Pool · Pilar", "Pacifico Beach · San Isidro"],
    activities: ["Surf lessons at beginner breaks", "Three-island hopping", "Motorbike tour of the island", "Rock-pool swimming at low tide", "Kayak and paddle at Sugba", "Café and yoga mornings"],
    highlights: [
      "Surf culture runs everything: local surf schools, board rentals and an annual surfing cup held at Cloud 9, usually around September and October.",
      "Motorbikes are the main way to get around, and renting one is a Siargao rite of passage.",
      "General Luna is lined with healthy cafés, yoga studios and live-music bars.",
      "The island’s mangrove forests are among the largest in Mindanao and protected as part of a landscape reserve."
    ],
    fly: {
      origin: "MNL",
      airports: [
        { code: "IAO", role: "Main gateway", note: "Siargao (Sayak) Airport is in Del Carmen, roughly 40–60 minutes by shuttle van or tricycle to General Luna." }
      ],
      note: "Ferries also link Surigao City with Dapa on Siargao in roughly 2–3 hours, a slower option from the Mindanao mainland. Flights and ferries can be disrupted in the stormy months."
    },
    guide: {
      tagline: "Surf in the morning, lagoon by afternoon.",
      itinerary: [
        { t: "Day 1 · General Luna", s: ["Morning: Arrive, rent a motorbike and settle in.", "Afternoon: Walk the Cloud 9 boardwalk and watch the surf.", "Evening: Sunset drinks and dinner on the main strip."] },
        { t: "Day 2 · Island hopping", s: ["Morning: Boat to Naked Island, then Daku and Guyam.", "Afternoon: Boodle-fight beach lunch and snorkelling.", "Evening: An early night after a day in the sun."] },
        { t: "Day 3 · Del Carmen & Sugba", s: ["Morning: Ride north to Del Carmen and take the boat through the mangroves to Sugba Lagoon.", "Afternoon: Swim, paddle and relax in the lagoon.", "Evening: Return to General Luna for dinner."] },
        { t: "Day 4 · Rock pools & surf", s: ["Morning: Magpupungko Rock Pools at low tide.", "Afternoon: Tayangban Cave Pool or a beginner surf lesson.", "Evening: Sunset at Cloud 9 or Pacifico Beach."] }
      ],
      places: [
        ["Cave", "Tayangban Cave Pool", "A cave pool in Pilar with a jump platform and clear water."],
        ["Beach", "Pacifico Beach", "A windswept beach at the north end of the island with a laid-back surf scene."],
        ["Island", "Sohoton Cove", "Sea caves and lagoons on Bucas Grande, reached by boat from Socorro."],
        ["Island", "Daku Island", "The largest of the three General Luna islands, with a long sandbar and a beach lunch."],
        ["Nature", "Del Carmen mangroves", "A large mangrove forest you pass through on the way to Sugba Lagoon."],
        ["Town", "Dapa", "The ferry port town, with a market and the Dapa–Surigao boat service."]
      ],
      transport: [
        ["Motorbikes", "The default way to travel: rent one for a few hundred pesos a day. Wear a helmet and check your licence is valid."],
        ["Habal-habal & tricycles", "Motorcycle taxis and tricycles for short hops. Agree the fare before you set off."],
        ["Airport transfers", "Shuttle vans and tricycles meet flights at Sayak Airport."],
        ["Tours", "Island-hopping and Sugba trips run on standard routes; most guesthouses can arrange them."]
      ],
      tips: [
        "Roads are narrow and unlit at night. Ride carefully, and never ride after drinking.",
        "Magpupungko is only worth the trip at low tide, so check a tide table first.",
        "ATMs in General Luna can run empty; carry enough cash.",
        "Book surf lessons with a school that starts beginners on a safe, reef-friendly break and provides booties.",
        "Pack a light rain jacket and insect repellent."
      ],
      budget: [
        ["Hostel or guesthouse", "₱800–2,000 per night"],
        ["Mid-range resort", "₱3,500–8,000 per night"],
        ["Meals, casual", "₱600–1,500 per day"],
        ["Motorbike rental", "₱500–800 per day"],
        ["Three-island hopping", "₱1,000–1,800 per person"],
        ["Sugba Lagoon tour", "₱1,500–2,800 per person"]
      ],
      stayAreas: [
        ["General Luna", "The hub for surf schools, restaurants and nightlife near Cloud 9."],
        ["Pacifico & San Isidro", "Remote beach lodges in the north for a quieter surfer’s feel."],
        ["Del Carmen", "Convenient for Sugba Lagoon and the mangroves, and close to the airport."]
      ],
      food: [
        ["Tuna kinilaw", "Raw tuna cured in vinegar, calamansi and chilli, the fresh-from-the-sea standard."],
        ["Grilled fish and squid", "Catch of the day from beachfront grills, with rice."],
        ["Smoothie bowls", "Fruit-topped bowls and cold-pressed juices in General Luna’s cafés."],
        ["Boodle fight lunch", "A shared banquet on banana leaves served on island-hopping days."],
        ["Fresh buko", "Cold coconut water straight from the shell on hot days."]
      ],
      reminders: [
        "Typhoon season affects ferries and flights; keep a buffer day on both ends.",
        "Respect the mangroves; no littering and no feeding wildlife.",
        "Carry cash for tours, surf lessons and bike fuel.",
        "Reef is shallow at many breaks: wear booties and take a lesson first.",
        "Hold a valid licence and helmet before you rent a motorbike."
      ]
    }
  },

  {
    id: "bohol", name: "Bohol", area: "Central Visayas", tint: "#5a6a2a", code: "TAG",
    scene: "Chocolate Hills", tag: "Hills, rivers & reefs",
    layout: { span: 2 },
    blurb: "Over a thousand grass-covered hills, jungle river cruises and Panglao’s dive-ready beaches.",
    overview: "Bohol packs a country’s worth of sights onto one island: the Chocolate Hills in the interior, the Loboc River and tarsier sanctuary in the middle, and Panglao Island’s beaches and reefs on the south-west coast. Most visitors base in Panglao and take one long day through the countryside.",
    best: "Dec – May", months: "ppppgssssssg",
    bestNote: "January to May is the clearest and driest period; the Chocolate Hills turn brown at the end of the dry season. The rest of the year is mixed, with showers and some typhoon risk.",
    stay: "3–4 days",
    wiki: "Chocolate Hills",
    photos: {
      hero: { files: ["local:img/local/bohol.jpg", "Chocolate Hills overview.JPG", "Bohol - Chocolate Hills.jpg", "Chocolate Hills Bohol Philippines.jpg"], pos: "50% 50%", cap: "Chocolate Hills, Carmen" },
      gallery: [
        { files: ["Bohol Tarsier.jpg", "Philippine Tarsier Bohol.jpg", "Philippines - Bohol Island - Tarsier.jpg"], cap: "Philippine tarsier, Bohol" },
        { files: ["Chocolate Hills at Bohol 2017 12.jpg", "Chocolate Hills in Carmen, Bohol.jpg"], cap: "Chocolate Hills from the viewing deck" }
      ]
    },
    attractions: [
      ["Chocolate Hills", "More than 1,200 grass-covered limestone mounds that turn chocolate-brown in the dry season, seen from a viewing deck in Carmen."],
      ["Loboc River cruise", "A slow river cruise with a floating buffet lunch and live music, passing through lush jungle."],
      ["Philippine tarsier", "A tiny primate with huge eyes, seen at Corella’s sanctuary; visitors keep quiet, use no flash and never touch."],
      ["Panglao & Alona Beach", "A long white-sand beach with dive shops, restaurants and sunset views on Panglao Island."],
      ["Balicasag Island & Virgin Island", "A marine sanctuary with turtles and coral walls, and a sandbar that appears at low tide."]
    ],
    mustVisit: ["Chocolate Hills Complex · Carmen", "Loboc River · Loboc", "Tarsier Sanctuary · Corella", "Alona Beach · Panglao", "Hinagdanan Cave · Dauis"],
    activities: ["Countryside day tour", "Snorkelling at Balicasag", "Dawn dolphin watching", "Zipline and ATV at the Hills", "Cave swim at Hinagdanan", "Alona sunset dinner"],
    highlights: [
      "The Blood Compact, a 1565 pact between Datu Sikatuna and Miguel López de Legazpi, is marked by a shrine near Tagbilaran.",
      "Calamay, a sticky coconut sweet in coconut-shell halves, and peanut kisses are the traditional Bohol treats.",
      "The Sandugo Festival in July celebrates the Blood Compact with street dances.",
      "Baclayon Church, completed in the 1700s, is among the oldest stone churches in the country."
    ],
    fly: {
      origin: "MNL",
      airports: [
        { code: "TAG", role: "Main gateway", note: "Bohol–Panglao International is on Panglao Island, roughly 15–25 minutes to Alona Beach and 30–40 minutes to Tagbilaran City. The Chocolate Hills in Carmen are roughly 1.5–2 hours away." }
      ],
      note: "Fast ferries from Cebu City reach Tagbilaran in roughly 2 hours, an alternative if flights are full."
    },
    guide: {
      tagline: "One island, three very different days.",
      itinerary: [
        { t: "Day 1 · Panglao", s: ["Morning: Arrive and settle in at Alona Beach.", "Afternoon: Hinagdanan Cave in Dauis for a quick swim.", "Evening: Sunset at Alona and a seafood dinner."] },
        { t: "Day 2 · Countryside tour", s: ["Morning: Baclayon Church and the Blood Compact Shrine.", "Midday: Loboc River floating lunch and the tarsier sanctuary in Corella.", "Afternoon: Chocolate Hills viewing deck in Carmen, and back by dusk."] },
        { t: "Day 3 · Islands", s: ["Morning: Dawn dolphin watching, then Balicasag Island snorkelling.", "Afternoon: Virgin Island sandbar at low tide.", "Evening: Final dinner on Panglao."] }
      ],
      places: [
        ["Heritage", "Baclayon Church", "One of the country’s oldest stone churches, with a museum of religious art."],
        ["History", "Blood Compact Shrine", "A monument to the 1565 pact between Sikatuna and Legazpi."],
        ["Nature", "Bilar Man-made Forest", "A long avenue of mahogany trees on the way to Carmen."],
        ["Adventure", "Danao", "Canyon activities and a gorge with ziplines and a rope course."],
        ["Beach", "Anda", "White-sand beaches on the quiet east coast, about two hours from Tagbilaran."],
        ["Dive", "Cabilao Island", "A small island west of Panglao popular with divers."]
      ],
      transport: [
        ["Panglao", "Tricycles and motorbikes around the island. Ride-hailing is limited."],
        ["Countryside tour", "Hire a van with a driver for the day, or join a shared tour to the Hills and Loboc."],
        ["Island hopping", "Boats leave from Alona; routes and rates are set by local operators."],
        ["Ferries", "Fast ferries link Tagbilaran with Cebu City and other nearby islands."]
      ],
      tips: [
        "Climb the Chocolate Hills deck early: it has about 214 steps and fills with tour groups by late morning.",
        "At the tarsier sanctuary, stay quiet, use no flash and never touch the animals.",
        "Virgin Island’s sandbar vanishes at high tide; check the tide table before booking.",
        "Start the countryside tour by 8 am; it makes for a long day on the road.",
        "Carry cash for tours, entrance fees and small shops."
      ],
      budget: [
        ["Hostel or guesthouse", "₱900–2,000 per night"],
        ["Mid-range hotel or resort", "₱3,000–7,000 per night"],
        ["Meals, casual", "₱500–1,300 per day"],
        ["Countryside tour, shared", "₱700–1,800 per person"],
        ["Private van for the day", "₱3,000–5,000 per vehicle"],
        ["Island hopping, shared boat", "₱900–2,000 per person"]
      ],
      stayAreas: [
        ["Alona Beach (Panglao)", "Beachfront restaurants, dive shops and bars; the liveliest base."],
        ["Dumaluan & Doljo (Panglao)", "Quieter white-sand beaches with resorts and fewer crowds."],
        ["Tagbilaran City", "Handy for ferries and budget stays, though not on the beach."],
        ["Loboc & Carmen", "Countryside lodges for early starts at the Loboc River or Chocolate Hills."]
      ],
      food: [
        ["Calamay", "A sticky coconut-and-rice sweet served in coconut-shell halves, a Bohol favourite."],
        ["Peanut kisses", "Crunchy peanut meringues sold in boxes as pasalubong."],
        ["Kinilaw & grilled seafood", "Fresh catch at Alona’s beachfront grills."],
        ["Loboc floating lunch", "A buffet of Filipino dishes while cruising the river."],
        ["Bohol chocolate", "Locally made cacao and tablea for a hot chocolate to take home."]
      ],
      reminders: [
        "Some Bohol churches are still under restoration after the 2013 earthquake; check opening times.",
        "Keep quiet and keep your distance around the tarsiers.",
        "Typhoon season may affect ferries and flights; keep a spare day.",
        "Book island hopping with operators that provide life jackets.",
        "Wear sunscreen and a hat on the Chocolate Hills deck."
      ]
    }
  },

  {
    id: "leyte", name: "Leyte", area: "Eastern Visayas", tint: "#2a6a8a", code: "TAC",
    scene: "Kalanggaman Island", tag: "Sandbar island & history",
    layout: { span: 2 },
    blurb: "A long ribbon of white sand off Palompon, plus the San Juanico Bridge and the story of the 1944 MacArthur landing.",
    overview: "Leyte is the gateway to the Eastern Visayas. Kalanggaman Island, off the west-coast town of Palompon, is the headline, with a pair of long white sandbars. The island also holds World War II landing sites, the recovery story of Tacloban and the long San Juanico Bridge to Samar.",
    best: "Mar – Jun", months: "wspppgssssww",
    bestNote: "March to June is the best window for the boat crossing to Kalanggaman. The eastern side of Leyte has no real dry season, with the heaviest rain from November to February.",
    stay: "3–4 days",
    wiki: "Kalanggaman Island",
    photos: {
      hero: { files: ["Kalanggaman Island.jpg", "Kalanggaman Island 2024.jpg", "Sunrise in Kalanggaman Island.jpg"], pos: "50% 50%", cap: "Kalanggaman Island" },
      gallery: [
        { files: ["Sunrise in Kalanggaman Island.jpg", "Kalanggaman Island 2024.jpg"], cap: "Sunrise at Kalanggaman Island" },
        { files: ["San Juanico Bridge.jpg", "San Juanico Bridge-1.jpg", "San Juanico Bridge.2024.jpg"], cap: "San Juanico Bridge, linking Leyte and Samar" }
      ]
    },
    attractions: [
      ["Kalanggaman Island", "A tiny island off Palompon with two long white sandbars and shallow turquoise water. Visitor numbers are managed, so book in advance."],
      ["San Juanico Bridge", "At about 2.2 km, the longest bridge in the country, connecting Leyte and Samar over the San Juanico Strait."],
      ["MacArthur Landing Memorial, Palo", "Life-size bronze statues mark the October 1944 landing that began the liberation of the Philippines."],
      ["Lake Danao Natural Park", "A guitar-shaped highland lake near Ormoc with forest trails and boat rides."],
      ["Tacloban’s Yolanda memorials", "Memorials around the city remember the 2013 typhoon (Haiyan, locally Yolanda) and the community’s recovery."]
    ],
    mustVisit: ["Kalanggaman Island · Palompon", "San Juanico Bridge · Tacloban–Samar", "MacArthur Landing Memorial · Palo", "Lake Danao · Ormoc", "Cuatro Islas · Inopacan"],
    activities: ["Day trip or camp on Kalanggaman", "Walk the San Juanico Bridge at sunset", "WWII landing-site tour", "Boat rides on Lake Danao", "Snorkel off the sandbars", "Catch the Pintados festival in June"],
    highlights: [
      "Waray cooking: binagol, a taro-and-coconut sweet steamed in a coconut shell, and moron, a chocolate-rice roll, are the local treats.",
      "The Pintados–Kasadyaan Festival on June 29 honours the Santo Niño with body-painted dancers.",
      "Tacloban’s rebuilt waterfront and community memorials tell the story of the city after Haiyan.",
      "Waray is the local language, and ‘Maupay nga adlaw’ is a friendly good-day greeting."
    ],
    fly: {
      origin: "MNL",
      airports: [
        { code: "TAC", role: "Main gateway (Tacloban)", note: "Daniel Z. Romualdez Airport is a short ride from Tacloban city. Palompon, the gateway to Kalanggaman, is roughly 3–4 hours by road via Ormoc." }
      ],
      note: "Kalanggaman Island has no airport or road. Ferries also link Cebu City with Ormoc, which is an alternative route to the west coast; check operators for current schedules."
    },
    guide: {
      tagline: "History in the east, white sand in the west.",
      itinerary: [
        { t: "Day 1 · Tacloban & Palo", s: ["Morning: MacArthur Landing Memorial in Palo.", "Afternoon: Tacloban’s Yolanda memorials and waterfront.", "Evening: San Juanico Bridge at sunset."] },
        { t: "Day 2 · Overland to Palompon", s: ["Morning: Van from Tacloban to Ormoc; stop at Lake Danao if time allows.", "Afternoon: Continue to Palompon and check in.", "Evening: Seafood dinner and an early night."] },
        { t: "Day 3 · Kalanggaman", s: ["Morning: Early boat from Palompon to Kalanggaman.", "Afternoon: Swim and snorkel from the sandbars.", "Evening: Return to Palompon; leave a buffer day for onward travel."] }
      ],
      places: [
        ["History", "Palo landing site", "Where the Leyte landings began on 20 October 1944."],
        ["Nature", "Lake Danao", "A highland lake in the shape of a guitar, with forest paths."],
        ["Town", "Palompon", "A west-coast town and the departure point for Kalanggaman."],
        ["Island", "Cuatro Islas", "Four small islands off Inopacan in south-western Leyte."],
        ["City", "Ormoc", "A mid-way city with a ferry link to Cebu and the Lake Danao road."],
        ["Bridge", "San Juanico", "Best seen at dusk with views across the strait."]
      ],
      transport: [
        ["Around Tacloban", "Tricycles, jeepneys and taxis cover most trips in the city."],
        ["Overland west", "Vans between Tacloban, Ormoc and Palompon take roughly 3–4 hours end to end."],
        ["Ferries", "Ferries link Cebu City with Ormoc. Check operators for current schedules and cut-off times."],
        ["To Kalanggaman", "A short boat from Palompon port, arranged through the municipal tourism office."]
      ],
      tips: [
        "Kalanggaman is managed: arrange your visit and fees through the Palompon tourism office, and keep to the rules.",
        "Boats go in the morning when the sea is calmest; arrive at the port early.",
        "Carry cash in Palompon; ATMs and card terminals are limited.",
        "Check weather bulletins: sea travel stops quickly when storms approach.",
        "Book Palompon rooms early in peak season."
      ],
      budget: [
        ["Budget stay", "₱700–1,500 per night"],
        ["Mid-range hotel", "₱2,000–4,500 per night"],
        ["Meals, casual", "₱400–1,000 per day"],
        ["Kalanggaman day package", "₱1,500–3,000 per person"],
        ["Van, Tacloban to Palompon", "₱350–700 per person"]
      ],
      stayAreas: [
        ["Tacloban City", "The widest range of hotels; the base for history stops and the airport."],
        ["Ormoc City", "A midway base with hotels and the route to Lake Danao."],
        ["Palompon", "The closest base to Kalanggaman, with simple inns and homestays."],
        ["Kalanggaman Island", "Camping is possible with a permit; no facilities beyond the basics."]
      ],
      food: [
        ["Binagol", "A taro-and-coconut sweet steamed in a coconut shell, a Leyte pasalubong."],
        ["Moron", "A chocolate-rice roll wrapped in banana leaf."],
        ["Palompon seafood", "Fresh catch grilled or served as kinilaw near the port."],
        ["Kakanin at the market", "Rice cakes and sweets at Tacloban’s markets for a quick, cheap snack."]
      ],
      reminders: [
        "Treat memorials and war sites with respect; they honour lives lost.",
        "Leyte lies on the typhoon belt; ferry and flight cancellations can happen quickly.",
        "Leave no trace on Kalanggaman: carry out all rubbish and follow the visitor rules.",
        "Carry a valid ID for permits and ferry tickets.",
        "Bring cash for tours, fees and small shops."
      ]
    }
  }
];
