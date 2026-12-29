import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '@/shared/hooks/useAuth.js';
import { ROLES, getDefaultRouteForRole } from '@/shared/utils/roleRoutes.js';
import AppShell from '@/shared/layouts/AppShell.jsx';
import ProtectedRoute from '@/shared/layouts/ProtectedRoute.jsx';

import LoginPage from '@/features/auth/LoginPage.jsx';
import QueueDisplayPage from '@/features/queue/QueueDisplayPage.jsx';
import ReceptionPage from '@/features/reception/ReceptionPage.jsx';
import DoctorWorkspacePage from '@/features/doctor/DoctorWorkspacePage.jsx';
import LabQueuePage from '@/features/lab/LabQueuePage.jsx';
import RadiologyPage from '@/features/radiology/RadiologyPage.jsx';
import PharmacyPage from '@/features/pharmacy/PharmacyPage.jsx';
import CashierPage from '@/features/cashier/CashierPage.jsx';
import MasterDataPage from '@/features/admin/MasterDataPage.jsx';
import DailyReportPage from '@/features/admin/DailyReportPage.jsx';

function RoleHomeRedirect() {
  const { user, isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public & TV Display Routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/queue-display" element={<QueueDisplayPage />} />

        {/* Protected AppShell Routes with Strict RBAC */}
        <Route
          element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }
        >
          <Route
            path="/reception"
            element={
              <ProtectedRoute allowedRoles={[ROLES.RECEPTIONIST]}>
                <ReceptionPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/doctor/general"
            element={
              <ProtectedRoute allowedRoles={[ROLES.DOCTOR_GENERAL]}>
                <DoctorWorkspacePage poliType="general" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor/general/:visitId"
            element={
              <ProtectedRoute allowedRoles={[ROLES.DOCTOR_GENERAL]}>
                <DoctorWorkspacePage poliType="general" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/doctor/dental"
            element={
              <ProtectedRoute allowedRoles={[ROLES.DOCTOR_DENTAL]}>
                <DoctorWorkspacePage poliType="dental" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor/dental/:visitId"
            element={
              <ProtectedRoute allowedRoles={[ROLES.DOCTOR_DENTAL]}>
                <DoctorWorkspacePage poliType="dental" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/lab"
            element={
              <ProtectedRoute allowedRoles={[ROLES.LAB_STAFF]}>
                <LabQueuePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/radiology"
            element={
              <ProtectedRoute allowedRoles={[ROLES.RADIOLOGY_STAFF]}>
                <RadiologyPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/pharmacy"
            element={
              <ProtectedRoute allowedRoles={[ROLES.PHARMACIST]}>
                <PharmacyPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/cashier"
            element={
              <ProtectedRoute allowedRoles={[ROLES.CASHIER]}>
                <CashierPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/master"
            element={
              <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
                <MasterDataPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/reports"
            element={
              <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
                <DailyReportPage />
              </ProtectedRoute>
            }
          />
        </Route>

        {/* Fallback Redirect */}
        <Route path="/" element={<RoleHomeRedirect />} />
        <Route path="*" element={<RoleHomeRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}
