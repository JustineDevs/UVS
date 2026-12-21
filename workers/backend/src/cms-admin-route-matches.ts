/**
 * Matches the CMS administration surface without coupling route recognition to
 * the request dispatcher. Keeping this table together makes the public/admin
 * route boundary easy to audit and keeps handler orchestration focused on
 * execution and error policy.
 */
export function matchCmsAdminRoutes(request: Request, path: string) {
  const method = request.method;
  const cmsAdminCreateMatch =
    method === "POST" &&
    (path === "/admin/cms/pages" || path === "/api/admin/cms/pages");
  const cmsAdminPageListMatch =
    method === "GET" &&
    (path === "/admin/cms/pages" || path === "/api/admin/cms/pages");
  const cmsAdminUpdateMatch =
    method === "PUT" || method === "PATCH"
      ? path.match(/^\/(?:api\/)?admin\/cms\/pages\/([^/]+)$/)
      : null;
  const cmsAdminPageDetailMatch = ["GET", "DELETE"].includes(method)
    ? path.match(/^\/(?:api\/)?admin\/cms\/pages\/([^/]+)$/)
    : null;
  const cmsAdminPageMutationsMatch =
    method === "GET"
      ? path.match(/^\/(?:api\/)?admin\/cms\/pages\/([^/]+)\/mutations$/)
      : null;
  const cmsAdminNavigationMatch =
    (method === "GET" || method === "PUT") &&
    (path === "/admin/cms/navigation" || path === "/api/admin/cms/navigation");
  const cmsAdminNavigationPublishMatch =
    method === "POST" &&
    (path === "/admin/cms/navigation/publish" ||
      path === "/api/admin/cms/navigation/publish");
  const cmsAdminAnnouncementMatch =
    ["GET", "PUT", "DELETE"].includes(method) &&
    (path === "/admin/cms/announcement" ||
      path === "/api/admin/cms/announcement");
  const cmsAdminBlogMatch =
    ["GET", "POST"].includes(method) &&
    (path === "/admin/cms/blog" || path === "/api/admin/cms/blog");
  const cmsAdminBlogBulkMatch =
    method === "POST" &&
    (path === "/admin/cms/blog/bulk" || path === "/api/admin/cms/blog/bulk");
  const cmsAdminBlogExportMatch =
    method === "GET" &&
    (path === "/admin/cms/blog/export" ||
      path === "/api/admin/cms/blog/export");
  const cmsAdminFormSubmissionsExportMatch =
    method === "GET" &&
    (path === "/admin/cms/forms/submissions/export" ||
      path === "/api/admin/cms/forms/submissions/export");
  const cmsAdminFormSubmissionsMatch =
    (method === "GET" &&
      (path === "/admin/cms/forms/submissions" ||
        path === "/api/admin/cms/forms/submissions")) ||
    (method === "PATCH"
      ? path.match(/^\/(?:api\/)?admin\/cms\/forms\/submissions\/([^/]+)$/)
      : null);
  const cmsAdminBlogDetailMatch = ["GET", "PUT", "DELETE"].includes(method)
    ? path.match(/^\/(?:api\/)?admin\/cms\/blog\/([^/]+)$/)
    : null;
  const cmsAdminCategoryMatch =
    ["GET", "POST"].includes(method) &&
    (path === "/admin/cms/category-content" ||
      path === "/api/admin/cms/category-content");
  const cmsAdminCategorySyncMatch =
    method === "POST" &&
    path === "/api/admin/cms/category-content/sync-from-catalog";
  const cmsAdminCategoryGapsMatch =
    method === "GET" &&
    path === "/api/admin/cms/category-content/catalog-gaps";
  const cmsAdminBlockPresetsMatch =
    ["GET", "POST"].includes(method) &&
    (path === "/admin/cms/block-presets" ||
      path === "/api/admin/cms/block-presets");
  const cmsAdminBlockPresetDetailMatch =
    method === "DELETE"
      ? path.match(/^\/(?:api\/)?admin\/cms\/block-presets\/([^/]+)$/)
      : null;
  const cmsAdminFormSettingsMatch =
    ["GET", "PUT"].includes(method) &&
    (path === "/admin/cms/forms/settings" ||
      path === "/api/admin/cms/forms/settings");
  const cmsAdminExperimentsMatch =
    method === "GET" &&
    (path === "/admin/cms/experiments" ||
      path === "/api/admin/cms/experiments");
  const cmsAdminExperimentCreateMatch =
    method === "POST" &&
    (path === "/admin/cms/experiments" ||
      path === "/api/admin/cms/experiments");
  const cmsAdminExperimentDetailMatch =
    method === "PUT"
      ? path.match(/^\/(?:api\/)?admin\/cms\/experiments\/([^/]+)$/)
      : null;
  const cmsAdminComponentsMatch =
    ["GET", "POST"].includes(method) &&
    (path === "/admin/cms/components" || path === "/api/admin/cms/components");
  const cmsAdminComponentDetailMatch = [
    "GET",
    "PATCH",
    "POST",
    "DELETE",
  ].includes(method)
    ? path.match(/^\/(?:api\/)?admin\/cms\/components\/([^/]+)$/)
    : null;
  const cmsAdminRedirectsMatch =
    ["GET", "POST"].includes(method) &&
    (path === "/admin/cms/redirects" || path === "/api/admin/cms/redirects");
  const cmsAdminRedirectDetailMatch = ["PUT", "DELETE"].includes(method)
    ? path.match(/^\/(?:api\/)?admin\/cms\/redirects\/([^/]+)$/)
    : null;
  const cmsAdminRedirectBulkMatch =
    method === "PATCH" &&
    (path === "/admin/cms/redirects/bulk" ||
      path === "/api/admin/cms/redirects/bulk");
  const cmsAdminRedirectExportMatch =
    method === "GET" &&
    (path === "/admin/cms/redirects/export" ||
      path === "/api/admin/cms/redirects/export");
  const cmsAdminRedirectImportMatch =
    method === "POST" &&
    (path === "/admin/cms/redirects/import" ||
      path === "/api/admin/cms/redirects/import");
  const cmsAdminRedirectResolveMatch =
    method === "GET" &&
    (path === "/admin/cms/redirects/resolve" ||
      path === "/api/admin/cms/redirects/resolve");

  return {
    cmsAdminCreateMatch,
    cmsAdminPageListMatch,
    cmsAdminUpdateMatch,
    cmsAdminPageDetailMatch,
    cmsAdminPageMutationsMatch,
    cmsAdminNavigationMatch,
    cmsAdminNavigationPublishMatch,
    cmsAdminAnnouncementMatch,
    cmsAdminBlogMatch,
    cmsAdminBlogBulkMatch,
    cmsAdminBlogExportMatch,
    cmsAdminFormSubmissionsExportMatch,
    cmsAdminFormSubmissionsMatch,
    cmsAdminBlogDetailMatch,
    cmsAdminCategoryMatch,
    cmsAdminCategorySyncMatch,
    cmsAdminCategoryGapsMatch,
    cmsAdminBlockPresetsMatch,
    cmsAdminBlockPresetDetailMatch,
    cmsAdminFormSettingsMatch,
    cmsAdminExperimentsMatch,
    cmsAdminExperimentCreateMatch,
    cmsAdminExperimentDetailMatch,
    cmsAdminComponentsMatch,
    cmsAdminComponentDetailMatch,
    cmsAdminRedirectsMatch,
    cmsAdminRedirectDetailMatch,
    cmsAdminRedirectBulkMatch,
    cmsAdminRedirectExportMatch,
    cmsAdminRedirectImportMatch,
    cmsAdminRedirectResolveMatch,
  };
}
