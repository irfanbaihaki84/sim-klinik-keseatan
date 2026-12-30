import { useState, useEffect } from 'react';
import { Modal, Input, Button } from '@/shared/components/index.js';

const INITIAL_FORM = {
  name: '',
  nik: '',
  gender: 'L',
  birthDate: '1992-05-10',
  phone: '',
  paymentType: 'UMUM',
  address: '',
  allergies: '',
};

export default function PatientFormModal({
  isOpen,
  initialPatient = null,
  onClose,
  onSubmit,
  isLoading,
}) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialPatient) {
      setForm({
        name: initialPatient.name || '',
        nik: initialPatient.nik || '',
        gender: initialPatient.gender || 'L',
        birthDate: initialPatient.birthDate || '1992-05-10',
        phone: initialPatient.phone || '',
        paymentType: initialPatient.paymentType || 'UMUM',
        address: initialPatient.address || '',
        allergies: Array.isArray(initialPatient.allergies)
          ? initialPatient.allergies.join(', ')
          : '',
      });
    } else {
      setForm(INITIAL_FORM);
    }
    setError('');
  }, [isOpen, initialPatient]);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (form.name.trim().length < 3 || !form.phone.trim()) {
      setError('Nama lengkap (min. 3 karakter) dan nomor telepon wajib diisi.');
      return;
    }
    setError('');
    await onSubmit(form, initialPatient?.id || null);
    setForm(INITIAL_FORM);
  };

  const isEdit = Boolean(initialPatient);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? `Ubah Data Pasien (${initialPatient.rmNumber})` : 'Pendaftaran Pasien Baru'}
      subtitle={
        isEdit
          ? 'Perubahan data pasien dicatat otomatis di Audit Log.'
          : 'Nomor Rekam Medis (RM) akan dibuat otomatis oleh sistem.'
      }
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="patient-form" disabled={isLoading}>
            {isLoading ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Simpan Pasien'}
          </Button>
        </>
      }
    >
      <form id="patient-form" onSubmit={handleSave} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Nama Lengkap *"
            name="name"
            value={form.name}
            onChange={handleChange}
            placeholder="Contoh: Siti Aminah"
            required
          />
          <Input
            label="NIK (16 Digit)"
            name="nik"
            value={form.nik}
            onChange={handleChange}
            placeholder="3174xxxxxxxxxxxx"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Input as="select" label="Jenis Kelamin" name="gender" value={form.gender} onChange={handleChange}>
            <option value="L">Laki-laki</option>
            <option value="P">Perempuan</option>
          </Input>
          <Input
            label="Tanggal Lahir"
            name="birthDate"
            type="date"
            value={form.birthDate}
            onChange={handleChange}
          />
          <Input
            as="select"
            label="Jaminan"
            name="paymentType"
            value={form.paymentType}
            onChange={handleChange}
          >
            <option value="UMUM">Umum</option>
            <option value="BPJS">BPJS Kesehatan</option>
            <option value="ASURANSI">Asuransi</option>
          </Input>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="No. Telepon / WhatsApp *"
            name="phone"
            value={form.phone}
            onChange={handleChange}
            placeholder="0812xxxxxxxx"
            required
          />
          <Input
            label="Riwayat Alergi (pisahkan koma)"
            name="allergies"
            value={form.allergies}
            onChange={handleChange}
            placeholder="Contoh: Penisilin, Udang"
          />
        </div>

        <Input
          as="textarea"
          rows={2}
          label="Alamat Lengkap"
          name="address"
          value={form.address}
          onChange={handleChange}
          placeholder="Jl. ..."
        />

        {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
      </form>
    </Modal>
  );
}
