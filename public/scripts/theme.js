/* theme.js — caribbean.countdowns.co : thème auto (suit l'appareil) → clair → nuit, mémorisé dans le navigateur.
 * Aucun style en ligne (CSP : style-src 'self') : le thème est un attribut data-theme sur <html>. ES2020. */
(function () {
  var root = document.documentElement;
  var THEMES = ["auto", "light", "night"];
  var ICONS = { auto: "◐", light: "☀", night: "☾" };
  var btn = document.getElementById("themeBtn");
  var ti = 0;
  try {
    var saved = localStorage.getItem("cc-theme");
    if (THEMES.indexOf(saved) !== -1) ti = THEMES.indexOf(saved);
  } catch {
    /* stockage indisponible : on garde « auto » */
  }
  function apply() {
    var t = THEMES[ti];
    root.setAttribute("data-theme", t);
    if (btn) {
      btn.textContent = ICONS[t];
      btn.title = "Theme: " + t;
    }
    try {
      localStorage.setItem("cc-theme", t);
    } catch {
      /* ignoré */
    }
  }
  if (btn) {
    btn.addEventListener("click", function () {
      ti = (ti + 1) % THEMES.length;
      apply();
    });
  }
  apply();
})();
