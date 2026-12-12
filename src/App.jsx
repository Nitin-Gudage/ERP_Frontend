import React, { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const MasterDataPage = lazy(() => import('./pages/MasterDataPage'));
const InventoryPage = lazy(() => import('./pages/InventoryPage'));
const BomPage = lazy(() => import('./pages/BomPage'));
const PurchasesPage = lazy(() => import('./pages/PurchasesPage'));
const SalesPage = lazy(() => import('./pages/SalesPage'));
const ProductionPage = lazy(() => import('./pages/ProductionPage'));
const QaInspectionPage = lazy(() => import('./pages/QaInspectionPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function PageFallback() {
  return (
    <div className="flex items-center justify-center min-h-[50vh]">
      <div className="flex items-center gap-3 rounded-xl bg-white border border-slate-200 px-4 py-3 shadow-xs text-sm text-slate-600">
        <span className="h-4 w-4 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
        Loading module...
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<DashboardPage />} />
          <Route path="/master-data" element={<MasterDataPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route
            path="/bom"
            element={
              <ProtectedRoute roles={['ADMIN', 'MANAGER', 'PRODUCTION', 'QA', 'WAREHOUSE']}>
                <BomPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/purchases"
            element={
              <ProtectedRoute roles={['ADMIN', 'MANAGER', 'PRODUCTION', 'WAREHOUSE']}>
                <PurchasesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/production"
            element={
              <ProtectedRoute roles={['ADMIN', 'MANAGER', 'PRODUCTION', 'QA', 'WAREHOUSE']}>
                <ProductionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/qa"
            element={
              <ProtectedRoute roles={['ADMIN', 'MANAGER', 'QA', 'PRODUCTION', 'WAREHOUSE']}>
                <QaInspectionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sales"
            element={
              <ProtectedRoute roles={['ADMIN', 'MANAGER', 'SALES', 'WAREHOUSE']}>
                <SalesPage />
              </ProtectedRoute>
            }
          />
          <Route path="/reports" element={<ReportsPage />} />
          <Route
            path="/users"
            element={
              <ProtectedRoute roles={['ADMIN', 'MANAGER']}>
                <UsersPage />
              </ProtectedRoute>
            }
          />
          <Route path="/profile" element={<ProfilePage />} />
          <Route
            path="/settings"
            element={
              <ProtectedRoute roles={['ADMIN', 'MANAGER']}>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
