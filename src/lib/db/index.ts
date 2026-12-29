import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '@/env';
import * as schema from './schema';

const globalForDb = globalThis as unknown as {
  conn: postgres.Sql | undefined;
};

const isPooledNeon = env.DATABASE_URL.includes('-pooler');

const conn =
  globalForDb.conn ??
  postgres(env.DATABASE_URL, {
    max: 20,
    idle_timeout: 20,
    max_lifetime: 60 * 10,
    connect_timeout: 15,
    // PgBouncer transaction pooling (-pooler) does not preserve named prepared statements across transactions
    prepare: !isPooledNeon,
  });

if (env.NODE_ENV !== 'production') {
  globalForDb.conn = conn;
}

export const sql = conn;
export const db = drizzle(conn, { schema });
