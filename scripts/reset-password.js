import { get } from '../src/db.js';
import { reinitialiser } from '../src/reinitialiser.js';
import { journaliser } from '../src/journal.js';
const email = process.argv[2]?.trim().toLowerCase();
const u = email && await get('SELECT id FROM utilisateurs WHERE email=?', [email]);
if (!u) throw new Error('Usage : npm run reset-password -- email@exemple.com (compte existant)');
console.log('Mot de passe temporaire :', await reinitialiser(u.id));
await journaliser(null, 'reinitialisation_secours', 'utilisateur', u.id);
