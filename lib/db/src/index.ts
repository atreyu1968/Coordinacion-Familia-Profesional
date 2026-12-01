import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { AsyncLocalStorage } from "node:async_hooks";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const database = drizzle(pool, { schema });
type TransactionConnection = Parameters<Parameters<typeof database.transaction>[0]>[0];
const transactionConnection = new AsyncLocalStorage<TransactionConnection>();

// Opt-in only: existing callers keep using the pool. A scoped operation routes
// even indirect ACL/settings/source reads to its own transaction connection.
export const db: typeof database = new Proxy(database, {
  get(target, property) {
    const connection = transactionConnection.getStore() ?? target;
    const value = Reflect.get(connection, property, connection);
    return typeof value === "function" ? value.bind(connection) : value;
  },
});
export function withTransactionConnection<T>(tx: TransactionConnection, operation: () => Promise<T>): Promise<T> {
  return transactionConnection.run(tx, operation);
}

export * from "./schema";
export * from "./moduleChat";
export * from "./testTeacherAccounts";
export * from "./forumCurriculum";
export * from "./curriculumImportReport";
export type { PoolClient } from "pg";
