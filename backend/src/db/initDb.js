import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { pool } from './pool.js';
import { PERMISSION_CATALOG, DEFAULT_ROLE_PERMISSIONS } from './permissionsCatalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function todayIso() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export async function seedPermissions() {
  for (const p of PERMISSION_CATALOG) {
    await pool.query(
      `INSERT INTO permissions (code, resource, action, label, description)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (code) DO UPDATE SET
         resource = EXCLUDED.resource,
         action = EXCLUDED.action,
         label = EXCLUDED.label,
         description = EXCLUDED.description`,
      [p.code, p.resource, p.action, p.label, p.description]
    );
  }

  const { rows: rpCount } = await pool.query('SELECT COUNT(*)::int AS cnt FROM role_permissions');
  if (rpCount[0].cnt === 0) {
    for (const [role, codes] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
      for (const code of codes) {
        await pool.query(
          `INSERT INTO role_permissions (role, permission_code)
           VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [role, code]
        );
      }
    }
    console.log('[DB] Matriks hak akses CRUD bawaan untuk 8 peran berhasil dibuat.');
  }
}

export async function initDatabase() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(schemaSql);
  await seedPermissions();

  const { rows } = await pool.query('SELECT COUNT(*)::int AS cnt FROM users');
  if (rows[0].cnt > 0) {
    console.log('[DB] Skema terverifikasi & data awal sudah tersedia.');
    return;
  }

  console.log('[DB] Mengisi data awal (8 peran RBAC + master data + sampel kunjungan)...');
  const defaultHash = await bcrypt.hash('password123', 10);
  const today = todayIso();

  // 1. Polis
  await pool.query(
    `INSERT INTO polis (id, code, name, consultation_fee, active) VALUES
      ('poli-umum', 'A', 'Poli Umum', 75000, TRUE),
      ('poli-gigi', 'B', 'Poli Gigi', 100000, TRUE)
     ON CONFLICT (id) DO NOTHING`
  );

  // 2. Users (8 Roles RBAC)
  const users = [
    ['u-admin', 'admin', defaultHash, 'Sari Wulandari', 'ADMIN', null],
    ['u-recep', 'resepsionis', defaultHash, 'Nadia Putri', 'RECEPTIONIST', null],
    ['u-doc-gen', 'dr.aditya', defaultHash, 'dr. Aditya Pratama', 'DOCTOR_GENERAL', 'poli-umum'],
    ['u-doc-den', 'drg.nadia', defaultHash, 'drg. Nadia Rahmawati', 'DOCTOR_DENTAL', 'poli-gigi'],
    ['u-lab', 'lab', defaultHash, 'Rizky Pratama, A.Md.AK', 'LAB_STAFF', null],
    ['u-rad', 'radiologi', defaultHash, 'Dewi Anggraeni, A.Md.Rad', 'RADIOLOGY_STAFF', null],
    ['u-pharm', 'apoteker', defaultHash, 'apt. Hendra Kusuma, S.Farm', 'PHARMACIST', null],
    ['u-cashier', 'kasir', defaultHash, 'Lestari Handayani', 'CASHIER', null],
  ];
  for (const u of users) {
    await pool.query(
      `INSERT INTO users (id, username, password_hash, name, role, poli_id, active)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE) ON CONFLICT (id) DO NOTHING`,
      u
    );
  }

  // 3. Procedures
  const procedures = [
    ['proc-1', 'TDK-001', 'Konsultasi Dokter Umum', 'poli-umum', 75000],
    ['proc-2', 'TDK-002', 'Nebulizer & Terapi Inhalasi', 'poli-umum', 110000],
    ['proc-3', 'TDK-003', 'Perawatan Luka Ringan', 'poli-umum', 95000],
    ['proc-4', 'TDK-004', 'Konsultasi Dokter Gigi', 'poli-gigi', 100000],
    ['proc-5', 'TDK-005', 'Scaling & Polishing (2 Rahang)', 'poli-gigi', 250000],
    ['proc-6', 'TDK-006', 'Tambal Gigi Komposit Estetik', 'poli-gigi', 280000],
    ['proc-7', 'TDK-007', 'Pencabutan Gigi Permanen', 'poli-gigi', 300000],
  ];
  for (const p of procedures) {
    await pool.query(
      `INSERT INTO procedures (id, code, name, poli_id, price, active)
       VALUES ($1, $2, $3, $4, $5, TRUE) ON CONFLICT (id) DO NOTHING`,
      p
    );
  }

  // 4. Lab Catalog
  const labItems = [
    ['lab-hb', 'LAB-01', 'Hemoglobin (Hb)', 'g/dL', 12.0, 16.5, 45000],
    ['lab-leu', 'LAB-02', 'Leukosit (WBC)', '10³/µL', 4.0, 11.0, 45000],
    ['lab-gdp', 'LAB-03', 'Gula Darah Puasa', 'mg/dL', 70, 100, 40000],
    ['lab-gds', 'LAB-04', 'Gula Darah Sewaktu', 'mg/dL', 70, 140, 35000],
    ['lab-chol', 'LAB-05', 'Kolesterol Total', 'mg/dL', 0, 200, 65000],
    ['lab-ua', 'LAB-06', 'Asam Urat', 'mg/dL', 2.4, 7.0, 50000],
  ];
  for (const l of labItems) {
    await pool.query(
      `INSERT INTO lab_catalog (id, code, name, unit, ref_min, ref_max, price, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE) ON CONFLICT (id) DO NOTHING`,
      l
    );
  }

  // 5. Radiology Catalog
  const radItems = [
    ['rad-thorax', 'RAD-01', 'Foto Thorax PA', 185000],
    ['rad-pano', 'RAD-02', 'Rontgen Gigi Panoramik', 220000],
    ['rad-peri', 'RAD-03', 'Rontgen Gigi Periapikal', 120000],
  ];
  for (const r of radItems) {
    await pool.query(
      `INSERT INTO radiology_catalog (id, code, name, price, active)
       VALUES ($1, $2, $3, $4, TRUE) ON CONFLICT (id) DO NOTHING`,
      r
    );
  }

  // 6. Medicines
  const meds = [
    ['med-1', 'OBT-001', 'Paracetamol 500mg', 'Strip', 48, 15, 12000],
    ['med-2', 'OBT-002', 'Amoxicillin 500mg', 'Strip', 24, 10, 22000],
    ['med-3', 'OBT-003', 'Asam Mefenamat 500mg', 'Strip', 12, 15, 18000],
    ['med-4', 'OBT-004', 'Omeprazole 20mg', 'Strip', 30, 10, 25000],
    ['med-5', 'OBT-005', 'Amlodipine 5mg', 'Strip', 8, 12, 20000],
    ['med-6', 'OBT-006', 'Chlorhexidine Obat Kumur 100ml', 'Botol', 19, 8, 42000],
    ['med-7', 'OBT-007', 'Cetirizine 10mg', 'Strip', 34, 10, 16000],
  ];
  for (const m of meds) {
    await pool.query(
      `INSERT INTO medicines (id, code, name, unit, stock, min_stock, price, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE) ON CONFLICT (id) DO NOTHING`,
      m
    );
  }

  await pool.query(
    `INSERT INTO stock_mutations (id, medicine_id, medicine_name, type, qty, note, actor)
     VALUES ('mut-1', 'med-1', 'Paracetamol 500mg', 'IN', 50, 'Stok awal sistem', 'apt. Hendra Kusuma, S.Farm')
     ON CONFLICT (id) DO NOTHING`
  );

  // 7. Sample Patients
  const patients = [
    ['pat-1', 'RM-2026-0001', '3174011504880002', 'Budi Santoso', 'L', '1988-04-15', '081288990011', 'Jl. Gandaria Tengah II No. 12, Jakarta Selatan', 'UMUM', JSON.stringify(['Penisilin', 'Debu Rumah'])],
    ['pat-2', 'RM-2026-0002', '3174056209930004', 'Rina Kusuma', 'P', '1993-09-22', '081377665544', 'Jl. Radio Dalam Raya No. 88, Jakarta Selatan', 'UMUM', JSON.stringify([])],
    ['pat-3', 'RM-2026-0003', '3174021001750008', 'Hendra Wijaya', 'L', '1975-01-10', '081199887766', 'Jl. Panglima Polim V No. 7, Jakarta Selatan', 'BPJS', JSON.stringify(['Sulfonamid'])],
    ['pat-4', 'RM-2026-0004', '3174074811990001', 'Clara Permata', 'P', '1999-11-08', '081566778899', 'Jl. Dharmawangsa III No. 21, Jakarta Selatan', 'UMUM', JSON.stringify(['Lateks'])],
  ];
  for (const pt of patients) {
    await pool.query(
      `INSERT INTO patients (id, rm_number, nik, name, gender, birth_date, phone, address, payment_type, allergies)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb) ON CONFLICT (id) DO NOTHING`,
      pt
    );
  }

  // 8. Sample Visits
  await pool.query(
    `INSERT INTO visits (id, queue_number, visit_date, patient_id, poli_id, doctor_id, status, complaint, soap, odontogram, selected_procedures)
     VALUES
     ('vis-101', 'A-001', $1, 'pat-1', 'poli-umum', 'u-doc-gen', 'IN_EXAM',
      'Demam 2 hari disertai batuk kering dan pusing',
      $2::jsonb, '{}'::jsonb, '["proc-1"]'::jsonb),
     ('vis-102', 'B-001', $1, 'pat-2', 'poli-gigi', 'u-doc-den', 'IN_EXAM',
      'Gigi geraham kanan bawah ngilu saat minum dingin & ingin scaling',
      $3::jsonb, $4::jsonb, '["proc-4","proc-5","proc-6"]'::jsonb),
     ('vis-103', 'A-002', $1, 'pat-3', 'poli-umum', 'u-doc-gen', 'COMPLETED',
      'Kontrol rutin tekanan darah & gula darah',
      $5::jsonb, '{}'::jsonb, '["proc-1"]'::jsonb),
     ('vis-104', 'B-002', $1, 'pat-4', 'poli-gigi', 'u-doc-den', 'WAITING',
      'Konsultasi gigi bungsu kiri bawah terasa mendesak',
      $6::jsonb, '{}'::jsonb, '["proc-4"]'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [
      today,
      JSON.stringify({
        subjective: 'Demam naik turun 2 hari, batuk kering terutama malam hari.',
        objective: 'Faring hiperemis ringan, paru vesikuler normal.',
        assessment: 'ISPA akut tanpa tanda pneumonia',
        plan: 'Terapi simptomatik, cek darah rutin (Hb & Leukosit).',
        icd10Code: 'J06.9',
        icd10Name: 'Infeksi saluran pernapasan akut (ISPA), tidak spesifik',
        vitals: { bp: '122/78', hr: '86', temp: '37.9', rr: '18', weight: '72', height: '170' },
      }),
      JSON.stringify({
        subjective: 'Ngilu gigi belakang kanan bawah sejak 1 minggu saat minum dingin.',
        objective: 'Karies media gigi 46 oklusal, kalkulus supragingiva anterior bawah.',
        assessment: 'Karies dentin gigi 46 + kalkulus supragingiva',
        plan: 'Pro tambal komposit gigi 46, scaling 2 rahang, rontgen periapikal.',
        icd10Code: 'K02.1',
        icd10Name: 'Karies dentin (Gigi berlubang)',
        vitals: { bp: '115/74', hr: '78', temp: '36.6', rr: '16', weight: '56', height: '161' },
      }),
      JSON.stringify({
        46: { condition: 'CARIES', note: 'Karies media oklusal, pro tambal komposit' },
        31: { condition: 'CALCULUS', note: 'Karang gigi supragingiva lingual' },
        41: { condition: 'CALCULUS', note: 'Karang gigi supragingiva lingual' },
        16: { condition: 'FILLED', note: 'Tambalan komposit lama masih baik' },
      }),
      JSON.stringify({
        subjective: 'Kontrol rutin hipertensi, obat habis kemarin.',
        objective: 'TD 142/88 mmHg, nadi 80x/mnt.',
        assessment: 'Hipertensi esensial terkontrol sebagian',
        plan: 'Lanjut Amlodipine 5mg 1x1 malam, cek GDP & Kolesterol.',
        icd10Code: 'I10',
        icd10Name: 'Hipertensi esensial (primer)',
        vitals: { bp: '142/88', hr: '80', temp: '36.5', rr: '18', weight: '78', height: '169' },
      }),
      JSON.stringify({
        subjective: '',
        objective: '',
        assessment: '',
        plan: '',
        icd10Code: '',
        icd10Name: '',
        vitals: { bp: '', hr: '', temp: '', rr: '', weight: '', height: '' },
      }),
    ]
  );

  // 9. Sample Lab, Radiology, Prescription, Invoice, Audit
  await pool.query(
    `INSERT INTO lab_orders (id, order_number, visit_id, patient_id, doctor_name, status, notes, items, validated_by, validated_at)
     VALUES
     ('lo-1', 'LAB-2026-001', 'vis-101', 'pat-1', 'dr. Aditya Pratama', 'PENDING', 'Cek darah lengkap terkait demam 2 hari', $1::jsonb, NULL, NULL),
     ('lo-2', 'LAB-2026-002', 'vis-103', 'pat-3', 'dr. Aditya Pratama', 'VALIDATED', 'Kontrol rutin metabolik', $2::jsonb, 'Rizky Pratama, A.Md.AK', NOW())
     ON CONFLICT (id) DO NOTHING`,
    [
      JSON.stringify([
        { catalogId: 'lab-hb', name: 'Hemoglobin (Hb)', unit: 'g/dL', refMin: 12.0, refMax: 16.5, price: 45000, value: '', flag: '' },
        { catalogId: 'lab-leu', name: 'Leukosit (WBC)', unit: '10³/µL', refMin: 4.0, refMax: 11.0, price: 45000, value: '', flag: '' },
      ]),
      JSON.stringify([
        { catalogId: 'lab-gdp', name: 'Gula Darah Puasa', unit: 'mg/dL', refMin: 70, refMax: 100, price: 40000, value: '96', flag: 'NORMAL' },
        { catalogId: 'lab-chol', name: 'Kolesterol Total', unit: 'mg/dL', refMin: 0, refMax: 200, price: 65000, value: '228', flag: 'HIGH' },
      ]),
    ]
  );

  await pool.query(
    `INSERT INTO radiology_orders (id, order_number, visit_id, patient_id, doctor_name, exam_id, exam_name, price, clinical_note, status)
     VALUES ('ro-1', 'RAD-2026-001', 'vis-102', 'pat-2', 'drg. Nadia Rahmawati', 'rad-peri', 'Rontgen Gigi Periapikal', 120000, 'Evaluasi kedalaman karies dan jaringan periapikal gigi 46', 'PENDING')
     ON CONFLICT (id) DO NOTHING`
  );

  await pool.query(
    `INSERT INTO prescriptions (id, rx_number, visit_id, patient_id, doctor_name, status, items)
     VALUES
     ('rx-1', 'RSP-2026-001', 'vis-103', 'pat-3', 'dr. Aditya Pratama', 'PENDING', $1::jsonb),
     ('rx-2', 'RSP-2026-002', 'vis-102', 'pat-2', 'drg. Nadia Rahmawati', 'PENDING', $2::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [
      JSON.stringify([{ medicineId: 'med-5', name: 'Amlodipine 5mg', qty: 3, unit: 'Strip', dosage: '1x1 tablet malam hari', price: 20000 }]),
      JSON.stringify([
        { medicineId: 'med-3', name: 'Asam Mefenamat 500mg', qty: 1, unit: 'Strip', dosage: '3x1 tablet bila nyeri sesudah makan', price: 18000 },
        { medicineId: 'med-6', name: 'Chlorhexidine Obat Kumur 100ml', qty: 1, unit: 'Botol', dosage: 'Kumur 2x sehari sesudah sikat gigi', price: 42000 },
      ]),
    ]
  );

  await pool.query(
    `INSERT INTO invoices (id, invoice_number, visit_id, patient_id, invoice_date, status)
     VALUES ('inv-1', 'INV-2026-0001', 'vis-103', 'pat-3', $1, 'UNPAID')
     ON CONFLICT (id) DO NOTHING`,
    [today]
  );

  await pool.query(
    `INSERT INTO audit_logs (id, actor, role, action, detail)
     VALUES
     ('aud-1', 'Rizky Pratama, A.Md.AK', 'LAB_STAFF', 'VALIDATE_LAB', 'Memvalidasi hasil LAB-2026-002 (Kolesterol Total: 228 mg/dL - HIGH)'),
     ('aud-2', 'Nadia Putri', 'RECEPTIONIST', 'REGISTER_VISIT', 'Mendaftarkan kunjungan B-002 (Clara Permata) ke Poli Gigi')
     ON CONFLICT (id) DO NOTHING`
  );

  console.log('[DB] Seeding PostgreSQL selesai.');
}
