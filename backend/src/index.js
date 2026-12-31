import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { waitForDatabase, pool } from './db/pool.js';
import { initDatabase } from './db/initDb.js';
import { initStorage } from './services/storage.js';

import authRoutes from './routes/auth.routes.js';
import queueRoutes from './routes/queue.routes.js';
import receptionRoutes from './routes/reception.routes.js';
import doctorRoutes from './routes/doctor.routes.js';
import labRoutes from './routes/lab.routes.js';
import radiologyRoutes from './routes/radiology.routes.js';
import pharmacyRoutes from './routes/pharmacy.routes.js';
import cashierRoutes from './routes/cashier.routes.js';
import adminRoutes from './routes/admin.routes.js';
import permissionsRoutes from './routes/permissions.routes.js';
import adminTablesRoutes from './routes/adminTables.routes.js';

const app = express();

app.use(cors({ origin: config.corsOrigin === '*' ? true : config.corsOrigin, credentials: true }));
app.use(express.json({ limit: '15mb' }));

// Health check for Docker Compose & LAN monitoring
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({ status: 'ok', service: 'simklinik-backend', timestamp: new Date().toISOString() });
  } catch (err) {
    return res.status(503).json({ status: 'error', message: err.message });
  }
});

// Mount REST API routes (specific prefixes first)
app.use('/api/auth', authRoutes);
app.use('/api/queue', queueRoutes);
app.use('/api/lab-orders', labRoutes);
app.use('/api/radiology-orders', radiologyRoutes);
app.use('/api/invoices', cashierRoutes);
app.use('/api/permissions', permissionsRoutes);
app.use('/api/admin/tables', adminTablesRoutes);
app.use('/api', receptionRoutes);
app.use('/api', doctorRoutes);
app.use('/api', pharmacyRoutes);
app.use('/api', adminRoutes);

app.use((_req, res) => {
  res.status(404).json({ message: 'Endpoint API tidak ditemukan.' });
});

async function start() {
  await waitForDatabase();
  await initDatabase();
  await initStorage();

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`[API] SIMKlinik Backend berjalan di http://0.0.0.0:${config.port}`);
  });
}

start().catch((err) => {
  console.error('[FATAL] Gagal menjalankan backend:', err);
  process.exit(1);
});
