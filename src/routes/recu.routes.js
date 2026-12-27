import { Router } from 'express';
import path from 'node:path';
import { get, params } from '../db.js';
import { genererRecu } from '../pdf/recu.js';
export const recu = Router();
// Le lien est public : le contact n'y apparaît jamais en entier
const masquer = c => {
  if (!c) return '';
  if (c.includes('@')) return c[0] + '•••@' + c.split('@').pop();
  const n = c.replace(/\D/g, '');
  return n.length >= 6 ? '••••••' + n.slice(-2) : '••••';
};
const trouver = async (req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' });
  req.op = await get("SELECT reference,date_op,tiers_nom,tiers_contact,libelle,categorie,mode_paiement,montant FROM operations WHERE token_public=? AND annule=0", [req.params.token]);
  if (req.op) req.op.tiers_contact = masquer(req.op.tiers_contact);
  req.op ? next() : res.status(404).send('Reçu introuvable ou annulé');
};
recu.get('/:token', trouver, (req, res) => res.sendFile(path.resolve('public/recu.html')));
recu.get('/:token/data', trouver, async (req, res) => res.json({ ...req.op, nom_association: (await params()).nom_association }));
recu.get('/:token/pdf', trouver, async (req, res) => res.type('pdf').set('Content-Disposition', `inline; filename="${req.op.reference}.pdf"`).send(await genererRecu(req.op, await params())));
