// One small interface over two Postgres drivers:
// `pg` when DATABASE_URL is set, embedded PGlite otherwise.
const fs = require('node:fs');
const path = require('node:path');
const config = require('../config');

let impl;

async function open() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  if (config.databaseUrl) {
    const { Pool } = require('pg');
    // Supabase needs TLS. Its certificate chain is private, so it is verified only when
    // DATABASE_CA_CERT holds the project certificate.
    const url = new URL(config.databaseUrl);
    url.searchParams.delete('sslmode');
    const local = ["localhost", "127.0.0.1"].includes(url.hostname);
    const ssl = local ? false : config.databaseCa ? { ca: config.databaseCa } : { rejectUnauthorized: false };
    const pool = new Pool({ connectionString: url.toString(), ssl, max: 10 });
    pool.on('error', (e) => console.error('postgres pool error', e.message));
    await pool.query(schema);
    return {
      query: (sql, params) => pool.query(sql, params),
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const result = await fn((sql, params) => client.query(sql, params));
          await client.query('COMMIT');
          return result;
        } catch (e) {
          await client.query('ROLLBACK');
          throw e;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  }
  const { PGlite } = require('@electric-sql/pglite');
  if (config.pgliteDir) fs.mkdirSync(config.pgliteDir, { recursive: true });
  const lite = new PGlite(config.pgliteDir || undefined);
  await lite.exec(schema);
  return {
    query: (sql, params) => lite.query(sql, params),
    tx: (fn) => lite.transaction((t) => fn((sql, params) => t.query(sql, params))),
    close: () => lite.close(),
  };
}

module.exports = {
  async init() {
    impl ??= await open();
  },
  query: (sql, params) => impl.query(sql, params),
  async one(sql, params) {
    return (await impl.query(sql, params)).rows[0];
  },
  async all(sql, params) {
    return (await impl.query(sql, params)).rows;
  },
  tx: (fn) => impl.tx(fn),
  async close() {
    await impl?.close();
    impl = undefined;
  },
};
