"use client";

export function googleMapsConfig(): { apiKey: string; mapId: string } | null {
  if (process.env.NEXT_PUBLIC_GOOGLE_MAPS_ENABLED !== "true") return null;
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? "";
  const mapId = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID?.trim() ?? "";
  return apiKey && mapId ? { apiKey, mapId } : null;
}

export type GoogleAddressSelection = {
  line1: string;
  line2: string;
  postalCode: string;
  region: string;
  province: string;
  city: string;
  barangay: string;
  country: string;
};

export type GooglePlace = {
  addressComponents?: Array<{ longText?: string; shortText?: string; types?: string[] }>;
  formattedAddress?: string;
  address_components?: Array<{ long_name: string; short_name: string; types: string[] }>;
  formatted_address?: string;
};

export function readGoogleAddressSelection(place: GooglePlace): GoogleAddressSelection {
  const components = [
    ...(place.addressComponents ?? []).map((component) => ({
      long_name: component.longText ?? "",
      short_name: component.shortText ?? "",
      types: component.types ?? [],
    })),
    ...(place.address_components ?? []),
  ];
  const find = (...types: string[]) => {
    for (const type of types) {
      const match = components.find((component) => component.types.includes(type));
      if (match?.long_name) return match.long_name;
    }
    return "";
  };
  const streetNumber = find("street_number");
  const route = find("route");
  return {
    line1: [streetNumber, route].filter(Boolean).join(" ") || place.formattedAddress || place.formatted_address || "",
    line2: find("subpremise"),
    postalCode: find("postal_code"),
    region: find("administrative_area_level_1"),
    province: find("administrative_area_level_2", "administrative_area_level_1"),
    city: find("locality", "postal_town", "administrative_area_level_2", "sublocality_level_1"),
    barangay: find("sublocality_level_1", "sublocality", "neighborhood"),
    country: find("country"),
  };
}
