import type { CartLine } from "@/lib/cart";
import {
  storefrontShippingAddressSchema,
  type StorefrontShippingAddress,
} from "@universal-music-store/validation";

const CHECKOUT_PAYMENT_METHODS = ["cod", "qrph", "card"] as const;
export type CheckoutPaymentMethod = (typeof CHECKOUT_PAYMENT_METHODS)[number];

export type CheckoutProfilePayload = {
  complete?: boolean;
  profile?: {
    displayName?: string | null;
    phone?: string | null;
    shippingAddresses?: StorefrontShippingAddress[];
  } | null;
};

export type CheckoutProfileResolution = {
  address: StorefrontShippingAddress;
  customerName: string;
  state: "ready" | "incomplete";
};

export const EMPTY_CHECKOUT_ADDRESS: StorefrontShippingAddress = {
  fullName: "",
  phone: "",
  line1: "",
  line2: "",
  barangay: "",
  city: "",
  province: "",
  postalCode: "",
  country: "PH",
};

/** Identifies catalog entities, while intentionally ignoring mutable quantity. */
export function cartCatalogSyncKey(lines: CartLine[]): string {
  return lines
    .map((line) => `${line.variantId}:${line.slug ?? ""}`)
    .sort()
    .join("|");
}

/** Keep profile loading deterministic and preserve a profile phone when an address omits it. */
export function resolveCheckoutProfile(
  payload: CheckoutProfilePayload,
): CheckoutProfileResolution {
  const addresses = payload.profile?.shippingAddresses ?? [];
  const saved =
    addresses.find((address) => address.isDefault) ?? addresses[0] ?? null;
  const savedPhone = saved?.phone?.trim() ?? "";
  const profilePhone = payload.profile?.phone?.trim() ?? "";
  const phone = savedPhone || profilePhone;

  return {
    address: saved ? { ...saved, phone } : { ...EMPTY_CHECKOUT_ADDRESS, phone },
    customerName: payload.profile?.displayName ?? saved?.fullName ?? "",
    state: payload.complete === true ? "ready" : "incomplete",
  };
}

/** Keep an already-selected method when it remains enabled, otherwise choose the first enabled method. */
export function selectCheckoutPaymentMethod(
  current: CheckoutPaymentMethod,
  enabled: Partial<Record<CheckoutPaymentMethod, boolean>> | undefined,
): CheckoutPaymentMethod {
  if (!enabled || enabled[current]) return current;
  return CHECKOUT_PAYMENT_METHODS.find((method) => enabled[method]) ?? current;
}

export function checkoutAddressValidationMessage(
  address: StorefrontShippingAddress | null,
): string | null {
  if (!address) return "Check your delivery details.";
  const result = storefrontShippingAddressSchema.safeParse(address);
  return result.success
    ? null
    : (result.error.issues[0]?.message ?? "Check your delivery details.");
}

export function checkoutDeliveryEstimate(
  address: StorefrontShippingAddress | null,
): string {
  if (!address?.province && !address?.city) {
    return "Enter your address to see an estimated arrival window.";
  }
  const location = `${address.province} ${address.city}`.toLowerCase();
  if (["metro manila", "national capital", "ncr"].some((term) => location.includes(term))) {
    return "Estimated arrival: 2–5 business days after dispatch.";
  }
  if (["luzon", "cavite", "laguna", "batangas", "rizal", "bulacan"].some((term) => location.includes(term))) {
    return "Estimated arrival: 3–7 business days after dispatch.";
  }
  if (["visayas", "cebu", "iloilo", "leyte", "mindanao", "davao"].some((term) => location.includes(term))) {
    return "Estimated arrival: 5–10 business days after dispatch.";
  }
  return "Estimated arrival: 3–10 business days after dispatch.";
}
