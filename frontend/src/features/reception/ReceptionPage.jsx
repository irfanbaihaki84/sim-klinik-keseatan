import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  UserPlus,
  Search,
  ClipboardPlus,
  Volume2,
  Printer,
  ShieldAlert,
  Pencil,
  Ban,
} from 'lucide-react';
import apiClient from '@/shared/api/client.js';
import { useDebounce } from '@/shared/hooks/useDebounce.js';
import { calculateAge, formatTime } from '@/shared/utils/formatDate.js';
import {
  Button,
  Input,
  Modal,
  Table,
  StatusBadge,
  EmptyState,
  Can,
} from '@/shared/components/index.js';
import PatientFormModal from './PatientFormModal.jsx';

export default function ReceptionPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [patientModalOpen, setPatientModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState(null);
  const [visitModalPatient, setVisitModalPatient] = useState(null);
  const [selectedPoliId, setSelectedPoliId] = useState('poli-umum');
  const [visitComplaint, setVisitComplaint] = useState('');
  const [cancelVisitTarget, setCancelVisitTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [printTicket, setPrintTicket] = useState(null);
  const [notice, setNotice] = useState({ type: 'success', text: '' });

  const { data: patients = [] } = useQuery({
    queryKey: ['patients', debouncedSearch],
    queryFn: async () => {
      const res = await apiClient.get(`/patients?q=${encodeURIComponent(debouncedSearch)}`);
      return res.data;
    },
  });

  const { data: visits = [] } = useQuery({
    queryKey: ['visits'],
    queryFn: async () => {
      const res = await apiClient.get('/visits');
      return res.data;
    },
    refetchInterval: 8000,
  });

  const { data: master } = useQuery({
    queryKey: ['master-all'],
    queryFn: async () => (await apiClient.get('/master/all')).data,
  });

  const savePatientMut = useMutation({
    mutationFn: ({ payload, id }) =>
      id ? apiClient.put(`/patients/${id}`, payload) : apiClient.post('/patients', payload),
    onSuccess: (res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      setPatientModalOpen(false);
      setEditingPatient(null);
      if (!vars.id) {
        setVisitModalPatient(res.data);
        setNotice({
          type: 'success',
          text: `Pasien ${res.data.name} berhasil terdaftar dengan nomor ${res.data.rmNumber}.`,
        });
      } else {
        setNotice({
          type: 'success',
          text: `Profil pasien ${res.data.name} berhasil diperbarui.`,
        });
      }
    },
    onError: (err) => {
      setNotice({ type: 'error', text: err.response?.data?.message || 'Aksi ditolak sistem.' });
    },
  });

  const createVisitMut = useMutation({
    mutationFn: (payload) => apiClient.post('/visits', payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      queryClient.invalidateQueries({ queryKey: ['queue-display'] });
      setVisitModalPatient(null);
      setVisitComplaint('');
      setPrintTicket(res.data);
      setNotice({
        type: 'success',
        text: `Kunjungan dibuat! Nomor antrean ${res.data.queueNumber} (${res.data.poliName}).`,
      });
    },
    onError: (err) => {
      setNotice({ type: 'error', text: err.response?.data?.message || 'Gagal membuat kunjungan.' });
    },
  });

  const callQueueMut = useMutation({
    mutationFn: (visitId) => apiClient.patch(`/visits/${visitId}/call`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      queryClient.invalidateQueries({ queryKey: ['queue-display'] });
      setNotice({ type: 'success', text: 'Nomor antrean dipanggil ke Layar TV Antrean.' });
    },
    onError: (err) => {
      setNotice({ type: 'error', text: err.response?.data?.message || 'Gagal memanggil antrean.' });
    },
  });

  const cancelVisitMut = useMutation({
    mutationFn: ({ visitId, reason }) => apiClient.patch(`/visits/${visitId}/cancel`, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      queryClient.invalidateQueries({ queryKey: ['queue-display'] });
      setCancelVisitTarget(null);
      setCancelReason('');
      setNotice({
        type: 'success',
        text: 'Kunjungan berhasil dibatalkan (soft-void) dan dicatat di Audit Log.',
      });
    },
    onError: (err) => {
      setNotice({ type: 'error', text: err.response?.data?.message || 'Gagal membatalkan kunjungan.' });
    },
  });

  const handleRegisterVisit = (e) => {
    e.preventDefault();
    if (!visitModalPatient) return;
    createVisitMut.mutate({
      patientId: visitModalPatient.id,
      poliId: selectedPoliId,
      complaint: visitComplaint,
    });
  };

  const activePolis = (master?.polis || []).filter((p) => p.active);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Pendaftaran &amp; Antrean Hari Ini</h1>
          <p className="text-xs text-slate-500">
            Cari pasien terdaftar, registrasi/ubah profil pasien, buat kunjungan, &amp; kelola
            antrean poli.
          </p>
        </div>
        <Can permission="patients:create">
          <Button
            onClick={() => {
              setEditingPatient(null);
              setPatientModalOpen(true);
            }}
          >
            <UserPlus className="h-4 w-4" />
            Daftar Pasien Baru
          </Button>
        </Can>
      </div>

      {notice.text && (
        <div
          className={`no-print flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            notice.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice({ type: 'success', text: '' })} className="underline">
            Tutup
          </button>
        </div>
      )}

      {/* Search Patient Card */}
      <section className="no-print rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-bold text-slate-900">Pencarian Cepat Pasien</h2>
          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari No. RM, Nama, NIK, atau HP..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-clinic-700 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <Table
          data={patients}
          columns={[
            {
              key: 'rmNumber',
              label: 'No. RM',
              render: (p) => <span className="font-mono text-xs font-bold text-clinic-800">{p.rmNumber}</span>,
            },
            {
              key: 'name',
              label: 'Nama Pasien',
              render: (p) => (
                <div>
                  <strong className="block text-sm text-slate-900">{p.name}</strong>
                  <span className="text-xs text-slate-500">
                    {p.gender === 'L' ? 'Laki-laki' : 'Perempuan'} • {calculateAge(p.birthDate)} • {p.phone}
                  </span>
                </div>
              ),
            },
            {
              key: 'paymentType',
              label: 'Jaminan',
              render: (p) => (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                  {p.paymentType}
                </span>
              ),
            },
            {
              key: 'allergies',
              label: 'Alergi',
              render: (p) =>
                p.allergies?.length ? (
                  <span className="text-xs font-semibold text-red-700">{p.allergies.join(', ')}</span>
                ) : (
                  <span className="text-xs text-slate-400">Tidak ada</span>
                ),
            },
            {
              key: 'action',
              label: 'Aksi',
              headerClass: 'text-right',
              cellClass: 'text-right',
              render: (p) => (
                <div className="flex justify-end gap-1.5">
                  <Can permission="patients:update">
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => {
                        setEditingPatient(p);
                        setPatientModalOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Ubah
                    </Button>
                  </Can>
                  <Can permission="visits:create">
                    <Button size="xs" onClick={() => setVisitModalPatient(p)}>
                      <ClipboardPlus className="h-3.5 w-3.5" />
                      Kunjungan
                    </Button>
                  </Can>
                </div>
              ),
            },
          ]}
          emptyState={
            <EmptyState
              title="Pasien tidak ditemukan"
              description="Daftarkan sebagai pasien baru untuk mendapatkan nomor RM otomatis."
              action={
                <Can permission="patients:create">
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingPatient(null);
                      setPatientModalOpen(true);
                    }}
                  >
                    Daftar Pasien Baru
                  </Button>
                </Can>
              }
            />
          }
        />
      </section>

      {/* Today's Queue Table */}
      <section className="no-print space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">
            Tabel Antrean Kunjungan Hari Ini ({visits.length})
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
            Catatan SOAP &amp; hasil lab disembunyikan sesuai privasi peran Resepsionis
          </span>
        </div>

        <Table
          data={visits}
          columns={[
            {
              key: 'queueNumber',
              label: 'Antrean',
              render: (v) => (
                <span className="rounded-lg bg-clinic-50 px-2.5 py-1 font-mono text-sm font-extrabold text-clinic-800">
                  {v.queueNumber}
                </span>
              ),
            },
            {
              key: 'patient',
              label: 'Pasien',
              render: (v) => (
                <div>
                  <strong className="block text-sm text-slate-900">{v.patient?.name || '-'}</strong>
                  <span className="text-xs text-slate-500">{v.patient?.rmNumber}</span>
                </div>
              ),
            },
            { key: 'poliName', label: 'Poli Tujuan' },
            { key: 'doctorName', label: 'Dokter' },
            {
              key: 'status',
              label: 'Status',
              render: (v) => (
                <div>
                  <StatusBadge status={v.status} />
                  {v.cancelledReason && (
                    <span className="mt-0.5 block text-[11px] text-red-600">
                      Alasan: {v.cancelledReason}
                    </span>
                  )}
                </div>
              ),
            },
            {
              key: 'actions',
              label: 'Aksi',
              headerClass: 'text-right',
              cellClass: 'text-right',
              render: (v) => (
                <div className="flex justify-end gap-1.5">
                  {v.status === 'WAITING' && (
                    <Can permission="visits:update">
                      <Button size="xs" variant="outline" onClick={() => callQueueMut.mutate(v.id)}>
                        <Volume2 className="h-3.5 w-3.5" />
                        Panggil
                      </Button>
                    </Can>
                  )}
                  {(v.status === 'WAITING' || v.status === 'CALLED') && (
                    <Can permission="visits:delete">
                      <Button
                        size="xs"
                        variant="ghost"
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                        onClick={() => {
                          setCancelVisitTarget(v);
                          setCancelReason('');
                        }}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Batal
                      </Button>
                    </Can>
                  )}
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => {
                      setPrintTicket(v);
                      window.setTimeout(() => window.print(), 100);
                    }}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Cetak
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </section>

      {/* Printable Queue Slip */}
      {printTicket && (
        <div className="print-only mx-auto max-w-xs border border-black p-4 text-center">
          <h2 className="text-base font-bold">KLINIK SEHAT HARMONI</h2>
          <p className="text-xs">Nomor Antrean Kunjungan</p>
          <div className="my-3 font-mono text-4xl font-black">{printTicket.queueNumber}</div>
          <p className="text-sm font-bold">{printTicket.poliName}</p>
          <p className="text-xs">{printTicket.patient?.name} ({printTicket.patient?.rmNumber})</p>
          <p className="mt-2 text-[11px]">Daftar: {formatTime(printTicket.createdAt)} WIB</p>
        </div>
      )}

      {/* Create / Edit Patient Modal */}
      <PatientFormModal
        isOpen={patientModalOpen}
        initialPatient={editingPatient}
        onClose={() => {
          setPatientModalOpen(false);
          setEditingPatient(null);
        }}
        onSubmit={(payload, id) => savePatientMut.mutateAsync({ payload, id })}
        isLoading={savePatientMut.isPending}
      />

      {/* Register Visit Modal */}
      <Modal
        isOpen={Boolean(visitModalPatient)}
        onClose={() => setVisitModalPatient(null)}
        title="Registrasi Kunjungan Poli"
        subtitle={
          visitModalPatient ? `${visitModalPatient.name} (${visitModalPatient.rmNumber})` : ''
        }
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setVisitModalPatient(null)}>
              Batal
            </Button>
            <Button type="submit" form="create-visit-form" disabled={createVisitMut.isPending}>
              {createVisitMut.isPending ? 'Membuat Antrean...' : 'Buat Kunjungan & Nomor'}
            </Button>
          </>
        }
      >
        <form id="create-visit-form" onSubmit={handleRegisterVisit} className="space-y-4">
          <Input
            as="select"
            label="Poli Tujuan"
            value={selectedPoliId}
            onChange={(e) => setSelectedPoliId(e.target.value)}
          >
            {activePolis.map((poli) => (
              <option key={poli.id} value={poli.id}>
                {poli.name} (Prefix {poli.code})
              </option>
            ))}
          </Input>

          <Input
            as="textarea"
            rows={3}
            label="Keluhan Awal Pasien"
            value={visitComplaint}
            onChange={(e) => setVisitComplaint(e.target.value)}
            placeholder="Contoh: Demam 2 hari / Gigi belakang ngilu"
          />
        </form>
      </Modal>

      {/* Soft-Cancel (Void) Visit Modal */}
      <Modal
        isOpen={Boolean(cancelVisitTarget)}
        onClose={() => setCancelVisitTarget(null)}
        title={`Batalkan Kunjungan (${cancelVisitTarget?.queueNumber || ''})`}
        subtitle="Data tidak dihapus permanen (Soft-Void) dan alasan pembatalan tercatat di Audit Log."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelVisitTarget(null)}>
              Tutup
            </Button>
            <Button
              variant="danger"
              disabled={cancelReason.trim().length < 3 || cancelVisitMut.isPending}
              onClick={() =>
                cancelVisitMut.mutate({
                  visitId: cancelVisitTarget.id,
                  reason: cancelReason.trim(),
                })
              }
            >
              Konfirmasi Batalkan (Void)
            </Button>
          </>
        }
      >
        <Input
          as="textarea"
          rows={3}
          label="Alasan Pembatalan Wajib *"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="Contoh: Pasien batal menunggu / salah pilih poli"
        />
      </Modal>
    </div>
  );
}
