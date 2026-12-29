import { useState } from 'react';
import { Modal, Input, Button } from '@/shared/components/index.js';

export default function StockEntryModal({ isOpen, medicines, onClose, onSubmit, isLoading }) {
  const [medicineId, setMedicineId] = useState('');
  const [qty, setQty] = useState('20');
  const [note, setNote] = useState('Restok rutin supplier');
  const [error, setError] = useState('');

  const handleSave = async (e) => {
    e.preventDefault();
    if (!medicineId || Number(qty) <= 0) {
      setError('Pilih obat dan masukkan jumlah stok masuk minimal 1.');
      return;
    }
    setError('');
    await onSubmit({ medicineId, qty: Number(qty), note });
    setMedicineId('');
    setQty('20');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Catat Mutasi Stok Masuk (Manual)"
      subtitle="Stok obat akan langsung bertambah di inventori farmasi."
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="stock-entry-form" disabled={isLoading}>
            {isLoading ? 'Menyimpan...' : 'Simpan Stok Masuk'}
          </Button>
        </>
      }
    >
      <form id="stock-entry-form" onSubmit={handleSave} className="space-y-4">
        <Input
          as="select"
          label="Pilih Obat *"
          value={medicineId}
          onChange={(e) => setMedicineId(e.target.value)}
          required
        >
          <option value="">— Pilih Obat —</option>
          {medicines.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} (Stok saat ini: {m.stock} {m.unit})
            </option>
          ))}
        </Input>

        <Input
          label="Jumlah Masuk *"
          type="number"
          min={1}
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          required
        />

        <Input
          label="Catatan Mutasi"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="No. faktur / keterangan restok"
        />

        {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
      </form>
    </Modal>
  );
}
