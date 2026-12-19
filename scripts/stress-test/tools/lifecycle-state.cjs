const STATES = Object.freeze([
  "ANONYMOUS",
  "AUTHENTICATED",
  "PROFILE_INCOMPLETE",
  "PROFILE_COMPLETE",
  "CART_READY",
  "QUOTE_READY",
  "SUBMITTING",
  "ORDER_CREATED",
  "TRACKING_VISIBLE",
  "CANCELLATION_REQUESTED",
  "CANCELLED",
  "FAILED",
]);

const TRANSITIONS = new Map([
  ["ANONYMOUS", new Set(["AUTHENTICATED", "FAILED"])],
  ["AUTHENTICATED", new Set(["PROFILE_INCOMPLETE", "PROFILE_COMPLETE", "FAILED"])],
  ["PROFILE_INCOMPLETE", new Set(["PROFILE_COMPLETE", "FAILED"])],
  ["PROFILE_COMPLETE", new Set(["CART_READY", "FAILED"])],
  ["CART_READY", new Set(["QUOTE_READY", "FAILED"])],
  ["QUOTE_READY", new Set(["SUBMITTING", "FAILED"])],
  ["SUBMITTING", new Set(["ORDER_CREATED", "FAILED"])],
  ["ORDER_CREATED", new Set(["TRACKING_VISIBLE", "FAILED"])],
  ["TRACKING_VISIBLE", new Set(["CANCELLATION_REQUESTED", "FAILED"])],
  ["CANCELLATION_REQUESTED", new Set(["CANCELLED", "FAILED"])],
  ["CANCELLED", new Set()],
  ["FAILED", new Set()],
]);

function createLifecycle(runId, maxTransitions = 12) {
  if (!runId || !/^[A-Za-z0-9_-]{8,128}$/.test(runId)) throw new Error("runId_invalid");
  if (!Number.isSafeInteger(maxTransitions) || maxTransitions < 1 || maxTransitions > 100) throw new Error("maxTransitions_invalid");
  return { runId, state: "ANONYMOUS", transitions: [], maxTransitions };
}

function transition(machine, next, metadata = {}) {
  if (!STATES.includes(next)) throw new Error(`unknown_state:${next}`);
  if (machine.transitions.length >= machine.maxTransitions) throw new Error("transition_budget_exhausted");
  if (!TRANSITIONS.get(machine.state)?.has(next)) throw new Error(`invalid_transition:${machine.state}->${next}`);
  const event = { from: machine.state, to: next, at: new Date().toISOString(), metadata: { ...metadata } };
  machine.state = next;
  machine.transitions.push(event);
  return event;
}

function canRetry(machine, operation) {
  if (machine.state === "FAILED" || machine.state === "CANCELLED") return false;
  return operation === "submit" ? machine.state === "SUBMITTING" : operation === "cancel" ? machine.state === "CANCELLATION_REQUESTED" : true;
}

module.exports = { STATES, createLifecycle, transition, canRetry };
