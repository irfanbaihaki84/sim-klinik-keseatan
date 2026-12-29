import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Users,
  Stethoscope,
  Smile,
  FlaskConical,
  ScanLine,
  Pill,
  Receipt,
  BarChart3,
  Database,
  Tv,
  LogOut,
  Menu,
  X,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '@/shared/hooks/useAuth.js';
import { ROLE_META, SIDEBAR_NAV } from '@/shared/utils/roleRoutes.js';

const ICONS = {
  Users,
  Stethoscope,
  Smile,
  FlaskConical,
  ScanLine,
  Pill,
  Receipt,
  BarChart3,
  Database,
  Tv,
};

export default function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const roleInfo = ROLE_META[user?.role] || {};
  const visibleNav = SIDEBAR_NAV.filter((item) => item.roles.includes(user?.role));

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="no-print fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-clinic-700 text-white shadow-sm">
              <Plus className="h-5 w-5 stroke-[2.75]" />
            </span>
            <div className="leading-tight">
              <strong className="block text-sm font-extrabold text-slate-900">
                SIMKlinik Harmoni
              </strong>
              <span className="text-[11px] font-medium text-slate-500">
                Sistem EMR &amp; Layanan
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Tutup sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Menu modul peran">
          <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Menu Akses ({roleInfo.label})
          </p>
          {visibleNav.map((item) => {
            const Icon = ICONS[item.icon] || Tv;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                    isActive
                      ? 'bg-clinic-50 text-clinic-800 ring-1 ring-clinic-200'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* RBAC Scope & Restriction Reminder Card */}
        <div className="border-t border-slate-200 p-3">
          <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs">
            <div className="mb-1 flex items-center gap-1.5 font-bold text-amber-900">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>Batasan RBAC Peran</span>
            </div>
            <p className="leading-relaxed text-amber-800">{roleInfo.restriction}</p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
          >
            <LogOut className="h-4 w-4" />
            Keluar / Ganti Peran
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Buka sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <p className="text-xs text-slate-500">{roleInfo.summary}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${roleInfo.badgeClass || 'bg-slate-100 text-slate-700'}`}
            >
              {roleInfo.label}
            </span>
            <div className="text-right leading-tight">
              <strong className="block text-sm font-bold text-slate-900">{user?.name}</strong>
              <span className="text-xs text-slate-500">@{user?.username}</span>
            </div>
          </div>
        </header>

        {/* Main View */}
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
