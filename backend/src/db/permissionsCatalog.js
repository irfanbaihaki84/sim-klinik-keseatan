export const PERMISSION_CATALOG = [
  // Pasien
  { code: 'patients:read', resource: 'Pasien', action: 'READ', label: 'Lihat Data Pasien', description: 'Mencari dan melihat profil dasar pasien' },
  { code: 'patients:create', resource: 'Pasien', action: 'CREATE', label: 'Daftar Pasien Baru', description: 'Membuat rekam medis (RM) pasien baru' },
  { code: 'patients:update', resource: 'Pasien', action: 'UPDATE', label: 'Ubah Data Pasien', description: 'Memperbarui demografi, jaminan & alergi pasien' },
  { code: 'patients:delete', resource: 'Pasien', action: 'DELETE', label: 'Nonaktifkan Pasien', description: 'Soft-delete/nonaktifkan pasien dengan alasan wajib' },

  // Kunjungan & Antrean
  { code: 'visits:read', resource: 'Kunjungan', action: 'READ', label: 'Lihat Antrean Kunjungan', description: 'Memantau daftar antrean kunjungan poli' },
  { code: 'visits:create', resource: 'Kunjungan', action: 'CREATE', label: 'Buat Kunjungan Baru', description: 'Mendaftarkan kunjungan & nomor antrean poli' },
  { code: 'visits:update', resource: 'Kunjungan', action: 'UPDATE', label: 'Panggil Antrean', description: 'Memanggil antrean ke Layar TV' },
  { code: 'visits:delete', resource: 'Kunjungan', action: 'DELETE', label: 'Batalkan Kunjungan (Void)', description: 'Soft-cancel kunjungan sebelum pemeriksaan selesai' },

  // Rekam Medis SOAP & Odontogram
  { code: 'soap:read', resource: 'Rekam Medis (SOAP)', action: 'READ', label: 'Baca SOAP & Odontogram', description: 'Melihat catatan klinis detail & odontogram' },
  { code: 'soap:update', resource: 'Rekam Medis (SOAP)', action: 'UPDATE', label: 'Isi SOAP, ICD-10 & Selesai', description: 'Menyimpan SOAP/odontogram (terkunci setelah COMPLETED)' },

  // Laboratorium
  { code: 'lab:read', resource: 'Laboratorium', action: 'READ', label: 'Lihat Order & Hasil Lab', description: 'Melihat antrean dan hasil laboratorium' },
  { code: 'lab:create', resource: 'Laboratorium', action: 'CREATE', label: 'Kirim Order Lab', description: 'Membuat permintaan pemeriksaan laboratorium' },
  { code: 'lab:update', resource: 'Laboratorium', action: 'UPDATE', label: 'Input & Validasi Hasil Lab', description: 'Mengisi nilai hasil & validasi permanen (🔒)' },

  // Radiologi
  { code: 'radiology:read', resource: 'Radiologi', action: 'READ', label: 'Lihat Order & Citra Rad', description: 'Melihat antrean order & hasil radiologi' },
  { code: 'radiology:create', resource: 'Radiologi', action: 'CREATE', label: 'Kirim Order Radiologi', description: 'Membuat permintaan pemeriksaan radiologi' },
  { code: 'radiology:update', resource: 'Radiologi', action: 'UPDATE', label: 'Unggah MinIO & Ekspertise', description: 'Mengunggah citra & menyelesaikan ekspertise (🔒)' },

  // Farmasi
  { code: 'pharmacy:read', resource: 'Farmasi', action: 'READ', label: 'Lihat Resep & Stok Obat', description: 'Melihat antrean resep dan ketersediaan stok' },
  { code: 'prescriptions:create', resource: 'Farmasi', action: 'CREATE', label: 'Buat Resep Dokter', description: 'Mengirim e-resep baru dari pemeriksaan dokter' },
  { code: 'stock:create', resource: 'Farmasi', action: 'CREATE', label: 'Catat Stok Masuk', description: 'Menambah mutasi stok masuk inventori farmasi' },
  { code: 'pharmacy:update', resource: 'Farmasi', action: 'UPDATE', label: 'Serah Obat (Potong Stok)', description: 'Konfirmasi serah obat & potong stok otomatis (🔒)' },

  // Kasir / Billing
  { code: 'invoices:read', resource: 'Kasir & Tagihan', action: 'READ', label: 'Lihat Tagihan', description: 'Melihat rincian tagihan terpadu kunjungan' },
  { code: 'invoices:update', resource: 'Kasir & Tagihan', action: 'UPDATE', label: 'Proses Bayar & Diskon', description: 'Menerima pembayaran & melunasi invoice (🔒)' },

  // Master Data & Admin
  { code: 'master:read', resource: 'Admin & Master', action: 'READ', label: 'Baca Katalog Master', description: 'Membaca katalog poli, tindakan, obat, & lab' },
  { code: 'master:create', resource: 'Admin & Master', action: 'CREATE', label: 'Tambah Data Master', description: 'Menambah user, poli, tarif, obat, & katalog lab' },
  { code: 'master:update', resource: 'Admin & Master', action: 'UPDATE', label: 'Ubah / Nonaktifkan Master', description: 'Toggle aktif/nonaktif & reset password user' },
  { code: 'reports:read', resource: 'Admin & Master', action: 'READ', label: 'Laporan Harian & Audit', description: 'Melihat KPI omzet, ekspor CSV & audit log' },
  { code: 'permissions:manage', resource: 'Admin & Master', action: 'UPDATE', label: 'Kelola Hak Akses CRUD', description: 'Mengatur matriks role & override izin per user' },
];

export const DEFAULT_ROLE_PERMISSIONS = {
  ADMIN: [
    'patients:read',
    'visits:read',
    'invoices:read',
    'master:read',
    'master:create',
    'master:update',
    'reports:read',
    'permissions:manage',
    'stock:create',
    'pharmacy:read',
  ],
  RECEPTIONIST: [
    'patients:read',
    'patients:create',
    'patients:update',
    'patients:delete',
    'visits:read',
    'visits:create',
    'visits:update',
    'visits:delete',
    'master:read',
  ],
  DOCTOR_GENERAL: [
    'patients:read',
    'visits:read',
    'visits:update',
    'soap:read',
    'soap:update',
    'lab:read',
    'lab:create',
    'radiology:read',
    'radiology:create',
    'pharmacy:read',
    'prescriptions:create',
    'master:read',
  ],
  DOCTOR_DENTAL: [
    'patients:read',
    'visits:read',
    'visits:update',
    'soap:read',
    'soap:update',
    'lab:read',
    'lab:create',
    'radiology:read',
    'radiology:create',
    'pharmacy:read',
    'prescriptions:create',
    'master:read',
  ],
  LAB_STAFF: [
    'lab:read',
    'lab:update',
    'master:read',
  ],
  RADIOLOGY_STAFF: [
    'radiology:read',
    'radiology:update',
    'master:read',
  ],
  PHARMACIST: [
    'pharmacy:read',
    'stock:create',
    'pharmacy:update',
    'master:read',
  ],
  CASHIER: [
    'invoices:read',
    'invoices:update',
    'master:read',
  ],
};
