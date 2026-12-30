import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db/pool.js';
import { authenticateJwt, requirePermission, recordAudit } from '../middleware/auth.js';
import { buildInvoiceDetail } from '../services/billing.js';

const router = Router();
router.use(authenticateJwt);

// Readable by all authenticated staff for dropdowns/catalogs
router.get('/master/all', requirePermission('master:read'), async (_req, res) => {
  try {
    const [usersRes, polisRes, procRes, medRes, labRes, radRes] = await Promise.all([
      pool.query('SELECT id, username, name, role, poli_id, active FROM users ORDER BY created_at ASC'),
      pool.query('SELECT * FROM polis ORDER BY code ASC'),
      pool.query('SELECT * FROM procedures ORDER BY code ASC'),
      pool.query('SELECT * FROM medicines ORDER BY code ASC'),
      pool.query('SELECT * FROM lab_catalog ORDER BY code ASC'),
      pool.query('SELECT * FROM radiology_catalog ORDER BY code ASC'),
    ]);

    return res.json({
      users: usersRes.rows.map((u) => ({
        id: u.id,
        username: u.username,
        name: u.name,
        role: u.role,
        poliId: u.poli_id,
        active: u.active,
      })),
      polis: polisRes.rows.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        consultationFee: p.consultation_fee,
        active: p.active,
      })),
      procedures: procRes.rows.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        poliId: p.poli_id,
        price: p.price,
        active: p.active,
      })),
      medicines: medRes.rows.map((m) => ({
        id: m.id,
        code: m.code,
        name: m.name,
        unit: m.unit,
        stock: m.stock,
        minStock: m.min_stock,
        price: m.price,
        active: m.active,
      })),
      labCatalog: labRes.rows.map((l) => ({
        id: l.id,
        code: l.code,
        name: l.name,
        unit: l.unit,
        refMin: Number(l.ref_min),
        refMax: Number(l.ref_max),
        price: l.price,
        active: l.active,
      })),
      radiologyCatalog: radRes.rows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        price: r.price,
        active: r.active,
      })),
    });
  } catch (err) {
    console.error('[GET /master/all]', err);
    return res.status(500).json({ message: 'Gagal memuat master data.' });
  }
});

// Admin-only Master Data CRUD
router.post('/master/:entity', requirePermission('master:create'), async (req, res) => {
  try {
    const { entity } = req.params;
    const b = req.body || {};
    const id = `${entity}-${Date.now()}`;

    if (entity === 'users') {
      const hash = await bcrypt.hash(b.password || 'password123', 10);
      const { rows } = await pool.query(
        `INSERT INTO users (id, username, password_hash, name, role, poli_id, active)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE)
         RETURNING id, username, name, role, poli_id, active`,
        [id, String(b.username).trim(), hash, String(b.name).trim(), b.role, b.poliId || null]
      );
      await recordAudit(req.user, 'CREATE_USER', `Menambah user ${rows[0].username} (${rows[0].role})`);
      return res.status(201).json(rows[0]);
    }

    if (entity === 'polis') {
      await pool.query(
        'INSERT INTO polis (id, code, name, consultation_fee, active) VALUES ($1, $2, $3, $4, TRUE)',
        [id, b.code, b.name, Number(b.consultationFee) || 75000]
      );
    } else if (entity === 'procedures') {
      await pool.query(
        'INSERT INTO procedures (id, code, name, poli_id, price, active) VALUES ($1, $2, $3, $4, $5, TRUE)',
        [id, b.code, b.name, b.poliId || 'poli-umum', Number(b.price) || 0]
      );
    } else if (entity === 'medicines') {
      await pool.query(
        'INSERT INTO medicines (id, code, name, unit, stock, min_stock, price, active) VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)',
        [id, b.code, b.name, b.unit || 'Strip', Number(b.stock) || 0, Number(b.minStock) || 10, Number(b.price) || 0]
      );
    } else if (entity === 'labCatalog') {
      await pool.query(
        'INSERT INTO lab_catalog (id, code, name, unit, ref_min, ref_max, price, active) VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)',
        [id, b.code, b.name, b.unit || 'mg/dL', Number(b.refMin) || 0, Number(b.refMax) || 100, Number(b.price) || 0]
      );
    } else {
      return res.status(400).json({ message: 'Entitas master data tidak dikenali.' });
    }

    await recordAudit(req.user, `CREATE_${entity.toUpperCase()}`, `Menambah master data: ${b.name}`);
    return res.status(201).json({ id, ...b, active: true });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ message: 'Data duplikat (username/kode sudah digunakan).' });
    }
    console.error('[POST /master/:entity]', err);
    return res.status(500).json({ message: 'Gagal menambah data master.' });
  }
});

const ENTITY_TABLE_MAP = {
  users: 'users',
  polis: 'polis',
  procedures: 'procedures',
  medicines: 'medicines',
  labCatalog: 'lab_catalog',
};

router.patch('/master/:entity/:id', requirePermission('master:update'), async (req, res) => {
  try {
    const table = ENTITY_TABLE_MAP[req.params.entity];
    if (!table) return res.status(400).json({ message: 'Entitas tidak valid.' });
    const active = Boolean(req.body?.active);
    await pool.query(`UPDATE ${table} SET active = $1 WHERE id = $2`, [active, req.params.id]);
    await recordAudit(
      req.user,
      `TOGGLE_${req.params.entity.toUpperCase()}`,
      `Mengubah status ${req.params.id} menjadi ${active ? 'AKTIF' : 'NONAKTIF'}`
    );
    return res.json({ id: req.params.id, active });
  } catch (err) {
    console.error('[PATCH /master/:entity/:id]', err);
    return res.status(500).json({ message: 'Gagal memperbarui status data.' });
  }
});

router.post('/master/users/:id/reset-password', requirePermission('master:update'), async (req, res) => {
  try {
    const newPassword = req.body?.newPassword || 'password123';
    const hash = await bcrypt.hash(newPassword, 10);
    const { rows } = await pool.query(
      'UPDATE users SET password_hash = $1 WHERE id = $2 RETURNING username',
      [hash, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ message: 'Pengguna tidak ditemukan.' });
    await recordAudit(req.user, 'RESET_PASSWORD', `Mereset password user ${rows[0].username}`);
    return res.json({ message: `Password untuk ${rows[0].username} berhasil direset.` });
  } catch (err) {
    console.error('[POST /master/users/:id/reset-password]', err);
    return res.status(500).json({ message: 'Gagal mereset password.' });
  }
});

router.get('/admin/reports', requirePermission('reports:read'), async (req, res) => {
  try {
    const from = req.query.from || null;
    const to = req.query.to || null;

    const [visitsRes, lowStockRes, auditRes] = await Promise.all([
      pool.query(
        `SELECT * FROM visits
         WHERE ($1::text IS NULL OR visit_date >= $1)
           AND ($2::text IS NULL OR visit_date <= $2)
         ORDER BY created_at DESC`,
        [from, to]
      ),
      pool.query('SELECT COUNT(*)::int AS cnt FROM medicines WHERE stock <= min_stock AND active = TRUE'),
      pool.query('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 50'),
    ]);

    const visits = visitsRes.rows;
    const billable = visits.filter((v) => v.status === 'COMPLETED');
    const transactions = await Promise.all(billable.map((v) => buildInvoiceDetail(v)));
    const paid = transactions.filter((t) => t.status === 'PAID');

    return res.json({
      kpis: {
        totalVisits: visits.length,
        completedVisits: billable.length,
        totalRevenue: paid.reduce((s, t) => s + t.total, 0),
        pendingRevenue: transactions
          .filter((t) => t.status === 'UNPAID')
          .reduce((s, t) => s + t.total, 0),
        paidCount: paid.length,
        lowStockCount: lowStockRes.rows[0].cnt,
      },
      transactions,
      auditLogs: auditRes.rows,
    });
  } catch (err) {
    console.error('[GET /admin/reports]', err);
    return res.status(500).json({ message: 'Gagal memuat laporan harian.' });
  }
});

export default router;
