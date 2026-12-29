import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Pill, PackagePlus, CheckCircle2, AlertTriangle, ShieldAlert } from 'lucide-react';
import apiClient from '@/shared/api/client.js';
import { formatDateTime } from '@/shared/utils/formatDate.js';
import { Button, Input, Table, StatusBadge, EmptyState } from '@/shared/components/index.js';
import StockEntryModal from './StockEntryModal.jsx';

export default function PharmacyPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('queue');
  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [notesByRx, setNotesByRx] = useState({});
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const { data: prescriptions = [] } = useQuery({
    queryKey: ['prescriptions'],
    queryFn: async () => (await apiClient.get('/prescriptions')).data,
  });

  const { data: master } = useQuery({
    queryKey: ['master-all'],
    queryFn: async () => (await apiClient.get('/master/all')).data,
  });

  const { data: mutations = [] } = useQuery({
    queryKey: ['stock-mutations'],
    queryFn: async () => (await apiClient.get('/pharmacy/stock-mutations')).data,
  });

  const dispenseMut = useMutation({
    mutationFn: ({ rxId, pharmacistNote }) =>
      apiClient.post(`/prescriptions/${rxId}/dispense`, { pharmacistNote }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['prescriptions'] });
      queryClient.invalidateQueries({ queryKey: ['master-all'] });
      queryClient.invalidateQueries({ queryKey: ['stock-mutations'] });
      setFeedback({
        type: 'success',
        text: `Resep ${res.data.rxNumber} berhasil diserahkan & stok otomatis terpotong.`,
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Gagal menyerahkan obat.',
      });
    },
  });

  const stockInMut = useMutation({
    mutationFn: (payload) => apiClient.post('/pharmacy/stock-in', payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['master-all'] });
      queryClient.invalidateQueries({ queryKey: ['prescriptions'] });
      queryClient.invalidateQueries({ queryKey: ['stock-mutations'] });
      setFeedback({
        type: 'success',
        text: `Stok ${res.data.medicine.name} diperbarui menjadi ${res.data.medicine.stock} ${res.data.medicine.unit}.`,
      });
    },
  });

  const medicines = master?.medicines || [];
  const lowStockMeds = medicines.filter((m) => m.stock <= m.minStock);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Farmasi &amp; Manajemen Stok Obat</h1>
          <p className="text-xs text-slate-500">
            Verifikasi stok resep masuk, konfirmasi serah obat (potong stok otomatis), &amp; catat
            stok masuk.
          </p>
        </div>
        <Button onClick={() => setStockModalOpen(true)}>
          <PackagePlus className="h-4 w-4" />
          Catat Stok Masuk
        </Button>
      </div>

      {/* Low Stock Alert Banner */}
      {lowStockMeds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>Peringatan Stok Minimum ({lowStockMeds.length} obat):</strong>{' '}
              {lowStockMeds.map((m) => `${m.name} (sisa ${m.stock})`).join(', ')}
            </span>
          </div>
          <Button size="xs" variant="outline" onClick={() => setStockModalOpen(true)}>
            Tambah Stok
          </Button>
        </div>
      )}

      {feedback.text && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback({ type: '', text: '' })} className="underline">
            Tutup
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab('queue')}
          className={`rounded-lg px-4 py-2 text-xs font-bold ${
            tab === 'queue'
              ? 'bg-clinic-700 text-white'
              : 'bg-white text-slate-600 border border-slate-200'
          }`}
        >
          Antrean Resep ({prescriptions.filter((r) => r.status === 'PENDING').length} Menunggu)
        </button>
        <button
          type="button"
          onClick={() => setTab('stock')}
          className={`rounded-lg px-4 py-2 text-xs font-bold ${
            tab === 'stock'
              ? 'bg-clinic-700 text-white'
              : 'bg-white text-slate-600 border border-slate-200'
          }`}
        >
          Stok Obat &amp; Mutasi ({medicines.length})
        </button>
      </div>

      {tab === 'queue' ? (
        <div className="space-y-4">
          <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
            Isi resep dokter bersifat read-only. Apoteker hanya menambahkan catatan konseling &amp;
            konfirmasi penyerahan.
          </p>

          {prescriptions.length === 0 ? (
            <EmptyState
              icon={Pill}
              title="Belum ada resep masuk"
              description="Resep obat dari Dokter Umum atau Dokter Gigi akan muncul di sini."
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {prescriptions.map((rx) => {
                const isPending = rx.status === 'PENDING';
                const insufficient = rx.items.some((i) => i.currentStock < i.qty);

                return (
                  <div
                    key={rx.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-extrabold text-clinic-800">
                            {rx.rxNumber}
                          </span>
                          <h3 className="text-base font-bold text-slate-900">
                            {rx.patientSummary?.name}{' '}
                            <span className="text-xs font-normal text-slate-500">
                              ({rx.patientSummary?.rmNumber})
                            </span>
                          </h3>
                          <p className="text-xs text-slate-500">Dokter: {rx.doctorName}</p>
                        </div>
                        <StatusBadge status={rx.status} />
                      </div>

                      {rx.patientSummary?.allergies?.length > 0 && (
                        <div className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700">
                          Peringatan Alergi: {rx.patientSummary.allergies.join(', ')}
                        </div>
                      )}

                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50">
                        {rx.items.map((item, idx) => {
                          const low = item.currentStock < item.qty;
                          return (
                            <div key={idx} className="flex items-center justify-between gap-2 p-3 text-xs">
                              <div>
                                <strong className="block text-slate-900">
                                  {item.name} — {item.qty} {item.unit}
                                </strong>
                                <span className="text-slate-500">Aturan: {item.dosage}</span>
                              </div>
                              <span
                                className={`rounded-full px-2.5 py-0.5 font-bold ${
                                  low
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                Stok: {item.currentStock}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {isPending ? (
                      <div className="space-y-3 border-t border-slate-200 pt-3">
                        <Input
                          placeholder="Catatan apoteker / edukasi obat (opsional)..."
                          value={notesByRx[rx.id] || ''}
                          onChange={(e) =>
                            setNotesByRx((prev) => ({ ...prev, [rx.id]: e.target.value }))
                          }
                        />
                        <Button
                          variant="success"
                          className="w-full"
                          disabled={insufficient || dispenseMut.isPending}
                          onClick={() =>
                            dispenseMut.mutate({
                              rxId: rx.id,
                              pharmacistNote: notesByRx[rx.id] || '',
                            })
                          }
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {insufficient
                            ? 'Stok Tidak Mencukupi — Catat Stok Masuk Dulu'
                            : 'Konfirmasi Serah Obat (Potong Stok Otomatis)'}
                        </Button>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                        Diserahkan oleh <strong>{rx.dispensedBy}</strong> ({formatDateTime(rx.dispensedAt)})
                        {rx.pharmacistNote && <p className="mt-1 italic">Catatan: {rx.pharmacistNote}</p>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <Table
            data={medicines}
            columns={[
              { key: 'code', label: 'Kode', render: (m) => <span className="font-mono text-xs">{m.code}</span> },
              { key: 'name', label: 'Nama Obat', render: (m) => <strong>{m.name}</strong> },
              { key: 'unit', label: 'Satuan' },
              {
                key: 'stock',
                label: 'Stok Tersedia',
                render: (m) => (
                  <span className={`font-bold ${m.stock <= m.minStock ? 'text-red-600' : 'text-slate-900'}`}>
                    {m.stock} {m.unit}
                  </span>
                ),
              },
              { key: 'minStock', label: 'Stok Min.' },
              {
                key: 'status',
                label: 'Kondisi',
                render: (m) =>
                  m.stock <= m.minStock ? (
                    <StatusBadge status="LOW_STOCK" />
                  ) : (
                    <StatusBadge status="NORMAL" labelOverride="Aman" />
                  ),
              },
            ]}
          />

          <div className="space-y-2">
            <h2 className="text-sm font-bold text-slate-900">Riwayat Mutasi Stok Terakhir</h2>
            <Table
              data={mutations}
              columns={[
                { key: 'createdAt', label: 'Waktu', render: (m) => <span className="text-xs">{formatDateTime(m.createdAt)}</span> },
                { key: 'medicineName', label: 'Obat' },
                { key: 'type', label: 'Tipe', render: (m) => <StatusBadge status={m.type} /> },
                {
                  key: 'qty',
                  label: 'Jumlah',
                  render: (m) => (
                    <span className={`font-bold ${m.type === 'IN' ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {m.type === 'IN' ? '+' : '-'}
                      {m.qty}
                    </span>
                  ),
                },
                { key: 'note', label: 'Keterangan' },
                { key: 'actor', label: 'Petugas' },
              ]}
            />
          </div>
        </div>
      )}

      <StockEntryModal
        isOpen={stockModalOpen}
        medicines={medicines}
        onClose={() => setStockModalOpen(false)}
        onSubmit={(payload) => stockInMut.mutateAsync(payload)}
        isLoading={stockInMut.isPending}
      />
    </div>
  );
}
