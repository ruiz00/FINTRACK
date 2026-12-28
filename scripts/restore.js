import fs from 'node:fs/promises';
import { db, get } from '../src/db.js';
const fichier = process.argv[2];
if (!fichier) throw new Error('Usage : npm run restore -- sauvegardes/<fichier>.json');
const data = JSON.parse(await fs.readFile(fichier, 'utf8'));
await db.executeMultiple(await fs.readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
// Sécurité : on ne restaure que dans une base vide
if (await get('SELECT 1 x FROM utilisateurs') || await get('SELECT 1 x FROM operations')) throw new Error('Base non vide : utilisez une nouvelle base.');
const lot = [];
for (const t of ['utilisateurs', 'operations', 'parametres', 'journal_activite']) {
  if (!Array.isArray(data[t])) throw new Error('Table absente : ' + t);
  lot.push(`DELETE FROM ${t}`);
  for (const ligne of data[t]) {
    if (t === 'operations') { delete ligne.cycle; delete ligne.compte_id; } // anciennes sauvegardes
    const cols = Object.keys(ligne);
    if (!cols.every(c => /^[a-z_]+$/.test(c))) throw new Error('Colonne invalide');
    lot.push({ sql: `INSERT INTO ${t}(${cols}) VALUES(${cols.map(() => '?')})`, args: Object.values(ligne) });
  }
}
await db.batch(lot, 'write'); // tout ou rien
console.log('Restauration terminée dans', process.env.TURSO_DATABASE_URL || 'la base locale');
