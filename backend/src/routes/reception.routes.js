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

function todayIso() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

router.get('/patients', requirePermission('patients:read'), async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const { rows } = await pool.query(
      'SELECT * FROM patients WHERE active = TRUE ORDER BY created_at DESC'
    );
    const mapped = rows.map(mapPatientRow).filter((p) => {
      if (!q) return true;
      return `${p.rmNumber} ${p.name} ${p.nik} ${p.phone}`.toLowerCase().includes(q);
    });
    return res.json(mapped);
  } catch (err) {
    console.error('[GET /patients]', err);
    return res.status(500).json({ message: 'Gagal memuat data pasien.' });
  }
});

router.post('/patients', requirePermission('patients:create'), async (req, res) => {
  try {
    const { name, nik, gender, birthDate, phone, address, paymentType, allergies } = req.body || {};
    if (!name || String(name).trim().length < 3) {
      return res.status(400).json({ message: 'Nama lengkap minimal 3 karakter.' });
    }
    const countRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM patients');
    const rmNumber = `RM-${new Date().getFullYear()}-${String(countRes.rows[0].cnt + 1).padStart(4, '0')}`;
    const id = `pat-${Date.now()}`;
    const allergyArr = Array.isArray(allergies)
      ? allergies
      : String(allergies || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    const { rows } = await pool.query(
      `INSERT INTO patients (id, rm_number, nik, name, gender, birth_date, phone, address, payment_type, allergies, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, TRUE)
       RETURNING *`,
      [
        id,
        rmNumber,
        nik || '',
        String(name).trim(),
        gender || 'L',
        birthDate || '1990-01-01',
        phone || '',
        address || '',
        paymentType || 'UMUM',
        JSON.stringify(allergyArr),
      ]
    );
    const created = mapPatientRow(rows[0]);
    await recordAudit(req.user, 'CREATE_PATIENT', `Pasien baru ${created.rmNumber} (${created.name})`);
    return res.status(201).json(created);
  } catch (err) {
    console.error('[POST /patients]', err);
    return res.status(500).json({ message: 'Gagal menyimpan pasien baru.' });
  }
});

// Update Patient Demographics (requires patients:update)
router.put('/patients/:id', requirePermission('patients:update'), async (req, res) => {
  try {
    const { name, nik, gender, birthDate, phone, address, paymentType, allergies } = req.body || {};
    if (!name || String(name).trim().length < 3) {
      return res.status(400).json({ message: 'Nama lengkap minimal 3 karakter.' });
    }
    const allergyArr = Array.isArray(allergies)
      ? allergies
      : String(allergies || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    const { rows } = await pool.query(
      `UPDATE patients
       SET name = $1, nik = $2, gender = $3, birth_date = $4, phone = $5, address = $6, payment_type = $7, allergies = $8::jsonb
       WHERE id = $9 AND active = TRUE
       RETURNING *`,
      [
        String(name).trim(),
        nik || '',
        gender || 'L',
        birthDate || '1990-01-01',
        phone || '',
        address || '',
        paymentType || 'UMUM',
        JSON.stringify(allergyArr),
        req.params.id,
      ]
    );
    if (!rows[0]) return res.status(404).json({ message: 'Pasien tidak ditemukan.' });

    const updated = mapPatientRow(rows[0]);
    await recordAudit(req.user, 'UPDATE_PATIENT', `Memperbarui profil pasien ${updated.rmNumber} (${updated.name})`);
    return res.json(updated);
  } catch (err) {
    console.error('[PUT /patients/:id]', err);
    return res.status(500).json({ message: 'Gagal memperbarui data pasien.' });
  }
});

// Soft-delete / Deactivate Patient (NEVER hard-delete medical records!)
router.patch('/patients/:id/deactivate', requirePermission('patients:delete'), async (req, res) => {
  try {
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) {
      return res.status(400).json({ message: 'Alasan penonaktifan pasien wajib diisi (min. 3 karakter).' });
    }
    const { rows } = await pool.query(
      `UPDATE patients SET active = FALSE, deactivated_reason = $1
       WHERE id = $2 RETURNING rm_number, name`,
      [reason, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ message: 'Pasien tidak ditemukan.' });

    await recordAudit(
      req.user,
      'DEACTIVATE_PATIENT',
      `Menonaktifkan (soft-delete) ${rows[0].rm_number} (${rows[0].name}) — Alasan: ${reason}`
    );
    return res.json({ id: req.params.id, active: false });
  } catch (err) {
    console.error('[PATCH /patients/:id/deactivate]', err);
    return res.status(500).json({ message: 'Gagal menonaktifkan pasien.' });
  }
});

router.get('/visits', requirePermission('visits:read'), async (req, res) => {
  try {
    const poliId = req.query.poliId || null;
    const { rows } = await pool.query(
      `SELECT v.*, po.name AS poli_name, u.name AS doctor_name,
              p.rm_number, p.nik, p.name AS p_name, p.gender, p.birth_date, p.phone, p.address, p.payment_type, p.allergies
       FROM visits v
       JOIN polis po ON po.id = v.poli_id
       JOIN patients p ON p.id = v.patient_id
       LEFT JOIN users u ON u.id = v.doctor_id
       WHERE ($1::text IS NULL OR v.poli_id = $1)
       ORDER BY v.created_at DESC`,
      [poliId]
    );

    const canReadSoap = req.user.permissions.includes('soap:read');

    const data = rows.map((r) => {
      const patient = {
        id: r.patient_id,
        rmNumber: r.rm_number,
        nik: r.nik,
        name: r.p_name,
        gender: r.gender,
        birthDate: r.birth_date,
        phone: r.phone,
        address: r.address,
        paymentType: r.payment_type,
        allergies: r.allergies || [],
      };

      const base = {
        id: r.id,
        queueNumber: r.queue_number,
        date: r.visit_date,
        patientId: r.patient_id,
        poliId: r.poli_id,
        poliName: r.poli_name,
        doctorId: r.doctor_id,
        doctorName: r.doctor_name || '-',
        status: r.status,
        complaint: r.complaint,
        cancelledReason: r.cancelled_reason || '',
        patient,
        createdAt: r.created_at,
      };

      // Field-level privacy guard: only users with soap:read receive clinical SOAP & odontogram
      if (!canReadSoap) {
        return base;
      }

      return {
        ...base,
        soap: r.soap || {},
        odontogram: r.odontogram || {},
        selectedProcedures: r.selected_procedures || [],
      };
    });

    return res.json(data);
  } catch (err) {
    console.error('[GET /visits]', err);
    return res.status(500).json({ message: 'Gagal memuat antrean kunjungan.' });
  }
});

router.post('/visits', requirePermission('visits:create'), async (req, res) => {
  try {
    const { patientId, poliId, doctorId, complaint } = req.body || {};
    const poliRes = await pool.query('SELECT * FROM polis WHERE id = $1', [poliId]);
    const poli = poliRes.rows[0];
    if (!poli) return res.status(400).json({ message: 'Poli tujuan tidak valid.' });

    const today = todayIso();
    const cntRes = await pool.query(
      'SELECT COUNT(*)::int AS cnt FROM visits WHERE visit_date = $1 AND poli_id = $2',
      [today, poli.id]
    );
    const queueNumber = `${poli.code}-${String(cntRes.rows[0].cnt + 1).padStart(3, '0')}`;

    let assignedDoctor = doctorId || null;
    if (!assignedDoctor) {
      const docRes = await pool.query(
        'SELECT id FROM users WHERE poli_id = $1 AND active = TRUE LIMIT 1',
        [poli.id]
      );
      assignedDoctor = docRes.rows[0]?.id || null;
    }

    const procRes = await pool.query(
      'SELECT id FROM procedures WHERE poli_id = $1 AND active = TRUE ORDER BY code ASC LIMIT 1',
      [poli.id]
    );
    const defaultProcs = procRes.rows[0] ? [procRes.rows[0].id] : [];

    const id = `vis-${Date.now()}`;
    const initialSoap = {
      subjective: complaint || '',
      objective: '',
      assessment: '',
      plan: '',
      icd10Code: '',
      icd10Name: '',
      vitals: { bp: '', hr: '', temp: '', rr: '', weight: '', height: '' },
    };

    const { rows } = await pool.query(
      `INSERT INTO visits (id, queue_number, visit_date, patient_id, poli_id, doctor_id, status, complaint, soap, odontogram, selected_procedures)
       VALUES ($1, $2, $3, $4, $5, $6, 'WAITING', $7, $8::jsonb, '{}'::jsonb, $9::jsonb)
       RETURNING *`,
      [id, queueNumber, today, patientId, poli.id, assignedDoctor, complaint || '', JSON.stringify(initialSoap), JSON.stringify(defaultProcs)]
    );

    const patRes = await pool.query('SELECT * FROM patients WHERE id = $1', [patientId]);
    const patient = mapPatientRow(patRes.rows[0]);
    await recordAudit(req.user, 'REGISTER_VISIT', `Antrean ${queueNumber} (${patient?.name}) ke ${poli.name}`);

    return res.status(201).json({
      id: rows[0].id,
      queueNumber: rows[0].queue_number,
      date: rows[0].visit_date,
      poliId: poli.id,
      poliName: poli.name,
      status: rows[0].status,
      complaint: rows[0].complaint,
      patient,
      createdAt: rows[0].created_at,
    });
  } catch (err) {
    console.error('[POST /visits]', err);
    return res.status(500).json({ message: 'Gagal mendaftarkan kunjungan.' });
  }
});

router.patch('/visits/:id/call', requirePermission('visits:update'), async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM visits WHERE id = $1', [req.params.id]);
    const visit = rows[0];
    if (!visit) return res.status(404).json({ message: 'Kunjungan tidak ditemukan.' });
    if (visit.status === 'COMPLETED' || visit.status === 'CANCELLED') {
      return res.status(409).json({ message: 'Kunjungan yang sudah selesai/batal tidak dapat dipanggil.' });
    }

    await pool.query(
      "UPDATE visits SET status = 'WAITING' WHERE poli_id = $1 AND visit_date = $2 AND status = 'CALLED'",
      [visit.poli_id, visit.visit_date]
    );
    await pool.query("UPDATE visits SET status = 'CALLED' WHERE id = $1", [visit.id]);
    return res.json({ id: visit.id, status: 'CALLED', queueNumber: visit.queue_number });
  } catch (err) {
    console.error('[PATCH /visits/:id/call]', err);
    return res.status(500).json({ message: 'Gagal memanggil antrean.' });
  }
});

// Soft-Cancel / Void Visit (requires visits:delete, blocked if COMPLETED)
router.patch('/visits/:id/cancel', requirePermission('visits:delete'), async (req, res) => {
  try {
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) {
      return res.status(400).json({ message: 'Alasan pembatalan kunjungan wajib diisi (min. 3 karakter).' });
    }
    const { rows } = await pool.query('SELECT * FROM visits WHERE id = $1', [req.params.id]);
    const visit = rows[0];
    if (!visit) return res.status(404).json({ message: 'Kunjungan tidak ditemukan.' });
    if (visit.status === 'COMPLETED') {
      return res.status(409).json({
        message: 'Kunjungan yang sudah selesai diperiksa (COMPLETED) terkunci dan tidak dapat dibatalkan.',
      });
    }

    await pool.query(
      `UPDATE visits
       SET status = 'CANCELLED', cancelled_reason = $1, cancelled_by = $2, cancelled_at = NOW()
       WHERE id = $3`,
      [reason, req.user.name, visit.id]
    );
    await recordAudit(
      req.user,
      'CANCEL_VISIT',
      `Membatalkan (VOID) antrean ${visit.queue_number} — Alasan: ${reason}`
    );
    return res.json({ id: visit.id, status: 'CANCELLED', cancelledReason: reason });
  } catch (err) {
    console.error('[PATCH /visits/:id/cancel]', err);
    return res.status(500).json({ message: 'Gagal membatalkan kunjungan.' });
  }
});

export default router;
