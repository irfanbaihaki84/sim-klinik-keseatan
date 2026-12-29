import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Plus, LogIn, Tv, AlertCircle, ShieldCheck, RotateCcw } from 'lucide-react';
import { useAuth } from '@/shared/hooks/useAuth.js';
import { getDefaultRouteForRole, ROLE_META } from '@/shared/utils/roleRoutes.js';
import { resetMockDb } from '@/shared/api/mockBackend.js';
import { Button, Input } from '@/shared/components/index.js';

const DEMO_ACCOUNTS = [
  { username: 'admin', role: 'ADMIN' },
  { username: 'resepsionis', role: 'RECEPTIONIST' },
  { username: 'dr.aditya', role: 'DOCTOR_GENERAL' },
  { username: 'drg.nadia', role: 'DOCTOR_DENTAL' },
  { username: 'lab', role: 'LAB_STAFF' },
  { username: 'radiologi', role: 'RADIOLOGY_STAFF' },
  { username: 'apoteker', role: 'PHARMACIST' },
  { username: 'kasir', role: 'CASHIER' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const isMockMode = import.meta.env.VITE_USE_MOCK_API !== 'false';
  const [username, setUsername] = useState('resepsionis');
  const [password, setPassword] = useState('password123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetNotice, setResetNotice] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Username dan password wajib diisi.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const user = await login(username.trim(), password);
      navigate(getDefaultRouteForRole(user.role), { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal login. Periksa koneksi atau akun Anda.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectRole = (acc) => {
    setUsername(acc.username);
    setPassword('password123');
    setError('');
  };

  const handleResetDemo = () => {
    resetMockDb();
    setResetNotice('Data simulasi klinik berhasil dikembalikan ke kondisi awal.');
    window.setTimeout(() => setResetNotice(''), 3000);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-clinic-50 via-slate-50 to-slate-100 px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-6xl">
        {/* Header Bar */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-clinic-700 text-white shadow-md shadow-clinic-700/20">
              <Plus className="h-6 w-6 stroke-[2.75]" />
            </span>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">SIMKlinik Sehat Harmoni</h1>
              <p className="text-xs font-medium text-slate-500">
                Sistem Rekam Medis &amp; Operasional Klinik (8 Peran RBAC + JWT)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/queue-display"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs transition hover:border-clinic-700 hover:text-clinic-800"
            >
              <Tv className="h-4 w-4 text-clinic-700" />
              Buka Layar TV Antrean
            </Link>
            {isMockMode ? (
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-white"
                title="Reset data demo lokal"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Data Demo
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Terhubung: PostgreSQL API
              </span>
            )}
          </div>
        </div>

        {resetNotice && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
            {resetNotice}
          </div>
        )}

        <div className="grid items-start gap-8 lg:grid-cols-12">
          {/* Login Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lg shadow-slate-900/5 sm:p-8 lg:col-span-5">
            <div className="mb-6">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-clinic-50 px-3 py-1 text-xs font-bold text-clinic-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Autentikasi JWT &amp; RBAC
              </span>
              <h2 className="mt-3 text-2xl font-extrabold text-slate-900">Masuk ke SIMKlinik</h2>
              <p className="mt-1 text-sm text-slate-500">
                Sistem akan mengarahkan otomatis ke modul utama sesuai peran Anda.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <Input
                label="Username"
                name="username"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username peran"
              />

              <Input
                label="Password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                hint="Password default seluruh akun demo: password123"
              />

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" disabled={loading} size="lg" className="w-full">
                <LogIn className="h-4 w-4" />
                {loading ? 'Memverifikasi JWT...' : 'Masuk ke Sistem'}
              </Button>
            </form>
          </div>

          {/* 8 RBAC Role Quick Switcher Guide */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Pilih Akun Demo Berdasarkan Peran (8 RBAC)
                </h3>
                <p className="text-xs text-slate-500">
                  Klik salah satu kartu peran untuk mengisi username otomatis ke form login.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const meta = ROLE_META[acc.role];
                const isSelected = username === acc.username;
                return (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => handleSelectRole(acc)}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      isSelected
                        ? 'border-clinic-700 bg-clinic-50/70 ring-2 ring-clinic-600/20'
                        : 'border-slate-200 bg-slate-50/60 hover:border-clinic-500 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                      >
                        {acc.role}
                      </span>
                      <code className="rounded bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 border border-slate-200">
                        @{acc.username}
                      </code>
                    </div>
                    <p className="mt-2 text-xs font-bold text-slate-900">{meta.label}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                      {meta.summary}
                    </p>
                    <p className="mt-1.5 border-t border-slate-200/70 pt-1.5 text-[11px] text-amber-800">
                      Batasan: {meta.restriction}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
