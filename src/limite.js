import { all, get } from './db.js';
const FENETRE = 15 * 60 * 1000;
async function depasse(cle, max) {
  await all('INSERT INTO tentatives(cle,le) VALUES(?,?)', [cle, Date.now()]);
  return (await get('SELECT COUNT(*) n FROM tentatives WHERE cle=? AND le>?', [cle, Date.now() - FENETRE])).n > max;
}
export async function limiter(req, res, next) {
  await all('DELETE FROM tentatives WHERE le<?', [Date.now() - FENETRE]);
  const email = String(req.user?.email || req.body?.email || '').trim().toLowerCase().slice(0, 100);
  const bloque = await depasse(`ip:${req.path}:${req.ip}`, 40) || await depasse(`compte:${req.path}:${req.ip}:${email}`, 8);
  if (bloque) return res.set('Retry-After', '900').status(429).json({ error: 'Trop de tentatives. Réessayez dans 15 minutes.' });
  next();
}
