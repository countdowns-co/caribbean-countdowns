/* events-quiz.js — caribbean.countdowns.co/quiz/events/ */
/* Rounds of 3 event questions + 2 eco questions. No network call, and no storage except the existing "lang" key. */

// ─── Language ───────────────────────────────────────────────────────────────

var LANGS = ["en", "fr", "kr", "es"];
var lang = localStorage.getItem("lang") || "en";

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
  renderQuizQuestion(); // re-render the current question in the new language, answer state kept
  if (window.CCQuizShare) window.CCQuizShare.challengeBanner(lang);
  if (document.getElementById("quiz-result").classList.contains("visible")) paintResult();
};

document.querySelectorAll(".lang-btn").forEach(function(btn) {
  btn.addEventListener("click", function() {
    window.setLang(btn.getAttribute("data-lang"));
  });
});

applyLang();

// ─── Quiz data ───────────────────────────────────────────────────────────────
// Event questions are built at site build time (src/lib/events-quiz.mjs);
// eco questions are hand-written in src/data/eco-quiz-questions.json.

var DATA = JSON.parse(document.getElementById("quiz-data").getAttribute("data-questions"));
var EVENT_QUESTIONS = DATA.events || [];
var ECO_QUESTIONS = DATA.eco || [];

var ROUND_SIZE = 5;
var EVENTS_PER_ROUND = 3;
var MIN_EVENT_POOL = 20; // below this the quiz falls back to eco questions only

// In-memory only: questions already shown during this page visit.
var shownEvent = [];
var shownEco = [];

var sessionQuestions = [];
var marks = []; // right/wrong per question of the current round (booleans)
var roundNumber = 0;
var lastRound = null; // data of the finished round, for the share button

function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function range(n) {
  var out = [];
  for (var i = 0; i < n; i++) out.push(i);
  return out;
}

function countTypes(pool, indices) {
  var seen = {};
  var n = 0;
  indices.forEach(function(i) {
    var t = pool[i].type;
    if (!seen[t]) { seen[t] = true; n++; }
  });
  return n;
}

// Pick `count` questions from `pool` that are not in `shown`; reset `shown`
// when the pool runs short. With `distinctTypes`, never two of the same type
// when enough types exist.
function pick(pool, shown, count, distinctTypes) {
  var all = range(pool.length);
  var unseen = all.filter(function(i) { return shown.indexOf(i) === -1; });
  var needReset = unseen.length < count;
  if (!needReset && distinctTypes && countTypes(pool, unseen) < count && countTypes(pool, all) >= count) needReset = true;
  if (needReset) {
    shown.length = 0;
    unseen = all;
  }
  var chosen = [];
  var usedTypes = {};
  shuffle(unseen).forEach(function(i) {
    if (chosen.length >= count) return;
    if (distinctTypes && usedTypes[pool[i].type]) return;
    usedTypes[pool[i].type] = true;
    chosen.push(i);
  });
  if (chosen.length < count) {
    // Not enough distinct types anywhere: fill up with what is left.
    shuffle(unseen).forEach(function(i) {
      if (chosen.length < count && chosen.indexOf(i) === -1) chosen.push(i);
    });
  }
  chosen.forEach(function(i) { shown.push(i); });
  return chosen.map(function(i) { return pool[i]; });
}

function buildRound() {
  var useEvents = EVENT_QUESTIONS.length >= MIN_EVENT_POOL;
  var nEvents = useEvents ? EVENTS_PER_ROUND : 0;
  var nEco = Math.min(ROUND_SIZE - nEvents, ECO_QUESTIONS.length);
  var picked = [];
  if (nEvents) picked = picked.concat(pick(EVENT_QUESTIONS, shownEvent, nEvents, true));
  if (nEco) picked = picked.concat(pick(ECO_QUESTIONS, shownEco, nEco, false));
  return shuffle(picked);
}

// ─── Quiz state ───────────────────────────────────────────────────────────────

var quizState = {
  current: 0,
  score: 0,
  answered: false,
  chosen: -1,
  active: false
};

function startQuiz() {
  // The quiz auto-starts on page load: the "Take the quiz" button is hidden once a round begins.
  var quizCta = document.querySelector(".quiz-cta");
  if (quizCta) quizCta.style.display = "none";

  sessionQuestions = buildRound();
  marks = [];
  lastRound = null;
  roundNumber++;

  quizState.current = 0;
  quizState.score = 0;
  quizState.answered = false;
  quizState.chosen = -1;
  quizState.active = true;

  document.getElementById("quiz-section").classList.add("visible");
  document.getElementById("quiz-result").classList.remove("visible");

  buildDots();
  renderQuizQuestion();
  document.getElementById("quiz-section").scrollIntoView({ behavior: "smooth", block: "start" });
}

function buildDots() {
  var container = document.getElementById("quiz-dots");
  while (container.firstChild) container.removeChild(container.firstChild);
  sessionQuestions.forEach(function(_, i) {
    var dot = document.createElement("div");
    dot.className = "quiz-dot" + (i === 0 ? " active" : "");
    dot.id = "dot-" + i;
    container.appendChild(dot);
  });
}

function updateDots() {
  sessionQuestions.forEach(function(_, i) {
    var dot = document.getElementById("dot-" + i);
    if (!dot) return;
    dot.className = "quiz-dot" +
      (i < quizState.current ? " done" : "") +
      (i === quizState.current ? " active" : "");
  });
}

function renderQuizQuestion() {
  if (!quizState.active) return;
  var idx = quizState.current;
  if (idx >= sessionQuestions.length) return;

  var q = sessionQuestions[idx];
  var data = q[lang] || q.en;

  var stepLabel = document.getElementById("quiz-step-label");
  var stepTexts = {
    en: "Question " + (idx + 1) + " of " + sessionQuestions.length,
    fr: "Question " + (idx + 1) + " sur " + sessionQuestions.length,
    kr: "Kèstyon " + (idx + 1) + " sou " + sessionQuestions.length,
    es: "Pregunta " + (idx + 1) + " de " + sessionQuestions.length
  };
  stepLabel.textContent = stepTexts[lang] || stepTexts.en;

  document.getElementById("quiz-question").textContent = data.q;

  var optContainer = document.getElementById("quiz-options");
  optContainer.innerHTML = "";
  var letters = ["A", "B", "C", "D"];
  data.opts.forEach(function(opt, i) {
    var btn = document.createElement("button");
    btn.className = "quiz-option";

    var letterSpan = document.createElement("span");
    letterSpan.className = "opt-letter";
    letterSpan.textContent = letters[i];

    var textSpan = document.createElement("span");
    textSpan.className = "opt-text";
    textSpan.textContent = opt;

    btn.appendChild(letterSpan);
    btn.appendChild(textSpan);

    btn.addEventListener("click", function() {
      if (quizState.answered) return;
      selectAnswer(i);
    });
    optContainer.appendChild(btn);
  });

  var feedback = document.getElementById("quiz-feedback");
  feedback.textContent = "";
  feedback.className = "quiz-feedback";

  var nextBtn = document.getElementById("quiz-next");
  nextBtn.className = "quiz-next";

  updateDots();
  if (quizState.answered) paintAnswer();
}

function selectAnswer(chosen) {
  var q = sessionQuestions[quizState.current];
  var isCorrect = chosen === q.answer;
  quizState.answered = true;
  quizState.chosen = chosen;
  if (isCorrect) quizState.score++;
  marks.push(isCorrect);
  paintAnswer();
}

// Draws the answered state of the current question in the current language
// (also used after a language switch).
function paintAnswer() {
  var idx = quizState.current;
  var q = sessionQuestions[idx];
  var data = q[lang] || q.en;
  var correct = q.answer;
  var chosen = quizState.chosen;
  var isCorrect = chosen === correct;

  var opts = document.getElementById("quiz-options").children;
  for (var i = 0; i < opts.length; i++) {
    opts[i].disabled = true;
    if (i === correct) opts[i].classList.add("correct");
    else if (i === chosen && !isCorrect) opts[i].classList.add("wrong");
  }

  var correctTexts = {
    en: "Correct! ",
    fr: "Correct ! ",
    kr: "Korrèk ! ",
    es: "¡Correcto! "
  };
  var wrongTexts = {
    en: "Not quite. ",
    fr: "Pas tout à fait. ",
    kr: "Pa egzakteman. ",
    es: "No del todo. "
  };
  var prefix = isCorrect ? (correctTexts[lang] || correctTexts.en) : (wrongTexts[lang] || wrongTexts.en);
  var feedback = document.getElementById("quiz-feedback");
  feedback.textContent = prefix + (data.explain || "");
  feedback.className = "quiz-feedback visible" + (isCorrect ? "" : " wrong-fb");

  var nextBtn = document.getElementById("quiz-next");
  var isLast = (idx === sessionQuestions.length - 1);
  nextBtn.innerHTML = isLast
    ? '<span class="t-en">See my results →</span><span class="t-fr">Voir mes résultats →</span><span class="t-kr">Wè rezilta mwen →</span><span class="t-es">Ver mis resultados →</span>'
    : '<span class="t-en">Next →</span><span class="t-fr">Suivant →</span><span class="t-kr">Swivan →</span><span class="t-es">Siguiente →</span>';
  nextBtn.className = "quiz-next visible";
  applyLang();
}

function nextQuestion() {
  quizState.answered = false;
  quizState.chosen = -1;
  quizState.current++;

  if (quizState.current >= sessionQuestions.length) {
    showResult();
    return;
  }

  renderQuizQuestion();
}

function paintResult() {
  var score = quizState.score;
  var total = sessionQuestions.length;

  document.getElementById("result-score").textContent = score + "/" + total;

  var resultTexts = {
    en: score >= 4 ? "Excellent! You know your Caribbean events and eco practices." :
        score >= 3 ? "Good job! You are getting to know Caribbean events." :
                     "Thanks for playing — try another round to do better!",
    fr: score >= 4 ? "Excellent ! Vous connaissez bien les événements caribéens et les pratiques écologiques." :
        score >= 3 ? "Bon travail ! Vous apprenez à connaître les événements caribéens." :
                     "Merci de jouer — tentez une autre manche pour faire mieux !",
    kr: score >= 4 ? "Ekselan ! Ou byen konnen evènman Karayib yo ak pratik ekolojik yo." :
        score >= 3 ? "Bon travay ! Ou ap aprann konnen evènman Karayib yo." :
                     "Mèsi pou jwe — eseye yon lòt manche pou fè miyò !",
    es: score >= 4 ? "¡Excelente! Conoces bien los eventos del Caribe y las prácticas ecológicas." :
        score >= 3 ? "¡Buen trabajo! Estás conociendo los eventos del Caribe." :
                     "¡Gracias por jugar — prueba otra ronda para mejorar!"
  };
  document.getElementById("result-label").textContent = resultTexts[lang] || resultTexts.en;
  if (window.CCQuizShare) window.CCQuizShare.resultLine(score, lang);

  var roundLabel = document.getElementById("result-round-label");
  if (roundLabel) {
    var roundTexts = {
      en: "Round " + roundNumber,
      fr: "Manche " + roundNumber,
      kr: "Manche " + roundNumber,
      es: "Ronda " + roundNumber
    };
    roundLabel.textContent = roundTexts[lang] || roundTexts.en;
  }
  applyLang();
}

function showResult() {
  quizState.active = false;
  document.getElementById("quiz-section").classList.remove("visible");
  document.getElementById("quiz-result").classList.add("visible");
  document.getElementById("quiz-next").className = "quiz-next";

  paintResult();

  lastRound = { quiz: "events", score: quizState.score, total: sessionQuestions.length, marks: marks.slice(), passed: quizState.score / sessionQuestions.length >= 0.6, mixed: EVENT_QUESTIONS.length >= MIN_EVENT_POOL };

  applyLang();

  document.getElementById("quiz-result").scrollIntoView({ behavior: "smooth", block: "start" });
}

// ─── Event listeners ──────────────────────────────────────────────────────────

var startBtn = document.getElementById("btn-start-quiz");
if (startBtn) startBtn.addEventListener("click", function() { startQuiz(); });

document.getElementById("quiz-next").addEventListener("click", function() {
  nextQuestion();
});

var shareBtn = document.getElementById("btn-share");
if (shareBtn) shareBtn.addEventListener("click", function() {
  if (window.CCQuizShare && lastRound) window.CCQuizShare.share(lastRound, lang);
});

document.getElementById("btn-replay").addEventListener("click", function() {
  document.getElementById("quiz-result").classList.remove("visible");
  startQuiz();
});

// ─── Init ─────────────────────────────────────────────────────────────────────

if (window.CCQuizShare) window.CCQuizShare.challengeBanner(lang);

// Auto-start: question 1 is ready the moment the page loads, no click needed.
startQuiz();
