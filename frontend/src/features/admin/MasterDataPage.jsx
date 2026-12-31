import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  Database,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import apiClient from '@/shared/api/client.js';
import { useDebounce } from '@/shared/hooks/useDebounce.js';
import { formatCurrency } from '@/shared/utils/formatCurrency.js';
import { formatDateTime } from '@/shared/utils/formatDate.js';
import {
  Button,
  Modal,
  Table,
  StatusBadge,
  EmptyState,
  Pagination,
} from '@/shared/components/index.js';
import AdminRecordModal from './AdminRecordModal.jsx';
import PermissionMatrixPanel from './PermissionMatrixPanel.jsx';

const PAGE_LIMIT = 20;
const SENSITIVE_TABLES = new Set([
  'audit_logs',
  'visits',
  'lab_orders',
  'radiology_orders',
  'prescriptions',
  'invoices',
]);

function extractPk(row, pkCols) {
  const pk = {};
  for (const col of pkCols) {
    pk[col] = row[col];
  }
  return pk;
}

function renderCellValue(col, val) {
  if (val === null || val === undefined || val === '') {
    return <span className="text-xs text-slate-400">—</span>;
  }
  if (col.type === 'boolean') {
    return <StatusBadge status={val ? 'ACTIVE' : 'INACTIVE'} />;
  }
  if (col.type === 'currency') {
    return <span className="font-semibold text-slate-900">{formatCurrency(val)}</span>;
  }
  if (col.type === 'datetime') {
    return <span className="whitespace-nowrap text-xs text-slate-500">{formatDateTime(val)}</span>;
  }
  if (col.name === 'status' || col.name === 'type' || col.name === 'effect') {
    return <StatusBadge status={String(val)} />;
  }
  if (col.type === 'json') {
    const str = typeof val === 'string' ? val : JSON.stringify(val);
    const preview = str.length > 48 ? `${str.slice(0, 48)}…` : str;
    return (
      <code
        title={str}
        className="inline-block max-w-[200px] truncate rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700"
      >
        {preview}
      </code>
    );
  }
  if (col.name === 'id' || col.name === 'code' || col.name === 'rm_number' || col.name.endsWith('_number')) {
    return <span className="font-mono text-xs font-bold text-clinic-800">{String(val)}</span>;
  }
  const text = String(val);
  return (
    <span title={text} className="block max-w-[240px] truncate text-xs text-slate-800">
      {text}
    </span>
  );
}

export default function MasterDataPage() {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState('tables'); // 'tables' | 'matrix'
  const [activeTable, setActiveTable] = useState('polis');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState(null);
  const [deletingRow, setDeletingRow] = useState(null);
  const [feedback, setFeedback] = useState({ type: 'success', text: '' });
  const [modalError, setModalError] = useState('');

  // 1. Load metadata & counts for all 17 PostgreSQL tables
  const { data: metaData } = useQuery({
    queryKey: ['admin-tables-meta'],
    queryFn: async () => (await apiClient.get('/admin/tables/meta')).data,
  });

  const tables = metaData?.tables || [];
  const activeTableDef = tables.find((t) => t.table === activeTable) || tables[0] || null;

  // Group tables into Master Klinik, Operasional & Klinis, Keamanan & Audit
  const groupedTables = useMemo(() => {
    const groups = {};
    tables.forEach((t) => {
      if (!groups[t.group]) groups[t.group] = [];
      groups[t.group].push(t);
    });
    return Object.entries(groups);
  }, [tables]);

  // 2. Load 20 newest rows (server-side paginated) for active table
  const {
    data: tableData,
    isLoading: isLoadingRows,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['admin-table-rows', activeTable, page, debouncedSearch],
    enabled: viewMode === 'tables' && Boolean(activeTable),
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_LIMIT),
      });
      if (debouncedSearch) params.set('q', debouncedSearch);
      return (await apiClient.get(`/admin/tables/${activeTable}?${params.toString()}`)).data;
    },
    placeholderData: (prev) => prev,
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-table-rows', activeTable] });
    queryClient.invalidateQueries({ queryKey: ['admin-tables-meta'] });
    queryClient.invalidateQueries({ queryKey: ['master-all'] });
    queryClient.invalidateQueries({ queryKey: ['permissions-matrix'] });
  };

  const createMut = useMutation({
    mutationFn: (payload) => apiClient.post(`/admin/tables/${activeTable}`, payload),
    onSuccess: () => {
      refreshAll();
      setRecordModalOpen(false);
      setModalError('');
      setPage(1);
      setFeedback({ type: 'success', text: `Baris baru berhasil ditambahkan ke tabel ${activeTable}.` });
    },
    onError: (err) => setModalError(err.response?.data?.message || 'Gagal menambah data.'),
  });

  const updateMut = useMutation({
    mutationFn: ({ pk, data }) => apiClient.put(`/admin/tables/${activeTable}`, { pk, data }),
    onSuccess: () => {
      refreshAll();
      setRecordModalOpen(false);
      setEditingRow(null);
      setModalError('');
      setFeedback({ type: 'success', text: `Data pada tabel ${activeTable} berhasil diperbarui.` });
    },
    onError: (err) => setModalError(err.response?.data?.message || 'Gagal memperbarui data.'),
  });

  const deleteMut = useMutation({
    mutationFn: (pk) => apiClient.delete(`/admin/tables/${activeTable}`, { data: { pk } }),
    onSuccess: () => {
      refreshAll();
      setDeletingRow(null);
      setFeedback({ type: 'success', text: `Baris pada tabel ${activeTable} berhasil dihapus.` });
    },
    onError: (err) => {
      setDeletingRow(null);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Gagal menghapus data.',
      });
    },
  });

  const handleSelectTable = (tableName) => {
    setViewMode('tables');
    setActiveTable(tableName);
    setPage(1);
    setSearch('');
    setFeedback({ type: 'success', text: '' });
  };

  const handleSaveRecord = async (formValues) => {
    if (editingRow && activeTableDef) {
      const pk = extractPk(editingRow, activeTableDef.pk);
      await updateMut.mutateAsync({ pk, data: formValues });
    } else {
      await createMut.mutateAsync(formValues);
    }
  };

  const visibleTableCols = useMemo(() => {
    const cols = (tableData?.columns || activeTableDef?.columns || []).filter(
      (c) => !c.hideInTable && !c.virtual
    );
    const mapped = cols.map((col) => ({
      key: col.name,
      label: col.label,
      render: (row) => renderCellValue(col, row[col.name]),
    }));

    mapped.push({
      key: '__actions',
      label: 'Aksi',
      headerClass: 'text-right',
      cellClass: 'text-right whitespace-nowrap',
      render: (row) => (
        <div className="inline-flex items-center gap-1">
          <Button
            size="xs"
            variant="secondary"
            onClick={() => {
              setModalError('');
              setEditingRow(row);
              setRecordModalOpen(true);
            }}
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
            size="xs"
            variant="ghost"
            className="text-red-600 hover:bg-red-50 hover:text-red-700"
            onClick={() => setDeletingRow(row)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Hapus
          </Button>
        </div>
      ),
    });

    return mapped;
  }, [tableData, activeTableDef]);

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Master Data Klinik &amp; Manajemen 17 Tabel Database
          </h1>
          <p className="text-xs text-slate-500">
            CRUD lengkap pada seluruh 17 tabel PostgreSQL dengan pagination 20 data terbaru per
            halaman + Matriks Hak Akses visual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={viewMode === 'tables' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('tables')}
          >
            <Database className="h-4 w-4" />
            17 Tabel Database
          </Button>
          <Button
            variant={viewMode === 'matrix' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('matrix')}
          >
            <ShieldCheck className="h-4 w-4" />
            Matriks Hak Akses Visual
          </Button>
        </div>
      </div>

      {viewMode === 'matrix' ? (
        <PermissionMatrixPanel />
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-12">
          {/* Left Navigation: All 17 Tables Grouped */}
          <aside className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs xl:col-span-3 space-y-4">
            {groupedTables.map(([groupName, groupItems]) => (
              <div key={groupName}>
                <p className="mb-1.5 px-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  {groupName} ({groupItems.length})
                </p>
                <div className="space-y-1">
                  {groupItems.map((t) => {
                    const active = t.table === activeTable;
                    return (
                      <button
                        key={t.table}
                        type="button"
                        onClick={() => handleSelectTable(t.table)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                          active
                            ? 'bg-clinic-700 text-white shadow-xs'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="truncate">{t.label}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {t.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </aside>

          {/* Right Workspace: Selected Table + Search + CRUD + Pagination */}
          <section className="min-w-0 space-y-4 xl:col-span-9">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-extrabold text-slate-900">
                    Tabel {activeTableDef?.label || activeTable}
                  </h2>
                  <code className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    {activeTable}
                  </code>
                </div>
                <p className="text-xs text-slate-500">
                  Diurutkan dari data terbaru • Menampilkan maksimal 20 baris per halaman
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-56 sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder={`Cari di ${activeTableDef?.label || 'tabel'}...`}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-9 pr-3 text-xs focus:border-clinic-700 focus:bg-white focus:outline-none"
                  />
                </div>

                <Button size="sm" variant="secondary" onClick={() => refetch()}>
                  <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                </Button>

                <Button
                  size="sm"
                  onClick={() => {
                    setModalError('');
                    setEditingRow(null);
                    setRecordModalOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Tambah Data
                </Button>
              </div>
            </div>

            {feedback.text && (
              <div
                className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                  feedback.type === 'error'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                }`}
              >
                <span>{feedback.text}</span>
                <button
                  type="button"
                  onClick={() => setFeedback({ type: 'success', text: '' })}
                  className="underline"
                >
                  Tutup
                </button>
              </div>
            )}

            {/* Data Table */}
            {isLoadingRows ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Memuat 20 data terbaru dari tabel {activeTable}...
              </div>
            ) : (
              <Table
                data={tableData?.rows || []}
                rowKey={(row) =>
                  (activeTableDef?.pk || ['id']).map((k) => row[k]).join('::')
                }
                columns={visibleTableCols}
                emptyState={
                  <EmptyState
                    icon={Database}
                    title={`Belum ada data di tabel ${activeTableDef?.label || activeTable}`}
                    description="Klik tombol Tambah Data atau ubah kata kunci pencarian."
                  />
                }
              />
            )}

            {/* Pagination (20 newest per page) */}
            {tableData && (
              <Pagination
                page={tableData.page}
                totalPages={tableData.totalPages}
                total={tableData.total}
                limit={PAGE_LIMIT}
                onPageChange={(nextPage) => setPage(nextPage)}
              />
            )}
          </section>
        </div>
      )}

      {/* Create / Edit Record Modal */}
      <AdminRecordModal
        isOpen={recordModalOpen}
        tableDef={activeTableDef}
        editingRow={editingRow}
        onClose={() => {
          setRecordModalOpen(false);
          setEditingRow(null);
          setModalError('');
        }}
        onSubmit={handleSaveRecord}
        isSaving={createMut.isPending || updateMut.isPending}
        serverError={modalError}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingRow)}
        onClose={() => setDeletingRow(null)}
        title={`Hapus Baris dari ${activeTableDef?.label || activeTable}?`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeletingRow(null)}>
              Batal
            </Button>
            <Button
              variant="danger"
              disabled={deleteMut.isPending}
              onClick={() => {
                if (!deletingRow || !activeTableDef) return;
                deleteMut.mutate(extractPk(deletingRow, activeTableDef.pk));
              }}
            >
              {deleteMut.isPending ? 'Menghapus...' : 'Ya, Hapus Permanen'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-slate-700">
          {SENSITIVE_TABLES.has(activeTable) && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>
                <strong>Perhatian Rekam Medis / Audit:</strong> Menghapus data klinis atau audit
                log secara permanen dapat memengaruhi jejak audit klinik. Pastikan tindakan ini
                benar-benar diperlukan.
              </span>
            </div>
          )}
          <p>
            Primary Key yang akan dihapus:{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-bold text-slate-900">
              {deletingRow && activeTableDef
                ? JSON.stringify(extractPk(deletingRow, activeTableDef.pk))
                : ''}
            </code>
          </p>
        </div>
      </Modal>
    </div>
  );
}
