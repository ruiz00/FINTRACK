import fs from 'node:fs/promises';
import { db } from '../src/db.js';
const TABLES = ['utilisateurs', 'operations', 'parametres', 'journal_activite'];
// Un seul lot en lecture : instantané cohérent
const res = await db.batch(TABLES.map(t => `SELECT * FROM ${t}`), 'read');
const data = Object.fromEntries(TABLES.map((t, i) => [t, res[i].rows.map(r => Object.fromEntries(res[i].columns.map(c => [c, r[c]])))]));
await fs.mkdir('sauvegardes', { recursive: true });
const fichier = `sauvegardes/fintrack-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
await fs.writeFile(fichier, JSON.stringify(data), { mode: 0o600 });
console.log('Source :', process.env.TURSO_DATABASE_URL || 'base locale');
for (const t of TABLES) console.log(`  ${t} : ${data[t].length}`);
console.log('Sauvegarde :', fichier);
