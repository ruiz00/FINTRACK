const $ = s => document.querySelector(s);
async function api(path, o = {}) {
  const r = await fetch('/api' + path, { credentials: 'include', method: o.method || 'GET', headers: o.body ? { 'Content-Type': 'application/json' } : {}, body: o.body && JSON.stringify(o.body) });
  if (r.status === 401) { location = '/login.html'; throw new Error('401'); }
  const d = await r.json();
  if (!r.ok) { alert(d.error); throw new Error(d.error); }
  return d;
}
const fmt = n => n.toLocaleString('fr-FR') + ' XAF';
function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? e[k] = v : v !== false && e.setAttribute(k, v);
  e.append(...children.flat().filter(c => c != null && c !== false));
  return e;
}
const table = (head, rows) => !rows.length ? el('p', {}, 'Rien à afficher pour le moment.') : el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, head.map(h => el('th', {}, h)))), el('tbody', {}, rows.map(r => el('tr', {}, r.map((c, i) => el('td', { 'data-label': head[i] }, c ?? '—')))))));
const card = (label, value, color) => el('div', { class: 'card' }, label, el('b', { style: `color:var(--${color})` }, value));
const btn = (label, onclick) => el('button', { type: 'button', onclick }, label);
const input = (name, ph, type = 'text', req = false) => {
  const i = el('input', { name, placeholder: ph, 'aria-label': ph, type, required: req });
  return type === 'date' ? el('label', {}, ph, i) : i; // un champ date n'affiche pas de placeholder
};
const select = (name, opts) => el('select', { name, 'aria-label': name }, opts.map(([v, t]) => el('option', { value: v }, t)));
const cycles = () => select('cycle', [['', 'Tous les cycles'], [1, 'Cycle 1'], [2, 'Cycle 2']]);
const values = f => Object.fromEntries(new FormData(f));
const form = (fields, label, submit) => el('form', { class: 'card form-row', onsubmit: async e => { e.preventDefault(); await submit(values(e.target), e.target); } }, fields, el('button', {}, label));
const tel = n => { n = (n || '').replace(/\D/g, ''); return n.length === 9 ? '237' + n : n.length === 10 && n[0] === '0' ? '237' + n.slice(1) : n; };
const popup = (...c) => { $('#dlg').replaceChildren(...c, el('p', {}, btn('Fermer', () => $('#dlg').close()))); $('#dlg').showModal(); };
let me;
const ecrit = () => me.role !== 'commissaire';

async function operations(type, titre) {
  const zone = el('div');
  const cy = select('cycle', [[1, 'Cycle 1'], [2, 'Cycle 2']]);
  const filtres = el('form', { class: 'form-row', onchange: () => charger(), onsubmit: e => e.preventDefault() }, cycles(), type === 'recettes' && input('categorie', 'Filtrer par catégorie'));
  async function charger() {
    const ops = await api(`/operations/${type}?` + new URLSearchParams(values(filtres)));
    const masque = i => type === 'recettes' || i !== 2; // pas de catégorie pour les dépenses
    zone.replaceChildren(table(['Référence', 'Date', 'Catégorie', type === 'recettes' ? 'Libellé' : 'Dépense', type === 'recettes' ? 'Nom' : 'Bénéficiaire', 'Cycle', 'Paiement', 'Montant', ''].filter((_, i) => masque(i)), ops.map(o => [o.reference, o.date_op, o.categorie, o.libelle, o.tiers_nom, o.cycle, o.mode_paiement, fmt(o.montant), el('span', {},
      o.token_public && el('a', { href: '/recu/' + o.token_public, target: '_blank' }, 'Reçu '),
      me.role === 'president' && btn('Annuler', async () => { if (confirm('Annuler ' + o.reference + ' ?')) { await api('/operations/' + o.id, { method: 'DELETE' }); charger(); } }))].filter((_, i) => masque(i)))));
  }
  const date = input('date_op', 'Date', 'date', true); date.querySelector('input').setAttribute('value', new Date().toLocaleDateString('en-CA'));
  const saisie = ecrit() && form([
    type === 'recettes' ? select('categorie', ['don', 'cotisation', 'subvention', 'autre'].map(v => [v, v])) : null,
    input('libelle', type === 'recettes' ? 'Libellé' : 'Nom de la dépense', 'text', true), input('montant', 'Montant (XAF)', 'number', true), cy, date,
    select('mode_paiement', ['espèces', 'mtn money', 'orange money', 'virement'].map(v => [v, v])), input('tiers_nom', type === 'recettes' ? 'Nom' : 'Bénéficiaire'), input('tiers_contact', 'Contact', 'tel')
  ], 'Enregistrer', async (d, f) => {
    const o = await api('/operations/' + type, { method: 'POST', body: d });
    f.reset(); charger();
    if (o.token_public) popup(el('p', {}, 'Reçu ' + o.reference), el('a', { href: '/recu/' + o.token_public, target: '_blank' }, location.origin + '/recu/' + o.token_public), el('p', {}, el('a', { class: 'btn', target: '_blank', rel: 'noopener', href: `https://wa.me/${tel(o.tiers_contact)}?text=${encodeURIComponent(`Bonjour, voici votre reçu ${o.reference} : ${location.origin}/recu/${o.token_public}`)}` }, 'Envoyer par WhatsApp')));
  });
  await charger();
  return [el('h1', {}, titre), saisie, filtres, zone];
}

const pages = {
  'Tableau de bord': async () => {
    const zone = el('div'), c = cycles();
    const charger = async () => { const d = await api('/admin/dashboard?cycle=' + c.value); zone.replaceChildren(el('div', { class: 'cards' }, card('Recettes', fmt(d.recettes), 'green'), card('Dépenses', fmt(d.depenses), 'red'), card('Solde', fmt(d.solde), 'orange')), table(['Mois', 'Recettes', 'Dépenses'], d.mois.map(m => [m.mois, fmt(m.recettes), fmt(m.depenses)]))); };
    c.onchange = charger; await charger();
    return [el('h1', {}, 'Tableau de bord'), c, zone];
  },
  'Recettes': () => operations('recettes', 'Recettes'),
  'Dépenses': () => operations('depenses', 'Dépenses'),
  'Trésorerie': async () => [el('h1', {}, 'Trésorerie'), el('div', { class: 'cards' }, (await api('/tresorerie')).map(t => card({ 'espèces': 'Espèces', 'mtn money': 'MTN Money', 'orange money': 'Orange Money', virement: 'Virement' }[t.mode] || t.mode, fmt(t.solde), t.solde < 0 ? 'red' : 'green')))],
  'Contributeurs': async () => [el('h1', {}, 'Contributeurs'), table(['Nom', 'Contact', 'Total', 'Dons', 'Dernier', ''], (await api('/contributeurs')).map(c => [c.nom, c.contact, fmt(c.total), c.nb_dons, c.dernier, el('span', {},
    btn('Voir', async () => popup(el('h2', {}, c.nom), table(['Date', 'Libellé', 'Montant'], (await api('/contributeurs/' + encodeURIComponent(c.nom))).map(o => [o.date_op, o.libelle, fmt(o.montant)])))), ' ',
    btn('WhatsApp', () => open(`https://wa.me/${tel(c.contact)}?text=${encodeURIComponent(`Bonjour ${c.nom}, merci pour vos contributions (${fmt(c.total)}).`)}`)))]))],
  'Rapports': async () => {
    const f = el('form', { class: 'card form-row', onsubmit: e => e.preventDefault() }, select('type', [['global', 'Global'], ['recettes', 'Recettes'], ['depenses', 'Dépenses']]), cycles(), input('debut', 'Début', 'date'), input('fin', 'Fin', 'date'), input('categorie', 'Catégorie'));
    const dl = ext => () => { const { type, ...q } = values(f); location = `/api/rapports/${type}.${ext}?` + new URLSearchParams(q); };
    f.append(btn('PDF', dl('pdf')), btn('Excel', dl('xlsx')));
    return [el('h1', {}, 'Rapports'), f];
  },
  'Administration': async () => {
    const [users, journal, p] = await Promise.all([api('/admin/utilisateurs'), api('/admin/journal'), api('/parametres')]);
    const reload = () => show('Administration');
    return [el('h1', {}, 'Administration'),
      form(Object.entries(p).map(([k, v]) => { const i = input(k, { nom_association: 'Nom de l’association', adresse: 'Adresse', telephone: 'Téléphone', email: 'Email' }[k] || k); i.value = v; return i; }), 'Sauver les paramètres', async d => { await api('/parametres', { method: 'PATCH', body: d }); reload(); }),
      form([input('nom', 'Nom', 'text', true), input('email', 'Email', 'email', true), input('password', 'Mot de passe', 'password', true), select('role', ['tresorier', 'secretaire', 'commissaire', 'president'].map(v => [v, v]))], 'Créer', async d => { await api('/admin/utilisateurs', { method: 'POST', body: d }); reload(); }),
      table(['Nom', 'Email', 'Rôle', 'État', ''], users.map(u => [u.nom, u.email, u.role, el('b', { style: `color:var(--${u.actif ? 'green' : 'red'})` }, u.actif ? 'Actif' : 'Désactivé'), u.id !== me.id && el('span', {},
        btn(u.actif ? 'Désactiver' : 'Activer', async () => { await api(`/admin/utilisateurs/${u.id}/actif`, { method: 'PATCH', body: { actif: !u.actif } }); reload(); }), ' ',
        btn('Réinitialiser', async () => {
          if (!confirm('Réinitialiser le mot de passe de ' + u.nom + ' ?')) return;
          const r = await api(`/admin/utilisateurs/${u.id}/motdepasse`, { method: 'POST' });
          popup(el('p', {}, 'Mot de passe temporaire, affiché une seule fois :'), el('h2', {}, r.temporaire), el('p', {}, 'À changer dès la première connexion.'));
        }), ' ',
        btn('Supprimer', async () => { if (confirm('Supprimer ' + u.nom + ' ?')) { await api('/admin/utilisateurs/' + u.id, { method: 'DELETE' }); reload(); } }))])),
      el('h2', {}, 'Journal'), table(['Date (UTC)', 'Utilisateur', 'Action', 'Entité', 'Détails'], journal.map(j => [j.cree_le, j.nom, j.action, j.entite, j.details]))];
  }
};
async function show(nom) {
  for (const b of $('#menu').children) b.classList.toggle('on', b.textContent === nom);
  $('#nav').classList.remove('open');
  $('#main').replaceChildren(...(await pages[nom]()).filter(Boolean));
}
(async () => {
  me = await api('/auth/me');
  $('#burger').onclick = () => $('#nav').classList.toggle('open');
  $('#menu').addEventListener('click', () => $('#nav').classList.remove('open'));
  $('#menu').append(...Object.keys(pages).filter(n => n !== 'Administration' || me.role === 'president').map(n => btn(n, () => show(n))), btn('Mot de passe', () => popup(el('h2', {}, 'Changer mon mot de passe'), form(
    [['ancien', 'Ancien mot de passe'], ['nouveau', 'Nouveau (8 caractères min.)'], ['confirmation', 'Confirmer le nouveau']].map(([n, t]) => input(n, t, 'password', true)),
    'Changer', async (d, f) => {
      if (d.nouveau !== d.confirmation) return alert('Les deux saisies diffèrent');
      await api('/auth/password', { method: 'POST', body: d });
      f.replaceChildren(el('p', {}, 'Mot de passe changé. Vos autres sessions sont fermées.'));
    }))), btn('Déconnexion', async () => { await api('/auth/logout', { method: 'POST' }); location = '/login.html'; }));
  show('Tableau de bord');
})();
