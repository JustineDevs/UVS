import { Client } from "pg";

interface HyperdriveBinding {
  connectionString: string;
}

export type WorkerDatabaseRole = "app" | "app-read";

export interface WorkerDatabaseEnv {
  APP_HYPERDRIVE?: HyperdriveBinding;
  APP_READ_REPLICA_HYPERDRIVE?: HyperdriveBinding;
  APP_DB_URL?: string;
}

export interface WorkerDatabaseClient {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    values?: readonly unknown[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
  end(): Promise<void>;
}
type WorkerQueryClient = Pick<WorkerDatabaseClient, "query">;

interface PgClient {
  connect(): Promise<unknown>;
  query<T>(
    text: string,
    values: readonly unknown[],
  ): Promise<{ rows: T[]; rowCount?: number | null }>;
  end(): Promise<void>;
}

type PgClientOptions = {
  connectionString: string;
  connectionTimeoutMillis: number;
  query_timeout: number;
  statement_timeout: number;
  idle_in_transaction_session_timeout: number;
};

type PgClientFactory = (options: PgClientOptions) => PgClient;

const WORKER_DB_CLIENT_OPTIONS = {
  connectionTimeoutMillis: 10_000,
  query_timeout: 15_000,
  statement_timeout: 15_000,
  idle_in_transaction_session_timeout: 15_000,
} as const;

function connectionString(
  env: WorkerDatabaseEnv,
  role: WorkerDatabaseRole,
): string {
  const value = role === "app-read"
    ? env.APP_READ_REPLICA_HYPERDRIVE?.connectionString ??
      env.APP_HYPERDRIVE?.connectionString ??
      env.APP_DB_URL
    : env.APP_HYPERDRIVE?.connectionString ?? env.APP_DB_URL;
  if (!value) {
    throw new Error(`${role}_database_not_configured`);
  }
  return value;
}

/** Creates one request-scoped client; Hyperdrive owns pooling at the edge. */
export function createWorkerDatabaseClient(
  env: WorkerDatabaseEnv,
  roleOrFactory: WorkerDatabaseRole | PgClientFactory = "app",
  maybeFactory: PgClientFactory = (options) => new Client(options),
): WorkerDatabaseClient {
  const role: WorkerDatabaseRole =
    typeof roleOrFactory === "function" ? "app" : roleOrFactory;
  const createClient =
    typeof roleOrFactory === "function" ? roleOrFactory : maybeFactory;
  const client = createClient({
    connectionString: connectionString(env, role),
    ...WORKER_DB_CLIENT_OPTIONS,
  });
  let connected = false;
  let connectionPromise: Promise<void> | null = null;

  return {
    async query<T extends Record<string, unknown> = Record<string, unknown>>(
      text: string,
      values: readonly unknown[] = [],
    ): Promise<{ rows: T[]; rowCount: number | null }> {
      if (!connected) {
        if (!connectionPromise) {
          connectionPromise = client.connect().then(
            () => {
              connected = true;
            },
            (error) => {
              connectionPromise = null;
              throw error;
            },
          );
        }
        await connectionPromise;
      }
      const result = await client.query<T>(text, [...values]);
      return { rows: result.rows, rowCount: result.rowCount ?? null };
    },
    async end(): Promise<void> {
      if (connected) await client.end();
    },
  };
}

export function withWorkerTransaction<T>(
  client: WorkerDatabaseClient,
  operation: (client: WorkerDatabaseClient) => Promise<T>,
): Promise<T>;
export function withWorkerTransaction<T>(
  client: WorkerQueryClient,
  operation: (client: WorkerQueryClient) => Promise<T>,
): Promise<T>;
export async function withWorkerTransaction<T>(
  client: WorkerDatabaseClient | WorkerQueryClient,
  operation: ((client: WorkerDatabaseClient) => Promise<T>) | ((client: WorkerQueryClient) => Promise<T>),
): Promise<T> {
  await client.query("BEGIN");
  try {
    const result = await operation(client as WorkerDatabaseClient);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve the original operation error; the connection is closed by the owner.
    }
    throw error;
  }
}

export async function withWorkerDatabase<T>(
  env: WorkerDatabaseEnv,
  operation: (client: WorkerDatabaseClient) => Promise<T>,
  role: WorkerDatabaseRole = "app",
): Promise<T> {
  const client = createWorkerDatabaseClient(env, role);
  try {
    return await operation(client);
  } finally {
    await client.end();
  }
}
