import { useState, useEffect } from 'react';
import { Modal, Input, Button } from '@/shared/components/index.js';
import { todayIso } from '@/shared/utils/formatDate.js';

export default function AdminRecordModal({
  isOpen,
  tableDef,
  editingRow,
  onClose,
  onSubmit,
  isSaving,
  serverError,
}) {
  const [form, setForm] = useState({});
  const [localError, setLocalError] = useState('');

  const isEdit = Boolean(editingRow);

  useEffect(() => {
    if (!isOpen || !tableDef) return;
    const init = {};
    for (const col of tableDef.columns) {
      if (isEdit) {
        if (col.virtual) {
          init[col.name] = '';
        } else if (col.type === 'json') {
          init[col.name] = JSON.stringify(editingRow[col.name] ?? col.defaultValue ?? {}, null, 2);
        } else if (col.type === 'boolean') {
          init[col.name] = Boolean(editingRow[col.name]);
        } else {
          init[col.name] = editingRow[col.name] ?? '';
        }
      } else {
        if (col.hideInCreate) continue;
        if (col.type === 'json') {
          init[col.name] = JSON.stringify(col.defaultValue ?? {}, null, 2);
        } else if (col.type === 'date') {
          init[col.name] = col.defaultValue || todayIso();
        } else if (col.type === 'boolean') {
          init[col.name] = col.defaultValue ?? true;
        } else {
          init[col.name] = col.defaultValue ?? '';
        }
      }
    }
    setForm(init);
    setLocalError('');
  }, [isOpen, tableDef, editingRow, isEdit]);

  if (!tableDef) return null;

  const visibleColumns = tableDef.columns.filter((col) => {
    if (!isEdit && col.hideInCreate) return false;
    if (isEdit && col.editable === false) return false;
    return true;
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    for (const col of visibleColumns) {
      if (col.type === 'json' && form[col.name]) {
        try {
          JSON.parse(form[col.name]);
        } catch {
          setLocalError(`Format JSON pada kolom "${col.label}" tidak valid.`);
          return;
        }
      }
    }
    setLocalError('');
    await onSubmit(form);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? `Edit Data — ${tableDef.label}` : `Tambah Data Baru — ${tableDef.label}`}
      subtitle={`Tabel PostgreSQL: ${tableDef.table}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="admin-crud-form" disabled={isSaving}>
            {isSaving ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Tambah Baris'}
          </Button>
        </>
      }
    >
      <form id="admin-crud-form" onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          {visibleColumns.map((col) => {
            const fullWidth = col.type === 'textarea' || col.type === 'json';
            const value = form[col.name] ?? '';

            if (col.type === 'boolean') {
              return (
                <label
                  key={col.name}
                  className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-800 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(value)}
                    onChange={(e) => setForm((p) => ({ ...p, [col.name]: e.target.checked }))}
                    className="h-4 w-4 accent-clinic-700"
                  />
                  <span>{col.label}</span>
                </label>
              );
            }

            if (col.type === 'select') {
              return (
                <Input
                  key={col.name}
                  as="select"
                  label={`${col.label}${col.required ? ' *' : ''}`}
                  required={Boolean(col.required)}
                  value={value}
                  onChange={(e) => setForm((p) => ({ ...p, [col.name]: e.target.value }))}
                >
                  {(col.options || []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === '' ? '— Kosong —' : opt}
                    </option>
                  ))}
                </Input>
              );
            }

            if (col.type === 'textarea' || col.type === 'json') {
              return (
                <div key={col.name} className={fullWidth ? 'sm:col-span-2' : ''}>
                  <Input
                    as="textarea"
                    rows={col.type === 'json' ? 4 : 2}
                    label={`${col.label}${col.required ? ' *' : ''}`}
                    required={Boolean(col.required)}
                    value={value}
                    className={col.type === 'json' ? 'font-mono text-xs' : ''}
                    onChange={(e) => setForm((p) => ({ ...p, [col.name]: e.target.value }))}
                    hint={col.type === 'json' ? 'Masukkan JSON valid (array [] atau object {}).' : undefined}
                  />
                </div>
              );
            }

            return (
              <Input
                key={col.name}
                type={
                  col.type === 'number' || col.type === 'currency'
                    ? 'number'
                    : col.type === 'date'
                      ? 'date'
                      : col.type === 'password'
                        ? 'password'
                        : 'text'
                }
                step={col.type === 'number' ? 'any' : undefined}
                label={`${col.label}${col.required && !isEdit ? ' *' : ''}`}
                required={Boolean(col.required && (!isEdit || col.type !== 'password'))}
                value={value}
                placeholder={
                  col.type === 'password' && isEdit
                    ? 'Kosongkan jika tidak ingin mengubah password'
                    : ''
                }
                onChange={(e) => setForm((p) => ({ ...p, [col.name]: e.target.value }))}
              />
            );
          })}
        </div>

        {(localError || serverError) && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
            {localError || serverError}
          </div>
        )}
      </form>
    </Modal>
  );
}
