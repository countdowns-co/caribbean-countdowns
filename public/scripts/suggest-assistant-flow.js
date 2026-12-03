/* suggest-assistant-flow.js — logic of the guided assistant (no DOM). Needs suggest-shared.generated.js first. */
/* global STEPS, state, activeSteps */
/* exported AssistantFlow */
var AssistantFlow = (function() {
  var ESSENTIAL_IDS = ["name", "dates", "country", "city", "type", "website"];

  function stepById(id) {
    for (var i = 0; i < STEPS.length; i++) { if (STEPS[i].id === id) return STEPS[i]; }
    return null;
  }
  function isActive(step) { return !step.when || step.when(); }

  function essentialQueue() {
    return ESSENTIAL_IDS.map(stepById).filter(function(s) { return s && isActive(s); });
  }
  function detailQueue() {
    return activeSteps().filter(function(s) { return ESSENTIAL_IDS.indexOf(s.id) === -1; });
  }
  function canSkip(step) { return !step.required; }

  // Same criteria as hasValue() in the form: has the visitor given something for this step?
  function isAnswered(step) {
    if (step.type === "date-range")    return !!(state.startDate && state.endDate);
    if (step.type === "edition-range") return !!(state.edition || state.firstYear);
    if (step.type === "multiselect")   return (state[step.key || "details"] || []).length > 0;
    if (step.type === "sport-specs") {
      var any = function(a) { return (a || []).some(function(v) { return v; }); };
      return !!(any(state.distancesRaw) || any(state.gainRaw) || any(state.lossRaw) || state.difficulty);
    }
    if (step.type === "tickets") return state.tickets.some(function(t) { return t.url; });   // a platform without a link is not sent, so it is not an answer
    if (step.type === "eco")     return state.ecoSignals.length > 0;
    return !!state[step.id];
  }

  function summary() {
    return essentialQueue().concat(detailQueue()).map(function(s) {
      return { id: s.id, step: s, answered: isAnswered(s) };
    });
  }

  return { ESSENTIAL_IDS: ESSENTIAL_IDS, essentialQueue: essentialQueue, detailQueue: detailQueue, canSkip: canSkip, isAnswered: isAnswered, summary: summary };
})();
