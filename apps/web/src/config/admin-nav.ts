/**
 * Single source for sidebar and command palette (Cmd+K) navigation.
 *
 * Sidebar groups contain task hubs. Less frequent deep routes stay available through
 * each hub's expandable children and the command palette.
 *
 * Storefront is the single storefront-content entry point. Internal content APIs remain private implementation details.
 */
export type AdminNavItem = {
  href: string;
  label: string;
  icon: string;
  permission: string;
  children?: readonly AdminNavItem[];
};

export const ADMIN_NAV_GROUPS: {
  label: string;
  items: readonly AdminNavItem[];
}[] = [
  {
    label: "Commerce",
    items: [
      {
        href: "/admin",
        label: "Dashboard",
        icon: "dashboard",
        permission: "dashboard:read",
      },
    ],
  },
  {
    label: "Customers",
    items: [
      {
        href: "/admin/reviews",
        label: "Customer feedback",
        icon: "rate_review",
        permission: "content:read",
        children: [
          {
            href: "/admin/reviews",
            label: "Reviews",
            icon: "rate_review",
            permission: "content:read",
          },
        ],
      },
    ],
  },
  {
    label: "Content",
    items: [
      {
        href: "/admin/build",
        label: "Storefront",
        icon: "storefront",
        permission: "content:read",
        children: [
          {
            href: "/admin/campaigns",
            label: "Campaigns",
            icon: "campaign",
            permission: "campaigns:read",
          },
          {
            href: "/admin/api-reference",
            label: "API reference",
            icon: "code",
            permission: "dashboard:read",
          },
        ],
      },
    ],
  },
  {
    label: "Operations",
    items: [
      {
        href: "/admin/users",
        label: "Users",
        icon: "badge",
        permission: "employees:read",
        children: [
          {
            href: "/admin/roles",
            label: "Roles & permissions",
            icon: "admin_panel_settings",
            permission: "employees:read",
          },
          {
            href: "/admin/users",
            label: "Users",
            icon: "group",
            permission: "employees:read",
          },
        ],
      },
    ],
  },
  {
    label: "More",
    items: [
      {
        href: "/admin/settings/preferences",
        label: "Settings",
        icon: "settings",
        permission: "settings:read",
        children: [
          {
            href: "/admin/settings/runtime",
            label: "Runtime settings",
            icon: "tune",
            permission: "settings:read",
          },
        ],
      },
    ],
  },
];

export function flattenAdminNavItems(
  items: readonly AdminNavItem[],
): AdminNavItem[] {
  return items.flatMap((item) => [
    item,
    ...flattenAdminNavItems(item.children ?? []),
  ]);
}

/** Storefront content entry point shown in Cmd+K. */
export const ADMIN_COMMAND_BUILD_GROUPS: {
  label: string;
  items: readonly AdminNavItem[];
}[] = [
  {
    label: "Storefront",
    items: [
      {
        href: "/admin/build",
        label: "Storefront builder",
        icon: "storefront",
        permission: "content:read",
      },
    ],
  },
];
