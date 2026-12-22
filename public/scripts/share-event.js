// Share an event: model, labels and countdown text (pure parts), the 1080x1920 canvas drawing, then the share action.
// Nothing leaves the device: no fetch, beacon, cookie or storage write. Loaded on demand by share-loader.js.
(function () {
  var DAY = 86400000;
  var HOUR = 3600000;
  var SITE = "https://caribbean.countdowns.co/#";
  var LANGS = ["en", "fr", "kr", "es"];

  // ---- Share image layout (layout A, event first: poster, type, name, place, dates, then the countdown, then the question and the address).
  // Read top to bottom it gives one phrase: name of the event, when it starts or ends, "Want to go?", link. Canvas px; y values are text middles unless noted.
  // Story apps cover the top 14 % and bottom 20 %: everything important stays in SAFE_TOP..SAFE_BOTTOM.
  var W = 1080;
  var H = 1920;
  var SAFE_TOP = 269; // 14 % of 1920
  var SAFE_BOTTOM = 1536; // 80 % of 1920
  var MARGIN_X = 48; // photo strip and text column start
  var COL_W = W - 2 * MARGIN_X; // 984
  var STATE_Y = 1058; // "starts in" / "ends in", same wording as the card on the website
  var NUM_BASELINE = 1345; // alphabetic baseline of the big number (digit tops near y 1126)
  var NUM_SIZE = 300;
  var NUM_MAX_W = COL_W; // a 4-digit count is squeezed to fit
  var GLOW_Y = 1250; // centre of the live glow, behind the digits
  var GLOW_R = 460;
  var GLOW_ALPHA = 0.38;
  var LABEL_Y = 1410;
  var LABEL_SIZE = 44;
  var LABEL_SPACING = 6;
  var PHOTO_Y = 290; // top of the strip, just below the story apps' top bar
  var PHOTO_W = 984; // 860:286 ratio, never cropped
  var PHOTO_H = 327;
  var PHOTO_RADIUS = 24;
  var FALLBACK_SIZE = 72; // type label on the teal gradient when there is no image
  var FALLBACK_SPACING = 8;
  var PILL_Y = 672;
  var PILL_H = 64;
  var PILL_PAD_X = 30;
  var PILL_SIZE = 30;
  var PILL_SPACING = 4;
  var PILL_DOT_R = 9;
  var NAME_FIRST_BASELINE = 790;
  var NAME_SIZE = 68;
  var NAME_LINE_H = 80;
  var NAME_MAX_LINES = 2;
  var NAME_TO_PLACE = 70; // last name baseline to place baseline
  var INFO_SIZE = 40;
  var INFO_LINE_H = 58; // place baseline to dates baseline
  var CTA_Y = 1590; // call to action, low in the bottom zone: nice to have, not needed to read the card
  var CTA_SIZE = 56;
  var VISIT_Y = 1668; // site address, after the call to action
  var VISIT_SIZE = 40;
  // Faint stopwatch watermark behind everything: a bezel with ticks around the countdown, then rings of the site address
  // out to the edges, so a crop still carries the address. Drawn first, at low opacity.
  var MARK_TEXT = "caribbean.countdowns.co";
  var MARK_ALPHA = 0.05;
  var MARK_CY = 1250; // centre of the rings, on the big number
  var MARK_TEXT_SIZE = 44;
  var MARK_RINGS = [480, 600, 720, 840, 960, 1080, 1200, 1320, 1440, 1560, 1680]; // radii of the address rings
  var MARK_BEZEL_R = 330;
  var MARK_BEZEL_R2 = 360;
  var MARK_TICK_FROM = 380;
  var MARK_TICK_TO = 420;
  var MARK_TICKS = 60;
  var FONTS_TIMEOUT_MS = 2000;
  var IMAGE_TIMEOUT_MS = 3000; // keep the wait short: the share sheet needs the tap gesture to still count
  var TOAST_MS = 3000;
  var REVOKE_MS = 10000; // revoking at once can cancel the download in some browsers
  var ELLIPSIS = "…";

  // Dark palette from the home page CSS variables (src/pages/index.astro :root); used when the CSS variables are missing or the page is in light mode.
  var DARK = {
    bg: "#0b0f0e",
    panel: "#111817",
    line: "#1f2b29",
    text: "#e9f1ef",
    muted: "#8fa6a2",
    accent: "#2dd4bf",
    accent2: "#0f766e",
    live: "#ef4444",
    liveCd: "#fca5a5",
    livePill: "#dc2626", // .dlive badge
    tealA: "#0d9488", // .dposter no-image gradient
    tealB: "#134e4a",
    font: '"Plus Jakarta Sans","Plus Jakarta Fallback",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
  };

  var LABELS = {
    en: {
      days: "DAYS",
      day: "DAY",
      hours: "HOURS",
      hour: "HOUR",
      startsIn: "STARTS IN",
      endsIn: "ENDS IN",
      liveNow: "LIVE NOW",
      savedAndCopied: "Image saved, link copied",
      imageSaved: "Image saved",
      couldNotShare: "Could not share this event",
      wantToGo: "Want to go?",
      visit: "More details on caribbean.countdowns.co",
    },
    fr: {
      days: "JOURS",
      day: "JOUR",
      hours: "HEURES",
      hour: "HEURE",
      startsIn: "COMMENCE DANS",
      endsIn: "SE TERMINE DANS",
      liveNow: "EN DIRECT",
      savedAndCopied: "Image enregistrée, lien copié",
      imageSaved: "Image enregistrée",
      couldNotShare: "Impossible de partager cet événement",
      wantToGo: "Envie d’y aller ?",
      visit: "Plus de détails sur caribbean.countdowns.co",
    },
    kr: {
      days: "JOU",
      day: "JOU",
      hours: "LÈ",
      hour: "LÈ",
      startsIn: "KA KOUMANSÉ ADAN",
      endsIn: "KA FINI ADAN",
      liveNow: "AN DIRÈK",
      savedAndCopied: "Imaj anrejistré, lyen kopyé",
      imageSaved: "Imaj anrejistré",
      couldNotShare: "Nou pa rivé patajé évènman an",
      wantToGo: "An nou alé ?",
      visit: "Plis détay asi caribbean.countdowns.co",
    },
    es: {
      days: "DÍAS",
      day: "DÍA",
      hours: "HORAS",
      hour: "HORA",
      startsIn: "EMPIEZA EN",
      endsIn: "TERMINA EN",
      liveNow: "EN VIVO",
      savedAndCopied: "Imagen guardada, enlace copiado",
      imageSaved: "Imagen guardada",
      couldNotShare: "No se pudo compartir este evento",
      wantToGo: "¿Vamos?",
      visit: "Más detalles en caribbean.countdowns.co",
    },
  };

  // Same source as lang.js ("lang" key, default "en"); storage can throw, unknown values fall back to "en".
  function normLang(l) {
    return LANGS.indexOf(l) >= 0 ? l : "en";
  }
  function getLang() {
    try {
      return normLang(window.localStorage ? window.localStorage.getItem("lang") : localStorage.getItem("lang"));
    } catch {
      return "en";
    }
  }

  function countdownParts(msLeft) {
    var days = Math.floor(msLeft / DAY);
    if (days >= 1) return { n: days, unit: "d" };
    // Under one day: whole hours as on the card ("0d 23h" -> 23), at least 1.
    return { n: Math.max(1, Math.floor(msLeft / HOUR)), unit: "h" };
  }

  // Text of the place line without the aria-hidden flag span.
  function placeText(loc) {
    if (!loc) return "";
    var nodes = loc.childNodes;
    if (!nodes || !nodes.length) return String(loc.textContent || "").trim();
    var out = "";
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (node.nodeType === 1 && node.getAttribute("aria-hidden") === "true") continue;
      out += node.textContent;
    }
    return out.replace(/\s+/g, " ").trim();
  }

  function textOf(card, selector) {
    var node = card.querySelector(selector);
    return node ? String(node.textContent || "").trim() : "";
  }

  // Everything is read from data-* and visible text, never from the live countdown text, and no event id is touched.
  function readCard(card, lang, now) {
    var l = normLang(lang);
    var name = card.getAttribute("data-name") || "";
    var start = Number(card.getAttribute("data-start"));
    var end = Number(card.getAttribute("data-end"));
    var img = card.querySelector(".dposter-img");
    var imageUrl = img ? img.getAttribute("src") || img.getAttribute("data-src") || null : null;
    var live = now >= start;
    var parts = countdownParts((live ? end : start) - now);
    var dates = textOf(card, ".ddates");
    var link = SITE + window.CCSlug.slugify(name, start);
    return {
      name: name,
      place: placeText(card.querySelector(".dloc")),
      dates: dates,
      typeLabel: textOf(card, ".dtag .t-" + l),
      imageUrl: imageUrl,
      state: live ? "live" : "upcoming",
      n: parts.n,
      unit: parts.unit,
      link: link,
      text: name + " · " + dates + " · " + link,
    };
  }

  // ---- Text wrapping (pure: measure is injected, ctx.measureText in the browser).
  // Splits a word into user-perceived characters so emoji are never cut in half.
  function chars(word) {
    if (typeof Intl !== "undefined" && Intl.Segmenter) {
      var out = [];
      var it = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(word);
      for (var seg of it) out.push(seg.segment);
      return out;
    }
    return Array.from(word);
  }

  // Longest prefix of the char list that fits (at least one char, so a too-wide glyph cannot loop forever).
  function fitPrefix(measure, list, maxWidth, suffix) {
    var n = 0;
    while (n < list.length && measure(list.slice(0, n + 1).join("") + suffix) <= maxWidth) n++;
    return Math.max(1, n);
  }

  function ellipsize(measure, line, maxWidth) {
    var list = chars(line.replace(/\s+$/, ""));
    while (list.length && measure(list.join("").replace(/\s+$/, "") + ELLIPSIS) > maxWidth) list.pop();
    return list.join("").replace(/\s+$/, "") + ELLIPSIS;
  }

  // Greedy wrap on spaces; a word wider than maxWidth is hard-broken; past maxLines the last line ends with "…".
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
        var n = fitPrefix(measure, list, maxWidth, "");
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

  // ---- Canvas drawing (browser only).
  function isDarkHex(hex) {
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return false;
    var h = m[1].length === 3 ? m[1].replace(/(.)/g, "$1$1") : m[1];
    var r = parseInt(h.slice(0, 2), 16);
    var g = parseInt(h.slice(2, 4), 16);
    var b = parseInt(h.slice(4, 6), 16);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 96;
  }

  function rgba(hex, alpha) {
    var m = /^#([0-9a-f]{6})$/i.exec(hex || "");
    var h = m ? m[1] : DARK.live.slice(1);
    return "rgba(" + parseInt(h.slice(0, 2), 16) + "," + parseInt(h.slice(2, 4), 16) + "," + parseInt(h.slice(4, 6), 16) + "," + alpha + ")";
  }

  // Site colours from the CSS variables. The image is always dark: in light mode (light --bg) the dark constants are used.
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
      liveCd: v("--islive-cd") || DARK.liveCd,
      livePill: DARK.livePill,
      tealA: DARK.tealA,
      tealB: DARK.tealB,
      font: v("--font") || DARK.font,
    };
  }

  function withTimeout(promise, ms, onTimeout) {
    return new Promise(function (resolve) {
      var timer = setTimeout(function () {
        if (onTimeout) onTimeout();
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

  function waitFonts(font) {
    var fonts = document.fonts;
    if (!fonts) return Promise.resolve(null);
    var loads = [500, 600, 800].map(function (w) {
      return fonts.load(w + " 40px " + font).catch(function () {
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

  // Resolves to a decoded image, or null on any failure (404, decode error, timeout, other origin): never rejects.
  function loadImage(url) {
    if (!url) return Promise.resolve(null);
    var abs;
    try {
      abs = new URL(url, location.href);
    } catch {
      return Promise.resolve(null);
    }
    if (abs.origin !== location.origin) return Promise.resolve(null); // another origin would taint the canvas
    var img = new Image();
    img.decoding = "async";
    var done = new Promise(function (resolve, reject) {
      img.onload = function () {
        resolve();
      };
      img.onerror = reject;
    });
    img.src = abs.href;
    // One promise chain only, so a 404 never becomes an unhandled rejection.
    var decoded = done
      .then(function () {
        return typeof img.decode === "function" ? img.decode() : null;
      })
      .then(function () {
        return img.naturalWidth > 0 ? img : null;
      });
    // On timeout, stop the download: handlers off first, so the empty src cannot fire them.
    return withTimeout(decoded, IMAGE_TIMEOUT_MS, function () {
      img.onload = null;
      img.onerror = null;
      img.src = "";
    });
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

  // Letter-spaced text drawn glyph by glyph (ctx.letterSpacing is missing in older Safari). Returns the width.
  function spacedWidth(ctx, text, spacing) {
    var list = chars(text);
    var w = 0;
    for (var i = 0; i < list.length; i++) w += ctx.measureText(list[i]).width;
    return w + spacing * Math.max(0, list.length - 1);
  }
  function drawSpaced(ctx, text, cx, y, spacing, maxWidth) {
    var list = chars(text);
    var w = spacedWidth(ctx, text, spacing);
    var scale = maxWidth && w > maxWidth ? maxWidth / w : 1;
    ctx.save();
    ctx.translate(cx - (w * scale) / 2, y);
    ctx.scale(scale, 1);
    ctx.textAlign = "left";
    var x = 0;
    for (var i = 0; i < list.length; i++) {
      ctx.fillText(list[i], x, 0);
      x += ctx.measureText(list[i]).width + spacing;
    }
    ctx.restore();
  }

  function fitText(ctx, text, maxWidth) {
    return wrapLines(
      function (s) {
        return ctx.measureText(s).width;
      },
      text,
      maxWidth,
      1,
    )[0] || "";
  }

  function countLabel(model, L) {
    if (model.unit === "h") return model.n === 1 ? L.hour : L.hours;
    return model.n === 1 ? L.day : L.days;
  }

  function drawPhoto(ctx, img, model, P) {
    ctx.save();
    roundRectPath(ctx, MARGIN_X, PHOTO_Y, PHOTO_W, PHOTO_H, PHOTO_RADIUS);
    ctx.clip();
    if (img) {
      // Contain, never crop: event images are 860x286, the strip has the same ratio, so this fills it.
      ctx.fillStyle = P.panel;
      ctx.fillRect(MARGIN_X, PHOTO_Y, PHOTO_W, PHOTO_H);
      var s = Math.min(PHOTO_W / img.naturalWidth, PHOTO_H / img.naturalHeight);
      var w = img.naturalWidth * s;
      var h = img.naturalHeight * s;
      ctx.drawImage(img, MARGIN_X + (PHOTO_W - w) / 2, PHOTO_Y + (PHOTO_H - h) / 2, w, h);
    } else {
      // Same as .dposter.noimg: linear-gradient(135deg, #0d9488, #134e4a), with the type label.
      var g = ctx.createLinearGradient(MARGIN_X, PHOTO_Y, MARGIN_X + PHOTO_W, PHOTO_Y + PHOTO_H);
      g.addColorStop(0, P.tealA);
      g.addColorStop(1, P.tealB);
      ctx.fillStyle = g;
      ctx.fillRect(MARGIN_X, PHOTO_Y, PHOTO_W, PHOTO_H);
      if (model.typeLabel) {
        ctx.fillStyle = "#ffffff";
        ctx.font = font(800, FALLBACK_SIZE, P.font);
        ctx.textBaseline = "middle";
        drawSpaced(ctx, model.typeLabel.toUpperCase(), W / 2, PHOTO_Y + PHOTO_H / 2, FALLBACK_SPACING, PHOTO_W - 2 * PILL_PAD_X);
      }
    }
    ctx.restore();
  }

  function drawPill(ctx, model, L, P) {
    var live = model.state === "live";
    var text = (live ? L.liveNow : model.typeLabel || "").toUpperCase();
    if (!text) return;
    ctx.font = font(800, PILL_SIZE, P.font);
    ctx.textBaseline = "middle";
    var textW = Math.min(spacedWidth(ctx, text, PILL_SPACING), COL_W - 2 * PILL_PAD_X - 3 * PILL_DOT_R);
    var dotW = live ? PILL_DOT_R * 2 + PILL_DOT_R * 1.4 : 0;
    var w = textW + dotW + 2 * PILL_PAD_X;
    var x = (W - w) / 2;
    var y = PILL_Y - PILL_H / 2;
    roundRectPath(ctx, x, y, w, PILL_H, PILL_H / 2);
    if (live) {
      ctx.fillStyle = P.livePill;
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(x + PILL_PAD_X + PILL_DOT_R, PILL_Y, PILL_DOT_R, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = P.panel;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = P.accent2;
      ctx.stroke();
      ctx.fillStyle = P.accent;
    }
    drawSpaced(ctx, text, x + PILL_PAD_X + dotW + textW / 2, PILL_Y, PILL_SPACING, textW);
  }

  // Address along a circle of radius r around the origin; the unit repeats until it fills the circumference.
  function ringText(ctx, r, rot) {
    var unit = MARK_TEXT + "   ·   ";
    var txt = unit;
    while (ctx.measureText(txt).width < 2 * Math.PI * r) txt += unit;
    var total = ctx.measureText(txt).width;
    var pos = 0;
    for (var i = 0; i < txt.length; i++) {
      var cw = ctx.measureText(txt[i]).width;
      ctx.save();
      ctx.rotate(((pos + cw / 2) / total) * 2 * Math.PI + rot);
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
    ctx.strokeStyle = P.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineCap = "round";
    ctx.translate(W / 2, MARK_CY);
    [
      [MARK_BEZEL_R, 10],
      [MARK_BEZEL_R2, 4],
    ].forEach(function (c) {
      ctx.lineWidth = c[1];
      ctx.beginPath();
      ctx.arc(0, 0, c[0], 0, Math.PI * 2);
      ctx.stroke();
    });
    for (var i = 0; i < MARK_TICKS; i++) {
      var major = i % 5 === 0;
      var a = (i / MARK_TICKS) * 2 * Math.PI;
      ctx.lineWidth = major ? 7 : 3;
      ctx.beginPath();
      ctx.moveTo(Math.sin(a) * (major ? MARK_TICK_FROM : MARK_TICK_FROM + 12), -Math.cos(a) * (major ? MARK_TICK_FROM : MARK_TICK_FROM + 12));
      ctx.lineTo(Math.sin(a) * MARK_TICK_TO, -Math.cos(a) * MARK_TICK_TO);
      ctx.stroke();
    }
    ctx.font = font(800, MARK_TEXT_SIZE, P.font);
    MARK_RINGS.forEach(function (r, k) {
      ringText(ctx, r, k < 3 ? [0, 0.4, 0.9][k] : r * 0.01);
    });
    ctx.restore();
  }

  function paint(canvas, model, L, img, P) {
    var ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    var live = model.state === "live";
    ctx.fillStyle = P.bg;
    ctx.fillRect(0, 0, W, H);

    if (live) {
      var glow = ctx.createRadialGradient(W / 2, GLOW_Y, 0, W / 2, GLOW_Y, GLOW_R);
      glow.addColorStop(0, rgba(P.live, GLOW_ALPHA));
      glow.addColorStop(1, rgba(P.live, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, GLOW_Y - GLOW_R, W, GLOW_R * 2);
    }

    drawWatermark(ctx, P);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = P.text;
    ctx.font = font(600, LABEL_SIZE, P.font);
    drawSpaced(ctx, live ? L.endsIn : L.startsIn, W / 2, STATE_Y, LABEL_SPACING, COL_W);

    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = live ? P.liveCd : P.accent;
    ctx.font = font(800, NUM_SIZE, P.font);
    ctx.fillText(String(model.n), W / 2, NUM_BASELINE, NUM_MAX_W);

    ctx.textBaseline = "middle";
    ctx.fillStyle = P.text;
    ctx.font = font(600, LABEL_SIZE, P.font);
    drawSpaced(ctx, countLabel(model, L), W / 2, LABEL_Y, LABEL_SPACING, COL_W);

    drawPhoto(ctx, img, model, P);
    drawPill(ctx, model, L, P);

    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = P.text;
    ctx.font = font(800, NAME_SIZE, P.font);
    var lines = wrapLines(
      function (s) {
        return ctx.measureText(s).width;
      },
      model.name,
      COL_W,
      NAME_MAX_LINES,
    );
    var y = NAME_FIRST_BASELINE;
    for (var i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], W / 2, y);
      if (i < lines.length - 1) y += NAME_LINE_H;
    }

    y += NAME_TO_PLACE;
    ctx.font = font(500, INFO_SIZE, P.font);
    ctx.fillStyle = P.text;
    if (model.place) {
      ctx.fillText(fitText(ctx, model.place, COL_W), W / 2, y);
      y += INFO_LINE_H;
    }
    ctx.fillStyle = P.muted;
    if (model.dates) ctx.fillText(fitText(ctx, model.dates, COL_W), W / 2, y);

    ctx.textBaseline = "middle";
    ctx.fillStyle = P.text;
    ctx.font = font(800, CTA_SIZE, P.font);
    ctx.fillText(L.wantToGo, W / 2, CTA_Y, COL_W);
    ctx.fillStyle = P.accent;
    ctx.font = font(800, VISIT_SIZE, P.font);
    ctx.fillText(L.visit, W / 2, VISIT_Y, COL_W);
    return canvas;
  }

  // Draws the 1080x1920 share image. Waits for the fonts and the poster; a missing or broken poster gives the
  // teal fallback, so this never rejects because of the image. Labels follow the language at tap.
  function drawImage(model, lang) {
    var L = LABELS[normLang(lang)];
    var P = palette();
    var canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    return Promise.all([waitFonts(P.font), loadImage(model.imageUrl)]).then(function (res) {
      return paint(canvas, model, L, res[1], P);
    });
  }

  // ---- Share action (browser only).
  // Toast: one at a time, role="status", class .cc-toast (styled in src/pages/index.astro, never with style="").
  var toastEl = null;
  var toastTimer = 0;
  function detach(node) {
    if (node && node.parentNode) node.parentNode.removeChild(node);
  }
  function toast(message) {
    try {
      clearTimeout(toastTimer);
      detach(toastEl);
      detach(document.querySelector(".cc-toast")); // one from share-loader.js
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
      /* no body (should not happen on the home page): nothing else to do */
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
      return null; // no File constructor: use the download fallback
    }
  }

  function canShareFiles(files) {
    try {
      return !!(files && typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: files }));
    } catch {
      return false;
    }
  }

  // Draws the image of the card and shares it (share sheet with the PNG and the text), or downloads it and copies the
  // link. Always resolves: errors end in a short toast. Does nothing for an ended card or while a share is running.
  var pending = null;
  function share(card) {
    if (pending) return pending;
    var now = Date.now();
    var end = Number(card && card.getAttribute("data-end"));
    if (!isFinite(end) || now >= end) return Promise.resolve();
    var lang = getLang();
    var L = LABELS[lang];
    var model;
    var fileName;
    var run = Promise.resolve()
      .then(function () {
        model = readCard(card, lang, now);
        fileName = model.link.slice(SITE.length) + ".png";
        return drawImage(model, lang);
      })
      .then(canvasToBlob)
      .then(function (blob) {
        var files = makeFiles(blob, fileName);
        if (!canShareFiles(files)) return fallback(blob, fileName, model.link, L);
        var shared;
        try {
          shared = Promise.resolve(navigator.share({ files: files, text: model.text }));
        } catch (err) {
          shared = Promise.reject(err); // a synchronous throw takes the same path as a rejection
        }
        return shared.catch(function (err) {
          if (err && err.name === "AbortError") return null; // the visitor closed the share sheet
          // NotAllowedError (tap gesture expired while drawing) or any other share error: save and copy instead.
          return fallback(blob, fileName, model.link, L);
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
      });
    pending = run;
    return run;
  }

  window.CCShare = window.CCShare || {};
  window.CCShare.share = share;
  window.CCShare.countLabel = countLabel;
  window.CCShare.wrapLines = wrapLines;
  window.CCShare.drawImage = drawImage;
  window.CCShare.LAYOUT = { W: W, H: H, SAFE_TOP: SAFE_TOP, SAFE_BOTTOM: SAFE_BOTTOM };
  window.CCShare.LABELS = LABELS;
  window.CCShare.getLang = getLang;
  window.CCShare.countdownParts = countdownParts;
  window.CCShare.readCard = readCard;
})();
