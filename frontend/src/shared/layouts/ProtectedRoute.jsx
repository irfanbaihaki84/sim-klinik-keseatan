import { Navigate, useLocation } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import { useAuth } from '@/shared/hooks/useAuth.js';
import { getDefaultRouteForRole, ROLE_META } from '@/shared/utils/roleRoutes.js';
import { Button } from '@/shared/components/index.js';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const homeRoute = getDefaultRouteForRole(user.role);
    const meta = ROLE_META[user.role];

    return (
      <div className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
        <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-red-50 text-red-600">
          <ShieldOff className="h-7 w-7" />
        </div>
        <h1 className="text-lg font-extrabold text-slate-900">Akses Modul Dibatasi (403)</h1>
        <p className="mt-2 text-sm text-slate-600">
          Akun Anda masuk sebagai <strong>{meta?.label || user.role}</strong>. Halaman ini tidak
          termasuk dalam cakupan kewenangan peran Anda.
        </p>
        {meta?.restriction && (
          <p className="mt-3 rounded-xl bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800">
            Batasan peran: {meta.restriction}
          </p>
        )}
        <a href={homeRoute} className="mt-6">
          <Button>Kembali ke Halaman Utama Peran</Button>
        </a>
      </div>
    );
  }

  return children;
}
