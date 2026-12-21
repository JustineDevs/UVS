# Pancake Pos App

A custom app for Pancake POS, created with `create-pos-app`.

```bash
npm install
npx @pancake-pos/app-cli login   # pick shops in the browser; no token to copy
npm run dev        # serve at http://localhost:5174, then turn on Development mode in POS
npm run check      # manifest + code rules
npm run deploy     # upload a new version (--all: every connected shop); an admin of each shop activates it in POS
```

No browser (CI, server): create a token in POS › Settings › Advanced › Custom apps › Connect CLI and run `npx @pancake-pos/app-cli login --shop <shop_id> --token <token>`.

- `extensions/order-block.tsx`: box in the order form.
- `extensions/order-summary.ts`: item in the order actions menu.
- `page/`: the app's own page, under the "Apps" group of the POS menu.

Docs: https://pos.pages.fm/developers/apps
