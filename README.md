# FINTRACK

Cahier de comptes numérique pour une association à deux cycles. Montants en XAF.
L’application **enregistre** les transactions ; elle n’encaisse et ne transfère aucun argent.

## Fonctions

- Recettes et dépenses (espèces, MTN Money, Orange Money, virement)
- Trésorerie par moyen de paiement, contributeurs, tableau de bord
- Reçus avec lien public, téléchargeables en image ou PDF, contact masqué
- Rapports PDF et Excel filtrables
- Journal d’activité, sauvegarde et restauration

## Rôles

| Rôle | Droits |
|---|---|
| president | Tous les droits |
| tresorier, secretaire | Créent recettes et dépenses, consultent tout |
| commissaire | Lecture seule |

Le premier compte est `president`. Les inscriptions suivantes restent inactives jusqu’à leur activation.

## Stack

Node.js 22, Express, libSQL (SQLite ou Turso), pdf-lib, pdf.js, exceljs, zod, HTML/CSS/JS sans étape de build.

## Démarrage local

```bash
cp .env.example .env     # Windows : copy .env.example .env
npm install
npm run init-db
npm start                # http://localhost:3000
```

| Variable | Usage |
|---|---|
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Premier compte (8 caractères minimum), lus par `init-db` |
| `DB_PATH` | Base locale |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | Base Turso (laisser vide en local) |
| `NODE_ENV` | `production` en ligne |
| `PORT` | 3000 par défaut |

## Commandes

| Commande | Effet |
|---|---|
| `npm run init-db` | Crée ou met à jour la base |
| `npm run backup` | Exporte la base dans `sauvegardes/` |
| `npm run restore -- <fichier>` | Restaure dans une base vide |
| `npm run reset-password -- <email>` | Génère un mot de passe temporaire |

## Déploiement (Vercel et Turso)

1. Créer une base Turso de type libSQL, puis un token.
2. Renseigner les variables Turso dans `.env` local et lancer `npm run init-db`.
3. Importer le dépôt dans Vercel.
4. Définir `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` et `NODE_ENV=production`, puis déployer.

## Structure

```
server.js          point d’entrée
db/schema.sql      tables
scripts/           init, sauvegarde, restauration, mot de passe
src/routes/        API et reçus publics
src/pdf/           génération des PDF
src/templates/     modèles, logo et positions (*.config.js)
public/            interface
```

## Sécurité

- Mots de passe hachés (bcrypt), sessions en cookie `HttpOnly`, `SameSite=Lax`, `Secure` en production.
- Limitation des tentatives de connexion.
- Ne jamais versionner `.env`, les fichiers `*.db` ni `sauvegardes/`.
- Un lien de reçu est public : quiconque le possède voit le nom et le montant.
