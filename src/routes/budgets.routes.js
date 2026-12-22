import express from 'express';
import { z } from 'zod';
import { all, get, run } from '../db.js';
import { allow, cycleScope } from '../permissions.js';

const schema = z.object({
  cycle: z.union([z.literal(1), z.literal(2)]),
  activite: z.string().min(1),
  categorie: z.string().optional().nullable(),
  montant_prevu: z.number().int().positive(),
  exercice: z.string().min(4),
});

export default function budgetsRoutes() {
  const r = express.Router();

  r.get('/', async (req, res) => {
    const scope = cycleScope(req.user);
    const { exercice } = req.query;
    let sql = 'SELECT * FROM budgets WHERE 1=1';
    const args = [];
    if (scope) { sql += ' AND cycle = ?'; args.push(scope); }
    if (exercice) { sql += ' AND exercice = ?'; args.push(exercice); }
    const budgets = await all(sql + ' ORDER BY cycle, activite', args);

    for (const b of budgets) {
      const real = await get(
        `SELECT COALESCE(SUM(montant),0) as s FROM operations
         WHERE annule = 0 AND type = 'depense' AND statut = 'paye'
         AND cycle = ? AND categorie = ?`,
        [b.cycle, b.categorie ?? b.activite]
      );
      b.realise = real.s;
      b.depassement = b.realise > b.montant_prevu;
    }
    res.json(budgets);
  });

  r.post('/', allow('admin', 'president', 'tresorier'), async (req, res) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const d = parsed.data;
    const info = await run(
      `INSERT INTO budgets (cycle, activite, categorie, montant_prevu, exercice, cree_par)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [d.cycle, d.activite, d.categorie ?? null, d.montant_prevu, d.exercice, req.user.id]
    );
    res.status(201).json({ id: info.lastInsertRowid });
  });

  return r;
}