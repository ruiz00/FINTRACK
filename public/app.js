const state = { user: null, page: 'dashboard' };

async function api(path, options = {}) {
  const res = await fetch('/api' + path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (res.status === 401) { location.href = '/login.html'; throw new Error('401'); }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new Error(data?.error ? JSON.stringify(data.error) : `HTTP ${res.status}`);
  return data;
}

const fmt = (n) => new Intl.NumberFormat('fr-FR').format(n || 0) + ' XAF';

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e[k.toLowerCase()] = v;
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null) continue;
    e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return e;
}

function table(thead, tbody) {
  return el('div', { class: 'table-wrap' }, el('table', {}, thead, tbody));
}

async function init() {
  try {
    const { user } = await api('/auth/me');
    state.user = user;
  } catch { return; }
  document.getElementById('user-name').textContent = state.user.nom;
  document.getElementById('user-role').textContent = state.user.role;
  document.getElementById('logout-btn').onclick = async () => {
    await api('/auth/logout', { method: 'POST' });
    location.href = '/login.html';
  };
  document.querySelectorAll('#nav a').forEach(a => {
    a.onclick = () => {
      document.querySelectorAll('#nav a').forEach(x => x.classList.remove('active'));
      a.classList.add('active');
      state.page = a.dataset.page;
      document.getElementById('sidebar').classList.remove('open');
      render();
    };
  });
  render();
}

async function render() {
  const main = document.getElementById('main');
  main.innerHTML = '';
  const pages = {
    dashboard: renderDashboard,
    membres: renderMembres,
    cotisations: renderCotisations,
    recettes: renderRecettes,
    depenses: renderDepenses,
    tresorerie: renderTresorerie,
    budgets: renderBudgets,
    commissaires: renderCommissaires,
    rapports: renderRapports,
    admin: renderAdmin,
  };
  const fn = pages[state.page] || renderDashboard;
  try { await fn(main); }
  catch (e) { main.appendChild(el('div', { class: 'card red' }, 'Erreur : ' + e.message)); }
}

function card(label, value, color) {
  return el('div', { class: `card ${color}` },
    el('div', { class: 'label' }, label),
    el('div', { class: 'value' }, value)
  );
}

// ============ DASHBOARD ============
async function renderDashboard(main) {
  main.appendChild(el('h1', { class: 'page-title' }, 'Tableau de bord'));
  const select = el('select', { id: 'cycle-filter' },
    el('option', { value: '' }, 'Vue globale'),
    el('option', { value: '1' }, 'Premier cycle'),
    el('option', { value: '2' }, 'Deuxième cycle'),
  );
  const filters = el('div', { class: 'filters' }, el('div', {}, el('label', {}, 'Cycle'), select));
  main.appendChild(filters);

  const load = async () => {
    document.querySelectorAll('#dash-content').forEach(x => x.remove());
    const cycle = select.value ? `?cycle=${select.value}` : '';
    const d = await api('/admin/dashboard' + cycle);
    const wrap = el('div', { id: 'dash-content' });
    wrap.appendChild(el('div', { class: 'cards' },
      card('Recettes', fmt(d.recettes), 'green'),
      card('Dépenses', fmt(d.depenses), 'red'),
      card('Solde théorique', fmt(d.solde_theorique), 'navy'),
      card('Dépenses en attente', fmt(d.depenses_en_attente.montant) + ` (${d.depenses_en_attente.nombre})`, 'orange'),
      card('Anomalies ouvertes', String(d.anomalies_ouvertes), 'red'),
      card('Cotisations attendues', fmt(d.cotisations.attendues), 'navy'),
      card('Cotisations encaissées', fmt(d.cotisations.encaissees), 'green'),
      card('Cotisations impayées', fmt(d.cotisations.impayees), 'orange'),
    ));
    const evo = el('div', { class: 'section' },
      el('h3', {}, 'Évolution mensuelle'),
      table(
        el('thead', {}, el('tr', {}, el('th', {}, 'Mois'), el('th', {}, 'Recettes'), el('th', {}, 'Dépenses'))),
        el('tbody', {}, d.evolution.map(m => el('tr', {},
          el('td', {}, m.mois), el('td', {}, fmt(m.recettes)), el('td', {}, fmt(m.depenses)),
        )))
      )
    );
    wrap.appendChild(evo);
    main.appendChild(wrap);
  };
  select.onchange = load;
  await load();
}

// ============ MEMBRES ============
async function renderMembres(main) {
  main.appendChild(el('h1', { class: 'page-title' }, 'Membres'));
  const membres = await api('/membres');

  if (['admin', 'president', 'tresorier', 'secretaire'].includes(state.user.role)) {
    const form = el('form', { class: 'section' },
      el('h3', {}, 'Nouveau membre'),
      el('div', { class: 'form-row' },
        el('div', {}, el('label', {}, 'Nom'), el('input', { name: 'nom', required: true })),
        el('div', {}, el('label', {}, 'Prénom'), el('input', { name: 'prenom', required: true })),
        el('div', {}, el('label', {}, 'Téléphone'), el('input', { name: 'telephone' })),
        el('div', {}, el('label', {}, 'Cycle'), el('select', { name: 'cycle' },
          el('option', { value: '1' }, 'Premier cycle'),
          el('option', { value: '2' }, 'Deuxième cycle'),
        )),
      ),
      el('div', { class: 'form-actions' }, el('button', { type: 'submit' }, 'Ajouter')),
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      await api('/membres', {
        method: 'POST',
        body: JSON.stringify({
          nom: fd.get('nom'), prenom: fd.get('prenom'),
          telephone: fd.get('telephone') || null,
          cycle: Number(fd.get('cycle')),
        }),
      });
      render();
    };
    main.appendChild(form);
  }

  main.appendChild(table(
    el('thead', {}, el('tr', {},
      el('th', {}, 'Nom'), el('th', {}, 'Prénom'),
      el('th', {}, 'Téléphone'), el('th', {}, 'Cycle'),
    )),
    el('tbody', {}, membres.map(m => el('tr', {},
      el('td', {}, m.nom), el('td', {}, m.prenom),
      el('td', {}, m.telephone || '—'),
      el('td', {}, `Cycle ${m.cycle}`),
    )))
  ));
}

// ============ COTISATIONS ============
async function renderCotisations(main) {
  main.appendChild(el('h1', { class: 'page-title' }, 'Cotisations'));
  const campagnes = await api('/cotisations/campagnes');
  if (campagnes.length === 0) {
    main.appendChild(el('div', { class: 'card' }, 'Aucune campagne. Créez-en une ci-dessous.'));
  }

  const form = el('form', { class: 'section' },
    el('h3', {}, 'Nouvelle campagne'),
    el('div', { class: 'form-row' },
      el('div', {}, el('label', {}, 'Libellé'), el('input', { name: 'libelle', required: true })),
      el('div', {}, el('label', {}, 'Cycle'), el('select', { name: 'cycle' },
        el('option', { value: '1' }, 'Cycle 1'),
        el('option', { value: '2' }, 'Cycle 2'))),
      el('div', {}, el('label', {}, 'Montant attendu (XAF)'), el('input', { name: 'montant_attendu', type: 'number', required: true })),
      el('div', {}, el('label', {}, 'Début'), el('input', { name: 'date_debut', type: 'date', required: true })),
      el('div', {}, el('label', {}, 'Fin'), el('input', { name: 'date_fin', type: 'date', required: true })),
    ),
    el('div', { class: 'form-actions' }, el('button', { type: 'submit' }, 'Créer')),
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    await api('/cotisations/campagnes', {
      method: 'POST',
      body: JSON.stringify({
        libelle: fd.get('libelle'),
        cycle: Number(fd.get('cycle')),
        montant_attendu: Number(fd.get('montant_attendu')),
        date_debut: fd.get('date_debut'),
        date_fin: fd.get('date_fin'),
      }),
    });
    render();
  };
  main.appendChild(form);

  for (const c of campagnes) {
    const section = el('div', { class: 'section' },
      el('h3', {}, `${c.libelle} — Cycle ${c.cycle} — ${fmt(c.montant_attendu)}`),
    );
    const cotis = await api(`/cotisations?campagne_id=${c.id}`);
    const t = table(
      el('thead', {}, el('tr', {},
        el('th', {}, 'Membre'), el('th', {}, 'Payé'),
        el('th', {}, 'Statut'), el('th', {}, 'Action'),
      )),
      el('tbody', {}, cotis.map(x => {
        const badge = x.statut === 'paye' ? 'green' : x.statut === 'partiel' ? 'orange' : 'red';
        const label = x.statut === 'paye' ? 'Entièrement payé'
          : x.statut === 'partiel' ? 'Partiellement payé' : 'Non payé';
        const restant = c.montant_attendu - x.montant_paye;
        const actionTd = el('td');
        if (x.statut !== 'paye' && ['admin', 'president', 'tresorier'].includes(state.user.role)) {
          const btn = el('button', { class: 'success' }, 'Encaisser');
          btn.onclick = async () => {
            const montant = prompt(`Montant à encaisser (restant : ${restant})`, String(restant));
            if (!montant) return;
            const mode = prompt('Mode (caisse/mtn/orange)', 'caisse');
            if (!mode) return;
            await api(`/cotisations/${x.id}/paiement`, {
              method: 'POST',
              body: JSON.stringify({
                montant: Number(montant),
                date_paiement: new Date().toISOString().slice(0, 10),
                mode, reference: null,
              }),
            });
            render();
          };
          actionTd.appendChild(btn);
        }
        return el('tr', {},
          el('td', {}, `${x.nom} ${x.prenom}`),
          el('td', {}, fmt(x.montant_paye)),
          el('td', {}, el('span', { class: `badge ${badge}` }, label)),
          actionTd,
        );
      }))
    );
    section.appendChild(t);
    main.appendChild(section);
  }
}

// ============ RECETTES ============
async function renderRecettes(main) {
  main.appendChild(el('h1', { class: 'page-title' }, 'Recettes'));
  const comptes = await api('/tresorerie/comptes');
  const recettes = await api('/operations/recettes');

  if (['president', 'tresorier'].includes(state.user.role)) {
    const form = el('form', { class: 'section' },
      el('h3', {}, 'Nouvelle recette'),
      el('div', { class: 'form-row' },
        el('div', {}, el('label', {}, 'Libellé'), el('input', { name: 'libelle', required: true })),
        el('div', {}, el('label', {}, 'Catégorie'), el('input', { name: 'categorie' })),
        el('div', {}, el('label', {}, 'Montant (XAF)'), el('input', { name: 'montant', type: 'number', required: true })),
        el('div', {}, el('label', {}, 'Cycle'), el('select', { name: 'cycle' },
          el('option', { value: '1' }, 'Cycle 1'),
          el('option', { value: '2' }, 'Cycle 2'))),
        el('div', {}, el('label', {}, 'Compte'), el('select', { name: 'compte_id' },
          comptes.map(c => el('option', { value: c.id }, c.nom)))),
        el('div', {}, el('label', {}, 'Date'), el('input', { name: 'date_op', type: 'date', required: true })),
      ),
      el('div', { class: 'form-actions' }, el('button', { type: 'submit' }, 'Enregistrer')),
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      await api('/operations/recettes', {
        method: 'POST',
        body: JSON.stringify({
          libelle: fd.get('libelle'),
          categorie: fd.get('categorie') || null,
          montant: Number(fd.get('montant')),
          cycle: Number(fd.get('cycle')),
          compte_id: Number(fd.get('compte_id')),
          date_op: fd.get('date_op'),
          mode_paiement: null,
        }),
      });
      render();
    };
    main.appendChild(form);
  }

  main.appendChild(table(
    el('thead', {}, el('tr', {},
      el('th', {}, 'Référence'), el('th', {}, 'Date'),
      el('th', {}, 'Libellé'), el('th', {}, 'Montant'),
      el('th', {}, 'Cycle'), el('th', {}, 'Par'),
    )),
    el('tbody', {}, recettes.map(r => el('tr', {},
      el('td', {}, r.reference), el('td', {}, r.date_op),
      el('td', {}, r.libelle),
      el('td', {}, fmt(r.montant)),
      el('td', {}, `Cycle ${r.cycle}`),
      el('td', {}, r.utilisateur),
    )))
  ));
}

// ============ DEPENSES ============
async function renderDepenses(main) {
  main.appendChild(el('h1', { class: 'page-title' }, 'Dépenses'));
  const comptes = await api('/tresorerie/comptes');
  const depenses = await api('/operations/depenses');

  if (state.user.role === 'tresorier') {
    const form = el('form', { class: 'section' },
      el('h3', {}, 'Nouvelle demande de dépense (brouillon)'),
      el('div', { class: 'form-row' },
        el('div', {}, el('label', {}, 'Libellé'), el('input', { name: 'libelle', required: true })),
        el('div', {}, el('label', {}, 'Catégorie'), el('input', { name: 'categorie' })),
        el('div', {}, el('label', {}, 'Montant'), el('input', { name: 'montant', type: 'number', required: true })),
        el('div', {}, el('label', {}, 'Cycle'), el('select', { name: 'cycle' },
          el('option', { value: '1' }, 'Cycle 1'),
          el('option', { value: '2' }, 'Cycle 2'))),
        el('div', {}, el('label', {}, 'Compte'), el('select', { name: 'compte_id' },
          comptes.map(c => el('option', { value: c.id }, c.nom)))),
        el('div', {}, el('label', {}, 'Date'), el('input', { name: 'date_op', type: 'date', required: true })),
      ),
      el('div', { class: 'form-actions' }, el('button', { type: 'submit' }, 'Créer brouillon')),
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      await api('/operations/depenses', {
        method: 'POST',
        body: JSON.stringify({
          libelle: fd.get('libelle'),
          categorie: fd.get('categorie') || null,
          montant: Number(fd.get('montant')),
          cycle: Number(fd.get('cycle')),
          compte_id: Number(fd.get('compte_id')),
          date_op: fd.get('date_op'),
          mode_paiement: null,
        }),
      });
      render();
    };
    main.appendChild(form);
  }

  const statutLabel = {
    brouillon: ['Brouillon', 'navy'],
    en_attente: ['En attente', 'orange'],
    approuve: ['Approuvée', 'green'],
    rejete: ['Rejetée', 'red'],
    paye: ['Payée', 'green'],
  };

  main.appendChild(table(
    el('thead', {}, el('tr', {},
      el('th', {}, 'Réf'), el('th', {}, 'Date'),
      el('th', {}, 'Libellé'), el('th', {}, 'Montant'),
      el('th', {}, 'Statut'), el('th', {}, 'Actions'),
    )),
    el('tbody', {}, depenses.map(d => {
      const [lbl, color] = statutLabel[d.statut] || [d.statut, 'navy'];
      const actions = el('td');
      if (d.statut === 'brouillon' && state.user.role === 'tresorier') {
        const b = el('button', { class: 'warn' }, 'Soumettre');
        b.onclick = async () => { await api(`/operations/depenses/${d.id}/soumettre`, { method: 'POST' }); render(); };
        actions.appendChild(b);
      }
      if (d.statut === 'en_attente' && state.user.role === 'president') {
        const b1 = el('button', { class: 'success' }, 'Approuver');
        b1.onclick = async () => { await api(`/operations/depenses/${d.id}/approuver`, { method: 'POST' }); render(); };
        const b2 = el('button', { class: 'danger' }, 'Rejeter');
        b2.onclick = async () => {
          const motif = prompt('Motif du rejet :');
          if (motif == null) return;
          await api(`/operations/depenses/${d.id}/rejeter`, {
            method: 'POST', body: JSON.stringify({ motif }),
          });
          render();
        };
        actions.appendChild(b1);
        actions.appendChild(el('span', {}, ' '));
        actions.appendChild(b2);
      }
      if (d.statut === 'approuve' && state.user.role === 'tresorier') {
        const b = el('button', { class: 'success' }, 'Payer');
        b.onclick = async () => { await api(`/operations/depenses/${d.id}/payer`, { method: 'POST' }); render(); };
        actions.appendChild(b);
      }
      return el('tr', {},
        el('td', {}, d.reference), el('td', {}, d.date_op),
        el('td', {}, d.libelle), el('td', {}, fmt(d.montant)),
        el('td', {}, el('span', { class: `badge ${color}` }, lbl)),
        actions,
      );
    }))
  ));
}

// ============ TRESORERIE ============
async function renderTresorerie(main) {
  main.appendChild(el('h1', { class: 'page-title' }, 'Trésorerie'));
  const comptes = await api('/tresorerie/comptes');
  main.appendChild(el('div', { class: 'cards' }, comptes.map(c => card(
    c.nom,
    fmt(c.solde_theorique) + (c.ecart != null ? ` | Écart: ${fmt(c.ecart)}` : ''),
    c.ecart && c.ecart !== 0 ? 'red' : 'green'
  ))));

  if (state.user.role === 'tresorier') {
    main.appendChild(el('div', { class: 'section' },
      el('h3', {}, 'Rapprochement'),
      el('p', { class: 'muted' }, 'Sélectionnez un compte, saisissez le solde physique constaté.'),
    ));
    const form = el('form', { class: 'section' },
      el('div', { class: 'form-row' },
        el('div', {}, el('label', {}, 'Compte'), el('select', { name: 'compte_id' },
          comptes.map(c => el('option', { value: c.id }, `${c.nom} (théorique: ${fmt(c.solde_theorique)})`)))),
        el('div', {}, el('label', {}, 'Solde physique'), el('input', { name: 'solde_physique', type: 'number', required: true })),
        el('div', {}, el('label', {}, 'Date'), el('input', { name: 'date_rapprochement', type: 'date', required: true })),
        el('div', {}, el('label', {}, 'Observation'), el('input', { name: 'observation' })),
      ),
      el('div', { class: 'form-actions' }, el('button', { type: 'submit' }, 'Enregistrer le rapprochement')),
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const r = await api('/tresorerie/rapprochements', {
        method: 'POST',
        body: JSON.stringify({
          compte_id: Number(fd.get('compte_id')),
          solde_physique: Number(fd.get('solde_physique')),
          date_rapprochement: fd.get('date_rapprochement'),
          observation: fd.get('observation') || null,
        }),
      });
      alert(`Écart : ${fmt(r.ecart)}`);
      render();
    };
    main.appendChild(form);

    const tform = el('form', { class: 'section' },
      el('h3', {}, 'Transfert entre comptes'),
      el('div', { class: 'form-row' },
        el('div', {}, el('label', {}, 'Libellé'), el('input', { name: 'libelle', required: true })),
        el('div', {}, el('label', {}, 'Montant'), el('input', { name: 'montant', type: 'number', required: true })),
        el('div', {}, el('label', {}, 'Cycle'), el('select', { name: 'cycle' },
          el('option', { value: '1' }, 'Cycle 1'),
          el('option', { value: '2' }, 'Cycle 2'))),
        el('div', {}, el('label', {}, 'Source'), el('select', { name: 'compte_id' },
          comptes.map(c => el('option', { value: c.id }, c.nom)))),
        el('div', {}, el('label', {}, 'Destination'), el('select', { name: 'compte_dest_id' },
          comptes.map(c => el('option', { value: c.id }, c.nom)))),
        el('div', {}, el('label', {}, 'Date'), el('input', { name: 'date_op', type: 'date', required: true })),
      ),
      el('div', { class: 'form-actions' }, el('button', { type: 'submit' }, 'Transférer')),
    );
    tform.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(tform);
      await api('/tresorerie/transferts', {
        method: 'POST',
        body: JSON.stringify({
          libelle: fd.get('libelle'),
          montant: Number(fd.get('montant')),
          cycle: Number(fd.get('cycle')),
          compte_id: Number(fd.get('compte_id')),
          compte_dest_id: Number(fd.get('compte_dest_id')),
          date_op: fd.get('date_op'),
        }),
      });
      render();
    };
    main.appendChild(tform);
  }
}

// ============ BUDGETS ============
async function renderBudgets(main) {
  main.appendChild(el('h1', { class: 'page-title' }, 'Budgets'));
  const budgets = await api('/budgets');

  if (['admin', 'president', 'tresorier'].includes(state.user.role)) {
    const form = el('form', { class: 'section' },
      el('h3', {}, 'Nouveau budget'),
      el('div', { class: 'form-row' },
        el('div', {}, el('label', {}, 'Cycle'), el('select', { name: 'cycle' },
          el('option', { value: '1' }, 'Cycle 1'),
          el('option', { value: '2' }, 'Cycle 2'))),
        el('div', {}, el('label', {}, 'Activité'), el('input', { name: 'activite', required: true })),
        el('div', {}, el('label', {}, 'Catégorie'), el('input', { name: 'categorie' })),
        el('div', {}, el('label', {}, 'Montant prévu'), el('input', { name: 'montant_prevu', type: 'number', required: true })),
        el('div', {}, el('label', {}, 'Exercice'), el('input', { name: 'exercice', value: new Date().getFullYear(), required: true })),
      ),
      el('div', { class: 'form-actions' }, el('button', { type: 'submit' }, 'Créer')),
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      await api('/budgets', {
        method: 'POST',
        body: JSON.stringify({
          cycle: Number(fd.get('cycle')),
          activite: fd.get('activite'),
          categorie: fd.get('categorie') || null,
          montant_prevu: Number(fd.get('montant_prevu')),
          exercice: fd.get('exercice'),
        }),
      });
      render();
    };
    main.appendChild(form);
  }

  main.appendChild(table(
    el('thead', {}, el('tr', {},
      el('th', {}, 'Cycle'), el('th', {}, 'Activité'),
      el('th', {}, 'Prévu'), el('th', {}, 'Réalisé'),
      el('th', {}, 'Statut'),
    )),
    el('tbody', {}, budgets.map(b => el('tr', {},
      el('td', {}, `Cycle ${b.cycle}`),
      el('td', {}, b.activite),
      el('td', {}, fmt(b.montant_prevu)),
      el('td', {}, fmt(b.realise)),
      el('td', {}, b.depassement
        ? el('span', { class: 'badge red' }, 'Dépassement')
        : el('span', { class: 'badge green' }, 'OK')),
    )))
  ));
}

// ============ COMMISSAIRES ============
async function renderCommissaires(main) {
  main.appendChild(el('h1', { class: 'page-title' }, 'Espace Commissaires'));
  const [anomalies, observations] = await Promise.all([
    api('/commissaires/anomalies'),
    api('/commissaires/observations'),
  ]);

  if (['commissaire_cycle1', 'commissaire_cycle2'].includes(state.user.role)) {
    const form = el('form', { class: 'section' },
      el('h3', {}, 'Nouvelle observation'),
      el('textarea', { name: 'contenu', rows: 3, required: true }),
      el('div', { class: 'form-actions' }, el('button', { type: 'submit' }, 'Publier')),
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      await api('/commissaires/observations', {
        method: 'POST',
        body: JSON.stringify({ contenu: fd.get('contenu') }),
      });
      render();
    };
    main.appendChild(form);

    const aform = el('form', { class: 'section' },
      el('h3', {}, 'Signaler une anomalie'),
      el('textarea', { name: 'description', rows: 2, required: true }),
      el('div', { class: 'form-actions' }, el('button', { type: 'submit', class: 'danger' }, 'Signaler')),
    );
    aform.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(aform);
      await api('/commissaires/anomalies', {
        method: 'POST',
        body: JSON.stringify({ description: fd.get('description') }),
      });
      render();
    };
    main.appendChild(aform);
  }

  main.appendChild(el('div', { class: 'section' },
    el('h3', {}, 'Anomalies'),
    table(
      el('thead', {}, el('tr', {},
        el('th', {}, 'Date'), el('th', {}, 'Description'),
        el('th', {}, 'Statut'), el('th', {}, 'Par'),
      )),
      el('tbody', {}, anomalies.map(a => el('tr', {},
        el('td', {}, a.cree_le.slice(0, 10)),
        el('td', {}, a.description),
        el('td', {}, a.statut),
        el('td', {}, a.signale_par_nom),
      )))
    )
  ));

  main.appendChild(el('div', { class: 'section' },
    el('h3', {}, 'Observations'),
    table(
      el('thead', {}, el('tr', {},
        el('th', {}, 'Date'), el('th', {}, 'Cycle'),
        el('th', {}, 'Contenu'), el('th', {}, 'Auteur'),
      )),
      el('tbody', {}, observations.map(o => el('tr', {},
        el('td', {}, o.cree_le.slice(0, 10)),
        el('td', {}, o.cycle ? `Cycle ${o.cycle}` : 'Global'),
        el('td', {}, o.contenu),
        el('td', {}, o.auteur),
      )))
    )
  ));
}

// ============ RAPPORTS ============
async function renderRapports(main) {
  main.appendChild(el('h1', { class: 'page-title' }, 'Rapports'));
  const types = [
    ['global', 'Rapport financier global'],
    ['recettes', 'Rapport des recettes'],
    ['depenses', 'Rapport des dépenses'],
  ];
  const section = el('div', { class: 'section' },
    el('h3', {}, 'Générer un rapport'),
    el('div', { class: 'form-row' },
      el('div', {}, el('label', {}, 'Type'), el('select', { id: 'r-type' },
        types.map(([v, l]) => el('option', { value: v }, l)))),
      el('div', {}, el('label', {}, 'Cycle'), el('select', { id: 'r-cycle' },
        el('option', { value: '' }, 'Global'),
        el('option', { value: '1' }, 'Cycle 1'),
        el('option', { value: '2' }, 'Cycle 2'))),
      el('div', {}, el('label', {}, 'Début'), el('input', { id: 'r-debut', type: 'date' })),
      el('div', {}, el('label', {}, 'Fin'), el('input', { id: 'r-fin', type: 'date' })),
    ),
    el('div', { class: 'form-actions' },
      el('button', { id: 'r-pdf' }, 'Télécharger PDF'),
      el('button', { id: 'r-xlsx', class: 'secondary' }, 'Télécharger Excel'),
    ),
  );
  section.querySelector('#r-pdf').onclick = () => download('pdf');
  section.querySelector('#r-xlsx').onclick = () => download('xlsx');
  function download(format) {
    const type = document.getElementById('r-type').value;
    const cycle = document.getElementById('r-cycle').value;
    const debut = document.getElementById('r-debut').value;
    const fin = document.getElementById('r-fin').value;
    const params = new URLSearchParams();
    if (cycle) params.set('cycle', cycle);
    if (debut) params.set('debut', debut);
    if (fin) params.set('fin', fin);
    window.open(`/api/rapports/${type}.${format}?${params}`, '_blank');
  }
  main.appendChild(section);
}

// ============ ADMIN ============
async function renderAdmin(main) {
  main.appendChild(el('h1', { class: 'page-title' }, 'Administration'));
  if (state.user.role !== 'admin') {
    main.appendChild(el('div', { class: 'card' }, 'Accès réservé à l\'administrateur.'));
    return;
  }
  const users = await api('/admin/utilisateurs');
  const journal = await api('/admin/journal');

  const form = el('form', { class: 'section' },
    el('h3', {}, 'Nouvel utilisateur'),
    el('div', { class: 'form-row' },
      el('div', {}, el('label', {}, 'Email'), el('input', { name: 'email', type: 'email', required: true })),
      el('div', {}, el('label', {}, 'Nom'), el('input', { name: 'nom', required: true })),
      el('div', {}, el('label', {}, 'Mot de passe'), el('input', { name: 'mot_de_passe', type: 'password', required: true, minlength: '8' })),
      el('div', {}, el('label', {}, 'Rôle'), el('select', { name: 'role' },
        ['admin', 'president', 'tresorier', 'commissaire_cycle1', 'commissaire_cycle2', 'secretaire']
          .map(r => el('option', { value: r }, r)))),
    ),
    el('div', { class: 'form-actions' }, el('button', { type: 'submit' }, 'Créer')),
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    await api('/admin/utilisateurs', {
      method: 'POST',
      body: JSON.stringify({
        email: fd.get('email'), nom: fd.get('nom'),
        mot_de_passe: fd.get('mot_de_passe'), role: fd.get('role'),
      }),
    });
    render();
  };
  main.appendChild(form);

  main.appendChild(el('div', { class: 'section' },
    el('h3', {}, 'Utilisateurs'),
    table(
      el('thead', {}, el('tr', {},
        el('th', {}, 'Nom'), el('th', {}, 'Email'),
        el('th', {}, 'Rôle'), el('th', {}, 'Actif'),
      )),
      el('tbody', {}, users.map(u => el('tr', {},
        el('td', {}, u.nom), el('td', {}, u.email),
        el('td', {}, u.role), el('td', {}, u.actif ? '✅' : '❌'),
      )))
    )
  ));

  main.appendChild(el('div', { class: 'section' },
    el('h3', {}, 'Journal d\'activité (500 dernières)'),
    table(
      el('thead', {}, el('tr', {},
        el('th', {}, 'Date'), el('th', {}, 'Utilisateur'),
        el('th', {}, 'Action'), el('th', {}, 'Entité'), el('th', {}, 'Détails'),
      )),
      el('tbody', {}, journal.map(j => el('tr', {},
        el('td', {}, j.cree_le.slice(0, 16).replace('T', ' ')),
        el('td', {}, j.utilisateur || '—'),
        el('td', {}, j.action),
        el('td', {}, j.entite || '—'),
        el('td', {}, j.details || '—'),
      )))
    )
  ));
}

init();