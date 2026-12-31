#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const apiRoot = path.join(root, "apps/web/src/app/api");
const registryPath = path.join(root, "apps/web/src/lib/admin-api-contract-registry.ts");
const exceptionsPath = path.join(root, "docs/api-contract-exceptions.json");
const requestExceptionsPath = path.join(root, "docs/api-request-contract-exceptions.json");
const methods = ["GET", "POST", "PUT", "PATCH", "DELETE"];

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(absolute) : entry.name === "route.ts" ? [absolute] : [];
  });
}

function routePath(sourcePath) {
  const relative = path.relative(apiRoot, path.dirname(sourcePath));
  const segments = relative.split(path.sep).filter(Boolean).map((segment) => {
    if (/^\[\.\.\.(.+)\]$/.test(segment)) return `{${segment.slice(4, -1)}}`;
    if (/^\[(.+)\]$/.test(segment)) return `{${segment.slice(1, -1)}}`;
    return segment;
  });
  return `/${segments.join("/")}`.replace(/\/+/g, "/") || "/";
}

function declaredMethods(source) {
  const found = new Set();
  for (const method of methods) {
    const declaration = new RegExp(
      `export\\s+(?:(?:async\\s+)?function\\s+${method}\\b|const\\s+${method}\\b|\\{[^}]*\\b${method}\\b)`,
    );
    if (declaration.test(source)) found.add(method);
  }
  return [...found];
}

function registryKeys(source, sectionName) {
  const start = source.indexOf(`export const ${sectionName}`);
  if (start < 0) throw new Error(`missing ${sectionName}`);
  const end = source.indexOf("} as const", start);
  if (end < 0) throw new Error(`unterminated ${sectionName}`);
  return new Set(
    [...source.slice(start, end).matchAll(/"(get|post|put|patch|delete) ([^"]+)"\s*:/g)]
      .map((match) => `${match[1].toUpperCase()} ${match[2]}`),
  );
}

export function collectApiContractCoverage({ apiRoot: rootOverride = apiRoot, registryText, exceptions = null, requestExceptions = null } = {}) {
  const sourceRoot = rootOverride;
  const registry = registryText ?? fs.readFileSync(registryPath, "utf8");
  const exceptionRows = exceptions ?? JSON.parse(fs.readFileSync(exceptionsPath, "utf8"));
  const requestExceptionRows = requestExceptions ?? JSON.parse(fs.readFileSync(requestExceptionsPath, "utf8"));
  const responseKeys = registryKeys(registry, "adminResponseContracts");
  const requestKeys = registryKeys(registry, "adminRequestContracts");
  const exceptionMap = new Map(exceptionRows.map((row) => [`${row.method.toUpperCase()} ${row.path}`, row.reason]));
  const requestExceptionMap = new Map(requestExceptionRows.map((row) => [`${row.method.toUpperCase()} ${row.path}`, row.reason]));
  const routes = [];
  for (const sourcePath of walk(sourceRoot)) {
    for (const method of declaredMethods(fs.readFileSync(sourcePath, "utf8"))) {
      routes.push({ method, path: routePath(sourcePath), source: path.relative(root, sourcePath) });
    }
  }
  const actualKeys = new Set(routes.map((route) => `${route.method} ${route.path}`));
  const missingResponses = routes.filter((route) => {
    const key = `${route.method} ${route.path}`;
    return !responseKeys.has(key) && !exceptionMap.has(key);
  });
  const staleExceptions = [...exceptionMap.keys()].filter((key) => !actualKeys.has(key));
  const unreasonedExceptions = exceptionRows.filter((row) => typeof row.reason !== "string" || !row.reason.trim());
  const staleRequestExceptions = [...requestExceptionMap.keys()].filter((key) => !actualKeys.has(key));
  const unreasonedRequestExceptions = requestExceptionRows.filter((row) => typeof row.reason !== "string" || !row.reason.trim());
  const missingRequests = routes.filter((route) => {
    const key = `${route.method} ${route.path}`;
    return ["POST", "PUT", "PATCH"].includes(route.method) && !requestKeys.has(key)
      && !/\/export$/.test(route.path) && !/\/callback$/.test(route.path)
      && !/\/track$/.test(route.path) && !/\/impression$/.test(route.path)
      && !/\/helpful\//.test(route.path) && !/\/report\//.test(route.path)
      && !requestExceptionMap.has(key);
  });
  return {
    routes,
    missingResponses,
    missingRequests,
    staleExceptions,
    unreasonedExceptions,
    staleRequestExceptions,
    unreasonedRequestExceptions,
    responseContractCount: responseKeys.size,
    requestContractCount: requestKeys.size,
  };
}

const result = collectApiContractCoverage();
const failures = [
  ...result.missingResponses.map((route) => `missing response contract: ${route.method} ${route.path} (${route.source})`),
  ...result.missingRequests.map((route) => `missing request contract: ${route.method} ${route.path} (${route.source})`),
  ...result.staleExceptions.map((key) => `stale exception: ${key}`),
  ...result.unreasonedExceptions.map((row) => `exception has no reason: ${row.method} ${row.path}`),
  ...result.staleRequestExceptions.map((key) => `stale request exception: ${key}`),
  ...result.unreasonedRequestExceptions.map((row) => `request exception has no reason: ${row.method} ${row.path}`),
];
if (failures.length) {
  console.error("[api-contract-coverage] failed");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`[api-contract-coverage] ${result.routes.length} route methods mapped; ${result.responseContractCount} response contracts, ${result.requestContractCount} request contracts, ${result.staleExceptions.length} stale exceptions`);
}
