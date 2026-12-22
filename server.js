import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth, denyWriteForCommissaires } from './src/permissions.js';
import authRoutes from './src/routes/auth.routes.js';
import membresRoutes from './src/routes/membres.routes.js';
import cotisationsRoutes from './src/routes/cotisations.routes.js';
import operationsRoutes from './src/routes/operations.routes.js';
import tresorerieRoutes from './src/routes/tresorerie.routes.js';
import budgetsRoutes from './src/routes/budgets.routes.js';
import commissairesRoutes from './src/routes/commissaires.routes.js';
import rapportsRoutes from './src/routes/rapports.routes.js';
import adminRoutes from './src/routes/admin.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set('trust proxy', 1);
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
app.set('trust proxy', 1);
app.use('/api/auth', authRoutes());

const api = express.Router();
api.use(requireAuth());
api.use(denyWriteForCommissaires);
api.use('/membres', membresRoutes());
api.use('/cotisations', cotisationsRoutes());
api.use('/operations', operationsRoutes());
api.use('/tresorerie', tresorerieRoutes());
api.use('/budgets', budgetsRoutes());
api.use('/commissaires', commissairesRoutes());
api.use('/rapports', rapportsRoutes());
api.use('/admin', adminRoutes());

app.use('/api', api);

/*const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`FINTRACK sur http://localhost:${PORT}`);
});*/
const PORT = process.env.PORT || 3000;

if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => {
    console.log(` FINTRACK sur http://localhost:${PORT}`);
  });
}

export default app;
