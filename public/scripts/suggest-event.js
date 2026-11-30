/* suggest-event.js — caribbean.countdowns.co */
var LANGS = ["en", "fr", "kr", "es"];
var lang  = localStorage.getItem("lang") || "en";

var TZ_MAP = {
  "Antigua and Barbuda":    "America/Antigua",
  "Anguilla":               "America/Anguilla",
  "Aruba":                  "America/Aruba",
  "Barbados":               "America/Barbados",
  "Bonaire":                "America/Curacao",
  "British Virgin Islands": "America/Tortola",
  "Cayman Islands":         "America/Cayman",
  "Curaçao":                "America/Curacao",
  "Dominica":               "America/Dominica",
  "Grenada":                "America/Grenada",
  "Guadeloupe":             "America/Guadeloupe",
  "La Désirade":            "America/Guadeloupe",
  "Les Saintes":            "America/Guadeloupe",
  "Marie-Galante":          "America/Guadeloupe",
  "Martinique":             "America/Martinique",
  "Montserrat":             "America/Montserrat",
  "Saba":                   "America/Curacao",
  "St. Barth":              "America/St_Barthelemy",
  "Saint Kitts and Nevis":  "America/St_Kitts",
  "Saint Lucia":            "America/St_Lucia",
  "Saint Martin":           "America/Martinique",
  "Saint Vincent and the Grenadines": "America/St_Vincent",
  "Sint Maarten":           "America/Lower_Princes",
  "Sint Eustatius":         "America/Curacao",
  "Tobago":                 "America/Port_of_Spain",
  "Trinidad":               "America/Port_of_Spain",
  "Trinidad and Tobago":    "America/Port_of_Spain",
  "Turks and Caicos Islands": "America/Grand_Turk",
  "U.S. Virgin Islands":    "America/Virgin",
  "Bahamas":                "America/Nassau",
  "Bermuda":                "Atlantic/Bermuda",
  "Cuba":                   "America/Havana",
  "Dominican Republic":     "America/Santo_Domingo",
  "Haiti":                  "America/Port-au-Prince",
  "Jamaica":                "America/Jamaica",
  "Puerto Rico":            "America/Puerto_Rico",
  "French Guiana":          "America/Cayenne",
  "Suriname":               "America/Paramaribo",
};
var COUNTRIES = Object.keys(TZ_MAP);

// The "details" choices depend on the type (values taken from the 2024-2027 data), so a running event never offers "multihull".
var DETAILS_BY_TYPE = {
  music:    ["rap","afro","dancehall","shatta","zouk","kompa","jazz","blues","soul","reggae","calypso","steelpan","soca","bouyon","roots","electro"],
  carnival: ["carnival","calypso","soca","reggae","steelpan","cultural"],
  sport:    ["running","trail","marathon","cycling","triathlon","swimming","hiking","sport fishing","deep-sea fishing","tournament","competition","team sport","water sport","multi-sport","fair","women only"],
  sailing:  ["regatta","transatlantic","dinghy racing","competition","water sport"],
  art:      ["cinema","theatre","graffiti","literary arts","market","fair","exhibition"],
  culture:  ["cultural","flower","market","fair","exhibition"],
  food:     ["cultural","market","fair"],
  other:    ["fundraiser","market","fair","exhibition"]
};
// Display labels of the three kinds of event that need a translation (the other details are shown as their English value, as before)
var DETAIL_LABELS = {
  market:     { en:"Market",     fr:"Marché",                      kr:"Mache",                         es:"Mercado" },
  fair:       { en:"Fair",       fr:"Foire / salon commercial",    kr:"Foir / salon komèsyal",         es:"Feria / salón comercial" },
  exhibition: { en:"Exhibition", fr:"Exposition / salon d'art",    kr:"Ekspozisyon / salon atizay",    es:"Exposición / salón de arte" }
};
// Sport and sailing fields (spec specs/2026-11-29-event-sport-sailing-fields-design.md): all optional, sent only for the right type
var BOAT_IDS = ["dinghy","optimist","ilca","catamaran","multihull","monohull","traditional"];
var BOAT_LABELS = {
  dinghy:      { en:"Dinghy",               fr:"Dériveur",              kr:"Dériveur",            es:"Deriva" },
  optimist:    { en:"Optimist",             fr:"Optimist",              kr:"Optimist",            es:"Optimist" },
  ilca:        { en:"ILCA",                 fr:"ILCA",                  kr:"ILCA",                es:"ILCA" },
  catamaran:   { en:"Catamaran",            fr:"Catamaran",             kr:"Katamaran",           es:"Catamarán" },
  multihull:   { en:"Multihull",            fr:"Multicoque",            kr:"Miltikok",            es:"Multicasco" },
  monohull:    { en:"Monohull",             fr:"Monocoque",             kr:"Monokok",             es:"Monocasco" },
  traditional: { en:"Traditional sailboats",fr:"Voiliers traditionnels",kr:"Vwalye tradisyonèl",  es:"Veleros tradicionales" }
};
var SPEC_LABELS = {
  distance:  { en:"Distance (km)",              fr:"Distance (km)",               kr:"Distans (km)",              es:"Distancia (km)" },
  addDist:   { en:"+ Add a distance",           fr:"+ Ajouter une distance",      kr:"+ Ajoute yon distans",      es:"+ Añadir una distancia" },
  removeDist:{ en:"Remove this distance",       fr:"Retirer cette distance",      kr:"Retire distans sa a",       es:"Quitar esta distancia" },
  gain:      { en:"Elevation gain D+ (m)",      fr:"Dénivelé positif D+ (m)",     kr:"Wotè D+ (mèt)",             es:"Desnivel positivo D+ (m)" },
  loss:      { en:"Elevation loss D- (m)",      fr:"Dénivelé négatif D- (m)",     kr:"Desant D- (mèt)",           es:"Desnivel negativo D- (m)" },
  difficulty:{ en:"Difficulty",                 fr:"Difficulté",                  kr:"Difikilté",                 es:"Dificultad" },
  easy:      { en:"Easy",                       fr:"Facile",                      kr:"Fasil",                     es:"Fácil" },
  medium:    { en:"Medium",                     fr:"Moyen",                       kr:"Mwayen",                    es:"Media" },
  hard:      { en:"Hard",                       fr:"Difficile",                   kr:"Difisil",                   es:"Difícil" }
};
function tx(o) { return o[lang] || o.en; }

var TICKET_PLATFORMS = [
  { name: "Website",           placeholder: "https://..." },
  { name: "Bizouk",            placeholder: "https://www.bizouk.com/events/..." },
  { name: "Kiwol",             placeholder: "https://www.kiwol.com/..." },
  { name: "Billetweb",         placeholder: "https://www.billetweb.fr/..." },
  { name: "4 Circles Tickets", placeholder: "https://4circlestickets.com/..." },
  { name: "Sabouj",            placeholder: "https://sabouj.fr/..." },
  { name: "Other",             placeholder: "https://..." },
];

var ECO_CRITERIA = [
  { id: "transport",  label: { en: "Shared transport organized (shuttle, carpool)",  fr: "Transport partagé organisé (navette, covoiturage)",      kr: "Transpò patajé òganize (navèt, covwatiraj)",           es: "Transporte compartido organizado (lanzadera, carpool)" } },
  { id: "no_plastic", label: { en: "Single-use plastic banned on site",              fr: "Plastique à usage unique interdit sur le site",           kr: "Plastik itilizasyon inikal entèdi sou sit",            es: "Plástico de un solo uso prohibido en el recinto" } },
  { id: "reusable",   label: { en: "Reusable cups and plates used",                  fr: "Gobelets et assiettes réutilisables utilisés",            kr: "Gode ak asyèt reutilizab itilize",                    es: "Vasos y platos reutilizables utilizados" } },
  { id: "water",      label: { en: "Free water refill stations on site",             fr: "Points de recharge d'eau gratuits sur le site",           kr: "Estasyon ranplisman dlo gratis sou sit",               es: "Puntos de recarga de agua gratuitos en el recinto" } },
  { id: "ngo",        label: { en: "Partners with an environmental NGO",             fr: "Partenariat avec une ONG environnementale",               kr: "Patnè ak yon ONG anviwonmantal",                      es: "Socio de una ONG medioambiental" } },
];

var LABELS = {
  back:        { en: "← Back",            fr: "← Retour",                    kr: "← Retounen",       es: "← Volver" },
  next:        { en: "Next →",            fr: "Suivant →",                    kr: "Swivan →",          es: "Siguiente →" },
  skip:        { en: "Skip →",            fr: "Passer →",                     kr: "Pase →",            es: "Omitir →" },
  done:        { en: "✓ All done!",       fr: "✓ C'est fait !",               kr: "✓ Fini !",          es: "✓ ¡Listo!" },
  doneHint:    { en: "Click below to submit your suggestion — nothing else is sent.",
                 fr: "Cliquez ci-dessous pour envoyer votre suggestion — rien d'autre n'est transmis.",
                 kr: "Klike anba a pou voye sijesyon ou an — nou pa voye anyen ankò.",
                 es: "Haz clic abajo para enviar tu sugerencia — no se transmite nada más." },
  submit:      { en: "Submit suggestion", fr: "Envoyer la suggestion",        kr: "Voye sijesyon an",  es: "Enviar la sugerencia" },
  sending:     { en: "Sending…",          fr: "Envoi…",                       kr: "Voye…",             es: "Enviando…" },
  sentTitle:   { en: "✓ Suggestion sent!", fr: "✓ Suggestion envoyée !",      kr: "✓ Sijesyon voye !", es: "✓ ¡Sugerencia enviada!" },
  sentHint:    { en: "We review suggestions within a few days. Thanks!",
                 fr: "Nous examinons les suggestions sous quelques jours. Merci !",
                 kr: "Nou egzamine sijesyon yo nan kèk jou. Mèsi !",
                 es: "Revisamos las sugerencias en unos días. ¡Gracias!" },
  errorHint:   { en: "Something went wrong — please try again.",
                 fr: "Une erreur s'est produite — veuillez réessayer.",
                 kr: "Gen yon erè — tanpri eseye ankò.",
                 es: "Algo salió mal — inténtalo de nuevo." },
  rateLimited: { en: "Too many submissions — try again in a minute.",
                 fr: "Trop de soumissions — réessayez dans une minute.",
                 kr: "Twòp soumisyon — eseye ankò nan yon minit.",
                 es: "Demasiados envíos — inténtalo en un minuto." },
  retry:       { en: "Retry",             fr: "Réessayer",                    kr: "Eseye ankò",        es: "Reintentar" },
};

var STEPS = [
  { id:"name",        required:true,  type:"text",
    question:{ en:"What's the name of the event?",        fr:"Quel est le nom de l'événement ?",       kr:"Ki jan yo rele évènman an ?",        es:"¿Cuál es el nombre del evento?" },
    hint:    { en:"e.g. ADI Music Festival",              fr:"ex. ADI Music Festival",                  kr:"egz. ADI Music Festival",             es:"ej. ADI Music Festival" } },
  { id:"website",     required:false, type:"url",
    question:{ en:"What's the website URL?",              fr:"Quelle est l'URL du site web ?",          kr:"Ki URL sit web la ?",                 es:"¿Cuál es la URL del sitio web?" },
    hint:    { en:"Leave blank if none",                  fr:"Laissez vide si aucun",                   kr:"Kite vid si pa gen youn",             es:"Dejar en blanco si no hay" } },
  { id:"description", required:false, type:"textarea",
    question:{ en:"Describe the event in one sentence.",  fr:"Décrivez l'événement en une phrase.",     kr:"Dekri évènman an an yon fraz.",        es:"Describe el evento en una frase." },
    hint:    { en:"Keep it short — one sentence",        fr:"Court et précis — une phrase",             kr:"Kout — yon fraz",                     es:"Breve — una frase" } },
  { id:"dates",       required:true,  type:"date-range",
    question:{ en:"When does it take place?",             fr:"Quand se déroule-t-il ?",                 kr:"Ki lè li fèt ?",                      es:"¿Cuándo tiene lugar?" },
    hint:    { en:"Same date for both if it's a single day", fr:"Même date si c'est un seul jour",     kr:"Menm dat si se yon sèl jou",          es:"La misma fecha si es un solo día" } },
  { id:"country",     required:true,  type:"select",      options:COUNTRIES,
    question:{ en:"Where does it take place?",            fr:"Où se déroule-t-il ?",                    kr:"Kote li fèt ?",                       es:"¿Dónde tiene lugar?" },
    hint:    { en:"Timezone is set automatically",        fr:"Le fuseau horaire est défini automatiquement", kr:"Fizo orè a regle otomatikman",   es:"La zona horaria se establece automáticamente" } },
  { id:"city",        required:false, type:"text",
    question:{ en:"Which city or area?",                  fr:"Quelle ville ou zone ?",                  kr:"Ki vil oswa zòn ?",                   es:"¿Qué ciudad o zona?" },
    hint:    { en:"e.g. Le Moule (blank if island-wide)", fr:"ex. Le Moule (vide si à l'échelle de l'île)", kr:"egz. Le Moule (kite vid si nan tout zile a)", es:"ej. Le Moule (en blanco si es en toda la isla)" } },
  { id:"edition",     required:false, type:"edition-range",
    question:{ en:"Is this a recurring event?",           fr:"Est-ce un événement récurrent ?",         kr:"Èske se yon évènman rekiran ?",       es:"¿Es un evento recurrente?" },
    hint:    { en:"Leave blank if this is the first edition", fr:"Laissez vide si c'est la première édition", kr:"Kite vid si se premye edisyon an", es:"Deja en blanco si es la primera edición" } },
  { id:"attendance",  required:false, type:"select",
    options:["under_200","200_1000","1000_plus"],
    optionLabels:{
      "under_200":  { en:"Under 200",   fr:"Moins de 200", kr:"Mwens pase 200", es:"Menos de 200" },
      "200_1000":   { en:"200 – 1,000", fr:"200 – 1 000",  kr:"200 – 1 000",    es:"200 – 1.000" },
      "1000_plus":  { en:"1,000+",      fr:"1 000+",       kr:"1 000+",         es:"1.000+" },
    },
    question:{ en:"Estimated public attendance?",         fr:"Fréquentation publique estimée ?",        kr:"Estimasyon kantite piblik ?",         es:"¿Asistencia de público estimada?" },
    hint:    { en:"Visitors/spectators, not participants. Leave blank if unsure.", fr:"Visiteurs/spectateurs, pas les participants. Laissez vide si incertain.", kr:"Vizitè/spektatè, pa patisipan yo. Kite vid si ou pa sèten.", es:"Visitantes/espectadores, no participantes. Deja en blanco si no estás seguro." } },
  { id:"organizer",   required:false, type:"select",
    options:["association","company","municipality","media","individual"],
    optionLabels:{
      "association":  { en:"Association / NGO",           fr:"Association / ONG",            kr:"Asosyasyon / ONG",        es:"Asociación / ONG" },
      "company":       { en:"Company",                     fr:"Entreprise",                    kr:"Konpayi",                 es:"Empresa" },
      "municipality":  { en:"Municipality / government",   fr:"Municipalité / collectivité",   kr:"Minisipalite / gouvènman", es:"Municipio / gobierno" },
      "media":         { en:"Media outlet",                fr:"Média",                          kr:"Medya",                   es:"Medio de comunicación" },
      "individual":    { en:"Informal / individual",       fr:"Informel / particulier",        kr:"Enfòmèl / patikilye",     es:"Informal / particular" },
    },
    question:{ en:"Who organizes this event?",             fr:"Qui organise cet événement ?",            kr:"Ki moun ki òganize évènman sa a ?",   es:"¿Quién organiza este evento?" },
    hint:    { en:"",                                     fr:"",                                        kr:"",                                    es:"" } },
  { id:"type",        required:true,  type:"select",
    // Same values as the homepage filter (eventTypes in src/pages/index.astro) and the suggest Worker (TYPES):
    // a type that is not listed there matches no filter chip. Labels are the ones of the filter chips.
    options:["music","sport","sailing","art","carnival","culture","food","other"],
    optionLabels:{
      "music":   { en:"Music",   fr:"Musique",     kr:"Mizik",     es:"Música" },
      "sport":   { en:"Sport",   fr:"Sport",       kr:"Spo",       es:"Deporte" },
      "sailing": { en:"Sailing", fr:"Voile",       kr:"Vwal",      es:"Vela" },
      "art":     { en:"Art",     fr:"Art",         kr:"Atizay",    es:"Arte" },
      "carnival":{ en:"Carnival",fr:"Carnaval",    kr:"Kanaval",   es:"Carnaval" },
      "culture": { en:"Culture", fr:"Culture",     kr:"Kilti",     es:"Cultura" },
      "food":    { en:"Food",    fr:"Gastronomie", kr:"Bon manjé", es:"Gastronomía" },
      "other":   { en:"Other",   fr:"Autre",       kr:"Le restan", es:"Otro" },
    },
    question:{ en:"What type of event is it?",            fr:"Quel type d'événement est-ce ?",          kr:"Ki kalité évènman li ye ?",            es:"¿Qué tipo de evento es?" },
    hint:    { en:"",                                     fr:"",                                        kr:"",                                    es:"" } },
  { id:"details",     required:false, type:"multiselect", options:function() { return DETAILS_BY_TYPE[state.type] || []; },
    question:{ en:"Event details (genres, activities...)",   fr:"Détails de l'événement (genres, activités...)", kr:"Détay évènman an (jan mizik, aktivite...)", es:"Detalles del evento (géneros, actividades...)" },
    hint:    { en:"Select all that apply",                fr:"Sélectionnez tout ce qui s'applique",     kr:"Chwazi tout sa ki aplike",            es:"Selecciona todos los que apliquen" } },
  { id:"sportSpecs",  required:false, type:"sport-specs", when:function() { return state.type === "sport"; },
    question:{ en:"Distances, elevation and difficulty (if any)", fr:"Distances, dénivelé et difficulté (le cas échéant)", kr:"Distans, wotè ak difikilté (si genyen)", es:"Distancias, desnivel y dificultad (si existen)" },
    hint:    { en:"Add each distance in km (10, 21.1...). Leave blank what you don't know.", fr:"Ajoutez chaque distance en km (10 ; 21,1...). Laissez vide ce que vous ne savez pas.", kr:"Ajoute chak distans an km (10, 21.1...). Kite vid sa ou pa konnen.", es:"Añade cada distancia en km (10; 21,1...). Deja en blanco lo que no sepas." } },
  { id:"boatClasses", required:false, type:"multiselect", key:"boatClasses", options:BOAT_IDS, optionLabels:BOAT_LABELS, when:function() { return state.type === "sailing"; },
    question:{ en:"Which boat classes can take part?", fr:"Quelles catégories de bateaux peuvent participer ?", kr:"Ki kalité bato ki ka patisipé ?", es:"¿Qué categorías de barcos pueden participar?" },
    hint:    { en:"Select all that apply (leave blank if you don't know)", fr:"Sélectionnez tout ce qui s'applique (vide si vous ne savez pas)", kr:"Chwazi tout sa ki aplike (kite vid si ou pa konnen)", es:"Selecciona todo lo que aplique (vacío si no lo sabes)" } },
  { id:"openToAmateurs", required:false, type:"select", options:["yes","no"], when:function() { return state.type === "sport" || state.type === "sailing"; },
    optionLabels:{
      "yes": { en:"Yes, amateurs can take part",          fr:"Oui, les amateurs peuvent participer",        kr:"Wi, amatè yo ka patisipé",                    es:"Sí, pueden participar aficionados" },
      "no":  { en:"No, licensed or professional only",    fr:"Non, licenciés ou professionnels seulement", kr:"Non, sèlman moun ki gen lisans oswa pwofesyonèl", es:"No, solo federados o profesionales" }
    },
    question:{ en:"Is it open to amateurs?", fr:"Est-ce ouvert aux amateurs ?", kr:"Eske li ouvè pou amatè yo ?", es:"¿Está abierto a aficionados?" },
    hint:    { en:"Leave blank if you don't know", fr:"Laissez vide si vous ne savez pas", kr:"Kite vid si ou pa konnen", es:"Deja en blanco si no lo sabes" } },
  { id:"image",       required:false, type:"url",
    question:{ en:"Do you have an image URL?",            fr:"Avez-vous une URL d'image ?",             kr:"Eske ou gen yon URL imaj ?",           es:"¿Tienes una URL de imagen?" },
    hint:    { en:"Link to a photo (blank if none)",      fr:"Lien vers une photo (vide si aucune)",    kr:"Lyen nan foto a (kite vid si pa gen)", es:"Enlace a una foto (en blanco si no hay)" } },
  { id:"tickets",     required:false, type:"tickets",
    question:{ en:"Where can people buy tickets?",        fr:"Où peut-on acheter des billets ?",        kr:"Ki kote moun ka achte tikè ?",         es:"¿Dónde puede la gente comprar entradas?" },
    hint:    { en:"Select platforms and paste the URL. Leave all blank if free.", fr:"Sélectionnez les plateformes et collez l'URL. Tout vide = gratuit.", kr:"Chwazi platfòm yo epi kole URL. Tout vide = gratis.", es:"Selecciona plataformas y pega la URL. Todo vacío = gratuito." } },
  { id:"register",    required:false, type:"url",
    question:{ en:"Is there a link to register and take part?", fr:"Y a-t-il un lien pour s'inscrire et participer ?", kr:"Eske gen yon lyen pou enskri epi patisipé ?", es:"¿Hay un enlace para inscribirse y participar?" },
    hint:    { en:"For runners, sailors, teams... (blank if none)", fr:"Pour les coureurs, équipages, équipes... (vide si aucun)", kr:"Pou kouréyè, ékip... (kite vid si pa gen)", es:"Para corredores, tripulaciones, equipos... (en blanco si no hay)" } },
  { id:"priceRange",  required:false, type:"text",
    question:{ en:"What's the ticket price range?",       fr:"Quelle est la fourchette de prix des billets ?", kr:"Ki fouchèt pri tikè yo ?",       es:"¿Cuál es el rango de precios de las entradas?" },
    hint:    { en:"e.g. €25-60, or \"Free\"",             fr:"ex. 25-60 €, ou « Gratuit »",             kr:"egz. €25-60, oswa \"Gratis\"",       es:"ej. €25-60, o \"Gratis\"" } },
  { id:"eco",         required:false, type:"eco",
    question:{ en:"Does this festival have any of these practices?",          fr:"Ce festival applique-t-il certaines de ces pratiques ?",       kr:"Èske fèstival sa a gen okenn nan pratik sa yo ?",          es:"¿Este festival tiene alguna de estas prácticas?" },
    hint:    { en:"Select only what you know for certain — skip if unsure",   fr:"Cochez uniquement ce que vous savez avec certitude",           kr:"Chwazi sèlman sa ou konnen avèk sèten — pase si pa sèten", es:"Selecciona solo lo que sepas con certeza — omite si no estás seguro" } },
  { id:"notes",       required:false, type:"textarea",
    question:{ en:"Anything else to tell us?",            fr:"Autre chose à nous dire ?",               kr:"Eske gen lòt bagay ou vle di nou ?",   es:"¿Algo más que quieras decirnos?" },
    hint:    { en:"Anything else useful, e.g. a sustainability page URL (not included in the listing). Please do not enter personal details.", fr:"Autre information utile, par ex. l'URL d'une page durabilité (non incluse dans la fiche). Merci de ne pas saisir de données personnelles.", kr:"Lòt enfòmasyon itil, pa egzanp URL yon paj dirab (pa enkli nan lis la). Souplé pa ekri enfòmasyon pèsonèl.", es:"Cualquier otra información útil, p. ej. la URL de una página de sostenibilidad (no se incluye en el listado). Por favor, no introduzcas datos personales." } },
];

var currentStep = 0;
var state = { details: [], boatClasses: [], distancesRaw: [], tickets: [], ecoSignals: [] };

// Steps shown for the chosen type (the sport and sailing steps only appear for their type)
function activeSteps() { return STEPS.filter(function(s) { return !s.when || s.when(); }); }
// A new type drops what only belongs to the old one, so nothing stale can be sent
function onTypeChange() {
  var allowed = DETAILS_BY_TYPE[state.type] || [];
  state.details = state.details.filter(function(d) { return allowed.indexOf(d) !== -1; });
  if (state.type !== "sport")   { state.distancesRaw = []; state.gainRaw = []; state.lossRaw = []; state.difficulty = ""; }
  if (state.type !== "sailing") { state.boatClasses = []; }
  if (state.type !== "sport" && state.type !== "sailing") { state.openToAmateurs = ""; }
}

function applyLang() {
  LANGS.forEach(function(l) {
    document.querySelectorAll(".t-" + l).forEach(function(el) {
      el.style.display = l === lang ? (el.tagName === "DIV" || el.tagName === "P" ? "block" : "inline") : "none";
    });
  });
  document.documentElement.lang = lang;
  document.querySelectorAll(".lang-btn").forEach(function(btn) {
    btn.classList.toggle("active", btn.getAttribute("data-lang") === lang);
  });
}

window.setLang = function(l) {
  lang = l;
  localStorage.setItem("lang", lang);
  applyLang();
  if (currentStep < activeSteps().length) { renderStep(currentStep); } else { renderFinal(); }
};

function escHtml(s) {
  return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

function updateProgress() {
  var bar = document.getElementById("wizardProgress");
  if (!bar) return;
  bar.textContent = "";
  var total = activeSteps().length + 1;
  for (var i = 0; i < total; i++) {
    var seg = document.createElement("div");
    seg.className = "progress-seg" + (i <= currentStep ? " filled" : "");
    bar.appendChild(seg);
  }
}

function isStepValid(n) {
  var step = activeSteps()[n];
  if (!step.required) return true;
  if (step.type === "date-range") return !!(state.startDate && state.endDate);
  if (step.type === "select")     return !!(state[step.id]);
  var input = document.getElementById("stepInput");
  return !!(input && input.value.trim());
}

function hasValue(n) {
  var step = activeSteps()[n];
  if (step.type === "date-range")   return !!(state.startDate || state.endDate);
  if (step.type === "edition-range") return !!(state.edition || state.firstYear);
  if (step.type === "multiselect") return (state[step.key || "details"] || []).length > 0;
  if (step.type === "sport-specs") return !!(state.distancesRaw.some(function(v) { return v; }) || (state.gainRaw || []).some(function(v) { return v; }) || (state.lossRaw || []).some(function(v) { return v; }) || state.difficulty);
  if (step.type === "tickets")     return state.tickets.length > 0;
  if (step.type === "eco")         return state.ecoSignals.length > 0;
  return !!(state[step.id]);
}

function updateNav(n) {
  var btnNext = document.getElementById("btnNext");
  var btnBack = document.getElementById("btnBack");
  if (!btnNext) return;
  var step = activeSteps()[n];
  btnNext.disabled = step.required && !isStepValid(n);
  btnNext.textContent = (!step.required && !hasValue(n))
    ? (LABELS.skip[lang] || LABELS.skip.en)
    : (LABELS.next[lang] || LABELS.next.en);
  if (btnBack) {
    btnBack.classList.toggle("is-hidden", n === 0);
    btnBack.textContent = LABELS.back[lang] || LABELS.back.en;
  }
}

function renderStep(n) {
  var step      = activeSteps()[n];
  var container = document.getElementById("wizardStep");
  if (!container) return;
  var q    = step.question[lang] || step.question.en;
  var hint = step.hint ? (step.hint[lang] || step.hint.en) : "";

  var html = '<div class="step-num">' + (n + 1) + ' / ' + (activeSteps().length + 1) + '</div>'
           + '<div class="step-question">' + escHtml(q) + '</div>'
           + (hint ? '<div class="step-hint">' + escHtml(hint) + '</div>' : '');

  if (step.type === "text" || step.type === "url") {
    html += '<input type="' + (step.type === "url" ? "url" : "text") + '" id="stepInput" class="step-input" aria-label="' + escHtml(q) + '" value="' + escHtml(state[step.id] || "") + '" autocomplete="off" />';
  } else if (step.type === "textarea") {
    html += '<textarea id="stepInput" class="step-input step-textarea" aria-label="' + escHtml(q) + '">' + escHtml(state[step.id] || "") + '</textarea>';
  } else if (step.type === "date-range") {
    var sd = state.startDate || "", ed = state.endDate || "";
    var sdLabel = { en: "Start date", fr: "Date de début", kr: "Dat kòmansman", es: "Fecha de inicio" };
    var edLabel = { en: "End date", fr: "Date de fin", kr: "Dat lafen", es: "Fecha de fin" };
    html += '<div class="date-row">'
          + '<div><div class="date-label t-en">Start date</div><div class="date-label t-fr">Date de début</div><div class="date-label t-kr">Dat kòmansman</div><div class="date-label t-es">Fecha de inicio</div>'
          + '<input type="date" id="startDate" class="step-input" aria-label="' + escHtml(sdLabel[lang] || sdLabel.en) + '" value="' + escHtml(sd) + '" /></div>'
          + '<div><div class="date-label t-en">End date</div><div class="date-label t-fr">Date de fin</div><div class="date-label t-kr">Dat lafen</div><div class="date-label t-es">Fecha de fin</div>'
          + '<input type="date" id="endDate" class="step-input" aria-label="' + escHtml(edLabel[lang] || edLabel.en) + '" value="' + escHtml(ed) + '" /></div>'
          + '</div>';
  } else if (step.type === "edition-range") {
    var edNum = state.edition || "", fyNum = state.firstYear || "";
    var editionLabel  = { en: "Edition number", fr: "Numéro d'édition", kr: "Nimewo edisyon", es: "Número de edición" };
    var firstYearLabel = { en: "Year of first edition", fr: "Année de la première édition", kr: "Ane premye edisyon an", es: "Año de la primera edición" };
    html += '<div class="date-row">'
          + '<div><div class="date-label t-en">Edition number</div><div class="date-label t-fr">Numéro d\'édition</div><div class="date-label t-kr">Nimewo edisyon</div><div class="date-label t-es">Número de edición</div>'
          + '<input type="number" min="1" max="999" id="editionNum" class="step-input" aria-label="' + escHtml(editionLabel[lang] || editionLabel.en) + '" value="' + escHtml(edNum) + '" /></div>'
          + '<div><div class="date-label t-en">Year of first edition</div><div class="date-label t-fr">Année de la première édition</div><div class="date-label t-kr">Ane premye edisyon an</div><div class="date-label t-es">Año de la primera edición</div>'
          + '<input type="number" min="1900" max="2100" id="firstYearNum" class="step-input" aria-label="' + escHtml(firstYearLabel[lang] || firstYearLabel.en) + '" value="' + escHtml(fyNum) + '" /></div>'
          + '</div>';
  } else if (step.type === "select") {
    var current = state[step.id] || "";
    html += '<select id="stepInput" class="step-input" aria-label="' + escHtml(q) + '"><option value="">—</option>';
    step.options.forEach(function(opt) {
      var label = step.optionLabels ? (step.optionLabels[opt][lang] || step.optionLabels[opt].en) : opt;
      html += '<option value="' + escHtml(opt) + '"' + (current === opt ? " selected" : "") + '>' + escHtml(label) + '</option>';
    });
    html += '</select>';
    if (step.id === "country" && state.timezone) {
      html += '<div class="tz-note">→ ' + escHtml(state.timezone) + '</div>';
    }
  } else if (step.type === "multiselect") {
    var msKey = step.key || "details", msOpts = typeof step.options === "function" ? step.options() : step.options;
    html += '<div class="details-grid" id="detailsGrid">';
    msOpts.forEach(function(opt) {
      var sel = (state[msKey] || []).indexOf(opt) !== -1;
      var lbl = step.optionLabels ? tx(step.optionLabels[opt]) : (DETAIL_LABELS[opt] ? tx(DETAIL_LABELS[opt]) : opt);
      html += '<button class="detail-option' + (sel ? " selected" : "") + '" data-detail="' + escHtml(opt) + '" type="button">' + escHtml(lbl) + '</button>';
    });
    html += '</div>';
  } else if (step.type === "sport-specs") {
    var rows = state.distancesRaw.length ? state.distancesRaw : [""];
    state.gainRaw = state.gainRaw || []; state.lossRaw = state.lossRaw || [];
    html += '<div id="distRows">';
    rows.forEach(function(v, i) {
      html += '<div class="dist-row">'
            + '<input type="number" min="0.001" max="1000" step="any" class="step-input dist-input" data-i="' + i + '" aria-label="' + escHtml(tx(SPEC_LABELS.distance)) + '" value="' + escHtml(v) + '" />'
            + '<span class="dist-unit">km</span>'
            + '<input type="number" min="1" max="9000" step="1" class="step-input gain-input" data-i="' + i + '" placeholder="D+" aria-label="' + escHtml(tx(SPEC_LABELS.gain)) + '" value="' + escHtml(state.gainRaw[i] || "") + '" />'
            + '<input type="number" min="1" max="9000" step="1" class="step-input loss-input" data-i="' + i + '" placeholder="D-" aria-label="' + escHtml(tx(SPEC_LABELS.loss)) + '" value="' + escHtml(state.lossRaw[i] || "") + '" />'
            + '<span class="dist-unit">m</span>'
            + (rows.length > 1 ? '<button type="button" class="detail-option dist-del" data-i="' + i + '" aria-label="' + escHtml(tx(SPEC_LABELS.removeDist)) + '">&times;</button>' : '')
            + '</div>';
    });
    html += '</div>';
    if (rows.length < 5) html += '<button type="button" class="detail-option" id="addDist">' + escHtml(tx(SPEC_LABELS.addDist)) + '</button>';
    html += '<div class="date-row">'
          + '<div><div class="date-label">' + escHtml(tx(SPEC_LABELS.difficulty)) + '</div><select id="diffSelect" class="step-input" aria-label="' + escHtml(tx(SPEC_LABELS.difficulty)) + '"><option value="">—</option>'
          + ["easy","medium","hard"].map(function(d) { return '<option value="' + d + '"' + (state.difficulty === d ? " selected" : "") + '>' + escHtml(tx(SPEC_LABELS[d])) + '</option>'; }).join("")
          + '</select></div></div>';
  } else if (step.type === "tickets") {
    html += '<div id="ticketPlatforms">';
    TICKET_PLATFORMS.forEach(function(p) {
      var existing = state.tickets.find(function(t) { return t.name === p.name; });
      var sel = !!existing;
      html += '<div class="ticket-row">'
            + '<button class="detail-option' + (sel ? " selected" : "") + '" data-platform="' + escHtml(p.name) + '" type="button">' + escHtml(p.name) + '</button>'
            + '<input type="url" class="platform-url step-input' + (sel ? " visible" : "") + '" data-platform="' + escHtml(p.name) + '" placeholder="' + escHtml(p.placeholder) + '" value="' + escHtml(existing ? existing.url : "") + '" />'
            + '</div>';
    });
    html += '</div>';
  } else if (step.type === "eco") {
    html += '<div class="details-grid" id="ecoGrid">';
    ECO_CRITERIA.forEach(function(c) {
      var sel = state.ecoSignals.indexOf(c.id) !== -1;
      html += '<button class="detail-option' + (sel ? " selected" : "") + '" data-eco="' + escHtml(c.id) + '" type="button">' + escHtml(c.label[lang] || c.label.en) + '</button>';
    });
    html += '</div>';
  }

  container.innerHTML = html;
  applyLang();

  if (step.type === "date-range") {
    var sdEl = container.querySelector("#startDate");
    var edEl = container.querySelector("#endDate");
    if (sdEl) sdEl.addEventListener("change", function() { state.startDate = sdEl.value; updateNav(n); });
    if (edEl) edEl.addEventListener("change", function() { state.endDate   = edEl.value; updateNav(n); });
  } else if (step.type === "edition-range") {
    var edNumEl = container.querySelector("#editionNum");
    var fyNumEl = container.querySelector("#firstYearNum");
    if (edNumEl) edNumEl.addEventListener("input", function() { state.edition   = edNumEl.value; updateNav(n); });
    if (fyNumEl) fyNumEl.addEventListener("input", function() { state.firstYear = fyNumEl.value; updateNav(n); });
  } else if (step.type === "select") {
    var selEl = container.querySelector("#stepInput");
    if (selEl) {
      selEl.addEventListener("change", function() {
        state[step.id] = selEl.value;
        if (step.id === "type") onTypeChange();
        if (step.id === "country") {
          state.timezone = TZ_MAP[selEl.value] || "";
          var note = container.querySelector(".tz-note");
          if (!note) { note = document.createElement("div"); note.className = "tz-note"; selEl.parentNode.insertBefore(note, selEl.nextSibling); }
          note.textContent = state.timezone ? ("→ " + state.timezone) : "";
        }
        updateNav(n);
      });
    }
  } else if (step.type === "multiselect") {
    var hKey = step.key || "details";
    container.querySelectorAll(".detail-option").forEach(function(btn) {
      btn.addEventListener("click", function() {
        var v = btn.getAttribute("data-detail"), idx = state[hKey].indexOf(v);
        if (idx === -1) { state[hKey].push(v); btn.classList.add("selected"); }
        else            { state[hKey].splice(idx, 1); btn.classList.remove("selected"); }
        updateNav(n);
      });
    });
  } else if (step.type === "sport-specs") {
    var readCol = function(sel) { return Array.prototype.map.call(container.querySelectorAll(sel), function(i) { return i.value; }); };
    var readDist = function() { state.distancesRaw = readCol(".dist-input"); state.gainRaw = readCol(".gain-input"); state.lossRaw = readCol(".loss-input"); };
    container.querySelectorAll(".dist-input, .gain-input, .loss-input").forEach(function(i) { i.addEventListener("input", function() { readDist(); updateNav(n); }); });
    container.querySelectorAll(".dist-del").forEach(function(b) { b.addEventListener("click", function() { readDist(); var k = Number(b.getAttribute("data-i")); state.distancesRaw.splice(k, 1); state.gainRaw.splice(k, 1); state.lossRaw.splice(k, 1); renderStep(n); }); });
    var addB = container.querySelector("#addDist");
    if (addB) addB.addEventListener("click", function() { readDist(); if (!state.distancesRaw.length) { state.distancesRaw = [""]; state.gainRaw = [""]; state.lossRaw = [""]; } state.distancesRaw.push(""); state.gainRaw.push(""); state.lossRaw.push(""); renderStep(n); });
    var dfEl = container.querySelector("#diffSelect");
    if (dfEl) dfEl.addEventListener("change", function() { state.difficulty = dfEl.value; updateNav(n); });
  } else if (step.type === "tickets") {
    container.querySelectorAll("button[data-platform]").forEach(function(btn) {
      btn.addEventListener("click", function() {
        var pName = btn.getAttribute("data-platform");
        var urlInput = container.querySelector('input[data-platform="' + pName + '"]');
        if (btn.classList.contains("selected")) {
          btn.classList.remove("selected"); urlInput.classList.remove("visible"); urlInput.value = "";
          state.tickets = state.tickets.filter(function(t) { return t.name !== pName; });
        } else {
          btn.classList.add("selected"); urlInput.classList.add("visible");
          if (pName === "Website" && state.website) urlInput.value = state.website;
          state.tickets.push({ name: pName, url: urlInput.value });
          urlInput.focus();
        }
        updateNav(n);
      });
    });
    container.querySelectorAll("input[data-platform]").forEach(function(urlInput) {
      urlInput.addEventListener("input", function() {
        var pName    = urlInput.getAttribute("data-platform");
        var existing = state.tickets.find(function(t) { return t.name === pName; });
        if (existing) existing.url = urlInput.value.trim();
      });
    });
  } else if (step.type === "eco") {
    container.querySelectorAll("button[data-eco]").forEach(function(btn) {
      btn.addEventListener("click", function() {
        var v = btn.getAttribute("data-eco"), idx = state.ecoSignals.indexOf(v);
        if (idx === -1) { state.ecoSignals.push(v); btn.classList.add("selected"); }
        else            { state.ecoSignals.splice(idx, 1); btn.classList.remove("selected"); }
        updateNav(n);
      });
    });
  } else {
    var input = container.querySelector("#stepInput");
    if (input) {
      input.addEventListener("input", function() { updateNav(n); });
      setTimeout(function() { input.focus(); }, 50);
    }
  }
  updateNav(n);
}

function saveStep(n) {
  var step = activeSteps()[n];
  if (step.type === "text" || step.type === "url" || step.type === "textarea") {
    var input = document.getElementById("stepInput");
    if (input) state[step.id] = input.value.trim();
  } else if (step.type === "select") {
    var input = document.getElementById("stepInput");
    if (input) { state[step.id] = input.value; if (step.id === "type") onTypeChange(); if (step.id === "country") state.timezone = TZ_MAP[input.value] || ""; }
  } else if (step.type === "date-range") {
    var sd = document.getElementById("startDate"), ed = document.getElementById("endDate");
    if (sd) state.startDate = sd.value;
    if (ed) state.endDate   = ed.value || (sd ? sd.value : "");
  } else if (step.type === "edition-range") {
    var edNum = document.getElementById("editionNum"), fyNum = document.getElementById("firstYearNum");
    if (edNum) state.edition   = edNum.value.trim();
    if (fyNum) state.firstYear = fyNum.value.trim();
  } else if (step.type === "sport-specs") {
    var colOf = function(sel) { return Array.prototype.map.call(document.querySelectorAll(sel), function(i) { return i.value; }); };
    state.distancesRaw = colOf(".dist-input"); state.gainRaw = colOf(".gain-input"); state.lossRaw = colOf(".loss-input");
    var df = document.getElementById("diffSelect");
    if (df) state.difficulty = df.value;
  }
  // multiselect, tickets, eco update state in real-time via event listeners
}

function buildPayload() {
  var p = {
    name:        state.name        || "",
    website:     state.website     || "",
    description: state.description || "",
    startDate:   state.startDate   || "",
    endDate:     state.endDate     || "",
    city:        state.city        || "",
    country:     state.country     || "",
    timezone:    state.timezone    || "",
    type:        state.type        || "",
    details:     state.details.slice(),
    image:       state.image       || "",
    tickets:     state.tickets.filter(function(t) { return t.url; }),
    register:    state.register ? [{ url: state.register }] : [],
    eco:         state.ecoSignals.slice(),
    notes:       state.notes       || "",
    edition:     state.edition     || "",
    firstYear:   state.firstYear   || "",
    attendance:  state.attendance  || "",
    organizer:   state.organizer   || "",
    priceRange:  state.priceRange  || ""
  };
  // sport and sailing fields: cleaned here, sent only for the right type (the Worker checks them again)
  if (state.type === "sport") {
    var seen = {}, dists = [], gains = [], losses = [];
    var metres = function(raw) { var t = String(raw || "").trim(), m = Number(t); return t && Number.isInteger(m) && m >= 1 && m <= 9000 ? m : 0; };
    state.distancesRaw.forEach(function(raw, i) {
      var n = Number(String(raw).replace(",", ".").trim());
      if (String(raw).trim() && n > 0 && n <= 1000 && Math.round(n * 1000) / 1000 === n && !seen[n] && dists.length < 5) {
        seen[n] = true; dists.push(n); gains.push(metres((state.gainRaw || [])[i])); losses.push(metres((state.lossRaw || [])[i]));
      }
    });
    if (dists.length) p.distancesKm = dists;
    // D+ and D- go in the order of the distances, and only when EVERY race has one (the lists must be as long as the distances)
    if (dists.length && gains.every(Boolean)) p.elevationGainM = gains;
    if (dists.length && losses.every(Boolean)) p.elevationLossM = losses;
    if (["easy","medium","hard"].indexOf(state.difficulty) !== -1) p.difficulty = state.difficulty;
  }
  if (state.type === "sailing") {
    var boats = BOAT_IDS.filter(function(b) { return state.boatClasses.indexOf(b) !== -1; });
    if (boats.length) p.boatClasses = boats;
  }
  if (state.type === "sport" || state.type === "sailing") {
    if (state.openToAmateurs === "yes") p.openToAmateurs = true;
    if (state.openToAmateurs === "no")  p.openToAmateurs = false;
  }
  return p;
}

var finalState    = "idle"; // idle | sending | sent | error
var finalErrorKey = "errorHint";

function renderFinal() {
  var container = document.getElementById("wizardStep");
  if (!container) return;
  var L = function(k) { return LABELS[k][lang] || LABELS[k].en; };

  if (finalState === "sent") {
    container.innerHTML =
      '<div class="done-title">' + escHtml(L("sentTitle")) + '</div>' +
      '<div class="done-hint">'  + escHtml(L("sentHint"))  + '</div>';
    document.getElementById("btnNext").style.display = "none";
    var bb = document.getElementById("btnBack");
    if (bb) bb.classList.add("is-hidden");
    updateProgress();
    return;
  }

  var html =
    '<div class="done-title">' + escHtml(L("done"))     + '</div>' +
    '<div class="done-hint">'  + escHtml(L("doneHint")) + '</div>';
  if (finalState === "error") {
    html += '<p class="submit-error">' + escHtml(L(finalErrorKey)) + '</p>';
  }
  html += '<button id="btnSubmit" class="btn-submit"' + (finalState === "sending" ? " disabled" : "") + '>'
        + escHtml(finalState === "sending" ? L("sending") : (finalState === "error" ? L("retry") : L("submit")))
        + '</button>';
  container.innerHTML = html;

  document.getElementById("btnNext").style.display = "none";
  var btnBack = document.getElementById("btnBack");
  if (btnBack) { btnBack.classList.remove("is-hidden"); btnBack.textContent = L("back"); }
  updateProgress();

  var btn = document.getElementById("btnSubmit");
  if (btn) btn.addEventListener("click", submitSuggestion);
}

function submitSuggestion() {
  if (finalState === "sending") return;
  finalState = "sending";
  renderFinal();
  fetch("/api/suggest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildPayload())
  }).then(function(res) {
    if (res.status === 201) { finalState = "sent"; }
    else { finalState = "error"; finalErrorKey = res.status === 429 ? "rateLimited" : "errorHint"; }
    renderFinal();
  }).catch(function() {
    finalState = "error"; finalErrorKey = "errorHint";
    renderFinal();
  });
}

document.addEventListener("DOMContentLoaded", function() {
  applyLang();
  updateProgress();
  renderStep(0);

  document.querySelectorAll(".lang-btn").forEach(function(btn) {
    btn.addEventListener("click", function() { window.setLang(btn.getAttribute("data-lang")); });
  });

  document.getElementById("btnNext").addEventListener("click", function() {
    if (currentStep < activeSteps().length) {
      saveStep(currentStep);
      currentStep++;
      updateProgress();
      if (currentStep === activeSteps().length) { renderFinal(); } else { renderStep(currentStep); }
    }
  });

  document.getElementById("btnBack").addEventListener("click", function() {
    if (currentStep > 0) {
      currentStep--;
      updateProgress();
      document.getElementById("btnNext").style.display = "";
      renderStep(currentStep);
    }
  });
});
