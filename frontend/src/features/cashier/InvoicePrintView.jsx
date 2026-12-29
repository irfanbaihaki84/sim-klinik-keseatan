import { formatCurrency } from '@/shared/utils/formatCurrency.js';
import { formatDateTime } from '@/shared/utils/formatDate.js';

export default function InvoicePrintView({ invoice }) {
  if (!invoice) return null;

  return (
    <div className="print-only mx-auto max-w-md border border-black p-4 text-xs text-black">
      <div className="border-b border-dashed border-black pb-2 text-center">
        <h2 className="text-base font-extrabold">KLINIK SEHAT HARMONI</h2>
        <p>Jl. Kesehatan Raya No. 48, Kebayoran Baru, Jakarta Selatan</p>
        <p>Telp: (021) 555-0199</p>
      </div>

      <div className="my-2.5 space-y-0.5 border-b border-dashed border-black pb-2">
        <div className="flex justify-between">
          <span>No. Struk:</span>
          <strong>{invoice.invoiceNumber}</strong>
        </div>
        <div className="flex justify-between">
          <span>Tanggal:</span>
          <span>{formatDateTime(invoice.paidAt || new Date())}</span>
        </div>
        <div className="flex justify-between">
          <span>Pasien:</span>
          <span>
            {invoice.patient?.name} ({invoice.patient?.rmNumber})
          </span>
        </div>
        <div className="flex justify-between">
          <span>Poli / Kasir:</span>
          <span>
            {invoice.poliName} / {invoice.cashierName || '-'}
          </span>
        </div>
      </div>

      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-black text-left">
            <th className="py-1">Item</th>
            <th className="py-1 text-right">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, idx) => (
            <tr key={idx}>
              <td className="py-1 pr-2">
                <span className="font-semibold">[{item.category}]</span> {item.name}
              </td>
              <td className="py-1 text-right">{formatCurrency(item.subtotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-2.5 space-y-1 border-t border-dashed border-black pt-2">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>{formatCurrency(invoice.subtotal)}</span>
        </div>
        {invoice.discount > 0 && (
          <div className="flex justify-between">
            <span>Diskon</span>
            <span>-{formatCurrency(invoice.discount)}</span>
          </div>
        )}
        <div className="flex justify-between text-sm font-extrabold">
          <span>TOTAL BAYAR</span>
          <span>{formatCurrency(invoice.total)}</span>
        </div>
        <div className="flex justify-between">
          <span>Metode ({invoice.paymentMethod})</span>
          <span>{formatCurrency(invoice.paidAmount)}</span>
        </div>
        {invoice.paymentMethod === 'TUNAI' && (
          <div className="flex justify-between">
            <span>Kembalian</span>
            <span>{formatCurrency(invoice.changeAmount)}</span>
          </div>
        )}
      </div>

      <p className="mt-4 text-center text-[11px]">
        Terima kasih atas kunjungan Anda. Semoga lekas sembuh!
      </p>
    </div>
  );
}
