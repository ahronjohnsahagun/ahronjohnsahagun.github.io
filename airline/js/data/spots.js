/* Spotlight places per destination. Photos reuse each destination's photo with a different focal crop, so they always load. */
window.SPOTS = {
  paris: [{ n: "Eiffel Tower", d: "Umakyat sa tore sa dapithapon at tanawin ang buong Paris.", fp: [0.25,0.4,1.6] }, { n: "Seine River Cruise", d: "Magpahinga sa bangka habang dumadaan sa Louvre at Notre-Dame.", fp: [0.78,0.6,2.2] }],
  tokyo: [{ n: "Shibuya Crossing", d: "Ang pinakasikat na tawiran sa mundo, buhay buong gabi.", fp: [0.25,0.4,1.6] }, { n: "Senso-ji Temple", d: "Tahimik na templo sa Asakusa, may mga tindahan ng meryenda.", fp: [0.78,0.6,2.2] }],
  seoul: [{ n: "Gyeongbokgung Palace", d: "Palasyong hari na mas maganda kapag naka-hanbok.", fp: [0.25,0.4,1.6] }, { n: "N Seoul Tower", d: "Tanaw ang city lights, sikat sa love locks.", fp: [0.78,0.6,2.2] }],
  switzerland: [{ n: "Matterhorn", d: "Ang iconic na bundok, perpekto para sa hiking at ski.", fp: [0.25,0.4,1.6] }, { n: "Lake Lucerne", d: "Malinaw na lawa na napapaligiran ng mga bundok.", fp: [0.78,0.6,2.2] }],
  bali: [{ n: "Tanah Lot", d: "Templong nakatayo sa bato, pinakamagandang sunset spot.", fp: [0.25,0.4,1.6] }, { n: "Tegallalang Rice Terraces", d: "Berdeng hagdan-hagdang palayan sa Ubud.", fp: [0.78,0.6,2.2] }],
  rome: [{ n: "Colosseum", d: "Sinaunang arena na halos 2,000 taon na.", fp: [0.25,0.4,1.6] }, { n: "Trevi Fountain", d: "Magtapon ng barya at maghangad na makabalik sa Roma.", fp: [0.78,0.6,2.2] }],
  london: [{ n: "Tower Bridge", d: "Klasikong tulay sa Thames, may glass walkway sa itaas.", fp: [0.25,0.4,1.6] }, { n: "Big Ben & Westminster", d: "Tanawin ang pinaka-kilalang orasan ng Britain.", fp: [0.78,0.6,2.2] }],
  dubai: [{ n: "Burj Khalifa", d: "Pinakamataas na gusali sa mundo, may observation deck.", fp: [0.25,0.4,1.6] }, { n: "Dubai Marina", d: "Makinang na waterfront para sa hapunan at yacht cruise.", fp: [0.78,0.6,2.2] }],
  newyork: [{ n: "Times Square", d: "Mga higanteng ilaw at Broadway sa iisang kanto.", fp: [0.25,0.4,1.6] }, { n: "Brooklyn Bridge", d: "Maglakad sa tulay habang tanaw ang Manhattan skyline.", fp: [0.78,0.6,2.2] }],
  sydney: [{ n: "Sydney Opera House", d: "Hugis-layag na obra maestra sa tabi ng daungan.", fp: [0.25,0.4,1.6] }, { n: "Bondi Beach", d: "Surf, buhangin at coastal walk papuntang Coogee.", fp: [0.78,0.6,2.2] }],
  singapore: [{ n: "Gardens by the Bay", d: "Mga higanteng Supertree na kumikislap tuwing gabi.", fp: [0.25,0.4,1.6] }, { n: "Marina Bay Sands", d: "Rooftop infinity pool at tanawin ng buong lungsod.", fp: [0.78,0.6,2.2] }],
  maldives: [{ n: "Overwater Villas", d: "Matulog sa ibabaw ng kristal na tubig-dagat.", fp: [0.25,0.4,1.6] }, { n: "Snorkel sa Reef", d: "Makakita ng pagong, manta ray at makukulay na isda.", fp: [0.78,0.6,2.2] }],
  hongkong: [{ n: "Victoria Peak", d: "Pinakamagandang skyline view, sakay ng lumang tram.", fp: [0.25,0.4,1.6] }, { n: "Tian Tan Buddha", d: "Malaking tansong Buddha sa Lantau Island.", fp: [0.78,0.6,2.2] }],
  bangkok: [{ n: "Grand Palace", d: "Gintong palasyo at Wat Phra Kaew, dapat puntahan.", fp: [0.25,0.4,1.6] }, { n: "Chatuchak Market", d: "Libu-libong tindahan, street food at pasalubong.", fp: [0.78,0.6,2.2] }],
  amsterdam: [{ n: "Canal Ring", d: "Mag-bike o mag-boat sa mga makasaysayang kanal.", fp: [0.25,0.4,1.6] }, { n: "Rijksmuseum", d: "Rembrandt at Vermeer sa isang napakagandang museo.", fp: [0.78,0.6,2.2] }],
};
