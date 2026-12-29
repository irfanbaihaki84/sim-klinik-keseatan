import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Receipt, Printer, CheckCircle2, ShieldAlert } from 'lucide-react';
import apiClient from '@/shared/api/client.js';
import { formatCurrency } from '@/shared/utils/formatCurrency.js';
import { Button, Input, Table, StatusBadge, EmptyState } from '@/shared/components/index.js';
import InvoicePrintView from './InvoicePrintView.jsx';

export default function CashierPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState(null);
  const [discount, setDiscount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('TUNAI');
  const [paidAmount, setPaidAmount] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const { data: invoices = [] } = useQuery({
    queryKey: ['invoices'],
    queryFn: async () => (await apiClient.get('/invoices')).data,
  });

  const activeInvoice =
    invoices.find((i) => i.id === selectedId) ||
    invoices.find((i) => i.status === 'UNPAID') ||
    invoices[0] ||
    null;

  const payMut = useMutation({
    mutationFn: ({ id, payload }) => apiClient.post(`/invoices/${id}/pay`, payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      setError('');
      setNotice(`Pembayaran ${res.data.invoiceNumber} berhasil dilunasi!`);
    },
    onError: (err) => {
      setError(err.response?.data?.message || 'Gagal memproses pembayaran.');
    },
  });

  const discountVal = Math.max(
    0,
    Math.min(activeInvoice?.subtotal || 0, Number(discount) || 0)
  );
  const finalTotal = Math.max(0, (activeInvoice?.subtotal || 0) - discountVal);
  const numericPaid = Number(paidAmount) || 0;
  const change = paymentMethod === 'TUNAI' ? Math.max(0, numericPaid - finalTotal) : 0;

  const handleSelectRow = (inv) => {
    setSelectedId(inv.id);
    setDiscount(String(inv.discount || 0));
    setPaymentMethod(inv.paymentMethod || 'TUNAI');
    setPaidAmount(String(inv.paidAmount || inv.total || ''));
    setError('');
  };

  const handleProcessPayment = (e) => {
    e.preventDefault();
    if (!activeInvoice) return;
    if (paymentMethod === 'TUNAI' && numericPaid < finalTotal) {
      setError('Nominal uang tunai kurang dari total yang harus dibayar.');
      return;
    }
    payMut.mutate({
      id: activeInvoice.id,
      payload: {
        discount: discountVal,
        paymentMethod,
        paidAmount: paymentMethod === 'TUNAI' ? numericPaid : finalTotal,
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Kasir &amp; Tagihan Terpadu</h1>
          <p className="text-xs text-slate-500">
            Tindakan, Lab, Radiologi, dan Obat ditarik otomatis ke satu tagihan kunjungan.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
          Item klinis read-only (Kasir hanya memproses diskon &amp; pembayaran)
        </span>
      </div>

      {notice && (
        <div className="no-print flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="underline">
            Tutup
          </button>
        </div>
      )}

      {invoices.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="Belum ada tagihan siap bayar"
          description="Selesaikan pemeriksaan di Workspace Dokter agar tagihan kunjungan otomatis terbentuk."
        />
      ) : (
        <div className="no-print grid items-start gap-6 lg:grid-cols-12">
          {/* Left: Pending & Paid Bills Table */}
          <div className="lg:col-span-7">
            <Table
              data={invoices}
              onRowClick={handleSelectRow}
              columns={[
                {
                  key: 'invoiceNumber',
                  label: 'No. Tagihan',
                  render: (i) => (
                    <div>
                      <strong className="block font-mono text-xs text-clinic-800">
                        {i.invoiceNumber}
                      </strong>
                      <span className="text-[11px] text-slate-500">Antrean {i.queueNumber}</span>
                    </div>
                  ),
                },
                {
                  key: 'patient',
                  label: 'Pasien',
                  render: (i) => (
                    <div>
                      <strong className="block text-sm text-slate-900">{i.patient?.name}</strong>
                      <span className="text-xs text-slate-500">{i.poliName}</span>
                    </div>
                  ),
                },
                {
                  key: 'total',
                  label: 'Total',
                  render: (i) => <strong className="text-slate-900">{formatCurrency(i.total)}</strong>,
                },
                {
                  key: 'status',
                  label: 'Status',
                  render: (i) => <StatusBadge status={i.status} />,
                },
              ]}
            />
          </div>

          {/* Right: Itemized Detail & Payment Panel */}
          {activeInvoice && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 lg:col-span-5">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <span className="font-mono text-xs font-bold text-clinic-700">
                    {activeInvoice.invoiceNumber}
                  </span>
                  <h2 className="text-base font-extrabold text-slate-900">
                    {activeInvoice.patient?.name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {activeInvoice.patient?.rmNumber} • {activeInvoice.poliName}
                  </p>
                </div>
                <StatusBadge status={activeInvoice.status} />
              </div>

              {/* Itemized Clinical Breakdown (Read-Only) */}
              <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50">
                {activeInvoice.items.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div>
                      <span className="mr-1.5 rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-600 border border-slate-200">
                        {item.category}
                      </span>
                      <span className="font-medium text-slate-800">{item.name}</span>
                    </div>
                    <span className="shrink-0 font-bold text-slate-900">
                      {formatCurrency(item.subtotal)}
                    </span>
                  </div>
                ))}
              </div>

              {activeInvoice.status === 'PAID' ? (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs">
                  <div className="flex justify-between font-bold text-emerald-900 text-sm">
                    <span>Total Lunas ({activeInvoice.paymentMethod})</span>
                    <span>{formatCurrency(activeInvoice.total)}</span>
                  </div>
                  {activeInvoice.paymentMethod === 'TUNAI' && (
                    <div className="flex justify-between text-emerald-800">
                      <span>Diterima / Kembalian</span>
                      <span>
                        {formatCurrency(activeInvoice.paidAmount)} /{' '}
                        {formatCurrency(activeInvoice.changeAmount)}
                      </span>
                    </div>
                  )}
                  <Button className="w-full" onClick={() => window.print()}>
                    <Printer className="h-4 w-4" />
                    Cetak Struk Pembayaran
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleProcessPayment} className="space-y-3.5">
                  <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal Rincian</span>
                      <span className="font-semibold">{formatCurrency(activeInvoice.subtotal)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <label htmlFor="cashier-discount" className="text-slate-600">
                        Diskon Nominal (Rp)
                      </label>
                      <input
                        id="cashier-discount"
                        type="number"
                        min={0}
                        max={activeInvoice.subtotal}
                        value={discount}
                        onChange={(e) => setDiscount(e.target.value)}
                        className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right font-bold text-slate-900"
                      />
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-clinic-900">
                      <span>Total Bayar</span>
                      <span>{formatCurrency(finalTotal)}</span>
                    </div>
                  </div>

                  {/* Payment Method */}
                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Metode Pembayaran
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'TUNAI', label: 'Tunai' },
                        { id: 'QRIS', label: 'QRIS' },
                        { id: 'TRANSFER', label: 'Transfer' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setPaymentMethod(m.id);
                            if (m.id !== 'TUNAI') setPaidAmount(String(finalTotal));
                          }}
                          className={`rounded-lg border py-2 text-xs font-bold transition ${
                            paymentMethod === m.id
                              ? 'border-clinic-700 bg-clinic-50 text-clinic-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {paymentMethod === 'TUNAI' && (
                    <div className="space-y-2">
                      <Input
                        label="Uang Tunai Diterima (Rp)"
                        type="number"
                        min={0}
                        value={paidAmount}
                        onChange={(e) => setPaidAmount(e.target.value)}
                        placeholder={String(finalTotal)}
                      />
                      <div className="flex items-center justify-between rounded-lg bg-clinic-50 px-3 py-2 text-xs font-bold text-clinic-900">
                        <span>Kembalian</span>
                        <span className="text-sm">{formatCurrency(change)}</span>
                      </div>
                    </div>
                  )}

                  {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

                  <Button type="submit" variant="success" className="w-full" disabled={payMut.isPending}>
                    <CheckCircle2 className="h-4 w-4" />
                    {payMut.isPending ? 'Memproses...' : 'Proses Bayar & Lunasi'}
                  </Button>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      <InvoicePrintView invoice={activeInvoice} />
    </div>
  );
}
