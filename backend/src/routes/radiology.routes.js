import { Router } from 'express';
import { pool } from '../db/pool.js';
import { authenticateJwt, requireRoles, recordAudit } from '../middleware/auth.js';
import { uploadRadiologyDataUrl, getRadiologyObjectStream } from '../services/storage.js';

const router = Router();

// Image stream endpoint (works cleanly for <img> tags inside LAN / Nginx reverse proxy)
router.get('/:id/image', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT minio_object_key, file_type FROM radiology_orders WHERE id = $1',
      [req.params.id]
    );
    const order = rows[0];
    if (!order || !order.minio_object_key) {
      return res.status(404).json({ message: 'Citra tidak ditemukan.' });
    }
    const stream = await getRadiologyObjectStream(order.minio_object_key);
    if (!stream) {
      return res.status(404).json({ message: 'File citra tidak ditemukan di penyimpanan.' });
    }
    res.setHeader('Content-Type', order.file_type || 'image/png');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return stream.pipe(res);
  } catch (err) {
    console.error('[GET /radiology-orders/:id/image]', err);
    return res.status(500).json({ message: 'Gagal memuat citra radiologi.' });
  }
});

router.use(authenticateJwt);

router.get('/', requireRoles('RADIOLOGY_STAFF', 'DOCTOR_GENERAL', 'DOCTOR_DENTAL'), async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ro.*, p.rm_number, p.name AS p_name, p.gender, p.birth_date, p.allergies
       FROM radiology_orders ro
       JOIN patients p ON p.id = ro.patient_id
       ORDER BY ro.created_at DESC`
    );

    const list = rows.map((r) => ({
      id: r.id,
      orderNumber: r.order_number,
      visitId: r.visit_id,
      patientId: r.patient_id,
      doctorName: r.doctor_name,
      examId: r.exam_id,
      examName: r.exam_name,
      price: r.price,
      clinicalNote: r.clinical_note,
      status: r.status,
      minioObjectKey: r.minio_object_key,
      imageUrl: r.minio_object_key ? `/api/radiology-orders/${r.id}/image?t=${Date.now()}` : '',
      fileName: r.file_name,
      fileType: r.file_type,
      expertise: r.expertise,
      completedBy: r.completed_by,
      completedAt: r.completed_at,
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
    console.error('[GET /radiology-orders]', err);
    return res.status(500).json({ message: 'Gagal memuat order radiologi.' });
  }
});

router.post('/', requireRoles('DOCTOR_GENERAL', 'DOCTOR_DENTAL'), async (req, res) => {
  try {
    const { visitId, examId, clinicalNote = '' } = req.body || {};
    const [vRes, exRes] = await Promise.all([
      pool.query('SELECT * FROM visits WHERE id = $1', [visitId]),
      pool.query('SELECT * FROM radiology_catalog WHERE id = $1', [examId]),
    ]);
    const visit = vRes.rows[0];
    const exam = exRes.rows[0];
    if (!visit || !exam) {
      return res.status(400).json({ message: 'Data kunjungan atau pemeriksaan tidak valid.' });
    }

    const cntRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM radiology_orders');
    const orderNumber = `RAD-${new Date().getFullYear()}-${String(cntRes.rows[0].cnt + 1).padStart(3, '0')}`;
    const id = `ro-${Date.now()}`;

    await pool.query(
      `INSERT INTO radiology_orders (id, order_number, visit_id, patient_id, doctor_name, exam_id, exam_name, price, clinical_note, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'PENDING')`,
      [id, orderNumber, visit.id, visit.patient_id, req.user.name, exam.id, exam.name, exam.price, clinicalNote]
    );

    await recordAudit(req.user, 'CREATE_RAD_ORDER', `Order ${orderNumber} (${exam.name})`);
    return res.status(201).json({ id, orderNumber, examName: exam.name, status: 'PENDING' });
  } catch (err) {
    console.error('[POST /radiology-orders]', err);
    return res.status(500).json({ message: 'Gagal membuat order radiologi.' });
  }
});

router.put('/:id', requireRoles('RADIOLOGY_STAFF'), async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM radiology_orders WHERE id = $1', [req.params.id]);
    const order = rows[0];
    if (!order) return res.status(404).json({ message: 'Order radiologi tidak ditemukan.' });
    if (order.status === 'COMPLETED') {
      return res.status(409).json({ message: 'Hasil radiologi sudah diselesaikan dan terkunci.' });
    }

    let storageKey = order.minio_object_key;
    let fileName = order.file_name;
    let fileType = order.file_type;

    if (req.body?.imageUrl && String(req.body.imageUrl).startsWith('data:')) {
      const safeFile = String(req.body.fileName || 'citra.png').replace(/[^a-zA-Z0-9._-]/g, '_');
      const objectKey = `${new Date().toISOString().slice(0, 10)}/${order.order_number}-${safeFile}`;
      const uploaded = await uploadRadiologyDataUrl(objectKey, req.body.imageUrl, req.body.fileType);
      storageKey = uploaded.storageKey;
      fileName = safeFile;
      fileType = uploaded.contentType;
    }

    const expertise = typeof req.body?.expertise === 'string' ? req.body.expertise : order.expertise;
    const shouldComplete = Boolean(req.body?.complete);

    if (shouldComplete && (!storageKey || !expertise.trim())) {
      return res.status(400).json({
        message: 'Unggah citra dan tulis catatan ekspertise sebelum menyelesaikan order.',
      });
    }

    const nextStatus = shouldComplete ? 'COMPLETED' : order.status;
    await pool.query(
      `UPDATE radiology_orders
       SET minio_object_key = $1, file_name = $2, file_type = $3, expertise = $4, status = $5,
           completed_by = CASE WHEN $6 THEN $7 ELSE completed_by END,
           completed_at = CASE WHEN $6 THEN NOW() ELSE completed_at END
       WHERE id = $8`,
      [storageKey, fileName, fileType, expertise, nextStatus, shouldComplete, req.user.name, order.id]
    );

    if (shouldComplete) {
      await recordAudit(req.user, 'COMPLETE_RADIOLOGY', `Menyelesaikan ${order.order_number} (${storageKey})`);
    }

    return res.json({
      id: order.id,
      orderNumber: order.order_number,
      status: nextStatus,
      minioObjectKey: storageKey,
      imageUrl: storageKey ? `/api/radiology-orders/${order.id}/image` : '',
      expertise,
    });
  } catch (err) {
    console.error('[PUT /radiology-orders/:id]', err);
    return res.status(500).json({ message: err.message || 'Gagal mengunggah hasil radiologi.' });
  }
});

export default router;
