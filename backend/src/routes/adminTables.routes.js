import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db/pool.js';
import {
  authenticateJwt,
  requireRoles,
  recordAudit,
} from '../middleware/auth.js';

const router = Router();
router.use(authenticateJwt);
router.use(requireRoles('ADMIN'));

/**
 * Strictly whitelisted registry of all 17 PostgreSQL tables for Admin CRUD.
 * Never allows arbitrary table or column names in SQL queries.
 */
export const TABLE_REGISTRY = {
  polis: {
    table: 'polis',
    label: 'Poli',
    group: 'Master Klinik',
    pk: ['id'],
    autoIdPrefix: 'poli',
    orderBy: 'id DESC',
    searchCols: ['id', 'code', 'name'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'code', label: 'Kode Prefix', type: 'text', required: true },
      { name: 'name', label: 'Nama Poli', type: 'text', required: true },
      { name: 'consultation_fee', label: 'Tarif Konsultasi', type: 'currency', required: true, defaultValue: 75000 },
      { name: 'active', label: 'Aktif', type: 'boolean', defaultValue: true },
    ],
  },
  users: {
    table: 'users',
    label: 'User',
    group: 'Master Klinik',
    pk: ['id'],
    autoIdPrefix: 'u',
    orderBy: 'created_at DESC, id DESC',
    searchCols: ['id', 'username', 'name', 'role'],
    selectExclude: ['password_hash'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'username', label: 'Username', type: 'text', required: true },
      { name: 'name', label: 'Nama Lengkap', type: 'text', required: true },
      {
        name: 'role',
        label: 'Role',
        type: 'select',
        required: true,
        options: [
          'ADMIN',
          'RECEPTIONIST',
          'DOCTOR_GENERAL',
          'DOCTOR_DENTAL',
          'LAB_STAFF',
          'RADIOLOGY_STAFF',
          'PHARMACIST',
          'CASHIER',
        ],
        defaultValue: 'RECEPTIONIST',
      },
      { name: 'poli_id', label: 'Poli ID', type: 'text', nullable: true },
      { name: 'password', label: 'Password (isi untuk set/ubah)', type: 'password', virtual: true, hideInTable: true },
      { name: 'active', label: 'Aktif', type: 'boolean', defaultValue: true },
      { name: 'created_at', label: 'Dibuat', type: 'datetime', editable: false, hideInCreate: true },
    ],
  },
  procedures: {
    table: 'procedures',
    label: 'Procedure',
    group: 'Master Klinik',
    pk: ['id'],
    autoIdPrefix: 'proc',
    orderBy: 'id DESC',
    searchCols: ['id', 'code', 'name', 'poli_id'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'code', label: 'Kode', type: 'text', required: true },
      { name: 'name', label: 'Nama Tindakan', type: 'text', required: true },
      { name: 'poli_id', label: 'Poli ID', type: 'text', defaultValue: 'poli-umum', nullable: true },
      { name: 'price', label: 'Tarif', type: 'currency', required: true, defaultValue: 100000 },
      { name: 'active', label: 'Aktif', type: 'boolean', defaultValue: true },
    ],
  },
  lab_catalog: {
    table: 'lab_catalog',
    label: 'Lab Catalog',
    group: 'Master Klinik',
    pk: ['id'],
    autoIdPrefix: 'lab',
    orderBy: 'id DESC',
    searchCols: ['id', 'code', 'name', 'unit'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'code', label: 'Kode', type: 'text', required: true },
      { name: 'name', label: 'Parameter Lab', type: 'text', required: true },
      { name: 'unit', label: 'Satuan', type: 'text', required: true, defaultValue: 'mg/dL' },
      { name: 'ref_min', label: 'Rujukan Min', type: 'number', required: true, defaultValue: 0 },
      { name: 'ref_max', label: 'Rujukan Max', type: 'number', required: true, defaultValue: 100 },
      { name: 'price', label: 'Tarif', type: 'currency', required: true, defaultValue: 50000 },
      { name: 'active', label: 'Aktif', type: 'boolean', defaultValue: true },
    ],
  },
  radiology_catalog: {
    table: 'radiology_catalog',
    label: 'Radiology Catalog',
    group: 'Master Klinik',
    pk: ['id'],
    autoIdPrefix: 'rad',
    orderBy: 'id DESC',
    searchCols: ['id', 'code', 'name'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'code', label: 'Kode', type: 'text', required: true },
      { name: 'name', label: 'Nama Pemeriksaan', type: 'text', required: true },
      { name: 'price', label: 'Tarif', type: 'currency', required: true, defaultValue: 150000 },
      { name: 'active', label: 'Aktif', type: 'boolean', defaultValue: true },
    ],
  },
  medicines: {
    table: 'medicines',
    label: 'Medicine',
    group: 'Master Klinik',
    pk: ['id'],
    autoIdPrefix: 'med',
    orderBy: 'id DESC',
    searchCols: ['id', 'code', 'name', 'unit'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'code', label: 'Kode', type: 'text', required: true },
      { name: 'name', label: 'Nama Obat', type: 'text', required: true },
      { name: 'unit', label: 'Satuan', type: 'text', required: true, defaultValue: 'Strip' },
      { name: 'stock', label: 'Stok', type: 'number', required: true, defaultValue: 20 },
      { name: 'min_stock', label: 'Stok Min', type: 'number', required: true, defaultValue: 10 },
      { name: 'price', label: 'Harga', type: 'currency', required: true, defaultValue: 15000 },
      { name: 'active', label: 'Aktif', type: 'boolean', defaultValue: true },
    ],
  },
  stock_mutations: {
    table: 'stock_mutations',
    label: 'Stock Mutation',
    group: 'Operasional & Klinis',
    pk: ['id'],
    autoIdPrefix: 'mut',
    orderBy: 'created_at DESC, id DESC',
    searchCols: ['id', 'medicine_id', 'medicine_name', 'type', 'note', 'actor'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'medicine_id', label: 'Medicine ID', type: 'text', required: true },
      { name: 'medicine_name', label: 'Nama Obat', type: 'text', required: true },
      { name: 'type', label: 'Tipe', type: 'select', options: ['IN', 'OUT'], required: true, defaultValue: 'IN' },
      { name: 'qty', label: 'Jumlah', type: 'number', required: true, defaultValue: 1 },
      { name: 'note', label: 'Catatan', type: 'text' },
      { name: 'actor', label: 'Petugas', type: 'text', required: true, defaultValue: 'Admin' },
      { name: 'created_at', label: 'Waktu', type: 'datetime', editable: false, hideInCreate: true },
    ],
  },
  patients: {
    table: 'patients',
    label: 'Patient',
    group: 'Operasional & Klinis',
    pk: ['id'],
    autoIdPrefix: 'pat',
    orderBy: 'created_at DESC, id DESC',
    searchCols: ['id', 'rm_number', 'nik', 'name', 'phone', 'payment_type'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'rm_number', label: 'No. RM', type: 'text', required: true },
      { name: 'nik', label: 'NIK', type: 'text' },
      { name: 'name', label: 'Nama Pasien', type: 'text', required: true },
      { name: 'gender', label: 'L/P', type: 'select', options: ['L', 'P'], defaultValue: 'L' },
      { name: 'birth_date', label: 'Tgl Lahir', type: 'date', defaultValue: '1990-01-01' },
      { name: 'phone', label: 'No. HP', type: 'text' },
      { name: 'address', label: 'Alamat', type: 'textarea', hideInTable: true },
      { name: 'payment_type', label: 'Jaminan', type: 'select', options: ['UMUM', 'BPJS', 'ASURANSI'], defaultValue: 'UMUM' },
      { name: 'allergies', label: 'Alergi (JSON)', type: 'json', defaultValue: [] },
      { name: 'active', label: 'Aktif', type: 'boolean', defaultValue: true },
      { name: 'deactivated_reason', label: 'Alasan Nonaktif', type: 'text', hideInTable: true },
      { name: 'created_at', label: 'Dibuat', type: 'datetime', editable: false, hideInCreate: true },
    ],
  },
  visits: {
    table: 'visits',
    label: 'Visit',
    group: 'Operasional & Klinis',
    pk: ['id'],
    autoIdPrefix: 'vis',
    orderBy: 'created_at DESC, id DESC',
    searchCols: ['id', 'queue_number', 'visit_date', 'patient_id', 'poli_id', 'status', 'complaint'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'queue_number', label: 'No. Antrean', type: 'text', required: true },
      { name: 'visit_date', label: 'Tanggal', type: 'date', required: true },
      { name: 'patient_id', label: 'Patient ID', type: 'text', required: true },
      { name: 'poli_id', label: 'Poli ID', type: 'text', required: true, defaultValue: 'poli-umum' },
      { name: 'doctor_id', label: 'Doctor ID', type: 'text', nullable: true },
      { name: 'status', label: 'Status', type: 'select', options: ['WAITING', 'CALLED', 'IN_EXAM', 'COMPLETED', 'CANCELLED'], defaultValue: 'WAITING' },
      { name: 'complaint', label: 'Keluhan', type: 'textarea' },
      { name: 'soap', label: 'SOAP (JSON)', type: 'json', defaultValue: {}, hideInTable: true },
      { name: 'odontogram', label: 'Odontogram (JSON)', type: 'json', defaultValue: {}, hideInTable: true },
      { name: 'selected_procedures', label: 'Procedures (JSON)', type: 'json', defaultValue: [], hideInTable: true },
      { name: 'cancelled_reason', label: 'Alasan Batal', type: 'text', hideInTable: true },
      { name: 'created_at', label: 'Dibuat', type: 'datetime', editable: false, hideInCreate: true },
    ],
  },
  lab_orders: {
    table: 'lab_orders',
    label: 'Lab Order',
    group: 'Operasional & Klinis',
    pk: ['id'],
    autoIdPrefix: 'lo',
    orderBy: 'created_at DESC, id DESC',
    searchCols: ['id', 'order_number', 'visit_id', 'patient_id', 'doctor_name', 'status'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'order_number', label: 'No. Order', type: 'text', required: true },
      { name: 'visit_id', label: 'Visit ID', type: 'text', required: true },
      { name: 'patient_id', label: 'Patient ID', type: 'text', required: true },
      { name: 'doctor_name', label: 'Dokter', type: 'text', required: true },
      { name: 'status', label: 'Status', type: 'select', options: ['PENDING', 'IN_PROGRESS', 'VALIDATED'], defaultValue: 'PENDING' },
      { name: 'notes', label: 'Catatan', type: 'textarea' },
      { name: 'items', label: 'Items (JSON)', type: 'json', defaultValue: [] },
      { name: 'validated_by', label: 'Divalidasi Oleh', type: 'text', nullable: true },
      { name: 'created_at', label: 'Dibuat', type: 'datetime', editable: false, hideInCreate: true },
    ],
  },
  radiology_orders: {
    table: 'radiology_orders',
    label: 'Radiology Order',
    group: 'Operasional & Klinis',
    pk: ['id'],
    autoIdPrefix: 'ro',
    orderBy: 'created_at DESC, id DESC',
    searchCols: ['id', 'order_number', 'visit_id', 'patient_id', 'exam_name', 'status'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'order_number', label: 'No. Order', type: 'text', required: true },
      { name: 'visit_id', label: 'Visit ID', type: 'text', required: true },
      { name: 'patient_id', label: 'Patient ID', type: 'text', required: true },
      { name: 'doctor_name', label: 'Dokter', type: 'text', required: true },
      { name: 'exam_id', label: 'Exam ID', type: 'text', required: true, defaultValue: 'rad-peri' },
      { name: 'exam_name', label: 'Pemeriksaan', type: 'text', required: true },
      { name: 'price', label: 'Tarif', type: 'currency', defaultValue: 120000 },
      { name: 'status', label: 'Status', type: 'select', options: ['PENDING', 'COMPLETED'], defaultValue: 'PENDING' },
      { name: 'clinical_note', label: 'Indikasi Klinis', type: 'textarea', hideInTable: true },
      { name: 'expertise', label: 'Ekspertise', type: 'textarea', hideInTable: true },
      { name: 'minio_object_key', label: 'MinIO Key', type: 'text', hideInTable: true },
      { name: 'created_at', label: 'Dibuat', type: 'datetime', editable: false, hideInCreate: true },
    ],
  },
  prescriptions: {
    table: 'prescriptions',
    label: 'Prescription',
    group: 'Operasional & Klinis',
    pk: ['id'],
    autoIdPrefix: 'rx',
    orderBy: 'created_at DESC, id DESC',
    searchCols: ['id', 'rx_number', 'visit_id', 'patient_id', 'doctor_name', 'status'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'rx_number', label: 'No. Resep', type: 'text', required: true },
      { name: 'visit_id', label: 'Visit ID', type: 'text', required: true },
      { name: 'patient_id', label: 'Patient ID', type: 'text', required: true },
      { name: 'doctor_name', label: 'Dokter', type: 'text', required: true },
      { name: 'status', label: 'Status', type: 'select', options: ['PENDING', 'DISPENSED'], defaultValue: 'PENDING' },
      { name: 'pharmacist_note', label: 'Catatan Apoteker', type: 'textarea' },
      { name: 'items', label: 'Items Obat (JSON)', type: 'json', defaultValue: [] },
      { name: 'dispensed_by', label: 'Diserahkan Oleh', type: 'text', nullable: true },
      { name: 'created_at', label: 'Dibuat', type: 'datetime', editable: false, hideInCreate: true },
    ],
  },
  invoices: {
    table: 'invoices',
    label: 'Invoice',
    group: 'Operasional & Klinis',
    pk: ['id'],
    autoIdPrefix: 'inv',
    orderBy: 'created_at DESC, id DESC',
    searchCols: ['id', 'invoice_number', 'visit_id', 'patient_id', 'status', 'payment_method'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'invoice_number', label: 'No. Invoice', type: 'text', required: true },
      { name: 'visit_id', label: 'Visit ID', type: 'text', required: true },
      { name: 'patient_id', label: 'Patient ID', type: 'text', required: true },
      { name: 'invoice_date', label: 'Tanggal', type: 'date', required: true },
      { name: 'status', label: 'Status', type: 'select', options: ['UNPAID', 'PAID'], defaultValue: 'UNPAID' },
      { name: 'discount', label: 'Diskon', type: 'currency', defaultValue: 0 },
      { name: 'payment_method', label: 'Metode', type: 'select', options: ['', 'TUNAI', 'QRIS', 'TRANSFER'], nullable: true },
      { name: 'paid_amount', label: 'Dibayar', type: 'currency', defaultValue: 0 },
      { name: 'change_amount', label: 'Kembalian', type: 'currency', defaultValue: 0 },
      { name: 'cashier_name', label: 'Kasir', type: 'text', nullable: true },
      { name: 'created_at', label: 'Dibuat', type: 'datetime', editable: false, hideInCreate: true },
    ],
  },
  audit_logs: {
    table: 'audit_logs',
    label: 'Audit Log',
    group: 'Keamanan & Audit',
    pk: ['id'],
    autoIdPrefix: 'aud',
    orderBy: 'timestamp DESC, id DESC',
    searchCols: ['id', 'actor', 'role', 'action', 'detail'],
    columns: [
      { name: 'id', label: 'ID', type: 'text', editable: false, hideInCreate: true },
      { name: 'timestamp', label: 'Waktu', type: 'datetime', editable: false, hideInCreate: true },
      { name: 'actor', label: 'Pelaku', type: 'text', required: true },
      { name: 'role', label: 'Role', type: 'text', required: true },
      { name: 'action', label: 'Aksi', type: 'text', required: true },
      { name: 'detail', label: 'Detail Aktivitas', type: 'textarea', required: true },
    ],
  },
  permissions: {
    table: 'permissions',
    label: 'Permission',
    group: 'Keamanan & Audit',
    pk: ['code'],
    orderBy: 'code DESC',
    searchCols: ['code', 'resource', 'action', 'label', 'description'],
    columns: [
      { name: 'code', label: 'Kode Izin', type: 'text', required: true, editable: false },
      { name: 'resource', label: 'Modul / Resource', type: 'text', required: true },
      { name: 'action', label: 'Aksi', type: 'select', options: ['CREATE', 'READ', 'UPDATE', 'DELETE'], required: true, defaultValue: 'READ' },
      { name: 'label', label: 'Label', type: 'text', required: true },
      { name: 'description', label: 'Deskripsi', type: 'textarea' },
    ],
  },
  role_permissions: {
    table: 'role_permissions',
    label: 'Role Permission',
    group: 'Keamanan & Audit',
    pk: ['role', 'permission_code'],
    orderBy: 'role ASC, permission_code ASC',
    searchCols: ['role', 'permission_code'],
    columns: [
      {
        name: 'role',
        label: 'Role',
        type: 'select',
        required: true,
        options: [
          'ADMIN',
          'RECEPTIONIST',
          'DOCTOR_GENERAL',
          'DOCTOR_DENTAL',
          'LAB_STAFF',
          'RADIOLOGY_STAFF',
          'PHARMACIST',
          'CASHIER',
        ],
        defaultValue: 'RECEPTIONIST',
      },
      { name: 'permission_code', label: 'Kode Permission', type: 'text', required: true },
    ],
  },
  user_permission_overrides: {
    table: 'user_permission_overrides',
    label: 'User Permission Overrides',
    group: 'Keamanan & Audit',
    pk: ['user_id', 'permission_code'],
    orderBy: 'updated_at DESC, user_id ASC',
    searchCols: ['user_id', 'permission_code', 'effect', 'updated_by'],
    columns: [
      { name: 'user_id', label: 'User ID', type: 'text', required: true },
      { name: 'permission_code', label: 'Kode Permission', type: 'text', required: true },
      { name: 'effect', label: 'Efek', type: 'select', options: ['ALLOW', 'DENY'], required: true, defaultValue: 'DENY' },
      { name: 'updated_by', label: 'Diubah Oleh', type: 'text', defaultValue: 'Admin' },
      { name: 'updated_at', label: 'Waktu Update', type: 'datetime', editable: false, hideInCreate: true },
    ],
  },
};

function coerceValue(col, raw) {
  if (raw === undefined) return undefined;
  if (raw === '' && col.nullable) return null;
  if (col.type === 'number' || col.type === 'currency') {
    if (raw === '' || raw === null) return 0;
    const n = Number(raw);
    return Number.isNaN(n) ? 0 : n;
  }
  if (col.type === 'boolean') {
    return raw === true || raw === 'true' || raw === 1 || raw === '1';
  }
  if (col.type === 'json') {
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return JSON.stringify(col.defaultValue ?? {});
      JSON.parse(trimmed); // validate JSON
      return trimmed;
    }
    return JSON.stringify(raw ?? col.defaultValue ?? {});
  }
  return raw === null ? null : String(raw);
}

// 1. Metadata + Row Counts for all 17 tables
router.get('/meta', async (_req, res) => {
  try {
    const entries = Object.values(TABLE_REGISTRY);
    const counts = await Promise.all(
      entries.map(async (def) => {
        const { rows } = await pool.query(`SELECT COUNT(*)::int AS cnt FROM ${def.table}`);
        return [def.table, rows[0].cnt];
      })
    );
    const countMap = Object.fromEntries(counts);

    return res.json({
      tables: entries.map((def) => ({
        table: def.table,
        label: def.label,
        group: def.group,
        pk: def.pk,
        columns: def.columns,
        count: countMap[def.table] ?? 0,
      })),
    });
  } catch (err) {
    console.error('[GET /admin/tables/meta]', err);
    return res.status(500).json({ message: 'Gagal memuat metadata tabel.' });
  }
});

// 2. Paginated Read (Default 20 newest rows per page + search)
router.get('/:table', async (req, res) => {
  try {
    const def = TABLE_REGISTRY[req.params.table];
    if (!def) return res.status(404).json({ message: 'Tabel tidak ditemukan dalam registri.' });

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;
    const q = String(req.query.q || '').trim();

    let whereSql = '';
    const params = [];
    if (q && def.searchCols?.length) {
      params.push(`%${q}%`);
      const clauses = def.searchCols.map((c) => `CAST(${c} AS TEXT) ILIKE $1`);
      whereSql = `WHERE (${clauses.join(' OR ')})`;
    }

    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS total FROM ${def.table} ${whereSql}`,
      params
    );
    const total = countRes.rows[0].total;

    const selectCols = def.columns
      .filter((c) => !c.virtual)
      .map((c) => c.name)
      .join(', ');

    const dataParams = [...params, limit, offset];
    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;

    const dataRes = await pool.query(
      `SELECT ${selectCols} FROM ${def.table} ${whereSql} ORDER BY ${def.orderBy} LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      dataParams
    );

    return res.json({
      table: def.table,
      label: def.label,
      pk: def.pk,
      columns: def.columns,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      rows: dataRes.rows,
    });
  } catch (err) {
    console.error('[GET /admin/tables/:table]', err);
    return res.status(500).json({ message: 'Gagal memuat data tabel.' });
  }
});

// 3. Admin CREATE record
router.post('/:table', async (req, res) => {
  try {
    const def = TABLE_REGISTRY[req.params.table];
    if (!def) return res.status(404).json({ message: 'Tabel tidak ditemukan.' });

    const body = req.body || {};
    const cols = [];
    const vals = [];
    const placeholders = [];

    if (def.autoIdPrefix && !body.id) {
      cols.push('id');
      vals.push(`${def.autoIdPrefix}-${Date.now()}`);
      placeholders.push(`$${vals.length}`);
    }

    for (const col of def.columns) {
      if (col.virtual) continue;
      if (col.name === 'id' && cols.includes('id')) continue;
      if (col.hideInCreate && body[col.name] === undefined) continue;

      const raw = body[col.name];
      if (raw === undefined) {
        if (col.required && col.defaultValue === undefined) {
          return res.status(400).json({ message: `Kolom "${col.label}" wajib diisi.` });
        }
        if (col.defaultValue !== undefined) {
          cols.push(col.name);
          vals.push(coerceValue(col, col.defaultValue));
          placeholders.push(col.type === 'json' ? `$${vals.length}::jsonb` : `$${vals.length}`);
        }
        continue;
      }

      cols.push(col.name);
      vals.push(coerceValue(col, raw));
      placeholders.push(col.type === 'json' ? `$${vals.length}::jsonb` : `$${vals.length}`);
    }

    // Special handling for users password -> password_hash
    if (def.table === 'users') {
      const plain = String(body.password || 'password123');
      const hash = await bcrypt.hash(plain, 10);
      cols.push('password_hash');
      vals.push(hash);
      placeholders.push(`$${vals.length}`);
    }

    const returnCols = def.columns.filter((c) => !c.virtual).map((c) => c.name).join(', ');
    const sql = `INSERT INTO ${def.table} (${cols.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING ${returnCols}`;
    const { rows } = await pool.query(sql, vals);

    if (def.table !== 'audit_logs') {
      await recordAudit(
        req.user,
        'ADMIN_TABLE_CREATE',
        `Menambah baris pada tabel ${def.table}: ${JSON.stringify(def.pk.map((k) => rows[0][k]))}`
      );
    }

    return res.status(201).json(rows[0]);
  } catch (err) {
    if (err instanceof SyntaxError) {
      return res.status(400).json({ message: 'Format JSON pada salah satu kolom tidak valid.' });
    }
    if (err.code === '23505') {
      return res.status(409).json({ message: 'Data duplikat: nilai unik / Primary Key sudah ada.' });
    }
    if (err.code === '23503') {
      return res.status(400).json({ message: `Referensi Foreign Key tidak ditemukan: ${err.detail || err.message}` });
    }
    console.error('[POST /admin/tables/:table]', err);
    return res.status(500).json({ message: err.message || 'Gagal menambah data.' });
  }
});

// 4. Admin UPDATE record (supports single & composite PKs)
router.put('/:table', async (req, res) => {
  try {
    const def = TABLE_REGISTRY[req.params.table];
    if (!def) return res.status(404).json({ message: 'Tabel tidak ditemukan.' });

    const { pk = {}, data = {} } = req.body || {};
    for (const pkCol of def.pk) {
      if (pk[pkCol] === undefined || pk[pkCol] === null || pk[pkCol] === '') {
        return res.status(400).json({ message: `Primary key "${pkCol}" diperlukan untuk update.` });
      }
    }

    const setClauses = [];
    const vals = [];

    for (const col of def.columns) {
      if (col.virtual || col.editable === false) continue;
      if (data[col.name] === undefined) continue;
      vals.push(coerceValue(col, data[col.name]));
      const ph = col.type === 'json' ? `$${vals.length}::jsonb` : `$${vals.length}`;
      setClauses.push(`${col.name} = ${ph}`);
    }

    if (def.table === 'users' && data.password && String(data.password).trim().length > 0) {
      const hash = await bcrypt.hash(String(data.password).trim(), 10);
      vals.push(hash);
      setClauses.push(`password_hash = $${vals.length}`);
    }

    if (def.table === 'user_permission_overrides') {
      setClauses.push('updated_at = NOW()');
    }

    if (setClauses.length === 0) {
      return res.status(400).json({ message: 'Tidak ada kolom yang diubah.' });
    }

    const whereClauses = def.pk.map((pkCol) => {
      vals.push(pk[pkCol]);
      return `${pkCol} = $${vals.length}`;
    });

    const returnCols = def.columns.filter((c) => !c.virtual).map((c) => c.name).join(', ');
    const sql = `UPDATE ${def.table} SET ${setClauses.join(', ')} WHERE ${whereClauses.join(' AND ')} RETURNING ${returnCols}`;
    const { rows } = await pool.query(sql, vals);
    if (!rows[0]) return res.status(404).json({ message: 'Baris data tidak ditemukan.' });

    if (def.table !== 'audit_logs') {
      await recordAudit(
        req.user,
        'ADMIN_TABLE_UPDATE',
        `Mengubah baris pada tabel ${def.table}: ${JSON.stringify(pk)}`
      );
    }

    return res.json(rows[0]);
  } catch (err) {
    if (err instanceof SyntaxError) {
      return res.status(400).json({ message: 'Format JSON pada salah satu kolom tidak valid.' });
    }
    if (err.code === '23505') {
      return res.status(409).json({ message: 'Konflik duplikasi data unik.' });
    }
    if (err.code === '23503') {
      return res.status(400).json({ message: `Referensi Foreign Key tidak valid: ${err.detail || err.message}` });
    }
    console.error('[PUT /admin/tables/:table]', err);
    return res.status(500).json({ message: err.message || 'Gagal mengubah data.' });
  }
});

// 5. Admin DELETE record (supports single & composite PKs)
router.delete('/:table', async (req, res) => {
  try {
    const def = TABLE_REGISTRY[req.params.table];
    if (!def) return res.status(404).json({ message: 'Tabel tidak ditemukan.' });

    const pk = req.body?.pk || {};
    for (const pkCol of def.pk) {
      if (pk[pkCol] === undefined || pk[pkCol] === null || pk[pkCol] === '') {
        return res.status(400).json({ message: `Primary key "${pkCol}" diperlukan untuk hapus.` });
      }
    }

    // Safety guardrail: prevent deleting currently logged-in Admin account
    if (def.table === 'users' && pk.id === req.user.id) {
      return res.status(409).json({
        message: 'Tidak dapat menghapus akun Admin yang sedang aktif digunakan login.',
      });
    }

    const vals = [];
    const whereClauses = def.pk.map((pkCol) => {
      vals.push(pk[pkCol]);
      return `${pkCol} = $${vals.length}`;
    });

    const result = await pool.query(
      `DELETE FROM ${def.table} WHERE ${whereClauses.join(' AND ')}`,
      vals
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Baris data tidak ditemukan.' });
    }

    if (def.table !== 'audit_logs') {
      await recordAudit(
        req.user,
        'ADMIN_TABLE_DELETE',
        `Menghapus baris pada tabel ${def.table}: ${JSON.stringify(pk)}`
      );
    }

    return res.json({ deleted: true, pk });
  } catch (err) {
    if (err.code === '23503') {
      return res.status(409).json({
        message:
          'Data tidak bisa dihapus karena masih direferensikan oleh tabel lain. Hapus data anak terkait atau nonaktifkan (active = false).',
      });
    }
    console.error('[DELETE /admin/tables/:table]', err);
    return res.status(500).json({ message: err.message || 'Gagal menghapus data.' });
  }
});

export default router;
