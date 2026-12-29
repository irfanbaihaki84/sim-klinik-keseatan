import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FlaskConical, Printer, ClipboardEdit, Eye } from 'lucide-react';
import apiClient from '@/shared/api/client.js';
import { formatDateTime } from '@/shared/utils/formatDate.js';
import { Button, Table, StatusBadge, EmptyState } from '@/shared/components/index.js';
import LabResultModal from './LabResultModal.jsx';

export default function LabQueuePage() {
  const queryClient = useQueryClient();
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [printOrder, setPrintOrder] = useState(null);

  const { data: orders = [] } = useQuery({
    queryKey: ['lab-orders'],
    queryFn: async () => (await apiClient.get('/lab-orders')).data,
  });

  const saveResultMut = useMutation({
    mutationFn: ({ orderId, items, validate }) =>
      apiClient.put(`/lab-orders/${orderId}/results`, { items, validate }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lab-orders'] });
    },
  });

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Antrean Laboratorium</h1>
          <p className="text-xs text-slate-500">
            Input nilai hasil terhadap nilai rujukan, tandai abnormal otomatis, validasi, &amp; cetak
            hasil.
          </p>
        </div>
        <div className="flex gap-2 text-xs">
          <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 font-bold text-amber-800">
            Menunggu: {orders.filter((o) => o.status !== 'VALIDATED').length}
          </span>
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-bold text-emerald-800">
            Tervalidasi: {orders.filter((o) => o.status === 'VALIDATED').length}
          </span>
        </div>
      </div>

      <div className="no-print">
        <Table
          data={orders}
          columns={[
            {
              key: 'orderNumber',
              label: 'No. Order',
              render: (o) => <span className="font-mono text-xs font-bold text-clinic-800">{o.orderNumber}</span>,
            },
            {
              key: 'patient',
              label: 'Pasien & Alergi',
              render: (o) => (
                <div>
                  <strong className="block text-sm text-slate-900">{o.patientSummary?.name}</strong>
                  <span className="text-xs text-slate-500">
                    {o.patientSummary?.rmNumber}
                    {o.patientSummary?.allergies?.length ? (
                      <span className="ml-1.5 font-semibold text-red-600">
                        • Alergi: {o.patientSummary.allergies.join(', ')}
                      </span>
                    ) : null}
                  </span>
                </div>
              ),
            },
            {
              key: 'items',
              label: 'Parameter Pemeriksaan',
              render: (o) => (
                <div className="flex flex-wrap gap-1">
                  {o.items.map((it) => (
                    <span
                      key={it.catalogId}
                      className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                    >
                      {it.name}
                    </span>
                  ))}
                </div>
              ),
            },
            { key: 'doctorName', label: 'Dokter Pengirim' },
            {
              key: 'status',
              label: 'Status',
              render: (o) => <StatusBadge status={o.status} />,
            },
            {
              key: 'actions',
              label: 'Aksi',
              headerClass: 'text-right',
              cellClass: 'text-right',
              render: (o) => (
                <div className="flex justify-end gap-1.5">
                  <Button
                    size="xs"
                    variant={o.status === 'VALIDATED' ? 'secondary' : 'primary'}
                    onClick={() => {
                      setPrintOrder(o);
                      setSelectedOrder(o);
                    }}
                  >
                    {o.status === 'VALIDATED' ? (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Lihat Hasil
                      </>
                    ) : (
                      <>
                        <ClipboardEdit className="h-3.5 w-3.5" />
                        Input Hasil
                      </>
                    )}
                  </Button>
                  {o.status === 'VALIDATED' && (
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setPrintOrder(o);
                        window.setTimeout(() => window.print(), 100);
                      }}
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Cetak
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
          emptyState={
            <EmptyState
              icon={FlaskConical}
              title="Belum ada order laboratorium"
              description="Order lab dari Dokter Umum atau Dokter Gigi akan muncul otomatis di sini."
            />
          }
        />
      </div>

      {/* Modal Input / Validasi */}
      <LabResultModal
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onSave={(payload) => saveResultMut.mutateAsync(payload)}
        isSaving={saveResultMut.isPending}
      />

      {/* Printable Lab Result Document */}
      {printOrder && (
        <div className="print-only p-4 text-sm text-black">
          <div className="border-b-2 border-black pb-3 text-center">
            <h2 className="text-lg font-bold">KLINIK SEHAT HARMONI — HASIL LABORATORIUM</h2>
            <p className="text-xs">Jl. Kesehatan Raya No. 48, Kebayoran Baru, Jakarta Selatan</p>
          </div>
          <div className="my-4 grid grid-cols-2 gap-2 text-xs">
            <div>
              <strong>No. Order:</strong> {printOrder.orderNumber}
            </div>
            <div>
              <strong>Pasien:</strong> {printOrder.patientSummary?.name} ({printOrder.patientSummary?.rmNumber})
            </div>
            <div>
              <strong>Dokter Pengirim:</strong> {printOrder.doctorName}
            </div>
            <div>
              <strong>Divalidasi:</strong> {formatDateTime(printOrder.validatedAt)} oleh {printOrder.validatedBy}
            </div>
          </div>
          <table className="w-full border-collapse border border-black text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-black p-2 text-left">Parameter</th>
                <th className="border border-black p-2 text-left">Hasil</th>
                <th className="border border-black p-2 text-left">Satuan</th>
                <th className="border border-black p-2 text-left">Nilai Rujukan</th>
                <th className="border border-black p-2 text-left">Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {printOrder.items.map((it) => (
                <tr key={it.catalogId}>
                  <td className="border border-black p-2">{it.name}</td>
                  <td className="border border-black p-2 font-bold">{it.value || '-'}</td>
                  <td className="border border-black p-2">{it.unit}</td>
                  <td className="border border-black p-2">
                    {it.refMin} – {it.refMax}
                  </td>
                  <td className="border border-black p-2 font-bold">{it.flag || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
