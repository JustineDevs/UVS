import test from "node:test";
import assert from "node:assert/strict";
import {
  createWorkerDatabaseClient,
  withWorkerTransaction,
} from "./database.ts";

test("rejects a generic Hyperdrive binding even when the removed compatibility flag is set", () => {
  const genericEnv = {
    HYPERDRIVE: { connectionString: "postgres://generic" },
    UVS_ALLOW_LEGACY_HYPERDRIVE: "1",
  };
  assert.throws(
    () => createWorkerDatabaseClient(genericEnv),
    /database_not_configured/,
  );
  assert.throws(
    () => createWorkerDatabaseClient(genericEnv, "app"),
    /app_database_not_configured/,
  );
});

test("uses the application database binding", async () => {
  const connections: string[] = [];
  class FakeClient {
    async connect(): Promise<void> {}
    async query<T>(): Promise<{ rows: T[]; rowCount: number }> {
      return { rows: [], rowCount: 0 };
    }
    async end(): Promise<void> {}
  }
  const env = {
    APP_HYPERDRIVE: { connectionString: "postgres://app" },
    LEGACY_HYPERDRIVE: { connectionString: "postgres://legacy" },
  };
  const factory = (options: { connectionString: string }) => {
    connections.push(options.connectionString);
    return new FakeClient();
  };
  await createWorkerDatabaseClient(env, "app", factory).query("select 1");
  assert.deepEqual(connections, ["postgres://app"]);
});

test("uses the read replica binding for app-read without changing command writes", async () => {
  const connections: string[] = [];
  class FakeClient {
    async connect(): Promise<void> {}
    async query<T>(): Promise<{ rows: T[]; rowCount: number }> {
      return { rows: [], rowCount: 0 };
    }
    async end(): Promise<void> {}
  }
  const env = {
    APP_HYPERDRIVE: { connectionString: "postgres://app-primary" },
    APP_READ_REPLICA_HYPERDRIVE: { connectionString: "postgres://app-replica" },
  };
  const factory = (options: { connectionString: string }) => {
    connections.push(options.connectionString);
    return new FakeClient();
  };
  await createWorkerDatabaseClient(env, "app-read", factory).query("select 1");
  await createWorkerDatabaseClient(env, "app", factory).query("select 1");
  assert.deepEqual(connections, ["postgres://app-replica", "postgres://app-primary"]);
});

test("shares one connection promise across concurrent first queries", async () => {
  let connectCalls = 0;
  let releaseConnect!: () => void;
  const connected = new Promise<void>((resolve) => {
    releaseConnect = resolve;
  });
  const queries: string[] = [];
  const client = {
    async connect(): Promise<void> {
      connectCalls += 1;
      await connected;
    },
    async query<T>(text: string): Promise<{ rows: T[]; rowCount: number }> {
      queries.push(text);
      return { rows: [], rowCount: 0 };
    },
    async end(): Promise<void> {},
  };
  const database = createWorkerDatabaseClient(
    { APP_DB_URL: "postgres://app" },
    "app",
    () => client,
  );
  const first = database.query("SELECT 1");
  const second = database.query("SELECT 2");
  await new Promise((resolve) => setImmediate(resolve));
  releaseConnect();
  await Promise.all([first, second]);
  assert.equal(connectCalls, 1);
  assert.deepEqual(queries, ["SELECT 1", "SELECT 2"]);
});

test("does not let the APP role fall back to the generic commerce binding", () => {
  assert.throws(
    () =>
      createWorkerDatabaseClient({
        HYPERDRIVE: { connectionString: "postgres://commerce" },
        LEGACY_DB_URL: "postgres://legacy-fallback",
      }, "app"),
    /app_database_not_configured/,
  );
});

test("fails explicitly when no database binding exists", () => {
  assert.throws(
    () => createWorkerDatabaseClient({}),
    /database_not_configured/,
  );
});

test("commits successful transactions and rolls back failed transactions", async () => {
  const statements: string[] = [];
  const client = {
    async query<T>(text: string): Promise<{ rows: T[]; rowCount: number }> {
      statements.push(text);
      return { rows: [], rowCount: 0 };
    },
    async end(): Promise<void> {},
  };
  await withWorkerTransaction(client, async (transaction) => {
    await transaction.query("SELECT 1");
    return "ok";
  });
  await assert.rejects(
    () =>
      withWorkerTransaction(client, async () => {
        throw new Error("write_failed");
      }),
    /write_failed/,
  );
  assert.deepEqual(statements, [
    "BEGIN",
    "SELECT 1",
    "COMMIT",
    "BEGIN",
    "ROLLBACK",
  ]);
});
