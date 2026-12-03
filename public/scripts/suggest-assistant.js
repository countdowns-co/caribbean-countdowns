/* suggest-assistant.js — guided assistant for "Suggest an event" (interface and sending).
   Loads after lang.js, suggest-shared.generated.js and suggest-assistant-flow.js. Spec: caribbean-countdowns-tools/specs/2026-12-01-suggest-assistant-and-voice-design.md */
/* global STEPS, state, LABELS, TZ_MAP, DETAIL_LABELS, TICKET_PLATFORMS, ECO_CRITERIA, SPEC_LABELS, tx, buildPayload, onTypeChange, AssistantFlow */
/* global lang:writable */

var A_LABELS = {
  intro:       { en: "Hi! 🌴 I'll ask you a few questions about your event. It takes about two minutes.",
                 fr: "Bonjour ! 🌴 Je vais vous poser quelques questions sur votre événement. Cela prend environ deux minutes.",
                 kr: "Bonjou ! 🌴 Map poze w kèk kesyon sou évènman w lan. Sa pran apeprè de minit.",
                 es: "¡Hola! 🌴 Voy a hacerte unas preguntas sobre tu evento. Toma unos dos minutos." },
  moreAsk:     { en: "Thanks! Want to add more details (tickets, price, eco…)?",
                 fr: "Merci ! Voulez-vous ajouter plus de détails (billets, prix, éco…) ?",
                 kr: "Mèsi ! Èske ou vle ajoute plis detay (tikè, pri, ekoloji…) ?",
                 es: "¡Gracias! ¿Quieres añadir más detalles (entradas, precio, eco…)?" },
  moreYes:     { en: "Add details",   fr: "Ajouter des détails", kr: "Ajoute detay",  es: "Añadir detalles" },
  moreNo:      { en: "No, review",    fr: "Non, relire",         kr: "Non, relie",    es: "No, revisar" },
  reviewNow:   { en: "Review and send", fr: "Relire et envoyer",  kr: "Relie epi voye", es: "Revisar y enviar" },
  reviewTitle: { en: "Here's what I'll send. Check it, edit anything, then send.",
                 fr: "Voici ce que j'enverrai. Vérifiez, modifiez au besoin, puis envoyez.",
                 kr: "Men sa map voye. Tcheke l, chanje sa ou vle, epi voye l.",
                 es: "Esto es lo que enviaré. Revísalo, edita lo que quieras y envíalo." },
  edit:        { en: "Edit",          fr: "Modifier",            kr: "Chanje",        es: "Editar" },
  placeholder: { en: "Your answer…",  fr: "Votre réponse…",      kr: "Repons ou…",    es: "Tu respuesta…" },
  eg:          { en: "e.g.",          fr: "Ex. :",               kr: "Egz. :",        es: "Ej.:" },
  examples:    { en: ["Marin Jazz Night", "Carnival Road March", "Island Sailing Week"],
                 fr: ["Marin Jazz Night", "Course La Martiniquaise", "Carnaval de Basse-Terre"],
                 kr: ["Marin Jazz Night", "Kous La Martiniquaise", "Kanaval Bas-Tè"],
                 es: ["Marin Jazz Night", "Carrera La Martiniquaise", "Carnaval de Basse-Terre"] },
  progress:    { en: "Question {n}",  fr: "Question {n}",        kr: "Kesyon {n}",    es: "Pregunta {n}" },
  ok:          { en: "OK",            fr: "OK",                  kr: "OK",            es: "OK" },
  start:       { en: "Start date",    fr: "Date de début",       kr: "Dat kòmansman", es: "Fecha de inicio" },
  end:         { en: "End date",      fr: "Date de fin",         kr: "Dat lafen",     es: "Fecha de fin" },
  choose:      { en: "Choose…",       fr: "Choisir…",            kr: "Chwazi…",       es: "Elegir…" },
  edition:     { en: "Edition number", fr: "Numéro d'édition",    kr: "Nimewo edisyon", es: "Número de edición" },
  firstYear:   { en: "Year of first edition", fr: "Année de la première édition", kr: "Ane premye edisyon an", es: "Año de la primera edición" },
  addDist:     { en: "+ Add a distance", fr: "+ Ajouter une distance", kr: "+ Ajoute yon distans", es: "+ Añadir una distancia" },
  delDist:     { en: "Remove this distance", fr: "Retirer cette distance", kr: "Retire distans sa a", es: "Quitar esta distancia" },
  fields: {
    name:        { en: "Name",           fr: "Nom",              kr: "Non",             es: "Nombre" },
    website:     { en: "Website",        fr: "Site web",         kr: "Sit entènèt",     es: "Sitio web" },
    description: { en: "Description",    fr: "Description",      kr: "Deskripsyon",     es: "Descripción" },
    dates:       { en: "Dates",          fr: "Dates",            kr: "Dat",             es: "Fechas" },
    country:     { en: "Country",        fr: "Pays",             kr: "Peyi",            es: "País" },
    city:        { en: "City",           fr: "Ville",            kr: "Vil",             es: "Ciudad" },
    edition:     { en: "Edition",        fr: "Édition",          kr: "Edisyon",         es: "Edición" },
    attendance:  { en: "Attendance",     fr: "Fréquentation",    kr: "Frekantasyon",    es: "Asistencia" },
    organizer:   { en: "Organizer",      fr: "Organisateur",     kr: "Òganizatè",       es: "Organizador" },
    type:        { en: "Type",           fr: "Type",             kr: "Tip",             es: "Tipo" },
    details:     { en: "Details",        fr: "Détails",          kr: "Detay",           es: "Detalles" },
    sportSpecs:  { en: "Sport details",  fr: "Détails sport",    kr: "Detay espò",      es: "Detalles deportivos" },
    boatClasses: { en: "Boats",          fr: "Bateaux",          kr: "Bato",            es: "Embarcaciones" },
    openToAmateurs: { en: "Open to amateurs", fr: "Ouvert aux amateurs", kr: "Ouvè pou amatè", es: "Abierto a aficionados" },
    image:       { en: "Image",          fr: "Image",            kr: "Imaj",            es: "Imagen" },
    tickets:     { en: "Tickets",        fr: "Billets",          kr: "Tikè",            es: "Entradas" },
    register:    { en: "Registration",   fr: "Inscription",      kr: "Enskripsyon",     es: "Inscripción" },
    priceRange:  { en: "Price",          fr: "Prix",             kr: "Pri",             es: "Precio" },
    eco:         { en: "Eco practices",  fr: "Pratiques éco",    kr: "Pratik ekolojik", es: "Prácticas ecológicas" },
    notes:       { en: "Notes",          fr: "Notes",            kr: "Nòt",             es: "Notas" }
  }
};

// The conversation: what was asked, where we are, and how to go back. The chat is redrawn from this.
var convo = { phase: "essential", queue: [], pos: 0, asked: [], history: [], returnToReview: false, status: "idle", errorKey: "errorHint", arrival: -1, shown: 0, quiet: false };

/* ---- arrival: the assistant "types" its first lines so the page reads as a conversation, not a form ---- */
function reduceMotion() { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
function typingBubble() {
  var b = el("div", "bubble bubble--bot bubble--typing"); b.setAttribute("aria-hidden", "true");
  for (var i = 0; i < 3; i++) b.appendChild(el("i"));
  return b;
}
// Only the bubbles added since the last drawing animate (a language switch or a redraw must not replay everything)
function markNew(chat) {
  var real = chat.querySelectorAll(".bubble:not(.bubble--typing)");
  for (var i = convo.shown; i < real.length; i++) real[i].classList.add("bubble--in");
  convo.shown = real.length;
}
// Example answers type themselves into the first field until the visitor touches it
function cyclePlaceholder(f) {
  var list = label(A_LABELS.examples), pre = label(A_LABELS.eg) + " ", k = 0, i = 0, dir = 1, stopped = false, timer = 0;
  function rest() { f.setAttribute("placeholder", label(A_LABELS.placeholder)); }
  function stop() { stopped = true; clearTimeout(timer); rest(); }
  f.addEventListener("focus", stop); f.addEventListener("input", stop);
  function tick() {
    if (stopped || !document.body.contains(f)) return;
    var s = list[k % list.length];
    if (dir === 1) {
      i++; f.setAttribute("placeholder", pre + s.slice(0, i));
      if (i >= s.length) { dir = -1; timer = setTimeout(tick, 1400); return; }
      timer = setTimeout(tick, 60);
    } else {
      i--;
      if (i > 0) f.setAttribute("placeholder", pre + s.slice(0, i)); else rest();
      if (i <= 0) { dir = 1; k++; timer = setTimeout(tick, 400); return; }
      timer = setTimeout(tick, 25);
    }
  }
  timer = setTimeout(tick, 500);
}

function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function label(o) { return tx(o); }
function stepById(id) { for (var i = 0; i < STEPS.length; i++) { if (STEPS[i].id === id) return STEPS[i]; } return null; }
function current() { return convo.queue[convo.pos]; }
function optionsOf(step) { return typeof step.options === "function" ? step.options() : step.options; }
function optionLabel(step, opt) { return step.optionLabels && step.optionLabels[opt] ? label(step.optionLabels[opt]) : opt; }
function fieldLabel(id) { return A_LABELS.fields[id] ? label(A_LABELS.fields[id]) : id; }

// What the visitor sees as their answer (always set as text, never as HTML)
function multiLabel(step, v) { return step.optionLabels ? label(step.optionLabels[v]) : (DETAIL_LABELS[v] ? label(DETAIL_LABELS[v]) : v); }
function specsText() {
  var rows = [];
  (state.distancesRaw || []).forEach(function(d, i) {
    if (!String(d).trim()) return;
    var bits = [d + " km"];
    if ((state.gainRaw || [])[i]) bits.push("D+ " + state.gainRaw[i] + " m");
    if ((state.lossRaw || [])[i]) bits.push("D- " + state.lossRaw[i] + " m");
    rows.push(bits.join(" "));
  });
  if (state.difficulty) rows.push(label(SPEC_LABELS[state.difficulty]));
  return rows.join(" · ") || "—";
}
function answerText(step) {
  if (step.type === "multiselect") { var arr = state[step.key || "details"] || []; return arr.length ? arr.map(function(v) { return multiLabel(step, v); }).join(", ") : "—"; }
  if (step.type === "edition-range") return (state.edition ? "#" + state.edition : "") + (state.firstYear ? (state.edition ? " · " : "") + state.firstYear : "") || "—";
  if (step.type === "sport-specs") return specsText();
  if (step.type === "tickets") { var withUrl = state.tickets.filter(function(t) { return t.url; }); return withUrl.length ? withUrl.map(function(t) { return t.name + ": " + t.url; }).join(" · ") : "—"; }
  if (step.type === "eco") return state.ecoSignals.length ? ECO_CRITERIA.filter(function(c) { return state.ecoSignals.indexOf(c.id) !== -1; }).map(function(c) { return label(c.label); }).join(", ") : "—";
  if (step.type === "date-range") return state.endDate && state.endDate !== state.startDate ? state.startDate + " → " + state.endDate : (state.startDate || "—");
  if (step.type === "select") return state[step.id] ? optionLabel(step, state[step.id]) : "—";
  return state[step.id] ? String(state[step.id]) : "—";
}

/* ---- state changes (same mapping as saveStep in the classic form) ---- */
function acceptAnswer(step, value) {
  if (step.type === "text" || step.type === "url" || step.type === "textarea") {
    state[step.id] = String(value).trim();
  } else if (step.type === "select") {
    state[step.id] = value;
    if (step.id === "type") onTypeChange();
    if (step.id === "country") state.timezone = TZ_MAP[value] || "";
  } else if (step.type === "date-range") {
    state.startDate = value.start;
    state.endDate = value.end || value.start;
  } else if (step.type === "edition-range") {
    state.edition = String(value.edition).trim(); state.firstYear = String(value.firstYear).trim();
  }
  // multiselect, sport-specs, tickets and eco are written into state as the visitor chooses
  recordAsked(step);
  advance();
}
function skipStep(step) {
  if (AssistantFlow.canSkip(step)) {
    if (step.type === "text" || step.type === "url" || step.type === "textarea" || step.type === "select") state[step.id] = "";
    else if (step.type === "multiselect") state[step.key || "details"] = [];
    else if (step.type === "edition-range") { state.edition = ""; state.firstYear = ""; }
    else if (step.type === "sport-specs") { state.distancesRaw = []; state.gainRaw = []; state.lossRaw = []; state.difficulty = ""; }
    else if (step.type === "tickets") state.tickets = [];
    else if (step.type === "eco") state.ecoSignals = [];
  }
  recordAsked(step);
  advance();
}
function recordAsked(step) { if (convo.asked.indexOf(step.id) === -1) convo.asked.push(step.id); }
function snapshot() { convo.history.push({ phase: convo.phase, pos: convo.pos, asked: convo.asked.slice(), queue: convo.queue.slice(), returnToReview: convo.returnToReview, state: JSON.parse(JSON.stringify(state)) }); }
// Going back is an undo: the answers return to what they were then (so Back from an edit cancels the edit)
function restoreState(saved) { Object.keys(state).forEach(function(k) { delete state[k]; }); Object.keys(saved).forEach(function(k) { state[k] = saved[k]; }); }
function advance() {
  snapshot();
  if (convo.returnToReview) {
    convo.returnToReview = false;
    // a new type brings its own detail questions (distances, boats...): offer them again instead of going straight back to the review
    convo.phase = convo.editedId === "type" && state.type !== convo.editedFrom ? "ask-more" : "review";
    render(); return;
  }
  convo.pos++;
  if (convo.pos >= convo.queue.length) { convo.phase = convo.phase === "essential" ? "ask-more" : "review"; }
  render();
}
function goBack() {
  var prev = convo.history.pop();
  if (!prev) return;
  // the snapshot taken before the last advance is the state to return to; drop the answers asked after it
  convo.phase = prev.phase; convo.pos = prev.pos; convo.asked = prev.asked; convo.queue = prev.queue; convo.returnToReview = prev.returnToReview; restoreState(prev.state);
  if (convo.phase !== "review" && convo.phase !== "ask-more" && current()) { convo.asked = convo.asked.filter(function(id) { return id !== current().id; }); }
  render();
}
function chooseMore(yes) {
  snapshot();
  if (yes) { convo.queue = AssistantFlow.detailQueue(); convo.pos = 0; convo.phase = convo.queue.length ? "details" : "review"; } else { convo.phase = "review"; }
  render();
}
function goReview() { snapshot(); convo.returnToReview = false; convo.phase = "review"; render(); }
function editStep(step) {
  snapshot();
  convo.asked = convo.asked.filter(function(id) { return id !== step.id; });
  convo.queue = [step]; convo.pos = 0; convo.phase = "details"; convo.returnToReview = true; convo.editedId = step.id; convo.editedFrom = state.type;
  render();
}

/* ---- drawing ---- */
function bubble(kind, text, hint) {
  var b = el("div", "bubble bubble--" + kind);
  b.appendChild(document.createTextNode(text));
  if (hint) b.appendChild(el("span", "bubble-hint", hint));
  return b;
}
function questionBubble(step) {
  return bubble("bot", label(step.question), step.hint ? label(step.hint) : "");
}
function button(act, text, cls, onClick) {
  var b = el("button", cls || "btn", text); b.type = "button"; b.setAttribute("data-act", act); b.addEventListener("click", onClick); return b;
}
function chip(value, text, onClick, act) {
  var c = el("button", "chip", text); c.type = "button"; if (value) c.setAttribute("data-value", value); if (act) c.setAttribute("data-act", act); c.addEventListener("click", onClick); return c;
}
function backButton() { return convo.history.length ? button("back", LABELS.back[lang] || LABELS.back.en, "btn btn--ghost", goBack) : null; }

function inputFor(step) {
  var box = el("div", "chat-row");
  var okBtn = null;
  var q = label(step.question);
  function row(buttons) { buttons.forEach(function(b) { if (b) box.appendChild(b); }); }
  if (step.type === "text" || step.type === "url" || step.type === "textarea") {
    var f = step.type === "textarea" ? el("textarea", "step-input step-textarea") : el("input", "step-input");
    if (step.type !== "textarea") f.type = step.type === "url" ? "url" : "text";
    f.id = "chatField"; f.value = state[step.id] || ""; f.setAttribute("aria-label", q); f.setAttribute("placeholder", label(A_LABELS.placeholder)); f.autocomplete = "off";
    okBtn = button("ok", label(A_LABELS.ok), "btn", function() { acceptAnswer(step, f.value); });
    var sync = function() { okBtn.disabled = !f.value.trim(); };
    f.addEventListener("input", sync);
    f.addEventListener("keydown", function(e) { if (e.key === "Enter" && step.type !== "textarea" && !okBtn.disabled) { e.preventDefault(); okBtn.click(); } });
    box.appendChild(f); sync();
    row([backButton(), AssistantFlow.canSkip(step) ? button("skip", LABELS.skip[lang] || LABELS.skip.en, "btn btn--ghost", function() { skipStep(step); }) : null, okBtn]);
  } else if (step.type === "date-range") {
    var wrap = el("div", "date-row");
    function dateField(id, lbl, val) { var d = el("div"); d.appendChild(el("div", "date-label", label(lbl))); var i = el("input", "step-input"); i.type = "date"; i.id = id; i.value = val || ""; i.setAttribute("aria-label", label(lbl)); d.appendChild(i); wrap.appendChild(d); return i; }
    var s = dateField("chatStart", A_LABELS.start, state.startDate), e2 = dateField("chatEnd", A_LABELS.end, state.endDate);
    okBtn = button("ok", label(A_LABELS.ok), "btn", function() { acceptAnswer(step, { start: s.value, end: e2.value }); });
    var syncD = function() { okBtn.disabled = !s.value; };
    s.addEventListener("input", syncD); syncD();
    box.className = "chat-input"; box.appendChild(wrap);
    var r2 = el("div", "chat-row"); [backButton(), okBtn].forEach(function(b) { if (b) r2.appendChild(b); }); box.appendChild(r2);
  } else if (step.type === "edition-range") {
    var er = el("div", "date-row");
    function numField(id, lbl, min, max, val) { var d = el("div"); d.appendChild(el("div", "date-label", label(lbl))); var i = el("input", "step-input"); i.type = "number"; i.min = min; i.max = max; i.id = id; i.value = val || ""; i.setAttribute("aria-label", label(lbl)); d.appendChild(i); er.appendChild(d); return i; }
    var en = numField("chatEdition", A_LABELS.edition, "1", "999", state.edition), fy = numField("chatFirstYear", A_LABELS.firstYear, "1900", "2100", state.firstYear);
    okBtn = button("ok", label(A_LABELS.ok), "btn", function() { acceptAnswer(step, { edition: en.value, firstYear: fy.value }); });
    var syncE = function() { okBtn.disabled = !(en.value || fy.value); };
    en.addEventListener("input", syncE); fy.addEventListener("input", syncE); syncE();
    box.className = "chat-input"; box.appendChild(er);
    var r4 = el("div", "chat-row"); [backButton(), button("skip", LABELS.skip[lang] || LABELS.skip.en, "btn btn--ghost", function() { skipStep(step); }), okBtn].forEach(function(b) { if (b) r4.appendChild(b); }); box.appendChild(r4);
  } else if (step.type === "multiselect" || step.type === "eco") {
    box.className = "chat-input";
    var isEco = step.type === "eco", key = step.key || "details";
    var list = isEco ? state.ecoSignals : (state[key] = state[key] || []);
    var opts2 = isEco ? ECO_CRITERIA.map(function(c) { return c.id; }) : (optionsOf(step) || []);
    var chips2 = el("div", "chips");
    opts2.forEach(function(o) {
      var text = isEco ? label(ECO_CRITERIA.filter(function(c) { return c.id === o; })[0].label) : multiLabel(step, o);
      var cp = chip(o, text, function() {
        var idx = list.indexOf(o);
        if (idx === -1) { list.push(o); cp.classList.add("selected"); } else { list.splice(idx, 1); cp.classList.remove("selected"); }
        cp.setAttribute("aria-pressed", String(list.indexOf(o) !== -1)); okBtn.disabled = !list.length;
      });
      if (list.indexOf(o) !== -1) cp.classList.add("selected");
      cp.setAttribute("aria-pressed", String(list.indexOf(o) !== -1));
      chips2.appendChild(cp);
    });
    box.appendChild(chips2);
    okBtn = button("ok", label(A_LABELS.ok), "btn", function() { acceptAnswer(step); });
    okBtn.disabled = !list.length;
    var r5 = el("div", "chat-row"); [backButton(), button("skip", LABELS.skip[lang] || LABELS.skip.en, "btn btn--ghost", function() { skipStep(step); }), okBtn].forEach(function(b) { if (b) r5.appendChild(b); }); box.appendChild(r5);
  } else if (step.type === "tickets") {
    box.className = "chat-input";
    TICKET_PLATFORMS.forEach(function(p) {
      var existing = state.tickets.filter(function(t) { return t.name === p.name; })[0];
      var trow = el("div", "ticket-row");
      var tb = chip("", p.name, function() {
        var cur = state.tickets.filter(function(t) { return t.name === p.name; })[0];
        if (cur) { state.tickets = state.tickets.filter(function(t) { return t.name !== p.name; }); tb.classList.remove("selected"); tin.classList.remove("visible"); tin.value = ""; }
        else { var u = p.name === "Website" && state.website ? state.website : ""; state.tickets.push({ name: p.name, url: u }); tb.classList.add("selected"); tin.classList.add("visible"); tin.value = u; tin.focus(); }
        tb.setAttribute("aria-pressed", String(!cur)); okBtn.disabled = !state.tickets.length;
      });
      tb.setAttribute("data-platform", p.name); tb.setAttribute("aria-pressed", String(!!existing)); if (existing) tb.classList.add("selected");
      var tin = el("input", "platform-url step-input" + (existing ? " visible" : "")); tin.type = "url"; tin.setAttribute("data-platform", p.name); tin.placeholder = p.placeholder; tin.value = existing ? existing.url : "";
      tin.setAttribute("aria-label", p.name + " URL");
      tin.addEventListener("input", function() { var cur = state.tickets.filter(function(t) { return t.name === p.name; })[0]; if (cur) cur.url = tin.value.trim(); });
      trow.appendChild(tb); trow.appendChild(tin); box.appendChild(trow);
    });
    okBtn = button("ok", label(A_LABELS.ok), "btn", function() { acceptAnswer(step); });
    okBtn.disabled = !state.tickets.length;
    var r6 = el("div", "chat-row"); [backButton(), button("skip", LABELS.skip[lang] || LABELS.skip.en, "btn btn--ghost", function() { skipStep(step); }), okBtn].forEach(function(b) { if (b) r6.appendChild(b); }); box.appendChild(r6);
  } else if (step.type === "sport-specs") {
    box.className = "chat-input";
    state.distancesRaw = state.distancesRaw || []; state.gainRaw = state.gainRaw || []; state.lossRaw = state.lossRaw || [];
    var rows = state.distancesRaw.length ? state.distancesRaw.length : 1;
    var read = function() {
      var col = function(sel) { return Array.prototype.map.call(box.querySelectorAll(sel), function(i) { return i.value; }); };
      state.distancesRaw = col(".dist-input"); state.gainRaw = col(".gain-input"); state.lossRaw = col(".loss-input");
      okBtn.disabled = !(state.distancesRaw.some(Boolean) || state.gainRaw.some(Boolean) || state.lossRaw.some(Boolean) || state.difficulty);
    };
    var holder = el("div");
    for (var ri = 0; ri < rows; ri++) {
      (function(i) {
        var dr = el("div", "dist-row");
        function num(cls, ph, lbl, val, step_) { var n = el("input", "step-input " + cls); n.type = "number"; n.min = cls === "dist-input" ? "0.001" : "1"; n.max = cls === "dist-input" ? "1000" : "9000"; n.step = step_; n.placeholder = ph; n.value = val || ""; n.setAttribute("aria-label", lbl); n.addEventListener("input", read); return n; }
        dr.appendChild(num("dist-input", "km", label(SPEC_LABELS.distance), state.distancesRaw[i], "any"));
        dr.appendChild(num("gain-input", "D+", label(SPEC_LABELS.gain), state.gainRaw[i], "1"));
        dr.appendChild(num("loss-input", "D-", label(SPEC_LABELS.loss), state.lossRaw[i], "1"));
        if (rows > 1) dr.appendChild(button("del-dist", "×", "btn btn--ghost", function() { read(); state.distancesRaw.splice(i, 1); state.gainRaw.splice(i, 1); state.lossRaw.splice(i, 1); render(); })).setAttribute("aria-label", label(A_LABELS.delDist));
        holder.appendChild(dr);
      })(ri);
    }
    box.appendChild(holder);
    if (rows < 5) box.appendChild(button("add-dist", label(A_LABELS.addDist), "btn btn--ghost", function() { read(); if (!state.distancesRaw.length) { state.distancesRaw = [""]; state.gainRaw = [""]; state.lossRaw = [""]; } state.distancesRaw.push(""); state.gainRaw.push(""); state.lossRaw.push(""); render(); }));
    var df = el("select", "step-input"); df.id = "chatDifficulty"; df.setAttribute("aria-label", label(SPEC_LABELS.difficulty));
    var dblank = el("option", "", label(SPEC_LABELS.difficulty) + " —"); dblank.value = ""; df.appendChild(dblank);
    ["easy", "medium", "hard"].forEach(function(d) { var o = el("option", "", label(SPEC_LABELS[d])); o.value = d; df.appendChild(o); });
    df.value = state.difficulty || ""; df.addEventListener("change", function() { state.difficulty = df.value; read(); });
    box.appendChild(df);
    okBtn = button("ok", label(A_LABELS.ok), "btn", function() { read(); acceptAnswer(step); });
    var r7 = el("div", "chat-row"); [backButton(), button("skip", LABELS.skip[lang] || LABELS.skip.en, "btn btn--ghost", function() { skipStep(step); }), okBtn].forEach(function(b) { if (b) r7.appendChild(b); }); box.appendChild(r7);
    read();
  } else if (step.type === "select") {
    var opts = optionsOf(step) || [];
    if (opts.length > 12) {
      var sel = el("select", "step-input"); sel.id = "chatField"; sel.setAttribute("aria-label", q);
      var blank = el("option", "", label(A_LABELS.choose)); blank.value = ""; sel.appendChild(blank);
      opts.forEach(function(o) { var op = el("option", "", optionLabel(step, o)); op.value = o; sel.appendChild(op); });
      sel.value = state[step.id] || "";
      okBtn = button("ok", label(A_LABELS.ok), "btn", function() { acceptAnswer(step, sel.value); });
      var syncS = function() { okBtn.disabled = !sel.value; };
      sel.addEventListener("change", syncS); syncS();
      box.appendChild(sel);
      row([backButton(), AssistantFlow.canSkip(step) ? button("skip", LABELS.skip[lang] || LABELS.skip.en, "btn btn--ghost", function() { skipStep(step); }) : null, okBtn]);
    } else {
      box.className = "chat-input";
      var chips = el("div", "chips");
      opts.forEach(function(o) { chips.appendChild(chip(o, optionLabel(step, o), function() { acceptAnswer(step, o); })); });
      box.appendChild(chips);
      var r3 = el("div", "chat-row"); [backButton(), AssistantFlow.canSkip(step) ? button("skip", LABELS.skip[lang] || LABELS.skip.en, "btn btn--ghost", function() { skipStep(step); }) : null].forEach(function(b) { if (b) r3.appendChild(b); }); box.appendChild(r3);
    }
  }
  return box;
}

function reviewRows(readonly) {
  var wrap = el("div", "review");
  AssistantFlow.summary().forEach(function(r) {
    if (!r.answered) return;
    var row = el("div", "review-row"); row.setAttribute("data-id", r.id);
    row.appendChild(el("span", "review-label", fieldLabel(r.id)));
    row.appendChild(el("span", "review-value", answerText(r.step)));
    if (!readonly) row.appendChild(button("edit", label(A_LABELS.edit), "btn btn--ghost", function() { editStep(r.step); }));
    wrap.appendChild(row);
  });
  return wrap;
}

function announce(text) { var live = document.getElementById("chatLive"); if (live) live.textContent = text; }

function render() {
  var chat = document.getElementById("chat"), input = document.getElementById("chatInput"), prog = document.getElementById("chatProgress");
  if (!chat || !input) return;
  chat.textContent = ""; input.textContent = ""; input.removeAttribute("data-step"); input.removeAttribute("data-arrive");
  if (convo.arrival === 0 || convo.arrival === 1) {
    if (convo.arrival === 1) chat.appendChild(bubble("bot", label(A_LABELS.intro)));
    chat.appendChild(typingBubble()); markNew(chat);
    if (prog) { prog.max = AssistantFlow.essentialQueue().length; prog.value = 1; prog.setAttribute("aria-label", label(A_LABELS.progress).replace("{n}", "1")); }
    return;
  }
  var quiet = convo.quiet, arrivalEnd = convo.arrival === 2;
  convo.quiet = false; convo.arrival = -1;
  chat.appendChild(bubble("bot", label(A_LABELS.intro)));
  convo.asked.forEach(function(id) {
    var st = stepById(id); if (!st) return;
    chat.appendChild(questionBubble(st)); chat.appendChild(bubble("me", answerText(st)));
  });
  var first = null, said = "";
  if (convo.phase === "essential" || convo.phase === "details") {
    var step = current();
    chat.appendChild(questionBubble(step)); said = label(step.question);
    input.appendChild(inputFor(step)); input.setAttribute("data-step", step.id);
    if (convo.phase === "details" && !convo.returnToReview) {
      var rr = el("div", "chat-row"); rr.appendChild(button("review", label(A_LABELS.reviewNow), "btn btn--ghost", goReview)); input.appendChild(rr);
    }
  } else if (convo.phase === "ask-more") {
    chat.appendChild(bubble("bot", label(A_LABELS.moreAsk))); said = label(A_LABELS.moreAsk);
    var chips = el("div", "chips");
    chips.appendChild(chip("", label(A_LABELS.moreYes), function() { chooseMore(true); }, "more-yes"));
    chips.appendChild(chip("", label(A_LABELS.moreNo), function() { chooseMore(false); }, "more-no"));
    input.appendChild(chips);
    var bk = backButton(); if (bk) input.appendChild(bk);
  } else if (convo.phase === "review") {
    var bb = bubble("bot", label(A_LABELS.reviewTitle)); bb.appendChild(reviewRows(convo.status === "sent")); chat.appendChild(bb); said = label(A_LABELS.reviewTitle);
    if (convo.status === "sent") {
      var done = bubble("bot", LABELS.sentTitle[lang] || LABELS.sentTitle.en, LABELS.sentHint[lang] || LABELS.sentHint.en); done.classList.add("chat-sent"); done.setAttribute("tabindex", "-1"); chat.appendChild(done); said = done.textContent; first = done;
    } else {
      if (convo.status === "error") { chat.appendChild(el("p", "chat-error", LABELS[convo.errorKey][lang] || LABELS[convo.errorKey].en)); }
      var send = button("send", convo.status === "sending" ? (LABELS.sending[lang] || LABELS.sending.en) : (LABELS.submit[lang] || LABELS.submit.en), "btn btn--send", submitAssistant);
      send.disabled = convo.status === "sending"; input.appendChild(send);
      var bk2 = backButton(); if (bk2) input.appendChild(bk2);
    }
  }
  if (prog) {
    var total = AssistantFlow.essentialQueue().length + (convo.phase === "details" || convo.phase === "review" ? AssistantFlow.detailQueue().length : 0);
    var n = Math.min(convo.asked.length + 1, total);
    prog.max = total; prog.value = convo.phase === "review" ? total : n;
    prog.setAttribute("aria-label", label(A_LABELS.progress).replace("{n}", String(n)));
  }
  markNew(chat);
  if (arrivalEnd) input.setAttribute("data-arrive", "");
  announce(said);
  first = first || input.querySelector("input, select, textarea, .chip, button");
  // On arrival the focus stays put: a phone keyboard would open at once and hide the conversation starting
  if (first && typeof first.focus === "function" && !quiet) first.focus({ preventScroll: false });
  if (arrivalEnd && current() && current().id === "name") { var nf = document.getElementById("chatField"); if (nf) cyclePlaceholder(nf); }
}

/* ---- sending: same Worker and payload as the form, plus the channel ---- */
function submitAssistant() {
  if (convo.status === "sending" || convo.status === "sent") return;
  convo.status = "sending"; render();
  var body = buildPayload(); body.channel = "assistant";
  fetch("/api/suggest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then(function(res) {
      if (res.status === 201) { convo.status = "sent"; } else { convo.status = "error"; convo.errorKey = res.status === 429 ? "rateLimited" : "errorHint"; }
      render();
    })
    .catch(function() { convo.status = "error"; convo.errorKey = "errorHint"; render(); });
}

function startConversation() {
  convo.phase = "essential"; convo.queue = AssistantFlow.essentialQueue(); convo.pos = 0; convo.asked = []; convo.history = []; convo.status = "idle"; convo.shown = 0;
  if (reduceMotion()) { convo.arrival = -1; convo.quiet = true; render(); return; }
  convo.arrival = 0; render();
  setTimeout(function() {
    convo.arrival = 1; render();
    setTimeout(function() { convo.arrival = 2; convo.quiet = true; render(); }, 850);
  }, 750);
}

// A language change redraws the conversation in the new language (answers are kept)
var baseSetLang = window.setLang;
window.setLang = function(l) { if (baseSetLang) baseSetLang(l); lang = l; render(); };

document.addEventListener("DOMContentLoaded", startConversation);
