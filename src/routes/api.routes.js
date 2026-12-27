import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import { all, get, params } from '../db.js';
import { login, logout, getSession, cookieOpts } from '../auth.js';
import { journaliser } from '../journal.js';
import { requireAuth, denyWriteForCommissaires, allow } from '../permissions.js';
import { limiter } from '../limite.js';
import { reinitialiser } from '../reinitialiser.js';
import { genererRapport } from '../pdf/rapport.js';

export const api = Router();
const fail = (res, code, error) => res.status(code).json({ error });
const compte = z.object({ nom: z.string().trim().min(2).max(80), email: z.string().trim().toLowerCase().email(), password: z.string().min(8).max(72), role: z.enum(['president', 'tresorier', 'commissaire', 'secretaire']) });
async function creer(d, actif) {
  const hash = await bcrypt.hash(d.password, 12);
  // Atomique : le tout premier compte est president et actif
  return get(`INSERT INTO utilisateurs(email,nom,mot_de_passe,role,actif) SELECT ?,?,?,
    CASE WHEN EXISTS(SELECT 1 FROM utilisateurs) THEN ? ELSE 'president' END,
    CASE WHEN EXISTS(SELECT 1 FROM utilisateurs) THEN ? ELSE 1 END
    WHERE NOT EXISTS(SELECT 1 FROM utilisateurs WHERE email=?) RETURNING id,role,actif`, [d.email, d.nom, hash, d.role, actif, d.email]);
}

api.post('/auth/register', limiter, async (req, res) => {
  const u = await creer(compte.parse(req.body), 0);
  if (!u) return fail(res, 409, 'Email déjà utilisé');
  await journaliser(u.id, 'inscription', 'utilisateur', u.id);
  res.status(201).json(u);
});
api.post('/auth/login', limiter, async (req, res) => {
  const d = z.object({ email: z.string(), password: z.string() }).parse(req.body);
  const r = await login(d.email, d.password);
  if (!r) return fail(res, 401, 'Identifiants invalides ou compte en attente d’activation');
  await journaliser(r.user.id, 'connexion');
  res.cookie('sid', r.sid, cookieOpts).json(r.user);
});
api.post('/auth/logout', async (req, res) => {
  const u = await getSession(req.cookies.sid);
  if (u) await journaliser(u.id, 'deconnexion');
  await logout(req.cookies.sid);
  res.clearCookie('sid', cookieOpts).json({ ok: true });
});
api.get('/auth/me', async (req, res) => { const u = await getSession(req.cookies.sid); u ? res.json(u) : fail(res, 401, 'Non connecté'); });

// Avant denyWrite : le commissaire doit aussi pouvoir changer son mot de passe
api.post('/auth/password', requireAuth, limiter, async (req, res) => {
  const d = z.object({ ancien: z.string().max(72), nouveau: z.string().min(8).max(72) }).parse(req.body);
  const u = await get('SELECT mot_de_passe FROM utilisateurs WHERE id=?', [req.user.id]);
  if (!await bcrypt.compare(d.ancien, u.mot_de_passe)) return fail(res, 400, 'Ancien mot de passe incorrect');
  if (d.ancien === d.nouveau) return fail(res, 400, 'Choisissez un mot de passe différent');
  await all('UPDATE utilisateurs SET mot_de_passe=? WHERE id=?', [await bcrypt.hash(d.nouveau, 12), req.user.id]);
  await all('DELETE FROM sessions WHERE utilisateur_id=? AND id<>?', [req.user.id, req.cookies.sid]);
  await journaliser(req.user.id, 'changement_mot_de_passe', 'utilisateur', req.user.id);
  res.json({ ok: true });
});

api.use(requireAuth, denyWriteForCommissaires);
const president = allow('president');

function filtre(q, type) {
  const w = ['o.annule=0'], a = [];
  for (const [val, sql] of [[type, 'o.type=?'], [q.cycle, 'o.cycle=?'], [q.categorie, 'o.categorie=?'], [q.debut, 'o.date_op>=?'], [q.fin, 'o.date_op<=?']])
    if (val) { w.push(sql); a.push(String(val)); }
  return { where: w.join(' AND '), a };
}
const lister = (q, type, ordre = 'DESC') => { const f = filtre(q, type); return all(`SELECT o.* FROM operations o WHERE ${f.where} ORDER BY o.date_op ${ordre},o.id ${ordre}`, f.a); };

const texte = z.string().trim().max(200).optional().default('');
const operation = z.object({ categorie: texte, libelle: z.string().trim().min(1).max(200), tiers_nom: texte, tiers_contact: texte,
  montant: z.coerce.number().int().positive().max(1e12), cycle: z.coerce.number().int().min(1).max(2), 
  date_op: z.string().date(), mode_paiement: z.enum(['espèces', 'mtn money', 'orange money', 'virement']) });
for (const [chemin, type, prefixe] of [['recettes', 'recette', 'REC'], ['depenses', 'depense', 'DEP']]) {
  api.get(`/operations/${chemin}`, async (req, res) => res.json(await lister(req.query, type)));
  api.post(`/operations/${chemin}`, allow('president', 'tresorier', 'secretaire'), async (req, res) => {
    const d = operation.parse(req.body);
    if (type === 'depense') d.categorie = '';
    const token = type === 'recette' && d.tiers_nom ? crypto.randomBytes(16).toString('hex') : null;
    const debut = `${prefixe}-${d.date_op.slice(0, 4)}-`;
    const o = await get(`INSERT INTO operations(reference,type,categorie,libelle,tiers_nom,tiers_contact,montant,cycle,date_op,mode_paiement,token_public,cree_par)
      VALUES((SELECT ? || printf('%04d',COALESCE(MAX(CAST(substr(reference,10) AS INTEGER)),0)+1) FROM operations WHERE reference LIKE ?),?,?,?,?,?,?,?,?,?,?,?) RETURNING *`,
      [debut, debut + '%', type, d.categorie, d.libelle, d.tiers_nom, d.tiers_contact, d.montant, d.cycle, d.date_op, d.mode_paiement, token, req.user.id]);
    await journaliser(req.user.id, 'creation', type, o.id, `${o.reference} ${o.montant}`);
    res.status(201).json(o);
  });
}
api.delete('/operations/:id', president, async (req, res) => {
  const o = await get('UPDATE operations SET annule=1 WHERE id=? AND annule=0 RETURNING id,reference', [req.params.id]);
  if (!o) return fail(res, 404, 'Introuvable');
  await journaliser(req.user.id, 'annulation', 'operation', o.id, o.reference);
  res.json({ ok: true });
});

// Trésorerie par moyen de paiement, tous cycles confondus
api.get('/tresorerie', async (req, res) => {
  const soldes = { 'espèces': 0, 'mtn money': 0, 'orange money': 0 };
  for (const l of await all(`SELECT mode_paiement mode,SUM(CASE type WHEN 'recette' THEN montant ELSE -montant END) solde FROM operations WHERE annule=0 GROUP BY mode_paiement`))
    soldes[l.mode] = (soldes[l.mode] || 0) + l.solde;
  res.json(Object.entries(soldes).map(([mode, solde]) => ({ mode, solde })));
});
api.get('/contributeurs', async (req, res) => res.json(await all(`SELECT tiers_nom nom,MAX(tiers_contact) contact,SUM(montant) total,COUNT(*) nb_dons,MAX(date_op) dernier
  FROM operations WHERE type='recette' AND annule=0 AND tiers_nom<>'' GROUP BY tiers_nom ORDER BY total DESC`)));
api.get('/contributeurs/:nom', async (req, res) => res.json(await all(`SELECT * FROM operations WHERE type='recette' AND annule=0 AND tiers_nom=? ORDER BY date_op DESC`, [req.params.nom])));

api.get('/parametres', async (req, res) => res.json(await params()));
api.patch('/parametres', president, async (req, res) => {
  const d = z.object({ nom_association: z.string().max(100), adresse: z.string().max(150), telephone: z.string().max(40), email: z.string().max(100) }).partial().parse(req.body);
  for (const [k, v] of Object.entries(d)) await all('INSERT INTO parametres(cle,valeur) VALUES(?,?) ON CONFLICT(cle) DO UPDATE SET valeur=excluded.valeur,maj_le=CURRENT_TIMESTAMP', [k, v]);
  await journaliser(req.user.id, 'maj_parametres');
  res.json(await params());
});

api.get('/admin/dashboard', async (req, res) => {
  const f = filtre({ cycle: req.query.cycle });
  const mois = await all(`SELECT substr(date_op,1,7) mois,SUM(CASE WHEN type='recette' THEN montant ELSE 0 END) recettes,SUM(CASE WHEN type='depense' THEN montant ELSE 0 END) depenses FROM operations o WHERE ${f.where} GROUP BY mois ORDER BY mois`, f.a);
  const recettes = mois.reduce((s, m) => s + m.recettes, 0), depenses = mois.reduce((s, m) => s + m.depenses, 0);
  res.json({ recettes, depenses, solde: recettes - depenses, mois });
});
api.get('/admin/utilisateurs', president, async (req, res) => res.json(await all('SELECT id,nom,email,role,actif FROM utilisateurs ORDER BY id')));
api.post('/admin/utilisateurs', president, async (req, res) => {
  const u = await creer(compte.parse(req.body), 1);
  if (!u) return fail(res, 409, 'Email déjà utilisé');
  await journaliser(req.user.id, 'creation', 'utilisateur', u.id);
  res.status(201).json(u);
});
api.patch('/admin/utilisateurs/:id/actif', president, async (req, res) => {
  const id = Number(req.params.id), actif = z.object({ actif: z.boolean() }).parse(req.body).actif;
  if (id === req.user.id) return fail(res, 400, 'Impossible sur votre propre compte');
  await all('UPDATE utilisateurs SET actif=? WHERE id=?', [actif ? 1 : 0, id]);
  if (!actif) await all('DELETE FROM sessions WHERE utilisateur_id=?', [id]);
  await journaliser(req.user.id, actif ? 'activation' : 'desactivation', 'utilisateur', id);
  res.json({ ok: true });
});
api.post('/admin/utilisateurs/:id/motdepasse', president, async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return fail(res, 400, 'Utilisez le bouton « Mot de passe » pour votre compte');
  if (!await get('SELECT 1 x FROM utilisateurs WHERE id=?', [id])) return fail(res, 404, 'Compte introuvable');
  const temporaire = await reinitialiser(id);
  await journaliser(req.user.id, 'reinitialisation_mot_de_passe', 'utilisateur', id);
  res.set('Cache-Control', 'no-store').json({ temporaire });
});
api.delete('/admin/utilisateurs/:id', president, async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return fail(res, 400, 'Impossible sur votre propre compte');
  if (await get('SELECT 1 x FROM operations WHERE cree_par=?', [id])) return fail(res, 409, 'Ce compte a des opérations : désactivez-le');
  await all('DELETE FROM sessions WHERE utilisateur_id=?', [id]);
  await all('DELETE FROM utilisateurs WHERE id=?', [id]);
  await journaliser(req.user.id, 'suppression', 'utilisateur', id);
  res.json({ ok: true });
});
api.get('/admin/journal', president, async (req, res) => res.json(await all('SELECT j.*,u.nom FROM journal_activite j LEFT JOIN utilisateurs u ON u.id=j.utilisateur_id ORDER BY j.id DESC LIMIT 500')));

api.get('/rapports/:type.:ext', async (req, res) => {
  const { type, ext } = req.params;
  const types = { global: ['', 'Rapport global'], recettes: ['recette', 'Rapport des recettes'], depenses: ['depense', 'Rapport des dépenses'] };
  if (!Object.hasOwn(types, type) || !['pdf', 'xlsx'].includes(ext)) return fail(res, 404, 'Rapport inconnu');
  const ops = await lister(req.query, types[type][0], 'ASC');
  await journaliser(req.user.id, 'export', 'rapport', null, `${type}.${ext}`);
  res.attachment(`rapport-${type}.${ext}`);
  if (ext === 'pdf') return res.send(await genererRapport(ops, await params(), types[type][1], req.query));
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Opérations');
  ws.columns = ['reference', 'type', 'date_op', 'categorie', 'libelle', 'tiers_nom', 'montant', 'cycle', 'mode_paiement'].map(key => ({ header: key, key, width: 18 }));
  ws.addRows(ops);
  await wb.xlsx.write(res);
  res.end();
});
