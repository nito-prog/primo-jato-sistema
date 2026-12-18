import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { NewOrderPage } from './pages/NewOrderPage';
import { KanbanPage } from './pages/KanbanPage';
import { CustomersPage } from './pages/CustomersPage';
import { CustomerDetailPage } from './pages/CustomerDetailPage';
import { ServicesCatalogPage } from './pages/ServicesCatalogPage';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { PlateRecognitionPage } from './pages/PlateRecognitionPage';
import { LoyaltyPage } from './pages/LoyaltyPage';
import { ReportsBIPage } from './pages/ReportsBIPage';
import { TeamManagementPage } from './pages/TeamManagementPage';
import { FiscalSettingsPage } from './pages/FiscalSettingsPage';
import { FinancialPage } from './pages/FinancialPage';
import { CorporateBillingPage } from './pages/CorporateBillingPage';
import { QuotesPage } from './pages/QuotesPage';
import { PendingOrdersPage } from './pages/PendingOrdersPage';
import { ExtraServicesPage } from './pages/ExtraServicesPage';
import { BreakEvenPage } from './pages/BreakEvenPage';
import { ClubPage } from './pages/ClubPage';
import { WashCreditsPage } from './pages/WashCreditsPage';
import { Permission } from './types';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { AccountPage } from './pages/AccountPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { token, loading } = useAuth();

  if (loading) {
    return (
      <div className="h-screen bg-deep-black flex items-center justify-center text-main-gold">
        <span className="material-symbols-outlined animate-spin text-4xl">sync</span>
      </div>
    );
  }

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

const PermissionRoute: React.FC<{ permission: Permission; children: React.ReactNode }> = ({ permission, children }) => {
  const { user } = useAuth();
  if (
    !user ||
    (user.role !== 'ADMIN' &&
      user.role !== 'GERENTE' &&
      !user.permissions?.includes(permission) &&
      !(permission === 'FINANCIAL_MANAGE' && user.permissions?.includes('REPORTS_VIEW')))
  ) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="minha-conta" element={<AccountPage />} />
            <Route path="nova-os" element={<PermissionRoute permission="ORDERS_CREATE"><NewOrderPage /></PermissionRoute>} />
            <Route path="orcamentos" element={<PermissionRoute permission="ORDERS_CREATE"><QuotesPage /></PermissionRoute>} />
            <Route path="outros-servicos" element={<PermissionRoute permission="ORDERS_CREATE"><ExtraServicesPage /></PermissionRoute>} />
            <Route path="kanban" element={<PermissionRoute permission="KANBAN_MANAGE"><KanbanPage /></PermissionRoute>} />
            <Route path="clube" element={<ClubPage />} />
            <Route path="creditos-lavagem" element={<WashCreditsPage />} />
            <Route path="financeiro" element={<PermissionRoute permission="FINANCIAL_MANAGE"><FinancialPage /></PermissionRoute>} />
            <Route path="ponto-equilibrio" element={<PermissionRoute permission="FINANCIAL_MANAGE"><BreakEvenPage /></PermissionRoute>} />
            <Route path="pendentes" element={<PermissionRoute permission="ORDERS_CREATE"><PendingOrdersPage /></PermissionRoute>} />
            <Route path="clientes" element={<PermissionRoute permission="CUSTOMERS_MANAGE"><CustomersPage /></PermissionRoute>} />
            <Route path="clientes-faturar" element={<PermissionRoute permission="CUSTOMERS_MANAGE"><CorporateBillingPage /></PermissionRoute>} />
            <Route path="clientes/:id" element={<CustomerDetailPage />} />
            <Route path="catalogo" element={<PermissionRoute permission="SERVICES_MANAGE"><ServicesCatalogPage /></PermissionRoute>} />
            <Route path="agendamentos" element={<PermissionRoute permission="APPOINTMENTS_MANAGE"><AppointmentsPage /></PermissionRoute>} />
            <Route path="placas" element={<PermissionRoute permission="PLATES_USE"><PlateRecognitionPage /></PermissionRoute>} />
            <Route path="fidelidade" element={<PermissionRoute permission="LOYALTY_MANAGE"><LoyaltyPage /></PermissionRoute>} />
            <Route path="relatorios" element={<PermissionRoute permission="REPORTS_VIEW"><ReportsBIPage /></PermissionRoute>} />
            <Route path="equipe" element={<PermissionRoute permission="TEAM_MANAGE"><TeamManagementPage /></PermissionRoute>} />
            <Route path="fiscal" element={<PermissionRoute permission="FISCAL_MANAGE"><FiscalSettingsPage /></PermissionRoute>} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
