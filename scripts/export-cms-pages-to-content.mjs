#!/usr/bin/env node

import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { getCmsComponentDefinition } from "../packages/platform-data/src/cms-component-registry.ts";

const root = resolve(new URL("..", import.meta.url).pathname);
const pagesDir = join(root, "apps/web/content/pages");

function arg(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? "" : process.argv[index + 1] ?? "";
}

function normalizeSlug(value) {
  const slug = String(value ?? "").trim().replace(/^\/+|\/+$/g, "").toLowerCase();
  return slug === "home" ? "" : slug;
}

function jsonObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

async function readPayload() {
  const input = arg("--input");
  if (input) return JSON.parse(readFileSync(resolve(input), "utf8"));
  const url = arg("--url") || "http://127.0.0.1:3000/api/admin/cms/pages";
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`CMS API returned HTTP ${response.status}`);
  return response.json();
}

function sectionFromBlock(block, pageSlug) {
  const rawType = String(block?.componentId ?? block?.type ?? "").trim();
  const type = rawType.replaceAll("_", "-");
  const definition = getCmsComponentDefinition(type);
  if (!definition) {
    throw new Error(`Cannot export unknown component "${rawType}" from page "${pageSlug || "/"}".`);
  }
  const settings = jsonObject(block?.props);
  const section = {
    id: String(block?.id ?? "").trim(),
    type: definition.id,
    settings,
  };
  if (!section.id) throw new Error(`Cannot export a block without an id from page "${pageSlug || "/"}".`);
  if (typeof block?.variantId === "string" && block.variantId.trim()) section.variantId = block.variantId;
  if (block?.slots && typeof block.slots === "object" && !Array.isArray(block.slots)) section.slots = block.slots;
  if (block?.styleOverrides && typeof block.styleOverrides === "object" && !Array.isArray(block.styleOverrides)) {
    section.styles = Object.fromEntries(Object.entries(block.styleOverrides).filter(([, value]) => typeof value === "string"));
  }
  return section;
}

function filePathForSlug(slug) {
  return join(pagesDir, `${slug || "home"}.json`);
}

const payload = await readPayload();
const rows = Array.isArray(payload) ? payload : payload?.data;
if (!Array.isArray(rows)) throw new Error("CMS payload must contain a data array.");

const updates = [];
for (const row of rows) {
  const slug = normalizeSlug(row?.slug);
  const path = filePathForSlug(slug);
  if (!existsSync(path)) {
    console.warn(`Skipping CMS page "${slug || "/"}": no matching content file.`);
    continue;
  }
  const current = JSON.parse(readFileSync(path, "utf8"));
  const blocks = Array.isArray(row?.blocks)
    ? row.blocks.filter((block) => block?.id !== "__cms-page-dom__" && block?.type !== "cms_page_dom")
    : [];
  const hasContent = Boolean(String(row?.body ?? "").trim() || blocks.length);
  if (!hasContent) {
    console.log(`No database content to export for ${slug || "/"}; keeping the file content.`);
    continue;
  }
  const next = {
    ...current,
    title: String(row?.title ?? current.title),
    renderer: "blocks",
    ...(String(row?.body ?? "").trim() ? { body: String(row.body) } : {}),
    sections: blocks.map((block) => sectionFromBlock(block, slug)),
  };
  if (row?.meta_title || row?.meta_description || row?.canonical_url || row?.og_image_url) {
    next.seo = {
      ...(row.meta_title ? { title: String(row.meta_title) } : {}),
      ...(row.meta_description ? { description: String(row.meta_description) } : {}),
      ...(row.canonical_url ? { canonicalUrl: String(row.canonical_url) } : {}),
      ...(row.og_image_url ? { imageUrl: String(row.og_image_url) } : {}),
    };
  }
  updates.push({ path, next });
}

if (process.argv.includes("--dry-run")) {
  console.log(`Dry run: ${updates.length} file(s) would be updated.`);
  process.exit(0);
}

for (const { path, next } of updates) {
  const temporaryPath = `${path}.tmp-${process.pid}`;
  writeFileSync(temporaryPath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  renameSync(temporaryPath, path);
  console.log(`Updated ${path}`);
}
console.log(`Export complete: ${updates.length} file(s) updated.`);
