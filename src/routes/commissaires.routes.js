import express from 'express';
import { z } from 'zod';
import { all, run } from '../db.js';
import { allow, cycleScope } from '../permissions.js';
import { journaliser } from '../journal.js';

export default function commissairesRoutes() {
  const r = express.Router();

  r.get('/anomalies', async (req, res) => {
    res.json(await all(
      `SELECT a.*, u.nom as signale_par_nom FROM anomalies a
       JOIN utilisateurs u ON u.id = a.signale_par
       ORDER BY a.cree_le DESC`
    ));
  });

  const anoSchema = z.object({
    operation_id: z.number().int().optional().nullable(),
    description: z.string().min(3),
  });

  r.post('/anomalies', allow('commissaire_cycle1', 'commissaire_cycle2'), async (req, res) => {
    const parsed = anoSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const d = parsed.data;
    const info = await run(
      `INSERT INTO anomalies (operation_id, signale_par, description) VALUES (?, ?, ?)`,
      [d.operation_id ?? null, req.user.id, d.description]
    );
    await journaliser(req.user.id, 'signalement_anomalie', 'anomalies', info.lastInsertRowid);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  r.patch('/anomalies/:id', allow('commissaire_cycle1', 'commissaire_cycle2', 'admin'), async (req, res) => {
    const { statut } = req.body || {};
    if (!['ouverte', 'en_cours', 'resolue'].includes(statut)) {
      return res.status(400).json({ error: 'Statut invalide' });
    }
    await run('UPDATE anomalies SET statut = ? WHERE id = ?', [statut, req.params.id]);
    res.json({ ok: true });
  });

  r.get('/observations', async (req, res) => {
    const scope = cycleScope(req.user);
    const rows = scope
      ? await all(`SELECT o.*, u.nom as auteur FROM observations o
                   JOIN utilisateurs u ON u.id = o.commissaire_id
                   WHERE o.cycle = ? ORDER BY o.cree_le DESC`, [scope])
      : await all(`SELECT o.*, u.nom as auteur FROM observations o
                   JOIN utilisateurs u ON u.id = o.commissaire_id
                   ORDER BY o.cree_le DESC`);
    res.json(rows);
  });

  r.post('/observations', allow('commissaire_cycle1', 'commissaire_cycle2'), async (req, res) => {
    const { contenu, cycle } = req.body || {};
    if (!contenu) return res.status(400).json({ error: 'Contenu requis' });
    const info = await run(
      'INSERT INTO observations (commissaire_id, cycle, contenu) VALUES (?, ?, ?)',
      [req.user.id, cycle ?? cycleScope(req.user), contenu]
    );
    await journaliser(req.user.id, 'observation', 'observations', info.lastInsertRowid);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  return r;
}