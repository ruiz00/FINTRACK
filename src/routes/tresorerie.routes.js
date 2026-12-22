import express from 'express';
import { z } from 'zod';
import { all, get, run } from '../db.js';
import { allow, cycleScope } from '../permissions.js';
import { journaliser } from '../journal.js';

async function computeSolde(compteId) {
  const recettes = await get(
    `SELECT COALESCE(SUM(montant),0) as s FROM operations
     WHERE annule=0 AND type='recette' AND statut IN ('valide','paye') AND compte_id=?`, [compteId]);
  const depenses = await get(
    `SELECT COALESCE(SUM(montant),0) as s FROM operations
     WHERE annule=0 AND type='depense' AND statut='paye' AND compte_id=?`, [compteId]);
  const tIn = await get(
    `SELECT COALESCE(SUM(montant),0) as s FROM operations
     WHERE annule=0 AND type='transfert' AND statut='valide' AND compte_dest_id=?`, [compteId]);
  const tOut = await get(
    `SELECT COALESCE(SUM(montant),0) as s FROM operations
     WHERE annule=0 AND type='transfert' AND statut='valide' AND compte_id=?`, [compteId]);
  return recettes.s - depenses.s + tIn.s - tOut.s;
}

export default function tresorerieRoutes() {
  const r = express.Router();

  r.get('/comptes', async (req, res) => {
    const scope = cycleScope(req.user);
    const comptes = scope
      ? await all('SELECT * FROM comptes_tresorerie WHERE cycle = ?', [scope])
      : await all('SELECT * FROM comptes_tresorerie ORDER BY cycle, nom');
    const result = [];
    for (const c of comptes) {
      const theorique = await computeSolde(c.id);
      const dernierRapp = await get(
        'SELECT * FROM rapprochements WHERE compte_id = ? ORDER BY date_rapprochement DESC LIMIT 1',
        [c.id]
      );
      result.push({
        ...c,
        solde_theorique: theorique,
        solde_physique: dernierRapp?.solde_physique ?? null,
        ecart: dernierRapp?.ecart ?? null,
      });
    }
    res.json(result);
  });

  const rappSchema = z.object({
    compte_id: z.number().int(),
    date_rapprochement: z.string(),
    solde_physique: z.number().int(),
    observation: z.string().optional().nullable(),
  });

  r.post('/rapprochements', allow('tresorier'), async (req, res) => {
    const parsed = rappSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const d = parsed.data;
    const compte = await get('SELECT * FROM comptes_tresorerie WHERE id = ?', [d.compte_id]);
    if (!compte) return res.status(404).json({ error: 'Compte introuvable' });

    const theorique = await computeSolde(d.compte_id);
    const ecart = d.solde_physique - theorique;

    const info = await run(
      `INSERT INTO rapprochements (compte_id, date_rapprochement, solde_theorique,
         solde_physique, ecart, observation, fait_par)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [d.compte_id, d.date_rapprochement, theorique, d.solde_physique, ecart,
       d.observation ?? null, req.user.id]
    );
    await journaliser(req.user.id, 'rapprochement', 'rapprochements', info.lastInsertRowid, { ecart });
    res.status(201).json({ id: info.lastInsertRowid, ecart, solde_theorique: theorique });
  });

  const transfertSchema = z.object({
    libelle: z.string().min(1),
    montant: z.number().int().positive(),
    cycle: z.union([z.literal(1), z.literal(2)]),
    compte_id: z.number().int(),
    compte_dest_id: z.number().int(),
    date_op: z.string(),
  });

  r.post('/transferts', allow('tresorier'), async (req, res) => {
    const parsed = transfertSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const d = parsed.data;
    if (d.compte_id === d.compte_dest_id) return res.status(400).json({ error: 'Comptes identiques' });
    const year = new Date().getFullYear();
    const row = await get(
      `SELECT COUNT(*) as n FROM operations WHERE reference LIKE ?`,
      [`TRF-${year}-%`]
    );
    const reference = `TRF-${year}-${String(Number(row.n) + 1).padStart(4, '0')}`;
    const info = await run(
      `INSERT INTO operations (reference, type, libelle, montant, cycle, compte_id,
         compte_dest_id, date_op, statut, cree_par)
       VALUES (?, 'transfert', ?, ?, ?, ?, ?, ?, 'valide', ?)`,
      [reference, d.libelle, d.montant, d.cycle, d.compte_id,
       d.compte_dest_id, d.date_op, req.user.id]
    );
    await journaliser(req.user.id, 'transfert', 'operations', info.lastInsertRowid, d);
    res.status(201).json({ id: info.lastInsertRowid, reference });
  });

  return r;
}