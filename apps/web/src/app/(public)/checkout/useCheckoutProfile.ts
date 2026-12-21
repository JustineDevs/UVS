"use client";

import { useCallback, useEffect, useState } from "react";
import type { StorefrontShippingAddress } from "@universal-music-store/validation";
import { readResponseJson } from "@/lib/read-response-json";
import {
  EMPTY_CHECKOUT_ADDRESS,
  resolveCheckoutProfile,
  type CheckoutProfilePayload,
} from "./checkout-state";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

type CheckoutProfileState = "loading" | "ready" | "incomplete" | "error";

type UseCheckoutProfileResult = {
  profileState: CheckoutProfileState;
  deliveryAddress: StorefrontShippingAddress | null;
  customerName: string;
  updateName: (_name: string) => void;
  updatePhone: (_phone: string) => void;
};

type UseCheckoutProfileOptions = {
  authStatus: AuthStatus;
  userId: string | null | undefined;
};

/** Loads the signed-in checkout profile and owns its abort/error lifecycle. */
export function useCheckoutProfile({
  authStatus,
  userId,
}: UseCheckoutProfileOptions): UseCheckoutProfileResult {
  const [profileState, setProfileState] = useState<CheckoutProfileState>(
    "loading",
  );
  const [deliveryAddress, setDeliveryAddress] =
    useState<StorefrontShippingAddress | null>(null);
  const [customerName, setCustomerName] = useState("");

  useEffect(() => {
    if (authStatus === "loading") return;
    if (authStatus !== "authenticated") {
      setProfileState("incomplete");
      return;
    }

    const controller = new AbortController();
    let active = true;
    void fetch("/api/account/profile/status", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("profile_status_unavailable");
        const body = await readResponseJson<CheckoutProfilePayload | null>(
          response,
          null,
        );
        if (!body) throw new Error("profile_status_invalid");
        if (!active || controller.signal.aborted) return;
        const resolved = resolveCheckoutProfile(body);
        setDeliveryAddress(resolved.address);
        setCustomerName(resolved.customerName);
        setProfileState(resolved.state);
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        // A profile service outage should not prevent a signed-in customer
        // from entering a one-off COD delivery address at checkout.
        setCustomerName("");
        setDeliveryAddress({ ...EMPTY_CHECKOUT_ADDRESS });
        setProfileState("error");
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [authStatus, userId]);

  const updateName = useCallback((name: string) => {
    setCustomerName(name);
    setDeliveryAddress((current) =>
      current ? { ...current, fullName: name } : current,
    );
  }, []);

  const updatePhone = useCallback((phone: string) => {
    setDeliveryAddress((current) =>
      current ? { ...current, phone } : current,
    );
  }, []);

  return {
    profileState,
    deliveryAddress,
    customerName,
    updateName,
    updatePhone,
  };
}
