import { all } from './db.js';
export const journaliser = (uid, action, entite = null, id = null, details = '') =>
  all('INSERT INTO journal_activite(utilisateur_id,action,entite,entite_id,details) VALUES(?,?,?,?,?)', [uid, action, entite, id, details]);
