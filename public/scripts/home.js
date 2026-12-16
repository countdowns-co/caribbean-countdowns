/* home.js — caribbean.countdowns.co (accueil, nouveau design)
 * Thème clair/nuit/auto, compte à rebours, filtres (types, gratuit, en cours, terminés, pays, note écologique, recherche),
 * carte (bulle, clic = filtre par pays), chargement des affiches 300 px avant l'écran.
 * Aucun innerHTML, aucun style en ligne (CSP : script-src 'self'; style-src 'self'). Syntaxe ES2020, comme le reste de public/scripts/. */
(function () {
  var root = document.documentElement;

  /* ---------- thème : auto (suit l'appareil) → clair → nuit ---------- */
  var THEMES = ["auto", "light", "night"];
  var ICONS = { auto: "◐", light: "☀", night: "☾" };
  var themeBtn = document.getElementById("themeBtn");
  var ti = 0;
  try {
    var saved = localStorage.getItem("cc-theme");
    if (THEMES.indexOf(saved) !== -1) ti = THEMES.indexOf(saved);
  } catch {
    /* stockage indisponible : on garde « auto » */
  }
  function applyTheme() {
    var t = THEMES[ti];
    root.setAttribute("data-theme", t);
    if (themeBtn) {
      themeBtn.textContent = ICONS[t];
      themeBtn.title = "Theme: " + t;
    }
    try {
      localStorage.setItem("cc-theme", t);
    } catch {
      /* ignoré */
    }
  }
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      ti = (ti + 1) % THEMES.length;
      applyTheme();
    });
  }
  applyTheme();

  /* ---------- langue (lang.js met à jour document.documentElement.lang) ---------- */
  var WORDS = {
    en: { one: "event", many: "events", none: "no upcoming event", live: "live now", remove: "Remove filter" },
    fr: { one: "événement", many: "événements", none: "aucun événement à venir", live: "en cours", remove: "Retirer le filtre" },
    kr: { one: "evènman", many: "evènman", none: "pa gen evènman k ap vini", live: "an kou", remove: "Wete filtre a" },
    es: { one: "evento", many: "eventos", none: "ningún evento próximo", live: "en vivo", remove: "Quitar el filtro" },
  };
  function words() {
    return WORDS[document.documentElement.lang] || WORDS.en;
  }

  /* ---------- compte à rebours, état LIVE, statistiques ---------- */
  function pad(n) {
    return n < 10 ? "0" + n : String(n);
  }
  function fmt(ms) {
    if (ms <= 0) return "—";
    var s = Math.floor(ms / 1000);
    return Math.floor(s / 86400) + "d " + pad(Math.floor((s % 86400) / 3600)) + "h " + pad(Math.floor((s % 3600) / 60)) + "m " + pad(s % 60) + "s";
  }

  var cards = Array.prototype.slice.call(document.querySelectorAll(".dcard"));
  var rows = cards.map(function (card) {
    return {
      card: card,
      start: Number(card.getAttribute("data-start")),
      end: Number(card.getAttribute("data-end")),
      value: card.querySelector(".dcd-v"),
      liveFlag: card.querySelector(".dlive"),
      labelStart: card.querySelector(".lb-start"),
      labelEnd: card.querySelector(".lb-end"),
      labelDone: card.querySelector(".lb-done"),
      state: "",
    };
  });
  var nextCd = document.getElementById("next-cd");
  var nextStart = nextCd ? Number(nextCd.getAttribute("data-start")) : 0;

  function setStats(now) {
    var all = 0;
    var seen = {};
    rows.forEach(function (r) {
      if (now > r.end) return;
      all += 1;
      seen[r.card.getAttribute("data-country")] = true;
    });
    var set = function (id, v) {
      var el = document.getElementById(id);
      if (el) el.textContent = String(v);
    };
    set("st-all", all);
    set("st-countries", Object.keys(seen).length);
  }

  function tick() {
    var now = Date.now();
    var changed = false;
    rows.forEach(function (r) {
      var state = now > r.end ? "ended" : now >= r.start ? "live" : "upcoming";
      if (state !== r.state) {
        r.state = state;
        changed = true;
        r.card.classList.toggle("islive", state === "live");
        r.card.classList.toggle("ended", state === "ended");
        if (r.liveFlag) r.liveFlag.classList.toggle("is-hidden", state !== "live");
        if (r.labelStart) r.labelStart.classList.toggle("is-hidden", state !== "upcoming");
        if (r.labelEnd) r.labelEnd.classList.toggle("is-hidden", state !== "live");
        if (r.labelDone) r.labelDone.classList.toggle("is-hidden", state !== "ended");
      }
      if (r.value) r.value.textContent = state === "ended" ? "—" : fmt((state === "upcoming" ? r.start : r.end) - now);
    });
    if (nextCd) nextCd.textContent = fmt(nextStart - now);
    if (changed) {
      setStats(now);
      applyFilters();
      syncMapLive();
    }
  }

  /* ---------- filtres ---------- */
  var filters = { type: "", free: false, live: false, ended: false, q: "", country: "", eco: "" };
  var autoEnded = false;
  var input = document.getElementById("q");
  var selCountry = document.getElementById("country");
  var selEco = document.getElementById("eco");
  var countEl = document.getElementById("count");
  var emptyEl = document.getElementById("empty");
  var sections = Array.prototype.slice.call(document.querySelectorAll(".msec"));
  var dots = Array.prototype.slice.call(document.querySelectorAll("#mapsvg .dot"));

  function applyFilters() {
    var shown = 0;
    rows.forEach(function (r) {
      var c = r.card;
      var ok = filters.ended ? r.state === "ended" : r.state !== "ended";   // « Terminés » = seulement les terminés ; sinon jamais de terminés
      if (ok && filters.type && c.getAttribute("data-type") !== filters.type) ok = false;
      if (ok && filters.free && c.getAttribute("data-free") !== "1") ok = false;
      if (ok && filters.live && r.state !== "live") ok = false;
      if (ok && filters.country && c.getAttribute("data-country") !== filters.country) ok = false;
      if (ok && filters.eco && c.getAttribute("data-eco") !== filters.eco) ok = false;
      if (ok && filters.q && (c.getAttribute("data-search") || "").indexOf(filters.q) === -1) ok = false;
      c.classList.toggle("is-hidden", !ok);
      if (ok) shown += 1;
    });
    sections.forEach(function (s) {
      s.classList.toggle("is-hidden", s.querySelectorAll(".dcard:not(.is-hidden)").length === 0);
    });
    dots.forEach(function (d) {
      var on = filters.country !== "" && d.getAttribute("data-k") === filters.country;
      d.classList.toggle("sel", on);
      if (d.hasAttribute("aria-pressed")) d.setAttribute("aria-pressed", String(on));
    });
    if (countEl) countEl.textContent = String(shown);
    renderBar(shown);
    hideTip();   // la bulle du point suit l'état du filtre (plus de bulle périmée après un retrait par la pastille)
    if (emptyEl) emptyEl.classList.toggle("is-hidden", shown !== 0);
  }

  /* ---------- barre des filtres actifs : une pastille (✕) par filtre + « Tout effacer », collante ---------- */
  var fbar = document.getElementById("fbar");
  var fbarPills = document.getElementById("fbar-pills");
  function setLangIn(el) {
    var l = document.documentElement.lang || "en";
    Array.prototype.forEach.call(el.querySelectorAll(".t-en,.t-fr,.t-kr,.t-es"), function (s) {
      s.style.display = s.classList.contains("t-" + l) ? "inline" : "none";
    });
  }
  function clearOne(kind) {
    if (kind === "type") {
      filters.type = "";
      document.querySelectorAll('.chip[data-filter="type"]').forEach(function (c) {
        c.setAttribute("aria-pressed", String(!c.getAttribute("data-value")));
      });
    } else if (kind === "country") {
      filters.country = "";
      if (selCountry) selCountry.value = "";
      if (autoEnded) {
        filters.ended = false;
        autoEnded = false;
        syncChip("ended", false);
      }
    } else if (kind === "eco") {
      filters.eco = "";
      if (selEco) selEco.value = "";
    } else if (kind === "q") {
      filters.q = "";
      if (input) input.value = "";
    } else {
      filters[kind] = false;
      syncChip(kind, false);
      if (kind === "ended") autoEnded = false;
    }
    applyFilters();
  }
  function clearAll() {
    ["type", "country", "eco", "q", "free", "live", "ended"].forEach(function (k) {
      if (k === "type" || k === "country" || k === "eco" || k === "q") {
        if (filters[k]) clearOne(k);
      } else if (filters[k]) clearOne(k);
    });
    applyFilters();
  }
  function addPill(kind, content) {
    var b = document.createElement("button");
    b.className = "pill";
    b.type = "button";
    b.setAttribute("data-clear", kind);
    var vis = Array.prototype.slice.call(content.querySelectorAll(".t-en,.t-fr,.t-kr,.t-es")).filter(function (n) { return n.style.display !== "none"; });
    var label = vis.length ? vis.map(function (n) { return n.textContent.trim(); }).join(" ") : content.textContent.trim();
    b.setAttribute("aria-label", label + " — " + words().remove);   // le texte visible est repris tel quel dans le nom accessible
    b.title = words().remove;
    b.appendChild(content);
    var x = document.createElement("span");
    x.className = "x";
    x.setAttribute("aria-hidden", "true");
    x.textContent = "✕";
    b.appendChild(x);
    fbarPills.appendChild(b);
  }
  function chipLabel(selector) {
    var chip = document.querySelector(selector);
    var wrap = document.createElement("span");
    if (chip) Array.prototype.forEach.call(chip.children, function (c) { wrap.appendChild(c.cloneNode(true)); });
    setLangIn(wrap);
    return wrap;
  }
  function textLabel(txt) {
    var wrap = document.createElement("span");
    wrap.textContent = txt;
    return wrap;
  }
  function renderBar(shown) {
    if (!fbar || !fbarPills) return;
    while (fbarPills.firstChild) fbarPills.removeChild(fbarPills.firstChild);
    if (filters.type) addPill("type", chipLabel('.chip[data-filter="type"][data-value="' + filters.type + '"]'));
    if (filters.free) addPill("free", chipLabel('.chip[data-filter="free"]'));
    if (filters.live) addPill("live", chipLabel('.chip[data-filter="live"]'));
    if (filters.ended) addPill("ended", chipLabel('.chip[data-filter="ended"]'));
    if (filters.country) addPill("country", textLabel("📍 " + filters.country));
    if (filters.eco) addPill("eco", textLabel("♻️ " + filters.eco));
    if (filters.q) addPill("q", textLabel("“" + filters.q + "”"));
    var active = fbarPills.children.length > 0;
    fbar.classList.toggle("is-hidden", !active);
    var n = document.getElementById("fbar-n");
    if (n) n.textContent = String(shown);
  }
  if (fbarPills) {
    fbarPills.addEventListener("click", function (e) {
      var p = e.target.closest(".pill");
      if (p) clearOne(p.getAttribute("data-clear"));
    });
  }
  var fbarClear = document.getElementById("fbar-clear");
  if (fbarClear) fbarClear.addEventListener("click", clearAll);
  /* touche Échap : efface tous les filtres (la recherche comprise) */
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    if (fbar && !fbar.classList.contains("is-hidden")) clearAll();
  });

  function syncChip(name, on) {
    var chip = document.querySelector('.chip[data-filter="' + name + '"]');
    if (chip) chip.setAttribute("aria-pressed", String(on));
  }

  document.querySelectorAll(".chip").forEach(function (chip) {
    chip.addEventListener("click", function () {
      var kind = chip.getAttribute("data-filter");
      if (kind === "type") {
        document.querySelectorAll('.chip[data-filter="type"]').forEach(function (c) {
          c.setAttribute("aria-pressed", String(c === chip));
        });
        filters.type = chip.getAttribute("data-value") || "";
      } else {
        var on = chip.getAttribute("aria-pressed") !== "true";
        chip.setAttribute("aria-pressed", String(on));
        filters[kind] = on;
        /* « En cours » et « Terminés » s'excluent : activer l'un désactive l'autre */
        if (on && kind === "live") {
          filters.ended = false;
          autoEnded = false;
          syncChip("ended", false);
        }
        if (on && kind === "ended") {
          filters.live = false;
          syncChip("live", false);
        }
        if (kind === "ended") autoEnded = false;
      }
      applyFilters();
      if (kind === "ended" && filters.ended) {
        var ended = document.getElementById("ended");
        if (ended) ended.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  });
  if (input) {
    input.addEventListener("input", function () {
      filters.q = input.value.trim().toLowerCase();
      applyFilters();
    });
  }
  if (selCountry) {
    selCountry.addEventListener("change", function () {
      filters.country = selCountry.value;
      applyFilters();
    });
  }
  if (selEco) {
    selEco.addEventListener("change", function () {
      filters.eco = selEco.value;
      applyFilters();
    });
  }

  /* ---------- carte : bulle d'information, clic = filtre par pays ---------- */
  var svg = document.getElementById("mapsvg");
  var tip = document.getElementById("cmap-tip");
  var tipRect = tip ? tip.querySelector("rect") : null;
  var tipText = tip ? tip.querySelector("text") : null;
  var viewW = svg ? Number(svg.getAttribute("viewBox").split(" ")[2]) : 0;

  /* ---------- bulle « en direct » : toutes les 5 s, un événement en cours (nom + lieu) près de son point ---------- */
  var liveEl = document.getElementById("cmap-live");
  var liveIdx = -1;
  var tipOpen = false;
  var reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function liveList() {
    return rows
      .filter(function (r) { return r.state === "live"; })
      .map(function (r) {
        return { name: r.card.getAttribute("data-name") || "", place: r.card.getAttribute("data-island") || "", country: r.card.getAttribute("data-country") || "" };
      });
  }
  function dotFor(country) {
    for (var i = 0; i < dots.length; i++) if (dots[i].getAttribute("data-k") === country) return dots[i];
    return null;
  }
  function showLive(item) {
    var fig = document.getElementById("cmap");
    var dot = dotFor(item.country);
    if (!liveEl || !fig || !dot) return;
    liveEl.querySelector(".lv-name").textContent = item.name;
    liveEl.querySelector(".lv-place").textContent = item.place;
    var f = fig.getBoundingClientRect();
    var d = dot.getBoundingClientRect();
    var w = liveEl.offsetWidth;
    var h = liveEl.offsetHeight;
    var left = d.left + d.width / 2 - f.left - w / 2;
    var top = d.top - f.top - h - 10;
    if (top < 2) top = d.bottom - f.top + 10;
    liveEl.style.left = Math.max(2, Math.min(f.width - w - 2, left)) + "px";
    liveEl.style.top = Math.max(2, top) + "px";
    liveEl.classList.add("on");
  }
  function nextLive() {
    if (!liveEl || tipOpen || document.hidden) return;
    var list = liveList();
    if (list.length === 0) {
      liveEl.classList.remove("on");
      return;
    }
    liveIdx = (liveIdx + 1) % list.length;
    showLive(list[liveIdx]);
  }
  setTimeout(nextLive, 1200);
  if (!reduceMotion) setInterval(nextLive, 5000);
  window.addEventListener("resize", function () { liveIdx -= 1; nextLive(); });

  function dotLabel(d) {
    var w = words();
    var n = Number(d.getAttribute("data-n"));
    var l = Number(d.getAttribute("data-l"));
    var name = d.getAttribute("data-short") || d.getAttribute("data-k");
    return name + " · " + (n ? n + " " + (n === 1 ? w.one : w.many) : w.none) + (l ? " · " + l + " " + w.live : "");
  }
  function refreshLabels() {
    dots.forEach(function (d) {
      d.setAttribute("aria-label", dotLabel(d));
    });
    [selCountry, selEco].forEach(function (sel) {
      if (!sel || sel.options.length === 0) return;
      var lang = document.documentElement.lang || "en";
      var label = sel.getAttribute("data-all-" + lang) || sel.getAttribute("data-all-en");
      if (label) sel.options[0].textContent = label;
    });
  }
  function showTip(d) {
    if (!tip || !tipRect || !tipText) return;
    tipOpen = true;
    if (liveEl) liveEl.classList.remove("on");
    var cx = Number(d.getAttribute("cx"));
    var cy = Number(d.getAttribute("cy"));
    var r = Number(d.getAttribute("r"));
    tipText.textContent = dotLabel(d);
    tip.setAttribute("visibility", "visible");
    var b = tipText.getBBox();
    var pw = b.width + 16;
    var ph = b.height + 10;
    var x = cx - pw / 2;
    var y = cy - r - 8 - ph;
    if (y < 4) y = cy + r + 8;
    x = Math.max(4, Math.min(viewW - pw - 4, x));
    tipRect.setAttribute("x", x);
    tipRect.setAttribute("y", y);
    tipRect.setAttribute("width", pw);
    tipRect.setAttribute("height", ph);
    tipText.setAttribute("x", x + 8);
    tipText.setAttribute("y", y + ph - 6);
  }
  function hideTip() {
    tipOpen = false;
    var selected = svg ? svg.querySelector(".dot.sel") : null;
    if (selected) showTip(selected);
    else if (tip) tip.setAttribute("visibility", "hidden");
  }
  function pickCountry(d) {
    if (Number(d.getAttribute("data-n")) === 0) return;   // aucun événement à venir ou en cours : la carte ne filtre jamais sur les terminés (pour cela : le filtre « Ended »)
    var k = d.getAttribute("data-k");
    filters.country = filters.country === k ? "" : k;
    if (selCountry) selCountry.value = filters.country;
    applyFilters();
    hideTip();
    var controls = document.getElementById("controls");
    if (controls) controls.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (svg) {
    svg.addEventListener("mouseover", function (e) {
      var d = e.target.closest(".dot");
      if (d) showTip(d);
    });
    svg.addEventListener("mouseout", function (e) {
      if (e.target.closest(".dot")) hideTip();
    });
    svg.addEventListener("focusin", function (e) {
      var d = e.target.closest(".dot");
      if (d) showTip(d);
    });
    svg.addEventListener("focusout", hideTip);
    svg.addEventListener("click", function (e) {
      var d = e.target.closest(".dot");
      if (d) pickCountry(d);
      else if (filters.country) clearOne("country");
    });
    svg.addEventListener("keydown", function (e) {
      var d = e.target.closest(".dot");
      if (d && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        pickCountry(d);
      }
    });
  }
  document.querySelectorAll(".lang-btn").forEach(function (btn) {
    btn.addEventListener("click", refreshLabels);
  });
  refreshLabels();

  /* ---------- carte en temps réel : pulsations rouges, point « en direct » et compteur de chaque pays suivent l'état réel des événements ---------- */
  var SVGNS = "http://www.w3.org/2000/svg";
  function syncMapLive() {
    if (!svg || !dots) return;
    var count = {};
    rows.forEach(function (r) {
      if (r.state !== "live") return;
      var k = r.card.getAttribute("data-country");
      count[k] = (count[k] || 0) + 1;
    });
    var have = {};
    Array.prototype.forEach.call(svg.querySelectorAll(".pulse[data-k]"), function (p) {
      var k = p.getAttribute("data-k");
      (have[k] = have[k] || []).push(p);
    });
    dots.forEach(function (d) {
      var k = d.getAttribute("data-k");
      var n = count[k] || 0;
      d.classList.toggle("live", n > 0);
      d.setAttribute("data-l", String(n));
      if (n > 0 && !have[k]) {
        ["pulse", "pulse p2"].forEach(function (cls) {
          var c = document.createElementNS(SVGNS, "circle");
          c.setAttribute("class", cls);
          c.setAttribute("data-k", k);
          c.setAttribute("cx", d.getAttribute("cx"));
          c.setAttribute("cy", d.getAttribute("cy"));
          c.setAttribute("r", d.getAttribute("r"));
          svg.insertBefore(c, d);
        });
      } else if (n === 0 && have[k]) {
        have[k].forEach(function (p) {
          p.parentNode.removeChild(p);
        });
      }
    });
    refreshLabels();
  }
  syncMapLive();

  /* ---------- images d'affiches : chargées 300 px avant d'entrer à l'écran (même marge que l'ancien accueil) ---------- */
  var lazyImgs = Array.prototype.slice.call(document.querySelectorAll("img[data-src]"));
  function loadImg(img) {
    img.src = img.getAttribute("data-src");
    img.removeAttribute("data-src");
  }
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          loadImg(entry.target);
          io.unobserve(entry.target);
        });
      },
      { rootMargin: "300px" }
    );
    lazyImgs.forEach(function (img) {
      io.observe(img);
    });
  } else {
    lazyImgs.forEach(loadImg);
  }

  /* ---------- lien profond : /#<slug> ouvre la carte de l'événement ---------- */
  var linkedTimer = 0;
  var linkedCard = null;
  function openFromHash() {
    var id;
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch {
      return;
    }
    if (!id || document.getElementById(id) || !window.CCSlug) return;
    var card = window.CCSlug.bySlug(cards, id);
    if (!card) return;
    clearAll();
    /* état actuel de la carte (tick() pose .ended), pas sa place dans le HTML : un événement terminé depuis la dernière
       construction est encore dans sa section du mois, mais caché tant que le filtre « Terminés » est éteint */
    if (card.classList.contains("ended") && !filters.ended) {
      /* même état que le clic sur la pastille « Terminés », sans son défilement */
      filters.ended = true;
      autoEnded = false;
      syncChip("ended", true);
      applyFilters();
    }
    card.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
    clearTimeout(linkedTimer);
    if (linkedCard) linkedCard.classList.remove("is-linked");
    void card.offsetWidth;
    card.classList.add("is-linked");
    linkedCard = card;
    linkedTimer = setTimeout(function () {
      card.classList.remove("is-linked");
      linkedCard = null;
    }, 3000);
    var link = card.querySelector(".dname a");
    if (link) link.focus({ preventScroll: true });
  }
  window.addEventListener("hashchange", openFromHash);

  tick();
  setInterval(tick, 1000);
  openFromHash();
})();
