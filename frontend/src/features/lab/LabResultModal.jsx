import { useState, useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Printer, Lock } from 'lucide-react';
import { Modal, Button, StatusBadge } from '@/shared/components/index.js';
import { formatDateTime } from '@/shared/utils/formatDate.js';

function computeFlag(rawVal, min, max) {
  const num = parseFloat(String(rawVal || '').trim());
  if (Number.isNaN(num)) return '';
  if (num < min) return 'LOW';
  if (num > max) return 'HIGH';
  return 'NORMAL';
}

export default function LabResultModal({ order, onClose, onSave, isSaving }) {
  const [values, setValues] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    if (!order) return;
    const init = {};
    order.items.forEach((it) => {
      init[it.catalogId] = it.value || '';
    });
    setValues(init);
    setError('');
  }, [order]);

  if (!order) return null;

  const isValidated = order.status === 'VALIDATED';

  const handleAction = async (validate) => {
    const itemsPayload = order.items.map((it) => ({
      catalogId: it.catalogId,
      value: values[it.catalogId] ?? '',
    }));
    if (validate && itemsPayload.some((i) => !String(i.value).trim())) {
      setError('Semua parameter wajib diisi sebelum validasi hasil laboratorium.');
      return;
    }
    setError('');
    try {
      await onSave({ orderId: order.id, items: itemsPayload, validate });
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menyimpan hasil lab.');
    }
  };

  return (
    <Modal
      isOpen={Boolean(order)}
      onClose={onClose}
      title={`Input & Validasi Hasil — ${order.orderNumber}`}
      subtitle={`Pasien: ${order.patientSummary?.name} (${order.patientSummary?.rmNumber}) • Pengirim: ${order.doctorName}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          {isValidated ? (
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Cetak PDF Hasil Lab
            </Button>
          ) : (
            <>
              <Button variant="outline" disabled={isSaving} onClick={() => handleAction(false)}>
                Simpan Draf
              </Button>
              <Button variant="success" disabled={isSaving} onClick={() => handleAction(true)}>
                <CheckCircle2 className="h-4 w-4" />
                Validasi &amp; Kunci Hasil
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {/* RBAC Scope Notice + Allergy Only */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
          <div>
            <span className="font-bold text-slate-700">Alergi Pasien: </span>
            {order.patientSummary?.allergies?.length ? (
              <span className="font-bold text-red-700">
                {order.patientSummary.allergies.join(', ')}
              </span>
            ) : (
              <span className="text-slate-500">Tidak ada</span>
            )}
          </div>
          <StatusBadge status={order.status} />
        </div>

        {order.notes && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <strong>Catatan Dokter:</strong> {order.notes}
          </p>
        )}

        {isValidated && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Hasil telah divalidasi oleh <strong>{order.validatedBy}</strong> pada{' '}
              {formatDateTime(order.validatedAt)} dan terkunci permanen.
            </span>
          </div>
        )}

        {/* Result Values vs Reference Range */}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left">Parameter</th>
                <th className="px-4 py-2.5 text-left">Nilai Hasil</th>
                <th className="px-4 py-2.5 text-left">Satuan</th>
                <th className="px-4 py-2.5 text-left">Nilai Rujukan</th>
                <th className="px-4 py-2.5 text-left">Flag Otomatis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {order.items.map((item) => {
                const val = values[item.catalogId] ?? '';
                const flag = computeFlag(val, item.refMin, item.refMax);
                return (
                  <tr key={item.catalogId}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{item.name}</td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        step="0.1"
                        disabled={isValidated}
                        value={val}
                        onChange={(e) =>
                          setValues((prev) => ({ ...prev, [item.catalogId]: e.target.value }))
                        }
                        placeholder="0.0"
                        className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-bold text-slate-900 focus:border-clinic-700 focus:outline-none disabled:bg-slate-100"
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{item.unit}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {item.refMin} – {item.refMax}
                    </td>
                    <td className="px-4 py-3">
                      {flag ? (
                        <StatusBadge status={flag} />
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}
