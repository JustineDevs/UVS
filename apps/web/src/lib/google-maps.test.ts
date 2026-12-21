import assert from "node:assert/strict";
import test from "node:test";
import { googleMapsConfig, readGoogleAddressSelection } from "./google-maps";

test("keeps Google Maps disabled unless explicitly enabled", () => {
  const originalEnabled = process.env.NEXT_PUBLIC_GOOGLE_MAPS_ENABLED;
  const originalApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const originalMapId = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID;

  process.env.NEXT_PUBLIC_GOOGLE_MAPS_ENABLED = "false";
  process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY = "test-api-key";
  process.env.NEXT_PUBLIC_GOOGLE_MAP_ID = "test-map-id";
  assert.equal(googleMapsConfig(), null);

  if (originalEnabled === undefined) delete process.env.NEXT_PUBLIC_GOOGLE_MAPS_ENABLED;
  else process.env.NEXT_PUBLIC_GOOGLE_MAPS_ENABLED = originalEnabled;
  if (originalApiKey === undefined) delete process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  else process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY = originalApiKey;
  if (originalMapId === undefined) delete process.env.NEXT_PUBLIC_GOOGLE_MAP_ID;
  else process.env.NEXT_PUBLIC_GOOGLE_MAP_ID = originalMapId;
});

test("maps a Google Places selection into editable checkout fields", () => {
  assert.deepEqual(readGoogleAddressSelection({
    formatted_address: "123 Rizal Ave, Manila, Philippines",
    address_components: [
      { long_name: "123", short_name: "123", types: ["street_number"] },
      { long_name: "Rizal Ave", short_name: "Rizal Ave", types: ["route"] },
      { long_name: "Unit 4", short_name: "4", types: ["subpremise"] },
      { long_name: "Barangay 383", short_name: "Brgy. 383", types: ["sublocality_level_1"] },
      { long_name: "City of Manila", short_name: "Manila", types: ["locality"] },
      { long_name: "Metro Manila (NCR)", short_name: "Metro Manila", types: ["administrative_area_level_2"] },
      { long_name: "National Capital Region (NCR)", short_name: "NCR", types: ["administrative_area_level_1"] },
      { long_name: "1001", short_name: "1001", types: ["postal_code"] },
      { long_name: "Philippines", short_name: "PH", types: ["country"] },
    ],
  }), {
    line1: "123 Rizal Ave",
    line2: "Unit 4",
    postalCode: "1001",
    region: "National Capital Region (NCR)",
    province: "Metro Manila (NCR)",
    city: "City of Manila",
    barangay: "Barangay 383",
    country: "Philippines",
  });
});
