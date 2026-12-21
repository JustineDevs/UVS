import type {
  CmsFooterColumn,
  CmsNavLink,
  CmsSocialLink,
  StorefrontSocialLink,
} from "@universal-music-store/platform-data";
import { StorefrontFooterClient } from "./StorefrontFooterClient";

const defaultColumns = [
  {
    title: "POLICIES",
    links: [
      { label: "Shipping", href: "/shipping" },
      { label: "Returns", href: "/returns" },
      { label: "Terms", href: "/terms" },
      { label: "Privacy", href: "/privacy" },
      { label: "Cookies", href: "/cookies" },
      { label: "Accessibility", href: "/accessibility" },
    ],
  },
  {
    title: "SUPPORT",
    links: [{ label: "Help center", href: "/help" }],
  },
];

// These links were removed from the public footer experience. CMS navigation
// can outlive a page/design change, so keep old saved navigation from bringing
// them back into the rendered footer.
const retiredFooterHrefs = new Set(["/preferences", "/site-map"]);

function filterFooterLinks(links: Array<{ label: string; href: string }>) {
  return links.filter((link) => !retiredFooterHrefs.has(link.href));
}

export function StorefrontFooter({
  cmsFooterColumns,
  cmsFooterBottomLinks,
  cmsSocialLinks,
  publicSocialLinks,
}: {
  cmsFooterColumns?: CmsFooterColumn[];
  cmsFooterBottomLinks?: CmsNavLink[];
  cmsSocialLinks?: CmsSocialLink[];
  publicSocialLinks?: StorefrontSocialLink[];
}) {
  const columns = cmsFooterColumns?.length
    ? cmsFooterColumns
        .map((column) => ({
          title: column.title,
          links: filterFooterLinks(
            column.links
              .filter((link) => link.href !== "/collections")
              .map((link) => ({ label: link.label, href: link.href })),
          ),
        }))
        .filter((column) => column.links.length > 0)
    : defaultColumns;
  const socialLinks: Array<{ label: string; href: string }> = [];
  const socialHrefs = new Set<string>();
  for (const link of [
    ...(cmsSocialLinks ?? []),
    ...(publicSocialLinks ?? []),
  ]) {
    if (socialHrefs.has(link.href)) continue;
    socialHrefs.add(link.href);
    socialLinks.push({ label: link.label, href: link.href });
  }

  return (
    <StorefrontFooterClient
      columns={columns}
      socialLinks={socialLinks}
      bottomLinks={filterFooterLinks(
        (cmsFooterBottomLinks ?? []).map((link) => ({
          label: link.label,
          href: link.href,
        })),
      )}
      copyright="© 2020 Universal Music Store. All rights reserved."
    />
  );
}
