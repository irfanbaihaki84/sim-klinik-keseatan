-- ============================================================================
-- SIMKLINIK SEHAT HARMONI — POSTGRESQL SCHEMA (MVP)
-- ============================================================================

CREATE TABLE IF NOT EXISTS polis (
  id TEXT PRIMARY KEY,
  code VARCHAR(10) NOT NULL,
  name VARCHAR(100) NOT NULL,
  consultation_fee INTEGER NOT NULL DEFAULT 75000,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username VARCHAR(60) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name VARCHAR(120) NOT NULL,
  role VARCHAR(30) NOT NULL,
  poli_id TEXT REFERENCES polis(id) ON DELETE SET NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS procedures (
  id TEXT PRIMARY KEY,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(150) NOT NULL,
  poli_id TEXT REFERENCES polis(id) ON DELETE SET NULL,
  price INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS lab_catalog (
  id TEXT PRIMARY KEY,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(150) NOT NULL,
  unit VARCHAR(30) NOT NULL,
  ref_min NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ref_max NUMERIC(10, 2) NOT NULL DEFAULT 100,
  price INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS radiology_catalog (
  id TEXT PRIMARY KEY,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(150) NOT NULL,
  price INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS medicines (
  id TEXT PRIMARY KEY,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(150) NOT NULL,
  unit VARCHAR(30) NOT NULL DEFAULT 'Strip',
  stock INTEGER NOT NULL DEFAULT 0,
  min_stock INTEGER NOT NULL DEFAULT 10,
  price INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS stock_mutations (
  id TEXT PRIMARY KEY,
  medicine_id TEXT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  medicine_name VARCHAR(150) NOT NULL,
  type VARCHAR(10) NOT NULL,
  qty INTEGER NOT NULL,
  note TEXT DEFAULT '',
  actor VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  rm_number VARCHAR(30) UNIQUE NOT NULL,
  nik VARCHAR(30) DEFAULT '',
  name VARCHAR(150) NOT NULL,
  gender VARCHAR(5) NOT NULL DEFAULT 'L',
  birth_date VARCHAR(20) DEFAULT '1990-01-01',
  phone VARCHAR(30) DEFAULT '',
  address TEXT DEFAULT '',
  payment_type VARCHAR(20) NOT NULL DEFAULT 'UMUM',
  allergies JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS visits (
  id TEXT PRIMARY KEY,
  queue_number VARCHAR(20) NOT NULL,
  visit_date VARCHAR(15) NOT NULL,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  poli_id TEXT NOT NULL REFERENCES polis(id),
  doctor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'WAITING',
  complaint TEXT DEFAULT '',
  soap JSONB NOT NULL DEFAULT '{}'::jsonb,
  odontogram JSONB NOT NULL DEFAULT '{}'::jsonb,
  selected_procedures JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lab_orders (
  id TEXT PRIMARY KEY,
  order_number VARCHAR(30) UNIQUE NOT NULL,
  visit_id TEXT NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  doctor_name VARCHAR(120) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  notes TEXT DEFAULT '',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  validated_by VARCHAR(120),
  validated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS radiology_orders (
  id TEXT PRIMARY KEY,
  order_number VARCHAR(30) UNIQUE NOT NULL,
  visit_id TEXT NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  doctor_name VARCHAR(120) NOT NULL,
  exam_id TEXT NOT NULL,
  exam_name VARCHAR(150) NOT NULL,
  price INTEGER NOT NULL DEFAULT 0,
  clinical_note TEXT DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  minio_object_key TEXT DEFAULT '',
  file_name VARCHAR(255) DEFAULT '',
  file_type VARCHAR(80) DEFAULT '',
  expertise TEXT DEFAULT '',
  completed_by VARCHAR(120),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS prescriptions (
  id TEXT PRIMARY KEY,
  rx_number VARCHAR(30) UNIQUE NOT NULL,
  visit_id TEXT NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  doctor_name VARCHAR(120) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  pharmacist_note TEXT DEFAULT '',
  dispensed_by VARCHAR(120),
  dispensed_at TIMESTAMPTZ,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  invoice_number VARCHAR(30) UNIQUE NOT NULL,
  visit_id TEXT UNIQUE NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  invoice_date VARCHAR(15) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
  discount INTEGER NOT NULL DEFAULT 0,
  payment_method VARCHAR(20),
  paid_amount INTEGER NOT NULL DEFAULT 0,
  change_amount INTEGER NOT NULL DEFAULT 0,
  cashier_name VARCHAR(120),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor VARCHAR(120) NOT NULL,
  role VARCHAR(30) NOT NULL,
  action VARCHAR(60) NOT NULL,
  detail TEXT NOT NULL
);

-- Granular CRUD Permissions & Per-User Overrides
CREATE TABLE IF NOT EXISTS permissions (
  code TEXT PRIMARY KEY,
  resource VARCHAR(60) NOT NULL,
  action VARCHAR(20) NOT NULL,
  label VARCHAR(150) NOT NULL,
  description TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role VARCHAR(30) NOT NULL,
  permission_code TEXT NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  PRIMARY KEY (role, permission_code)
);

CREATE TABLE IF NOT EXISTS user_permission_overrides (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_code TEXT NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  effect VARCHAR(10) NOT NULL CHECK (effect IN ('ALLOW', 'DENY')),
  updated_by VARCHAR(120) DEFAULT 'System',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, permission_code)
);

-- Safe soft-delete / void columns for existing tables
ALTER TABLE patients ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS deactivated_reason TEXT DEFAULT '';
ALTER TABLE visits ADD COLUMN IF NOT EXISTS cancelled_reason TEXT DEFAULT '';
ALTER TABLE visits ADD COLUMN IF NOT EXISTS cancelled_by VARCHAR(120);
ALTER TABLE visits ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_visits_date_poli ON visits(visit_date, poli_id);
CREATE INDEX IF NOT EXISTS idx_lab_orders_visit ON lab_orders(visit_id);
CREATE INDEX IF NOT EXISTS idx_rad_orders_visit ON radiology_orders(visit_id);
CREATE INDEX IF NOT EXISTS idx_rx_visit ON prescriptions(visit_id);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_logs(timestamp DESC);
