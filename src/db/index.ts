import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: true,
    });

    global._postgresPool.on('error', (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      // Scale-to-zero Cloud SQL instances close idle sockets between requests;
      // pg.Pool automatically discards the client and opens a fresh one lazily on the next query.
      if (
        msg.includes('Connection terminated unexpectedly') ||
        msg.includes('terminating connection due to administrator command')
      ) {
        return;
      }
      console.warn('Idle SQL pool client error:', msg);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
