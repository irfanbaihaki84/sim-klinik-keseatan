import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, KeyRound, Power } from 'lucide-react';
import apiClient from '@/shared/api/client.js';
import { formatCurrency } from '@/shared/utils/formatCurrency.js';
import { ROLES, ROLE_META } from '@/shared/utils/roleRoutes.js';
import { Button, Input, Modal, Table, StatusBadge } from '@/shared/components/index.js';
import PermissionMatrixPanel from './PermissionMatrixPanel.jsx';

const TABS = [
  { id: 'users', label: 'User & Peran' },
  { id: 'permissions', label: 'Hak Akses (CRUD)' },
  { id: 'polis', label: 'Poli' },
  { id: 'procedures', label: 'Tindakan & Tarif' },
  { id: 'medicines', label: 'Katalog Obat' },
  { id: 'labCatalog', label: 'Katalog Lab' },
];

export default function MasterDataPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('users');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({});
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const { data: master } = useQuery({
    queryKey: ['master-all'],
    queryFn: async () => (await apiClient.get('/master/all')).data,
  });

  const createMut = useMutation({
    mutationFn: ({ entity, payload }) => apiClient.post(`/master/${entity}`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['master-all'] });
      setModalOpen(false);
      setForm({});
      setError('');
      setNotice('Data master berhasil ditambahkan.');
    },
    onError: (err) => setError(err.response?.data?.message || 'Gagal menambah data.'),
  });

  const toggleActiveMut = useMutation({
    mutationFn: ({ entity, id, active }) => apiClient.patch(`/master/${entity}/${id}`, { active }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['master-all'] });
      setNotice('Status aktif data master diperbarui.');
    },
  });

  const resetPwdMut = useMutation({
    mutationFn: (userId) =>
      apiClient.post(`/master/users/${userId}/reset-password`, { newPassword: 'password123' }),
    onSuccess: (res) => {
      setNotice(`${res.data.message} Password baru: password123`);
    },
  });

  const openAddModal = () => {
    setError('');
    if (tab === 'users') setForm({ name: '', username: '', role: ROLES.RECEPTIONIST, password: 'password123' });
    if (tab === 'polis') setForm({ code: 'C', name: '', consultationFee: 85000 });
    if (tab === 'procedures') setForm({ code: '', name: '', poliId: 'poli-umum', price: 100000 });
    if (tab === 'medicines') setForm({ code: '', name: '', unit: 'Strip', stock: 20, minStock: 10, price: 15000 });
    if (tab === 'labCatalog') setForm({ code: '', name: '', unit: 'mg/dL', refMin: 0, refMax: 100, price: 50000 });
    setModalOpen(true);
  };

  const handleSubmitAdd = (e) => {
    e.preventDefault();
    const payload = { ...form };
    ['price', 'consultationFee', 'stock', 'minStock', 'refMin', 'refMax'].forEach((k) => {
      if (payload[k] !== undefined) payload[k] = Number(payload[k]);
    });
    createMut.mutate({ entity: tab, payload });
  };

  const rows = master?.[tab] || [];

  const columnsByTab = {
    users: [
      { key: 'name', label: 'Nama Pengguna', render: (u) => <strong>{u.name}</strong> },
      { key: 'username', label: 'Username', render: (u) => <code className="text-xs">@{u.username}</code> },
      {
        key: 'role',
        label: 'Peran RBAC',
        render: (u) => (
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
              ROLE_META[u.role]?.badgeClass || 'bg-slate-100'
            }`}
          >
            {u.role}
          </span>
        ),
      },
      {
        key: 'active',
        label: 'Status',
        render: (u) => <StatusBadge status={u.active ? 'ACTIVE' : 'INACTIVE'} />,
      },
      {
        key: 'actions',
        label: 'Aksi',
        headerClass: 'text-right',
        cellClass: 'text-right',
        render: (u) => (
          <div className="flex justify-end gap-1.5">
            <Button size="xs" variant="secondary" onClick={() => resetPwdMut.mutate(u.id)}>
              <KeyRound className="h-3.5 w-3.5" />
              Reset Password
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={() => toggleActiveMut.mutate({ entity: 'users', id: u.id, active: !u.active })}
            >
              <Power className="h-3.5 w-3.5" />
              {u.active ? 'Nonaktifkan' : 'Aktifkan'}
            </Button>
          </div>
        ),
      },
    ],
    polis: [
      { key: 'code', label: 'Prefix Antrean', render: (p) => <span className="font-mono font-bold">{p.code}</span> },
      { key: 'name', label: 'Nama Poli', render: (p) => <strong>{p.name}</strong> },
      { key: 'consultationFee', label: 'Tarif Konsultasi', render: (p) => formatCurrency(p.consultationFee) },
      { key: 'active', label: 'Status', render: (p) => <StatusBadge status={p.active ? 'ACTIVE' : 'INACTIVE'} /> },
      {
        key: 'actions',
        label: 'Aksi',
        headerClass: 'text-right',
        cellClass: 'text-right',
        render: (p) => (
          <Button
            size="xs"
            variant="outline"
            onClick={() => toggleActiveMut.mutate({ entity: 'polis', id: p.id, active: !p.active })}
          >
            {p.active ? 'Nonaktifkan' : 'Aktifkan'}
          </Button>
        ),
      },
    ],
    procedures: [
      { key: 'code', label: 'Kode', render: (p) => <span className="font-mono text-xs">{p.code}</span> },
      { key: 'name', label: 'Nama Tindakan', render: (p) => <strong>{p.name}</strong> },
      {
        key: 'poliId',
        label: 'Poli',
        render: (p) => (p.poliId === 'poli-gigi' ? 'Poli Gigi' : 'Poli Umum'),
      },
      { key: 'price', label: 'Tarif', render: (p) => formatCurrency(p.price) },
      { key: 'active', label: 'Status', render: (p) => <StatusBadge status={p.active ? 'ACTIVE' : 'INACTIVE'} /> },
      {
        key: 'actions',
        label: 'Aksi',
        headerClass: 'text-right',
        cellClass: 'text-right',
        render: (p) => (
          <Button
            size="xs"
            variant="outline"
            onClick={() => toggleActiveMut.mutate({ entity: 'procedures', id: p.id, active: !p.active })}
          >
            {p.active ? 'Nonaktifkan' : 'Aktifkan'}
          </Button>
        ),
      },
    ],
    medicines: [
      { key: 'code', label: 'Kode', render: (m) => <span className="font-mono text-xs">{m.code}</span> },
      { key: 'name', label: 'Nama Obat', render: (m) => <strong>{m.name}</strong> },
      { key: 'stock', label: 'Stok / Min.', render: (m) => `${m.stock} / ${m.minStock} ${m.unit}` },
      { key: 'price', label: 'Harga', render: (m) => formatCurrency(m.price) },
      { key: 'active', label: 'Status', render: (m) => <StatusBadge status={m.active ? 'ACTIVE' : 'INACTIVE'} /> },
      {
        key: 'actions',
        label: 'Aksi',
        headerClass: 'text-right',
        cellClass: 'text-right',
        render: (m) => (
          <Button
            size="xs"
            variant="outline"
            onClick={() => toggleActiveMut.mutate({ entity: 'medicines', id: m.id, active: !m.active })}
          >
            {m.active ? 'Nonaktifkan' : 'Aktifkan'}
          </Button>
        ),
      },
    ],
    labCatalog: [
      { key: 'code', label: 'Kode', render: (l) => <span className="font-mono text-xs">{l.code}</span> },
      { key: 'name', label: 'Parameter Lab', render: (l) => <strong>{l.name}</strong> },
      { key: 'ref', label: 'Nilai Rujukan', render: (l) => `${l.refMin} – ${l.refMax} ${l.unit}` },
      { key: 'price', label: 'Tarif', render: (l) => formatCurrency(l.price) },
      { key: 'active', label: 'Status', render: (l) => <StatusBadge status={l.active ? 'ACTIVE' : 'INACTIVE'} /> },
      {
        key: 'actions',
        label: 'Aksi',
        headerClass: 'text-right',
        cellClass: 'text-right',
        render: (l) => (
          <Button
            size="xs"
            variant="outline"
            onClick={() => toggleActiveMut.mutate({ entity: 'labCatalog', id: l.id, active: !l.active })}
          >
            {l.active ? 'Nonaktifkan' : 'Aktifkan'}
          </Button>
        ),
      },
    ],
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Master Data Klinik (Admin)</h1>
          <p className="text-xs text-slate-500">
            Kelola akun staf &amp; reset password, poli, tarif tindakan, katalog obat, dan parameter
            laboratorium.
          </p>
        </div>
        {tab !== 'permissions' && (
          <Button onClick={openAddModal}>
            <Plus className="h-4 w-4" />
            Tambah Data
          </Button>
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

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              tab === t.id
                ? 'bg-clinic-700 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'permissions' ? (
        <PermissionMatrixPanel />
      ) : (
        <Table data={rows} columns={columnsByTab[tab]} />
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Tambah ${TABS.find((t) => t.id === tab)?.label}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="master-add-form" disabled={createMut.isPending}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="master-add-form" onSubmit={handleSubmitAdd} className="space-y-3">
          {tab === 'users' && (
            <>
              <Input label="Nama Lengkap *" required value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <Input label="Username *" required value={form.username || ''} onChange={(e) => setForm({ ...form, username: e.target.value })} />
              <Input as="select" label="Peran (Role)" value={form.role || ROLES.RECEPTIONIST} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {Object.keys(ROLES).map((r) => (
                  <option key={r} value={r}>
                    {r} — {ROLE_META[r].label}
                  </option>
                ))}
              </Input>
              <Input label="Password Awal" value={form.password || ''} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </>
          )}

          {tab === 'polis' && (
            <>
              <Input label="Kode Prefix Antrean *" required value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              <Input label="Nama Poli *" required value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <Input label="Tarif Konsultasi (Rp)" type="number" value={form.consultationFee || 0} onChange={(e) => setForm({ ...form, consultationFee: e.target.value })} />
            </>
          )}

          {tab === 'procedures' && (
            <>
              <Input label="Kode Tindakan *" required value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              <Input label="Nama Tindakan *" required value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <Input as="select" label="Poli" value={form.poliId || 'poli-umum'} onChange={(e) => setForm({ ...form, poliId: e.target.value })}>
                <option value="poli-umum">Poli Umum</option>
                <option value="poli-gigi">Poli Gigi</option>
              </Input>
              <Input label="Tarif (Rp)" type="number" value={form.price || 0} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </>
          )}

          {tab === 'medicines' && (
            <>
              <Input label="Kode Obat *" required value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              <Input label="Nama Obat *" required value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <Input label="Satuan" value={form.unit || 'Strip'} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
                <Input label="Harga (Rp)" type="number" value={form.price || 0} onChange={(e) => setForm({ ...form, price: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input label="Stok Awal" type="number" value={form.stock || 0} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
                <Input label="Stok Minimum" type="number" value={form.minStock || 5} onChange={(e) => setForm({ ...form, minStock: e.target.value })} />
              </div>
            </>
          )}

          {tab === 'labCatalog' && (
            <>
              <Input label="Kode Lab *" required value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              <Input label="Nama Parameter *" required value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <div className="grid grid-cols-3 gap-2">
                <Input label="Min" type="number" step="0.1" value={form.refMin || 0} onChange={(e) => setForm({ ...form, refMin: e.target.value })} />
                <Input label="Max" type="number" step="0.1" value={form.refMax || 100} onChange={(e) => setForm({ ...form, refMax: e.target.value })} />
                <Input label="Satuan" value={form.unit || 'mg/dL'} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
              </div>
              <Input label="Tarif (Rp)" type="number" value={form.price || 0} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </>
          )}

          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
        </form>
      </Modal>
    </div>
  );
}
