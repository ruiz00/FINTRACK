import express from 'express';
import { z } from 'zod';
import { all, get, run } from '../db.js';
import { allow, cycleScope } from '../permissions.js';
import { journaliser } from '../journal.js';

const schema = z.object({
  nom: z.string().min(1),
  prenom: z.string().min(1),
  telephone: z.string().optional().nullable(),
  cycle: z.union([z.literal(1), z.literal(2)]),
});

export default function membresRoutes() {
  const r = express.Router();

  r.get('/', async (req, res) => {
    const scope = cycleScope(req.user);
    const rows = scope
      ? await all('SELECT * FROM membres WHERE cycle = ? AND actif = 1 ORDER BY nom', [scope])
      : await all('SELECT * FROM membres WHERE actif = 1 ORDER BY nom');
    res.json(rows);
  });

  r.get('/:id', async (req, res) => {
    const m = await get('SELECT * FROM membres WHERE id = ?', [req.params.id]);
    if (!m) return res.status(404).json({ error: 'Introuvable' });
    const cotis = await all(
      `SELECT c.*, camp.libelle, camp.montant_attendu
       FROM cotisations c
       JOIN campagnes_cotisation camp ON camp.id = c.campagne_id
       WHERE c.membre_id = ? ORDER BY camp.date_debut DESC`,
      [req.params.id]
    );
    res.json({ ...m, cotisations: cotis });
  });

  r.post('/', allow('admin', 'president', 'tresorier', 'secretaire'), async (req, res) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const { nom, prenom, telephone, cycle } = parsed.data;
    const info = await run(
      'INSERT INTO membres (nom, prenom, telephone, cycle) VALUES (?, ?, ?, ?)',
      [nom, prenom, telephone ?? null, cycle]
    );
    await journaliser(req.user.id, 'creation_membre', 'membres', info.lastInsertRowid, { nom, prenom, cycle });
    res.status(201).json({ id: info.lastInsertRowid });
  });

  r.patch('/:id', allow('admin', 'president', 'tresorier', 'secretaire'), async (req, res) => {
    const parsed = schema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const fields = [];
    const args = [];
    for (const [k, v] of Object.entries(parsed.data)) {
      fields.push(`${k} = ?`);
      args.push(v);
    }
    if (fields.length === 0) return res.status(400).json({ error: 'Rien à modifier' });
    args.push(req.params.id);
    await run(`UPDATE membres SET ${fields.join(', ')} WHERE id = ?`, args);
    await journaliser(req.user.id, 'modification_membre', 'membres', Number(req.params.id));
    res.json({ ok: true });
  });

  return r;
}