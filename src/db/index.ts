import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

const connectionString =
  process.env.DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5432/ieee_branch_hub";

const globalForDb = globalThis as unknown as {
  postgresClient?: ReturnType<typeof postgres>;
  database?: ReturnType<typeof drizzle>;
};

const client =
  globalForDb.postgresClient ??
  postgres(connectionString, {
    max: process.env.NODE_ENV === "production" ? 10 : 5,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false,
  });

export const db =
  globalForDb.database ??
  drizzle(client, {
    logger: process.env.NODE_ENV === "development",
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.postgresClient = client;
  globalForDb.database = db;
}
