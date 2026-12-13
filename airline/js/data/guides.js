/* Travel guides for the Home showcase destinations: places, food and culture.
   Written as general, stable guidance (customs, dishes, landmarks). Opening hours, prices and entry rules change, so the page
   tells visitors to check official sources. To add a guide, copy one block and use the destination's `id` from destinations.js.
   Every place/food has a `slot` for your own checked photo (see PHOTOS.md). `photo` is an optional Unsplash id used until you add one;
   without either, the card shows its emoji on the destination colour. No people in any photo, please. */
window.GUIDES = {
  maldives: {
    tagline: "Where the water does most of the talking.", stay: "5 – 7 days", lang: "Dhivehi (English widely spoken)", money: "Maldivian rufiyaa (USD accepted at resorts)", plug: "Type D, G", tip: "Service charge is usually included at resorts; extra tips are appreciated.",
    places: [
      { slot: "maldives-p1", e: "🏝️", n: "Overwater villa and house reef", t: "Resort stay", d: "Wake up over the lagoon and snorkel straight off the deck. The house reef is often the best bit of the trip.", photo: "photo-1470214203634-e436a8848e23" },
      { slot: "maldives-p2", e: "🐠", n: "Manta and whale shark snorkelling", t: "Half day", d: "Boat trips to feeding sites such as Hanifaru Bay in the southwest-monsoon months, with strict rules to protect the animals." },
      { slot: "maldives-p3", e: "⛵", n: "Sandbank picnic and sunset cruise", t: "Evening", d: "A dhoni boat to a bare sandbank at golden hour, sometimes with dolphins alongside." },
      { slot: "maldives-p4", e: "🕌", n: "Malé and the Old Friday Mosque", t: "Half day", d: "A compact capital of fish markets, coral-stone mosques and narrow streets. Dress modestly and visit outside prayer times." }
    ],
    foods: [
      { slot: "maldives-f1", e: "🐟", n: "Garudhiya", d: "A clear tuna broth served with rice, lime, chilli and onion. The everyday dish of the islands.", w: "Local cafés" },
      { slot: "maldives-f2", e: "🥥", n: "Mas huni", d: "Shredded smoked tuna with coconut, onion and chilli, eaten at breakfast with warm roshi flatbread.", w: "Breakfast" },
      { slot: "maldives-f3", e: "🔥", n: "Fihunu mas", d: "Tuna rubbed with chilli and grilled over coals until smoky and spicy.", w: "Beach grills" },
      { slot: "maldives-f4", e: "🥟", n: "Hedhikaa (short eats)", d: "Tea-time snacks such as gulha fish balls and bajiya pastries. Cheap and addictive.", w: "Tea shops" }
    ],
    culture: {
      intro: "The Maldives is a Muslim country. Resorts are relaxed, but local islands follow local customs.",
      dos: ["Cover shoulders and knees on local islands and in Malé.", "Remove shoes before entering a mosque or someone's home.", "Ask before photographing local people."],
      skips: ["Bringing alcohol to local islands (it is only served at resorts).", "Wearing a bikini off resort islands, except on designated tourist beaches.", "Touching or collecting coral, shells or sea life."],
      phrases: [{ p: "Assalaamu alaikum", m: "Hello" }, { p: "Shukuriyaa", m: "Thank you" }, { p: "Aan / Noon", m: "Yes / No" }, { p: "Kihineh?", m: "How are you?" }]
    }
  },
  tokyo: {
    tagline: "Ancient shrines, perfect trains and the best bowl of noodles you will ever have.", stay: "5 – 7 days", lang: "Japanese (signs often in English)", money: "Japanese yen (cash still common)", plug: "Type A, B", tip: "Tipping is not expected and can cause confusion.",
    places: [
      { slot: "tokyo-p1", e: "⛩️", n: "Senso-ji and Asakusa", t: "Half day", d: "Tokyo's oldest temple, reached through the Kaminarimon gate and a lane of snack and craft stalls. Go early or after dark for calmer visits." },
      { slot: "tokyo-p2", e: "🌲", n: "Meiji Jingu", t: "2 hours", d: "A quiet forest shrine in the middle of the city. The gravel approach under giant torii gates feels a world away from Shibuya." },
      { slot: "tokyo-p3", e: "🦐", n: "Tsukiji Outer Market", t: "Morning", d: "Grilled seafood, tamagoyaki omelette and knife shops. Arrive hungry and before the lunch rush." },
      { slot: "tokyo-p4", e: "🌆", n: "Shibuya Sky and the crossing", t: "Sunset", d: "An open-air rooftop for sweeping skyline views at golden hour, with Mount Fuji visible on clear days." }
    ],
    foods: [
      { slot: "tokyo-f1", e: "🍜", n: "Ramen", d: "Rich pork tonkotsu, soy shoyu or salty shio broth with springy noodles. Slurping is polite.", w: "Ramen shops", photo: "photo-1569718212165-3a8278d5f624" },
      { slot: "tokyo-f2", e: "🍣", n: "Sushi", d: "From conveyor-belt counters to quiet omakase bars. Eat nigiri in one bite, with your fingers if you like.", w: "Sushi counters" },
      { slot: "tokyo-f3", e: "🍤", n: "Tempura", d: "Seafood and vegetables in a feather-light batter, fried to order and served with salt or dipping sauce.", w: "Tempura restaurants" },
      { slot: "tokyo-f4", e: "🍢", n: "Yakitori", d: "Skewers of chicken grilled over charcoal, best with a cold drink in a smoky izakaya.", w: "Izakaya" }
    ],
    culture: {
      intro: "Tokyo runs on quiet courtesy. Small gestures go a long way.",
      dos: ["Take shoes off where you see a step up, a shoe rack or slippers.", "Keep your voice and phone down on trains.", "Carry some cash and a small bag for your rubbish; public bins are rare."],
      skips: ["Tipping at restaurants or taxis.", "Eating while walking in busy streets.", "Showing tattoos at some onsen (check each venue's rules first)."],
      phrases: [{ p: "Konnichiwa", m: "Hello" }, { p: "Arigatou gozaimasu", m: "Thank you" }, { p: "Sumimasen", m: "Excuse me / sorry" }, { p: "Oishii", m: "Delicious" }]
    }
  },
  switzerland: {
    tagline: "Mountains, lakes and trains that arrive to the minute.", stay: "6 – 9 days", lang: "German, French, Italian and Romansh", money: "Swiss franc (CHF)", plug: "Type J (Type C also fits)", tip: "Service is included; rounding up is polite.",
    places: [
      { slot: "switzerland-p1", e: "🏔️", n: "Zermatt and the Matterhorn", t: "2 days", d: "A car-free village under the most famous peak in the Alps. Take the Gornergrat railway for reflections in the mountain lakes on calm mornings.", photo: "photo-1533156202583-53a31d245207" },
      { slot: "switzerland-p2", e: "🌉", n: "Lucerne and Chapel Bridge", t: "1 day", d: "A medieval wooden bridge, a lakefront old town and day trips by boat or cogwheel train to Mount Pilatus." },
      { slot: "switzerland-p3", e: "🚂", n: "Jungfraujoch from Interlaken", t: "Full day", d: "The high-altitude railway to the Top of Europe, passing glaciers and alpine meadows on the way." },
      { slot: "switzerland-p4", e: "💧", n: "Lauterbrunnen Valley", t: "Half day", d: "A U-shaped valley with dozens of waterfalls pouring from sheer cliffs. Easy walks along the valley floor." }
    ],
    foods: [
      { slot: "switzerland-f1", e: "🧀", n: "Cheese fondue", d: "Melted Gruyère and Vacherin with white wine, scooped up with bread cubes. A winter classic.", w: "Mountain restaurants" },
      { slot: "switzerland-f2", e: "🥔", n: "Raclette", d: "Melted cheese scraped over boiled potatoes, pickles and cured meats.", w: "Alpine huts" },
      { slot: "switzerland-f3", e: "🍳", n: "Rösti", d: "Crispy grated potato cake, served plain or topped with egg, bacon or cheese.", w: "Cafés" },
      { slot: "switzerland-f4", e: "🍫", n: "Swiss chocolate", d: "Milk and dark bars, truffles and hot chocolate from small chocolatiers.", w: "Chocolatiers" }
    ],
    culture: {
      intro: "Switzerland values punctuality, quiet and tidy public spaces.",
      dos: ["Greet staff and neighbours with a hello when you enter shops or lifts.", "Be on time. Trains and appointments run to the minute.", "Sort your rubbish and recycling carefully."],
      skips: ["Loud noise or washing laundry late at night and on Sundays in residential areas.", "Leaving big tips; rounding up is enough.", "Assuming one language: it changes between regions."],
      phrases: [{ p: "Grüezi / Bonjour / Buongiorno", m: "Hello (German / French / Italian)" }, { p: "Danke / Merci / Grazie", m: "Thank you" }, { p: "Entschuldigung", m: "Excuse me" }, { p: "Prost / Santé", m: "Cheers" }]
    }
  },
  santorini: {
    tagline: "White cliffs, blue domes and sunsets worth planning your day around.", stay: "3 – 5 days", lang: "Greek (English widely spoken)", money: "Euro", plug: "Type C, F", tip: "5 – 10% is common if service is not included.",
    places: [
      { slot: "santorini-p1", e: "🌅", n: "Oia at sunset", t: "Evening", d: "The village at the northern tip of the island, famous for sunsets over the caldera. Arrive early for a good view." },
      { slot: "santorini-p2", e: "🥾", n: "Fira to Oia caldera walk", t: "3 – 4 hours", d: "A cliff-edge trail linking villages with views over the volcanic crater. Start early and bring water and a hat." },
      { slot: "santorini-p3", e: "🏖️", n: "Red Beach and Akrotiri", t: "Half day", d: "Red volcanic cliffs beside a Bronze Age town preserved under ash. Check current access to the beach before you go." },
      { slot: "santorini-p4", e: "🐟", n: "Amoudi Bay", t: "Evening", d: "A small harbour below Oia where tavernas serve the day's catch next to the water." }
    ],
    foods: [
      { slot: "santorini-f1", e: "🫘", n: "Fava", d: "A silky purée of yellow split peas, drizzled with olive oil and capers. A local speciality.", w: "Tavernas" },
      { slot: "santorini-f2", e: "🍅", n: "Tomatokeftedes", d: "Fritters made with the island's small sweet tomatoes, herbs and onion.", w: "Tavernas" },
      { slot: "santorini-f3", e: "🐙", n: "Grilled octopus", d: "Charred, tender and served with lemon and olive oil, best by the sea.", w: "Harbour tavernas" },
      { slot: "santorini-f4", e: "🍷", n: "Assyrtiko wine", d: "A crisp, mineral white grown in volcanic soil and trained in low basket-shaped vines.", w: "Wineries" }
    ],
    culture: {
      intro: "Greek hospitality is relaxed and generous. Dinner is late and unhurried.",
      dos: ["Cover shoulders and knees when you enter a church.", "Say hello first. A friendly greeting opens doors.", "Dine late and take your time; the bill arrives when you ask for it."],
      skips: ["Flushing toilet paper where a bin is provided (older plumbing).", "Trespassing on private terraces for photos.", "Assuming shops are open all afternoon in the quiet season."],
      phrases: [{ p: "Yassou", m: "Hello" }, { p: "Efharisto", m: "Thank you" }, { p: "Parakalo", m: "Please / you're welcome" }, { p: "Kalimera", m: "Good morning" }]
    }
  },
  paris: {
    tagline: "A city to be walked slowly, one café at a time.", stay: "4 – 6 days", lang: "French (English in tourist areas)", money: "Euro", plug: "Type C, E", tip: "Service is included; leaving small change is a courtesy.",
    places: [
      { slot: "paris-p1", e: "🗼", n: "Eiffel Tower", t: "2 – 3 hours", d: "Best from the Trocadéro at golden hour, or climb for views over the whole city. Book timed tickets ahead.", photo: "photo-1438955138287-0c090d2290d5" },
      { slot: "paris-p2", e: "🖼️", n: "The Louvre", t: "Half day", d: "Pick a few galleries rather than trying to see it all. Enter early and plan your route." },
      { slot: "paris-p3", e: "🎨", n: "Montmartre and Sacré-Cœur", t: "Half day", d: "Hilltop streets, vineyards and the white basilica with views over the rooftops." },
      { slot: "paris-p4", e: "🌉", n: "The Seine and Île de la Cité", t: "2 hours", d: "Walk the riverside quays past the bookstalls to the old heart of Paris and its cathedral." }
    ],
    foods: [
      { slot: "paris-f1", e: "🥐", n: "Croissant and pain au chocolat", d: "Flaky, buttery pastries from a neighbourhood boulangerie, ideally still warm.", w: "Boulangeries" },
      { slot: "paris-f2", e: "🥖", n: "Baguette and cheese", d: "A fresh baguette, a wedge of Brie or Comté and a picnic by the river.", w: "Fromageries" },
      { slot: "paris-f3", e: "🥩", n: "Steak frites", d: "A bistro staple of pan-seared steak with crisp fries and pepper or béarnaise sauce.", w: "Bistros" },
      { slot: "paris-f4", e: "🥞", n: "Crêpes", d: "Thin pancakes with sweet fillings, or savoury buckwheat galettes with ham, egg and cheese.", w: "Crêperies" }
    ],
    culture: {
      intro: "A small bit of politeness changes everything in Paris.",
      dos: ["Say “Bonjour” when you enter a shop, café or restaurant, and “Merci, au revoir” as you leave.", "Dress neat and casual; Parisians skew smart.", "Keep your bag zipped and in front of you on the metro and at landmarks."],
      skips: ["Starting a conversation in English without a greeting first.", "Expecting a large tip; small change is enough.", "Rushing a meal. A table is yours for the evening."],
      phrases: [{ p: "Bonjour", m: "Hello" }, { p: "Merci", m: "Thank you" }, { p: "S'il vous plaît", m: "Please" }, { p: "Excusez-moi", m: "Excuse me" }]
    }
  },
  bali: {
    tagline: "Temples, terraces and surf, with calm only an hour from the coast.", stay: "5 – 8 days", lang: "Indonesian and Balinese (English in tourist areas)", money: "Indonesian rupiah", plug: "Type C, F", tip: "Not required; 5 – 10% is appreciated for good service.",
    places: [
      { slot: "bali-p1", e: "🌾", n: "Tegallalang rice terraces", t: "Half day", d: "Stepped paddies carved into the hillside north of Ubud. Go early for soft light and quieter paths.", photo: "photo-1559628233-eb1b1a45564b" },
      { slot: "bali-p2", e: "🛕", n: "Tanah Lot", t: "Sunset", d: "A temple on a rock offshore, best at sunset when the tide covers its base. Dress respectfully." },
      { slot: "bali-p3", e: "🌊", n: "Uluwatu Temple", t: "Late afternoon", d: "A clifftop temple above the Indian Ocean with a traditional kecak dance at dusk. Keep your belongings secure; the monkeys are clever." },
      { slot: "bali-p4", e: "🌴", n: "Ubud and the Sacred Monkey Forest", t: "Full day", d: "Art studios, yoga cafés and a jungle sanctuary with temples and old trees." }
    ],
    foods: [
      { slot: "bali-f1", e: "🍳", n: "Nasi goreng", d: "Fried rice with sweet soy, egg and crackers. The reliable favourite at any time of day.", w: "Warungs" },
      { slot: "bali-f2", e: "🍢", n: "Sate lilit", d: "Minced fish or chicken with coconut and spices, wrapped around lemongrass sticks and grilled.", w: "Night markets" },
      { slot: "bali-f3", e: "🍖", n: "Babi guling", d: "Spit-roasted suckling pig with crispy skin and spiced rice, a Balinese celebration dish.", w: "Specialist warungs" },
      { slot: "bali-f4", e: "🍛", n: "Nasi campur", d: "A plate of rice with several small portions of meat, vegetables and sambal.", w: "Local warungs" }
    ],
    culture: {
      intro: "Balinese Hinduism shapes daily life. Offerings and ceremonies are everywhere.",
      dos: ["Wear a sarong and sash at temples (often available to borrow or rent).", "Use your right hand for giving and receiving.", "Step around the small daily offerings on the ground."],
      skips: ["Touching someone's head, which is considered sacred.", "Climbing on temple structures or posing in sacred spaces.", "Planning travel for Nyepi, the Day of Silence, when the whole island stops (check the date each year)."],
      phrases: [{ p: "Om swastiastu", m: "Hello (Balinese greeting)" }, { p: "Terima kasih", m: "Thank you" }, { p: "Selamat pagi", m: "Good morning" }, { p: "Berapa harganya?", m: "How much is it?" }]
    }
  },
  rome: {
    tagline: "Two thousand years of history and a perfect plate of pasta around every corner.", stay: "4 – 6 days", lang: "Italian (English in tourist areas)", money: "Euro", plug: "Type C, F, L", tip: "A cover charge (coperto) is common; extra tips are optional.",
    places: [
      { slot: "rome-p1", e: "🏛️", n: "Colosseum and Roman Forum", t: "Half day", d: "Walk through the arena and the ruins of the ancient city. Book timed tickets and bring water." },
      { slot: "rome-p2", e: "⛪", n: "Vatican Museums and St. Peter's", t: "Full day", d: "The Sistine Chapel and the largest church in the world. Covered shoulders and knees are required.", photo: "photo-1682000184198-3a258c4a0065" },
      { slot: "rome-p3", e: "⛲", n: "Trevi Fountain and the Pantheon", t: "2 – 3 hours", d: "Two of the city's best-loved sights within walking distance. Visit early or late to see them at their best." },
      { slot: "rome-p4", e: "🍷", n: "Trastevere", t: "Evening", d: "Cobbled lanes, ivy-covered houses and small trattorias, ideal for a long dinner." }
    ],
    foods: [
      { slot: "rome-f1", e: "🍝", n: "Carbonara", d: "Pasta with egg, pecorino, guanciale and black pepper. No cream, as the Romans insist.", w: "Trattorias" },
      { slot: "rome-f2", e: "🧀", n: "Cacio e pepe", d: "Just pecorino Romano, black pepper and pasta water, turned into a creamy sauce.", w: "Trattorias" },
      { slot: "rome-f3", e: "🍘", n: "Supplì", d: "Fried rice croquettes with melted mozzarella in the centre. A classic street snack.", w: "Friggitorie" },
      { slot: "rome-f4", e: "🍨", n: "Gelato", d: "Choose shops with natural colours and covered tubs rather than piled-up neon mounds.", w: "Gelaterie" }
    ],
    culture: {
      intro: "Meals are long and conversations are loud and warm.",
      dos: ["Cover shoulders and knees for churches and the Vatican.", "Order coffee standing at the bar; it is cheaper than sitting.", "Greet with “Buongiorno” and say “Grazie” often."],
      skips: ["Ordering a cappuccino after a meal (locals keep it for breakfast).", "Sitting on monuments or wading in fountains; fines apply.", "Expecting dinner before 7:30 pm."],
      phrases: [{ p: "Buongiorno", m: "Good morning" }, { p: "Grazie", m: "Thank you" }, { p: "Per favore", m: "Please" }, { p: "Il conto, per favore", m: "The bill, please" }]
    }
  },
  newyork: {
    tagline: "Eight million stories and every one of them walks past you.", stay: "4 – 7 days", lang: "English (and everything else)", money: "US dollar", plug: "Type A, B (120 V)", tip: "Tip 18 – 20% in restaurants; service is not included.",
    places: [
      { slot: "newyork-p1", e: "🌃", n: "Top of the Rock and the skyline", t: "Sunset", d: "Views of Central Park and the Empire State Building. Book a sunset slot to watch the city light up.", photo: "photo-1534477675274-cd511de4be22" },
      { slot: "newyork-p2", e: "🌳", n: "Central Park", t: "Half day", d: "Winding paths, Bow Bridge and big open lawns in the middle of Manhattan. Walk or rent a bike." },
      { slot: "newyork-p3", e: "🌉", n: "Brooklyn Bridge and DUMBO", t: "Half day", d: "Cross the bridge on foot, then continue to cobbled streets beneath it with skyline views." },
      { slot: "newyork-p4", e: "🗽", n: "Statue of Liberty by ferry", t: "Half day", d: "A ferry ride past the harbour to Lady Liberty and Ellis Island. Book ahead for crown access." }
    ],
    foods: [
      { slot: "newyork-f1", e: "🍕", n: "New York slice", d: "Thin, foldable pizza with a crisp edge, eaten on the go from a corner shop.", w: "Pizzerias" },
      { slot: "newyork-f2", e: "🥯", n: "Bagel with lox", d: "A chewy bagel with cream cheese, smoked salmon, onion and capers.", w: "Bagel shops" },
      { slot: "newyork-f3", e: "🥪", n: "Pastrami on rye", d: "Thick-cut, peppery, hand-sliced pastrami piled on rye with mustard.", w: "Delis" },
      { slot: "newyork-f4", e: "🍰", n: "New York cheesecake", d: "Dense, creamy and lightly tangy, served plain or with strawberries.", w: "Diners and bakeries" }
    ],
    culture: {
      intro: "New York moves fast but runs on small courtesies. Directness is a compliment.",
      dos: ["Tip taxi drivers, bartenders and restaurant staff; it is part of their pay.", "Stand to the side on pavements and stairs if you need to stop.", "Let people off the subway before you board."],
      skips: ["Walking slowly in the middle of a crowded pavement.", "Blocking subway doors or stairs.", "Forgetting that the price on the menu or shelf does not include sales tax."],
      phrases: [{ p: "Bodega", m: "Corner store" }, { p: "Uptown / Downtown", m: "North / south in Manhattan" }, { p: "The city", m: "Manhattan, as locals say it" }, { p: "Slice", m: "A single piece of pizza" }]
    }
  }
};
