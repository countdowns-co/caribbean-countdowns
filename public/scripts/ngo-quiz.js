/* ngo-quiz.js — caribbean.countdowns.co/quiz/ngo/ */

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
  renderQuizQuestion(); // re-render current question in new lang
  if (window.CCQuizShare) {
    window.CCQuizShare.challengeBanner(lang);
    if (lastRound) window.CCQuizShare.resultLine(lastRound.score, lang);
  }
};

document.querySelectorAll(".lang-btn").forEach(function(btn) {
  btn.addEventListener("click", function() {
    window.setLang(btn.getAttribute("data-lang"));
  });
});

applyLang();

// ─── Config ──────────────────────────────────────────────────────────────────

var STATS_URL = "/api/ngo-stats";

// ─── Résultat du tour → Worker ngo-stats ────────────────────────────────────
// Le résultat de chaque tour terminé est envoyé au compteur communautaire (aucune donnée personnelle).
// Le quiz est purement éducatif : plus de prolongation d'un décompte, plus de lecture du compteur ici.

function postRoundResult(score, total) {
  return fetch(STATS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ score: score, total: total })
  }).catch(function() {
    // Worker injoignable : le quiz continue sans compteur
  });
}

// ─── Quiz data ───────────────────────────────────────────────────────────────
// Edit questions in src/data/quiz-questions.json — no JS changes needed.

var QUESTIONS = JSON.parse(document.getElementById("quiz-data").getAttribute("data-questions"));

var QUESTIONS_PER_SESSION = 5;
var sessionQuestions = [];
var sessionCurrentIndices = [];
var marks = []; // right/wrong per question of the current round
var lastRound = null; // data of the finished round, for the share button

function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function getSessionCount() {
  return parseInt(localStorage.getItem("ngo_quiz_sessions") || "0", 10);
}

function getShownIndices() {
  try { return JSON.parse(localStorage.getItem("ngo_quiz_shown") || "[]"); }
  catch { return []; }
}

function saveSessionComplete(indices) {
  var shown = getShownIndices().concat(indices);
  localStorage.setItem("ngo_quiz_shown", JSON.stringify(shown));
  localStorage.setItem("ngo_quiz_sessions", getSessionCount() + 1);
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
  // Quiz auto-starts on page load (see Init below) — the "Take the quiz" button
  // is redundant once a round begins, so it is hidden.
  var quizCta = document.querySelector(".quiz-cta");
  if (quizCta) quizCta.style.display = "none";

  var all = QUESTIONS.map(function(_, i) { return i; });
  var shown = getShownIndices();
  var unseenAll = all.filter(function(i) { return shown.indexOf(i) === -1; });
  if (unseenAll.length < QUESTIONS_PER_SESSION) {
    // Fewer than a full round left: start the cycle again so a round always has 5 questions.
    localStorage.setItem("ngo_quiz_shown", "[]");
    unseenAll = all;
  }
  var unseen = shuffle(unseenAll).slice(0, QUESTIONS_PER_SESSION);

  sessionCurrentIndices = unseen;
  sessionQuestions = unseen.map(function(i) { return QUESTIONS[i]; });

  quizState.current = 0;
  quizState.score = 0;
  quizState.answered = false;
  quizState.chosen = -1;
  quizState.active = true;
  marks = [];
  lastRound = null;

  document.getElementById("quiz-section").classList.add("visible");
  document.getElementById("quiz-result").classList.remove("visible");
  document.getElementById("btn-start-quiz").disabled = true;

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

  var feedback = document.getElementById("quiz-feedback");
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

function showResult() {
  quizState.active = false;
  document.getElementById("quiz-section").classList.remove("visible");
  document.getElementById("quiz-result").classList.add("visible");
  document.getElementById("quiz-next").className = "quiz-next";

  var score = quizState.score;
  var total = sessionQuestions.length;
  var passed = score / total >= 0.6; // 3/5 — must match workers/ngo-stats' PASS_RATIO

  saveSessionComplete(sessionCurrentIndices);

  var sessionsNow = getSessionCount();

  document.getElementById("result-score").textContent = score + "/" + total;

  var resultTexts = {
    en: score >= 4 ? "Excellent! You really know your Caribbean marine ecosystems." :
        score >= 3 ? "Good job! You are learning about Caribbean marine ecosystems." :
                     "Thanks for playing — keep learning to do better next time!",
    fr: score >= 4 ? "Excellent ! Vous connaissez vraiment les écosystèmes marins de la Caraïbe." :
        score >= 3 ? "Bon travail ! Vous apprenez sur les écosystèmes marins de la Caraïbe." :
                     "Merci de jouer — continuez à apprendre pour faire mieux la prochaine fois !",
    kr: score >= 4 ? "Ekselan ! Ou vrèman konnen ekosistèm maren Karayib la." :
        score >= 3 ? "Bon travay ! Ou ka aprann sou ekosistèm maren Karayib la." :
                     "Mèsi pou jwe — kontinye aprann pou fè miyò pwochen fwa !",
    es: score >= 4 ? "¡Excelente! Realmente conoces los ecosistemas marinos del Caribe." :
        score >= 3 ? "¡Buen trabajo! Estás aprendiendo sobre los ecosistemas marinos del Caribe." :
                     "¡Gracias por jugar — sigue aprendiendo para hacerlo mejor la próxima vez!"
  };
  document.getElementById("result-label").textContent = resultTexts[lang] || resultTexts.en;

  var roundLabel = document.getElementById("result-round-label");
  if (roundLabel) {
    var roundTexts = {
      en: "Round " + sessionsNow,
      fr: "Manche " + sessionsNow,
      kr: "Manche " + sessionsNow,
      es: "Ronda " + sessionsNow
    };
    roundLabel.textContent = roundTexts[lang] || roundTexts.en;
  }

  document.getElementById("btn-start-quiz").disabled = false;

  lastRound = { quiz: "ngo", score: score, total: total, marks: marks.slice(), passed: passed };
  if (window.CCQuizShare) window.CCQuizShare.resultLine(score, lang);

  postRoundResult(score, total);
  var contributionTexts = passed
    ? {
        en: "Round passed — well done!",
        fr: "Manche réussie — bravo !",
        kr: "Manche reyisi — bravo !",
        es: "¡Ronda aprobada — bravo!"
      }
    : {
        en: "Score 3/5 or higher to pass a round — try again!",
        fr: "Obtenez 3/5 ou plus pour réussir une manche — réessayez !",
        kr: "Fè 3/5 oswa plis pou reyisi yon manche — eseye ankò !",
        es: "Obtén 3/5 o más para aprobar una ronda — ¡inténtalo de nuevo!"
      };
  document.getElementById("result-contribution").textContent = contributionTexts[lang] || contributionTexts.en;

  applyLang();

  document.getElementById("quiz-result").scrollIntoView({ behavior: "smooth", block: "start" });
}

// ─── Event listeners ──────────────────────────────────────────────────────────

document.getElementById("btn-start-quiz").addEventListener("click", function() {
  startQuiz();
});

document.getElementById("quiz-next").addEventListener("click", function() {
  nextQuestion();
});

document.getElementById("btn-share").addEventListener("click", function() {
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
