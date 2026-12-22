import { createClient } from '@libsql/client/web';

export const client = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});

// Helpers pour simplifier les requêtes
export async function all(sql, args = []) {
  const r = await client.execute({ sql, args });
  return r.rows;
}
export async function get(sql, args = []) {
  const r = await client.execute({ sql, args });
  return r.rows[0] || null;
}
export async function run(sql, args = []) {
  const r = await client.execute({ sql, args });
  return { lastInsertRowid: Number(r.lastInsertRowid), changes: r.rowsAffected };
}
export async function batch(stmts) {
  return await client.batch(stmts, 'write');
}