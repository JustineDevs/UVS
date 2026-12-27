import assert from "node:assert/strict";
import test from "node:test";
import {
  isExplicitGuestCheckout,
  requiresStorefrontOnboarding,
  shouldReauthenticateForProfileStatus,
} from "./onboarding-guard-rules";

test("onboarding only gates profile-dependent storefront flows", () => {
  assert.equal(requiresStorefrontOnboarding("/account"), true);
  assert.equal(requiresStorefrontOnboarding("/account/orders"), true);
  assert.equal(requiresStorefrontOnboarding("/checkout"), false);
  assert.equal(requiresStorefrontOnboarding("/shop/merch-pack"), false);
  assert.equal(requiresStorefrontOnboarding("/contact"), false);
  assert.equal(
    requiresStorefrontOnboarding("/api/account/profile/status"),
    false,
  );
});

test("explicit guest checkout is exempt from the authenticated profile guard", () => {
  assert.equal(isExplicitGuestCheckout("/checkout", "guest=1"), true);
  assert.equal(isExplicitGuestCheckout("/checkout", "guest=0"), false);
  assert.equal(isExplicitGuestCheckout("/account", "guest=1"), false);
});

test("guest checkout bypasses the render-time profile loading gate", () => {
  assert.equal(isExplicitGuestCheckout("/checkout", "guest=1"), true);
});

test("expired Worker authentication restarts sign-in instead of onboarding", () => {
  assert.equal(shouldReauthenticateForProfileStatus({ authenticated: false }), true);
  assert.equal(shouldReauthenticateForProfileStatus({ authenticated: true }), false);
  assert.equal(shouldReauthenticateForProfileStatus({}), false);
});
