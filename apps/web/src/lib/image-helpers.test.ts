import assert from "node:assert/strict";
import test from "node:test";

import { isKnownUnavailableExternalImage } from "./image-helpers";

test("rejects URLs from the decommissioned catalog Supabase project", () => {
  assert.equal(
    isKnownUnavailableExternalImage(
      "https://gvsyfyaqxfrunoghgqiq.supabase.co/storage/v1/object/public/catalog/products/example.jpg",
    ),
    true,
  );
});

test("keeps URLs on the active Supabase project eligible", () => {
  assert.equal(
    isKnownUnavailableExternalImage(
      "https://dhqjriomusdrgdttxwhi.supabase.co/storage/v1/object/public/catalog/products/example.jpg",
    ),
    false,
  );
});

test("rejects the known missing Pancake reference fixture image", () => {
  assert.equal(
    isKnownUnavailableExternalImage(
      "https://statics.pancake.vn/user-content.pancake.vn/2021/8/5/fccd6.jpg",
    ),
    true,
  );
});

test("does not reject other Pancake catalog images", () => {
  assert.equal(
    isKnownUnavailableExternalImage(
      "https://statics.pancake.vn/user-content.pancake.vn/2023/4/12/05138842c6f772cde332fd8e1be1bff58245f19e.png",
    ),
    false,
  );
});
