#!/usr/bin/env node

const GRAPHQL_URL = "https://api.github.com/graphql";

export function unresolvedConversations(threads) {
  return threads.filter((thread) => thread && thread.isResolved !== true);
}

function required(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) throw new Error(`${name.toLowerCase()}_required`);
  return value;
}

async function queryReviewThreads(token, repository, number, cursor = null) {
  const [owner, name] = repository.split("/", 2);
  if (!owner || !name) throw new Error("github_repository_invalid");
  const response = await fetch(GRAPHQL_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "UVS-pr-conversation-gate",
    },
    body: JSON.stringify({
      query: `query($owner:String!,$name:String!,$number:Int!,$cursor:String){
        repository(owner:$owner,name:$name){
          pullRequest(number:$number){
            reviewThreads(first:100,after:$cursor){
              nodes{ id isResolved isOutdated comments(first:1){nodes{url}} }
              pageInfo{hasNextPage endCursor}
            }
          }
        }
      }`,
      variables: { owner, name, number, cursor },
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body || body.errors?.length) {
    throw new Error(`github_review_threads_query_failed_${response.status}`);
  }
  const threads = body.data?.repository?.pullRequest?.reviewThreads;
  if (!threads || !Array.isArray(threads.nodes) || !threads.pageInfo) {
    throw new Error("github_review_threads_missing");
  }
  return threads;
}

export async function collectReviewThreads({ token, repository, number, fetchImpl = fetch }) {
  // Keep the exported function testable while the runtime uses the global fetch.
  const originalFetch = globalThis.fetch;
  if (fetchImpl !== originalFetch) globalThis.fetch = fetchImpl;
  try {
    const result = [];
    let cursor = null;
    do {
      const page = await queryReviewThreads(token, repository, number, cursor);
      result.push(...page.nodes);
      cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
      if (page.pageInfo.hasNextPage && !cursor) throw new Error("github_review_threads_cursor_missing");
    } while (cursor);
    return result;
  } finally {
    if (fetchImpl !== originalFetch) globalThis.fetch = originalFetch;
  }
}

async function main() {
  const token = required("GITHUB_TOKEN");
  const repository = required("GITHUB_REPOSITORY");
  const number = Number(required("PR_NUMBER"));
  if (!Number.isInteger(number) || number < 1) throw new Error("pr_number_invalid");
  const threads = await collectReviewThreads({ token, repository, number });
  const unresolved = unresolvedConversations(threads);
  if (unresolved.length) {
    console.error(`Unresolved code-review conversations: ${unresolved.length}`);
    for (const thread of unresolved) {
      const url = thread.comments?.nodes?.[0]?.url;
      console.error(`- ${url || thread.id}`);
    }
    process.exitCode = 1;
    return;
  }
  console.log(`PR conversation gate passed: ${threads.length} review threads checked; 0 unresolved.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error) => {
  console.error(`[pr-conversation-gate] ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
