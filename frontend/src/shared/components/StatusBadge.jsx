const STATUS_STYLES = {
  WAITING: { label: 'Menunggu', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  CALLED: { label: 'Dipanggil', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  IN_EXAM: { label: 'Diperiksa', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  COMPLETED: { label: 'Selesai', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  CANCELLED: { label: 'Dibatalkan (Void)', cls: 'bg-red-50 text-red-700 border-red-200' },
  PENDING: { label: 'Menunggu', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  IN_PROGRESS: { label: 'Diproses', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  VALIDATED: { label: 'Tervalidasi', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  DISPENSED: { label: 'Diserahkan', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  UNPAID: { label: 'Belum Bayar', cls: 'bg-orange-100 text-orange-800 border-orange-200' },
  PAID: { label: 'Lunas', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  HIGH: { label: 'TINGGI (H)', cls: 'bg-red-100 text-red-800 border-red-200' },
  LOW: { label: 'RENDAH (L)', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  NORMAL: { label: 'Normal', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  ACTIVE: { label: 'Aktif', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  INACTIVE: { label: 'Nonaktif', cls: 'bg-slate-100 text-slate-500 border-slate-200' },
  LOW_STOCK: { label: 'Stok Menipis', cls: 'bg-red-100 text-red-700 border-red-200' },
  IN: { label: 'Masuk', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  OUT: { label: 'Keluar', cls: 'bg-rose-100 text-rose-800 border-rose-200' },
};

export default function StatusBadge({ status, labelOverride }) {
  const cfg = STATUS_STYLES[status] || {
    label: status || '-',
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${cfg.cls}`}
    >
      {labelOverride || cfg.label}
    </span>
  );
}
