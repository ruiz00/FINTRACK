import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { all } from './db.js';
// Mot de passe temporaire aléatoire ; ferme toutes les sessions du compte
export async function reinitialiser(id) {
  const temporaire = crypto.randomBytes(9).toString('base64url');
  await all('UPDATE utilisateurs SET mot_de_passe=? WHERE id=?', [await bcrypt.hash(temporaire, 12), id]);
  await all('DELETE FROM sessions WHERE utilisateur_id=?', [id]);
  await all('DELETE FROM tentatives WHERE cle LIKE ?', ['compte:/auth/login:%']);
  return temporaire;
}
