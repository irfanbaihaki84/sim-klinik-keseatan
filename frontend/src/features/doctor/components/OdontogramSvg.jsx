import { useState } from 'react';
import { Button, Input } from '@/shared/components/index.js';

const UPPER_RIGHT = ['18', '17', '16', '15', '14', '13', '12', '11'];
const UPPER_LEFT = ['21', '22', '23', '24', '25', '26', '27', '28'];
const LOWER_RIGHT = ['48', '47', '46', '45', '44', '43', '42', '41'];
const LOWER_LEFT = ['31', '32', '33', '34', '35', '36', '37', '38'];

export const TOOTH_CONDITIONS = {
  HEALTHY: { label: 'Sehat / Normal', fill: '#FFFFFF', stroke: '#94A3B8', badge: 'bg-slate-100 text-slate-700' },
  CARIES: { label: 'Karies (Berlubang)', fill: '#FECACA', stroke: '#DC2626', badge: 'bg-red-100 text-red-800' },
  FILLED: { label: 'Tambalan (Filling)', fill: '#BFDBFE', stroke: '#2563EB', badge: 'bg-blue-100 text-blue-800' },
  CALCULUS: { label: 'Karang Gigi (Kalkulus)', fill: '#FEF08A', stroke: '#CA8A04', badge: 'bg-amber-100 text-amber-800' },
  MISSING: { label: 'Hilang / Cabut (Missing)', fill: '#E2E8F0', stroke: '#475569', badge: 'bg-slate-200 text-slate-800' },
  ROOT_REMNANT: { label: 'Sisa Akar (Radix)', fill: '#FED7AA', stroke: '#EA580C', badge: 'bg-orange-100 text-orange-800' },
  CROWN: { label: 'Mahkota / Gigi Tiruan', fill: '#D8B4FE', stroke: '#7C3AED', badge: 'bg-purple-100 text-purple-800' },
};

function ToothTile({ number, record, selected, onSelect }) {
  const condKey = record?.condition || 'HEALTHY';
  const style = TOOTH_CONDITIONS[condKey] || TOOTH_CONDITIONS.HEALTHY;

  return (
    <button
      type="button"
      onClick={() => onSelect(number)}
      title={`Gigi ${number}: ${style.label}${record?.note ? ` — ${record.note}` : ''}`}
      className={`group flex flex-col items-center rounded-lg p-1 transition ${
        selected ? 'bg-clinic-100 ring-2 ring-clinic-700' : 'hover:bg-slate-100'
      }`}
    >
      <span className="mb-1 font-mono text-[11px] font-bold text-slate-700">{number}</span>
      <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
        {/* Outer tooth crown */}
        <rect
          x="3"
          y="3"
          width="30"
          height="30"
          rx="6"
          fill={style.fill}
          stroke={style.stroke}
          strokeWidth={selected ? 2.5 : 1.75}
        />
        {/* Occlusal center surface */}
        <rect
          x="11"
          y="11"
          width="14"
          height="14"
          rx="3"
          fill={condKey === 'HEALTHY' ? '#F8FAFC' : style.fill}
          stroke={style.stroke}
          strokeWidth="1.2"
        />
        {/* Diagonal facet lines */}
        <line x1="4" y1="4" x2="11" y2="11" stroke={style.stroke} strokeWidth="1" />
        <line x1="32" y1="4" x2="25" y2="11" stroke={style.stroke} strokeWidth="1" />
        <line x1="4" y1="32" x2="11" y2="25" stroke={style.stroke} strokeWidth="1" />
        <line x1="32" y1="32" x2="25" y2="25" stroke={style.stroke} strokeWidth="1" />

        {condKey === 'MISSING' && (
          <>
            <line x1="6" y1="6" x2="30" y2="30" stroke="#334155" strokeWidth="2.4" />
            <line x1="30" y1="6" x2="6" y2="30" stroke="#334155" strokeWidth="2.4" />
          </>
        )}
        {condKey === 'ROOT_REMNANT' && (
          <path d="M12 24 L18 11 L24 24" fill="none" stroke="#C2410C" strokeWidth="2.4" />
        )}
      </svg>
    </button>
  );
}

export default function OdontogramSvg({ odontogram = {}, onChange, disabled }) {
  const [selectedTooth, setSelectedTooth] = useState('46');
  const currentRecord = odontogram[selectedTooth] || { condition: 'HEALTHY', note: '' };
  const [condition, setCondition] = useState(currentRecord.condition);
  const [note, setNote] = useState(currentRecord.note);

  const handleSelectTooth = (num) => {
    setSelectedTooth(num);
    const rec = odontogram[num] || { condition: 'HEALTHY', note: '' };
    setCondition(rec.condition);
    setNote(rec.note);
  };

  const handleApplyTooth = () => {
    const next = { ...odontogram };
    if (condition === 'HEALTHY' && !note.trim()) {
      delete next[selectedTooth];
    } else {
      next[selectedTooth] = { condition, note: note.trim() };
    }
    onChange(next);
  };

  const recordedEntries = Object.entries(odontogram).sort(([a], [b]) => Number(a) - Number(b));

  return (
    <div className="space-y-5">
      {/* Legend */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
        {Object.entries(TOOTH_CONDITIONS).map(([key, cfg]) => (
          <span
            key={key}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700"
          >
            <span
              className="h-3 w-3 rounded-sm border"
              style={{ backgroundColor: cfg.fill, borderColor: cfg.stroke }}
            />
            {cfg.label}
          </span>
        ))}
      </div>

      {/* Interactive FDI Chart */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4">
        <div className="min-w-[640px] space-y-5">
          {/* Upper Arch */}
          <div>
            <div className="mb-2 flex justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span>Kuadran I (Kanan Atas: 18–11)</span>
              <span>Kuadran II (Kiri Atas: 21–28)</span>
            </div>
            <div className="flex items-center justify-center gap-1">
              <div className="flex gap-1 border-r-2 border-dashed border-slate-300 pr-2">
                {UPPER_RIGHT.map((n) => (
                  <ToothTile
                    key={n}
                    number={n}
                    record={odontogram[n]}
                    selected={selectedTooth === n}
                    onSelect={handleSelectTooth}
                  />
                ))}
              </div>
              <div className="flex gap-1 pl-2">
                {UPPER_LEFT.map((n) => (
                  <ToothTile
                    key={n}
                    number={n}
                    record={odontogram[n]}
                    selected={selectedTooth === n}
                    onSelect={handleSelectTooth}
                  />
                ))}
              </div>
            </div>
          </div>

          <hr className="border-dashed border-slate-200" />

          {/* Lower Arch */}
          <div>
            <div className="flex items-center justify-center gap-1">
              <div className="flex gap-1 border-r-2 border-dashed border-slate-300 pr-2">
                {LOWER_RIGHT.map((n) => (
                  <ToothTile
                    key={n}
                    number={n}
                    record={odontogram[n]}
                    selected={selectedTooth === n}
                    onSelect={handleSelectTooth}
                  />
                ))}
              </div>
              <div className="flex gap-1 pl-2">
                {LOWER_LEFT.map((n) => (
                  <ToothTile
                    key={n}
                    number={n}
                    record={odontogram[n]}
                    selected={selectedTooth === n}
                    onSelect={handleSelectTooth}
                  />
                ))}
              </div>
            </div>
            <div className="mt-2 flex justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span>Kuadran IV (Kanan Bawah: 48–41)</span>
              <span>Kuadran III (Kiri Bawah: 31–38)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Selected Tooth Editor */}
      <div className="rounded-xl border border-clinic-200 bg-clinic-50/50 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-clinic-900">
            Catat Kondisi Gigi Nomor <span className="font-mono text-base">#{selectedTooth}</span>
          </h4>
          {odontogram[selectedTooth] && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                TOOTH_CONDITIONS[odontogram[selectedTooth].condition]?.badge || ''
              }`}
            >
              {TOOTH_CONDITIONS[odontogram[selectedTooth].condition]?.label}
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            as="select"
            label="Kondisi / Temuan Gigi"
            value={condition}
            disabled={disabled}
            onChange={(e) => setCondition(e.target.value)}
          >
            {Object.entries(TOOTH_CONDITIONS).map(([key, cfg]) => (
              <option key={key} value={key}>
                {cfg.label}
              </option>
            ))}
          </Input>

          <Input
            label="Catatan Tindakan / Permukaan"
            value={note}
            disabled={disabled}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Mis. Karies media oklusal, pro tambal komposit"
          />
        </div>

        {!disabled && (
          <div className="mt-3 flex justify-end">
            <Button size="sm" onClick={handleApplyTooth}>
              Simpan Catatan Gigi #{selectedTooth}
            </Button>
          </div>
        )}
      </div>

      {/* Recorded Teeth Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          Ringkasan Temuan Odontogram ({recordedEntries.length} gigi)
        </h4>
        {recordedEntries.length === 0 ? (
          <p className="text-xs text-slate-400">
            Belum ada temuan khusus. Klik nomor gigi pada diagram di atas untuk mencatat kondisi.
          </p>
        ) : (
          <div className="space-y-2">
            {recordedEntries.map(([num, rec]) => {
              const cfg = TOOTH_CONDITIONS[rec.condition] || TOOTH_CONDITIONS.HEALTHY;
              return (
                <div
                  key={num}
                  onClick={() => handleSelectTooth(num)}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs hover:bg-clinic-50"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="rounded bg-white px-2 py-0.5 font-mono font-bold text-slate-900 border border-slate-200">
                      #{num}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 font-semibold ${cfg.badge}`}>
                      {cfg.label}
                    </span>
                    <span className="text-slate-600">{rec.note || '-'}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
