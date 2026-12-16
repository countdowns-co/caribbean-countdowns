// Slug of an event for share links: lowercase name, no accents, dashes, plus the UTC year of the start.
(function () {
  // Letters that NFD does not split into base letter + accent (Schœlcher, Straße...): replaced after lowercasing.
  var LETTERS = { "œ": "oe", "æ": "ae", "ø": "o", "ł": "l", "ß": "ss", "đ": "d" };
  var LETTERS_RE = /[œæøłßđ]/g;

  function slugify(name, startMs) {
    var base = String(name === null || name === undefined ? "" : name)
      .toLowerCase()
      .replace(LETTERS_RE, function (c) {
        return LETTERS[c];
      })
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return (base || "event") + "-" + new Date(Number(startMs)).getUTCFullYear();
  }

  // Card whose slug matches; on equal slugs the earliest data-start wins.
  function bySlug(cards, slug) {
    var best = null;
    var bestStart = Infinity;
    for (var i = 0; i < cards.length; i++) {
      var start = Number(cards[i].getAttribute("data-start"));
      if (slugify(cards[i].getAttribute("data-name"), start) !== slug) continue;
      if (best === null || start < bestStart) {
        best = cards[i];
        bestStart = start;
      }
    }
    return best;
  }

  window.CCSlug = { slugify: slugify, bySlug: bySlug };
})();
