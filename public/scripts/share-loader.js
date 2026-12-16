// Share button wiring for the home page: loads /scripts/share-event.js on demand (same origin, once) and calls
// CCShare.share(card). Preloads the script on the first pointerdown/focusin on a .dshare, so it is usually ready by the
// click and the iOS tap gesture still counts. If the script cannot load (offline), copies the card link and shows a toast.
// No fetch, no storage write, no inline style (CSP: script-src 'self'; style-src 'self').
(function () {
  var SRC = "/scripts/share-event.js";
  var SITE = "https://caribbean.countdowns.co/#";
  var TOAST_MS = 3000;
  // Same words as LABELS[lang].couldNotShare in share-event.js (a test keeps them identical).
  var COULD_NOT_SHARE = {
    en: "Could not share this event",
    fr: "Impossible de partager cet événement",
    kr: "Nou pa té pé patajé évènman-sa",
    es: "No se pudo compartir este evento",
  };

  var loading = null;
  function loadShare() {
    if (window.CCShare && window.CCShare.share) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = SRC;
      s.async = true;
      s.onload = function () {
        if (window.CCShare && window.CCShare.share) resolve();
        else reject(new Error("share"));
      };
      s.onerror = function () {
        if (s.parentNode) s.parentNode.removeChild(s);
        reject(new Error("share"));
      };
      document.head.appendChild(s);
    }).catch(function (err) {
      loading = null; // the next tap tries again
      throw err;
    });
    return loading;
  }

  function lang() {
    try {
      var l = localStorage.getItem("lang");
      return COULD_NOT_SHARE[l] ? l : "en";
    } catch {
      return "en";
    }
  }

  // Same element contract as the toast in share-event.js: div.cc-toast, role="status", ~3 s, replaces a previous one.
  var toastTimer = 0;
  function toast(message) {
    try {
      clearTimeout(toastTimer);
      var old = document.querySelector(".cc-toast");
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var el = document.createElement("div");
      el.className = "cc-toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
      el.textContent = message;
      toastTimer = setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, TOAST_MS);
    } catch {
      /* nothing else to do */
    }
  }

  function copyLink(card) {
    try {
      if (!window.CCSlug || !navigator.clipboard || typeof navigator.clipboard.writeText !== "function") return;
      var link = SITE + window.CCSlug.slugify(card.getAttribute("data-name"), card.getAttribute("data-start"));
      Promise.resolve(navigator.clipboard.writeText(link)).catch(function () {
        /* refused: silent */
      });
    } catch {
      /* silent */
    }
  }

  function shareBtn(e) {
    var t = e && e.target;
    return t && typeof t.closest === "function" ? t.closest(".dshare") : null;
  }

  function preload(e) {
    if (!shareBtn(e)) return;
    document.removeEventListener("pointerdown", preload, true);
    document.removeEventListener("focusin", preload, true);
    loadShare().catch(function () {
      /* the click tries again */
    });
  }
  document.addEventListener("pointerdown", preload, true);
  document.addEventListener("focusin", preload, true);

  document.addEventListener("click", function (e) {
    var btn = shareBtn(e);
    if (!btn) return;
    var card = btn.closest(".dcard");
    if (!card) return;
    e.preventDefault();
    loadShare().then(
      function () {
        return window.CCShare.share(card);
      },
      function () {
        copyLink(card);
        toast(COULD_NOT_SHARE[lang()]);
      },
    );
  });
})();
