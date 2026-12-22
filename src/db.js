import { createClient } from '@libsql/client/web';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbDir = path.join(__dirname, '..', 'db');
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

const useTurso = !!process.env.TURSO_DATABASE_URL;

if (!useTurso && process.env.VERCEL) {
  throw new Error(
    'TURSO_DATABASE_URL est requis sur Vercel. ' +
    'Le système de fichiers Vercel est éphémère, SQLite local ne fonctionne pas.'
  );
}

export const client = createClient(
  useTurso
    ? {
        url: process.env.TURSO_DATABASE_URL,
        authToken: process.env.TURSO_AUTH_TOKEN,
      }
    : {
        url: `file:${process.env.DB_PATH || path.join(dbDir, 'fintrack.db')}`,
      }
);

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

try {
  await client.execute('PRAGMA foreign_keys = ON');
  if (!useTurso) {
    await client.execute('PRAGMA journal_mode = WAL');
  }
} catch (e) {
  console.warn('PRAGMA non appliqués :', e.message);
}