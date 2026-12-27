import { getSession } from './auth.js';
export const READ_ONLY = ['commissaire'];
export async function requireAuth(req, res, next) {
  req.user = await getSession(req.cookies.sid);
  req.user ? next() : res.status(401).json({ error: 'Non connecté' });
}
export const denyWriteForCommissaires = (req, res, next) =>
  READ_ONLY.includes(req.user.role) && req.method !== 'GET' ? res.status(403).json({ error: 'Lecture seule' }) : next();
export const allow = (...roles) => (req, res, next) => roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Accès refusé' });
