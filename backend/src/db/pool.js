import pg from 'pg';
import { config } from '../config.js';

const { Pool } = pg;

export const pool = new Pool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  max: 15,
  idleTimeoutMillis: 30000,
});

export async function waitForDatabase(retries = 20, delayMs = 1500) {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await pool.query('SELECT 1');
      console.log(`[DB] Terhubung ke PostgreSQL (${config.db.host}:${config.db.port}/${config.db.database})`);
      return;
    } catch (err) {
      console.log(`[DB] Menunggu PostgreSQL (${attempt}/${retries})... ${err.message}`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw new Error('Gagal terhubung ke PostgreSQL setelah beberapa percobaan.');
}
