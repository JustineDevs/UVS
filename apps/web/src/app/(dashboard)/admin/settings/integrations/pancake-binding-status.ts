export type PancakeBindingLookup<T> =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "unbound" }
  | { state: "ready"; binding: T };

export function resolvePancakeBindingLookup<T>(
  response: { binding: T | null } | undefined,
  error: unknown,
): PancakeBindingLookup<T> {
  if (error) {
    return {
      state: "error",
      message: error instanceof Error
        ? error.message
        : "Storefront binding status could not be checked. Try again shortly.",
    };
  }
  if (!response) return { state: "loading" };
  if (!response.binding) return { state: "unbound" };
  return { state: "ready", binding: response.binding };
}
