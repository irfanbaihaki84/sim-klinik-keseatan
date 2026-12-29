import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Users, Wallet, Clock, AlertTriangle, ShieldCheck } from 'lucide-react';
import apiClient from '@/shared/api/client.js';
import { formatCurrency } from '@/shared/utils/formatCurrency.js';
import { formatDateTime, todayIso } from '@/shared/utils/formatDate.js';
import { Button, Input, Table, StatusBadge, EmptyState } from '@/shared/components/index.js';

function exportTransactionsToCsv(transactions) {
  const headers = [
    'No Invoice',
    'Tanggal',
    'No RM',
    'Pasien',
    'Poli',
    'Subtotal',
    'Diskon',
    'Total',
    'Metode Bayar',
    'Status',
  ];
  const rows = transactions.map((t) => [
    t.invoiceNumber,
    t.date,
    t.patient?.rmNumber || '',
    `"${t.patient?.name || ''}"`,
    t.poliName,
    t.subtotal,
    t.discount,
    t.total,
    t.paymentMethod || '-',
    t.status,
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rekap-transaksi-klinik-${todayIso()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function DailyReportPage() {
  const [fromDate, setFromDate] = useState(todayIso());
  const [toDate, setToDate] = useState(todayIso());

  const { data } = useQuery({
    queryKey: ['admin-reports', fromDate, toDate],
    queryFn: async () =>
      (await apiClient.get(`/admin/reports?from=${fromDate}&to=${toDate}`)).data,
  });

  const kpis = data?.kpis || {
    totalVisits: 0,
    completedVisits: 0,
    totalRevenue: 0,
    pendingRevenue: 0,
    paidCount: 0,
    lowStockCount: 0,
  };
  const transactions = data?.transactions || [];
  const auditLogs = data?.auditLogs || [];

  const KPI_CARDS = [
    {
      label: 'Total Kunjungan',
      value: `${kpis.totalVisits} pasien`,
      sub: `${kpis.completedVisits} selesai periksa`,
      icon: Users,
      tone: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Omzet Lunas',
      value: formatCurrency(kpis.totalRevenue),
      sub: `${kpis.paidCount} transaksi lunas`,
      icon: Wallet,
      tone: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Tagihan Menunggu',
      value: formatCurrency(kpis.pendingRevenue),
      sub: 'Belum dilunasi di Kasir',
      icon: Clock,
      tone: 'bg-orange-50 text-orange-700',
    },
    {
      label: 'Obat Stok Minimum',
      value: `${kpis.lowStockCount} item`,
      sub: 'Perlu restok farmasi',
      icon: AlertTriangle,
      tone: 'bg-red-50 text-red-700',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Date Filter */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Laporan Harian &amp; Audit Log</h1>
          <p className="text-xs text-slate-500">
            Ringkasan KPI operasional, rekap transaksi harian, ekspor CSV, dan jejak audit sistem.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <Input
            label="Dari Tanggal"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
          <Input
            label="Sampai Tanggal"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
          <Button
            variant="outline"
            disabled={transactions.length === 0}
            onClick={() => exportTransactionsToCsv(transactions)}
          >
            <Download className="h-4 w-4" />
            Ekspor CSV
          </Button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {KPI_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">{card.label}</span>
                <span className={`grid h-9 w-9 place-items-center rounded-xl ${card.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold text-slate-900">{card.value}</p>
              <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Transactions Recap Table */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900">
          Rekap Transaksi ({transactions.length})
        </h2>
        <Table
          data={transactions}
          columns={[
            {
              key: 'invoiceNumber',
              label: 'No. Invoice',
              render: (t) => <span className="font-mono text-xs font-bold text-clinic-800">{t.invoiceNumber}</span>,
            },
            { key: 'date', label: 'Tanggal' },
            {
              key: 'patient',
              label: 'Pasien',
              render: (t) => (
                <div>
                  <strong className="block text-sm text-slate-900">{t.patient?.name}</strong>
                  <span className="text-xs text-slate-500">{t.poliName}</span>
                </div>
              ),
            },
            { key: 'total', label: 'Total', render: (t) => <strong>{formatCurrency(t.total)}</strong> },
            { key: 'paymentMethod', label: 'Metode', render: (t) => t.paymentMethod || '-' },
            { key: 'status', label: 'Status', render: (t) => <StatusBadge status={t.status} /> },
          ]}
          emptyState={
            <EmptyState
              title="Belum ada transaksi pada rentang tanggal ini"
              description="Ubah rentang tanggal atau selesaikan pemeriksaan & pembayaran di Kasir."
            />
          }
        />
      </section>

      {/* Immutable Audit Log */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-clinic-700" />
          <h2 className="text-sm font-bold text-slate-900">Audit Log Aktivitas Sistem</h2>
        </div>
        <Table
          data={auditLogs}
          columns={[
            {
              key: 'timestamp',
              label: 'Waktu',
              render: (a) => <span className="text-xs text-slate-500">{formatDateTime(a.timestamp)}</span>,
            },
            { key: 'actor', label: 'Pengguna', render: (a) => <strong>{a.actor}</strong> },
            {
              key: 'role',
              label: 'Peran',
              render: (a) => <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px]">{a.role}</code>,
            },
            {
              key: 'action',
              label: 'Aksi',
              render: (a) => <span className="font-mono text-xs font-bold text-clinic-800">{a.action}</span>,
            },
            { key: 'detail', label: 'Rincian Aktivitas' },
          ]}
        />
      </section>
    </div>
  );
}
