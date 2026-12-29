# SIMKlinik Kesehatan (`sim-klinik-kesehatan`)

Sistem Informasi Manajemen & Rekam Medis Klinik Kesehatan (Poli Umum & Poli Gigi) berbasis **React + Vite + Tailwind CSS** (JavaScript murni), **Node.js (Express)**, **PostgreSQL**, dan **MinIO**, siap dijalankan di jaringan lokal (LAN) via **Docker Compose**.

## Fitur Utama (MVP)
- **Auth JWT (Access + Refresh Token) & 8 Peran RBAC**:
  - `ADMIN` — Master data (user + reset password, poli, tindakan/tarif, obat, katalog lab), laporan harian + ekspor CSV, & audit log.
  - `RECEPTIONIST` — Pencarian & pendaftaran pasien (RM otomatis), registrasi kunjungan, antrean per poli, cetak nomor (tanpa akses SOAP/hasil lab sensitif).
  - `DOCTOR_GENERAL` — Workspace Poli Umum split-pane 3 area (profil/alergi, SOAP + tanda vital + autocomplete ICD-10 lokal, order Lab/Radiologi/Resep).
  - `DOCTOR_DENTAL` — Workspace Poli Gigi + **Odontogram SVG interaktif** (32 gigi FDI).
  - `LAB_STAFF` — Antrean order lab, input hasil vs nilai rujukan, flag abnormal otomatis (`LOW`/`HIGH`/`NORMAL`), validasi permanen, & cetak hasil.
  - `RADIOLOGY_STAFF` — Antrean order radiologi, unggah citra JPEG/PNG/PDF ke **MinIO**, viewer zoom/pan, & catatan ekspertise.
  - `PHARMACIST` — Antrean resep read-only, cek stok real-time, serah obat (potong stok otomatis transaksional), peringatan stok minimum, & stok masuk manual.
  - `CASHIER` — Tagihan terpadu otomatis (tindakan + lab + radiologi + obat), diskon nominal, pembayaran Tunai/QRIS/Transfer, hitung kembalian, & cetak struk.
- **Layar TV Antrean Publik (`/queue-display`)** — Tanpa sidebar, auto-polling tiap 5 detik.

## Struktur Proyek
```text
├── docker-compose.yml       # PostgreSQL, MinIO, Backend API, & Frontend Nginx Proxy
├── .env.example             # Template konfigurasi environment
├── backend/                 # Express.js + PostgreSQL + JWT + MinIO
└── frontend/                # React + Vite + Tailwind CSS + React Router + TanStack Query
```

## Menjalankan dengan Docker Compose (Akses LAN)
1. Salin `.env.example` menjadi `.env` (opsional, sesuaikan port & secret):
   ```bash
   cp .env.example .env
   ```
2. Bangun dan jalankan seluruh container:
   ```bash
   docker compose up -d --build
   ```
3. Akses aplikasi:
   - Lokal: `http://localhost:8080`
   - Jaringan Lokal (LAN): `http://<IP-SERVER>:8080`
   - Layar TV Antrean: `http://<IP-SERVER>:8080/queue-display`

## Akun Demo Default (Password: `password123`)
`admin`, `resepsionis`, `dr.aditya`, `drg.nadia`, `lab`, `radiologi`, `apoteker`, `kasir`.
