# File-driven CMS content

This directory is the canonical, AI-editable catalog for storefront pages and site-level content.

- `site.json` defines the content contract and shared locations.
- `navigation.json` contains global navigation content.
- `pages/*.json` contains one document per customer-facing route.
- `src/components/cms` remains the locked component implementation and registry.

Page documents own identity, routing, and section order. A section should reference a registered component by its stable component id and contain only serializable props. The editor and public renderer must validate those references against the shared component registry before saving or publishing.

The canonical page shape is documented in `page.schema.json`:

```json
{
  "schemaVersion": 1,
  "slug": "about",
  "title": "About",
  "route": "/about",
  "renderer": "blocks",
  "sections": [
    {
      "id": "about-intro",
      "type": "rich-text",
      "settings": { "html": "<p>...</p>" }
    }
  ]
}
```

`type` is never an arbitrary React component name. It must resolve to a stable id in the shared registry, and `settings` is checked against that component's props, variants, and safe style keys before the catalog is loaded. A malformed content change therefore fails the build rather than taking down a running storefront.

Use `pnpm exec tsx scripts/export-cms-pages-to-content.mjs --url http://127.0.0.1:3000/api/admin/cms/pages --dry-run` to inspect database CMS content before migration. Remove `--dry-run` only when the report contains the intended records; empty database records are preserved as-is and do not erase file content.

Existing CMS database records remain compatible while pages are migrated. The file catalog is the stable source for page identity and previews. Pages whose file document uses `renderer: "blocks"` render their body and sections from the file; native route documents continue using the existing route implementation until their content is deliberately migrated. The exporter makes that migration explicit instead of silently copying empty database rows.

## Reuse before adding dependencies

- `@dnd-kit/core`, `@dnd-kit/sortable`, and `@dnd-kit/utilities` provide the existing drag, drop, and reorder behavior.
- `zod` provides runtime validation at API and editor boundaries.
- `lucide-react` provides the existing symbol system for inspector and action controls.
- The existing component registry and `CmsBlocksRenderer` are the reusable rendering contract.

Do not add another page builder or component registry for a feature that can be expressed through these existing contracts.
