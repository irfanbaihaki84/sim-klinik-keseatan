import { createInitialDb } from './seedData.js';
import { todayIso } from '@/shared/utils/formatDate.js';

const DB_KEY = 'simklinik_db_v1';

function readDb() {
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback to seed
  }
  const initial = createInitialDb();
  writeDb(initial);
  return initial;
}

function writeDb(db) {
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota errors (e.g. very large uploaded data URL)
  }
}

export function resetMockDb() {
  const initial = createInitialDb();
  writeDb(initial);
  return initial;
}

function makeJwt(payload) {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = btoa(JSON.stringify(payload));
  return `${header}.${body}.mock-signature`;
}

function parseJwt(token) {
  try {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length < 2) return null;
    return JSON.parse(atob(parts[1]));
  } catch {
    return null;
  }
}

function addAudit(db, user, action, detail) {
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 100)}`,
    timestamp: new Date().toISOString(),
    actor: user?.name || 'System',
    role: user?.role || 'SYSTEM',
    action,
    detail,
  });
}

function buildInvoiceDetails(db, visit) {
  const patient = db.patients.find((p) => p.id === visit.patientId);
  const poli = db.polis.find((p) => p.id === visit.poliId);
  const items = [];

  (visit.selectedProcedures || []).forEach((procId) => {
    const proc = db.procedures.find((p) => p.id === procId);
    if (proc) {
      items.push({
        category: 'Tindakan',
        name: proc.name,
        qty: 1,
        unitPrice: proc.price,
        subtotal: proc.price,
      });
    }
  });

  db.labOrders
    .filter((lo) => lo.visitId === visit.id)
    .forEach((lo) => {
      lo.items.forEach((it) => {
        items.push({
          category: 'Laboratorium',
          name: `${it.name} (${lo.orderNumber})`,
          qty: 1,
          unitPrice: it.price,
          subtotal: it.price,
        });
      });
    });

  db.radiologyOrders
    .filter((ro) => ro.visitId === visit.id)
    .forEach((ro) => {
      items.push({
        category: 'Radiologi',
        name: `${ro.examName} (${ro.orderNumber})`,
        qty: 1,
        unitPrice: ro.price,
        subtotal: ro.price,
      });
    });

  db.prescriptions
    .filter((rx) => rx.visitId === visit.id)
    .forEach((rx) => {
      rx.items.forEach((it) => {
        items.push({
          category: 'Farmasi',
          name: `${it.name} (${it.qty} ${it.unit})`,
          qty: it.qty,
          unitPrice: it.price,
          subtotal: it.qty * it.price,
        });
      });
    });

  const subtotal = items.reduce((sum, i) => sum + i.subtotal, 0);
  const existingInv = db.invoices.find((inv) => inv.visitId === visit.id);
  const invoiceNumber =
    existingInv?.invoiceNumber ||
    `INV-2026-${String(db.invoices.length + 1).padStart(4, '0')}`;

  return {
    id: existingInv?.id || `inv-${visit.id}`,
    invoiceNumber,
    visitId: visit.id,
    queueNumber: visit.queueNumber,
    date: existingInv?.date || visit.date,
    patient,
    poliName: poli?.name || '-',
    status: existingInv?.status || 'UNPAID',
    items,
    subtotal,
    discount: existingInv?.discount || 0,
    total: Math.max(0, subtotal - (existingInv?.discount || 0)),
    paymentMethod: existingInv?.paymentMethod || null,
    paidAmount: existingInv?.paidAmount || 0,
    changeAmount: existingInv?.changeAmount || 0,
    cashierName: existingInv?.cashierName || null,
    paidAt: existingInv?.paidAt || null,
  };
}

function ok(config, data, status = 200) {
  return {
    data,
    status,
    statusText: 'OK',
    headers: {},
    config,
  };
}

function fail(config, status, message) {
  const err = new Error(message);
  err.response = {
    status,
    data: { message },
    headers: {},
    config,
  };
  return Promise.reject(err);
}

export async function mockApiAdapter(config) {
  await new Promise((r) => window.setTimeout(r, 120));

  const method = (config.method || 'get').toUpperCase();
  const rawUrl = config.url || '';
  const [pathname, queryString] = rawUrl.split('?');
  const params = new URLSearchParams(queryString || '');
  const body =
    typeof config.data === 'string' && config.data ? JSON.parse(config.data) : config.data || {};

  const db = readDb();

  // Public routes
  if (method === 'POST' && pathname === '/auth/login') {
    const { username, password } = body;
    const found = db.users.find(
      (u) => u.username.toLowerCase() === String(username || '').trim().toLowerCase()
    );
    if (!found || found.password !== password) {
      return fail(config, 401, 'Username atau password salah. Periksa kembali kredensial Anda.');
    }
    if (!found.active) {
      return fail(config, 403, 'Akun Anda dinonaktifkan. Hubungi Admin Klinik.');
    }
    const safeUser = {
      id: found.id,
      username: found.username,
      name: found.name,
      role: found.role,
      poliId: found.poliId,
    };
    const accessToken = makeJwt({ sub: found.id, role: found.role, exp: Date.now() + 3600 * 1000 });
    const refreshToken = makeJwt({ sub: found.id, type: 'refresh', exp: Date.now() + 86400 * 1000 });
    addAudit(db, safeUser, 'LOGIN', `${safeUser.name} (${safeUser.role}) masuk ke sistem`);
    writeDb(db);
    return ok(config, { user: safeUser, accessToken, refreshToken });
  }

  if (method === 'POST' && pathname === '/auth/refresh') {
    const payload = parseJwt(body.refreshToken);
    if (!payload || payload.type !== 'refresh') {
      return fail(config, 401, 'Refresh token tidak valid atau kedaluwarsa.');
    }
    const found = db.users.find((u) => u.id === payload.sub && u.active);
    if (!found) return fail(config, 401, 'Pengguna tidak ditemukan.');
    const accessToken = makeJwt({ sub: found.id, role: found.role, exp: Date.now() + 3600 * 1000 });
    return ok(config, { accessToken });
  }

  // Public Queue TV Display (No sensitive SOAP/clinical data exposed!)
  if (method === 'GET' && pathname === '/queue/display') {
    const today = todayIso();
    const todayVisits = db.visits.filter((v) => v.date === today);
    const display = db.polis
      .filter((p) => p.active)
      .map((poli) => {
        const list = todayVisits.filter((v) => v.poliId === poli.id);
        const activeCall =
          list.find((v) => v.status === 'CALLED') ||
          list.find((v) => v.status === 'IN_EXAM') ||
          null;
        const waiting = list
          .filter((v) => v.status === 'WAITING')
          .map((v) => ({
            id: v.id,
            queueNumber: v.queueNumber,
            patientInitial:
              db.patients
                .find((p) => p.id === v.patientId)
                ?.name?.split(' ')
                .map((w, idx) => (idx === 0 ? w : `${w[0]}.`))
                .join(' ') || 'Pasien',
          }));
        const activePatient = activeCall
          ? db.patients.find((p) => p.id === activeCall.patientId)
          : null;
        return {
          poliId: poli.id,
          poliName: poli.name,
          poliCode: poli.code,
          currentQueue: activeCall?.queueNumber || '—',
          currentStatus: activeCall?.status || null,
          currentPatientName: activePatient
            ? activePatient.name
                .split(' ')
                .map((w, idx) => (idx === 0 ? w : `${w[0]}.`))
                .join(' ')
            : 'Menunggu panggilan',
          waitingCount: waiting.length,
          waitingList: waiting.slice(0, 5),
        };
      });
    return ok(config, { updatedAt: new Date().toISOString(), polis: display });
  }

  // Auth Guard for all protected endpoints
  const authHeader = config.headers?.Authorization || config.headers?.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  const jwtPayload = parseJwt(token);
  const currentUser = jwtPayload ? db.users.find((u) => u.id === jwtPayload.sub) : null;
  if (!currentUser) {
    return fail(config, 401, 'Sesi berakhir. Silakan login kembali.');
  }

  if (method === 'GET' && pathname === '/auth/me') {
    const { password, ...safeUser } = currentUser;
    return ok(config, { user: safeUser });
  }

  // =========================================================================
  // PATIENTS & RECEPTION
  // =========================================================================
  if (method === 'GET' && pathname === '/patients') {
    const q = (params.get('q') || '').trim().toLowerCase();
    const list = db.patients.filter((p) => {
      if (!q) return true;
      return `${p.rmNumber} ${p.name} ${p.nik} ${p.phone}`.toLowerCase().includes(q);
    });
    return ok(config, list);
  }

  if (method === 'POST' && pathname === '/patients') {
    if (!['RECEPTIONIST', 'ADMIN'].includes(currentUser.role)) {
      return fail(config, 403, 'Akses ditolak: hanya Resepsionis atau Admin.');
    }
    const nextNum = String(db.patients.length + 1).padStart(4, '0');
    const newPatient = {
      id: `pat-${Date.now()}`,
      rmNumber: `RM-2026-${nextNum}`,
      nik: body.nik || '',
      name: body.name,
      gender: body.gender || 'L',
      birthDate: body.birthDate || '1990-01-01',
      phone: body.phone || '',
      address: body.address || '',
      paymentType: body.paymentType || 'UMUM',
      allergies: Array.isArray(body.allergies)
        ? body.allergies
        : String(body.allergies || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
      createdAt: new Date().toISOString(),
    };
    db.patients.unshift(newPatient);
    addAudit(db, currentUser, 'CREATE_PATIENT', `Pasien baru ${newPatient.rmNumber} (${newPatient.name})`);
    writeDb(db);
    return ok(config, newPatient, 201);
  }

  if (method === 'GET' && pathname === '/visits') {
    const poliFilter = params.get('poliId');
    const visits = db.visits
      .filter((v) => !poliFilter || v.poliId === poliFilter)
      .map((v) => {
        const patient = db.patients.find((p) => p.id === v.patientId);
        const poli = db.polis.find((p) => p.id === v.poliId);
        const doctor = db.users.find((u) => u.id === v.doctorId);

        // RBAC Enforcement: Receptionist CANNOT view detailed SOAP notes or sensitive lab results!
        if (currentUser.role === 'RECEPTIONIST') {
          return {
            id: v.id,
            queueNumber: v.queueNumber,
            date: v.date,
            status: v.status,
            poliId: v.poliId,
            poliName: poli?.name || '-',
            doctorName: doctor?.name || '-',
            complaint: v.complaint,
            patient,
            createdAt: v.createdAt,
          };
        }

        return {
          ...v,
          poliName: poli?.name || '-',
          doctorName: doctor?.name || '-',
          patient,
        };
      });
    return ok(config, visits);
  }

  if (method === 'POST' && pathname === '/visits') {
    if (!['RECEPTIONIST', 'ADMIN'].includes(currentUser.role)) {
      return fail(config, 403, 'Hanya Resepsionis yang dapat mendaftarkan kunjungan.');
    }
    const poli = db.polis.find((p) => p.id === body.poliId);
    if (!poli) return fail(config, 400, 'Poli tujuan tidak valid.');
    const today = todayIso();
    const countPoliToday = db.visits.filter((v) => v.date === today && v.poliId === poli.id).length;
    const queueNumber = `${poli.code}-${String(countPoliToday + 1).padStart(3, '0')}`;
    const defaultDoc = db.users.find((u) => u.poliId === poli.id && u.active);
    const defaultConsultProc = db.procedures.find((p) => p.poliId === poli.id);

    const visit = {
      id: `vis-${Date.now()}`,
      queueNumber,
      date: today,
      patientId: body.patientId,
      poliId: poli.id,
      doctorId: body.doctorId || defaultDoc?.id || null,
      status: 'WAITING',
      complaint: body.complaint || '',
      soap: {
        subjective: body.complaint || '',
        objective: '',
        assessment: '',
        plan: '',
        icd10Code: '',
        icd10Name: '',
        vitals: { bp: '', hr: '', temp: '', rr: '', weight: '', height: '' },
      },
      odontogram: {},
      selectedProcedures: defaultConsultProc ? [defaultConsultProc.id] : [],
      createdAt: new Date().toISOString(),
    };

    db.visits.push(visit);
    const patient = db.patients.find((p) => p.id === visit.patientId);
    addAudit(db, currentUser, 'REGISTER_VISIT', `Antrean ${queueNumber} (${patient?.name}) ke ${poli.name}`);
    writeDb(db);
    return ok(config, { ...visit, poliName: poli.name, patient }, 201);
  }

  const callMatch = pathname.match(/^\/visits\/([^/]+)\/call$/);
  if (method === 'PATCH' && callMatch) {
    const visitId = callMatch[1];
    const visit = db.visits.find((v) => v.id === visitId);
    if (!visit) return fail(config, 404, 'Kunjungan tidak ditemukan.');
    // Reset other CALLED visits in same poli
    db.visits.forEach((v) => {
      if (v.poliId === visit.poliId && v.status === 'CALLED') {
        v.status = 'WAITING';
      }
    });
    visit.status = 'CALLED';
    writeDb(db);
    return ok(config, visit);
  }

  // =========================================================================
  // DOCTOR WORKSPACE (GENERAL & DENTAL)
  // =========================================================================
  const visitDetailMatch = pathname.match(/^\/visits\/([^/]+)$/);
  if (method === 'GET' && visitDetailMatch) {
    if (!['DOCTOR_GENERAL', 'DOCTOR_DENTAL'].includes(currentUser.role)) {
      return fail(config, 403, 'Catatan medis detail hanya dapat diakses oleh Dokter.');
    }
    const visit = db.visits.find((v) => v.id === visitDetailMatch[1]);
    if (!visit) return fail(config, 404, 'Kunjungan tidak ditemukan.');
    const patient = db.patients.find((p) => p.id === visit.patientId);
    const poli = db.polis.find((p) => p.id === visit.poliId);
    const labOrders = db.labOrders.filter((lo) => lo.visitId === visit.id);
    const radiologyOrders = db.radiologyOrders.filter((ro) => ro.visitId === visit.id);
    const prescriptions = db.prescriptions.filter((rx) => rx.visitId === visit.id);
    return ok(config, {
      ...visit,
      patient,
      poliName: poli?.name || '-',
      labOrders,
      radiologyOrders,
      prescriptions,
    });
  }

  if (method === 'PUT' && visitDetailMatch) {
    if (!['DOCTOR_GENERAL', 'DOCTOR_DENTAL'].includes(currentUser.role)) {
      return fail(config, 403, 'Hanya Dokter yang dapat mengubah catatan SOAP.');
    }
    const visit = db.visits.find((v) => v.id === visitDetailMatch[1]);
    if (!visit) return fail(config, 404, 'Kunjungan tidak ditemukan.');

    if (body.soap) visit.soap = { ...visit.soap, ...body.soap };
    if (body.odontogram) visit.odontogram = body.odontogram;
    if (Array.isArray(body.selectedProcedures)) visit.selectedProcedures = body.selectedProcedures;
    if (body.status) visit.status = body.status;

    if (visit.status === 'COMPLETED') {
      // Ensure unified billing invoice exists for Cashier
      const existingInv = db.invoices.find((inv) => inv.visitId === visit.id);
      if (!existingInv) {
        db.invoices.unshift({
          id: `inv-${Date.now()}`,
          invoiceNumber: `INV-2026-${String(db.invoices.length + 1).padStart(4, '0')}`,
          visitId: visit.id,
          patientId: visit.patientId,
          date: visit.date,
          status: 'UNPAID',
          discount: 0,
          paymentMethod: null,
          paidAmount: 0,
          changeAmount: 0,
          cashierName: null,
          paidAt: null,
        });
      }
      addAudit(db, currentUser, 'COMPLETE_EXAM', `Menyelesaikan pemeriksaan ${visit.queueNumber} (${visit.soap.icd10Code || 'tanpa ICD-10'})`);
    }

    writeDb(db);
    return ok(config, visit);
  }

  // Doctor Creates Lab Order
  if (method === 'POST' && pathname === '/lab-orders') {
    if (!['DOCTOR_GENERAL', 'DOCTOR_DENTAL'].includes(currentUser.role)) {
      return fail(config, 403, 'Hanya Dokter yang dapat mengirim order laboratorium.');
    }
    const visit = db.visits.find((v) => v.id === body.visitId);
    if (!visit) return fail(config, 404, 'Kunjungan tidak ditemukan.');
    const items = (body.catalogIds || [])
      .map((cid) => db.labCatalog.find((c) => c.id === cid))
      .filter(Boolean)
      .map((c) => ({
        catalogId: c.id,
        name: c.name,
        unit: c.unit,
        refMin: c.refMin,
        refMax: c.refMax,
        price: c.price,
        value: '',
        flag: '',
      }));
    if (items.length === 0) return fail(config, 400, 'Pilih minimal 1 parameter lab.');

    const order = {
      id: `lo-${Date.now()}`,
      orderNumber: `LAB-2026-${String(db.labOrders.length + 1).padStart(3, '0')}`,
      visitId: visit.id,
      patientId: visit.patientId,
      doctorName: currentUser.name,
      status: 'PENDING',
      notes: body.notes || '',
      items,
      validatedBy: null,
      validatedAt: null,
      createdAt: new Date().toISOString(),
    };
    db.labOrders.unshift(order);
    addAudit(db, currentUser, 'CREATE_LAB_ORDER', `Order ${order.orderNumber} (${items.length} parameter)`);
    writeDb(db);
    return ok(config, order, 201);
  }

  // Doctor Creates Radiology Order
  if (method === 'POST' && pathname === '/radiology-orders') {
    if (!['DOCTOR_GENERAL', 'DOCTOR_DENTAL'].includes(currentUser.role)) {
      return fail(config, 403, 'Hanya Dokter yang dapat mengirim order radiologi.');
    }
    const visit = db.visits.find((v) => v.id === body.visitId);
    const exam = db.radiologyCatalog.find((r) => r.id === body.examId);
    if (!visit || !exam) return fail(config, 400, 'Data kunjungan atau pemeriksaan tidak valid.');

    const order = {
      id: `ro-${Date.now()}`,
      orderNumber: `RAD-2026-${String(db.radiologyOrders.length + 1).padStart(3, '0')}`,
      visitId: visit.id,
      patientId: visit.patientId,
      doctorName: currentUser.name,
      examId: exam.id,
      examName: exam.name,
      price: exam.price,
      clinicalNote: body.clinicalNote || '',
      status: 'PENDING',
      minioObjectKey: '',
      imageUrl: '',
      fileName: '',
      fileType: '',
      expertise: '',
      completedBy: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
    };
    db.radiologyOrders.unshift(order);
    addAudit(db, currentUser, 'CREATE_RAD_ORDER', `Order ${order.orderNumber} (${exam.name})`);
    writeDb(db);
    return ok(config, order, 201);
  }

  // Doctor Creates Prescription
  if (method === 'POST' && pathname === '/prescriptions') {
    if (!['DOCTOR_GENERAL', 'DOCTOR_DENTAL'].includes(currentUser.role)) {
      return fail(config, 403, 'Hanya Dokter yang dapat membuat resep obat.');
    }
    const visit = db.visits.find((v) => v.id === body.visitId);
    if (!visit) return fail(config, 404, 'Kunjungan tidak ditemukan.');
    const items = (body.items || [])
      .map((it) => {
        const med = db.medicines.find((m) => m.id === it.medicineId);
        if (!med) return null;
        return {
          medicineId: med.id,
          name: med.name,
          qty: Math.max(1, Number(it.qty) || 1),
          unit: med.unit,
          dosage: it.dosage || 'Sesuai anjuran dokter',
          price: med.price,
        };
      })
      .filter(Boolean);
    if (items.length === 0) return fail(config, 400, 'Tambahkan minimal 1 item obat.');

    const rx = {
      id: `rx-${Date.now()}`,
      rxNumber: `RSP-2026-${String(db.prescriptions.length + 1).padStart(3, '0')}`,
      visitId: visit.id,
      patientId: visit.patientId,
      doctorName: currentUser.name,
      status: 'PENDING',
      pharmacistNote: '',
      dispensedBy: null,
      dispensedAt: null,
      items,
      createdAt: new Date().toISOString(),
    };
    db.prescriptions.unshift(rx);
    addAudit(db, currentUser, 'CREATE_PRESCRIPTION', `Resep ${rx.rxNumber} (${items.length} obat)`);
    writeDb(db);
    return ok(config, rx, 201);
  }

  // =========================================================================
  // LAB STAFF MODULE (Restricted to Lab Orders + Patient Allergies Only!)
  // =========================================================================
  if (method === 'GET' && pathname === '/lab-orders') {
    if (!['LAB_STAFF', 'DOCTOR_GENERAL', 'DOCTOR_DENTAL'].includes(currentUser.role)) {
      return fail(config, 403, 'Akses order laboratorium ditolak.');
    }
    const list = db.labOrders.map((lo) => {
      const p = db.patients.find((pat) => pat.id === lo.patientId);
      return {
        ...lo,
        patientSummary: p
          ? { rmNumber: p.rmNumber, name: p.name, gender: p.gender, birthDate: p.birthDate, allergies: p.allergies }
          : null,
      };
    });
    return ok(config, list);
  }

  const labValidateMatch = pathname.match(/^\/lab-orders\/([^/]+)\/results$/);
  if (method === 'PUT' && labValidateMatch) {
    if (currentUser.role !== 'LAB_STAFF') {
      return fail(config, 403, 'Hanya Staf Laboratorium yang berhak mengisi dan memvalidasi hasil lab.');
    }
    const order = db.labOrders.find((lo) => lo.id === labValidateMatch[1]);
    if (!order) return fail(config, 404, 'Order lab tidak ditemukan.');
    if (order.status === 'VALIDATED') {
      return fail(config, 409, 'Hasil lab sudah divalidasi dan terkunci permanen.');
    }

    order.items = order.items.map((item) => {
      const updated = (body.items || []).find((u) => u.catalogId === item.catalogId);
      const rawVal = updated ? String(updated.value ?? '').trim() : item.value;
      const numeric = parseFloat(rawVal);
      let flag = '';
      if (!Number.isNaN(numeric)) {
        if (numeric < item.refMin) flag = 'LOW';
        else if (numeric > item.refMax) flag = 'HIGH';
        else flag = 'NORMAL';
      }
      return { ...item, value: rawVal, flag };
    });

    if (body.validate) {
      const incomplete = order.items.some((i) => !i.value);
      if (incomplete) {
        return fail(config, 400, 'Semua nilai hasil harus diisi sebelum validasi.');
      }
      order.status = 'VALIDATED';
      order.validatedBy = currentUser.name;
      order.validatedAt = new Date().toISOString();
      addAudit(db, currentUser, 'VALIDATE_LAB', `Validasi hasil ${order.orderNumber}`);
    } else {
      order.status = 'IN_PROGRESS';
    }

    writeDb(db);
    return ok(config, order);
  }

  // =========================================================================
  // RADIOLOGY MODULE (Restricted to Radiology Orders + Allergies + MinIO)
  // =========================================================================
  if (method === 'GET' && pathname === '/radiology-orders') {
    if (!['RADIOLOGY_STAFF', 'DOCTOR_GENERAL', 'DOCTOR_DENTAL'].includes(currentUser.role)) {
      return fail(config, 403, 'Akses order radiologi ditolak.');
    }
    const list = db.radiologyOrders.map((ro) => {
      const p = db.patients.find((pat) => pat.id === ro.patientId);
      return {
        ...ro,
        patientSummary: p
          ? { rmNumber: p.rmNumber, name: p.name, gender: p.gender, birthDate: p.birthDate, allergies: p.allergies }
          : null,
      };
    });
    return ok(config, list);
  }

  const radUpdateMatch = pathname.match(/^\/radiology-orders\/([^/]+)$/);
  if (method === 'PUT' && radUpdateMatch) {
    if (currentUser.role !== 'RADIOLOGY_STAFF') {
      return fail(config, 403, 'Hanya Staf Radiologi yang dapat mengunggah citra dan menyelesaikan order.');
    }
    const order = db.radiologyOrders.find((ro) => ro.id === radUpdateMatch[1]);
    if (!order) return fail(config, 404, 'Order radiologi tidak ditemukan.');
    if (order.status === 'COMPLETED') {
      return fail(config, 409, 'Hasil radiologi sudah diselesaikan dan terkunci.');
    }

    if (body.imageUrl) {
      order.imageUrl = body.imageUrl;
      order.fileName = body.fileName || 'citra-radiologi.jpg';
      order.fileType = body.fileType || 'image/jpeg';
      order.minioObjectKey = `minio://klinik-radiology/${todayIso()}/${order.orderNumber}-${order.fileName}`;
    }
    if (typeof body.expertise === 'string') {
      order.expertise = body.expertise;
    }
    if (body.complete) {
      if (!order.imageUrl || !order.expertise.trim()) {
        return fail(config, 400, 'Unggah citra dan tulis catatan ekspertise sebelum menyelesaikan order.');
      }
      order.status = 'COMPLETED';
      order.completedBy = currentUser.name;
      order.completedAt = new Date().toISOString();
      addAudit(db, currentUser, 'COMPLETE_RADIOLOGY', `Menyelesaikan ${order.orderNumber} (${order.minioObjectKey})`);
    }
    writeDb(db);
    return ok(config, order);
  }

  // =========================================================================
  // PHARMACY MODULE (Dispense + Auto Deduct Stock + Manual Stock Entry)
  // =========================================================================
  if (method === 'GET' && pathname === '/prescriptions') {
    if (!['PHARMACIST', 'DOCTOR_GENERAL', 'DOCTOR_DENTAL'].includes(currentUser.role)) {
      return fail(config, 403, 'Akses antrean resep ditolak.');
    }
    const list = db.prescriptions.map((rx) => {
      const p = db.patients.find((pat) => pat.id === rx.patientId);
      const enrichedItems = rx.items.map((it) => {
        const med = db.medicines.find((m) => m.id === it.medicineId);
        return {
          ...it,
          currentStock: med?.stock ?? 0,
          minStock: med?.minStock ?? 0,
        };
      });
      return {
        ...rx,
        items: enrichedItems,
        patientSummary: p
          ? { rmNumber: p.rmNumber, name: p.name, allergies: p.allergies }
          : null,
      };
    });
    return ok(config, list);
  }

  const dispenseMatch = pathname.match(/^\/prescriptions\/([^/]+)\/dispense$/);
  if (method === 'POST' && dispenseMatch) {
    if (currentUser.role !== 'PHARMACIST') {
      return fail(config, 403, 'Hanya Apoteker yang berwenang menyerahkan obat.');
    }
    const rx = db.prescriptions.find((r) => r.id === dispenseMatch[1]);
    if (!rx) return fail(config, 404, 'Resep tidak ditemukan.');
    if (rx.status === 'DISPENSED') return fail(config, 409, 'Resep ini sudah diserahkan sebelumnya.');

    // Check stock availability before deducting
    for (const item of rx.items) {
      const med = db.medicines.find((m) => m.id === item.medicineId);
      if (!med || med.stock < item.qty) {
        return fail(
          config,
          400,
          `Stok ${item.name} tidak mencukupi (tersedia ${med?.stock ?? 0}, butuh ${item.qty}).`
        );
      }
    }

    // Deduct stock automatically
    for (const item of rx.items) {
      const med = db.medicines.find((m) => m.id === item.medicineId);
      med.stock -= item.qty;
      db.stockMutations.unshift({
        id: `mut-${Date.now()}-${med.id}`,
        medicineId: med.id,
        medicineName: med.name,
        type: 'OUT',
        qty: item.qty,
        note: `Serah obat ${rx.rxNumber}`,
        actor: currentUser.name,
        createdAt: new Date().toISOString(),
      });
    }

    rx.status = 'DISPENSED';
    rx.pharmacistNote = body.pharmacistNote || '';
    rx.dispensedBy = currentUser.name;
    rx.dispensedAt = new Date().toISOString();
    addAudit(db, currentUser, 'DISPENSE_RX', `Menyerahkan obat ${rx.rxNumber} & potong stok otomatis`);
    writeDb(db);
    return ok(config, rx);
  }

  if (method === 'POST' && pathname === '/pharmacy/stock-in') {
    if (!['PHARMACIST', 'ADMIN'].includes(currentUser.role)) {
      return fail(config, 403, 'Hanya Apoteker atau Admin yang dapat mencatat stok masuk.');
    }
    const med = db.medicines.find((m) => m.id === body.medicineId);
    const qty = Number(body.qty);
    if (!med || !qty || qty <= 0) {
      return fail(config, 400, 'Pilih obat dan masukkan jumlah stok masuk yang valid.');
    }
    med.stock += qty;
    const mutation = {
      id: `mut-${Date.now()}`,
      medicineId: med.id,
      medicineName: med.name,
      type: 'IN',
      qty,
      note: body.note || 'Stok masuk manual',
      actor: currentUser.name,
      createdAt: new Date().toISOString(),
    };
    db.stockMutations.unshift(mutation);
    addAudit(db, currentUser, 'STOCK_IN', `Stok masuk +${qty} ${med.unit} ${med.name}`);
    writeDb(db);
    return ok(config, { medicine: med, mutation }, 201);
  }

  if (method === 'GET' && pathname === '/pharmacy/stock-mutations') {
    return ok(config, db.stockMutations.slice(0, 30));
  }

  // =========================================================================
  // CASHIER / BILLING MODULE
  // =========================================================================
  if (method === 'GET' && pathname === '/invoices') {
    if (!['CASHIER', 'ADMIN'].includes(currentUser.role)) {
      return fail(config, 403, 'Hanya Kasir atau Admin yang dapat melihat daftar tagihan.');
    }
    // Pull every completed visit OR visit that already has an invoice
    const billableVisits = db.visits.filter(
      (v) => v.status === 'COMPLETED' || db.invoices.some((inv) => inv.visitId === v.id)
    );
    const invoices = billableVisits.map((v) => buildInvoiceDetails(db, v));
    return ok(config, invoices);
  }

  const payMatch = pathname.match(/^\/invoices\/([^/]+)\/pay$/);
  if (method === 'POST' && payMatch) {
    if (currentUser.role !== 'CASHIER') {
      return fail(config, 403, 'Hanya Kasir yang berwenang memproses pembayaran.');
    }
    const targetId = payMatch[1];
    let inv = db.invoices.find((i) => i.id === targetId || `inv-${i.visitId}` === targetId);
    const visit = inv
      ? db.visits.find((v) => v.id === inv.visitId)
      : db.visits.find((v) => `inv-${v.id}` === targetId);
    if (!visit) return fail(config, 404, 'Tagihan kunjungan tidak ditemukan.');

    if (!inv) {
      inv = {
        id: `inv-${Date.now()}`,
        invoiceNumber: `INV-2026-${String(db.invoices.length + 1).padStart(4, '0')}`,
        visitId: visit.id,
        patientId: visit.patientId,
        date: visit.date,
        status: 'UNPAID',
        discount: 0,
        paymentMethod: null,
        paidAmount: 0,
        changeAmount: 0,
        cashierName: null,
        paidAt: null,
      };
      db.invoices.unshift(inv);
    }

    if (inv.status === 'PAID') {
      return fail(config, 409, 'Tagihan ini sudah lunas.');
    }

    const detail = buildInvoiceDetails(db, visit);
    const discount = Math.max(0, Math.min(detail.subtotal, Number(body.discount) || 0));
    const finalTotal = Math.max(0, detail.subtotal - discount);
    const methodPay = body.paymentMethod || 'TUNAI';
    const paidAmount = methodPay === 'TUNAI' ? Number(body.paidAmount) || 0 : finalTotal;

    if (methodPay === 'TUNAI' && paidAmount < finalTotal) {
      return fail(config, 400, 'Nominal uang tunai kurang dari total tagihan.');
    }

    inv.discount = discount;
    inv.paymentMethod = methodPay;
    inv.paidAmount = paidAmount;
    inv.changeAmount = Math.max(0, paidAmount - finalTotal);
    inv.status = 'PAID';
    inv.cashierName = currentUser.name;
    inv.paidAt = new Date().toISOString();

    addAudit(
      db,
      currentUser,
      'PAY_INVOICE',
      `Pembayaran ${inv.invoiceNumber} (${methodPay}) Rp ${finalTotal.toLocaleString('id-ID')}`
    );
    writeDb(db);
    return ok(config, buildInvoiceDetails(db, visit));
  }

  // =========================================================================
  // MASTER DATA & ADMIN REPORTS
  // =========================================================================
  if (method === 'GET' && pathname === '/master/all') {
    return ok(config, {
      users: db.users.map(({ password, ...rest }) => rest),
      polis: db.polis,
      procedures: db.procedures,
      medicines: db.medicines,
      labCatalog: db.labCatalog,
      radiologyCatalog: db.radiologyCatalog,
    });
  }

  const masterEntityMatch = pathname.match(/^\/master\/(users|polis|procedures|medicines|labCatalog)$/);
  if (method === 'POST' && masterEntityMatch) {
    if (currentUser.role !== 'ADMIN') {
      return fail(config, 403, 'Hanya Admin yang dapat mengubah Master Data.');
    }
    const entity = masterEntityMatch[1];
    if (entity === 'users') {
      const exists = db.users.some(
        (u) => u.username.toLowerCase() === String(body.username || '').toLowerCase()
      );
      if (exists) return fail(config, 409, 'Username sudah digunakan.');
      const created = {
        id: `u-${Date.now()}`,
        username: body.username.trim(),
        password: body.password || 'password123',
        name: body.name.trim(),
        role: body.role,
        poliId: body.poliId || null,
        active: true,
      };
      db.users.push(created);
      addAudit(db, currentUser, 'CREATE_USER', `Menambah user ${created.username} (${created.role})`);
      writeDb(db);
      const { password, ...safe } = created;
      return ok(config, safe, 201);
    }

    const created = {
      id: `${entity}-${Date.now()}`,
      active: true,
      ...body,
    };
    db[entity].push(created);
    addAudit(db, currentUser, `CREATE_${entity.toUpperCase()}`, `Menambah item master: ${created.name}`);
    writeDb(db);
    return ok(config, created, 201);
  }

  const masterItemMatch = pathname.match(/^\/master\/(users|polis|procedures|medicines|labCatalog)\/([^/]+)$/);
  if (method === 'PATCH' && masterItemMatch) {
    if (currentUser.role !== 'ADMIN') {
      return fail(config, 403, 'Hanya Admin yang dapat mengubah Master Data.');
    }
    const [, entity, id] = masterItemMatch;
    const item = db[entity].find((i) => i.id === id);
    if (!item) return fail(config, 404, 'Data tidak ditemukan.');
    Object.assign(item, body);
    addAudit(db, currentUser, `UPDATE_${entity.toUpperCase()}`, `Mengubah data master ${item.name || item.username}`);
    writeDb(db);
    if (entity === 'users') {
      const { password, ...safe } = item;
      return ok(config, safe);
    }
    return ok(config, item);
  }

  const resetPwdMatch = pathname.match(/^\/master\/users\/([^/]+)\/reset-password$/);
  if (method === 'POST' && resetPwdMatch) {
    if (currentUser.role !== 'ADMIN') {
      return fail(config, 403, 'Hanya Admin yang dapat mereset password pengguna.');
    }
    const target = db.users.find((u) => u.id === resetPwdMatch[1]);
    if (!target) return fail(config, 404, 'Pengguna tidak ditemukan.');
    target.password = body.newPassword || 'klinik123';
    addAudit(db, currentUser, 'RESET_PASSWORD', `Mereset password user ${target.username}`);
    writeDb(db);
    return ok(config, { message: `Password untuk ${target.username} berhasil direset.` });
  }

  if (method === 'GET' && pathname === '/admin/reports') {
    if (currentUser.role !== 'ADMIN') {
      return fail(config, 403, 'Laporan harian & audit log hanya dapat diakses oleh Admin.');
    }
    const from = params.get('from') || '';
    const to = params.get('to') || '';

    const visits = db.visits.filter((v) => {
      if (from && v.date < from) return false;
      if (to && v.date > to) return false;
      return true;
    });

    const transactions = visits
      .filter((v) => v.status === 'COMPLETED' || db.invoices.some((i) => i.visitId === v.id))
      .map((v) => buildInvoiceDetails(db, v));

    const paidTransactions = transactions.filter((t) => t.status === 'PAID');
    const totalRevenue = paidTransactions.reduce((sum, t) => sum + t.total, 0);
    const pendingRevenue = transactions
      .filter((t) => t.status === 'UNPAID')
      .reduce((sum, t) => sum + t.total, 0);

    const lowStockCount = db.medicines.filter((m) => m.stock <= m.minStock).length;

    return ok(config, {
      kpis: {
        totalVisits: visits.length,
        completedVisits: visits.filter((v) => v.status === 'COMPLETED').length,
        totalRevenue,
        pendingRevenue,
        paidCount: paidTransactions.length,
        lowStockCount,
      },
      transactions,
      auditLogs: db.auditLogs.slice(0, 40),
    });
  }

  return fail(config, 404, `Endpoint tidak ditemukan: ${method} ${pathname}`);
}
