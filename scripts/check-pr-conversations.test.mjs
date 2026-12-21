import assert from "node:assert/strict";
import test from "node:test";
import { collectReviewThreads, unresolvedConversations } from "./check-pr-conversations.mjs";

test("unresolved conversation detection fails closed for unresolved and outdated threads", () => {
  const unresolved = unresolvedConversations([
    { id: "resolved", isResolved: true, isOutdated: false },
    { id: "open", isResolved: false, isOutdated: false },
    { id: "stale", isResolved: false, isOutdated: true },
    { id: "missing-state" },
  ]);
  assert.deepEqual(unresolved.map((thread) => thread.id), ["open", "stale", "missing-state"]);
});

test("review-thread collection paginates every page", async () => {
  const requests = [];
  const fetchImpl = async (_url, init) => {
    requests.push(JSON.parse(init.body));
    const page = requests.length === 1
      ? { nodes: [{ id: "thread-1", isResolved: true }], pageInfo: { hasNextPage: true, endCursor: "cursor-1" } }
      : { nodes: [{ id: "thread-2", isResolved: false }], pageInfo: { hasNextPage: false, endCursor: null } };
    return new Response(JSON.stringify({ data: { repository: { pullRequest: { reviewThreads: page } } } }), { status: 200 });
  };
  const threads = await collectReviewThreads({ token: "token", repository: "JustineDevs/UVS", number: 42, fetchImpl });
  assert.deepEqual(threads.map((thread) => thread.id), ["thread-1", "thread-2"]);
  assert.equal(requests[1].variables.cursor, "cursor-1");
});
