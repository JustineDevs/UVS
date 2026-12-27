import fs from "node:fs/promises";
import path from "node:path";

const file = path.join(
  process.cwd(),
  "apps/web/src/app/(public)/site-map/page.tsx",
);
const source = await fs.readFile(file, "utf8");

if (!/export const dynamic\s*=\s*["']force-dynamic["']\s*;/.test(source)) {
  throw new Error("site-map must dynamically read its catalog-backed links");
}
if (!/fetchProductSlugsForSitemapResult\(1000\)/.test(source)) {
  throw new Error("site-map must render product links from the Worker catalog");
}

console.log("[site-map-runtime] catalog-backed site map uses a live read");
