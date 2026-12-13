/* Travel guides for the Home showcase destinations: places, food and culture.
   Written as general, stable guidance (customs, dishes, landmarks). Opening hours, prices and entry rules change, so the page
   tells visitors to check official sources. To add a guide, copy one block and use the destination's `id` from destinations.js.
   Every place/food has a `slot` for your own checked photo (see PHOTOS.md). `photo` is an optional Unsplash id used until you add one;
   without either, the card shows its emoji on the destination colour. No people in any photo, please. */
window.GUIDES = {
  maldives: {
    banner: "https://images.pexels.com/photos/30037452/pexels-photo-30037452.jpeg",
    tagline: "Where the water does most of the talking.", stay: "5 – 7 days", lang: "Dhivehi (English widely spoken)", money: "Maldivian rufiyaa (USD accepted at resorts)", plug: "Type D, G", tip: "Service charge is usually included at resorts; extra tips are appreciated.",
    places: [
      { slot: "maldives-p1", e: "🏝️", n: "Overwater villa and house reef", t: "Resort stay", d: "Wake up over the lagoon and snorkel straight off the deck. The house reef is often the best bit of the trip.", photo: "photo-1470214203634-e436a8848e23" },
      { slot: "maldives-p2", e: "🐠", n: "Manta and whale shark snorkelling", t: "Half day", d: "Boat trips to feeding sites such as Hanifaru Bay in the southwest-monsoon months, with strict rules to protect the animals.", photo: "https://images.pexels.com/photos/7001492/pexels-photo-7001492.jpeg" },
      { slot: "maldives-p3", e: "⛵", n: "Sandbank picnic and sunset cruise", t: "Evening", d: "A dhoni boat to a bare sandbank at golden hour, sometimes with dolphins alongside.", photo: "https://images.pexels.com/photos/31417393/pexels-photo-31417393.jpeg" },
      { slot: "maldives-p4", e: "🕌", n: "Malé and the Old Friday Mosque", t: "Half day", d: "A compact capital of fish markets, coral-stone mosques and narrow streets. Dress modestly and visit outside prayer times.", photo: "https://images.pexels.com/photos/17596995/pexels-photo-17596995.jpeg" }
    ],
    foods: [
      { slot: "maldives-f1", e: "🐟", n: "Garudhiya", d: "A clear tuna broth served with rice, lime, chilli and onion. The everyday dish of the islands.", w: "Local cafés", photo: "https://images.pexels.com/photos/5695580/pexels-photo-5695580.jpeg" },
      { slot: "maldives-f2", e: "🥥", n: "Mas huni", d: "Shredded smoked tuna with coconut, onion and chilli, eaten at breakfast with warm roshi flatbread.", w: "Breakfast", photo: "https://images.pexels.com/photos/12737800/pexels-photo-12737800.jpeg" },
      { slot: "maldives-f3", e: "🔥", n: "Fihunu mas", d: "Tuna rubbed with chilli and grilled over coals until smoky and spicy.", w: "Beach grills", photo: "https://images.pexels.com/photos/39022486/pexels-photo-39022486.jpeg" },
      { slot: "maldives-f4", e: "🥟", n: "Hedhikaa (short eats)", d: "Tea-time snacks such as gulha fish balls and bajiya pastries. Cheap and addictive.", w: "Tea shops", photo: "https://images.pexels.com/photos/14477873/pexels-photo-14477873.jpeg" }
    ],
    culture: {
      intro: "The Maldives is a Muslim country. Resorts are relaxed, but local islands follow local customs.",
      dos: ["Cover shoulders and knees on local islands and in Malé.", "Remove shoes before entering a mosque or someone's home.", "Ask before photographing local people."],
      skips: ["Bringing alcohol to local islands (it is only served at resorts).", "Wearing a bikini off resort islands, except on designated tourist beaches.", "Touching or collecting coral, shells or sea life."],
      phrases: [{ p: "Assalaamu alaikum", m: "Hello" }, { p: "Shukuriyaa", m: "Thank you" }, { p: "Aan / Noon", m: "Yes / No" }, { p: "Kihineh?", m: "How are you?" }]
    }
  },
  tokyo: {
    banner: "https://images.pexels.com/photos/29185658/pexels-photo-29185658.jpeg",
    tagline: "Ancient shrines, perfect trains and the best bowl of noodles you will ever have.", stay: "5 – 7 days", lang: "Japanese (signs often in English)", money: "Japanese yen (cash still common)", plug: "Type A, B", tip: "Tipping is not expected and can cause confusion.",
    places: [
      { slot: "tokyo-p1", e: "⛩️", n: "Senso-ji and Asakusa", t: "Half day", d: "Tokyo's oldest temple, reached through the Kaminarimon gate and a lane of snack and craft stalls. Go early or after dark for calmer visits.", photo: "https://images.pexels.com/photos/18939863/pexels-photo-18939863.jpeg" },
      { slot: "tokyo-p2", e: "🌲", n: "Meiji Jingu", t: "2 hours", d: "A quiet forest shrine in the middle of the city. The gravel approach under giant torii gates feels a world away from Shibuya.", photo: "https://images.pexels.com/photos/23385626/pexels-photo-23385626.jpeg" },
      { slot: "tokyo-p3", e: "🦐", n: "Tsukiji Outer Market", t: "Morning", d: "Grilled seafood, tamagoyaki omelette and knife shops. Arrive hungry and before the lunch rush.", photo: "https://images.pexels.com/photos/31569911/pexels-photo-31569911.jpeg" },
      { slot: "tokyo-p4", e: "🌆", n: "Shibuya Sky and the crossing", t: "Sunset", d: "An open-air rooftop for sweeping skyline views at golden hour, with Mount Fuji visible on clear days.", photo: "https://images.pexels.com/photos/30978564/pexels-photo-30978564.jpeg" }
    ],
    foods: [
      { slot: "tokyo-f1", e: "🍜", n: "Ramen", d: "Rich pork tonkotsu, soy shoyu or salty shio broth with springy noodles. Slurping is polite.", w: "Ramen shops", photo: "photo-1569718212165-3a8278d5f624" },
      { slot: "tokyo-f2", e: "🍣", n: "Sushi", d: "From conveyor-belt counters to quiet omakase bars. Eat nigiri in one bite, with your fingers if you like.", w: "Sushi counters", photo: "https://images.pexels.com/photos/28992198/pexels-photo-28992198.jpeg" },
      { slot: "tokyo-f3", e: "🍤", n: "Tempura", d: "Seafood and vegetables in a feather-light batter, fried to order and served with salt or dipping sauce.", w: "Tempura restaurants", photo: "https://images.pexels.com/photos/3622477/pexels-photo-3622477.jpeg" },
      { slot: "tokyo-f4", e: "🍢", n: "Yakitori", d: "Skewers of chicken grilled over charcoal, best with a cold drink in a smoky izakaya.", w: "Izakaya", photo: "https://images.pexels.com/photos/34447950/pexels-photo-34447950.jpeg" }
    ],
    culture: {
      intro: "Tokyo runs on quiet courtesy. Small gestures go a long way.",
      dos: ["Take shoes off where you see a step up, a shoe rack or slippers.", "Keep your voice and phone down on trains.", "Carry some cash and a small bag for your rubbish; public bins are rare."],
      skips: ["Tipping at restaurants or taxis.", "Eating while walking in busy streets.", "Showing tattoos at some onsen (check each venue's rules first)."],
      phrases: [{ p: "Konnichiwa", m: "Hello" }, { p: "Arigatou gozaimasu", m: "Thank you" }, { p: "Sumimasen", m: "Excuse me / sorry" }, { p: "Oishii", m: "Delicious" }]
    }
  },
  switzerland: {
    banner: "https://images.pexels.com/photos/37500088/pexels-photo-37500088.jpeg",
    tagline: "Mountains, lakes and trains that arrive to the minute.", stay: "6 – 9 days", lang: "German, French, Italian and Romansh", money: "Swiss franc (CHF)", plug: "Type J (Type C also fits)", tip: "Service is included; rounding up is polite.",
    places: [
      { slot: "switzerland-p1", e: "🏔️", n: "Zermatt and the Matterhorn", t: "2 days", d: "A car-free village under the most famous peak in the Alps. Take the Gornergrat railway for reflections in the mountain lakes on calm mornings.", photo: "photo-1533156202583-53a31d245207" },
      { slot: "switzerland-p2", e: "🌉", n: "Lucerne and Chapel Bridge", t: "1 day", d: "A medieval wooden bridge, a lakefront old town and day trips by boat or cogwheel train to Mount Pilatus.", photo: "https://images.pexels.com/photos/20505464/pexels-photo-20505464.jpeg" },
      { slot: "switzerland-p3", e: "🚂", n: "Jungfraujoch from Interlaken", t: "Full day", d: "The high-altitude railway to the Top of Europe, passing glaciers and alpine meadows on the way.", photo: "https://images.pexels.com/photos/35116899/pexels-photo-35116899.jpeg" },
      { slot: "switzerland-p4", e: "💧", n: "Lauterbrunnen Valley", t: "Half day", d: "A U-shaped valley with dozens of waterfalls pouring from sheer cliffs. Easy walks along the valley floor.", photo: "https://images.pexels.com/photos/31322251/pexels-photo-31322251.jpeg" }
    ],
    foods: [
      { slot: "switzerland-f1", e: "🧀", n: "Cheese fondue", d: "Melted Gruyère and Vacherin with white wine, scooped up with bread cubes. A winter classic.", w: "Mountain restaurants", photo: "https://images.pexels.com/photos/12664810/pexels-photo-12664810.jpeg" },
      { slot: "switzerland-f2", e: "🥔", n: "Raclette", d: "Melted cheese scraped over boiled potatoes, pickles and cured meats.", w: "Alpine huts", photo: "https://images.pexels.com/photos/33042510/pexels-photo-33042510.jpeg" },
      { slot: "switzerland-f3", e: "🍳", n: "Rösti", d: "Crispy grated potato cake, served plain or topped with egg, bacon or cheese.", w: "Cafés", photo: "https://images.pexels.com/photos/24870672/pexels-photo-24870672.jpeg" },
      { slot: "switzerland-f4", e: "🍫", n: "Swiss chocolate", d: "Milk and dark bars, truffles and hot chocolate from small chocolatiers.", w: "Chocolatiers", photo: "https://images.pexels.com/photos/38441752/pexels-photo-38441752.jpeg" }
    ],
    culture: {
      intro: "Switzerland values punctuality, quiet and tidy public spaces.",
      dos: ["Greet staff and neighbours with a hello when you enter shops or lifts.", "Be on time. Trains and appointments run to the minute.", "Sort your rubbish and recycling carefully."],
      skips: ["Loud noise or washing laundry late at night and on Sundays in residential areas.", "Leaving big tips; rounding up is enough.", "Assuming one language: it changes between regions."],
      phrases: [{ p: "Grüezi / Bonjour / Buongiorno", m: "Hello (German / French / Italian)" }, { p: "Danke / Merci / Grazie", m: "Thank you" }, { p: "Entschuldigung", m: "Excuse me" }, { p: "Prost / Santé", m: "Cheers" }]
    }
  },
  santorini: {
    banner: "https://images.pexels.com/photos/18774901/pexels-photo-18774901.jpeg",
    tagline: "White cliffs, blue domes and sunsets worth planning your day around.", stay: "3 – 5 days", lang: "Greek (English widely spoken)", money: "Euro", plug: "Type C, F", tip: "5 – 10% is common if service is not included.",
    places: [
      { slot: "santorini-p1", e: "🌅", n: "Oia at sunset", t: "Evening", d: "The village at the northern tip of the island, famous for sunsets over the caldera. Arrive early for a good view.", photo: "https://images.pexels.com/photos/40422467/pexels-photo-40422467.jpeg" },
      { slot: "santorini-p2", e: "🥾", n: "Fira to Oia caldera walk", t: "3 – 4 hours", d: "A cliff-edge trail linking villages with views over the volcanic crater. Start early and bring water and a hat.", photo: "https://images.pexels.com/photos/34822460/pexels-photo-34822460.jpeg" },
      { slot: "santorini-p3", e: "🏖️", n: "Red Beach and Akrotiri", t: "Half day", d: "Red volcanic cliffs beside a Bronze Age town preserved under ash. Check current access to the beach before you go.", photo: "https://images.pexels.com/photos/15238390/pexels-photo-15238390.jpeg" },
      { slot: "santorini-p4", e: "🐟", n: "Amoudi Bay", t: "Evening", d: "A small harbour below Oia where tavernas serve the day's catch next to the water.", photo: "https://images.pexels.com/photos/15238359/pexels-photo-15238359.jpeg" }
    ],
    foods: [
      { slot: "santorini-f1", e: "🫘", n: "Fava", d: "A silky purée of yellow split peas, drizzled with olive oil and capers. A local speciality.", w: "Tavernas", photo: "https://images.pexels.com/photos/16599820/pexels-photo-16599820.jpeg" },
      { slot: "santorini-f2", e: "🍅", n: "Tomatokeftedes", d: "Fritters made with the island's small sweet tomatoes, herbs and onion.", w: "Tavernas", photo: "https://images.pexels.com/photos/6911885/pexels-photo-6911885.jpeg" },
      { slot: "santorini-f3", e: "🐙", n: "Grilled octopus", d: "Charred, tender and served with lemon and olive oil, best by the sea.", w: "Harbour tavernas", photo: "https://images.pexels.com/photos/39022473/pexels-photo-39022473.jpeg" },
      { slot: "santorini-f4", e: "🍷", n: "Assyrtiko wine", d: "A crisp, mineral white grown in volcanic soil and trained in low basket-shaped vines.", w: "Wineries", photo: "https://images.pexels.com/photos/3761182/pexels-photo-3761182.jpeg" }
    ],
    culture: {
      intro: "Greek hospitality is relaxed and generous. Dinner is late and unhurried.",
      dos: ["Cover shoulders and knees when you enter a church.", "Say hello first. A friendly greeting opens doors.", "Dine late and take your time; the bill arrives when you ask for it."],
      skips: ["Flushing toilet paper where a bin is provided (older plumbing).", "Trespassing on private terraces for photos.", "Assuming shops are open all afternoon in the quiet season."],
      phrases: [{ p: "Yassou", m: "Hello" }, { p: "Efharisto", m: "Thank you" }, { p: "Parakalo", m: "Please / you're welcome" }, { p: "Kalimera", m: "Good morning" }]
    }
  },
  paris: {
    banner: "https://images.pexels.com/photos/11783046/pexels-photo-11783046.jpeg",
    tagline: "A city to be walked slowly, one café at a time.", stay: "4 – 6 days", lang: "French (English in tourist areas)", money: "Euro", plug: "Type C, E", tip: "Service is included; leaving small change is a courtesy.",
    places: [
      { slot: "paris-p1", e: "🗼", n: "Eiffel Tower", t: "2 – 3 hours", d: "Best from the Trocadéro at golden hour, or climb for views over the whole city. Book timed tickets ahead.", photo: "photo-1438955138287-0c090d2290d5" },
      { slot: "paris-p2", e: "🖼️", n: "The Louvre", t: "Half day", d: "Pick a few galleries rather than trying to see it all. Enter early and plan your route.", photo: "https://images.pexels.com/photos/31757397/pexels-photo-31757397.jpeg" },
      { slot: "paris-p3", e: "🎨", n: "Montmartre and Sacré-Cœur", t: "Half day", d: "Hilltop streets, vineyards and the white basilica with views over the rooftops.", photo: "https://images.pexels.com/photos/13799688/pexels-photo-13799688.jpeg" },
      { slot: "paris-p4", e: "🌉", n: "The Seine and Île de la Cité", t: "2 hours", d: "Walk the riverside quays past the bookstalls to the old heart of Paris and its cathedral.", photo: "https://images.pexels.com/photos/11360311/pexels-photo-11360311.jpeg" }
    ],
    foods: [
      { slot: "paris-f1", e: "🥐", n: "Croissant and pain au chocolat", d: "Flaky, buttery pastries from a neighbourhood boulangerie, ideally still warm.", w: "Boulangeries", photo: "https://images.pexels.com/photos/15737808/pexels-photo-15737808.jpeg" },
      { slot: "paris-f2", e: "🥖", n: "Baguette and cheese", d: "A fresh baguette, a wedge of Brie or Comté and a picnic by the river.", w: "Fromageries", photo: "https://images.pexels.com/photos/31133383/pexels-photo-31133383.jpeg" },
      { slot: "paris-f3", e: "🥩", n: "Steak frites", d: "A bistro staple of pan-seared steak with crisp fries and pepper or béarnaise sauce.", w: "Bistros", photo: "https://images.pexels.com/photos/33389162/pexels-photo-33389162.jpeg" },
      { slot: "paris-f4", e: "🥞", n: "Crêpes", d: "Thin pancakes with sweet fillings, or savoury buckwheat galettes with ham, egg and cheese.", w: "Crêperies", photo: "https://images.pexels.com/photos/11653564/pexels-photo-11653564.jpeg" }
    ],
    culture: {
      intro: "A small bit of politeness changes everything in Paris.",
      dos: ["Say “Bonjour” when you enter a shop, café or restaurant, and “Merci, au revoir” as you leave.", "Dress neat and casual; Parisians skew smart.", "Keep your bag zipped and in front of you on the metro and at landmarks."],
      skips: ["Starting a conversation in English without a greeting first.", "Expecting a large tip; small change is enough.", "Rushing a meal. A table is yours for the evening."],
      phrases: [{ p: "Bonjour", m: "Hello" }, { p: "Merci", m: "Thank you" }, { p: "S'il vous plaît", m: "Please" }, { p: "Excusez-moi", m: "Excuse me" }]
    }
  },
  bali: {
    banner: "https://images.pexels.com/photos/34690741/pexels-photo-34690741.jpeg",
    tagline: "Temples, terraces and surf, with calm only an hour from the coast.", stay: "5 – 8 days", lang: "Indonesian and Balinese (English in tourist areas)", money: "Indonesian rupiah", plug: "Type C, F", tip: "Not required; 5 – 10% is appreciated for good service.",
    places: [
      { slot: "bali-p1", e: "🌾", n: "Tegallalang rice terraces", t: "Half day", d: "Stepped paddies carved into the hillside north of Ubud. Go early for soft light and quieter paths.", photo: "photo-1559628233-eb1b1a45564b" },
      { slot: "bali-p2", e: "🛕", n: "Tanah Lot", t: "Sunset", d: "A temple on a rock offshore, best at sunset when the tide covers its base. Dress respectfully.", photo: "https://images.pexels.com/photos/34791614/pexels-photo-34791614.jpeg" },
      { slot: "bali-p3", e: "🌊", n: "Uluwatu Temple", t: "Late afternoon", d: "A clifftop temple above the Indian Ocean with a traditional kecak dance at dusk. Keep your belongings secure; the monkeys are clever.", photo: "https://images.pexels.com/photos/18609121/pexels-photo-18609121.jpeg" },
      { slot: "bali-p4", e: "🌴", n: "Ubud and the Sacred Monkey Forest", t: "Full day", d: "Art studios, yoga cafés and a jungle sanctuary with temples and old trees.", photo: "https://images.pexels.com/photos/36817720/pexels-photo-36817720.jpeg" }
    ],
    foods: [
      { slot: "bali-f1", e: "🍳", n: "Nasi goreng", d: "Fried rice with sweet soy, egg and crackers. The reliable favourite at any time of day.", w: "Warungs", photo: "https://images.pexels.com/photos/37171028/pexels-photo-37171028.jpeg" },
      { slot: "bali-f2", e: "🍢", n: "Sate lilit", d: "Minced fish or chicken with coconut and spices, wrapped around lemongrass sticks and grilled.", w: "Night markets", photo: "https://images.pexels.com/photos/37211519/pexels-photo-37211519.jpeg" },
      { slot: "bali-f3", e: "🍖", n: "Babi guling", d: "Spit-roasted suckling pig with crispy skin and spiced rice, a Balinese celebration dish.", w: "Specialist warungs", photo: "https://images.pexels.com/photos/8408377/pexels-photo-8408377.jpeg" },
      { slot: "bali-f4", e: "🍛", n: "Nasi campur", d: "A plate of rice with several small portions of meat, vegetables and sambal.", w: "Local warungs", photo: "https://images.pexels.com/photos/36892229/pexels-photo-36892229.jpeg" }
    ],
    culture: {
      intro: "Balinese Hinduism shapes daily life. Offerings and ceremonies are everywhere.",
      dos: ["Wear a sarong and sash at temples (often available to borrow or rent).", "Use your right hand for giving and receiving.", "Step around the small daily offerings on the ground."],
      skips: ["Touching someone's head, which is considered sacred.", "Climbing on temple structures or posing in sacred spaces.", "Planning travel for Nyepi, the Day of Silence, when the whole island stops (check the date each year)."],
      phrases: [{ p: "Om swastiastu", m: "Hello (Balinese greeting)" }, { p: "Terima kasih", m: "Thank you" }, { p: "Selamat pagi", m: "Good morning" }, { p: "Berapa harganya?", m: "How much is it?" }]
    }
  },
  rome: {
    banner: "https://images.pexels.com/photos/38876726/pexels-photo-38876726.jpeg",
    tagline: "Two thousand years of history and a perfect plate of pasta around every corner.", stay: "4 – 6 days", lang: "Italian (English in tourist areas)", money: "Euro", plug: "Type C, F, L", tip: "A cover charge (coperto) is common; extra tips are optional.",
    places: [
      { slot: "rome-p1", e: "🏛️", n: "Colosseum and Roman Forum", t: "Half day", d: "Walk through the arena and the ruins of the ancient city. Book timed tickets and bring water.", photo: "https://images.pexels.com/photos/1701595/pexels-photo-1701595.jpeg" },
      { slot: "rome-p2", e: "⛪", n: "Vatican Museums and St. Peter's", t: "Full day", d: "The Sistine Chapel and the largest church in the world. Covered shoulders and knees are required.", photo: "photo-1682000184198-3a258c4a0065" },
      { slot: "rome-p3", e: "⛲", n: "Trevi Fountain and the Pantheon", t: "2 – 3 hours", d: "Two of the city's best-loved sights within walking distance. Visit early or late to see them at their best.", photo: "https://images.pexels.com/photos/5610601/pexels-photo-5610601.jpeg" },
      { slot: "rome-p4", e: "🍷", n: "Trastevere", t: "Evening", d: "Cobbled lanes, ivy-covered houses and small trattorias, ideal for a long dinner.", photo: "https://images.pexels.com/photos/36595952/pexels-photo-36595952.jpeg" }
    ],
    foods: [
      { slot: "rome-f1", e: "🍝", n: "Carbonara", d: "Pasta with egg, pecorino, guanciale and black pepper. No cream, as the Romans insist.", w: "Trattorias", photo: "https://images.pexels.com/photos/12116165/pexels-photo-12116165.jpeg" },
      { slot: "rome-f2", e: "🧀", n: "Cacio e pepe", d: "Just pecorino Romano, black pepper and pasta water, turned into a creamy sauce.", w: "Trattorias", photo: "https://images.pexels.com/photos/2773940/pexels-photo-2773940.jpeg" },
      { slot: "rome-f3", e: "🍘", n: "Supplì", d: "Fried rice croquettes with melted mozzarella in the centre. A classic street snack.", w: "Friggitorie", photo: "https://images.pexels.com/photos/29286763/pexels-photo-29286763.jpeg" },
      { slot: "rome-f4", e: "🍨", n: "Gelato", d: "Choose shops with natural colours and covered tubs rather than piled-up neon mounds.", w: "Gelaterie", photo: "https://images.pexels.com/photos/5061192/pexels-photo-5061192.jpeg" }
    ],
    culture: {
      intro: "Meals are long and conversations are loud and warm.",
      dos: ["Cover shoulders and knees for churches and the Vatican.", "Order coffee standing at the bar; it is cheaper than sitting.", "Greet with “Buongiorno” and say “Grazie” often."],
      skips: ["Ordering a cappuccino after a meal (locals keep it for breakfast).", "Sitting on monuments or wading in fountains; fines apply.", "Expecting dinner before 7:30 pm."],
      phrases: [{ p: "Buongiorno", m: "Good morning" }, { p: "Grazie", m: "Thank you" }, { p: "Per favore", m: "Please" }, { p: "Il conto, per favore", m: "The bill, please" }]
    }
  },
  newyork: {
    banner: "https://images.pexels.com/photos/35836349/pexels-photo-35836349.jpeg",
    tagline: "Eight million stories and every one of them walks past you.", stay: "4 – 7 days", lang: "English (and everything else)", money: "US dollar", plug: "Type A, B (120 V)", tip: "Tip 18 – 20% in restaurants; service is not included.",
    places: [
      { slot: "newyork-p1", e: "🌃", n: "Top of the Rock and the skyline", t: "Sunset", d: "Views of Central Park and the Empire State Building. Book a sunset slot to watch the city light up.", photo: "photo-1534477675274-cd511de4be22" },
      { slot: "newyork-p2", e: "🌳", n: "Central Park", t: "Half day", d: "Winding paths, Bow Bridge and big open lawns in the middle of Manhattan. Walk or rent a bike.", photo: "https://images.pexels.com/photos/30362654/pexels-photo-30362654.jpeg" },
      { slot: "newyork-p3", e: "🌉", n: "Brooklyn Bridge and DUMBO", t: "Half day", d: "Cross the bridge on foot, then continue to cobbled streets beneath it with skyline views.", photo: "https://images.pexels.com/photos/30275917/pexels-photo-30275917.jpeg" },
      { slot: "newyork-p4", e: "🗽", n: "Statue of Liberty by ferry", t: "Half day", d: "A ferry ride past the harbour to Lady Liberty and Ellis Island. Book ahead for crown access.", photo: "https://images.pexels.com/photos/35300881/pexels-photo-35300881.jpeg" }
    ],
    foods: [
      { slot: "newyork-f1", e: "🍕", n: "New York slice", d: "Thin, foldable pizza with a crisp edge, eaten on the go from a corner shop.", w: "Pizzerias", photo: "https://images.pexels.com/photos/36603262/pexels-photo-36603262.jpeg" },
      { slot: "newyork-f2", e: "🥯", n: "Bagel with lox", d: "A chewy bagel with cream cheese, smoked salmon, onion and capers.", w: "Bagel shops", photo: "https://images.pexels.com/photos/3957501/pexels-photo-3957501.jpeg" },
      { slot: "newyork-f3", e: "🥪", n: "Pastrami on rye", d: "Thick-cut, peppery, hand-sliced pastrami piled on rye with mustard.", w: "Delis", photo: "https://images.pexels.com/photos/40103780/pexels-photo-40103780.jpeg" },
      { slot: "newyork-f4", e: "🍰", n: "New York cheesecake", d: "Dense, creamy and lightly tangy, served plain or with strawberries.", w: "Diners and bakeries", photo: "https://images.pexels.com/photos/30793999/pexels-photo-30793999.jpeg" }
    ],
    culture: {
      intro: "New York moves fast but runs on small courtesies. Directness is a compliment.",
      dos: ["Tip taxi drivers, bartenders and restaurant staff; it is part of their pay.", "Stand to the side on pavements and stairs if you need to stop.", "Let people off the subway before you board."],
      skips: ["Walking slowly in the middle of a crowded pavement.", "Blocking subway doors or stairs.", "Forgetting that the price on the menu or shelf does not include sales tax."],
      phrases: [{ p: "Bodega", m: "Corner store" }, { p: "Uptown / Downtown", m: "North / south in Manhattan" }, { p: "The city", m: "Manhattan, as locals say it" }, { p: "Slice", m: "A single piece of pizza" }]
    }
  },
  seoul: {
    tagline: "Palaces by day, neon and street food by night.", stay: "4 – 6 days", lang: "Korean (English signs on transit)", money: "South Korean won (KRW)", plug: "Type C, F", tip: "Tipping is not expected.",
    places: [
      { slot: "seoul-p1", e: "🏯", n: "Gyeongbokgung Palace", t: "Half day", d: "The grandest of the Joseon palaces, with wide courtyards and mountains behind. Check the weekly closing day before you go." },
      { slot: "seoul-p2", e: "🏘️", n: "Bukchon Hanok Village", t: "2 hours", d: "Lanes of tiled-roof traditional houses on a hillside. People live here, so keep voices low." },
      { slot: "seoul-p3", e: "🗼", n: "N Seoul Tower", t: "Evening", d: "Ride the cable car up Namsan for city lights in every direction." },
      { slot: "seoul-p4", e: "💧", n: "Cheonggyecheon Stream", t: "1 – 2 hours", d: "A restored stream running through downtown, pleasant for an evening walk." }
    ],
    foods: [
      { slot: "seoul-f1", e: "🥓", n: "Korean barbecue", d: "Pork belly or marinated beef grilled at your table, wrapped in lettuce with garlic and ssamjang.", w: "Barbecue houses" },
      { slot: "seoul-f2", e: "🍚", n: "Bibimbap", d: "Warm rice topped with vegetables, egg and gochujang. Mix it all before eating.", w: "Casual restaurants" },
      { slot: "seoul-f3", e: "🌶️", n: "Tteokbokki", d: "Chewy rice cakes in a sweet and spicy red sauce.", w: "Street stalls" },
      { slot: "seoul-f4", e: "🍗", n: "Korean fried chicken", d: "Twice-fried and very crisp, plain or glazed, often with beer.", w: "Chicken shops" }
    ],
    culture: {
      intro: "Respect for elders shapes everyday manners.",
      dos: ["Give and receive things with both hands, or support your right arm with your left.", "Take your shoes off in homes and some restaurants.", "Leave priority seats on the subway free."],
      skips: ["Tipping.", "Sticking chopsticks upright in rice.", "Talking loudly on public transport."],
      phrases: [{ p: "Annyeonghaseyo", m: "Hello" }, { p: "Gamsahamnida", m: "Thank you" }, { p: "Jeogiyo", m: "Excuse me (to call staff)" }, { p: "Masisseoyo", m: "Delicious" }]
    }
  },
  london: {
    tagline: "Royal parks, free museums and a pub on every corner.", stay: "4 – 6 days", lang: "English", money: "Pound sterling (GBP)", plug: "Type G", tip: "10 – 12.5% service is often added to restaurant bills; check before tipping.",
    places: [
      { slot: "london-p1", e: "🕰️", n: "Westminster and Big Ben", t: "2 – 3 hours", d: "The clock tower, Parliament and the Abbey, with the river alongside. Cross the bridge for the classic view." },
      { slot: "london-p2", e: "🌉", n: "Tower Bridge and the Tower of London", t: "Half day", d: "A thousand years of history next to the city's best-known bridge." },
      { slot: "london-p3", e: "🏛️", n: "British Museum", t: "Half day", d: "World history under one great glass roof. General entry is free; pick a few rooms." },
      { slot: "london-p4", e: "🌳", n: "Hyde Park and Kensington Gardens", t: "2 hours", d: "Wide lawns, a lake and tree-lined paths in the middle of the city." }
    ],
    foods: [
      { slot: "london-f1", e: "🐟", n: "Fish and chips", d: "Battered fish with thick chips, salt and vinegar.", w: "Chippies and pubs" },
      { slot: "london-f2", e: "🍖", n: "Sunday roast", d: "Roast meat, potatoes, Yorkshire pudding and gravy.", w: "Pubs" },
      { slot: "london-f3", e: "🍳", n: "Full English breakfast", d: "Eggs, bacon, sausage, beans, tomato and toast.", w: "Cafés" },
      { slot: "london-f4", e: "🫖", n: "Afternoon tea", d: "Tea with finger sandwiches, scones, clotted cream and cakes.", w: "Tea rooms" }
    ],
    culture: {
      intro: "Politeness, queues and understatement go a long way.",
      dos: ["Queue and wait your turn.", "Stand on the right on Underground escalators.", "Look right first when crossing; traffic drives on the left."],
      skips: ["Jumping the queue.", "Blocking the left side of escalators.", "Tipping at the bar for drinks."],
      phrases: [{ p: "You alright?", m: "Hello, how are you?" }, { p: "Cheers", m: "Thanks (or a toast)" }, { p: "Sorry", m: "Excuse me" }, { p: "The Tube", m: "The Underground" }]
    }
  },
  dubai: {
    tagline: "Desert, sea and a skyline that keeps climbing.", stay: "4 – 5 days", lang: "Arabic (English widely spoken)", money: "UAE dirham (AED)", plug: "Type G", tip: "10 – 15% is appreciated; check for a service charge.",
    places: [
      { slot: "dubai-p1", e: "🏙️", n: "Burj Khalifa and Dubai Fountain", t: "Evening", d: "Go up for sunset views, then watch the fountain show below. Book timed tickets." },
      { slot: "dubai-p2", e: "🏜️", n: "Desert dunes", t: "Half day", d: "A dune drive, sunset and dinner under the stars. Choose a licensed operator." },
      { slot: "dubai-p3", e: "🛶", n: "Al Fahidi and Dubai Creek", t: "Half day", d: "Wind-tower houses, then a wooden abra across the creek to the spice and gold souks." },
      { slot: "dubai-p4", e: "🌴", n: "Palm Jumeirah", t: "Half day", d: "The palm-shaped island, with beaches and a viewing deck over the fronds." }
    ],
    foods: [
      { slot: "dubai-f1", e: "🌯", n: "Shawarma", d: "Spit-roasted meat in flatbread with garlic sauce and pickles.", w: "Street counters" },
      { slot: "dubai-f2", e: "🍚", n: "Machboos", d: "Spiced rice with meat or fish and dried lime, a Gulf classic.", w: "Emirati restaurants" },
      { slot: "dubai-f3", e: "🧆", n: "Hummus and falafel", d: "Creamy chickpea dip and crisp fritters with warm bread.", w: "Cafés" },
      { slot: "dubai-f4", e: "🍯", n: "Luqaimat", d: "Small fried dumplings drizzled with date syrup.", w: "Sweet stalls" }
    ],
    culture: {
      intro: "Dubai is cosmopolitan but follows Muslim customs.",
      dos: ["Dress modestly in malls, old districts and mosques.", "Be discreet about eating and drinking in public during Ramadan daytime.", "Use your right hand for greetings and food."],
      skips: ["Public displays of affection.", "Photographing people without permission.", "Drinking alcohol outside licensed places."],
      phrases: [{ p: "As-salamu alaykum", m: "Hello" }, { p: "Shukran", m: "Thank you" }, { p: "Min fadlak", m: "Please" }, { p: "Yalla", m: "Let's go" }]
    }
  },
  sydney: {
    tagline: "Harbour mornings, beach afternoons.", stay: "5 – 7 days", lang: "English", money: "Australian dollar (AUD)", plug: "Type I", tip: "Not expected; about 10% for great service.",
    places: [
      { slot: "sydney-p1", e: "🎭", n: "Sydney Opera House", t: "2 hours", d: "See the sails from Circular Quay, then take a tour inside." },
      { slot: "sydney-p2", e: "🌉", n: "Harbour Bridge", t: "Half day", d: "Walk across for free, or book the guided arch climb." },
      { slot: "sydney-p3", e: "🏖️", n: "Bondi to Coogee walk", t: "Half day", d: "A clifftop path linking beaches and ocean pools." },
      { slot: "sydney-p4", e: "⛰️", n: "Blue Mountains", t: "Full day", d: "Sandstone cliffs and eucalyptus valleys, including the Three Sisters." }
    ],
    foods: [
      { slot: "sydney-f1", e: "🥧", n: "Meat pie", d: "A hand-held pastry filled with minced beef and gravy.", w: "Bakeries" },
      { slot: "sydney-f2", e: "🥑", n: "Avocado toast and flat white", d: "The classic café breakfast with expertly made coffee.", w: "Cafés" },
      { slot: "sydney-f3", e: "🦪", n: "Sydney rock oysters", d: "Briny local oysters, best with just lemon.", w: "Seafood bars" },
      { slot: "sydney-f4", e: "🍰", n: "Lamington", d: "Sponge cake dipped in chocolate and rolled in coconut.", w: "Bakeries" }
    ],
    culture: {
      intro: "Easy-going and friendly, with a serious respect for sun and surf.",
      dos: ["Swim between the red and yellow flags.", "Wear sunscreen; the sun is strong even on cool days.", "Keep left on paths and escalators."],
      skips: ["Swimming at unpatrolled beaches.", "Taking shells or wildlife from protected areas.", "Drinking in alcohol-free zones."],
      phrases: [{ p: "G'day", m: "Hello" }, { p: "Ta", m: "Thanks" }, { p: "No worries", m: "You're welcome" }, { p: "Arvo", m: "Afternoon" }]
    }
  },
  singapore: {
    tagline: "A garden city where the best meals cost the least.", stay: "3 – 4 days", lang: "English, Mandarin, Malay, Tamil", money: "Singapore dollar (SGD)", plug: "Type G", tip: "Not expected; restaurants add a service charge.",
    places: [
      { slot: "singapore-p1", e: "🌳", n: "Gardens by the Bay", t: "Half day", d: "Supertrees and cooled glass domes. Stay for the evening light show." },
      { slot: "singapore-p2", e: "🏨", n: "Marina Bay", t: "Evening", d: "A waterfront loop past the Merlion and Marina Bay Sands." },
      { slot: "singapore-p3", e: "💧", n: "Jewel Changi Airport", t: "2 hours", d: "An indoor forest with a towering rain vortex, right at the airport." },
      { slot: "singapore-p4", e: "🏮", n: "Chinatown", t: "Half day", d: "Shophouses, temples and hawker food in a compact district." }
    ],
    foods: [
      { slot: "singapore-f1", e: "🍗", n: "Hainanese chicken rice", d: "Poached chicken with fragrant rice and chilli sauce.", w: "Hawker centres" },
      { slot: "singapore-f2", e: "🦀", n: "Chilli crab", d: "Crab in a thick, sweet and spicy tomato-egg sauce with fried buns.", w: "Seafood restaurants" },
      { slot: "singapore-f3", e: "🍜", n: "Laksa", d: "Noodles in a rich, spicy coconut broth.", w: "Hawker centres" },
      { slot: "singapore-f4", e: "🍞", n: "Kaya toast", d: "Toast with coconut jam and butter, with soft eggs and kopi.", w: "Kopitiams" }
    ],
    culture: {
      intro: "Clean, orderly and multicultural. Rules are enforced.",
      dos: ["Return your tray at hawker centres.", "A packet of tissues on a table means the seat is taken; find another.", "Queue on MRT platforms."],
      skips: ["Eating or drinking on the MRT.", "Littering; fines are real.", "Bringing chewing gum into the country."],
      phrases: [{ p: "Hello", m: "English is the common language" }, { p: "Xie xie", m: "Thank you (Mandarin)" }, { p: "Terima kasih", m: "Thank you (Malay)" }, { p: "Shiok", m: "Delicious, wonderful" }]
    }
  },
  hongkong: {
    tagline: "Skyscrapers below, green hills behind.", stay: "3 – 5 days", lang: "Cantonese, English and Mandarin", money: "Hong Kong dollar (HKD)", plug: "Type G", tip: "Restaurants often add 10%; small change is welcome.",
    places: [
      { slot: "hongkong-p1", e: "🚋", n: "Victoria Peak", t: "Half day", d: "Ride the Peak Tram for the famous harbour panorama." },
      { slot: "hongkong-p2", e: "⛴️", n: "Star Ferry and Victoria Harbour", t: "Evening", d: "A short, cheap crossing with the best view of the skyline." },
      { slot: "hongkong-p3", e: "🙏", n: "Tian Tan Buddha", t: "Full day", d: "A giant bronze Buddha on Lantau, reached by cable car." },
      { slot: "hongkong-p4", e: "🏮", n: "Temple Street Night Market", t: "Evening", d: "Stalls, claypot rice and fortune tellers in Kowloon." }
    ],
    foods: [
      { slot: "hongkong-f1", e: "🥟", n: "Dim sum", d: "Har gow, siu mai and buns with tea.", w: "Teahouses" },
      { slot: "hongkong-f2", e: "🍖", n: "Char siu", d: "Sweet, glossy roast pork over rice.", w: "Roast meat shops" },
      { slot: "hongkong-f3", e: "🥚", n: "Egg tarts", d: "Warm custard in flaky or cookie pastry.", w: "Bakeries" },
      { slot: "hongkong-f4", e: "🍜", n: "Wonton noodles", d: "Springy noodles and shrimp wontons in clear broth.", w: "Noodle shops" }
    ],
    culture: {
      intro: "Fast-paced and practical, with strong food customs.",
      dos: ["Stand on the right on escalators.", "Tap the table with two fingers to thank someone pouring tea.", "Get an Octopus card for transport and shops."],
      skips: ["Sticking chopsticks upright in rice.", "Eating or drinking on the MTR.", "Smoking in restricted areas."],
      phrases: [{ p: "Néih hóu", m: "Hello" }, { p: "M̀h'gōi", m: "Thanks (for a service) / excuse me" }, { p: "Dōjeh", m: "Thank you (for a gift)" }, { p: "Hóu sihk", m: "Delicious" }]
    }
  },
  bangkok: {
    tagline: "Golden temples, river boats and food at every hour.", stay: "3 – 5 days", lang: "Thai (English in tourist areas)", money: "Thai baht (THB)", plug: "Type A, B, C, O", tip: "Not required; rounding up is kind.",
    places: [
      { slot: "bangkok-p1", e: "🏯", n: "Grand Palace and Wat Phra Kaew", t: "Half day", d: "The royal complex and Temple of the Emerald Buddha. Strict dress code." },
      { slot: "bangkok-p2", e: "🛕", n: "Wat Arun", t: "2 hours", d: "The porcelain-covered Temple of Dawn across the river, lovely at sunset." },
      { slot: "bangkok-p3", e: "🛌", n: "Wat Pho", t: "2 hours", d: "Home of the huge Reclining Buddha and a traditional massage school." },
      { slot: "bangkok-p4", e: "🛍️", n: "Chatuchak Weekend Market", t: "Half day", d: "Thousands of stalls. Go early to beat the heat." }
    ],
    foods: [
      { slot: "bangkok-f1", e: "🍜", n: "Pad thai", d: "Stir-fried rice noodles with tamarind, egg and peanuts.", w: "Street stalls" },
      { slot: "bangkok-f2", e: "🍲", n: "Tom yum goong", d: "Hot and sour prawn soup with lemongrass and lime.", w: "Restaurants" },
      { slot: "bangkok-f3", e: "🥗", n: "Som tam", d: "Pounded green papaya salad, as spicy as you ask.", w: "Street carts" },
      { slot: "bangkok-f4", e: "🥭", n: "Mango sticky rice", d: "Ripe mango with sweet coconut rice.", w: "Markets" }
    ],
    culture: {
      intro: "A calm manner and respect for temples and the monarchy matter.",
      dos: ["Cover shoulders and knees at temples and palaces.", "Remove shoes before entering temple buildings.", "Return a wai when an adult greets you with one."],
      skips: ["Disrespecting the monarchy; it is a serious offence.", "Touching someone's head or pointing your feet at people or Buddha images.", "Losing your temper in public."],
      phrases: [{ p: "Sawasdee krub / ka", m: "Hello (male / female speaker)" }, { p: "Khop khun", m: "Thank you" }, { p: "Mai pen rai", m: "No problem" }, { p: "Aroi", m: "Delicious" }]
    }
  },
  amsterdam: {
    tagline: "Canals, gables and life on two wheels.", stay: "3 – 4 days", lang: "Dutch (English widely spoken)", money: "Euro", plug: "Type C, F", tip: "Service is included; rounding up is common.",
    places: [
      { slot: "amsterdam-p1", e: "🚤", n: "Canal Ring", t: "Half day", d: "Seventeenth-century canals, best seen on foot and by boat." },
      { slot: "amsterdam-p2", e: "🖼️", n: "Rijksmuseum", t: "Half day", d: "Rembrandt, Vermeer and Delft blue. Book a time slot." },
      { slot: "amsterdam-p3", e: "🌻", n: "Van Gogh Museum", t: "2 – 3 hours", d: "The largest collection of his paintings. Tickets sell out." },
      { slot: "amsterdam-p4", e: "🌬️", n: "Zaanse Schans windmills", t: "Half day", d: "Working windmills and wooden houses a short train ride away." }
    ],
    foods: [
      { slot: "amsterdam-f1", e: "🧇", n: "Stroopwafel", d: "Two thin waffles with caramel syrup, warm from the stall.", w: "Markets" },
      { slot: "amsterdam-f2", e: "🐟", n: "Haring", d: "Lightly cured herring with onion and pickles.", w: "Herring carts" },
      { slot: "amsterdam-f3", e: "🧆", n: "Bitterballen", d: "Crisp ragout balls with mustard.", w: "Brown cafés" },
      { slot: "amsterdam-f4", e: "🥞", n: "Poffertjes", d: "Tiny fluffy pancakes with butter and powdered sugar.", w: "Pancake houses" }
    ],
    culture: {
      intro: "Direct, relaxed and very bike-minded.",
      dos: ["Look both ways for bikes before stepping into a lane.", "Carry a bank card; some places do not take cash.", "Keep noise down in residential streets."],
      skips: ["Walking in the bike lanes.", "Photographing sex workers in De Wallen.", "Buying bikes from strangers on the street."],
      phrases: [{ p: "Hallo", m: "Hello" }, { p: "Dank je wel", m: "Thank you" }, { p: "Alsjeblieft", m: "Please / here you go" }, { p: "Proost", m: "Cheers" }]
    }
  },
  barcelona: {
    tagline: "Gaudí, sea air and dinner at ten.", stay: "4 – 5 days", lang: "Catalan and Spanish", money: "Euro", plug: "Type C, F", tip: "Optional; small change or 5 – 10%.",
    places: [
      { slot: "barcelona-p1", e: "⛪", n: "Sagrada Família", t: "2 – 3 hours", d: "Gaudí's basilica, with coloured light pouring through the glass. Book ahead." },
      { slot: "barcelona-p2", e: "🦎", n: "Park Güell", t: "Half day", d: "Mosaic terraces and curving walls above the city." },
      { slot: "barcelona-p3", e: "🏘️", n: "Gothic Quarter", t: "Half day", d: "Narrow medieval lanes, small squares and the cathedral." },
      { slot: "barcelona-p4", e: "🏠", n: "Casa Batlló", t: "2 hours", d: "A dreamlike house front on Passeig de Gràcia." }
    ],
    foods: [
      { slot: "barcelona-f1", e: "🥘", n: "Paella", d: "Saffron rice with seafood or meat, made to order.", w: "Seaside restaurants" },
      { slot: "barcelona-f2", e: "🍅", n: "Pa amb tomàquet", d: "Bread rubbed with ripe tomato, olive oil and salt.", w: "Everywhere" },
      { slot: "barcelona-f3", e: "🍢", n: "Tapas", d: "Small plates to share, from bravas to anchovies.", w: "Tapas bars" },
      { slot: "barcelona-f4", e: "🍮", n: "Crema catalana", d: "Citrus-scented custard under burnt sugar.", w: "Restaurants" }
    ],
    culture: {
      intro: "Life runs late and Catalan identity is strong.",
      dos: ["Dine after 8:30 pm like locals.", "Keep your bag close on Las Ramblas and the metro.", "Try a Catalan greeting."],
      skips: ["Wearing swimwear away from the beach.", "Calling every custom Spanish; Catalans have their own.", "Leaving phones on café tables."],
      phrases: [{ p: "Bon dia", m: "Good morning" }, { p: "Gràcies", m: "Thank you" }, { p: "Si us plau", m: "Please" }, { p: "Salut", m: "Cheers" }]
    }
  },
  prague: {
    tagline: "Spires, cobbles and a castle over the river.", stay: "3 – 4 days", lang: "Czech (English in tourist areas)", money: "Czech koruna (CZK)", plug: "Type C, E", tip: "About 10% in restaurants.",
    places: [
      { slot: "prague-p1", e: "🌉", n: "Charles Bridge", t: "1 – 2 hours", d: "A statue-lined stone bridge, calmest at sunrise." },
      { slot: "prague-p2", e: "🏰", n: "Prague Castle", t: "Half day", d: "Courtyards, St. Vitus Cathedral and views over red roofs." },
      { slot: "prague-p3", e: "🕰️", n: "Old Town Square", t: "2 hours", d: "The Astronomical Clock and the twin spires of Týn Church." },
      { slot: "prague-p4", e: "🌳", n: "Petřín Hill", t: "Half day", d: "A funicular, orchards and a lookout tower." }
    ],
    foods: [
      { slot: "prague-f1", e: "🍲", n: "Goulash with dumplings", d: "Rich beef stew with sliced bread dumplings.", w: "Pubs" },
      { slot: "prague-f2", e: "🥩", n: "Svíčková", d: "Beef sirloin in a creamy vegetable sauce.", w: "Czech restaurants" },
      { slot: "prague-f3", e: "🥐", n: "Trdelník", d: "Sugared pastry baked on a spit.", w: "Street stalls" },
      { slot: "prague-f4", e: "🍺", n: "Czech lager", d: "Crisp pilsner, a national pride.", w: "Beer halls" }
    ],
    culture: {
      intro: "Reserved at first, warm once you say hello.",
      dos: ["Greet staff when entering small shops.", "Validate your tram or metro ticket.", "Make eye contact when you toast."],
      skips: ["Changing money at street exchange booths.", "Speaking loudly on trams.", "Assuming bread or snacks on the table are free."],
      phrases: [{ p: "Dobrý den", m: "Good day" }, { p: "Děkuji", m: "Thank you" }, { p: "Prosím", m: "Please" }, { p: "Na zdraví", m: "Cheers" }]
    }
  },
  venice: {
    tagline: "No cars, only water, stone and light.", stay: "2 – 3 days", lang: "Italian", money: "Euro", plug: "Type C, F, L", tip: "A cover charge is common; extra tips are optional.",
    places: [
      { slot: "venice-p1", e: "⛪", n: "St. Mark's Square and Basilica", t: "Half day", d: "Golden mosaics and the grand square. Arrive early." },
      { slot: "venice-p2", e: "🚤", n: "Grand Canal", t: "1 – 2 hours", d: "Ride a vaporetto past centuries of palazzi." },
      { slot: "venice-p3", e: "🌉", n: "Rialto Bridge and market", t: "Morning", d: "The famous arch, with a lively produce and fish market nearby." },
      { slot: "venice-p4", e: "🏘️", n: "Burano", t: "Half day", d: "A lagoon island of brightly painted houses and lace." }
    ],
    foods: [
      { slot: "venice-f1", e: "🍤", n: "Cicchetti", d: "Small bar snacks on bread, with a glass of wine.", w: "Bacari" },
      { slot: "venice-f2", e: "🦑", n: "Risotto al nero di seppia", d: "Inky black cuttlefish risotto.", w: "Trattorias" },
      { slot: "venice-f3", e: "🐟", n: "Sarde in saor", d: "Sweet and sour sardines with onions.", w: "Osterie" },
      { slot: "venice-f4", e: "🍰", n: "Tiramisù", d: "Coffee-soaked biscuits with mascarpone.", w: "Cafés" }
    ],
    culture: {
      intro: "A fragile, lived-in city that asks visitors to tread lightly.",
      dos: ["Keep right on narrow lanes and bridges.", "Carry your luggage up bridges instead of dragging it.", "Check whether a day-visitor fee applies on your date."],
      skips: ["Sitting or picnicking in St. Mark's Square.", "Swimming in the canals.", "Stopping in the middle of bridges."],
      phrases: [{ p: "Ciao", m: "Hi / bye" }, { p: "Grazie", m: "Thank you" }, { p: "Permesso", m: "Excuse me (to pass)" }, { p: "Il conto", m: "The bill" }]
    }
  },
  lisbon: {
    tagline: "Seven hills, yellow trams and golden light.", stay: "3 – 5 days", lang: "Portuguese (English widely spoken)", money: "Euro", plug: "Type C, F", tip: "5 – 10% is appreciated.",
    places: [
      { slot: "lisbon-p1", e: "🏰", n: "Belém Tower and waterfront", t: "Half day", d: "A riverside fortress from the age of exploration." },
      { slot: "lisbon-p2", e: "⛪", n: "Jerónimos Monastery", t: "2 hours", d: "Lace-like stone carving in the cloisters." },
      { slot: "lisbon-p3", e: "🚋", n: "Alfama and Tram 28", t: "Half day", d: "Tiled lanes, viewpoints and fado drifting from doorways." },
      { slot: "lisbon-p4", e: "👑", n: "Sintra and Pena Palace", t: "Full day", d: "A colourful hilltop palace a short train ride away." }
    ],
    foods: [
      { slot: "lisbon-f1", e: "🥧", n: "Pastel de nata", d: "Blistered custard tart with cinnamon.", w: "Pastelarias" },
      { slot: "lisbon-f2", e: "🐟", n: "Bacalhau à Brás", d: "Shredded salt cod with fine potatoes and egg.", w: "Tascas" },
      { slot: "lisbon-f3", e: "🍤", n: "Grilled sardines", d: "Charred whole, especially in June.", w: "Street grills" },
      { slot: "lisbon-f4", e: "🥪", n: "Bifana", d: "Garlicky pork in a soft roll.", w: "Snack bars" }
    ],
    culture: {
      intro: "Warm, unhurried and proud of its food.",
      dos: ["Say bom dia when you walk in.", "Wear shoes with grip; the cobbles are slippery.", "Watch your pockets on crowded trams."],
      skips: ["Assuming Portuguese and Spanish are the same.", "Eating the couvert without knowing it is charged.", "Blocking tram doors and narrow lanes."],
      phrases: [{ p: "Olá", m: "Hello" }, { p: "Obrigado / Obrigada", m: "Thank you (male / female speaker)" }, { p: "Por favor", m: "Please" }, { p: "Saúde", m: "Cheers" }]
    }
  }
};
