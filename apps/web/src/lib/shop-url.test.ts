import assert from "node:assert/strict";
import test from "node:test";

import { shopHref } from "./shop-url";

test("shopHref preserves the selected category alongside refinements", () => {
  assert.equal(
    shopHref({ category: "guitars", type: "acoustic", sort: "price_asc" }),
    "/shop?category=guitars&type=acoustic&sort=price_asc",
  );
});
