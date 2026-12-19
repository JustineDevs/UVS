import type { ServerCustomerProfile } from "@/lib/server-customer-profile";

function normalizePhilippinePhoneE164(raw: string): string {
  const d = raw.replace(/[\s-]/g, "");
  if (d.startsWith("+639")) return d;
  if (d.startsWith("639")) return `+${d}`;
  if (d.startsWith("09")) return `+63${d.slice(1)}`;
  if (/^9\d{9}$/.test(d)) return `+63${d}`;
  return d.startsWith("+") ? d : `+${d}`;
}


export type PancakeCheckoutAddress = {
  address: string;
  fullName: string;
  phoneNumber: string;
  province: string;
  district: string;
  commune: string;
  postCode: string;
  countryCode: string;
};

/** Map the server-owned profile address to Webcake's documented address fields. */
export function profileToPancakeCheckoutAddress(
  profile: ServerCustomerProfile,
): PancakeCheckoutAddress | null {
  const address = profile.shippingAddresses?.[0];
  if (!address || !address.postalCode?.trim() || !address.barangay?.trim()) {
    return null;
  }
  const phoneNumber = normalizePhilippinePhoneE164(address.phone);
  if (!phoneNumber.trim()) return null;
  return {
    address: [address.line1.trim(), address.line2?.trim()].filter(Boolean).join(", ").slice(0, 300),
    fullName: address.fullName.trim(),
    phoneNumber,
    province: address.province.trim(),
    district: address.city.trim(),
    commune: address.barangay.trim(),
    postCode: address.postalCode.trim(),
    countryCode: (address.country ?? "PH").trim().toUpperCase(),
  };
}
