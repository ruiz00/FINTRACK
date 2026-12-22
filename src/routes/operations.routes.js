import express from 'express';
import { z } from 'zod';
import { all, get, run } from '../db.js';
import { allow, cycleScope } from '../permissions.js';
import { journaliser } from '../journal.js';

const recetteSchema = z.object({
  libelle: z.string().min(1),
  categorie: z.string().optional().nullable(),
  montant: z.number().int().positive(),
  cycle: z.union([z.literal(1), z.literal(2)]),
  compte_id: z.number().int(),
  date_op: z.string(),
  mode_paiement: z.string().optional().nullable(),
});

const depenseSchema = z.object({
  libelle: z.string().min(1),
  categorie: z.string().optional().nullable(),
  montant: z.number().int().positive(),
  cycle: z.union([z.literal(1), z.literal(2)]),
  compte_id: z.number().int(),
  date_op: z.string(),
  mode_paiement: z.string().optional().nullable(),
});

async function nextRef(prefix) {
  const year = new Date().getFullYear();
  const row = await get(
    `SELECT COUNT(*) as n FROM operations WHERE reference LIKE ?`,
    [`${prefix}-${year}-%`]
  );
  const num = String(Number(row.n) + 1).padStart(4, '0');
  return `${prefix}-${year}-${num}`;
}

export default function operationsRoutes() {
  const r = express.Router();

  r.get('/recettes', async (req, res) => {
    const scope = cycleScope(req.user);
    const { cycle } = req.query;
    const cycleFiltre = scope ?? (cycle ? Number(cycle) : null);
    let sql = `SELECT o.*, u.nom as utilisateur FROM operations o
               JOIN utilisateurs u ON u.id = o.cree_par
               WHERE o.type = 'recette' AND o.annule = 0`;
    const args = [];
    if (cycleFiltre) { sql += ' AND o.cycle = ?'; args.push(cycleFiltre); }
    sql += ' ORDER BY o.date_op DESC, o.id DESC';
    res.json(await all(sql, args));
  });

  r.post('/recettes', allow('president', 'tresorier'), async (req, res) => {
    const parsed = recetteSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const d = parsed.data;
    const reference = await nextRef('REC');
    const info = await run(
      `INSERT INTO operations (reference, type, libelle, categorie, montant, cycle,
         compte_id, date_op, mode_paiement, statut, cree_par)
       VALUES (?, 'recette', ?, ?, ?, ?, ?, ?, ?, 'valide', ?)`,
      [reference, d.libelle, d.categorie ?? null, d.montant, d.cycle,
       d.compte_id, d.date_op, d.mode_paiement ?? null, req.user.id]
    );
    await journaliser(req.user.id, 'creation_recette', 'operations', info.lastInsertRowid, { montant: d.montant });
    res.status(201).json({ id: info.lastInsertRowid, reference });
  });

  r.get('/depenses', async (req, res) => {
    const scope = cycleScope(req.user);
    const { cycle, statut } = req.query;
    const cycleFiltre = scope ?? (cycle ? Number(cycle) : null);
    let sql = `SELECT o.*, u.nom as utilisateur, a.nom as approbateur
               FROM operations o
               JOIN utilisateurs u ON u.id = o.cree_par
               LEFT JOIN utilisateurs a ON a.id = o.approuve_par
               WHERE o.type = 'depense' AND o.annule = 0`;
    const args = [];
    if (cycleFiltre) { sql += ' AND o.cycle = ?'; args.push(cycleFiltre); }
    if (statut) { sql += ' AND o.statut = ?'; args.push(statut); }
    sql += ' ORDER BY o.date_op DESC, o.id DESC';
    res.json(await all(sql, args));
  });

  r.post('/depenses', allow('tresorier'), async (req, res) => {
    const parsed = depenseSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const d = parsed.data;
    const reference = await nextRef('DEP');
    const info = await run(
      `INSERT INTO operations (reference, type, libelle, categorie, montant, cycle,
         compte_id, date_op, mode_paiement, statut, cree_par)
       VALUES (?, 'depense', ?, ?, ?, ?, ?, ?, ?, 'brouillon', ?)`,
      [reference, d.libelle, d.categorie ?? null, d.montant, d.cycle,
       d.compte_id, d.date_op, d.mode_paiement ?? null, req.user.id]
    );
    await journaliser(req.user.id, 'creation_depense_brouillon', 'operations', info.lastInsertRowid);
    res.status(201).json({ id: info.lastInsertRowid, reference });
  });

  r.post('/depenses/:id/soumettre', allow('tresorier'), async (req, res) => {
    const op = await get('SELECT * FROM operations WHERE id = ? AND type = ?', [req.params.id, 'depense']);
    if (!op) return res.status(404).json({ error: 'Introuvable' });
    if (op.statut !== 'brouillon') return res.status(400).json({ error: 'Statut invalide' });
    await run("UPDATE operations SET statut = 'en_attente' WHERE id = ?", [op.id]);
    await journaliser(req.user.id, 'soumission_depense', 'operations', op.id);
    res.json({ ok: true });
  });

  r.post('/depenses/:id/approuver', allow('president'), async (req, res) => {
    const op = await get('SELECT * FROM operations WHERE id = ? AND type = ?', [req.params.id, 'depense']);
    if (!op) return res.status(404).json({ error: 'Introuvable' });
    if (op.statut !== 'en_attente') return res.status(400).json({ error: 'Statut invalide' });
    await run(
      "UPDATE operations SET statut = 'approuve', approuve_par = ?, date_approbation = CURRENT_TIMESTAMP WHERE id = ?",
      [req.user.id, op.id]
    );
    await journaliser(req.user.id, 'approbation_depense', 'operations', op.id);
    res.json({ ok: true });
  });

  r.post('/depenses/:id/rejeter', allow('president'), async (req, res) => {
    const { motif } = req.body || {};
    const op = await get('SELECT * FROM operations WHERE id = ? AND type = ?', [req.params.id, 'depense']);
    if (!op) return res.status(404).json({ error: 'Introuvable' });
    if (op.statut !== 'en_attente') return res.status(400).json({ error: 'Statut invalide' });
    await run(
      "UPDATE operations SET statut = 'rejete', approuve_par = ?, date_approbation = CURRENT_TIMESTAMP, motif_rejet = ? WHERE id = ?",
      [req.user.id, motif ?? null, op.id]
    );
    await journaliser(req.user.id, 'rejet_depense', 'operations', op.id, { motif });
    res.json({ ok: true });
  });

  r.post('/depenses/:id/payer', allow('tresorier'), async (req, res) => {
    const op = await get('SELECT * FROM operations WHERE id = ? AND type = ?', [req.params.id, 'depense']);
    if (!op) return res.status(404).json({ error: 'Introuvable' });
    if (op.statut !== 'approuve') {
      return res.status(400).json({ error: 'Seule une dépense approuvée peut être payée' });
    }
    await run("UPDATE operations SET statut = 'paye' WHERE id = ?", [op.id]);
    await journaliser(req.user.id, 'paiement_depense', 'operations', op.id);
    res.json({ ok: true });
  });

  return r;
}