import { preparer, entete, fmt, jma } from './commun.js';
import { RECU_CONFIG as C } from '../templates/recu.config.js';
export async function genererRecu(op, par) {
  const { pdf, page, ecrire } = await preparer(C), p = page(), P = C.positions;
  entete(ecrire, p, P, par);
  const v = { numero_recu: op.reference, date: jma(op.date_op), destinataire_nom: op.tiers_nom || '—', destinataire_contact: op.tiers_contact || '',
    objet: op.libelle, categorie: op.categorie || '—', mode_paiement: (op.mode_paiement || '').toUpperCase(), montant: fmt(op.montant) };
  for (const [k, val] of Object.entries(v)) ecrire(p, val, P[k]);
  return Buffer.from(await pdf.save());
}
