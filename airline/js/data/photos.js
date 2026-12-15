/* Your own checked photos. Each entry overrides the hot-linked Unsplash photo for one slot.
   Written by tools/add-photos.py; only add a photo after looking at it full size (no people anywhere).
   Slot names are listed in PHOTOS.md. Format:  "paris": { src: "img/dest/paris.jpg", pos: "center 40%" }  */
window.PHOTOS = /*start*/{
  "bangkok": {
    "pos": "center",
    "src": "img/dest/bangkok.jpg"
  },
  "dubai": {
    "pos": "center",
    "src": "img/dest/dubai.jpg"
  },
  "hongkong": {
    "pos": "center",
    "src": "img/dest/hongkong.jpg"
  },
  "london": {
    "pos": "center",
    "src": "img/dest/london.jpg"
  },
  "seoul": {
    "pos": "45% 50%",
    "src": "img/dest/seoul.jpg"
  },
  "singapore": {
    "pos": "25% 50%",
    "src": "img/dest/singapore.jpg"
  },
  "sydney": {
    "pos": "center",
    "src": "img/dest/sydney.jpg"
  },
  "tokyo": {
    "pos": "center",
    "src": "img/dest/tokyo.jpg"
  }
}/*end*/;

/* true = show ONLY the checked photos above; every other slot shows a plain colour panel instead. */
window.PHOTOS_VERIFIED_ONLY = false;
