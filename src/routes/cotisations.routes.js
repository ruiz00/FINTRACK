import express from 'express';
import { z } from 'zod';
import { all, get, run, batch } from '../db.js';
import { allow } from '../permissions.js';
import { journaliser } from '../journal.js';

const campagneSchema = z.object({
  libelle: z.string().min(1),
  cycle: z.union([z.literal(1), z.literal(2)]),
  montant_attendu: z.number().int().positive(),
  date_debut: z.string(),
  date_fin: z.string(),
});

const paiementSchema = z.object({
  montant: z.number().int().positive(),
  date_paiement: z.string(),
  mode: z.string().min(1),
  reference: z.string().optional().nullable(),
});

export default function cotisationsRoutes() {
  const r = express.Router();

  r.get('/campagnes', async (req, res) => {
    res.json(await all('SELECT * FROM campagnes_cotisation ORDER BY date_debut DESC'));
  });

  r.post('/campagnes', allow('admin', 'president', 'tresorier'), async (req, res) => {
    const parsed = campagneSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const c = parsed.data;
    const info = await run(
      `INSERT INTO campagnes_cotisation (libelle, cycle, montant_attendu, date_debut, date_fin)
       VALUES (?, ?, ?, ?, ?)`,
      [c.libelle, c.cycle, c.montant_attendu, c.date_debut, c.date_fin]
    );
    const membres = await all('SELECT id FROM membres WHERE cycle = ? AND actif = 1', [c.cycle]);
    if (membres.length > 0) {
      await batch(membres.map(m => ({
        sql: 'INSERT OR IGNORE INTO cotisations (membre_id, campagne_id) VALUES (?, ?)',
        args: [m.id, info.lastInsertRowid],
      })));
    }
    res.status(201).json({ id: info.lastInsertRowid });
  });

  r.get('/', async (req, res) => {
    const { campagne_id } = req.query;
    if (!campagne_id) return res.status(400).json({ error: 'campagne_id requis' });
    const rows = await all(
      `SELECT c.*, m.nom, m.prenom, camp.montant_attendu, camp.libelle as campagne
       FROM cotisations c
       JOIN membres m ON m.id = c.membre_id
       JOIN campagnes_cotisation camp ON camp.id = c.campagne_id
       WHERE c.campagne_id = ? ORDER BY m.nom`,
      [campagne_id]
    );
    res.json(rows);
  });

  r.post('/:id/paiement', allow('admin', 'president', 'tresorier'), async (req, res) => {
    const parsed = paiementSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const { montant, date_paiement, mode, reference } = parsed.data;
    const cotis = await get(
      `SELECT c.*, camp.montant_attendu
       FROM cotisations c JOIN campagnes_cotisation camp ON camp.id = c.campagne_id
       WHERE c.id = ?`,
      [req.params.id]
    );
    if (!cotis) return res.status(404).json({ error: 'Cotisation introuvable' });

    const nouveauTotal = cotis.montant_paye + montant;
    if (nouveauTotal > cotis.montant_attendu) {
      return res.status(400).json({ error: 'Montant dépasse le restant dû' });
    }
    const statut = nouveauTotal === 0 ? 'non_paye'
      : nouveauTotal >= cotis.montant_attendu ? 'paye' : 'partiel';

    await batch([
      { sql: `INSERT INTO paiements_cotisation (cotisation_id, montant, date_paiement, mode, reference, enregistre_par)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [cotis.id, montant, date_paiement, mode, reference ?? null, req.user.id] },
      { sql: `UPDATE cotisations SET montant_paye = ?, statut = ?, maj_le = CURRENT_TIMESTAMP WHERE id = ?`,
        args: [nouveauTotal, statut, cotis.id] },
    ]);
    await journaliser(req.user.id, 'paiement_cotisation', 'cotisations', cotis.id, { montant, mode });
    res.json({ ok: true, statut, montant_paye: nouveauTotal });
  });

  r.get('/:id/paiements', async (req, res) => {
    res.json(await all(
      'SELECT * FROM paiements_cotisation WHERE cotisation_id = ? ORDER BY date_paiement DESC',
      [req.params.id]
    ));
  });

  return r;
}