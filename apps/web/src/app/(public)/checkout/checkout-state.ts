import type { CartLine } from "@/lib/cart";
import type { StorefrontShippingAddress } from "@universal-music-store/validation";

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
