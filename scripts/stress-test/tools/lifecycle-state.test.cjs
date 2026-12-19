const test = require("node:test");
const assert = require("node:assert/strict");
const { createLifecycle, transition, canRetry } = require("./lifecycle-state.cjs");

test("accepts the bounded customer lifecycle", () => {
  const machine = createLifecycle("run_20261211");
  for (const state of ["AUTHENTICATED", "PROFILE_COMPLETE", "CART_READY", "QUOTE_READY", "SUBMITTING", "ORDER_CREATED", "TRACKING_VISIBLE", "CANCELLATION_REQUESTED", "CANCELLED"]) transition(machine, state);
  assert.equal(machine.state, "CANCELLED");
  assert.equal(machine.transitions.length, 9);
  assert.equal(canRetry(machine, "cancel"), false);
});

test("rejects skips, backwards transitions, and infinite retry shape", () => {
  const machine = createLifecycle("run_20261211");
  assert.throws(() => transition(machine, "ORDER_CREATED"), /invalid_transition/);
  transition(machine, "AUTHENTICATED");
  transition(machine, "PROFILE_INCOMPLETE");
  assert.throws(() => transition(machine, "CART_READY"), /invalid_transition/);
  transition(machine, "PROFILE_COMPLETE");
  transition(machine, "CART_READY");
  transition(machine, "QUOTE_READY");
  transition(machine, "SUBMITTING");
  assert.equal(canRetry(machine, "submit"), true);
  transition(machine, "FAILED");
  assert.equal(canRetry(machine, "submit"), false);
});

test("enforces transition budget", () => {
  const machine = createLifecycle("run_20261211", 1);
  transition(machine, "AUTHENTICATED");
  assert.throws(() => transition(machine, "PROFILE_COMPLETE"), /transition_budget_exhausted/);
});
