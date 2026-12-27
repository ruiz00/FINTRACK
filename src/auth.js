import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { all, get } from './db.js';
const prod = process.env.NODE_ENV === 'production';
export const cookieOpts = { httpOnly: true, secure: prod, sameSite: 'lax', maxAge: 7 * 864e5 };
export async function login(email, mdp) {
  const u = await get('SELECT * FROM utilisateurs WHERE email=?', [email.toLowerCase()]);
  if (!u || !u.actif || !(await bcrypt.compare(mdp, u.mot_de_passe))) return null;
  const sid = crypto.randomBytes(32).toString('hex');
  await all('INSERT INTO sessions(id,utilisateur_id,expire_le) VALUES(?,?,?)', [sid, u.id, new Date(Date.now() + cookieOpts.maxAge).toISOString()]);
  return { sid, user: { id: u.id, nom: u.nom, email: u.email, role: u.role } };
}
export const getSession = sid => sid ? get('SELECT u.id,u.nom,u.email,u.role FROM sessions s JOIN utilisateurs u ON u.id=s.utilisateur_id WHERE s.id=? AND s.expire_le>? AND u.actif=1', [sid, new Date().toISOString()]) : null;
export const logout = sid => all('DELETE FROM sessions WHERE id=?', [sid || '']);
