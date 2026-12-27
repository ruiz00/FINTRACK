import { preparer, entete, fmt, jma } from './commun.js';
import { RAPPORT_CONFIG as C } from '../templates/rapport.config.js';
export async function genererRapport(ops, par, titre, q) {
  const { pdf, page, ecrire } = await preparer(C), P = C.positions, Z = P.zone_tableau;
  const depenses = titre.endsWith('dépenses');
  const colonnes = depenses ? P.colonnes.filter(c => c[0] !== 'Catégorie').map(c => c[0] === 'Libellé' ? ['Dépense', 234, 250] : c) : P.colonnes;
  const parPage = Math.floor(Z.hauteur / Z.ligne), total = Math.max(1, Math.ceil(ops.length / parPage));
  const somme = t => ops.filter(o => o.type === t).reduce((s, o) => s + o.montant, 0);
  for (let n = 0; n < total; n++) {
    const p = page();
    if (n === 0) {
      entete(ecrire, p, P, par);
      ecrire(p, titre, P.titre_rapport);
      ecrire(p, [q.cycle ? `Cycle ${q.cycle}` : 'Tous les cycles', q.categorie].filter(Boolean).join(' - '), P.filtres);
      ecrire(p, q.debut || q.fin ? `${jma(q.debut) || '...'} au ${jma(q.fin) || '...'}` : 'Toutes', P.periode);
      ecrire(p, new Date().toLocaleDateString('fr-FR', { timeZone: 'Africa/Douala' }), P.date_generation);
    }
    for (const [nom, x, , align] of colonnes) ecrire(p, nom, { x, y: P.entete_tableau.y, size: 11, font: 'bold', align });
    ops.slice(n * parPage, (n + 1) * parPage).forEach((o, i) => {
      const y = Z.y + i * Z.ligne + 21;
      const signe = titre.endsWith('global') && o.type === 'depense' ? '-' : '';
      const vals = [o.reference, jma(o.date_op), ...(depenses ? [] : [o.categorie]), o.libelle, o.tiers_nom, signe + fmt(o.montant)];
      colonnes.forEach(([, x, max, align], j) => ecrire(p, vals[j], { x, y, size: 10.5, max, align }));
    });
    if (n === total - 1) {
      const r = somme('recette'), d = somme('depense');
      ecrire(p, 'Total recettes', P.label_recettes); ecrire(p, fmt(r), P.total_recettes);
      ecrire(p, 'Total dépenses', P.label_depenses); ecrire(p, fmt(d), P.total_depenses);
      ecrire(p, 'Solde de la sélection', P.label_solde); ecrire(p, fmt(r - d), { ...P.solde, color: r < d ? '#c0392b' : '#1b7f3a' });
    }
    ecrire(p, `${n + 1} / ${total}`, { ...P.page_numero, x: 452 });
  }
  return Buffer.from(await pdf.save());
}
