import { drizzle } from 'drizzle-orm/d1';
import { env } from 'cloudflare:workers';
import * as schema from './schema';

const make = (database: D1Database) => drizzle(database, { schema });
let shared: { database: D1Database; db: ReturnType<typeof make> } | undefined;

/**
 * The Drizzle client. Building one walks the whole schema (~1 ms of CPU, and pages call getDb()
 * several times), so the client for the Worker's own binding is built once per isolate and
 * reused; it holds no request state. Another database (tests, scripts) gets its own.
 */
export function getDb(database: D1Database = env.DB) {
  if (shared?.database === database) return shared.db;
  const db = make(database);
  if (database === env.DB) shared = { database, db };
  return db;
}

export type Db = ReturnType<typeof getDb>;
