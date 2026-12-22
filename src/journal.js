import { run } from './db.js';

export async function journaliser(utilisateurId, action, entite = null, entiteId = null, details = null) {
  await run(
    `INSERT INTO journal_activite (utilisateur_id, action, entite, entite_id, details)
     VALUES (?, ?, ?, ?, ?)`,
    [utilisateurId, action, entite, entiteId, details ? JSON.stringify(details) : null]
  );
}