import { Router } from 'express';
import { pool } from '../db/pool.js';
import {
  authenticateJwt,
  requirePermission,
  recordAudit,
} from '../middleware/auth.js';
import { mapPatientRow } from '../services/billing.js';

const router = Router();
router.use(authenticateJwt);

function isPoliAllowedForUser(user, visitPoliId) {
  if (user.role === 'DOCTOR_GENERAL' && visitPoliId !== 'poli-umum') return false;
  if (user.role === 'DOCTOR_DENTAL' && visitPoliId !== 'poli-gigi') return false;
  return true;
}

router.get('/visits/:id', requirePermission('soap:read'), async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT v.*, po.name AS poli_name
       FROM visits v JOIN polis po ON po.id = v.poli_id
       WHERE v.id = $1`,
      [req.params.id]
    );
    const v = rows[0];
    if (!v) return res.status(404).json({ message: 'Kunjungan tidak ditemukan.' });

    if (!isPoliAllowedForUser(req.user, v.poli_id)) {
      await recordAudit(req.user, 'ACCESS_DENIED', `Poli scope ditolak pada kunjungan ${v.queue_number}`);
      return res.status(403).json({ message: 'Anda hanya dapat mengakses kunjungan sesuai poli Anda.' });
    }

    const [patRes, labRes, radRes, rxRes] = await Promise.all([
      pool.query('SELECT * FROM patients WHERE id = $1', [v.patient_id]),
      pool.query('SELECT * FROM lab_orders WHERE visit_id = $1 ORDER BY created_at DESC', [v.id]),
      pool.query('SELECT * FROM radiology_orders WHERE visit_id = $1 ORDER BY created_at DESC', [v.id]),
      pool.query('SELECT * FROM prescriptions WHERE visit_id = $1 ORDER BY created_at DESC', [v.id]),
    ]);

    return res.json({
      id: v.id,
      queueNumber: v.queue_number,
      date: v.visit_date,
      patientId: v.patient_id,
      poliId: v.poli_id,
      poliName: v.poli_name,
      doctorId: v.doctor_id,
      status: v.status,
      complaint: v.complaint,
      soap: v.soap || {},
      odontogram: v.odontogram || {},
      selectedProcedures: v.selected_procedures || [],
      patient: mapPatientRow(patRes.rows[0]),
      labOrders: labRes.rows.map((lo) => ({
        id: lo.id,
        orderNumber: lo.order_number,
        status: lo.status,
        notes: lo.notes,
        items: lo.items || [],
        validatedBy: lo.validated_by,
        validatedAt: lo.validated_at,
      })),
      radiologyOrders: radRes.rows.map((ro) => ({
        id: ro.id,
        orderNumber: ro.order_number,
        examName: ro.exam_name,
        status: ro.status,
        clinicalNote: ro.clinical_note,
        expertise: ro.expertise,
        imageUrl: ro.minio_object_key ? `/api/radiology-orders/${ro.id}/image` : '',
      })),
      prescriptions: rxRes.rows.map((rx) => ({
        id: rx.id,
        rxNumber: rx.rx_number,
        status: rx.status,
        items: rx.items || [],
        pharmacistNote: rx.pharmacist_note,
      })),
    });
  } catch (err) {
    console.error('[GET /visits/:id]', err);
    return res.status(500).json({ message: 'Gagal memuat detail pemeriksaan.' });
  }
});

router.put('/visits/:id', requirePermission('soap:update'), async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM visits WHERE id = $1', [req.params.id]);
    const existing = rows[0];
    if (!existing) return res.status(404).json({ message: 'Kunjungan tidak ditemukan.' });

    if (!isPoliAllowedForUser(req.user, existing.poli_id)) {
      await recordAudit(req.user, 'ACCESS_DENIED', `Poli scope ditolak saat update SOAP ${existing.queue_number}`);
      return res.status(403).json({ message: 'Anda tidak berwenang mengubah catatan medis poli lain.' });
    }

    // State-Locking Rule: Completed or Cancelled visits cannot be modified
    if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
      return res.status(409).json({
        message: 'Rekam medis kunjungan yang sudah COMPLETED/CANCELLED terkunci permanen.',
      });
    }

    const nextSoap = req.body.soap ? { ...(existing.soap || {}), ...req.body.soap } : existing.soap;
    const nextOdontogram = req.body.odontogram ?? existing.odontogram;
    const nextProcs = Array.isArray(req.body.selectedProcedures)
      ? req.body.selectedProcedures
      : existing.selected_procedures;
    const nextStatus = req.body.status || existing.status;

    await pool.query(
      `UPDATE visits
       SET soap = $1::jsonb, odontogram = $2::jsonb, selected_procedures = $3::jsonb, status = $4
       WHERE id = $5`,
      [
        JSON.stringify(nextSoap || {}),
        JSON.stringify(nextOdontogram || {}),
        JSON.stringify(nextProcs || []),
        nextStatus,
        existing.id,
      ]
    );

    if (nextStatus === 'COMPLETED') {
      const invExists = await pool.query('SELECT id FROM invoices WHERE visit_id = $1', [existing.id]);
      if (invExists.rows.length === 0) {
        const cntRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM invoices');
        const invNum = `INV-${new Date().getFullYear()}-${String(cntRes.rows[0].cnt + 1).padStart(4, '0')}`;
        await pool.query(
          `INSERT INTO invoices (id, invoice_number, visit_id, patient_id, invoice_date, status)
           VALUES ($1, $2, $3, $4, $5, 'UNPAID')`,
          [`inv-${Date.now()}`, invNum, existing.id, existing.patient_id, existing.visit_date]
        );
      }
      await recordAudit(
        req.user,
        'COMPLETE_EXAM',
        `Selesai pemeriksaan ${existing.queue_number} (${nextSoap?.icd10Code || 'tanpa ICD-10'})`
      );
    }

    return res.json({ id: existing.id, status: nextStatus });
  } catch (err) {
    console.error('[PUT /visits/:id]', err);
    return res.status(500).json({ message: 'Gagal menyimpan pemeriksaan.' });
  }
});

export default router;
