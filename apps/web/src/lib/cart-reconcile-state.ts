import type { CartLine, ReconciledCartLine } from "./cart";

export type CartReconcileResponse = {
  lines: ReconciledCartLine[];
  cartTotal: number | null;
  currencyCode: string | null;
  reconciledAt: string | null;
};

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Build the minimal request payload so client-only cart metadata never becomes API authority. */
export function cartReconcileRequestLines(
  lines: CartLine[],
): Array<{ variantId: string; quantity: number }> {
  return lines.map(({ variantId, quantity }) => ({ variantId, quantity }));
}

/** Convert a failed reconciliation payload into stable, line-scoped UI errors. */
export function cartReconcileLineErrors(
  payload: unknown,
): Record<string, string> {
  const body = record(payload);
  const rows = Array.isArray(body?.lines) ? body.lines : [];
  const errors: Record<string, string> = {};
  for (const row of rows) {
    const item = record(row);
    if (typeof item?.variantId === "string" && item.status === "error") {
      errors[item.variantId] =
        "This item could not be refreshed. Try again.";
    }
  }
  return errors;
}

/** Normalize provider data before it reaches the cart state machine. */
export function parseCartReconcileResponse(payload: unknown): CartReconcileResponse {
  const body = record(payload);
  const rows = Array.isArray(body?.lines) ? body.lines : [];
  const lines = rows.filter((row): row is ReconciledCartLine => {
    const item = record(row);
    return typeof item?.variantId === "string" && item.variantId.length > 0;
  });
  const currency = typeof body?.currency === "string" ? body.currency.trim() : "";
  const reconciledAt =
    typeof body?.reconciledAt === "string" ? body.reconciledAt : null;
  return {
    lines,
    cartTotal:
      typeof body?.cartTotal === "number" && Number.isFinite(body.cartTotal)
        ? body.cartTotal
        : null,
    currencyCode: currency ? currency.toUpperCase() : null,
    reconciledAt,
  };
}
