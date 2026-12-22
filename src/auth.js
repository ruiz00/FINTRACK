import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { get, run } from './db.js';

export async function login(email, motDePasse) {
  const u = await get('SELECT * FROM utilisateurs WHERE email = ? AND actif = 1', [email]);
  if (!u) return null;
  if (!bcrypt.compareSync(motDePasse, u.mot_de_passe)) return null;
  const sid = crypto.randomBytes(32).toString('hex');
  const expire = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  await run('INSERT INTO sessions (id, utilisateur_id, expire_le) VALUES (?, ?, ?)',
    [sid, u.id, expire]);
  return { sid, user: { id: u.id, nom: u.nom, email: u.email, role: u.role } };
}

export async function getSession(sid) {
  if (!sid) return null;
  const s = await get('SELECT * FROM sessions WHERE id = ?', [sid]);
  if (!s) return null;
  if (new Date(s.expire_le) < new Date()) {
    await run('DELETE FROM sessions WHERE id = ?', [sid]);
    return null;
  }
  const expire = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  await run('UPDATE sessions SET expire_le = ? WHERE id = ?', [expire, sid]);
  const u = await get('SELECT id, nom, email, role FROM utilisateurs WHERE id = ? AND actif = 1',
    [s.utilisateur_id]);
  return u ? { user: u } : null;
}

export async function logout(sid) {
  if (sid) await run('DELETE FROM sessions WHERE id = ?', [sid]);
}