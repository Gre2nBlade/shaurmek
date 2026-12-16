import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './store/AppContext';
import { AppShell } from './components/layout/AppShell';
import { ShaurmekLogo } from './components/icons/AppIcons';
import { ToastContainer } from './components/modals/ToastContainer';
import { DashboardPage } from './pages/DashboardPage';
import { OrdersPage } from './pages/OrdersPage';
import { InventoryPage } from './pages/InventoryPage';
import { SuppliesPage } from './pages/SuppliesPage';
import { StoplistPage } from './pages/StoplistPage';
import { CatalogPage } from './pages/CatalogPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { LoginPage } from './pages/LoginPage';

const AppRoutes: React.FC = () => {
  const { currentUser, authChecking, isManager } = useApp();

  if (authChecking) {
    return (
      <div className="min-h-screen bg-background-canvas text-foreground-secondary flex flex-col items-center justify-center gap-md">
        <ShaurmekLogo size={38} />
        <span className="text-[13px] font-medium">Загрузка…</span>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginPage />
        <ToastContainer />
      </>
    );
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route path="/stoplist" element={<StoplistPage />} />
        <Route path="/supplies" element={isManager ? <SuppliesPage /> : <Navigate to="/" replace />} />
        <Route path="/catalog" element={isManager ? <CatalogPage /> : <Navigate to="/" replace />} />
        <Route path="/analytics" element={isManager ? <AnalyticsPage /> : <Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProvider>
  );
};

export default App;
