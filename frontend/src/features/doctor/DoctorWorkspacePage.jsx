import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Save,
  CheckCircle2,
  Stethoscope,
  Smile,
  Volume2,
  FileText,
} from 'lucide-react';
import apiClient from '@/shared/api/client.js';
import { calculateAge } from '@/shared/utils/formatDate.js';
import { useLocalDraft } from '@/shared/hooks/useLocalDraft.js';
import { Button, StatusBadge, EmptyState } from '@/shared/components/index.js';
import SoapForm from './components/SoapForm.jsx';
import OdontogramSvg from './components/OdontogramSvg.jsx';
import OrderDrawer from './components/OrderDrawer.jsx';

export default function DoctorWorkspacePage({ poliType = 'general' }) {
  const isDental = poliType === 'dental';
  const poliId = isDental ? 'poli-gigi' : 'poli-umum';
  const basePath = isDental ? '/doctor/dental' : '/doctor/general';

  const { visitId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [centerTab, setCenterTab] = useState('soap');
  const [notice, setNotice] = useState('');
  const [busyAction, setBusyAction] = useState('');

  // Queue list for this doctor's Poli
  const { data: queueVisits = [] } = useQuery({
    queryKey: ['visits', poliId],
    queryFn: async () => (await apiClient.get(`/visits?poliId=${poliId}`)).data,
    refetchInterval: 8000,
  });

  // Redirect to first active visit if no :visitId in URL
  useEffect(() => {
    if (!visitId && queueVisits.length > 0) {
      const active =
        queueVisits.find((v) => v.status === 'IN_EXAM' || v.status === 'CALLED') ||
        queueVisits.find((v) => v.status === 'WAITING') ||
        queueVisits[0];
      if (active) {
        navigate(`${basePath}/${active.id}`, { replace: true });
      }
    }
  }, [visitId, queueVisits, navigate, basePath]);

  const { data: visitDetail } = useQuery({
    queryKey: ['visit-detail', visitId],
    enabled: Boolean(visitId),
    queryFn: async () => (await apiClient.get(`/visits/${visitId}`)).data,
  });

  const { data: master } = useQuery({
    queryKey: ['master-all'],
    queryFn: async () => (await apiClient.get('/master/all')).data,
  });

  // Local draft per visit so doctors never lose SOAP typing
  const draftKey = visitId ? `simklinik_draft_${visitId}` : null;
  const [draft, setDraft, clearDraft] = useLocalDraft(draftKey, null);

  // Sync draft with server data when visit loads and no local draft exists
  useEffect(() => {
    if (visitDetail && !draft) {
      setDraft({
        soap: visitDetail.soap || {},
        odontogram: visitDetail.odontogram || {},
        selectedProcedures: visitDetail.selectedProcedures || [],
      });
    }
  }, [visitDetail, draft, setDraft]);

  const currentSoap = draft?.soap || visitDetail?.soap || {};
  const currentOdontogram = draft?.odontogram || visitDetail?.odontogram || {};
  const currentProcedures = draft?.selectedProcedures || visitDetail?.selectedProcedures || [];

  const updateVisitMut = useMutation({
    mutationFn: (payload) => apiClient.put(`/visits/${visitId}`, payload),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['visit-detail', visitId] });
      queryClient.invalidateQueries({ queryKey: ['visits', poliId] });
      queryClient.invalidateQueries({ queryKey: ['queue-display'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      if (variables.status === 'COMPLETED') {
        clearDraft();
        setNotice('Pemeriksaan selesai! Rincian tindakan & order otomatis diteruskan ke Kasir.');
      } else {
        setNotice('Draf SOAP & Odontogram berhasil disimpan ke server.');
      }
    },
  });

  const callMut = useMutation({
    mutationFn: (id) => apiClient.patch(`/visits/${id}/call`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visits', poliId] });
      queryClient.invalidateQueries({ queryKey: ['queue-display'] });
      setNotice('Pasien dipanggil ke Layar TV Antrean.');
    },
  });

  const createLabMut = useMutation({
    mutationFn: (payload) => apiClient.post('/lab-orders', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visit-detail', visitId] });
      queryClient.invalidateQueries({ queryKey: ['lab-orders'] });
      setNotice('Order Laboratorium berhasil dikirim ke antrean Staf Lab.');
    },
  });

  const createRadMut = useMutation({
    mutationFn: (payload) => apiClient.post('/radiology-orders', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visit-detail', visitId] });
      queryClient.invalidateQueries({ queryKey: ['radiology-orders'] });
      setNotice('Order Radiologi berhasil dikirim ke Staf Radiologi.');
    },
  });

  const createRxMut = useMutation({
    mutationFn: (payload) => apiClient.post('/prescriptions', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visit-detail', visitId] });
      queryClient.invalidateQueries({ queryKey: ['prescriptions'] });
      setNotice('Resep obat berhasil dikirim ke antrean Farmasi.');
    },
  });

  const isCompleted = visitDetail?.status === 'COMPLETED';

  const handleSaveDraft = () => {
    updateVisitMut.mutate({
      soap: currentSoap,
      odontogram: currentOdontogram,
      selectedProcedures: currentProcedures,
      status: visitDetail?.status === 'WAITING' || visitDetail?.status === 'CALLED' ? 'IN_EXAM' : visitDetail?.status,
    });
  };

  const handleCompleteExam = () => {
    updateVisitMut.mutate({
      soap: currentSoap,
      odontogram: currentOdontogram,
      selectedProcedures: currentProcedures,
      status: 'COMPLETED',
    });
  };

  const toggleProcedure = (procId) => {
    const next = currentProcedures.includes(procId)
      ? currentProcedures.filter((id) => id !== procId)
      : [...currentProcedures, procId];
    setDraft({
      soap: currentSoap,
      odontogram: currentOdontogram,
      selectedProcedures: next,
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-clinic-100 text-clinic-800">
            {isDental ? <Smile className="h-5 w-5" /> : <Stethoscope className="h-5 w-5" />}
          </span>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">
              {isDental ? 'Workspace Poli Gigi & Odontogram' : 'Workspace Poli Umum (SOAP & ICD-10)'}
            </h1>
            <p className="text-xs text-slate-500">
              Split-pane 3 area: Profil &amp; Alergi • Form SOAP{isDental ? ' + Odontogram' : ''} • Order &amp; Resep
            </p>
          </div>
        </div>

        {visitDetail && !isCompleted && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={updateVisitMut.isPending}
              onClick={handleSaveDraft}
            >
              <Save className="h-4 w-4" />
              Simpan Draf
            </Button>
            <Button
              variant="success"
              size="sm"
              disabled={updateVisitMut.isPending}
              onClick={handleCompleteExam}
            >
              <CheckCircle2 className="h-4 w-4" />
              Selesaikan Pemeriksaan
            </Button>
          </div>
        )}
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="underline">
            Tutup
          </button>
        </div>
      )}

      {!visitDetail ? (
        <EmptyState
          title={`Belum ada kunjungan di ${isDental ? 'Poli Gigi' : 'Poli Umum'}`}
          description="Daftarkan kunjungan pasien melalui peran Resepsionis agar muncul di antrean dokter."
        />
      ) : (
        /* 3-AREA SPLIT PANE */
        <div className="grid items-start gap-5 xl:grid-cols-12">
          {/* AREA 1 (LEFT): ANTREAN POLI + PROFIL & ALERGI PASIEN */}
          <aside className="space-y-4 xl:col-span-3">
            {/* Patient Profile & Allergy Alert */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-clinic-50 px-2.5 py-1 font-mono text-sm font-extrabold text-clinic-800">
                  {visitDetail.queueNumber}
                </span>
                <StatusBadge status={visitDetail.status} />
              </div>

              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {visitDetail.patient?.name}
                </h2>
                <p className="text-xs text-slate-500">
                  {visitDetail.patient?.rmNumber} •{' '}
                  {visitDetail.patient?.gender === 'L' ? 'Laki-laki' : 'Perempuan'} •{' '}
                  {calculateAge(visitDetail.patient?.birthDate)}
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-600">
                  Jaminan: {visitDetail.patient?.paymentType}
                </p>
              </div>

              {/* Critical Allergy Banner */}
              <div
                className={`rounded-xl border p-3 text-xs ${
                  visitDetail.patient?.allergies?.length
                    ? 'border-red-200 bg-red-50 text-red-900'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                <div className="mb-1 flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Riwayat Alergi</span>
                </div>
                {visitDetail.patient?.allergies?.length ? (
                  <p className="font-bold">{visitDetail.patient.allergies.join(', ')}</p>
                ) : (
                  <p>Tidak ada alergi tercatat</p>
                )}
              </div>

              {visitDetail.complaint && (
                <div className="rounded-xl bg-slate-50 p-3 text-xs">
                  <span className="block font-bold text-slate-600">Keluhan Awal (Resepsionis):</span>
                  <p className="mt-0.5 text-slate-800">{visitDetail.complaint}</p>
                </div>
              )}
            </div>

            {/* Poli Queue Switcher */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                Antrean {isDental ? 'Poli Gigi' : 'Poli Umum'} ({queueVisits.length})
              </h3>
              <div className="space-y-2">
                {queueVisits.map((v) => {
                  const selected = v.id === visitDetail.id;
                  return (
                    <div
                      key={v.id}
                      onClick={() => navigate(`${basePath}/${v.id}`)}
                      className={`cursor-pointer rounded-xl border p-2.5 transition ${
                        selected
                          ? 'border-clinic-700 bg-clinic-50 ring-1 ring-clinic-600/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-extrabold text-clinic-800">
                          {v.queueNumber}
                        </span>
                        <StatusBadge status={v.status} />
                      </div>
                      <p className="mt-1 truncate text-xs font-bold text-slate-900">
                        {v.patient?.name}
                      </p>
                      {v.status === 'WAITING' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            callMut.mutate(v.id);
                          }}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-clinic-700 hover:underline"
                        >
                          <Volume2 className="h-3 w-3" />
                          Panggil ke TV
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* AREA 2 (CENTER): FORM SOAP + ODONTOGRAM TAB (UNTUK POLI GIGI) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-5">
            {isDental && (
              <div className="mb-5 flex gap-2 border-b border-slate-200 pb-3">
                <button
                  type="button"
                  onClick={() => setCenterTab('soap')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                    centerTab === 'soap'
                      ? 'bg-clinic-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <FileText className="h-4 w-4" />
                  Form SOAP &amp; ICD-10
                </button>
                <button
                  type="button"
                  onClick={() => setCenterTab('odontogram')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                    centerTab === 'odontogram'
                      ? 'bg-clinic-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Smile className="h-4 w-4" />
                  Odontogram Interaktif ({Object.keys(currentOdontogram).length})
                </button>
              </div>
            )}

            {centerTab === 'odontogram' && isDental ? (
              <OdontogramSvg
                odontogram={currentOdontogram}
                disabled={isCompleted}
                onChange={(nextOdo) =>
                  setDraft({
                    soap: currentSoap,
                    odontogram: nextOdo,
                    selectedProcedures: currentProcedures,
                  })
                }
              />
            ) : (
              <SoapForm
                soap={currentSoap}
                disabled={isCompleted}
                onChange={(nextSoap) =>
                  setDraft({
                    soap: nextSoap,
                    odontogram: currentOdontogram,
                    selectedProcedures: currentProcedures,
                  })
                }
              />
            )}
          </section>

          {/* AREA 3 (RIGHT): TAB ORDER & RESEP */}
          <aside className="xl:col-span-4">
            <OrderDrawer
              visit={visitDetail}
              master={master}
              selectedProcedures={currentProcedures}
              onToggleProcedure={toggleProcedure}
              disabled={isCompleted}
              busyAction={busyAction}
              onCreateLabOrder={async (payload) => {
                setBusyAction('lab');
                try {
                  await createLabMut.mutateAsync(payload);
                } finally {
                  setBusyAction('');
                }
              }}
              onCreateRadOrder={async (payload) => {
                setBusyAction('rad');
                try {
                  await createRadMut.mutateAsync(payload);
                } finally {
                  setBusyAction('');
                }
              }}
              onCreatePrescription={async (payload) => {
                setBusyAction('rx');
                try {
                  await createRxMut.mutateAsync(payload);
                } finally {
                  setBusyAction('');
                }
              }}
            />
          </aside>
        </div>
      )}
    </div>
  );
}
