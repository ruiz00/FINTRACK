import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { login, logout } from '../auth.js';
import { run, get } from '../db.js';
import { journaliser } from '../journal.js';
import { requireAuth } from '../permissions.js';

const registerSchema = z.object({
  email: z.string().email(),
  nom: z.string().min(1),
  motDePasse: z.string().min(8, 'Mot de passe : 8 caractères minimum'),
  role: z.enum([
    'president', 'tresorier',
    'commissaire_cycle1', 'commissaire_cycle2', 'secretaire'
  ]),
});

export default function authRoutes() {
  const r = express.Router();

  r.post('/login', async (req, res) => {
    const { email, motDePasse } = req.body || {};
    if (!email || !motDePasse) return res.status(400).json({ error: 'Champs requis' });
    const result = await login(email, motDePasse);
    if (!result) return res.status(401).json({ error: 'Identifiants invalides' });
    res.cookie('sid', result.sid, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      maxAge: 30 * 60 * 1000, // 30 minutes
    });
    await journaliser(result.user.id, 'login');
    res.json({ user: result.user });
  });

  r.post('/register', async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const { email, nom, motDePasse, role } = parsed.data;

    const existing = await get('SELECT id FROM utilisateurs WHERE email = ?', [email]);
    if (existing) {
      return res.status(400).json({ error: 'Email déjà utilisé' });
    }

    const count = await get('SELECT COUNT(*) as n FROM utilisateurs');
    const finalRole = Number(count.n) === 0 ? 'admin' : role;

    const hash = bcrypt.hashSync(motDePasse, 10);
    const info = await run(
      'INSERT INTO utilisateurs (email, nom, mot_de_passe, role) VALUES (?, ?, ?, ?)',
      [email, nom, hash, finalRole]
    );

    await journaliser(info.lastInsertRowid, 'creation_compte', 'utilisateurs', info.lastInsertRowid, {
      email, role: finalRole
    });

    res.status(201).json({ id: info.lastInsertRowid, role: finalRole });
  });

  r.post('/logout', requireAuth(), async (req, res) => {
    await logout(req.cookies.sid);
    res.clearCookie('sid').json({ ok: true });
  });

  r.get('/me', requireAuth(), (req, res) => res.json({ user: req.user }));

  return r;
}
