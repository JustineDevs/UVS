/**
 * Owner-facing hints for each admin area. Matched by pathname; longest prefix wins.
 */

export type AdminPageHelpEntry = {
  /** Short overview of why the screen exists */
  purpose: string;
  /** Practical tips without assuming technical roles */
  usage: string;
};

const ADMIN_PAGE_HELP: Record<string, AdminPageHelpEntry> = {
  "/admin": {
    purpose:
      "Summary of the UVS storefront and its commerce integration boundary.",
    usage:
      "Use Storefront to manage customer-facing content. The connected commerce platform remains responsible for products, stock, orders, customers, promotions, fulfillment, POS, CRM, and internal operations.",
  },
  "/admin/build": {
    purpose: "Build and publish the storefront homepage and website content.",
    usage:
      "Edit the storefront in one workspace and preview before publishing. Product identity, prices, stock, and sellability come from the connected catalog.",
  },
  "/admin/settings/integrations": {
    purpose: "Health of the commerce integration used by the storefront.",
    usage: "Keep credentials server-side and use the documented webhook and bounded recovery workflow.",
  },
  "/admin/settings/preferences": {
    purpose: "Personal options for using this back office.",
    usage: "Adjust what helps your daily work; many changes apply the next time you load a page.",
  },
  "/admin/users": {
    purpose: "Staff list, roles, and PINs used at the register and for approvals.",
    usage: "Add people, set PINs where your policy requires them, and keep sign-in access aligned with your administrator.",
  },
  "/admin/reviews": {
    purpose: "Customer product reviews for moderation and what appears on the site.",
    usage: "Approve or hide according to your policy. Open the product in the catalog when you need full context.",
  },
  "/admin/campaigns": {
    purpose: "Planned marketing sends or promotions when the feature is configured.",
    usage: "Schedule messages, choose audiences, and review results against your marketing plan.",
  },
};

const sortedHelpKeys = Object.keys(ADMIN_PAGE_HELP).sort(
  (a, b) => b.length - a.length,
);

export function getAdminPageHelp(pathname: string): AdminPageHelpEntry | null {
  const p = (pathname || "/admin").replace(/\/$/, "") || "/admin";
  if (ADMIN_PAGE_HELP[p]) {
    return ADMIN_PAGE_HELP[p];
  }
  for (const key of sortedHelpKeys) {
    if (key === "/admin") {
      continue;
    }
    if (p === key || p.startsWith(`${key}/`)) {
      return ADMIN_PAGE_HELP[key];
    }
  }
  return ADMIN_PAGE_HELP["/admin"] ?? null;
}
