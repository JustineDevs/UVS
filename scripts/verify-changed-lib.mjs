const CONFIG_FILE_PATTERN = /(^|\/)(?:package\.json|pnpm-lock\.yaml|turbo\.json|wrangler\.jsonc|vercel\.json|tsconfig[^/]*\.json|eslint\.config\.[^/]+)$/;

export function classifyChangedFiles(files) {
  const has = (prefix) => files.some((file) => file === prefix || file.startsWith(`${prefix}/`));
  const hasAny = (...prefixes) => prefixes.some(has);
  const workerChanged = has("workers/backend");
  const validationChanged = has("packages/validation");
  const apiCollectionChanged = has("collections/uvs-api");
  const routeLikeWorkerChanged = files.some(
    (file) =>
      file.startsWith("workers/backend/src/") &&
      file.endsWith(".ts") &&
      !file.endsWith(".test.ts"),
  );

  return {
    workerChanged,
    validationChanged,
    apiCollectionChanged,
    routeLikeWorkerChanged,
    stateMatrixChanged: routeLikeWorkerChanged || validationChanged || has("collections/uvs-api/state-matrix"),
    databaseChanged: hasAny("packages/database", "workers/backend/migrations"),
    webChanged: hasAny("apps/web", "packages/ui", "packages/platform-data", "packages/user-preferences"),
    configChanged: files.some((file) => CONFIG_FILE_PATTERN.test(file)),
    docsOnly: files.every((file) => /^(?:docs\/|README(?:\..*)?$|.*\.md$|\.gitignore$|\.cursorignore$)/.test(file)),
    contractRequired: routeLikeWorkerChanged || validationChanged,
  };
}

export function missingApiContract(files) {
  const classification = classifyChangedFiles(files);
  return classification.contractRequired && !classification.apiCollectionChanged;
}
