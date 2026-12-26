import { readFileSync } from "node:fs";
import process from "node:process";
import pg from "pg";

const { Client } = pg;

export const PUBLIC_CONTENT_TABLES = Object.freeze([
  "cms_pages",
  "cms_navigation",
  "cms_category_content",
  "cms_blog_posts",
  "cms_media",
  "storefront_home_content",
]);

export const FORBIDDEN_CONTENT_TABLES = Object.freeze([
  "customers",
  "customer_addresses",
  "orders",
  "payment_attempts",
  "payment_ledger_transactions",
  "inventory",
  "pancake_catalog_read_projection",
  "pancake_catalog_variation_projection",
  "pancake_order_sagas",
  "admin_sessions",
  "hitpay_webhook_events",
]);

const queries = {
  cms_pages: `SELECT slug,locale,page_type,title,body,blocks,status,published_at,scheduled_publish_at,meta_title,meta_description,canonical_url,og_image_url,json_ld,version FROM public.cms_pages WHERE organization_id=$1 AND status='published' ORDER BY slug,locale`,
  cms_navigation: `SELECT id,header_links,footer_columns,social_links FROM public.cms_navigation WHERE organization_id=$1 AND id='default'`,
  cms_category_content: `SELECT collection_handle,locale,intro_html,banner_url,blocks FROM public.cms_category_content WHERE organization_id=$1 ORDER BY collection_handle,locale`,
  cms_blog_posts: `SELECT slug,locale,title,excerpt,body,cover_image_url,author_name,tags,status,published_at,scheduled_publish_at,meta_title,meta_description,json_ld FROM public.cms_blog_posts WHERE organization_id=$1 AND status='published' ORDER BY slug,locale`,
  cms_media: `SELECT storage_path,public_url,alt_text,mime_type,width,height FROM public.cms_media WHERE organization_id=$1 AND deleted_at IS NULL ORDER BY public_url`,
  storefront_home_content: `SELECT id,payload FROM public.storefront_home_content WHERE organization_id=$1 AND id='default'`,
};

function arg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function required(value, name) {
  if (!value?.trim()) throw new Error(`${name}_required`);
  return value.trim();
}

export function validatePromotion({ sourceOrg, targetOrg, apply = false }) {
  const source = required(sourceOrg, "source_org");
  const target = required(targetOrg, "target_org");
  if (source === target) throw new Error("source_and_target_org_must_differ");
  if (/production/i.test(target)) throw new Error("production_cannot_be_promotion_target");
  if (apply && !process.argv.includes("--apply")) throw new Error("apply_requires_explicit_flag");
  return { sourceOrg: source, targetOrg: target, apply };
}

async function readSnapshot(client, organizationId) {
  const snapshot = { schema: "uvs.cms.public-content.v1", sourceOrganizationId: organizationId, tables: {} };
  for (const table of PUBLIC_CONTENT_TABLES) {
    const result = await client.query(queries[table], [organizationId]);
    snapshot.tables[table] = result.rows;
  }
  return snapshot;
}

async function writeTable(client, table, targetOrg, rows) {
  for (const row of rows) {
    if (table === "cms_pages") {
      await client.query(`INSERT INTO public.cms_pages (organization_id,slug,locale,page_type,title,body,blocks,status,published_at,scheduled_publish_at,meta_title,meta_description,canonical_url,og_image_url,json_ld,version,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,now()) ON CONFLICT (organization_id,slug,locale) DO UPDATE SET page_type=EXCLUDED.page_type,title=EXCLUDED.title,body=EXCLUDED.body,blocks=EXCLUDED.blocks,status=EXCLUDED.status,published_at=EXCLUDED.published_at,scheduled_publish_at=EXCLUDED.scheduled_publish_at,meta_title=EXCLUDED.meta_title,meta_description=EXCLUDED.meta_description,canonical_url=EXCLUDED.canonical_url,og_image_url=EXCLUDED.og_image_url,json_ld=EXCLUDED.json_ld,version=EXCLUDED.version,updated_at=now()`, [targetOrg,row.slug,row.locale,row.page_type,row.title,row.body,JSON.stringify(row.blocks ?? []),row.status,row.published_at,row.scheduled_publish_at,row.meta_title,row.meta_description,row.canonical_url,row.og_image_url,JSON.stringify(row.json_ld),row.version]);
    } else if (table === "cms_navigation") {
      await client.query(`INSERT INTO public.cms_navigation (organization_id,id,header_links,footer_columns,social_links,updated_at) VALUES ($1,$2,$3::jsonb,$4::jsonb,$5::jsonb,now()) ON CONFLICT (organization_id,id) DO UPDATE SET header_links=EXCLUDED.header_links,footer_columns=EXCLUDED.footer_columns,social_links=EXCLUDED.social_links,updated_at=now()`, [targetOrg,row.id,JSON.stringify(row.header_links ?? []),JSON.stringify(row.footer_columns ?? []),JSON.stringify(row.social_links ?? [])]);
    } else if (table === "cms_category_content") {
      await client.query(`INSERT INTO public.cms_category_content (organization_id,collection_handle,locale,intro_html,banner_url,blocks,updated_at) VALUES ($1,$2,$3,$4,$5,$6::jsonb,now()) ON CONFLICT (organization_id,collection_handle,locale) DO UPDATE SET intro_html=EXCLUDED.intro_html,banner_url=EXCLUDED.banner_url,blocks=EXCLUDED.blocks,updated_at=now()`, [targetOrg,row.collection_handle,row.locale,row.intro_html,row.banner_url,JSON.stringify(row.blocks ?? [])]);
    } else if (table === "cms_blog_posts") {
      await client.query(`INSERT INTO public.cms_blog_posts (organization_id,slug,locale,title,excerpt,body,cover_image_url,author_name,tags,status,published_at,scheduled_publish_at,meta_title,meta_description,json_ld,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,now()) ON CONFLICT (organization_id,slug,locale) DO UPDATE SET title=EXCLUDED.title,excerpt=EXCLUDED.excerpt,body=EXCLUDED.body,cover_image_url=EXCLUDED.cover_image_url,author_name=EXCLUDED.author_name,tags=EXCLUDED.tags,status=EXCLUDED.status,published_at=EXCLUDED.published_at,scheduled_publish_at=EXCLUDED.scheduled_publish_at,meta_title=EXCLUDED.meta_title,meta_description=EXCLUDED.meta_description,json_ld=EXCLUDED.json_ld,updated_at=now()`, [targetOrg,row.slug,row.locale,row.title,row.excerpt,row.body,row.cover_image_url,row.author_name,row.tags,row.status,row.published_at,row.scheduled_publish_at,row.meta_title,row.meta_description,JSON.stringify(row.json_ld)]);
    } else if (table === "cms_media") {
      await client.query(`INSERT INTO public.cms_media (organization_id,storage_path,public_url,alt_text,mime_type,width,height) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (organization_id,public_url) DO UPDATE SET storage_path=EXCLUDED.storage_path,alt_text=EXCLUDED.alt_text,mime_type=EXCLUDED.mime_type,width=EXCLUDED.width,height=EXCLUDED.height,deleted_at=NULL`, [targetOrg,row.storage_path,row.public_url,row.alt_text,row.mime_type,row.width,row.height]);
    } else if (table === "storefront_home_content") {
      await client.query(`INSERT INTO public.storefront_home_content (organization_id,id,payload,updated_at) VALUES ($1,$2,$3::jsonb,now()) ON CONFLICT (organization_id,id) DO UPDATE SET payload=EXCLUDED.payload,updated_at=now()`, [targetOrg,row.id,JSON.stringify(row.payload ?? {})]);
    }
  }
}

export async function promotePublicContent({ sourceUrl, targetUrl, sourceOrg, targetOrg, apply = false }) {
  validatePromotion({ sourceOrg, targetOrg, apply });
  const source = new Client({ connectionString: required(sourceUrl, "source_db_url") });
  const target = apply ? new Client({ connectionString: required(targetUrl, "target_db_url") }) : null;
  await source.connect();
  try {
    const snapshot = await readSnapshot(source, sourceOrg);
    if (!apply) return snapshot;
    await target.connect();
    await target.query("BEGIN");
    for (const table of PUBLIC_CONTENT_TABLES) await writeTable(target, table, targetOrg, snapshot.tables[table]);
    await target.query("COMMIT");
    return snapshot;
  } catch (error) {
    if (target) await target.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    await source.end();
    await target?.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const apply = process.argv.includes("--apply");
  const sourceOrg = required(arg("--source-org") ?? process.env.CMS_SOURCE_ORG, "source_org");
  const targetOrg = required(arg("--target-org") ?? process.env.CMS_TARGET_ORG, "target_org");
  const snapshot = await promotePublicContent({ sourceUrl: arg("--source-db-url") ?? process.env.CMS_SOURCE_DB_URL, targetUrl: arg("--target-db-url") ?? process.env.CMS_TARGET_DB_URL, sourceOrg, targetOrg, apply });
  console.log(JSON.stringify({ mode: apply ? "applied" : "dry-run", sourceOrganizationId: snapshot.sourceOrganizationId, tables: Object.fromEntries(Object.entries(snapshot.tables).map(([name, rows]) => [name, rows.length])) }));
}
