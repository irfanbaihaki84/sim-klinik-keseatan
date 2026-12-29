export const ROLES = {
  ADMIN: 'ADMIN',
  RECEPTIONIST: 'RECEPTIONIST',
  DOCTOR_GENERAL: 'DOCTOR_GENERAL',
  DOCTOR_DENTAL: 'DOCTOR_DENTAL',
  LAB_STAFF: 'LAB_STAFF',
  RADIOLOGY_STAFF: 'RADIOLOGY_STAFF',
  PHARMACIST: 'PHARMACIST',
  CASHIER: 'CASHIER',
};

export const ROLE_META = {
  ADMIN: {
    label: 'Admin Klinik',
    defaultRoute: '/admin/reports',
    summary: 'Master data, kelola user, laporan omzet & audit log',
    restriction: 'Tidak mengubah hasil medis yang sudah divalidasi',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
  },
  RECEPTIONIST: {
    label: 'Resepsionis',
    defaultRoute: '/reception',
    summary: 'Data pasien, registrasi kunjungan, monitor antrean',
    restriction: 'Tidak melihat catatan SOAP detail maupun hasil lab sensitif',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  DOCTOR_GENERAL: {
    label: 'Dokter Umum',
    defaultRoute: '/doctor/general',
    summary: 'Antrean Poli Umum, SOAP, ICD-10, order Lab/Rad/Resep',
    restriction: 'Tidak validasi hasil lab atau menyerahkan obat',
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-200',
  },
  DOCTOR_DENTAL: {
    label: 'Dokter Gigi',
    defaultRoute: '/doctor/dental',
    summary: 'Antrean Poli Gigi, SOAP + Odontogram, order Lab/Rad/Resep',
    restriction: 'Fokus antrean Poli Gigi; tidak validasi lab atau serah obat',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  LAB_STAFF: {
    label: 'Staf Laboratorium',
    defaultRoute: '/lab',
    summary: 'Antrean order lab, input hasil, validasi & cetak hasil',
    restriction: 'Hanya melihat order lab & alergi terkait, bukan seluruh rekam medis',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  RADIOLOGY_STAFF: {
    label: 'Staf Radiologi',
    defaultRoute: '/radiology',
    summary: 'Antrean order radiologi, unggah citra MinIO, catatan hasil',
    restriction: 'Terbatas pada order radiologi & alergi pasien terkait',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  PHARMACIST: {
    label: 'Apoteker / Farmasi',
    defaultRoute: '/pharmacy',
    summary: 'Antrean resep, konfirmasi serah obat, mutasi stok masuk',
    restriction: 'Tidak mengubah isi resep dokter (hanya status dispensing/catatan)',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
  CASHIER: {
    label: 'Kasir / Billing',
    defaultRoute: '/cashier',
    summary: 'Daftar tagihan siap bayar, proses bayar, cetak invoice',
    restriction: 'Tidak mengubah rincian klinis, hanya menutup transaksi pembayaran',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
  },
};

export function getDefaultRouteForRole(role) {
  return ROLE_META[role]?.defaultRoute || '/login';
}

export const SIDEBAR_NAV = [
  {
    to: '/reception',
    label: 'Pendaftaran & Antrean',
    roles: [ROLES.RECEPTIONIST],
    icon: 'Users',
  },
  {
    to: '/doctor/general',
    label: 'Poli Umum (SOAP)',
    roles: [ROLES.DOCTOR_GENERAL],
    icon: 'Stethoscope',
  },
  {
    to: '/doctor/dental',
    label: 'Poli Gigi & Odontogram',
    roles: [ROLES.DOCTOR_DENTAL],
    icon: 'Smile',
  },
  {
    to: '/lab',
    label: 'Antrean Laboratorium',
    roles: [ROLES.LAB_STAFF],
    icon: 'FlaskConical',
  },
  {
    to: '/radiology',
    label: 'Antrean Radiologi',
    roles: [ROLES.RADIOLOGY_STAFF],
    icon: 'ScanLine',
  },
  {
    to: '/pharmacy',
    label: 'Farmasi & Stok Obat',
    roles: [ROLES.PHARMACIST],
    icon: 'Pill',
  },
  {
    to: '/cashier',
    label: 'Kasir & Tagihan',
    roles: [ROLES.CASHIER],
    icon: 'Receipt',
  },
  {
    to: '/admin/reports',
    label: 'Laporan Harian & Audit',
    roles: [ROLES.ADMIN],
    icon: 'BarChart3',
  },
  {
    to: '/admin/master',
    label: 'Master Data Klinik',
    roles: [ROLES.ADMIN],
    icon: 'Database',
  },
  {
    to: '/queue-display',
    label: 'Layar TV Antrean',
    roles: [
      ROLES.ADMIN,
      ROLES.RECEPTIONIST,
      ROLES.DOCTOR_GENERAL,
      ROLES.DOCTOR_DENTAL,
    ],
    icon: 'Tv',
    openInNewTab: false,
  },
];
