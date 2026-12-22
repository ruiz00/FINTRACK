import 'dotenv/config';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { client, get, run } from '../src/db.js';

async function main() {
  const schema = fs.readFileSync('db/schema.sql', 'utf8');
  for (const stmt of schema.split(';').map(s => s.trim()).filter(Boolean)) {
    await client.execute(stmt);
  }

  const email = process.env.ADMIN_EMAIL || 'admin@fintrack.local';
  const password = process.env.ADMIN_PASSWORD || 'ChangeMe123!';

  const existing = await get('SELECT id FROM utilisateurs WHERE email = ?', [email]);
  if (!existing) {
    const hash = bcrypt.hashSync(password, 10);
    await run(
      `INSERT INTO utilisateurs (email, nom, mot_de_passe, role)
       VALUES (?, ?, ?, 'admin')`,
      [email, 'Administrateur', hash]
    );
    console.log(`Admin créé : ${email} / ${password}`);
  } else {
    console.log('ℹAdmin déjà présent');
  }

  const comptes = await get('SELECT COUNT(*) as n FROM comptes_tresorerie');
  if (Number(comptes.n) === 0) {
    const inserts = [];
    for (const cycle of [1, 2]) {
      inserts.push({ sql: "INSERT INTO comptes_tresorerie (nom, cycle, type) VALUES (?, ?, 'caisse')", args: [`Caisse Cycle ${cycle}`, cycle] });
      inserts.push({ sql: "INSERT INTO comptes_tresorerie (nom, cycle, type) VALUES (?, ?, 'momo')", args: [`MTN MoMo Cycle ${cycle}`, cycle] });
      inserts.push({ sql: "INSERT INTO comptes_tresorerie (nom, cycle, type) VALUES (?, ?, 'orange')", args: [`Orange Money Cycle ${cycle}`, cycle] });
    }
    await client.batch(inserts, 'write');
    console.log('Comptes de trésorerie créés');
  }

  console.log('🎉 Base initialisée');
  process.exit(0);
}

main().catch(err => { console.error(err); process.exit(1); });