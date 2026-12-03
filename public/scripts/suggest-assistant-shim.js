/* suggest-assistant-shim.js — loads first on the assistant page.
   When the browser blocks localStorage (private window, blocked site data) merely reading it throws and would stop every
   script of the page. Replace it by an in-memory stand-in so the assistant still works (in English, nothing remembered). */
(function() {
  try { window.localStorage.getItem("lang"); } catch {
    var mem = {};
    Object.defineProperty(window, "localStorage", { configurable: true, value: {
      getItem: function(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem: function(k, v) { mem[k] = String(v); },
      removeItem: function(k) { delete mem[k]; }
    } });
  }
})();
