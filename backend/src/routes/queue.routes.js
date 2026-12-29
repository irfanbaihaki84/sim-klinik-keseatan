import { Router } from 'express';
import { pool } from '../db/pool.js';

const router = Router();

function todayIso() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function maskPatientName(fullName) {
  if (!fullName) return 'Pasien';
  return fullName
    .split(' ')
    .map((w, idx) => (idx === 0 ? w : `${w[0]}.`))
    .join(' ');
}

// Public TV Queue Display (strictly no SOAP or sensitive clinical info)
router.get('/display', async (_req, res) => {
  try {
    const today = todayIso();
    const [polisRes, visitsRes] = await Promise.all([
      pool.query('SELECT * FROM polis WHERE active = TRUE ORDER BY code ASC'),
      pool.query(
        `SELECT v.id, v.queue_number, v.poli_id, v.status, p.name AS patient_name
         FROM visits v
         JOIN patients p ON p.id = v.patient_id
         WHERE v.visit_date = $1
         ORDER BY v.created_at ASC`,
        [today]
      ),
    ]);

    const polis = polisRes.rows.map((poli) => {
      const list = visitsRes.rows.filter((v) => v.poli_id === poli.id);
      const activeCall =
        list.find((v) => v.status === 'CALLED') ||
        list.find((v) => v.status === 'IN_EXAM') ||
        null;
      const waiting = list
        .filter((v) => v.status === 'WAITING')
        .map((v) => ({
          id: v.id,
          queueNumber: v.queue_number,
          patientInitial: maskPatientName(v.patient_name),
        }));

      return {
        poliId: poli.id,
        poliName: poli.name,
        poliCode: poli.code,
        currentQueue: activeCall?.queue_number || '—',
        currentStatus: activeCall?.status || null,
        currentPatientName: activeCall ? maskPatientName(activeCall.patient_name) : 'Menunggu panggilan',
        waitingCount: waiting.length,
        waitingList: waiting.slice(0, 5),
      };
    });

    return res.json({ updatedAt: new Date().toISOString(), polis });
  } catch (err) {
    console.error('[QUEUE/DISPLAY]', err);
    return res.status(500).json({ message: 'Gagal memuat layar antrean.' });
  }
});

export default router;
