import { readFile } from "node:fs/promises";

const source = await readFile(new URL("./dev-worker-first.mjs", import.meta.url), "utf8");
const routerSource = await readFile(new URL("../workers/backend/src/router.ts", import.meta.url), "utf8");
const required = [
  ["const localCmsOrganization", "local Worker CMS tenant resolution"],
  ["CMS_ORGANIZATION_ID: localCmsOrganization", "local Worker CMS tenant"],
  ["DEFAULT_ORGANIZATION_ID: localCmsOrganization", "local Worker default tenant"],
  ["CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_APP_HYPERDRIVE", "local Preview database connection"],
  ["`CMS_ORGANIZATION_ID:${process.env.CMS_ORGANIZATION_ID?.trim() || \"uvs-preview\"}`", "Wrangler Preview CMS tenant override"],
  ["`DEFAULT_ORGANIZATION_ID:${process.env.CMS_ORGANIZATION_ID?.trim() || \"uvs-preview\"}`", "Wrangler Preview default tenant override"],
  ['normalizeLocalWorkerTenant', "runtime tenant alignment defense-in-depth"],
];

const missing = required.filter(([needle]) => {
  const haystack = needle === "normalizeLocalWorkerTenant" ? `${source}\n${routerSource}` : source;
  return !haystack.includes(needle);
});
if (missing.length > 0) {
  for (const [, label] of missing) console.error(`[local-worker-tenant] missing ${label}`);
  process.exit(1);
}

if (!source.includes('loadDotenv({ path: join(root, ".env.local"), override: true })')) {
  console.error("[local-worker-tenant] local .env.local values must override stale inherited runtime values");
  process.exit(1);
}

console.log("[local-worker-tenant] local Worker and web app share the configured Preview tenant");
