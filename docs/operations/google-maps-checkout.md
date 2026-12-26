# Google Maps checkout integration

The checkout uses Google as an assistive address layer while the Philippine
Standard Geographic Code (PSGC) data remains the authority for Region,
Province, City/Municipality, and Barangay values.

## Google configuration

Set these values independently in an environment only when the Google address
assist is enabled there:

```text
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=browser-key-with-http-referrer-restriction
NEXT_PUBLIC_GOOGLE_MAP_ID=map-id-created-in-map-management
```

Enable these Google Cloud services:

- Maps JavaScript API
- Places API (New)

The browser key is used only by the Maps JavaScript and Places autocomplete loader. Restrict it to
the storefront HTTP referrers and the Maps JavaScript API plus Places API (New).
The Map ID is required by the Advanced Marker used by the address picker.

## Checkout behavior

1. A customer can type a street address into the Google-powered search field.
2. The selected result fills the street address and postal code and provides
   candidate locality text.
3. The customer reviews the official PSGC selectors and chooses the exact
   Barangay. Google locality text is not accepted as an authoritative
   Barangay value.
4. The selected result is normalized against PSGC before it can be used to
   prepare a COD order.

The search field is intentionally optional. Customers can always use the
manual cascade, and a missing or unavailable Google key does not make checkout
unusable.
