
# FINTRACK

Application web de gestion financière et de contrôle d'une association organisée en deux cycles.

## Présentation

FINTRACK permet de gérer et contrôler l'ensemble des finances d'une association :

- Gestion des membres et des cotisations (paiements partiels, reçus)
- Recettes et dépenses avec circuit de validation présidentiel
- Trésorerie multi-comptes (Caisse, MTN Mobile Money, Orange Money) avec rapprochements
- Budgets par cycle et par activité, suivi prévisions/réalisations
- Espace dédié aux Commissaires aux comptes (lecture seule, anomalies, observations)
- Rapports PDF et Excel filtrables par période et par cycle
- Journal d'activité et administration des utilisateurs

L'application est destinée exclusivement aux membres autorisés du bureau.

## Rôles

| Rôle | Droits principaux |
|---|---|
| Administrateur | Gestion des utilisateurs, journal d'activité. Ne peut pas approuver de dépense. |
| Président | Seul autorisé à approuver ou rejeter les dépenses. |
| Trésorier | Crée les dépenses, effectue les paiements, gère la trésorerie et les rapprochements. |
| Commissaire Cycle 1 | Lecture seule sur le cycle 1, signale anomalies, rédige observations. |
| Commissaire Cycle 2 | Lecture seule sur le cycle 2, signale anomalies, rédige observations. |
| Secrétaire général | Gestion des membres et des cotisations. |

Le **premier compte créé** via la page d'inscription devient automatiquement administrateur.

## Stack technique

- **Backend** : Node.js + Express
- **Base de données** : SQLite local (`tursodb`) ou Turso Cloud (libSQL)
- **Authentification** : sessions cookie + bcrypt
- **Validation** : Zod
- **Rapports** : PDFKit (PDF), ExcelJS (Excel)
- **Frontend** : HTML/CSS/JS vanilla, responsive

## Prérequis

- Node.js 18+ (20 LTS recommandé)
- npm 9+
- Turso CLI (uniquement pour le déploiement cloud)

## Installation locale

```bash
# 1. Cloner le dépôt
git clone https://github.com/ruiz00/FINTRACK.git
cd FINTRACK

# 2. Installer les dépendances
npm install

# 3. Configurer l'environnement
cp .env.example .env
# Éditer .env (voir section Configuration)

# 4. Initialiser la base de données
npm run init-db

# 5. Démarrer le serveur
npm start
```

Ouvrir `http://localhost:3000/login.html`.

## Configuration

### Mode local (développement)

```env
DB_PATH=./db/fintrack.db
PORT=3000
ADMIN_EMAIL=admin@fintrack.local
ADMIN_PASSWORD=ChangeMe123!
```

Les données sont stockées dans `db/fintrack.db`. Aucune connexion réseau nécessaire.

### Mode cloud (production)

```env
TURSO_DATABASE_URL=libsql://fintrack-prod-xxx.turso.io
TURSO_AUTH_TOKEN=eyJhbGci...
PORT=3000
ADMIN_EMAIL=admin@votre-association.org
ADMIN_PASSWORD=MotDePasseFort!
```

Le code détecte automatiquement le mode : si `TURSO_DATABASE_URL` est défini, il utilise Turso Cloud ; sinon, il utilise le fichier local.

## Scripts npm

| Commande | Effet |
|---|---|
| `npm start` | Démarre le serveur |
| `npm run init-db` | Crée les tables, l'admin et les comptes de trésorerie (idempotent) |
| `npm run db:shell` | Ouvre le shell SQL sur `db/fintrack.db` (mode local) |

## Structure du projet

```
fintrack/
├── server.js                 # Point d'entrée Express
├── db/
│   ├── schema.sql            # Schéma de la base
│   └── fintrack.db           # Base locale (générée)
├── scripts/
│   └── init-db.js            # Initialisation de la base
├── src/
│   ├── db.js                 # Client libSQL (local ou cloud)
│   ├── auth.js               # Login, sessions
│   ├── journal.js            # Journal d'activité
│   ├── permissions.js        # Middlewares de rôles
│   └── routes/               # Routes API par module
│       ├── auth.routes.js
│       ├── membres.routes.js
│       ├── cotisations.routes.js
│       ├── operations.routes.js
│       ├── tresorerie.routes.js
│       ├── budgets.routes.js
│       ├── commissaires.routes.js
│       ├── rapports.routes.js
│       └── admin.routes.js
└── public/
    ├── login.html
    ├── register.html
    ├── index.html
    ├── app.js
    └── styles.css
```

## Circuit de validation des dépenses

```
Trésorier                Président              Trésorier
   │                        │                       │
   ├─ créer (brouillon) ───►│                       │
   ├─ soumettre ───────────►│ (en_attente)          │
   │                        ├─ approuve ───────────►│ (approuve)
   │                        ├─ rejette ────────────►│ (rejete) — figé
   │                                                ├─ paie ───► (paye)
```

Règles garanties côté serveur :

- Seul le trésorier crée et soumet une dépense.
- Seul le président approuve ou rejette.
- Seul le trésorier paie une dépense **approuvée**.
- Une dépense **rejetée** ne peut jamais être payée.
- Toutes les transitions sont journalisées.

## Règles financières

- Montants en franc CFA (XAF), stockés en entiers.
- Référence unique par opération (`REC-2025-0001`, `DEP-2025-0001`, `TRF-2025-0001`).
- Aucune suppression définitive : les opérations sont annulées via `annule = 1`.
- Les transferts entre comptes sont enregistrés comme `type = 'transfert'`, jamais comptés comme recettes ou dépenses.
- Soldes distingués : théorique (calculé), physique (déclaré), rapproché (dernier rapprochement).
- Opérations financières critiques exécutées en transactions batch.

## Déploiement (Render + Turso)

### 1. Créer la base Turso

```bash
npm install -g turso
turso auth login
turso db create fintrack-prod
turso db show fintrack-prod --url
turso db tokens create fintrack-prod
```

### 2. Pousser sur GitHub

```bash
git add .
git commit -m "FINTRACK prêt pour le déploiement"
git push origin main
```

### 3. Créer le Web Service sur Render

- **Runtime** : Node
- **Build Command** : `npm install`
- **Start Command** : `npm run init-db && npm start`
- **Région** : Singapore (ou la plus proche)

### 4. Variables d'environnement Render

| Clé | Valeur |
|---|---|
| `TURSO_DATABASE_URL` | `libsql://fintrack-prod-xxx.turso.io` |
| `TURSO_AUTH_TOKEN` | Token Turso |
| `ADMIN_EMAIL` | Email de l'admin |
| `ADMIN_PASSWORD` | Mot de passe fort (8 caractères min.) |
| `NODE_ENV` | `production` |

Ne pas définir `PORT` : Render l'injecte automatiquement.

### 5. Vérifier

```bash
curl https://fintrack-xxxx.onrender.com/api/auth/me
# 401 = service actif
```

### 6. Maintien en vie (recommandé)

Le plan gratuit Render endort le service après 15 minutes d'inactivité. Configurer une tâche cron sur [cron-job.org](https://cron-job.org) appelant `https://fintrack-xxxx.onrender.com/api/auth/me` toutes les 10 minutes.

## Sécurité

- Mots de passe hashés avec bcrypt (cost 10).
- Sessions cookie `HttpOnly`, `SameSite=Strict`, expiration après 30 minutes d'inactivité.
- Permissions vérifiées côté serveur dans chaque route.
- Commissaires en lecture seule : toute méthode non-GET est refusée.
- L'administrateur ne peut pas contourner le circuit de validation financière.
- Aucune donnée sensible dans le dépôt (`.env` et `*.db` dans `.gitignore`).

## Fonctionnalités reportées

Non incluses dans cette version mais l'architecture permet de les ajouter :

- Gestion détaillée du matériel et inventaire avec QR codes
- Application mobile native
- Portail public des membres
- Envoi automatique de SMS
- Intégration automatique des API Mobile Money
- Gestion des partenariats et financements
- Détection d'anomalies par intelligence artificielle

## Licence

Projet interne d'association. Tous droits réservés.
```

---

Ce README couvre tout ce dont un nouveau développeur ou un membre du bureau a besoin pour comprendre, installer, configurer et déployer l'application. Placez-le à la racine du projet sous le nom `README.md`.
