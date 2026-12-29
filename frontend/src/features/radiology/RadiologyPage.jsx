import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { UploadCloud, ScanLine, ZoomIn, CheckCircle2, Sparkles } from 'lucide-react';
import apiClient from '@/shared/api/client.js';
import { Button, Input, StatusBadge, EmptyState } from '@/shared/components/index.js';
import ImageViewerModal from './ImageViewerModal.jsx';

// Generates a realistic dental/thorax SVG sample preview for quick demo testing
function createSampleRadiologyDataUrl(examName) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
    <rect width="800" height="520" fill="#090D12"/>
    <radialGradient id="g" cx="50%" cy="50%" r="55%">
      <stop offset="0%" stop-color="#CBD5E1" stop-opacity="0.35"/>
      <stop offset="60%" stop-color="#64748B" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#090D12" stop-opacity="0.95"/>
    </radialGradient>
    <rect width="800" height="520" fill="url(#g)"/>
    <g stroke="#E2E8F0" stroke-opacity="0.65" fill="none" stroke-width="2">
      <path d="M180 230 Q400 130 620 230" />
      <path d="M210 310 Q400 390 590 310" />
      <rect x="270" y="190" width="48" height="68" rx="14" fill="#CBD5E1" fill-opacity="0.28"/>
      <rect x="330" y="180" width="52" height="78" rx="14" fill="#CBD5E1" fill-opacity="0.32"/>
      <rect x="394" y="180" width="52" height="78" rx="14" fill="#CBD5E1" fill-opacity="0.32"/>
      <rect x="458" y="190" width="48" height="68" rx="14" fill="#CBD5E1" fill-opacity="0.28"/>
      <circle cx="420" cy="215" r="14" stroke="#F87171" stroke-dasharray="4 3" stroke-width="2.5"/>
    </g>
    <text x="28" y="40" fill="#94A3B8" font-family="monospace" font-size="16">MINIO OBJECT PREVIEW • ${examName}</text>
    <text x="28" y="492" fill="#64748B" font-family="monospace" font-size="13">KLINIK SEHAT HARMONI RADIOLOGY • NON-DICOM PREVIEW (JPEG/PNG)</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export default function RadiologyPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState(null);
  const [expertise, setExpertise] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState('');
  const [viewerOpen, setViewerOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState('');

  const { data: orders = [] } = useQuery({
    queryKey: ['radiology-orders'],
    queryFn: async () => (await apiClient.get('/radiology-orders')).data,
  });

  const activeOrder = orders.find((o) => o.id === selectedId) || orders[0] || null;

  const selectOrder = (order) => {
    setSelectedId(order.id);
    setExpertise(order.expertise || '');
    setPreviewUrl(order.imageUrl || '');
    setFileName(order.fileName || '');
    setFileType(order.fileType || '');
    setError('');
  };

  const updateRadMut = useMutation({
    mutationFn: ({ id, payload }) => apiClient.put(`/radiology-orders/${id}`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['radiology-orders'] });
      setError('');
    },
    onError: (err) => {
      setError(err.response?.data?.message || 'Gagal menyimpan hasil radiologi.');
    },
  });

  const handleFile = (file) => {
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setError('Format tidak didukung. Unggah file JPEG, PNG, atau PDF.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPreviewUrl(String(reader.result));
      setFileName(file.name);
      setFileType(file.type);
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    handleFile(file);
  };

  const effectiveImage = previewUrl || activeOrder?.imageUrl || '';
  const effectiveExpertise =
    selectedId === activeOrder?.id ? expertise : activeOrder?.expertise || '';
  const isCompleted = activeOrder?.status === 'COMPLETED';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">Antrean &amp; Unggah Citra Radiologi</h1>
        <p className="text-xs text-slate-500">
          Unggah citra (JPEG/PNG/PDF) ke objek MinIO, tinjau dengan viewer zoom/pan, dan tulis
          catatan ekspertise.
        </p>
      </div>

      {orders.length === 0 ? (
        <EmptyState
          icon={ScanLine}
          title="Belum ada order radiologi"
          description="Order radiologi dari Dokter Umum atau Dokter Gigi akan tampil di sini."
        />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          {/* Left: Orders Queue */}
          <div className="space-y-2.5 lg:col-span-4">
            {orders.map((order) => {
              const isSelected = activeOrder?.id === order.id;
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => selectOrder(order)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-clinic-700 bg-clinic-50/70 ring-2 ring-clinic-600/20'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-extrabold text-clinic-800">
                      {order.orderNumber}
                    </span>
                    <StatusBadge status={order.status} />
                  </div>
                  <strong className="mt-1.5 block text-sm text-slate-900">{order.examName}</strong>
                  <p className="text-xs text-slate-600">
                    {order.patientSummary?.name} ({order.patientSummary?.rmNumber})
                  </p>
                  {order.patientSummary?.allergies?.length > 0 && (
                    <p className="mt-1 text-[11px] font-bold text-red-600">
                      Alergi: {order.patientSummary.allergies.join(', ')}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right: MinIO Drag & Drop + Expertise */}
          {activeOrder && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5 lg:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <span className="font-mono text-xs font-bold text-clinic-700">
                    {activeOrder.orderNumber}
                  </span>
                  <h2 className="text-lg font-extrabold text-slate-900">{activeOrder.examName}</h2>
                  <p className="text-xs text-slate-500">
                    Pasien: <strong>{activeOrder.patientSummary?.name}</strong> • Pengirim:{' '}
                    {activeOrder.doctorName}
                  </p>
                </div>
                <StatusBadge status={activeOrder.status} />
              </div>

              {activeOrder.clinicalNote && (
                <div className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <strong>Indikasi Klinis:</strong> {activeOrder.clinicalNote}
                </div>
              )}

              {/* Drag and Drop Area */}
              {!isCompleted && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDrop}
                  className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition ${
                    dragActive
                      ? 'border-clinic-700 bg-clinic-50'
                      : 'border-slate-300 bg-slate-50/70'
                  }`}
                >
                  <UploadCloud className="mb-2 h-8 w-8 text-clinic-700" />
                  <p className="text-sm font-bold text-slate-800">
                    Seret &amp; lepas file citra radiologi di sini (JPEG, PNG, PDF)
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Objek akan diunggah ke bucket MinIO klinik
                  </p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <label className="cursor-pointer rounded-lg bg-clinic-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-clinic-800">
                      Pilih File Lokal
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.pdf"
                        className="hidden"
                        onChange={(e) => handleFile(e.target.files?.[0])}
                      />
                    </label>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setSelectedId(activeOrder.id);
                        setPreviewUrl(createSampleRadiologyDataUrl(activeOrder.examName));
                        setFileName('sample-rontgen-46.png');
                        setFileType('image/png');
                        setError('');
                      }}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Gunakan Sampel Citra Demo
                    </Button>
                  </div>
                </div>
              )}

              {/* Image Preview + Zoom Viewer Button */}
              {effectiveImage && (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
                  <div className="flex items-center justify-between bg-slate-900 px-4 py-2 text-xs text-slate-300">
                    <span className="truncate font-mono">
                      {activeOrder.minioObjectKey || `siap unggah: ${fileName}`}
                    </span>
                    <Button size="xs" onClick={() => setViewerOpen(true)}>
                      <ZoomIn className="h-3.5 w-3.5" />
                      Buka Viewer Zoom/Pan
                    </Button>
                  </div>
                  <div className="flex max-h-64 items-center justify-center p-2">
                    <img
                      src={effectiveImage}
                      alt="Pratinjau citra radiologi"
                      onClick={() => setViewerOpen(true)}
                      className="max-h-60 cursor-zoom-in rounded-lg object-contain"
                    />
                  </div>
                </div>
              )}

              {/* Expertise Notes */}
              <Input
                as="textarea"
                rows={4}
                label="Catatan Ekspertise Radiologi"
                disabled={isCompleted}
                value={effectiveExpertise}
                onChange={(e) => {
                  setSelectedId(activeOrder.id);
                  setExpertise(e.target.value);
                }}
                placeholder="Tuliskan hasil pembacaan citra (mis. Tampak radiolusensi karies media pada mahkota gigi 46, jaringan periapikal tampak normal, tidak tampak lesi abses)..."
              />

              {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

              {!isCompleted && (
                <div className="flex justify-end gap-2">
                  <Button
                    variant="success"
                    disabled={updateRadMut.isPending}
                    onClick={() =>
                      updateRadMut.mutate({
                        id: activeOrder.id,
                        payload: {
                          imageUrl: effectiveImage,
                          fileName: fileName || 'citra-radiologi.png',
                          fileType: fileType || 'image/png',
                          expertise: effectiveExpertise,
                          complete: true,
                        },
                      })
                    }
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Unggah ke MinIO &amp; Selesaikan
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <ImageViewerModal
        isOpen={viewerOpen}
        imageUrl={effectiveImage}
        title={`${activeOrder?.orderNumber} — ${activeOrder?.examName}`}
        subtitle={`Pasien: ${activeOrder?.patientSummary?.name}`}
        onClose={() => setViewerOpen(false)}
      />
    </div>
  );
}
