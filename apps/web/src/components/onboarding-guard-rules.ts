// Account pages require a saved profile before they can render. Checkout owns
// its own delivery-profile state and supports entering or correcting a one-off
// address, so it must not be redirected by this global guard.
const PROFILE_REQUIRED_PREFIXES = ["/account"];

export function isExplicitGuestCheckout(pathname: string, search: string): boolean {
  return pathname === "/checkout" && new URLSearchParams(search).get("guest") === "1";
}

export function shouldReauthenticateForProfileStatus(status: {
  authenticated?: boolean;
}): boolean {
  return status.authenticated === false;
}

export function requiresStorefrontOnboarding(pathname: string): boolean {
  if (pathname.startsWith("/api") || pathname.startsWith("/_next") || pathname.includes(".")) return false;
  return PROFILE_REQUIRED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
