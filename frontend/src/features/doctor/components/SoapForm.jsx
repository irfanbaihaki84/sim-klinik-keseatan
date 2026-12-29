import { useState, useMemo } from 'react';
import { Search, CheckCircle2 } from 'lucide-react';
import { ICD10_CATALOG } from '@/shared/api/seedData.js';
import { Input } from '@/shared/components/index.js';

export default function SoapForm({ soap, onChange, disabled }) {
  const [icdQuery, setIcdQuery] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);

  const filteredIcd = useMemo(() => {
    const q = icdQuery.trim().toLowerCase();
    if (!q) return ICD10_CATALOG.slice(0, 7);
    return ICD10_CATALOG.filter(
      (item) =>
        item.code.toLowerCase().includes(q) || item.name.toLowerCase().includes(q)
    ).slice(0, 8);
  }, [icdQuery]);

  const updateField = (field, value) => {
    onChange({ ...soap, [field]: value });
  };

  const updateVital = (key, value) => {
    onChange({
      ...soap,
      vitals: { ...(soap.vitals || {}), [key]: value },
    });
  };

  const vitals = soap.vitals || {};

  return (
    <div className="space-y-5">
      {/* Tanda Vital */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-600">
          Tanda Vital (Vital Signs)
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Input
            label="Tekanan Darah (mmHg)"
            placeholder="120/80"
            value={vitals.bp || ''}
            disabled={disabled}
            onChange={(e) => updateVital('bp', e.target.value)}
          />
          <Input
            label="Nadi (x/menit)"
            placeholder="80"
            value={vitals.hr || ''}
            disabled={disabled}
            onChange={(e) => updateVital('hr', e.target.value)}
          />
          <Input
            label="Suhu (°C)"
            placeholder="36.6"
            value={vitals.temp || ''}
            disabled={disabled}
            onChange={(e) => updateVital('temp', e.target.value)}
          />
          <Input
            label="Pernapasan (x/menit)"
            placeholder="18"
            value={vitals.rr || ''}
            disabled={disabled}
            onChange={(e) => updateVital('rr', e.target.value)}
          />
          <Input
            label="Berat Badan (kg)"
            placeholder="65"
            value={vitals.weight || ''}
            disabled={disabled}
            onChange={(e) => updateVital('weight', e.target.value)}
          />
          <Input
            label="Tinggi Badan (cm)"
            placeholder="168"
            value={vitals.height || ''}
            disabled={disabled}
            onChange={(e) => updateVital('height', e.target.value)}
          />
        </div>
      </div>

      {/* SOAP Textareas */}
      <div className="grid gap-4">
        <Input
          as="textarea"
          rows={3}
          label="S — Subjective (Keluhan & Anamnesis)"
          placeholder="Keluhan utama, riwayat penyakit sekarang, durasi gejala..."
          value={soap.subjective || ''}
          disabled={disabled}
          onChange={(e) => updateField('subjective', e.target.value)}
        />
        <Input
          as="textarea"
          rows={3}
          label="O — Objective (Pemeriksaan Fisik / Intraoral)"
          placeholder="Hasil pemeriksaan fisik umum atau intraoral..."
          value={soap.objective || ''}
          disabled={disabled}
          onChange={(e) => updateField('objective', e.target.value)}
        />

        {/* Diagnosa + Autocomplete ICD-10 Lokal */}
        <div className="space-y-2 rounded-xl border border-clinic-200 bg-clinic-50/40 p-4">
          <Input
            as="textarea"
            rows={2}
            label="A — Assessment (Diagnosa Klinis Bebas)"
            placeholder="Tuliskan diagnosa kerja pasien..."
            value={soap.assessment || ''}
            disabled={disabled}
            onChange={(e) => updateField('assessment', e.target.value)}
          />

          <div className="relative">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Kode ICD-10 (Autocomplete Katalog Lokal)
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                disabled={disabled}
                value={icdQuery}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => window.setTimeout(() => setShowDropdown(false), 180)}
                onChange={(e) => {
                  setIcdQuery(e.target.value);
                  setShowDropdown(true);
                }}
                placeholder="Ketik kode atau nama penyakit (mis. J06, Karies, Hipertensi)..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-clinic-700 focus:outline-none"
              />
            </div>

            {showDropdown && !disabled && (
              <div className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                {filteredIcd.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-slate-500">Kode ICD-10 tidak ditemukan.</p>
                ) : (
                  filteredIcd.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onMouseDown={() => {
                        onChange({
                          ...soap,
                          icd10Code: item.code,
                          icd10Name: item.name,
                        });
                        setIcdQuery('');
                        setShowDropdown(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs hover:bg-clinic-50"
                    >
                      <span className="rounded bg-clinic-100 px-1.5 py-0.5 font-mono font-bold text-clinic-900">
                        {item.code}
                      </span>
                      <span className="text-slate-700">{item.name}</span>
                    </button>
                  ))
                )}
              </div>
            )}

            {soap.icd10Code && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-clinic-200 bg-white px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-clinic-700" />
                  <span className="font-mono font-bold text-clinic-900">{soap.icd10Code}</span>
                  <span className="text-slate-700">{soap.icd10Name}</span>
                </div>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => onChange({ ...soap, icd10Code: '', icd10Name: '' })}
                    className="text-red-600 hover:underline"
                  >
                    Hapus
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <Input
          as="textarea"
          rows={3}
          label="P — Plan (Rencana Terapi, Edukasi & Tindak Lanjut)"
          placeholder="Terapi obat, tindakan, instruksi kontrol ulang..."
          value={soap.plan || ''}
          disabled={disabled}
          onChange={(e) => updateField('plan', e.target.value)}
        />
      </div>
    </div>
  );
}
