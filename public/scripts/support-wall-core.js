/* support-wall-core.js — pure logic of the word wall (no DOM, no network).
 * Extracts candidate words from the visitor's message (the message itself is never sent),
 * picks the suggested one, and solves the small proof-of-work challenge issued by /api/support/challenge. */
/* exported SupportWallCore */
(function (root) {
  "use strict";

  var STOPWORDS = {
    en: "the and for are but not you all can had her was one our out has his how its may new now old see two way who did get let put say she too use that with have this will your from they know want been good much some time very when come here just like long make many over such take than them well were what about after again also back because before being could every first into more most only other should still their there these those through under where which while would".split(" "),
    fr: "le la les un une des du de et en au aux ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs je tu il elle on nous vous ils elles me te se lui ne pas plus très aussi mais ou donc car que qui quoi dont est sont suis es sommes êtes été être avoir ai as avons avez ont fait faire tout tous toute toutes pour par sur sous dans avec sans chez entre vers comme si y à".split(" "),
    kr: "an on yon nan pou ak épi men si ki sa sé se té ké kè pa pat pé fè fèt gen genyen mwen ou li nou yo zot moun tout toutouni anpil plis tou tèlman paske lè kote kouman poukisa yé lé pou la lan a ba bò anba anlè avèk san sou jouk depi".split(" "),
    es: "el la los las un una unos unas de del al y e o u en con por para sin sobre entre hacia hasta desde que se su sus mi mis tu tus lo le les me te nos os es son soy eres somos ser estar está están fue han hay he has ha hemos como más muy pero también porque cuando donde quien este esta estos estas ese esa eso aquel todo todos toda todas".split(" ")
  };
  var ALL_STOP = {};
  Object.keys(STOPWORDS).forEach(function (l) { STOPWORDS[l].forEach(function (w) { ALL_STOP[w] = true; }); });

  var WORD = /\p{L}+(?:['’-]\p{L}+)*/gu;
  var ELISION = /^(?:l|d|j|m|t|s|n|c|qu|jusqu|lorsqu|puisqu)'/;

  /* Words of the message, in order, lowercased (NFC), elision removed ("l'eau" → "eau"),
   * without stop words (all four languages: a visitor may write in another language than the page),
   * links, e-mail addresses and anything glued to a digit; at least 3 letters; no duplicates. */
  function candidates(message) {
    var out = [], seen = {};
    String(message || "").split(/\s+/).forEach(function (chunk) {
      if (!chunk || /\d|@|:\/\/|^www\./i.test(chunk)) return;
      (chunk.match(WORD) || []).forEach(function (raw) {
        var w = raw.normalize("NFC").toLowerCase().replace(/’/g, "'").replace(ELISION, "");
        if (Array.from(w).length < 3 || ALL_STOP[w] || seen[w]) return;
        seen[w] = true; out.push(w);
      });
    });
    return out;
  }

  /* The suggested word: the longest candidate, the first one when lengths tie. */
  function pickWord(cands) {
    var best = null;
    (cands || []).forEach(function (w) { if (best === null || w.length > best.length) best = w; });
    return best;
  }

  function leadingZeroBits(bytes) {
    var n = 0;
    for (var i = 0; i < bytes.length; i++) {
      if (bytes[i] === 0) { n += 8; continue; }
      for (var b = 7; b >= 0; b--) { if ((bytes[i] >> b) & 1) return n; n++; }
    }
    return n;
  }

  /* Finds a decimal string so that SHA-256("<nonce>:<solution>") has `bits` leading zero bits.
   * Runs on the page (no Web Worker: the site's CSP does not allow one), 256 hashes at a time,
   * yielding to the browser between rounds. */
  function solve(nonce, bits, onProgress) {
    var enc = new TextEncoder(), BATCH = 256;
    function round(start) {
      var jobs = [];
      for (var i = 0; i < BATCH; i++) jobs.push(crypto.subtle.digest("SHA-256", enc.encode(nonce + ":" + (start + i))));
      return Promise.all(jobs).then(function (digests) {
        for (var k = 0; k < digests.length; k++) {
          if (leadingZeroBits(new Uint8Array(digests[k])) >= bits) return String(start + k);
        }
        if (onProgress) onProgress(start + BATCH);
        return new Promise(function (resolve) { setTimeout(resolve, 0); }).then(function () { return round(start + BATCH); });
      });
    }
    return round(0);
  }

  /* Size class 1 (rare word) to 6 (most frequent) for the cloud. */
  function sizeClass(n, max) {
    if (!(max > 1) || !(n > 1)) return 1;
    return Math.min(6, 1 + Math.floor((n - 1) / (max - 1) * 5.999));
  }

  root.SupportWallCore = { STOPWORDS: STOPWORDS, candidates: candidates, pickWord: pickWord, leadingZeroBits: leadingZeroBits, solve: solve, sizeClass: sizeClass };
})(globalThis);
