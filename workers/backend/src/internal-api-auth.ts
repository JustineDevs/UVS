/** Compare internal credentials without short-circuiting on the first byte. */
function secureEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  if (a.length !== b.length) return false;
  let result = 0;
  for (let index = 0; index < a.length; index += 1) result |= a[index] ^ b[index];
  return result === 0;
}

export function hasValidInternalApiKey(request: Request, configured: string | undefined): boolean {
  const expected = configured?.trim();
  const supplied = request.headers.get("X-Internal-API-Key")?.trim();
  return Boolean(expected && supplied && secureEqual(supplied, expected));
}
