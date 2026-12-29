import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { UserPlus, Search, ClipboardPlus, Volume2, Printer, ShieldAlert } from 'lucide-react';
import apiClient from '@/shared/api/client.js';
import { useDebounce } from '@/shared/hooks/useDebounce.js';
import { calculateAge, formatTime } from '@/shared/utils/formatDate.js';
import { Button, Input, Modal, Table, StatusBadge, EmptyState } from '@/shared/components/index.js';
import PatientFormModal from './PatientFormModal.jsx';

export default function ReceptionPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [newPatientOpen, setNewPatientOpen] = useState(false);
  const [visitModalPatient, setVisitModalPatient] = useState(null);
  const [selectedPoliId, setSelectedPoliId] = useState('poli-umum');
  const [visitComplaint, setVisitComplaint] = useState('');
  const [printTicket, setPrintTicket] = useState(null);
  const [notice, setNotice] = useState('');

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

  const createPatientMut = useMutation({
    mutationFn: (payload) => apiClient.post('/patients', payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      setNewPatientOpen(false);
      setVisitModalPatient(res.data);
      setNotice(`Pasien ${res.data.name} berhasil terdaftar dengan nomor ${res.data.rmNumber}.`);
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
      setNotice(`Kunjungan dibuat! Nomor antrean ${res.data.queueNumber} (${res.data.poliName}).`);
    },
  });

  const callQueueMut = useMutation({
    mutationFn: (visitId) => apiClient.patch(`/visits/${visitId}/call`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      queryClient.invalidateQueries({ queryKey: ['queue-display'] });
      setNotice('Nomor antrean dipanggil ke Layar TV Antrean.');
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
            Cari pasien terdaftar, registrasi pasien baru (RM otomatis), buat kunjungan, &amp; pantau
            antrean poli.
          </p>
        </div>
        <Button onClick={() => setNewPatientOpen(true)}>
          <UserPlus className="h-4 w-4" />
          Daftar Pasien Baru
        </Button>
      </div>

      {notice && (
        <div className="no-print flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="underline">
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
                <Button size="xs" onClick={() => setVisitModalPatient(p)}>
                  <ClipboardPlus className="h-3.5 w-3.5" />
                  Buat Kunjungan
                </Button>
              ),
            },
          ]}
          emptyState={
            <EmptyState
              title="Pasien tidak ditemukan"
              description="Daftarkan sebagai pasien baru untuk mendapatkan nomor RM otomatis."
              action={
                <Button size="sm" onClick={() => setNewPatientOpen(true)}>
                  Daftar Pasien Baru
                </Button>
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
              render: (v) => <StatusBadge status={v.status} />,
            },
            {
              key: 'actions',
              label: 'Aksi',
              headerClass: 'text-right',
              cellClass: 'text-right',
              render: (v) => (
                <div className="flex justify-end gap-1.5">
                  {v.status === 'WAITING' && (
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => callQueueMut.mutate(v.id)}
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Panggil
                    </Button>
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
                    Cetak No.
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

      {/* New Patient Modal */}
      <PatientFormModal
        isOpen={newPatientOpen}
        onClose={() => setNewPatientOpen(false)}
        onSubmit={(payload) => createPatientMut.mutateAsync(payload)}
        isLoading={createPatientMut.isPending}
      />

      {/* Register Visit Modal */}
      <Modal
        isOpen={Boolean(visitModalPatient)}
        onClose={() => setVisitModalPatient(null)}
        title="Registrasi Kunjungan Poli"
        subtitle={
          visitModalPatient
            ? `${visitModalPatient.name} (${visitModalPatient.rmNumber})`
            : ''
        }
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setVisitModalPatient(null)}>
              Batal
            </Button>
            <Button
              type="submit"
              form="create-visit-form"
              disabled={createVisitMut.isPending}
            >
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
    </div>
  );
}
