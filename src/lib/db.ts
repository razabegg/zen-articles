import "server-only";
import { Pool, type PoolClient } from "pg";
import { SCHEMA } from "./schema";

export type Tx = Pick<PoolClient, "query">;

const g = globalThis as unknown as { __zaPool?: Pool; __zaReady?: Promise<void> };

function pool(): Pool {
  if (!g.__zaPool) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new Error("DATABASE_URL isn't set. Add your Postgres connection string in your host's environment settings.");
    const local = /localhost|127\.0\.0\.1/.test(url);
    g.__zaPool = new Pool({ connectionString: url, max: 5, ssl: local || /sslmode=disable/.test(url) ? undefined : { rejectUnauthorized: false } });
  }
  return g.__zaPool;
}

/** Creates the tables the first time this server process touches the database. */
function ready(): Promise<void> {
  g.__zaReady ??= pool().query(SCHEMA).then(() => undefined).catch((e) => { g.__zaReady = undefined; throw e; });
  return g.__zaReady;
}

export async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  await ready();
  return (await pool().query(sql, params)).rows as T[];
}

/** Run several statements in one transaction. */
export async function tx<T>(fn: (t: Tx) => Promise<T>): Promise<T> {
  await ready();
  const c = await pool().connect();
  try { await c.query("BEGIN"); const out = await fn(c); await c.query("COMMIT"); return out; }
  catch (e) { await c.query("ROLLBACK"); throw e; }
  finally { c.release(); }
}

/** For tests: close the pool so the process can exit. */
export async function closeDb() { await g.__zaPool?.end(); g.__zaPool = undefined; g.__zaReady = undefined; }
