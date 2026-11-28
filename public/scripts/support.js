/* support.js : caribbean.countdowns.co/support (choix « entreprise / pro » ou « citoyen », deux calculateurs).
 * Aucun style en ligne (CSP) : les panneaux se montrent et se cachent par la classe .is-hidden. */
(function () {
  function $(id) { return document.getElementById(id); }
  function fmt(n) { return "€" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function num(id) { var el = $(id); var v = el ? parseFloat(el.value) : 0; return isFinite(v) && v > 0 ? v : 0; }
  function text(id, v) { var el = $(id); if (el) el.textContent = v; }

  var panels = { pro: $("p-pro"), citizen: $("p-citizen") };
  var buttons = Array.prototype.slice.call(document.querySelectorAll("[data-who]"));

  function choose(who, scroll) {
    if (!panels[who]) return;
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-who") === who)); });
    Object.keys(panels).forEach(function (k) { panels[k].classList.toggle("is-hidden", k !== who); });
    $("end").classList.remove("is-hidden");
    $("pick-hint").classList.add("is-hidden");
    try { history.replaceState(null, "", "#" + who); } catch { /* ignoré */ }
    if (scroll) panels[who].scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function proCalc() {
    var amount = num("pa"), rate = Math.min(num("pr"), 100);
    var red = amount * rate / 100;
    text("p-red", fmt(red)); text("p-net", fmt(amount - red)); text("p-ngo", fmt(amount));
    var tier = amount < 500 ? 0 : amount < 1000 ? 1 : amount < 2500 ? 2 : amount < 4000 ? 3 : 4;   // seuils des paliers (une seule table)
    Array.prototype.forEach.call(document.querySelectorAll("#tiers .tier"), function (t) {
      t.classList.toggle("on", Number(t.getAttribute("data-t")) === tier);
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-net]"), function (e) {
      e.textContent = fmt(Number(e.getAttribute("data-net")) * (1 - rate / 100));
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-day]"), function (e) {
      e.textContent = fmt(Number(e.getAttribute("data-day")) * (1 - rate / 100) / Number(e.getAttribute("data-days")));
    });
    [0, 1, 2, 3, 4].forEach(function (n) {
      var v = $("p-vis-" + n);
      if (v) v.classList.toggle("is-hidden", n !== tier);
    });
  }

  function citizenCalc() {
    var amount = num("ca"), rate = Math.min(num("cr"), 100), income = num("ci");
    var eligible = amount, warn = $("c-warn");
    if (income > 0 && amount > income * 0.2) {
      eligible = income * 0.2;
      Array.prototype.forEach.call(document.querySelectorAll("[data-cap]"), function (e) { e.textContent = fmt(eligible); });
      Array.prototype.forEach.call(document.querySelectorAll("[data-ex]"), function (e) { e.textContent = fmt(amount - eligible); });
      warn.classList.remove("is-hidden");
    } else if (warn) warn.classList.add("is-hidden");
    var red = eligible * rate / 100;
    text("c-red", fmt(red)); text("c-net", fmt(amount - red)); text("c-ngo", fmt(amount));
  }

  buttons.forEach(function (b) { b.addEventListener("click", function () { choose(b.getAttribute("data-who"), true); }); });
  ["pa", "pr"].forEach(function (id) { var e = $(id); if (e) e.addEventListener("input", proCalc); });
  ["ca", "cr", "ci"].forEach(function (id) { var e = $(id); if (e) e.addEventListener("input", citizenCalc); });
  window.addEventListener("hashchange", function () { choose(location.hash.replace("#", ""), false); });
  proCalc(); citizenCalc();
  choose(location.hash.replace("#", ""), false);
})();
