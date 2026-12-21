# Visual builder architecture

The CMS builder is a React component-based editor backed by the canonical CMS
component registry in `packages/platform-data/src/cms-component-registry.ts`.
It is not a free-form HTML editor pretending to be a component system.

## Authoring model

- Curated blocks (`hero`, `two-column`, `product-grid`, `latest-section`, and
  related definitions) are the primary authoring surface.
- Each block has typed props, variants, responsive behavior, slots, style-token
  metadata, accessibility requirements, and a stable renderer identifier.
- The storefront and builder both resolve the same component IDs and default
  props. Persisted instances therefore remain compatible across editing,
  preview, publish, and public rendering.
- Low-level source primitives remain available as an advanced escape hatch and
  are separated into the Components tab; they are not the default palette.

## Why the current registry is the chosen framework boundary

Puck and Craft.js are valid general-purpose React editor frameworks, but this
repository already has a production-integrated registry, CMS mutation history,
organization-scoped component definitions, live iframe selection, and the
existing storefront renderer. Replacing that boundary with a second editor
state model would create a migration and persistence split without improving
the current user flow. The builder therefore uses the existing registry as
the component framework and keeps the editor state compatible with the CMS
contract.

## Interaction contract

- Palette entries are real draggable controls and also have an add button.
- Reordering is persisted through the CMS tree mutation model, not CSS-only
  positioning.
- The canvas keeps selection, keyboard focus, undo/redo, revisions, responsive
  preview, and live iframe updates in one state path.
- Focus-visible rings remain visible on builder inputs and code editors.
- Reduced-motion behavior belongs to the existing preview/editor CSS and must
  be preserved when visual polish changes are made.

## Extension rule

New visual blocks must be added to the canonical registry first. Do not add a
palette-only component, a renderer-only component, or a second ad-hoc block
schema. Add its typed props, variants, slots, renderer contract, accessibility
requirements, and tests together.
