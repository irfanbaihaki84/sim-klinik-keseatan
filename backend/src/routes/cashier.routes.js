import { Router } from 'express';
import { pool } from '../db/pool.js';
import { authenticateJwt, requirePermission, recordAudit } from '../middleware/auth.js';
import { buildInvoiceDetail } from '../services/billing.js';

const router = Router();
router.use(authenticateJwt);

router.get('/', requirePermission('invoices:read'), async (_req, res) => {
  try {
    const { rows: visits } = await pool.query(
      `SELECT v.*
       FROM visits v
       LEFT JOIN invoices i ON i.visit_id = v.id
       WHERE v.status = 'COMPLETED' OR i.id IS NOT NULL
       ORDER BY v.created_at DESC`
    );
    const list = await Promise.all(visits.map((v) => buildInvoiceDetail(v)));
    return res.json(list);
  } catch (err) {
    console.error('[GET /invoices]', err);
    return res.status(500).json({ message: 'Gagal memuat daftar tagihan.' });
  }
});

router.post('/:id/pay', requirePermission('invoices:update'), async (req, res) => {
  try {
    const targetId = req.params.id;
    const invRes = await pool.query(
      'SELECT * FROM invoices WHERE id = $1 OR visit_id = $2',
      [targetId, targetId.replace(/^inv-/, '')]
    );
    let inv = invRes.rows[0];
    const visitId = inv ? inv.visit_id : targetId.replace(/^inv-/, '');
    const vRes = await pool.query('SELECT * FROM visits WHERE id = $1', [visitId]);
    const visit = vRes.rows[0];
    if (!visit) return res.status(404).json({ message: 'Tagihan kunjungan tidak ditemukan.' });

    if (inv && inv.status === 'PAID') {
      return res.status(409).json({ message: 'Tagihan ini sudah lunas.' });
    }

    const detail = await buildInvoiceDetail(visit);
    const discount = Math.max(0, Math.min(detail.subtotal, Number(req.body?.discount) || 0));
    const finalTotal = Math.max(0, detail.subtotal - discount);
    const paymentMethod = req.body?.paymentMethod || 'TUNAI';
    const paidAmount = paymentMethod === 'TUNAI' ? Number(req.body?.paidAmount) || 0 : finalTotal;

    if (paymentMethod === 'TUNAI' && paidAmount < finalTotal) {
      return res.status(400).json({ message: 'Nominal uang tunai kurang dari total tagihan.' });
    }

    const changeAmount = Math.max(0, paidAmount - finalTotal);

    if (!inv) {
      const cntRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM invoices');
      const invNum = `INV-${new Date().getFullYear()}-${String(cntRes.rows[0].cnt + 1).padStart(4, '0')}`;
      const created = await pool.query(
        `INSERT INTO invoices (id, invoice_number, visit_id, patient_id, invoice_date, status, discount, payment_method, paid_amount, change_amount, cashier_name, paid_at)
         VALUES ($1, $2, $3, $4, $5, 'PAID', $6, $7, $8, $9, $10, NOW())
         RETURNING *`,
        [`inv-${Date.now()}`, invNum, visit.id, visit.patient_id, visit.visit_date, discount, paymentMethod, paidAmount, changeAmount, req.user.name]
      );
      inv = created.rows[0];
    } else {
      const updated = await pool.query(
        `UPDATE invoices
         SET status = 'PAID', discount = $1, payment_method = $2, paid_amount = $3, change_amount = $4, cashier_name = $5, paid_at = NOW()
         WHERE id = $6
         RETURNING *`,
        [discount, paymentMethod, paidAmount, changeAmount, req.user.name, inv.id]
      );
      inv = updated.rows[0];
    }

    await recordAudit(
      req.user,
      'PAY_INVOICE',
      `Pembayaran ${inv.invoice_number} (${paymentMethod}) Rp ${finalTotal.toLocaleString('id-ID')}`
    );

    const refreshed = await buildInvoiceDetail(visit);
    return res.json(refreshed);
  } catch (err) {
    console.error('[POST /invoices/:id/pay]', err);
    return res.status(500).json({ message: 'Gagal memproses pembayaran.' });
  }
});

export default router;
