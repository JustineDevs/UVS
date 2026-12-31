import assert from "node:assert/strict";
import test from "node:test";
import type { WorkerDatabaseClient } from "./database.ts";
import {
  handleStorefrontChromeRequest,
  handleStorefrontHomeRequest,
  handleStorefrontMetadataRequest,
} from "./storefront-public.ts";

function database(
  query: WorkerDatabaseClient["query"],
): WorkerDatabaseClient {
  return { query, async end() {} };
}

test("public metadata reads the bounded Worker projection", async () => {
  let sql = "";
  const response = await handleStorefrontMetadataRequest(
    new Request("https://worker.test/storefront/public-metadata"),
    database(async (text, values) => {
      sql = text;
      assert.deepEqual(values, ["default"]);
      return { rows: [{ payload: { storeName: " UVS " } }], rowCount: 1 };
    }),
  );
  assert.equal(response.status, 200);
  assert.match(sql, /SELECT payload FROM public\.storefront_public_metadata/);
  assert.deepEqual(await response.json(), { metadata: { storeName: " UVS " } });
});

test("storefront chrome combines only public read projections", async () => {
  const response = await handleStorefrontChromeRequest(
    new Request("https://worker.test/store/chrome?locale=en"),
    database(async (text) => {
      if (text.includes("FROM public.cms_navigation")) {
        return { rows: [{ header_links: [{ href: "/shop", label: "Shop" }], header_links_mobile: [], footer_columns: [], footer_bottom_links: [], social_links: [] }], rowCount: 1 };
      }
      if (text.includes("FROM public.cms_announcement")) {
        return { rows: [{ id: "a1", body: "Sale", body_format: "plain", link_url: null, link_label: null, dismissible: true, starts_at: null, ends_at: null, locale: "en", priority: 1, stack_group: null, region_code: null }], rowCount: 1 };
      }
      if (text.includes("FROM public.cms_ab_experiments")) {
        return { rows: [{ experiment_key: "hero", name: "Hero", variants: [], active: true, starts_at: null, ends_at: null, traffic_cap_pct: 100, target_page_slug: "home", target_component_key: "hero" }], rowCount: 1 };
      }
      return { rows: [{ payload: { storeName: "UVS" } }], rowCount: 1 };
    }),
    "org-1",
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    navigation: { headerLinks: [{ href: "/shop", label: "Shop" }], headerLinksMobile: [], footerColumns: [], footerBottomLinks: [], socialLinks: [] },
    announcements: [{ id: "a1", body: "Sale", body_format: "plain", link_url: null, link_label: null, dismissible: true, starts_at: null, ends_at: null, locale: "en", priority: 1, stack_group: null, region_code: null }],
    experiments: [{ experiment_key: "hero", name: "Hero", variants: [], active: true, starts_at: null, ends_at: null, traffic_cap_pct: 100, target_page_slug: "home", target_component_key: "hero" }],
    metadata: { storeName: "UVS" },
  });
});

test("storefront chrome preserves projection failures instead of returning empty success", async () => {
  const response = await handleStorefrontChromeRequest(
    new Request("https://worker.test/store/chrome?locale=en"),
    database(async (text) => {
      if (text.includes("FROM public.cms_navigation")) {
        throw new Error("navigation database unavailable");
      }
      return { rows: [], rowCount: 0 };
    }),
    "org-1",
  );

  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "storefront_chrome_unavailable" });
});

test("published CMS home content is preferred over the legacy home row", async () => {
  const queries: string[] = [];
  const response = await handleStorefrontHomeRequest(
    new Request("https://worker.test/storefront/home"),
    database(async (text) => {
      queries.push(text);
      if (text.includes("FROM public.cms_pages")) {
        return {
          rows: [
            {
              id: "page-1",
              organization_id: "org-1",
              slug: "home",
              locale: "en",
              page_type: "home",
              title: "Home",
              body: "",
              blocks: [],
              tree: [{ id: "root", type: "section", props: {}, children: [] }],
              status: "published",
              published_at: null,
              scheduled_publish_at: null,
              meta_title: null,
              meta_description: null,
              canonical_url: null,
              og_image_url: null,
              json_ld: null,
              version: 1,
              updated_at: "2026-01-01T00:00:00Z",
            },
          ],
          rowCount: 1,
        };
      }
      throw new Error("legacy row must not be queried");
    }),
    "org-1",
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { page?: { slug?: string } };
  assert.equal(body.page?.slug, "home");
  assert.equal(queries.length, 1);
});

test("home falls back to the legacy payload when no published page exists", async () => {
  const response = await handleStorefrontHomeRequest(
    new Request("https://worker.test/storefront/home"),
    database(async (text) => {
      if (text.includes("FROM public.cms_pages")) return { rows: [], rowCount: 0 };
      return { rows: [{ payload: { hero: { line1: "Legacy" } } }], rowCount: 1 };
    }),
    "org-1",
  );
  assert.deepEqual(await response.json(), { home: { hero: { line1: "Legacy" } } });
});
