import { Router } from 'express';
import { pool } from '../db/pool.js';
import { authenticateJwt, requireRoles, recordAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticateJwt);

router.get('/', requireRoles('LAB_STAFF', 'DOCTOR_GENERAL', 'DOCTOR_DENTAL'), async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT lo.*, p.rm_number, p.name AS p_name, p.gender, p.birth_date, p.allergies
       FROM lab_orders lo
       JOIN patients p ON p.id = lo.patient_id
       ORDER BY lo.created_at DESC`
    );

    // RBAC: Lab Staff only sees lab orders + patient summary/allergies (never full SOAP)
    const list = rows.map((r) => ({
      id: r.id,
      orderNumber: r.order_number,
      visitId: r.visit_id,
      patientId: r.patient_id,
      doctorName: r.doctor_name,
      status: r.status,
      notes: r.notes,
      items: r.items || [],
      validatedBy: r.validated_by,
      validatedAt: r.validated_at,
      createdAt: r.created_at,
      patientSummary: {
        rmNumber: r.rm_number,
        name: r.p_name,
        gender: r.gender,
        birthDate: r.birth_date,
        allergies: r.allergies || [],
      },
    }));
    return res.json(list);
  } catch (err) {
    console.error('[GET /lab-orders]', err);
    return res.status(500).json({ message: 'Gagal memuat order laboratorium.' });
  }
});

router.post('/', requireRoles('DOCTOR_GENERAL', 'DOCTOR_DENTAL'), async (req, res) => {
  try {
    const { visitId, catalogIds = [], notes = '' } = req.body || {};
    const vRes = await pool.query('SELECT * FROM visits WHERE id = $1', [visitId]);
    const visit = vRes.rows[0];
    if (!visit) return res.status(404).json({ message: 'Kunjungan tidak ditemukan.' });

    const catRes = await pool.query('SELECT * FROM lab_catalog WHERE id = ANY($1::text[])', [catalogIds]);
    if (catRes.rows.length === 0) {
      return res.status(400).json({ message: 'Pilih minimal 1 parameter pemeriksaan lab.' });
    }

    const items = catRes.rows.map((c) => ({
      catalogId: c.id,
      name: c.name,
      unit: c.unit,
      refMin: Number(c.ref_min),
      refMax: Number(c.ref_max),
      price: c.price,
      value: '',
      flag: '',
    }));

    const cntRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM lab_orders');
    const orderNumber = `LAB-${new Date().getFullYear()}-${String(cntRes.rows[0].cnt + 1).padStart(3, '0')}`;
    const id = `lo-${Date.now()}`;

    await pool.query(
      `INSERT INTO lab_orders (id, order_number, visit_id, patient_id, doctor_name, status, notes, items)
       VALUES ($1, $2, $3, $4, $5, 'PENDING', $6, $7::jsonb)`,
      [id, orderNumber, visit.id, visit.patient_id, req.user.name, notes, JSON.stringify(items)]
    );

    await recordAudit(req.user, 'CREATE_LAB_ORDER', `Order ${orderNumber} (${items.length} parameter)`);
    return res.status(201).json({ id, orderNumber, status: 'PENDING', items });
  } catch (err) {
    console.error('[POST /lab-orders]', err);
    return res.status(500).json({ message: 'Gagal mengirim order lab.' });
  }
});

router.put('/:id/results', requireRoles('LAB_STAFF'), async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM lab_orders WHERE id = $1', [req.params.id]);
    const order = rows[0];
    if (!order) return res.status(404).json({ message: 'Order lab tidak ditemukan.' });
    if (order.status === 'VALIDATED') {
      return res.status(409).json({ message: 'Hasil lab sudah divalidasi dan terkunci permanen.' });
    }

    const incoming = req.body?.items || [];
    const updatedItems = (order.items || []).map((item) => {
      const found = incoming.find((u) => u.catalogId === item.catalogId);
      const rawVal = found ? String(found.value ?? '').trim() : item.value;
      const numeric = parseFloat(rawVal);
      let flag = '';
      if (!Number.isNaN(numeric)) {
        if (numeric < Number(item.refMin)) flag = 'LOW';
        else if (numeric > Number(item.refMax)) flag = 'HIGH';
        else flag = 'NORMAL';
      }
      return { ...item, value: rawVal, flag };
    });

    const shouldValidate = Boolean(req.body?.validate);
    if (shouldValidate && updatedItems.some((i) => !i.value)) {
      return res.status(400).json({ message: 'Semua nilai parameter harus diisi sebelum validasi.' });
    }

    const nextStatus = shouldValidate ? 'VALIDATED' : 'IN_PROGRESS';
    await pool.query(
      `UPDATE lab_orders
       SET items = $1::jsonb, status = $2,
           validated_by = CASE WHEN $3 THEN $4 ELSE validated_by END,
           validated_at = CASE WHEN $3 THEN NOW() ELSE validated_at END
       WHERE id = $5`,
      [JSON.stringify(updatedItems), nextStatus, shouldValidate, req.user.name, order.id]
    );

    if (shouldValidate) {
      await recordAudit(req.user, 'VALIDATE_LAB', `Memvalidasi hasil ${order.order_number}`);
    }

    return res.json({ id: order.id, orderNumber: order.order_number, status: nextStatus, items: updatedItems });
  } catch (err) {
    console.error('[PUT /lab-orders/:id/results]', err);
    return res.status(500).json({ message: 'Gagal menyimpan hasil lab.' });
  }
});

export default router;
