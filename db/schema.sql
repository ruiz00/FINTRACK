CREATE TABLE IF NOT EXISTS utilisateurs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  nom TEXT NOT NULL,
  mot_de_passe TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN (
    'admin','president','tresorier',
    'commissaire_cycle1','commissaire_cycle2','secretaire'
  )),
  actif INTEGER NOT NULL DEFAULT 1,
  cree_le TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  utilisateur_id INTEGER NOT NULL,
  expire_le TEXT NOT NULL,
  cree_le TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS membres (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nom TEXT NOT NULL,
  prenom TEXT NOT NULL,
  telephone TEXT,
  cycle INTEGER NOT NULL CHECK(cycle IN (1,2)),
  actif INTEGER NOT NULL DEFAULT 1,
  cree_le TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS campagnes_cotisation (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  libelle TEXT NOT NULL,
  cycle INTEGER NOT NULL CHECK(cycle IN (1,2)),
  montant_attendu INTEGER NOT NULL,
  date_debut TEXT NOT NULL,
  date_fin TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cotisations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  membre_id INTEGER NOT NULL,
  campagne_id INTEGER NOT NULL,
  montant_paye INTEGER NOT NULL DEFAULT 0,
  statut TEXT NOT NULL DEFAULT 'non_paye'
    CHECK(statut IN ('non_paye','partiel','paye')),
  maj_le TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(membre_id, campagne_id)
);

CREATE TABLE IF NOT EXISTS paiements_cotisation (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cotisation_id INTEGER NOT NULL,
  montant INTEGER NOT NULL,
  date_paiement TEXT NOT NULL,
  mode TEXT NOT NULL,
  reference TEXT,
  enregistre_par INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS comptes_tresorerie (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nom TEXT NOT NULL,
  cycle INTEGER CHECK(cycle IN (1,2)),
  type TEXT NOT NULL CHECK(type IN ('caisse','momo','orange'))
);

CREATE TABLE IF NOT EXISTS operations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('recette','depense','transfert')),
  libelle TEXT NOT NULL,
  categorie TEXT,
  montant INTEGER NOT NULL CHECK(montant > 0),
  cycle INTEGER NOT NULL CHECK(cycle IN (1,2)),
  compte_id INTEGER NOT NULL,
  compte_dest_id INTEGER,
  date_op TEXT NOT NULL,
  mode_paiement TEXT,
  statut TEXT NOT NULL DEFAULT 'valide'
    CHECK(statut IN ('brouillon','en_attente','approuve','rejete','paye','valide')),
  cree_par INTEGER NOT NULL,
  approuve_par INTEGER,
  date_approbation TEXT,
  motif_rejet TEXT,
  annule INTEGER NOT NULL DEFAULT 0,
  cree_le TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cycle INTEGER NOT NULL CHECK(cycle IN (1,2)),
  activite TEXT NOT NULL,
  categorie TEXT,
  montant_prevu INTEGER NOT NULL,
  exercice TEXT NOT NULL,
  cree_par INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rapprochements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  compte_id INTEGER NOT NULL,
  date_rapprochement TEXT NOT NULL,
  solde_theorique INTEGER NOT NULL,
  solde_physique INTEGER NOT NULL,
  ecart INTEGER NOT NULL,
  observation TEXT,
  fait_par INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS anomalies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  operation_id INTEGER,
  signale_par INTEGER NOT NULL,
  description TEXT NOT NULL,
  statut TEXT NOT NULL DEFAULT 'ouverte'
    CHECK(statut IN ('ouverte','en_cours','resolue')),
  cree_le TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS observations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  commissaire_id INTEGER NOT NULL,
  cycle INTEGER CHECK(cycle IN (1,2)),
  contenu TEXT NOT NULL,
  cree_le TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS journal_activite (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  utilisateur_id INTEGER,
  action TEXT NOT NULL,
  entite TEXT,
  entite_id INTEGER,
  details TEXT,
  cree_le TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ops_cycle ON operations(cycle);
CREATE INDEX IF NOT EXISTS idx_ops_statut ON operations(statut);
CREATE INDEX IF NOT EXISTS idx_cotis_membre ON cotisations(membre_id);