"use client";

import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { philippines, type PsgcSummary } from "@ianlabicani/geoph-lite";
import type { StorefrontShippingAddress } from "@universal-music-store/validation";
import { GoogleAddressPicker, type GoogleMapPlaceSelection } from "@/components/GoogleAddressPicker";
import { googleMapsConfig, readGoogleAddressSelection } from "@/lib/google-maps";

type Props = {
  address: StorefrontShippingAddress;
  onChange: (_address: StorefrontShippingAddress) => void;
  idPrefix?: string;
};

function optionLabel(area: PsgcSummary) {
  return area.type ? `${area.name} (${area.type})` : area.name;
}

function sameAreaName(left: string | null | undefined, right: string | null | undefined) {
  if (!left || !right) return false;
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

function isNcrName(value: string | null | undefined) {
  const normalized = value?.trim().toLowerCase() ?? "";
  return normalized === "metro manila" || normalized === "metro manila (ncr)" || normalized === "national capital region" || normalized === "national capital region (ncr)";
}

type AddressState = {
  regionCode: string;
  provinceCode: string;
  localityCode: string;
  regions: readonly PsgcSummary[];
  provinces: PsgcSummary[];
  localities: PsgcSummary[];
  barangays: PsgcSummary[];
  loading: string | null;
};

type AddressAction =
  | { type: "regionCode"; value: string }
  | { type: "provinceCode"; value: string }
  | { type: "localityCode"; value: string }
  | { type: "regions"; value: readonly PsgcSummary[] }
  | { type: "provinces"; value: PsgcSummary[] }
  | { type: "localities"; value: PsgcSummary[] }
  | { type: "barangays"; value: PsgcSummary[] }
  | { type: "loading"; value: string | null }
  | { type: "resetProvinceCascade" }
  | { type: "resetLocalityCascade" };

const initialAddressState: AddressState = {
  regionCode: "",
  provinceCode: "",
  localityCode: "",
  regions: philippines.regions(),
  provinces: [],
  localities: [],
  barangays: [],
  loading: null,
};

function addressReducer(state: AddressState, action: AddressAction): AddressState {
  switch (action.type) {
    case "regionCode": return { ...state, regionCode: action.value };
    case "provinceCode": return { ...state, provinceCode: action.value };
    case "localityCode": return { ...state, localityCode: action.value };
    case "regions": return { ...state, regions: action.value };
    case "provinces": return { ...state, provinces: action.value };
    case "localities": return { ...state, localities: action.value };
    case "barangays": return { ...state, barangays: action.value };
    case "loading": return { ...state, loading: action.value };
    case "resetProvinceCascade": return { ...state, provinceCode: "", localityCode: "", provinces: [], localities: [], barangays: [] };
    case "resetLocalityCascade": return { ...state, localityCode: "", localities: [], barangays: [] };
    default: return state;
  }
}

export function PhilippineAddressFields({ address, onChange, idPrefix = "shipping" }: Props) {
  const addressRef = useRef(address);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    addressRef.current = address;
    onChangeRef.current = onChange;
  }, [address, onChange]);
  const googleMaps = googleMapsConfig();
  const [googleState, setGoogleState] = useState<"idle" | "ready" | "error">("idle");
  const [{ regionCode, provinceCode, localityCode, regions, provinces, localities, barangays, loading }, dispatch] = useReducer(
    addressReducer,
    initialAddressState,
  );
  const selectedRegion = useMemo(
    () => regions.find((area) => area.psgc_code === regionCode),
    [regions, regionCode],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const all = philippines.regions();
        if (active) dispatch({ type: "regions", value: all });
      } catch {
        if (active) dispatch({ type: "regions", value: [] });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Restore saved addresses into the real PSGC selectors. The profile stores
  // canonical names, while the controls need their PSGC codes to remain
  // valid and to load the next level of the cascade.
  useEffect(() => {
    if (regionCode || !address.province || regions.length === 0) return;
    let active = true;
    void Promise.all(
      regions.map(async (region) => {
        if (region.name.includes("National Capital") && isNcrName(address.province)) {
          return region.psgc_code;
        }
        const items = await philippines.provinces(region.psgc_code).catch(() => []);
        return items.some((item) => sameAreaName(item.name, address.province)) ? region.psgc_code : null;
      }),
    ).then((codes) => {
      if (!active) return;
      const match = codes.find((code): code is string => Boolean(code));
      if (match) dispatch({ type: "regionCode", value: match });
    });
    return () => {
      active = false;
    };
  }, [address.province, regionCode, regions]);

  useEffect(() => {
    let active = true;
    dispatch({ type: "resetProvinceCascade" });
    if (!regionCode) return;
    dispatch({ type: "loading", value: "province" });
    void philippines.provinces(regionCode).then((items) => {
      if (active) {
        dispatch({ type: "provinces", value: items });
        const savedProvince = address.province;
        if (items.length === 0 && selectedRegion?.name.includes("National Capital") && isNcrName(savedProvince)) {
          dispatch({ type: "provinceCode", value: "__ncr__" });
        } else if (savedProvince) {
          const savedProvinceItem = items.find((item) => sameAreaName(item.name, savedProvince));
          if (savedProvinceItem) dispatch({ type: "provinceCode", value: savedProvinceItem.psgc_code });
        }
      }
    }).catch(() => {
      if (active) dispatch({ type: "provinces", value: [] });
    }).finally(() => {
      if (active) dispatch({ type: "loading", value: null });
    });
    return () => {
      active = false;
    };
  }, [address.province, regionCode, selectedRegion?.name]);

  useEffect(() => {
    let active = true;
    dispatch({ type: "resetLocalityCascade" });
    const parentCode = provinceCode && provinceCode !== "__ncr__"
      ? provinceCode
      : (selectedRegion?.psgc_code ?? "");
    if (!parentCode) return;
    dispatch({ type: "loading", value: "locality" });
    void philippines.localities(parentCode).then((items) => {
      if (active) {
        dispatch({ type: "localities", value: items });
        const savedCity = items.find((item) => sameAreaName(item.name, address.city));
        dispatch({ type: "localityCode", value: savedCity?.psgc_code ?? "" });
      }
    }).catch(() => {
      if (active) dispatch({ type: "localities", value: [] });
    }).finally(() => {
      if (active) dispatch({ type: "loading", value: null });
    });
    return () => {
      active = false;
    };
  }, [provinceCode, selectedRegion?.psgc_code, address.city]);

  useEffect(() => {
    let active = true;
    dispatch({ type: "barangays", value: [] });
    if (!localityCode) return;
    dispatch({ type: "loading", value: "barangay" });
    void philippines.barangays(localityCode).then((items) => {
      if (active) {
        dispatch({ type: "barangays", value: items });
        const currentAddress = addressRef.current;
        const savedBarangay = items.find((item) => sameAreaName(item.name, currentAddress.barangay));
        if (currentAddress.barangay && !savedBarangay) onChangeRef.current({ ...currentAddress, barangay: "" });
        if (savedBarangay && savedBarangay.name !== currentAddress.barangay) onChangeRef.current({ ...currentAddress, barangay: savedBarangay.name });
      }
    }).catch(() => {
      if (active) dispatch({ type: "barangays", value: [] });
    }).finally(() => {
      if (active) dispatch({ type: "loading", value: null });
    });
    return () => {
      active = false;
    };
  }, [localityCode]);

  const handleGooglePlaceSelect = (selection: GoogleMapPlaceSelection) => {
    const place = readGoogleAddressSelection(selection.place);
    if (!place.line1 && !place.city) return;
    setGoogleState("ready");
    onChange({
      ...address,
      line1: place.line1 || address.line1,
      line2: place.line2,
      postalCode: place.postalCode || address.postalCode,
      province: place.province || address.province,
      city: place.city || address.city,
      barangay: place.barangay || address.barangay,
      country: "PH",
    });
  };

  const update = (key: keyof StorefrontShippingAddress, value: string) =>
    onChange({ ...address, [key]: value });
  const changeRegion = (code: string) => {
    dispatch({ type: "regionCode", value: code });
    dispatch({ type: "resetProvinceCascade" });
    onChange({ ...address, province: "", city: "", barangay: "" });
  };
  const changeProvince = (code: string) => {
    dispatch({ type: "provinceCode", value: code });
    dispatch({ type: "resetLocalityCascade" });
    const province = provinces.find((item) => item.psgc_code === code);
    onChange({ ...address, province: province?.name ?? (selectedRegion?.name ?? ""), city: "", barangay: "" });
  };
  const selectClass = "mt-1 min-w-0 w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
      <section className="relative overflow-hidden rounded-2xl border border-outline-variant/25 bg-transparent p-4 shadow-[0_12px_28px_rgba(15,23,42,0.06)] sm:col-span-2" aria-labelledby={`${idPrefix}-address-assistance-title`} data-testid={`${idPrefix}-address-assistance`}>
        <div className="pr-12">
          <div className="flex min-w-0 items-start gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant">Delivery address</p>
              <h3 id={`${idPrefix}-address-assistance-title`} className="mt-1 text-base font-bold text-primary">Enter your address</h3>
              <p className="mt-1 max-w-xl text-xs leading-5 text-on-surface-variant">Enter the delivery details below. The address fields use the official Philippine delivery area list.</p>
            </div>
          </div>
        </div>
        {googleMaps ? <div className="mt-3 block text-sm font-medium text-primary">
          Search for an address <span className="font-normal text-on-surface-variant">(optional)</span>
          <div id={`${idPrefix}-address-search`} className="mt-2">
            <GoogleAddressPicker apiKey={googleMaps.apiKey} mapId={googleMaps.mapId} onPlaceSelect={handleGooglePlaceSelect} onError={() => setGoogleState("error")} />
          </div>
          {googleState === "error" ? <span className="mt-1 block text-xs font-normal text-on-surface-variant">Search is unavailable right now. You can continue below.</span> : null}
        </div> : null}
      </section>
      <label className="block min-w-0 text-sm font-medium text-primary sm:col-span-2" htmlFor={`${idPrefix}-line1`}>
        Street address
        <input id={`${idPrefix}-line1`} required maxLength={200} className="mt-1 w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm" value={address.line1} onChange={(e) => update("line1", e.target.value)} name="shipping-address-line1" autoComplete="shipping address-line1" />
      </label>
      <label className="block min-w-0 text-sm font-medium text-primary sm:col-span-2" htmlFor={`${idPrefix}-line2`}>
        Apartment, unit, or landmark <span className="font-normal text-on-surface-variant">(optional)</span>
        <input id={`${idPrefix}-line2`} maxLength={200} className="mt-1 w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm" value={address.line2 ?? ""} onChange={(e) => update("line2", e.target.value)} name="shipping-address-line2" autoComplete="shipping address-line2" />
      </label>
      <label className="block min-w-0 text-sm font-medium text-primary" htmlFor={`${idPrefix}-region`}>
        Region
        <select id={`${idPrefix}-region`} required className={selectClass} value={regionCode} onChange={(e) => changeRegion(e.target.value)} autoComplete="shipping address-level1">
          <option value="">Select region</option>
          {regions.map((area) => <option key={area.psgc_code} value={area.psgc_code}>{area.name}</option>)}
        </select>
      </label>
      <label className="block min-w-0 text-sm font-medium text-primary" htmlFor={`${idPrefix}-province`}>
        Province
        <select id={`${idPrefix}-province`} required className={selectClass} value={provinceCode} onChange={(e) => changeProvince(e.target.value)} disabled={!regionCode || loading === "province"} autoComplete="shipping address-level1">
          <option value="">{loading === "province" ? "Loading provinces…" : "Select province"}</option>
          {selectedRegion?.name.includes("National Capital") && loading !== "province" ? <option value="__ncr__">Metro Manila (NCR)</option> : null}
          {provinces.map((area) => <option key={area.psgc_code} value={area.psgc_code}>{area.name}</option>)}
        </select>
      </label>
      <label className="block min-w-0 text-sm font-medium text-primary" htmlFor={`${idPrefix}-city`}>
        City or municipality
        <select id={`${idPrefix}-city`} required className={selectClass} value={localityCode} onChange={(e) => { const code = e.target.value; dispatch({ type: "localityCode", value: code }); const locality = localities.find((item) => item.psgc_code === code); onChange({ ...address, city: locality?.name ?? "", barangay: "" }); }} disabled={!regionCode || loading === "locality"} autoComplete="shipping address-level2">
          <option value="">{loading === "locality" ? "Loading cities…" : "Select city or municipality"}</option>
          {localities.map((area) => <option key={area.psgc_code} value={area.psgc_code}>{optionLabel(area)}</option>)}
        </select>
      </label>
      <label className="block min-w-0 text-sm font-medium text-primary" htmlFor={`${idPrefix}-barangay`}>
        Barangay
        <select id={`${idPrefix}-barangay`} required className={selectClass} value={address.barangay ?? ""} onChange={(e) => update("barangay", e.target.value)} disabled={!localityCode || loading === "barangay"} autoComplete="shipping address-level3">
          <option value="">{loading === "barangay" ? "Loading barangays…" : "Select barangay"}</option>
          {barangays.map((area) => <option key={area.psgc_code} value={area.name}>{area.name}</option>)}
        </select>
      </label>
      <label className="block min-w-0 text-sm font-medium text-primary" htmlFor={`${idPrefix}-postal-code`}>
        Postal code
        <input id={`${idPrefix}-postal-code`} required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} title="Enter a 4-digit Philippine postal code" className="mt-1 w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm" value={address.postalCode ?? ""} onChange={(e) => update("postalCode", e.target.value.replace(/\D/g, "").slice(0, 4))} name="shipping-address-postal-code" autoComplete="shipping postal-code" />
      </label>
    </div>
  );
}
