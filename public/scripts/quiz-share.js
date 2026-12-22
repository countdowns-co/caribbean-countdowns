// Quiz score sharing, both quizzes: challenge link parser, outcome, 1080x1920 score image, share action, banner.
// Mechanics copied from share-event.js (palette, fonts, wrapping, watermark, share and toast). Nothing leaves the device:
// no network call, no storage write. Loaded by /quiz/ngo/ and /quiz/events/ before the quiz script.
(function () {
  var LANGS = ["en", "fr", "kr", "es"];
  var SITE = "https://caribbean.countdowns.co/quiz/";
  var ADDRESS = "caribbean.countdowns.co/quiz/";

  // ---- Share image layout. Canvas px; mock-ups approved 2026-12-22. Baselines are alphabetic unless noted.
  var W = 1080;
  var H = 1920;
  var MARGIN_X = 80;
  var MAX_W = W - 2 * MARGIN_X; // 920: no drawn line is wider than this
  var PILL_Y = 190;
  var PILL_H = 76;
  var PILL_BASE = 242;
  var HEAD_Y = 420;
  var SCORE_Y = 760;
  var DOTS_Y = 870;
  var DOT_R = 34;
  var DOT_STEP = 110;
  var LINE_Y = 1040;
  var SUB_Y = 1110;
  var BOX_X = 120;
  var BOX_Y = 1250;
  var BOX_W = 840;
  var BOX_H = 200;
  var BOX_R = 36;
  var CHALLENGE_Y = 1372;
  var CTA_Y = 1590;
  var ADDRESS_Y = 1668;
  var MARK_TEXT = "CARIBBEAN.COUNTDOWNS.CO/QUIZ";
  var MARK_ALPHA = 0.05;
  var MARK_CY = 800;
  var MARK_TEXT_SIZE = 34;
  var FONTS_TIMEOUT_MS = 2000;
  var TOAST_MS = 3000;
  var REVOKE_MS = 10000; // revoking at once can cancel the download in some browsers
  var ELLIPSIS = "…";

  var DARK = {
    bg: "#0b0f0e",
    panel: "#111817",
    line: "#1f2b29",
    text: "#e9f1ef",
    muted: "#8fa6a2",
    accent: "#2dd4bf",
    accent2: "#0f766e",
    live: "#ef4444",
    font: '"Plus Jakarta Sans","Plus Jakarta Fallback",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
  };

  // FR: the keys shown on the quiz pages (banner, beat, tie, lose, button, toasts) use "vous", like the rest of the page.
  // The FR text drawn inside the image and in the share text (head, challenge, ...) uses "tu" on purpose, as in the
  // approved mock-up, pending the owner's decision.
  var LABELS = {
    en: {
      pill: { events: "Events quiz", ngo: "Ocean quiz" },
      head: "I scored",
      line: { events: "on the Caribbean events quiz", ngo: "on the Caribbean marine ecology quiz" },
      sub: { events: "3 questions on events, 2 on eco practices", ngo: "Round passed!" },
      challenge: "Can you beat me?",
      cta: "Play now",
      button: "Share my score",
      banner: "Beat {n}/5",
      beat: "You beat it!",
      tie: "You tied!",
      lose: "Not this time, try again!",
      savedAndCopied: "Image saved, link copied",
      imageSaved: "Image saved",
      couldNotShare: "Could not share your score",
    },
    fr: {
      pill: { events: "Quiz événements", ngo: "Quiz océan" },
      head: "J’ai eu",
      line: { events: "au quiz sur les événements de la Caraïbe", ngo: "au quiz sur l’écologie marine de la Caraïbe" },
      sub: { events: "3 questions sur les événements, 2 sur l’écologie", ngo: "Manche réussie !" },
      challenge: "Tu peux faire mieux ?",
      cta: "Jouer maintenant",
      button: "Partager mon score",
      banner: "À battre : {n}/5",
      beat: "Vous avez fait mieux !",
      tie: "Égalité !",
      lose: "Pas cette fois, réessayez !",
      savedAndCopied: "Image enregistrée, lien copié",
      imageSaved: "Image enregistrée",
      couldNotShare: "Impossible de partager votre score",
    },
    kr: {
      pill: { events: "Kwiz evènman", ngo: "Kwiz oseyan" },
      head: "Mwen fè",
      line: { events: "asi kwiz evènman Karayib la", ngo: "asi kwiz ekoloji maren Karayib la" },
      sub: { events: "3 kèstyon sou evènman, 2 sou pratik ekolojik", ngo: "Manche reyisi !" },
      challenge: "Ou ka bat mwen ?",
      cta: "Jwe kounye a",
      button: "Pataje rezilta mwen",
      banner: "Bat {n}/5",
      beat: "Ou bat li !",
      tie: "Ou fè menm bagay !",
      lose: "Pa fwa sa a, eseye ankò !",
      savedAndCopied: "Imaj anrejistre, lyen kopye",
      imageSaved: "Imaj anrejistre",
      couldNotShare: "Nou pa rive pataje rezilta w",
    },
    es: {
      pill: { events: "Quiz de eventos", ngo: "Quiz del océano" },
      head: "Obtuve",
      line: { events: "en el quiz de eventos del Caribe", ngo: "en el quiz de ecología marina del Caribe" },
      sub: { events: "3 preguntas sobre eventos, 2 sobre ecología", ngo: "¡Ronda aprobada!" },
      challenge: "¿Puedes superarme?",
      cta: "Juega ahora",
      button: "Compartir mi puntuación",
      banner: "Supera {n}/5",
      beat: "¡Lo superaste!",
      tie: "¡Empataste!",
      lose: "Esta vez no, ¡inténtalo de nuevo!",
      savedAndCopied: "Imagen guardada, enlace copiado",
      imageSaved: "Imagen guardada",
      couldNotShare: "No se pudo compartir tu puntuación",
    },
  };

  function normLang(l) {
    return LANGS.indexOf(l) >= 0 ? l : "en";
  }

  // ---- Challenge link: strict. Only "#beat=" and one digit 0 to 5; anything else is ignored.
  function parseBeat(hash) {
    var m = /^#beat=([0-5])$/.exec(typeof hash === "string" ? hash : "");
    return m ? Number(m[1]) : null;
  }

  function outcome(score, beat) {
    if (typeof score !== "number" || typeof beat !== "number" || !isFinite(score) || !isFinite(beat)) return null;
    if (score > beat) return "beat";
    if (score === beat) return "tie";
    return "lose";
  }

  function shareLink(round) {
    return SITE + (round.quiz === "ngo" ? "ngo" : "events") + "/#beat=" + round.score;
  }

  function shareText(round, L) {
    var q = round.quiz === "ngo" ? "ngo" : "events";
    return L.head + " " + round.score + "/" + round.total + " " + L.line[q] + ". " + L.challenge;
  }

  // Banner and outcome use textContent only: the value is never parsed as HTML.
  function currentBeat() {
    try {
      return parseBeat(window.location.hash);
    } catch {
      return null;
    }
  }
  function show(el, text) {
    if (!el) return;
    el.textContent = text;
    el.classList.add("visible");
  }
  function hide(el) {
    if (!el) return;
    el.textContent = "";
    el.classList.remove("visible");
  }
  function challengeBanner(lang) {
    var el = document.getElementById("quiz-beat-banner");
    var beat = currentBeat();
    if (beat === null) hide(el);
    else show(el, LABELS[normLang(lang)].banner.replace("{n}", String(beat)));
  }
  function resultLine(score, lang) {
    var el = document.getElementById("quiz-beat-outcome");
    var o = outcome(score, currentBeat());
    if (o === null) hide(el);
    else show(el, LABELS[normLang(lang)][o]);
  }

  // ---- Text wrapping (copied from share-event.js; measure is injected).
  function chars(word) {
    if (typeof Intl !== "undefined" && Intl.Segmenter) {
      var out = [];
      var it = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(word);
      for (var seg of it) out.push(seg.segment);
      return out;
    }
    return Array.from(word);
  }
  function fitPrefix(measure, list, maxWidth) {
    var n = 0;
    while (n < list.length && measure(list.slice(0, n + 1).join("")) <= maxWidth) n++;
    return Math.max(1, n);
  }
  function ellipsize(measure, line, maxWidth) {
    var list = chars(line.replace(/\s+$/, ""));
    while (list.length && measure(list.join("").replace(/\s+$/, "") + ELLIPSIS) > maxWidth) list.pop();
    return list.join("").replace(/\s+$/, "") + ELLIPSIS;
  }
  function wrapLines(measure, text, maxWidth, maxLines) {
    var words = String(text || "").trim().split(/\s+/).filter(Boolean);
    var lines = [];
    var cur = "";
    for (var i = 0; i < words.length && lines.length <= maxLines; i++) {
      var word = words[i];
      var tryLine = cur ? cur + " " + word : word;
      if (measure(tryLine) <= maxWidth) {
        cur = tryLine;
        continue;
      }
      if (cur) lines.push(cur);
      cur = "";
      var list = chars(word);
      while (list.length && measure(list.join("")) > maxWidth && lines.length <= maxLines) {
        var n = fitPrefix(measure, list, maxWidth);
        lines.push(list.slice(0, n).join(""));
        list = list.slice(n);
      }
      cur = list.join("");
    }
    if (cur) lines.push(cur);
    if (lines.length <= maxLines) return lines;
    var kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = ellipsize(measure, kept[maxLines - 1], maxWidth);
    return kept;
  }

  // ---- Canvas drawing.
  function isDarkHex(hex) {
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return false;
    var h = m[1].length === 3 ? m[1].replace(/(.)/g, "$1$1") : m[1];
    var r = parseInt(h.slice(0, 2), 16);
    var g = parseInt(h.slice(2, 4), 16);
    var b = parseInt(h.slice(4, 6), 16);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 96;
  }

  // Site colours from the CSS variables. The image is always dark: in light mode the dark constants are used.
  function palette() {
    var css = null;
    try {
      css = getComputedStyle(document.documentElement);
    } catch {
      css = null;
    }
    function v(name) {
      return css ? String(css.getPropertyValue(name) || "").trim() : "";
    }
    if (!isDarkHex(v("--bg"))) return DARK;
    return {
      bg: v("--bg"),
      panel: v("--panel") || DARK.panel,
      line: v("--line") || DARK.line,
      text: v("--text") || DARK.text,
      muted: v("--muted") || DARK.muted,
      accent: v("--accent") || DARK.accent,
      accent2: v("--accent2") || DARK.accent2,
      live: v("--live") || DARK.live,
      font: v("--font") || DARK.font,
    };
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve) {
      var timer = setTimeout(function () {
        resolve(null);
      }, ms);
      Promise.resolve(promise).then(
        function (value) {
          clearTimeout(timer);
          resolve(value);
        },
        function () {
          clearTimeout(timer);
          resolve(null);
        },
      );
    });
  }

  function waitFonts(fontFamily) {
    var fonts = document.fonts;
    if (!fonts) return Promise.resolve(null);
    var loads = [500, 600, 800].map(function (w) {
      return fonts.load(w + " 40px " + fontFamily).catch(function () {
        return null;
      });
    });
    return withTimeout(
      Promise.all(loads).then(function () {
        return fonts.ready;
      }),
      FONTS_TIMEOUT_MS,
    );
  }

  function font(weight, size, family) {
    return weight + " " + size + "px " + family;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Shrink first (down to minSize), then wrap on spaces at minSize (at most maxLines, last one ellipsized).
  // Returns { size, lines } for the weight and family; leaves ctx.font at that size.
  function fitLines(ctx, weight, family, text, maxSize, minSize, maxWidth, maxLines) {
    var measure = function (s) {
      return ctx.measureText(s).width;
    };
    var size = maxSize;
    for (; size >= minSize; size -= 2) {
      ctx.font = font(weight, size, family);
      if (measure(text) <= maxWidth) return { size: size, lines: [text] };
    }
    size = minSize;
    ctx.font = font(weight, size, family);
    return { size: size, lines: wrapLines(measure, text, maxWidth, maxLines) };
  }

  function drawLines(ctx, fit, y, lineH) {
    for (var i = 0; i < fit.lines.length; i++) ctx.fillText(fit.lines[i], W / 2, y + i * lineH);
    return y + (fit.lines.length - 1) * lineH; // baseline of the last line
  }

  // Address along a circle of radius r around the origin; the unit repeats until it fills the circumference.
  function ringText(ctx, r) {
    var unit = MARK_TEXT + "   ·   ";
    var txt = unit;
    while (ctx.measureText(txt).width < 2 * Math.PI * r) txt += unit;
    var total = ctx.measureText(txt).width;
    var pos = 0;
    for (var i = 0; i < txt.length; i++) {
      var cw = ctx.measureText(txt[i]).width;
      ctx.save();
      ctx.rotate((pos + cw / 2) / total * 2 * Math.PI);
      ctx.translate(0, -r);
      ctx.fillText(txt[i], 0, 0);
      ctx.restore();
      pos += cw;
    }
  }

  function drawWatermark(ctx, P) {
    ctx.save();
    ctx.globalAlpha = MARK_ALPHA;
    ctx.fillStyle = P.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = font(800, MARK_TEXT_SIZE, P.font);
    ctx.translate(W / 2, MARK_CY);
    for (var r = 480; r <= 1680; r += 120) ringText(ctx, r);
    ctx.restore();
  }

  function paint(canvas, round, L, P) {
    var ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    var q = round.quiz === "ngo" ? "ngo" : "events";
    var marks = round.marks || [];
    ctx.fillStyle = P.bg;
    ctx.fillRect(0, 0, W, H);
    drawWatermark(ctx, P);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";

    // Pill with the quiz name.
    var pillText = L.pill[q].toUpperCase();
    var pillFit = fitLines(ctx, 800, P.font, pillText, 40, 24, MAX_W - 80, 1);
    var pillW = ctx.measureText(pillFit.lines[0]).width + 80;
    roundRectPath(ctx, W / 2 - pillW / 2, PILL_Y, pillW, PILL_H, PILL_H / 2);
    ctx.fillStyle = P.accent2;
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(pillFit.lines[0], W / 2, PILL_BASE);

    // "I scored", big score.
    ctx.fillStyle = P.muted;
    var head = fitLines(ctx, 600, P.font, L.head, 54, 30, MAX_W, 1);
    ctx.fillText(head.lines[0], W / 2, HEAD_Y);
    ctx.fillStyle = P.accent;
    ctx.font = font(800, 360, P.font);
    ctx.fillText(round.score + "/" + round.total, W / 2, SCORE_Y, MAX_W);

    // Dots, teal tick for right, red cross for wrong.
    var step = marks.length > 1 ? Math.min(DOT_STEP, (MAX_W - 2 * DOT_R) / (marks.length - 1)) : DOT_STEP;
    for (var i = 0; i < marks.length; i++) {
      var cx = W / 2 + (i - (marks.length - 1) / 2) * step;
      ctx.fillStyle = marks[i] ? P.accent : P.live;
      ctx.beginPath();
      ctx.arc(cx, DOTS_Y, DOT_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = P.bg;
      ctx.font = font(800, 40, P.font);
      ctx.fillText(marks[i] ? "✓" : "✕", cx, DOTS_Y + 14);
    }

    // Quiz line (shrinks, then wraps to 2 lines) and the optional sub line below it.
    ctx.fillStyle = P.text;
    var line = fitLines(ctx, 800, P.font, L.line[q], 62, 44, MAX_W, 2);
    var lineLast = drawLines(ctx, line, LINE_Y, 54);
    var subText = "";
    if (q === "events") subText = round.mixed === false ? "" : L.sub.events;
    else if (round.passed) subText = L.sub.ngo;
    if (subText) {
      ctx.fillStyle = P.muted;
      var sub = fitLines(ctx, 500, P.font, subText, 44, 30, MAX_W, 2);
      drawLines(ctx, sub, Math.max(SUB_Y, lineLast + 60), 44);
    }

    // Challenge box.
    roundRectPath(ctx, BOX_X, BOX_Y, BOX_W, BOX_H, BOX_R);
    ctx.fillStyle = P.panel;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = P.line;
    ctx.stroke();
    ctx.fillStyle = P.text;
    var ch = fitLines(ctx, 800, P.font, L.challenge, 76, 44, BOX_W - 80, 2);
    drawLines(ctx, ch, ch.lines.length > 1 ? CHALLENGE_Y - 30 : CHALLENGE_Y, 56);

    // Call to action and address.
    ctx.fillStyle = P.text;
    var cta = fitLines(ctx, 800, P.font, L.cta, 56, 34, MAX_W, 1);
    ctx.fillText(cta.lines[0], W / 2, CTA_Y);
    ctx.fillStyle = P.accent;
    ctx.font = font(800, 46, P.font);
    ctx.fillText(ADDRESS, W / 2, ADDRESS_Y, MAX_W);
    return canvas;
  }

  // round: { quiz: "ngo"|"events", score, total, marks: boolean[], passed, mixed? }. Waits for the fonts (never rejects for that).
  function drawImage(round, lang) {
    var L = LABELS[normLang(lang)];
    var P = palette();
    var canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    return waitFonts(P.font).then(function () {
      return paint(canvas, round, L, P);
    });
  }

  // ---- Share action.
  var toastEl = null;
  var toastTimer = 0;
  function detach(node) {
    if (node && node.parentNode) node.parentNode.removeChild(node);
  }
  function toast(message) {
    try {
      clearTimeout(toastTimer);
      detach(toastEl);
      var el = document.createElement("div");
      el.className = "cc-toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
      el.textContent = message; // set after insertion so screen readers announce it
      toastEl = el;
      toastTimer = setTimeout(function () {
        detach(el);
        if (toastEl === el) toastEl = null;
      }, TOAST_MS);
    } catch {
      /* no body: nothing else to do */
    }
  }

  function canvasToBlob(canvas) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error("blob"));
      }, "image/png");
    });
  }

  function download(blob, fileName) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    detach(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, REVOKE_MS);
  }

  // Resolves true when the link was copied, false when the clipboard is missing or refused; never rejects.
  function copyLink(link) {
    try {
      var clip = navigator.clipboard;
      if (!clip || typeof clip.writeText !== "function") return Promise.resolve(false);
      return Promise.resolve(clip.writeText(link)).then(
        function () {
          return true;
        },
        function () {
          return false;
        },
      );
    } catch {
      return Promise.resolve(false);
    }
  }

  function fallback(blob, fileName, link, L) {
    download(blob, fileName);
    return copyLink(link).then(function (copied) {
      toast(copied ? L.savedAndCopied : L.imageSaved);
    });
  }

  function makeFiles(blob, fileName) {
    try {
      return [new File([blob], fileName, { type: "image/png" })];
    } catch {
      return null;
    }
  }

  function canShareFiles(files) {
    try {
      return !!(files && typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: files }));
    } catch {
      return false;
    }
  }

  // Builds the PNG, then shares it (share sheet: image, text with the challenge link) or downloads it and copies the
  // link. Always resolves: errors end in a short toast. One share at a time.
  var pending = null;
  function share(round, lang) {
    if (pending) return pending;
    var L = LABELS[normLang(lang)];
    var link = shareLink(round);
    var text = shareText(round, L) + " " + link;
    var fileName = "quiz-" + (round.quiz === "ngo" ? "ngo" : "events") + "-" + round.score + "-of-" + round.total + ".png";
    var btn = document.getElementById("btn-share");
    if (btn) btn.disabled = true; // feedback while the PNG is built
    var run = Promise.resolve()
      .then(function () {
        return drawImage(round, lang);
      })
      .then(canvasToBlob)
      .then(function (blob) {
        var files = makeFiles(blob, fileName);
        if (!canShareFiles(files)) return fallback(blob, fileName, link, L);
        var shared;
        try {
          shared = Promise.resolve(navigator.share({ files: files, text: text }));
        } catch (err) {
          shared = Promise.reject(err);
        }
        return shared.catch(function (err) {
          if (err && err.name === "AbortError") return null; // the visitor closed the share sheet
          return fallback(blob, fileName, link, L);
        });
      })
      .then(
        function () {
          return undefined;
        },
        function () {
          toast(L.couldNotShare);
        },
      )
      .then(function () {
        pending = null;
        if (btn) btn.disabled = false;
      });
    pending = run;
    return run;
  }

  window.CCQuizShare = {
    parseBeat: parseBeat,
    outcome: outcome,
    drawImage: drawImage,
    share: share,
    challengeBanner: challengeBanner,
    resultLine: resultLine,
    shareLink: shareLink,
    shareText: shareText,
    wrapLines: wrapLines,
    LABELS: LABELS,
    LAYOUT: { W: W, H: H, MAX_W: MAX_W },
  };
})();
