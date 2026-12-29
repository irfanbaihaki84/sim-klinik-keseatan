import { Router } from 'express';
import { pool } from '../db/pool.js';
import { authenticateJwt, requireRoles, recordAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticateJwt);

router.get('/prescriptions', requireRoles('PHARMACIST', 'DOCTOR_GENERAL', 'DOCTOR_DENTAL'), async (_req, res) => {
  try {
    const [rxRes, medRes] = await Promise.all([
      pool.query(
        `SELECT rx.*, p.rm_number, p.name AS p_name, p.allergies
         FROM prescriptions rx
         JOIN patients p ON p.id = rx.patient_id
         ORDER BY rx.created_at DESC`
      ),
      pool.query('SELECT id, stock, min_stock FROM medicines'),
    ]);

    const medMap = new Map(medRes.rows.map((m) => [m.id, m]));
    const list = rxRes.rows.map((r) => ({
      id: r.id,
      rxNumber: r.rx_number,
      visitId: r.visit_id,
      patientId: r.patient_id,
      doctorName: r.doctor_name,
      status: r.status,
      pharmacistNote: r.pharmacist_note,
      dispensedBy: r.dispensed_by,
      dispensedAt: r.dispensed_at,
      createdAt: r.created_at,
      items: (r.items || []).map((it) => {
        const m = medMap.get(it.medicineId);
        return {
          ...it,
          currentStock: m?.stock ?? 0,
          minStock: m?.min_stock ?? 0,
        };
      }),
      patientSummary: {
        rmNumber: r.rm_number,
        name: r.p_name,
        allergies: r.allergies || [],
      },
    }));

    return res.json(list);
  } catch (err) {
    console.error('[GET /prescriptions]', err);
    return res.status(500).json({ message: 'Gagal memuat antrean resep.' });
  }
});

router.post('/prescriptions', requireRoles('DOCTOR_GENERAL', 'DOCTOR_DENTAL'), async (req, res) => {
  try {
    const { visitId, items = [] } = req.body || {};
    const vRes = await pool.query('SELECT * FROM visits WHERE id = $1', [visitId]);
    const visit = vRes.rows[0];
    if (!visit) return res.status(404).json({ message: 'Kunjungan tidak ditemukan.' });

    const medRes = await pool.query('SELECT * FROM medicines');
    const medMap = new Map(medRes.rows.map((m) => [m.id, m]));

    const normalized = items
      .map((it) => {
        const med = medMap.get(it.medicineId);
        if (!med) return null;
        return {
          medicineId: med.id,
          name: med.name,
          qty: Math.max(1, Number(it.qty) || 1),
          unit: med.unit,
          dosage: it.dosage || 'Sesuai anjuran dokter',
          price: med.price,
        };
      })
      .filter(Boolean);

    if (normalized.length === 0) {
      return res.status(400).json({ message: 'Tambahkan minimal 1 item obat.' });
    }

    const cntRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM prescriptions');
    const rxNumber = `RSP-${new Date().getFullYear()}-${String(cntRes.rows[0].cnt + 1).padStart(3, '0')}`;
    const id = `rx-${Date.now()}`;

    await pool.query(
      `INSERT INTO prescriptions (id, rx_number, visit_id, patient_id, doctor_name, status, items)
       VALUES ($1, $2, $3, $4, $5, 'PENDING', $6::jsonb)`,
      [id, rxNumber, visit.id, visit.patient_id, req.user.name, JSON.stringify(normalized)]
    );

    await recordAudit(req.user, 'CREATE_PRESCRIPTION', `Resep ${rxNumber} (${normalized.length} obat)`);
    return res.status(201).json({ id, rxNumber, status: 'PENDING', items: normalized });
  } catch (err) {
    console.error('[POST /prescriptions]', err);
    return res.status(500).json({ message: 'Gagal membuat resep obat.' });
  }
});

// Transactional dispensing + automatic stock deduction
router.post('/prescriptions/:id/dispense', requireRoles('PHARMACIST'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const rxRes = await client.query('SELECT * FROM prescriptions WHERE id = $1 FOR UPDATE', [req.params.id]);
    const rx = rxRes.rows[0];
    if (!rx) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Resep tidak ditemukan.' });
    }
    if (rx.status === 'DISPENSED') {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'Resep ini sudah diserahkan sebelumnya.' });
    }

    const rxItems = rx.items || [];
    for (const item of rxItems) {
      const mRes = await client.query('SELECT * FROM medicines WHERE id = $1 FOR UPDATE', [item.medicineId]);
      const med = mRes.rows[0];
      if (!med || med.stock < item.qty) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          message: `Stok ${item.name} tidak mencukupi (tersedia ${med?.stock ?? 0}, butuh ${item.qty}).`,
        });
      }
      await client.query('UPDATE medicines SET stock = stock - $1 WHERE id = $2', [item.qty, med.id]);
      await client.query(
        `INSERT INTO stock_mutations (id, medicine_id, medicine_name, type, qty, note, actor)
         VALUES ($1, $2, $3, 'OUT', $4, $5, $6)`,
        [`mut-${Date.now()}-${med.id}`, med.id, med.name, item.qty, `Serah obat ${rx.rx_number}`, req.user.name]
      );
    }

    const note = req.body?.pharmacistNote || '';
    await client.query(
      `UPDATE prescriptions
       SET status = 'DISPENSED', pharmacist_note = $1, dispensed_by = $2, dispensed_at = NOW()
       WHERE id = $3`,
      [note, req.user.name, rx.id]
    );

    await client.query('COMMIT');
    await recordAudit(req.user, 'DISPENSE_RX', `Menyerahkan obat ${rx.rx_number} & potong stok otomatis`);
    return res.json({ id: rx.id, rxNumber: rx.rx_number, status: 'DISPENSED' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[POST /prescriptions/:id/dispense]', err);
    return res.status(500).json({ message: 'Gagal memproses penyerahan obat.' });
  } finally {
    client.release();
  }
});

router.post('/pharmacy/stock-in', requireRoles('PHARMACIST', 'ADMIN'), async (req, res) => {
  try {
    const { medicineId, qty, note = 'Stok masuk manual' } = req.body || {};
    const numQty = Number(qty);
    if (!medicineId || !numQty || numQty <= 0) {
      return res.status(400).json({ message: 'Pilih obat dan jumlah stok masuk yang valid.' });
    }

    const { rows } = await pool.query(
      'UPDATE medicines SET stock = stock + $1 WHERE id = $2 RETURNING *',
      [numQty, medicineId]
    );
    const med = rows[0];
    if (!med) return res.status(404).json({ message: 'Obat tidak ditemukan.' });

    const mutId = `mut-${Date.now()}`;
    await pool.query(
      `INSERT INTO stock_mutations (id, medicine_id, medicine_name, type, qty, note, actor)
       VALUES ($1, $2, $3, 'IN', $4, $5, $6)`,
      [mutId, med.id, med.name, numQty, note, req.user.name]
    );

    await recordAudit(req.user, 'STOCK_IN', `Stok masuk +${numQty} ${med.unit} ${med.name}`);
    return res.status(201).json({
      medicine: {
        id: med.id,
        code: med.code,
        name: med.name,
        unit: med.unit,
        stock: med.stock,
        minStock: med.min_stock,
        price: med.price,
      },
    });
  } catch (err) {
    console.error('[POST /pharmacy/stock-in]', err);
    return res.status(500).json({ message: 'Gagal mencatat stok masuk.' });
  }
});

router.get('/pharmacy/stock-mutations', requireRoles('PHARMACIST', 'ADMIN'), async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM stock_mutations ORDER BY created_at DESC LIMIT 30'
    );
    return res.json(
      rows.map((m) => ({
        id: m.id,
        medicineId: m.medicine_id,
        medicineName: m.medicine_name,
        type: m.type,
        qty: m.qty,
        note: m.note,
        actor: m.actor,
        createdAt: m.created_at,
      }))
    );
  } catch (err) {
    console.error('[GET /pharmacy/stock-mutations]', err);
    return res.status(500).json({ message: 'Gagal memuat riwayat mutasi stok.' });
  }
});

export default router;
