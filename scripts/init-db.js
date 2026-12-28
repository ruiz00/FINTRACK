import fs from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { db, all, get } from '../src/db.js';
await db.executeMultiple(await fs.readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
const { ADMIN_EMAIL: email, ADMIN_PASSWORD: mdp } = process.env;
if (!await get('SELECT 1 x FROM utilisateurs')) {
  if (!email || !mdp || mdp.length < 8) throw new Error('Définissez ADMIN_EMAIL et ADMIN_PASSWORD (8 caractères min.) dans .env');
  await all("INSERT INTO utilisateurs(email,nom,mot_de_passe,role) VALUES(?,'Président',?,'president')", [email.toLowerCase(), await bcrypt.hash(mdp, 12)]);
}
// Migration d'une base créée avant la suppression des comptes
if ((await all('PRAGMA table_info(operations)')).some(c => c.name === 'compte_id')) {
  await db.batch(['ALTER TABLE operations DROP COLUMN compte_id', 'DROP TABLE IF EXISTS comptes_tresorerie', "UPDATE operations SET mode_paiement='mtn money' WHERE mode_paiement='momo'"], 'write');
  console.log('Base mise à jour : comptes supprimés.');
}
// Migration d'une base créée avant la suppression des cycles
if ((await all('PRAGMA table_info(operations)')).some(c => c.name === 'cycle')) {
  await db.batch(['DROP INDEX IF EXISTS idx_ops_cycle', 'ALTER TABLE operations DROP COLUMN cycle'], 'write');
  console.log('Base mise à jour : cycles supprimés.');
}
for (const [k, v] of [['nom_association', 'Mon Association'], ['adresse', 'Yaoundé, Cameroun'], ['telephone', ''], ['email', '']])
  await all('INSERT OR IGNORE INTO parametres(cle,valeur) VALUES(?,?)', [k, v]);
console.log('Base prête.');
