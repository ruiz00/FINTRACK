import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { all, get, run } from '../db.js';
import { allow, cycleScope } from '../permissions.js';
import { journaliser } from '../journal.js';

const userSchema = z.object({
  email: z.string().email(),
  nom: z.string().min(1),
  mot_de_passe: z.string().min(8),
  role: z.enum(['admin', 'president', 'tresorier',
    'commissaire_cycle1', 'commissaire_cycle2', 'secretaire']),
});

export default function adminRoutes() {
  const r = express.Router();

  r.get('/utilisateurs', allow('admin'), async (req, res) => {
    res.json(await all('SELECT id, email, nom, role, actif, cree_le FROM utilisateurs ORDER BY nom'));
  });

  r.post('/utilisateurs', allow('admin'), async (req, res) => {
    const parsed = userSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const d = parsed.data;
    const hash = bcrypt.hashSync(d.mot_de_passe, 10);
    try {
      const info = await run(
        'INSERT INTO utilisateurs (email, nom, mot_de_passe, role) VALUES (?, ?, ?, ?)',
        [d.email, d.nom, hash, d.role]
      );
      await journaliser(req.user.id, 'creation_utilisateur', 'utilisateurs', info.lastInsertRowid, { email: d.email, role: d.role });
      res.status(201).json({ id: info.lastInsertRowid });
    } catch (e) {
      res.status(400).json({ error: 'Email déjà utilisé' });
    }
  });

  r.patch('/utilisateurs/:id', allow('admin'), async (req, res) => {
    const { actif, role } = req.body || {};
    const fields = [];
    const args = [];
    if (typeof actif === 'number') { fields.push('actif = ?'); args.push(actif); }
    if (role) { fields.push('role = ?'); args.push(role); }
    if (fields.length === 0) return res.status(400).json({ error: 'Rien à modifier' });
    args.push(req.params.id);
    await run(`UPDATE utilisateurs SET ${fields.join(', ')} WHERE id = ?`, args);
    res.json({ ok: true });
  });

  r.get('/journal', allow('admin'), async (req, res) => {
    res.json(await all(
      `SELECT j.*, u.nom as utilisateur FROM journal_activite j
       LEFT JOIN utilisateurs u ON u.id = j.utilisateur_id
       ORDER BY j.cree_le DESC LIMIT 500`
    ));
  });

  r.get('/dashboard', async (req, res) => {
    const scope = cycleScope(req.user);
    const cycleFilter = scope ?? (req.query.cycle ? Number(req.query.cycle) : null);
    const cond = cycleFilter ? ' AND cycle = ?' : '';
    const params = cycleFilter ? [cycleFilter] : [];

    const recettes = await get(
      `SELECT COALESCE(SUM(montant),0) as s FROM operations
       WHERE annule=0 AND type='recette' AND statut IN ('valide','paye')${cond}`, params);
    const depenses = await get(
      `SELECT COALESCE(SUM(montant),0) as s FROM operations
       WHERE annule=0 AND type='depense' AND statut='paye'${cond}`, params);
    const attente = await get(
      `SELECT COALESCE(SUM(montant),0) as s, COUNT(*) as n FROM operations
       WHERE annule=0 AND type='depense' AND statut='en_attente'${cond}`, params);
    const anomalies = await get(`SELECT COUNT(*) as n FROM anomalies WHERE statut = 'ouverte'`);

    const ccond = cycleFilter ? ' WHERE camp.cycle = ?' : '';
    const cotisAttendues = await get(
      `SELECT COALESCE(SUM(camp.montant_attendu),0) as s FROM cotisations c
       JOIN campagnes_cotisation camp ON camp.id = c.campagne_id${ccond}`, params);
    const cotisEncaissees = await get(
      `SELECT COALESCE(SUM(c.montant_paye),0) as s FROM cotisations c
       JOIN campagnes_cotisation camp ON camp.id = c.campagne_id${ccond}`, params);

    const evolution = await all(
      `SELECT substr(date_op,1,7) as mois,
              SUM(CASE WHEN type='recette' THEN montant ELSE 0 END) as recettes,
              SUM(CASE WHEN type='depense' AND statut='paye' THEN montant ELSE 0 END) as depenses
       FROM operations WHERE annule=0${cond}
       GROUP BY mois ORDER BY mois DESC LIMIT 12`, params);

    res.json({
      recettes: recettes.s,
      depenses: depenses.s,
      solde_theorique: recettes.s - depenses.s,
      depenses_en_attente: { montant: attente.s, nombre: attente.n },
      anomalies_ouvertes: anomalies.n,
      cotisations: {
        attendues: cotisAttendues.s,
        encaissees: cotisEncaissees.s,
        impayees: cotisAttendues.s - cotisEncaissees.s,
      },
      evolution: evolution.reverse(),
    });
  });

  return r;
}