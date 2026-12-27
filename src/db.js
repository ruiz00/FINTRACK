import 'dotenv/config';
import { createClient } from '@libsql/client';
const url = process.env.TURSO_DATABASE_URL || `file:${process.env.DB_PATH || 'fintrack.db'}`;
export const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
export const all = async (sql, args = []) => (await db.execute({ sql, args })).rows;
export const get = async (sql, args = []) => (await all(sql, args))[0];
export const params = async () => Object.fromEntries((await all('SELECT cle,valeur FROM parametres')).map(r => [r.cle, r.valeur]));
