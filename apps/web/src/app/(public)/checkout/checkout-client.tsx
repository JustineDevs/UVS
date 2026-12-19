"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "@/lib/auth-client";
import {
  clearCart,
  readCart,
  subscribeToCartUpdates,
  updateLineQuantity,
  writeCart,
  type CartLine,
} from "@/lib/cart";
import {
  previewCheckoutTotals,
  startCheckout,
  type CheckoutTotalsPreview,
} from "@/lib/checkout-worker";
import {
  StorefrontCard,
  StorefrontPageFrame,
  StorefrontPageHeader,
} from "@/components/storefront/StorefrontPagePrimitives";
import { CheckoutTrustBadges } from "@/components/CheckoutTrustBadges";
import { normalizeCurrencyCode } from "@/lib/catalog-money";
import { PhilippinePhoneInput } from "@/components/PhilippinePhoneInput";
import {
  storefrontShippingAddressSchema,
  type StorefrontShippingAddress,
} from "@universal-music-store/validation";
import {
  PaymentMethodCards,
  type CheckoutPaymentMethod,
} from "@/components/PaymentMethodCards";
import { StarterKitItems } from "@/components/ProductStarterKit";
import {
  isKnownUnavailableExternalImage,
  shouldUnoptimizeImage,
} from "@/lib/image-helpers";

function money(value: number, currency: string): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: normalizeCurrencyCode(currency),
  }).format(value);
}

function deliveryEstimate(address: StorefrontShippingAddress | null): string {
  if (!address?.province && !address?.city)
    return "Enter your address to see an estimated arrival window.";
  const location = `${address.province} ${address.city}`.toLowerCase();
  if (
    location.includes("metro manila") ||
    location.includes("national capital") ||
    location.includes("ncr")
  )
    return "Estimated arrival: 2–5 business days after dispatch.";
  if (
    location.includes("luzon") ||
    location.includes("cavite") ||
    location.includes("laguna") ||
    location.includes("batangas") ||
    location.includes("rizal") ||
    location.includes("bulacan")
  )
    return "Estimated arrival: 3–7 business days after dispatch.";
  if (
    location.includes("visayas") ||
    location.includes("cebu") ||
    location.includes("iloilo") ||
    location.includes("leyte") ||
    location.includes("mindanao") ||
    location.includes("davao")
  )
    return "Estimated arrival: 5–10 business days after dispatch.";
  return "Estimated arrival: 3–10 business days after dispatch.";
}

export function CheckoutClient(): React.ReactElement {
  const router = useRouter();
  const { data: session, status: authStatus } = useSession();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [quote, setQuote] = useState<CheckoutTotalsPreview | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [profileState, setProfileState] = useState<
    "loading" | "ready" | "incomplete" | "error"
  >("loading");
  const [deliveryAddress, setDeliveryAddress] =
    useState<StorefrontShippingAddress | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [note, setNote] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [paymentMethod, setPaymentMethod] =
    useState<CheckoutPaymentMethod>("cod");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const catalogSyncStarted = useRef(false);
  const emptyAddress: StorefrontShippingAddress = {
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

  useEffect(() => {
    const refresh = () => setLines(readCart());
    refresh();
    return subscribeToCartUpdates(refresh);
  }, []);

  useEffect(() => {
    if (!lines.length || catalogSyncStarted.current) return;
    catalogSyncStarted.current = true;
    let active = true;
    void Promise.all(
      lines.map(async (line) => {
        if (!line.slug) return line;
        try {
          const response = await fetch(
            `/api/shop/product?slug=${encodeURIComponent(line.slug)}`,
            { cache: "no-store" },
          );
          if (!response.ok) return line;
          const body = (await response.json()) as {
            product?: {
              name?: unknown;
              thumbnail?: unknown;
              images?: unknown[];
              variants?: unknown[];
            };
          };
          const product = body.product;
          if (!product) return line;
          const variant = Array.isArray(product.variants)
            ? (product.variants.find(
                (item) =>
                  item &&
                  typeof item === "object" &&
                  (item as { id?: unknown }).id === line.variantId,
              ) as { price?: unknown; currencyCode?: unknown } | undefined)
            : undefined;
          const firstImage = Array.isArray(product.images)
            ? (product.images.find(
                (item) =>
                  item &&
                  typeof item === "object" &&
                  typeof (item as { imageUrl?: unknown }).imageUrl === "string",
              ) as { imageUrl: string } | undefined)
            : undefined;
          return {
            ...line,
            ...(typeof product.name === "string" ? { name: product.name } : {}),
            thumbnail:
              firstImage?.imageUrl ??
              (typeof product.thumbnail === "string"
                ? product.thumbnail
                : undefined),
            ...(typeof variant?.price === "number"
              ? { price: variant.price }
              : {}),
            ...(typeof variant?.currencyCode === "string"
              ? { currencyCode: variant.currencyCode }
              : {}),
          };
        } catch {
          return line;
        }
      }),
    ).then((syncedLines) => {
      if (!active) return;
      const latestLines = readCart();
      const latestByVariant = new Map(
        latestLines.map((line) => [line.variantId, line]),
      );
      const nextLines = syncedLines.map((line) => ({
        ...line,
        quantity:
          latestByVariant.get(line.variantId)?.quantity ?? line.quantity,
      }));
      if (JSON.stringify(nextLines) !== JSON.stringify(latestLines)) {
        writeCart(nextLines, { sameTab: true });
      }
    });
    return () => {
      active = false;
    };
  }, [lines]);

  useEffect(() => {
    if (!lines.length || !deliveryAddress) {
      setQuote(null);
      setQuoteError(null);
      return;
    }
    const controller = new AbortController();
    void previewCheckoutTotals({
      lines: lines.map(({ variantId, quantity }) => ({ variantId, quantity })),
      shippingMethodId: "nationwide",
      shippingAddress: {
        line1: deliveryAddress.line1,
        line2: deliveryAddress.line2,
        barangay: deliveryAddress.barangay,
        city: deliveryAddress.city,
        province: deliveryAddress.province,
        postalCode: deliveryAddress.postalCode,
        country: deliveryAddress.country,
        fullName: deliveryAddress.fullName,
        phone: deliveryAddress.phone,
      },
      signal: controller.signal,
    })
      .then((next) => {
        setQuote(next);
        setPaymentMethod((current) => {
          if (!next.paymentMethods || next.paymentMethods[current]) return current;
          return (['cod', 'qrph', 'card'] as const).find((method) => next.paymentMethods?.[method]) ?? current;
        });
        setQuoteError(null);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setQuote(null);
          setQuoteError(
            reason instanceof Error
              ? reason.message
              : "Shipping quote unavailable.",
          );
        }
      });
    return () => controller.abort();
  }, [deliveryAddress, lines]);

  useEffect(() => {
    if (authStatus === "loading") return;
    if (!session?.user) {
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
        const body = (await response.json()) as {
          complete?: boolean;
          profile?: {
            displayName?: string | null;
            phone?: string | null;
            shippingAddresses?: StorefrontShippingAddress[];
          } | null;
        };
        const addresses = body.profile?.shippingAddresses ?? [];
        const saved =
          addresses.find((address) => address.isDefault) ??
          addresses[0] ??
          null;
        if (!active || controller.signal.aborted) return;
        const savedPhone = saved?.phone?.trim() ?? "";
        const profilePhone = body.profile?.phone?.trim() ?? "";
        const resolvedPhone = savedPhone || profilePhone;
        setDeliveryAddress(
          saved
            ? { ...saved, phone: resolvedPhone }
            : { ...emptyAddress, phone: resolvedPhone },
        );
        setCustomerName(body.profile?.displayName ?? saved?.fullName ?? "");
        setProfileState(body.complete === true ? "ready" : "incomplete");
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        // A profile service outage should not prevent a signed-in customer
        // from entering a one-off COD delivery address at checkout.
        setCustomerName("");
        setDeliveryAddress({ ...emptyAddress });
        setProfileState("error");
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [authStatus, session?.user]);

  const localTotal = useMemo(
    () => lines.reduce((sum, line) => sum + line.price * line.quantity, 0),
    [lines],
  );
  const includedItems = useMemo(
    () => [...new Set(lines.flatMap((line) => line.includedItems ?? []))],
    [lines],
  );
  const addressReady = Boolean(
    deliveryAddress && storefrontShippingAddressSchema.safeParse(deliveryAddress).success,
  );
  const addressValidationMessage = useMemo(() => {
    if (!deliveryAddress || addressReady) return null;
    return storefrontShippingAddressSchema.safeParse(deliveryAddress).error?.issues[0]?.message ?? "Check your delivery details.";
  }, [addressReady, deliveryAddress]);

  async function submit(): Promise<void> {
    if (
      !["cod", "card", "qrph"].includes(paymentMethod) ||
      !termsAccepted ||
      !lines.length ||
      !quote ||
      !deliveryAddress ||
      !addressReady
    )
      return;
    setLoading(true);
    setError(null);
    try {
      const includedKitNote = includedItems.length
        ? `Included starter kit: ${includedItems.join(", ")}`
        : "";
      const created = await startCheckout({
        lines: lines.map(({ variantId, quantity }) => ({
          variantId,
          quantity,
        })),
        note: [note.trim(), includedKitNote].filter(Boolean).join("\n"),
        checkoutAttemptKey: `checkout-${crypto.randomUUID()}`,
        fullName: deliveryAddress.fullName,
        phone: deliveryAddress.phone,
        shippingAddress: deliveryAddress,
        shippingMethodId: quote.appliedShippingOptionId ?? "nationwide",
        quoteFingerprint: quote.quoteFingerprint,
        paymentMethod,
      });
      clearCart();
      if (paymentMethod !== "cod" && created.checkoutUrl) {
        window.location.assign(created.checkoutUrl);
        return;
      }
      router.push(`/account/orders/${encodeURIComponent(created.orderId)}`);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not place the COD order.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (authStatus === "loading" || profileState === "loading")
    return (
      <StorefrontPageFrame>
        <p className="text-sm text-on-surface-variant">Preparing checkout…</p>
      </StorefrontPageFrame>
    );
  if (!session?.user)
    return (
      <StorefrontPageFrame>
        <StorefrontPageHeader
          title="Checkout"
          description="Sign in to use your saved delivery details and place your COD order."
        />
        <Link
          className="mt-6 inline-flex rounded bg-primary px-5 py-3 text-sm font-semibold text-on-primary"
          href="/login?callbackUrl=%2Fcheckout"
          data-testid="checkout-sign-in"
        >
          Sign in to continue
        </Link>
      </StorefrontPageFrame>
    );
  return (
    <StorefrontPageFrame width="wide">
      <StorefrontPageHeader
        title="Checkout"
        description="Review your bag and place your order."
      />
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
        <StorefrontCard>
          <h2 className="font-headline text-xl font-bold text-primary">
            Order and delivery details
          </h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Review what you’re ordering, then tell us where to deliver it.
          </p>
          <div className="mt-5 divide-y divide-outline-variant/20">
            {lines.map((line) => {
              const thumbnail = line.thumbnail?.trim();
              const showThumbnail = Boolean(
                thumbnail && !isKnownUnavailableExternalImage(thumbnail),
              );
              return (
                <div
                  className="flex items-center justify-between gap-4 rounded-2xl border border-outline-variant/15 bg-surface-container-lowest px-3 py-3"
                  key={line.variantId}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-surface-container-low">
                      {showThumbnail ? (
                        <Image
                          alt=""
                          className="object-cover"
                          fill
                          sizes="64px"
                          src={thumbnail!}
                          unoptimized={shouldUnoptimizeImage(thumbnail)}
                        />
                      ) : (
                        <div className="flex size-full items-center justify-center text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                          Item
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-primary">
                        {line.name || line.variantId}
                      </p>
                      <p className="text-sm text-on-surface-variant">
                        {money(line.price, line.currencyCode ?? "PHP")}
                      </p>
                    </div>
                  </div>
                  <input
                    aria-label={`Quantity for ${line.name || line.variantId}`}
                    className="w-20 rounded border border-outline-variant/30 px-3 py-2"
                    min={1}
                    max={99}
                    type="number"
                    value={line.quantity}
                    onChange={(event) => {
                      const nextQuantity = event.currentTarget.valueAsNumber;
                      if (!Number.isFinite(nextQuantity)) return;
                      updateLineQuantity(
                        line.variantId,
                        Math.max(1, Math.min(99, Math.floor(nextQuantity))),
                      );
                    }}
                  />
                </div>
              );
            })}
          </div>
          {includedItems.length ? (
            <section
              className="mt-5 rounded-2xl bg-surface-container-low p-4"
              aria-labelledby="checkout-starter-kit"
            >
              <div className="flex items-baseline justify-between gap-3">
                <h2
                  id="checkout-starter-kit"
                  className="text-sm font-bold text-primary"
                >
                  Your starter kit is included
                </h2>
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-on-surface-variant">
                  Confirmed
                </span>
              </div>
              <p className="mt-1 text-xs text-on-surface-variant">
                The essentials to help you start playing right away.
              </p>
              <div className="mt-3">
                <StarterKitItems items={includedItems} />
              </div>
            </section>
          ) : null}
          {!lines.length ? (
            <p className="py-6 text-sm text-on-surface-variant">
              Your bag is empty.
            </p>
          ) : null}
          {quoteError ? (
            <p
              className="mt-4 rounded bg-error/10 p-3 text-sm text-error"
              role="alert"
            >
              {quoteError}
            </p>
          ) : null}
          {profileState === "error" ? (
            <p
              className="mt-4 rounded bg-amber-50 p-3 text-sm text-amber-900"
              role="status"
            >
              Your saved details aren’t available right now. You can still enter
              your delivery address below.
            </p>
          ) : null}
          <div className="mt-8 border-t border-outline-variant/20 pt-6">
            <h3 className="font-headline text-lg font-bold text-primary">
              Delivery address
            </h3>
            <p className="mt-1 text-sm text-on-surface-variant">
              Your default delivery address comes from your customer profile.
              Review the details before placing your order.
            </p>
            {deliveryAddress ? (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-primary">
                  Recipient name
                  <input
                    aria-describedby={addressValidationMessage ? "checkout-address-error" : undefined}
                    aria-invalid={Boolean(addressValidationMessage)}
                    className="mt-1 w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm"
                    value={customerName}
                    onChange={(event) => {
                      setCustomerName(event.target.value);
                      setDeliveryAddress({
                        ...deliveryAddress,
                        fullName: event.target.value,
                      });
                    }}
                    autoComplete="shipping name"
                  />
                  {addressValidationMessage ? <p id="checkout-address-error" className="mt-1 text-xs text-error" role="alert">{addressValidationMessage}</p> : null}
                </label>
                <label className="block text-sm font-medium text-primary">
                  <span className="block">Mobile number</span>
                  <PhilippinePhoneInput
                    id="checkout-mobile-number"
                    value={deliveryAddress.phone}
                    onChange={(phone) =>
                      setDeliveryAddress({ ...deliveryAddress, phone })
                    }
                  />
                </label>
                <div className="sm:col-span-2 rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4">
                  <div className="flex items-start justify-between gap-4">
                    <p className="text-sm font-semibold text-primary">
                      Default delivery address
                    </p>
                    <Link
                      className="shrink-0 text-xs font-semibold text-primary underline underline-offset-2 transition-colors hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      href="/account/addresses"
                    >
                      Manage address
                    </Link>
                  </div>
                  <p className="mt-2 text-sm text-primary">
                    {deliveryAddress.line1}
                    {deliveryAddress.line2 ? `, ${deliveryAddress.line2}` : ""}
                  </p>
                  <p className="mt-1 text-sm text-on-surface-variant">
                    {[
                      deliveryAddress.barangay,
                      deliveryAddress.city,
                      deliveryAddress.province,
                      deliveryAddress.postalCode,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-error">
                Add a delivery address before checkout.
              </p>
            )}
            {profileState === "incomplete" ? (
              <p className="mt-4 text-xs text-on-surface-variant">
                Complete or update your delivery address in{" "}
                <Link
                  className="font-semibold underline"
                  href="/account/addresses"
                >
                  saved addresses
                </Link>{" "}
                before placing the order.
              </p>
            ) : null}
          </div>
          <label
            className="mt-6 block text-sm font-semibold text-primary"
            htmlFor="delivery-note"
          >
            Delivery note{" "}
            <span className="font-normal text-on-surface-variant">
              (optional)
            </span>
          </label>
          <textarea
            id="delivery-note"
            className="mt-2 min-h-24 w-full rounded border border-outline-variant/30 px-3 py-2 text-sm"
            maxLength={2000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <CheckoutTrustBadges embedded />
        </StorefrontCard>
        <StorefrontCard>
          <h2 className="font-headline text-xl font-bold text-primary">
            Order summary
          </h2>
          <PaymentMethodCards
            value={paymentMethod}
            onChange={setPaymentMethod}
            enabled={quote?.paymentMethods}
          />
          <div className="mt-4 border-t border-outline-variant/20 pt-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-primary">
                {quote?.shippingOptions?.find((option) => option.id === quote.appliedShippingOptionId)?.label ?? "Delivery"}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                Delivery estimate
              </span>
            </div>
            <p className="mt-1 leading-5 text-on-surface-variant">
              {deliveryEstimate(deliveryAddress)}
            </p>
          </div>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd>
                {money(
                  quote?.subtotal ?? localTotal,
                  quote?.currencyCode ?? "PHP",
                )}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt>Shipping</dt>
              <dd>
                {money(quote?.shippingTotal ?? 0, quote?.currencyCode ?? "PHP")}
              </dd>
            </div>
            <div className="flex justify-between border-t border-outline-variant/20 pt-3 text-lg font-bold">
              <dt>Total</dt>
              <dd>
                {money(
                  quote?.total ?? localTotal,
                  quote?.currencyCode ?? "PHP",
                )}
              </dd>
            </div>
          </dl>
          <label className="mt-6 flex gap-3 text-sm">
            <input
              checked={termsAccepted}
              data-testid="checkout-terms-checkbox"
              onChange={(event) => setTermsAccepted(event.target.checked)}
              type="checkbox"
            />
            <span>
              I agree to the{" "}
              <Link className="underline" href="/terms">
                Terms
              </Link>{" "}
              and{" "}
              <Link className="underline" href="/privacy">
                Privacy Policy
              </Link>
              .
            </span>
          </label>
          <button
            className="mt-6 w-full rounded bg-primary px-5 py-3 text-sm font-bold text-on-primary disabled:cursor-not-allowed disabled:opacity-40"
            data-testid="checkout-submit-pay"
            disabled={
              loading ||
              !["cod", "card", "qrph"].includes(paymentMethod) ||
              !lines.length ||
              !quote ||
              !termsAccepted ||
              !addressReady
            }
            onClick={() => void submit()}
            type="button"
          >
            {loading
              ? "Placing order…"
              : paymentMethod !== "cod"
                ? `Continue to secure payment${quote ? ` (${money(quote.total, quote.currencyCode)})` : ""}`
                : `Place order${quote ? ` (${money(quote.total, quote.currencyCode)})` : ""}`}
          </button>
          {error ? (
            <p className="mt-4 text-sm text-error" role="alert">
              {error}
            </p>
          ) : null}
        </StorefrontCard>
      </div>
    </StorefrontPageFrame>
  );
}
