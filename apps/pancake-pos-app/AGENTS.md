# Pancake Pos App

This project is a custom app that runs inside Pancake POS.
Docs: https://pos.pages.fm/developers/apps/llms-full.txt (read before changing code).

## Structure
- pos-app.json: manifest (permissions, external domains, extensions).
- extensions/: modules that run in a Web Worker and render pos-* elements with Preact.
- extensions/report.tsx: sample Worker UI page laid out like other POS screens; copy its structure for new pages.
- page/: iframe page (React + Vite) inside `<PosProvider>` of `@pancake-pos/ui`, `pos` from `usePos()`; routes starting with /_pos/ are reserved for POS.

## Rules
- extensions/: no real DOM, window, localStorage, React, UI libraries or CSS. Only pos-* elements from the docs.
- Text goes inside pos-text/pos-heading/pos-badge/pos-link/pos-button/pos-banner. Event values are in event.detail.
- Worker UI screens follow Components > Standard screens: pos-page as the page frame, pos-section cards, pos-stat in pos-grid for numbers, one pos-filter-bar for filters, pos-tabs with badge for status filters. No emoji or decorative characters in labels, no repeated page title, no pos-section around every element.
- POS data only through pos.api with paths like /shops/${pos.shop.id}/... and Open API endpoints.
- Never hardcode shop ids, API keys, tokens or secrets.
- Write methods must be in access.methods; external domains must be in network.allowed_origins.
- Modules: export default async function (data). Headless returns { message }; before_submit returns { ok, changes? } (changes: note, add_tags) or { ok: false, message }; *.print-action returns { html }; *.index.column returns { values }.
- page/: build the UI with @pancake-pos/ui components (PosPage, PosSection, PosTable…: same names, props and event.detail as the pos-* elements) and its tokens; no other UI library, hand-picked colors, hand-formatted money (PosMoney, pos.format.money) or external fonts, CSS or scripts.
- page/: confirmations and short forms use PosModal/PosDrawer (POS dims around the iframe); detail panels and wide forms use pos.ui.drawer/pos.ui.modal (full screen height). Do not use antd's Modal or Drawer.
- Catch errors on every API call; handle 403 and 429.

## Commands
- Run the CLI through the npm scripts below, or as npx @pancake-pos/app-cli <command> (login, versions, mcp). Never run npx pos-app: the pos-app package on npm is not Pancake's, and npx downloads it when the project is not installed.
- npm run dev: try in POS (turn on Development mode on the custom apps management page); POS reloads when code changes.
- npx eslint .: check the code after every change; do not add eslint-disable to silence rules.
- npm run typecheck: TypeScript for extensions/ (Preact) and page/ (React).
- npm run check: validate the manifest and code; fix every error before deploying.
- When the CLI or an MCP result reports a newer SDK (`update`), tell the user and offer to run its command. An element, property or event the docs describe but the check calls unknown also means the SDK is outdated: update instead of working around it.
- npm run deploy: build, validate the manifest, upload a new version (options after --, for example npm run deploy -- --message "...").
- With the pos-app MCP server: get_target/list_shop_meta/sample_context before writing code, search_api/get_api before every pos.api call, get_example before a new screen, check_app after every change, get_errors after testing in POS (also layout warnings), deploy when done (uploads an inactive version; an admin activates it; for several shops, list_shops then deploy with shops or all). Ids from list_shop_meta/sample_context belong to one shop: look them up by name at run time. For a platform bug or a missing feature: draft a report, show it to the user, and call send_feedback only after they agree.
