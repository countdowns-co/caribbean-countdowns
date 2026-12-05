/* support-wall.js — interface of /support/wall/: loads the word cloud and the counter,
 * suggests a word from the visitor's message (the message never leaves the browser),
 * solves the small proof-of-work and sends only the chosen word. Needs support-wall-core.js first. */
/* global SupportWallCore */
(function () {
  "use strict";
  var Core = SupportWallCore;
  var API = "/api/support/";
  var MIN_WAIT_MS = 2000, openedAt = Date.now();
  var DAY_KEY = "sw-day";

  var MONTHS = {
    en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    fr: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
    kr: ["janvye", "fevriye", "mas", "avril", "me", "jen", "jiyè", "out", "septanm", "oktòb", "novanm", "desanm"],
    es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
  };
  var T = {
    en: { ph: "Write a sentence…", none: "Write a sentence and a word will be suggested.", pick: "Word to send", checking: "Checking…", generic: "Something went wrong. Please try again in a moment.",
      errors: { word_not_allowed: "This word cannot be shown. Please choose another.", invalid_word: "This word is not valid. Use letters only.", already_today: "Already sent from this device today. Come back tomorrow.", busy: "Too many words today. Please try again tomorrow." } },
    fr: { ph: "Écrivez une phrase…", none: "Écrivez une phrase pour qu'un mot soit proposé.", pick: "Mot à envoyer", checking: "Vérification…", generic: "Un problème est survenu. Réessayez dans un instant.",
      errors: { word_not_allowed: "Ce mot ne peut pas être affiché. Choisissez-en un autre.", invalid_word: "Ce mot n'est pas valide. Lettres seulement.", already_today: "Déjà envoyé depuis cet appareil aujourd'hui. Revenez demain.", busy: "Trop de mots aujourd'hui. Réessayez demain." } },
    kr: { ph: "Ekri yon fraz…", none: "Ekri yon fraz pou yo pwopoze yon mo.", pick: "Mo pou voye", checking: "Ap verifye…", generic: "Gen yon pwoblèm. Eseye ankò nan yon ti moman.",
      errors: { word_not_allowed: "Mo sa a pa ka parèt. Chwazi yon lòt.", invalid_word: "Mo sa a pa valid. Sèlman lèt.", already_today: "Deja voye depi aparèy sa a jodi a. Tounen demen.", busy: "Twòp mo jodi a. Eseye ankò demen." } },
    es: { ph: "Escribe una frase…", none: "Escribe una frase y se te propondrá una palabra.", pick: "Palabra a enviar", checking: "Verificando…", generic: "Algo salió mal. Inténtalo de nuevo en un momento.",
      errors: { word_not_allowed: "Esta palabra no se puede mostrar. Elige otra.", invalid_word: "Esta palabra no es válida. Solo letras.", already_today: "Ya enviado desde este dispositivo hoy. Vuelve mañana.", busy: "Demasiadas palabras hoy. Inténtalo de nuevo mañana." } }
  };

  function $(id) { return document.getElementById(id); }
  function lang() { var l = document.documentElement.lang; return T[l] ? l : "en"; }
  function today() { return new Date().toISOString().slice(0, 10); }
  function show(el, on) { if (el) el.classList.toggle("is-hidden", !on); }

  /* ---- the wall ---- */
  function renderWall(data) {
    var ul = $("cloud");
    ul.textContent = "";
    var words = (data && data.words) || [];
    var max = words.reduce(function (m, x) { return Math.max(m, x.n); }, 0);
    // alphabetical order keeps the cloud steady between visits (the Worker sorts by frequency)
    words.slice().sort(function (a, b) { return a.w < b.w ? -1 : a.w > b.w ? 1 : 0; }).forEach(function (x) {
      var li = document.createElement("li");
      li.className = "w" + Core.sizeClass(x.n, max);
      li.appendChild(document.createTextNode(x.w));
      var sr = document.createElement("span");
      sr.className = "sr";
      sr.textContent = " " + x.n;
      li.appendChild(sr);
      ul.appendChild(li);
    });
    show($("cloud-empty"), words.length === 0);
    var since = data && data.since && /^\d{4}-\d{2}-\d{2}$/.test(data.since) ? data.since : null;
    show($("count-line"), !!(since && data.total > 0));
    if (since) {
      Array.prototype.forEach.call(document.querySelectorAll("[data-count]"), function (e) { e.textContent = String(data.total); });
      var y = since.slice(0, 4), m = parseInt(since.slice(5, 7), 10) - 1;
      Array.prototype.forEach.call(document.querySelectorAll("[data-since]"), function (e) {
        var l = e.getAttribute("data-since");
        e.textContent = MONTHS[l][m] + (l === "es" ? " de " : " ") + y;
      });
    }
  }
  function loadWall() {
    fetch(API + "wall", { headers: { Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { renderWall(d); })
      .catch(function () { renderWall(null); });
  }

  /* ---- the form ---- */
  var chosen = null;
  function updatePicks() {
    var msg = $("msg").value, cands = Core.candidates(msg).slice(0, 12), box = $("picks"), L = T[lang()];
    $("len").textContent = String(msg.length);
    box.textContent = "";
    box.setAttribute("aria-label", L.pick);
    if (!cands.length) {
      chosen = null;
      $("send").disabled = true;
      var p = document.createElement("span");
      p.className = "note";
      p.textContent = L.none;
      box.appendChild(p);
      return;
    }
    if (!chosen || cands.indexOf(chosen) < 0) chosen = Core.pickWord(cands);
    cands.forEach(function (w) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "pick";
      b.textContent = w;
      b.setAttribute("aria-pressed", String(w === chosen));
      b.addEventListener("click", function () { chosen = w; updatePicks(); });
      box.appendChild(b);
    });
    $("send").disabled = false;
  }
  function setStatus(text, isError) {
    var s = $("status");
    s.textContent = text || "";
    s.classList.toggle("err", !!isError);
  }
  function remember() { try { localStorage.setItem(DAY_KEY, today()); } catch { /* storage may be blocked */ } }
  function sentToday() { try { return localStorage.getItem(DAY_KEY) === today(); } catch { return false; } }
  function done() { show($("form"), false); show($("thanks"), true); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function submit(e) {
    e.preventDefault();
    if (!chosen) return;
    var L = T[lang()], word = chosen, btn = $("send");
    btn.disabled = true;
    setStatus(L.checking, false);
    wait(Math.max(0, MIN_WAIT_MS - (Date.now() - openedAt)))
      .then(function () { return fetch(API + "challenge", { headers: { Accept: "application/json" } }); })
      .then(function (r) { if (!r.ok) throw new Error("challenge"); return r.json(); })
      .then(function (c) {
        return Core.solve(c.nonce, c.bits).then(function (solution) {
          // only the chosen word, the language and the proof go out: never the message
          return fetch(API + "word", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ word: word, lang: lang(), nonce: c.nonce, exp: c.exp, sig: c.sig, solution: solution, hp: $("hp").value })
          });
        });
      })
      .then(function (r) {
        if (r.status === 201) { remember(); setStatus("", false); done(); return null; }
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (j.error === "already_today") remember();
          setStatus(T[lang()].errors[j.error] || T[lang()].generic, true);
          btn.disabled = false;
        });
      })
      .catch(function () { setStatus(T[lang()].generic, true); btn.disabled = false; });
  }

  function placeholders() { $("msg").placeholder = T[lang()].ph; updatePicks(); }

  $("msg").addEventListener("input", updatePicks);
  $("form").addEventListener("submit", submit);
  Array.prototype.forEach.call(document.querySelectorAll(".lang-btn"), function (b) { b.addEventListener("click", function () { setTimeout(placeholders, 0); }); });
  if (sentToday()) done();
  placeholders();
  loadWall();
})();
