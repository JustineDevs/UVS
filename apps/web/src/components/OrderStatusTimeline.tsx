"use client";

import { animate } from "animejs";
import { useEffect, useRef } from "react";

const STATUS_LABELS: Record<string, string> = {
  pending_payment: "Payment pending",
  paid: "Paid",
  ready_to_ship: "Ready to ship",
  shipped: "Shipped",
  delivered: "Delivered",
};

const COD_STATUS_LABELS: Record<string, string> = {
  pending_payment: "Payment due on delivery",
  paid: "Order confirmed",
  ready_to_ship: "Ready to ship",
  shipped: "Shipped",
  delivered: "Delivered · payment collected",
};

const STATUS_INSTRUCTIONS: Record<string, string> = {
  pending_payment:
    "Complete your digital payment so we can start preparing your order.",
  paid: "Your digital payment is confirmed. We’re preparing the order for dispatch.",
  ready_to_ship:
    "Your order is packed. Please make sure someone can receive it.",
  shipped: "Watch the tracking updates and keep your delivery details handy.",
  delivered:
    "Your order has arrived. Check the items before completing your setup.",
};

const COD_STATUS_INSTRUCTIONS: Record<string, string> = {
  pending_payment:
    "We’ve received your order. Payment is due when the courier delivers it.",
  paid: "Your COD order is confirmed. We’ll collect payment when the courier delivers it.",
  ready_to_ship:
    "Your order is packed. Please make sure someone can receive it and pay on delivery.",
  shipped:
    "Watch the tracking updates and keep your cash payment ready for delivery.",
  delivered:
    "Your order arrived and payment was collected at the doorstep. The courier remits the funds to the seller after delivery.",
};

const STATUS_STYLES: Record<
  string,
  { card: string; icon: string; text: string }
> = {
  pending_payment: {
    card: "border-amber-200 bg-amber-50/80",
    icon: "border-amber-500 bg-amber-500 text-white",
    text: "text-amber-950",
  },
  paid: {
    card: "border-sky-200 bg-sky-50/80",
    icon: "border-sky-600 bg-sky-600 text-white",
    text: "text-sky-950",
  },
  ready_to_ship: {
    card: "border-violet-200 bg-violet-50/80",
    icon: "border-violet-600 bg-violet-600 text-white",
    text: "text-violet-950",
  },
  shipped: {
    card: "border-indigo-200 bg-indigo-50/80",
    icon: "border-indigo-600 bg-indigo-600 text-white",
    text: "text-indigo-950",
  },
  delivered: {
    card: "border-emerald-200 bg-emerald-50/80",
    icon: "border-emerald-600 bg-emerald-600 text-white",
    text: "text-emerald-950",
  },
};

export function OrderStatusTimeline({
  steps,
  currentIndex,
  paymentMethod,
  paymentCollectionState,
}: {
  steps: string[];
  currentIndex: number;
  paymentMethod?: string | null;
  paymentCollectionState?: string | null;
}) {
  const currentIndicator = useRef<HTMLSpanElement>(null);
  const isCod = [
    "cod",
    "cash",
    "cash_on_delivery",
    "cash-on-delivery",
  ].includes(
    String(paymentMethod ?? "")
      .trim()
      .toLowerCase(),
  );
  const labels = isCod ? COD_STATUS_LABELS : STATUS_LABELS;
  const instructions = isCod ? COD_STATUS_INSTRUCTIONS : STATUS_INSTRUCTIONS;
  const codPaymentState = String(paymentCollectionState ?? "").trim().toLowerCase();

  useEffect(() => {
    const indicator = currentIndicator.current;
    if (
      !indicator ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const animation = animate(indicator, {
      scale: [1, 1.22, 1],
      opacity: [1, 0.58, 1],
      duration: 1500,
      ease: "inOut(2)",
      loop: true,
    });
    return () => {
      animation.pause();
    };
  }, [currentIndex]);

  return (
    <ol
      className="mt-5 grid gap-3 sm:grid-cols-5"
      aria-label={`Order status timeline; current step ${labels[steps[currentIndex]] ?? "Order update"}`}
    >
      {steps.map((step, index) => {
        const isComplete = index < currentIndex;
        const isCurrent = index === currentIndex;
        const statusStyle =
          STATUS_STYLES[step] ?? STATUS_STYLES.pending_payment;
        const cardClass = isCurrent
          ? `${statusStyle.card} ring-2 ring-offset-2 ring-current/20`
          : "border-outline-variant/20 bg-surface-container-lowest";
        const iconClass = isCurrent
          ? statusStyle.icon
          : isComplete
            ? "border-outline-variant/50 bg-surface-container text-on-surface-variant"
            : "border-outline-variant/40 bg-white/70 text-on-surface-variant";
        return (
          <li
            key={step}
            className="relative"
            aria-current={isCurrent ? "step" : undefined}
          >
            <div
              className={`flex min-h-28 flex-col rounded-xl border p-4 ${cardClass}`}
            >
              <div className="flex items-center gap-3">
                <span
                  ref={isCurrent ? currentIndicator : undefined}
                  aria-hidden="true"
                  className={`grid size-7 shrink-0 place-items-center rounded-full border-2 text-xs font-bold ${iconClass}`}
                >
                  {isComplete ? "✓" : index + 1}
                </span>
                <span
                  className={`text-sm font-semibold ${isCurrent ? statusStyle.text : isComplete ? "text-primary" : "text-on-surface-variant"}`}
                >
                  {labels[step] ?? "Order update"}
                </span>
              </div>
              <p
                className={`mt-3 text-xs leading-5 ${isCurrent ? `font-medium ${statusStyle.text}` : "text-on-surface-variant"}`}
              >
                {isCurrent ? "Current step · " : ""}
                {isCod && step === "delivered" && codPaymentState === "settled"
                  ? "Your order arrived, payment was collected, and the courier remitted the funds to the seller."
                  : instructions[step] ??
                    "We’ll keep you updated as your order progresses."}
              </p>
            </div>
            {index < steps.length - 1 ? (
              <span
                aria-hidden="true"
                className={`absolute -right-3 top-1/2 hidden h-px w-3 sm:block ${index < currentIndex ? "bg-primary/60" : "bg-outline-variant/40"}`}
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
