import { pool } from '../db/pool.js';

export function mapPatientRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    rmNumber: row.rm_number,
    nik: row.nik,
    name: row.name,
    gender: row.gender,
    birthDate: row.birth_date,
    phone: row.phone,
    address: row.address,
    paymentType: row.payment_type,
    allergies: row.allergies || [],
    createdAt: row.created_at,
  };
}

export async function buildInvoiceDetail(visitRow) {
  const [patientRes, poliRes, procRes, labRes, radRes, rxRes, invRes] = await Promise.all([
    pool.query('SELECT * FROM patients WHERE id = $1', [visitRow.patient_id]),
    pool.query('SELECT * FROM polis WHERE id = $1', [visitRow.poli_id]),
    pool.query('SELECT * FROM procedures'),
    pool.query('SELECT * FROM lab_orders WHERE visit_id = $1', [visitRow.id]),
    pool.query('SELECT * FROM radiology_orders WHERE visit_id = $1', [visitRow.id]),
    pool.query('SELECT * FROM prescriptions WHERE visit_id = $1', [visitRow.id]),
    pool.query('SELECT * FROM invoices WHERE visit_id = $1', [visitRow.id]),
  ]);

  const patient = mapPatientRow(patientRes.rows[0]);
  const poli = poliRes.rows[0];
  const procMap = new Map(procRes.rows.map((p) => [p.id, p]));
  const items = [];

  const selectedProcs = Array.isArray(visitRow.selected_procedures)
    ? visitRow.selected_procedures
    : [];
  for (const procId of selectedProcs) {
    const proc = procMap.get(procId);
    if (proc) {
      items.push({
        category: 'Tindakan',
        name: proc.name,
        qty: 1,
        unitPrice: proc.price,
        subtotal: proc.price,
      });
    }
  }

  for (const lo of labRes.rows) {
    for (const it of lo.items || []) {
      items.push({
        category: 'Laboratorium',
        name: `${it.name} (${lo.order_number})`,
        qty: 1,
        unitPrice: Number(it.price) || 0,
        subtotal: Number(it.price) || 0,
      });
    }
  }

  for (const ro of radRes.rows) {
    items.push({
      category: 'Radiologi',
      name: `${ro.exam_name} (${ro.order_number})`,
      qty: 1,
      unitPrice: Number(ro.price) || 0,
      subtotal: Number(ro.price) || 0,
    });
  }

  for (const rx of rxRes.rows) {
    for (const it of rx.items || []) {
      const qty = Number(it.qty) || 1;
      const unitPrice = Number(it.price) || 0;
      items.push({
        category: 'Farmasi',
        name: `${it.name} (${qty} ${it.unit})`,
        qty,
        unitPrice,
        subtotal: qty * unitPrice,
      });
    }
  }

  const subtotal = items.reduce((sum, i) => sum + i.subtotal, 0);
  const inv = invRes.rows[0];
  const discount = inv?.discount || 0;

  return {
    id: inv?.id || `inv-${visitRow.id}`,
    invoiceNumber: inv?.invoice_number || `INV-DRAFT-${visitRow.queue_number}`,
    visitId: visitRow.id,
    queueNumber: visitRow.queue_number,
    date: inv?.invoice_date || visitRow.visit_date,
    patient,
    poliName: poli?.name || '-',
    status: inv?.status || 'UNPAID',
    items,
    subtotal,
    discount,
    total: Math.max(0, subtotal - discount),
    paymentMethod: inv?.payment_method || null,
    paidAmount: inv?.paid_amount || 0,
    changeAmount: inv?.change_amount || 0,
    cashierName: inv?.cashier_name || null,
    paidAt: inv?.paid_at || null,
  };
}
