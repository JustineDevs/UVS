"use client";

import { AdvancedMarker, APIProvider, Map, useMap, useMapsLibrary } from "@vis.gl/react-google-maps";
import { useCallback, useEffect, useRef, useState } from "react";
import type { GooglePlace } from "@/lib/google-maps";

export type GoogleMapPlaceSelection = {
  place: GooglePlace;
  position: { lat: number; lng: number };
};

interface PlaceSearchProps {
  onPlaceSelect(_selection: GoogleMapPlaceSelection): void;
}

type GooglePlaceResult = GooglePlace & {
  fetchFields(_options: { fields: string[] }): Promise<void>;
  location?: { toJSON: () => { lat: number; lng: number } };
};

type PlaceSelectEvent = Event & {
  placePrediction?: { toPlace: () => GooglePlaceResult };
};

type PlaceAutocompleteElementOptions = {
  includedRegionCodes?: string[];
  includedPrimaryTypes?: string[];
};

function PlaceSearch({ onPlaceSelect }: PlaceSearchProps) {
  const map = useMap();
  const placesLibrary = useMapsLibrary("places");
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!map || !placesLibrary || !searchRef.current) return;

    const autocomplete = new placesLibrary.PlaceAutocompleteElement({
      includedRegionCodes: ["ph"],
      // Address-only predictions keep checkout data tied to a deliverable
      // street address instead of businesses, landmarks, or cities.
      includedPrimaryTypes: ["street_address"],
    } as PlaceAutocompleteElementOptions);
    autocomplete.setAttribute("placeholder", "Start typing your street address");
    autocomplete.setAttribute("aria-label", "Search for an address");
    autocomplete.style.display = "block";
    autocomplete.style.width = "100%";
    const handleSelect = async (event: Event) => {
      try {
        const place = (event as PlaceSelectEvent).placePrediction?.toPlace();
        if (!place) return;
        await place.fetchFields({ fields: ["addressComponents", "formattedAddress", "location"] });
        const location = place.location?.toJSON();
        if (!location) return;
        onPlaceSelect({
          place: {
            addressComponents: place.addressComponents,
            formattedAddress: place.formattedAddress,
          },
          position: location,
        });
      } catch {
        // The parent keeps the manual fields available when Google cannot
        // fetch the selected place details.
      }
    };
    autocomplete.addEventListener("gmp-select", handleSelect);
    searchRef.current.replaceChildren(autocomplete);

    return () => {
      autocomplete.removeEventListener("gmp-select", handleSelect);
      autocomplete.remove();
    };
  }, [map, onPlaceSelect, placesLibrary]);

  return <div ref={searchRef} className="min-h-12 w-full" />;
}

interface GoogleAddressPickerProps {
  apiKey: string;
  mapId: string;
  onPlaceSelect(_selection: GoogleMapPlaceSelection): void;
  onError(): void;
}

export function GoogleAddressPicker({ apiKey, mapId, onPlaceSelect, onError }: GoogleAddressPickerProps) {
  const [position, setPosition] = useState({ lat: 14.5995, lng: 120.9842 });
  const [hasSelection, setHasSelection] = useState(false);
  const handlePlaceSelect = useCallback((selection: GoogleMapPlaceSelection) => {
    setPosition(selection.position);
    setHasSelection(true);
    onPlaceSelect(selection);
  }, [onPlaceSelect]);

  return (
    <APIProvider
      apiKey={apiKey}
      libraries={["places", "marker"]}
      language="en"
      region="PH"
      onError={onError}
    >
      <div className="relative h-64 overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-container-high shadow-inner sm:h-72">
        <div className="absolute inset-x-4 top-4 z-10 rounded-xl shadow-lg">
          <PlaceSearch onPlaceSelect={handlePlaceSelect} />
        </div>
        <Map
          center={position}
          zoom={hasSelection ? 16 : 11}
          gestureHandling="greedy"
          mapId={mapId}
          streetViewControl={false}
          fullscreenControl={false}
          mapTypeControl={false}
          zoomControl
        />
        {hasSelection ? <AdvancedMarker position={position} /> : null}
        <div className="pointer-events-none absolute inset-x-4 bottom-4 z-10 rounded-xl bg-primary/90 px-3 py-2 text-xs font-medium text-on-primary shadow-lg">
          Search for an address to place it on the map.
        </div>
      </div>
    </APIProvider>
  );
}
