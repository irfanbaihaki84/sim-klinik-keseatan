import { useState } from 'react';
import { FlaskConical, ScanLine, Pill, ClipboardCheck, Plus, Trash2, Send } from 'lucide-react';
import { formatCurrency } from '@/shared/utils/formatCurrency.js';
import { Button, Input, StatusBadge } from '@/shared/components/index.js';

export default function OrderDrawer({
  visit,
  master,
  selectedProcedures,
  onToggleProcedure,
  onCreateLabOrder,
  onCreateRadOrder,
  onCreatePrescription,
  disabled,
  busyAction,
}) {
  const [tab, setTab] = useState('procedures');

  // Lab order state
  const [selectedLabIds, setSelectedLabIds] = useState([]);
  const [labNotes, setLabNotes] = useState('');

  // Radiology order state
  const [selectedRadId, setSelectedRadId] = useState('');
  const [radNote, setRadNote] = useState('');

  // Prescription state
  const [rxDraftItems, setRxDraftItems] = useState([]);
  const [medId, setMedId] = useState('');
  const [medQty, setMedQty] = useState(1);
  const [medDosage, setMedDosage] = useState('3x1 sesudah makan');

  const poliProcedures = (master?.procedures || []).filter(
    (p) => p.active && p.poliId === visit.poliId
  );
  const labCatalog = (master?.labCatalog || []).filter((l) => l.active);
  const radCatalog = (master?.radiologyCatalog || []).filter((r) => r.active);
  const medicines = (master?.medicines || []).filter((m) => m.active);

  const handleSendLab = async () => {
    if (selectedLabIds.length === 0) return;
    await onCreateLabOrder({ visitId: visit.id, catalogIds: selectedLabIds, notes: labNotes });
    setSelectedLabIds([]);
    setLabNotes('');
  };

  const handleSendRad = async () => {
    if (!selectedRadId) return;
    await onCreateRadOrder({ visitId: visit.id, examId: selectedRadId, clinicalNote: radNote });
    setSelectedRadId('');
    setRadNote('');
  };

  const handleAddRxItem = () => {
    const med = medicines.find((m) => m.id === medId);
    if (!med) return;
    setRxDraftItems((prev) => [
      ...prev,
      { medicineId: med.id, name: med.name, unit: med.unit, qty: Number(medQty) || 1, dosage: medDosage },
    ]);
    setMedId('');
    setMedQty(1);
  };

  const handleSendRx = async () => {
    if (rxDraftItems.length === 0) return;
    await onCreatePrescription({ visitId: visit.id, items: rxDraftItems });
    setRxDraftItems([]);
  };

  const TABS = [
    { id: 'procedures', label: 'Tindakan', icon: ClipboardCheck },
    { id: 'lab', label: 'Lab', icon: FlaskConical, count: visit.labOrders?.length || 0 },
    { id: 'rad', label: 'Rad', icon: ScanLine, count: visit.radiologyOrders?.length || 0 },
    { id: 'rx', label: 'Resep', icon: Pill, count: visit.prescriptions?.length || 0 },
  ];

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Tabs */}
      <div className="grid grid-cols-4 border-b border-slate-200 bg-slate-50 p-1.5 gap-1 rounded-t-2xl">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-bold transition ${
                active
                  ? 'bg-white text-clinic-800 shadow-xs ring-1 ring-slate-200'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>
                {t.label}
                {t.count > 0 ? ` (${t.count})` : ''}
              </span>
            </button>
          );
        })}
      </div>

      <div className="space-y-4 p-4">
        {/* TAB 1: TINDAKAN MEDIS */}
        {tab === 'procedures' && (
          <div className="space-y-2.5">
            <p className="text-xs text-slate-500">
              Pilih tindakan yang dilakukan. Tarif otomatis masuk ke tagihan Kasir.
            </p>
            {poliProcedures.map((proc) => {
              const checked = selectedProcedures.includes(proc.id);
              return (
                <label
                  key={proc.id}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 text-xs transition ${
                    checked
                      ? 'border-clinic-600 bg-clinic-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      disabled={disabled}
                      checked={checked}
                      onChange={() => onToggleProcedure(proc.id)}
                      className="h-4 w-4 accent-clinic-700"
                    />
                    <span className="font-semibold text-slate-800">{proc.name}</span>
                  </div>
                  <span className="shrink-0 font-bold text-clinic-800">
                    {formatCurrency(proc.price)}
                  </span>
                </label>
              );
            })}
          </div>
        )}

        {/* TAB 2: ORDER LABORATORIUM */}
        {tab === 'lab' && (
          <div className="space-y-4">
            {!disabled && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-bold text-slate-700">Kirim Order Lab Baru</p>
                <div className="max-h-40 space-y-1.5 overflow-y-auto">
                  {labCatalog.map((item) => {
                    const checked = selectedLabIds.includes(item.id);
                    return (
                      <label
                        key={item.id}
                        className="flex cursor-pointer items-center justify-between rounded-lg bg-white px-2.5 py-2 text-xs border border-slate-200"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedLabIds((prev) =>
                                checked ? prev.filter((i) => i !== item.id) : [...prev, item.id]
                              )
                            }
                            className="accent-clinic-700"
                          />
                          <span className="font-medium text-slate-800">{item.name}</span>
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {formatCurrency(item.price)}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <Input
                  placeholder="Catatan klinis untuk staf lab..."
                  value={labNotes}
                  onChange={(e) => setLabNotes(e.target.value)}
                />
                <Button
                  size="sm"
                  className="w-full"
                  disabled={selectedLabIds.length === 0 || busyAction === 'lab'}
                  onClick={handleSendLab}
                >
                  <Send className="h-3.5 w-3.5" />
                  Kirim Order Lab ({selectedLabIds.length})
                </Button>
              </div>
            )}

            {/* Existing Lab Orders */}
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-slate-600">Order Lab Kunjungan Ini</p>
              {(visit.labOrders || []).length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada order laboratorium.</p>
              ) : (
                visit.labOrders.map((lo) => (
                  <div key={lo.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <strong className="font-mono text-slate-900">{lo.orderNumber}</strong>
                      <StatusBadge status={lo.status} />
                    </div>
                    <ul className="space-y-1">
                      {lo.items.map((it) => (
                        <li key={it.catalogId} className="flex items-center justify-between text-slate-700">
                          <span>{it.name}</span>
                          {it.value ? (
                            <span className="font-bold">
                              {it.value} {it.unit}{' '}
                              {it.flag && it.flag !== 'NORMAL' && (
                                <span className="text-red-600">({it.flag})</span>
                              )}
                            </span>
                          ) : (
                            <span className="text-slate-400">Menunggu Staf Lab</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 3: ORDER RADIOLOGI */}
        {tab === 'rad' && (
          <div className="space-y-4">
            {!disabled && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-bold text-slate-700">Kirim Order Radiologi</p>
                <Input
                  as="select"
                  value={selectedRadId}
                  onChange={(e) => setSelectedRadId(e.target.value)}
                >
                  <option value="">— Pilih Pemeriksaan Radiologi —</option>
                  {radCatalog.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({formatCurrency(r.price)})
                    </option>
                  ))}
                </Input>
                <Input
                  placeholder="Indikasi klinis (mis. Evaluasi akar gigi 46)..."
                  value={radNote}
                  onChange={(e) => setRadNote(e.target.value)}
                />
                <Button
                  size="sm"
                  className="w-full"
                  disabled={!selectedRadId || busyAction === 'rad'}
                  onClick={handleSendRad}
                >
                  <Send className="h-3.5 w-3.5" />
                  Kirim Order Radiologi
                </Button>
              </div>
            )}

            <div className="space-y-2.5">
              <p className="text-xs font-bold text-slate-600">Order Radiologi Kunjungan Ini</p>
              {(visit.radiologyOrders || []).length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada order radiologi.</p>
              ) : (
                visit.radiologyOrders.map((ro) => (
                  <div key={ro.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <strong className="font-mono text-slate-900">{ro.orderNumber}</strong>
                      <StatusBadge status={ro.status} />
                    </div>
                    <p className="font-semibold text-slate-800">{ro.examName}</p>
                    {ro.expertise ? (
                      <p className="rounded bg-emerald-50 p-2 text-emerald-900">
                        Ekspertise: {ro.expertise}
                      </p>
                    ) : (
                      <p className="text-slate-400">Menunggu unggahan citra Staf Radiologi</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 4: RESEP OBAT */}
        {tab === 'rx' && (
          <div className="space-y-4">
            {!disabled && (
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-bold text-slate-700">Buat Resep Obat (E-Prescription)</p>
                <Input
                  as="select"
                  value={medId}
                  onChange={(e) => setMedId(e.target.value)}
                >
                  <option value="">— Pilih Obat (Stok Real-time) —</option>
                  {medicines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} — Stok: {m.stock} {m.unit} ({formatCurrency(m.price)})
                    </option>
                  ))}
                </Input>
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    type="number"
                    min={1}
                    value={medQty}
                    onChange={(e) => setMedQty(e.target.value)}
                    placeholder="Qty"
                  />
                  <div className="col-span-2">
                    <Input
                      value={medDosage}
                      onChange={(e) => setMedDosage(e.target.value)}
                      placeholder="Aturan pakai (3x1)"
                    />
                  </div>
                </div>
                <Button size="xs" variant="outline" className="w-full" onClick={handleAddRxItem}>
                  <Plus className="h-3.5 w-3.5" />
                  Tambah ke Daftar Resep
                </Button>

                {rxDraftItems.length > 0 && (
                  <div className="space-y-1.5 border-t border-slate-200 pt-2">
                    {rxDraftItems.map((it, idx) => (
                      <div
                        key={`${it.medicineId}-${idx}`}
                        className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-xs border border-slate-200"
                      >
                        <div>
                          <strong className="block text-slate-800">
                            {it.name} × {it.qty} {it.unit}
                          </strong>
                          <span className="text-[11px] text-slate-500">{it.dosage}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setRxDraftItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-red-500 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    <Button
                      size="sm"
                      className="w-full"
                      disabled={busyAction === 'rx'}
                      onClick={handleSendRx}
                    >
                      <Send className="h-3.5 w-3.5" />
                      Kirim Resep ke Farmasi
                    </Button>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              <p className="text-xs font-bold text-slate-600">Resep Terkirim</p>
              {(visit.prescriptions || []).length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada resep dikirim.</p>
              ) : (
                visit.prescriptions.map((rx) => (
                  <div key={rx.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <strong className="font-mono text-slate-900">{rx.rxNumber}</strong>
                      <StatusBadge status={rx.status} />
                    </div>
                    <ul className="space-y-1 text-slate-700">
                      {rx.items.map((it, idx) => (
                        <li key={idx}>
                          • {it.name} ({it.qty} {it.unit}) — <span className="text-slate-500">{it.dosage}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
