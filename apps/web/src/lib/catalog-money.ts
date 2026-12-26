/**
 * Webcake store and admin APIs expose monetary amounts as integers in the
 * smallest currency unit (same as the commerce API: centavos for PHP, yen for JPY).
 *
 * Staging check: compare cart.total from GET /store/carts/:id to the PSP
 * checkout amount; they must match after applying minorUnitDivisor(currency).
 */

import { minorToMajor, minorUnitDivisor } from "@/lib/platform/multi-region";

export { minorUnitDivisor };

/** Normalize provider currency identifiers such as `PHP100` to ISO 4217. */
export function normalizeCurrencyCode(value: string | null | undefined): string {
  const normalized = value?.trim().toUpperCase() ?? "";
  return normalized.match(/^([A-Z]{3})(?:\d+)?$/)?.[1] ?? (normalized || "PHP");
}

/**
 * Converts a commerce integer total (smallest currency unit) to major units for UI.
 */
export function catalogMinorToMajor(totalMinor: number, currencyCode: string): number {
  const major = minorToMajor(totalMinor, currencyCode);
  return Math.round(major * 1e6) / 1e6;
}
