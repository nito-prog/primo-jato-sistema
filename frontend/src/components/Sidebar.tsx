import React from 'react';
import { NavLink } from 'react-router-dom';
import { Logo } from './Logo';
import { useAuth } from '../context/AuthContext';
import { Permission } from '../types';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onClose }) => {
  const { user, logout } = useAuth();

  const can = (permission: Permission) =>
    user?.role === 'ADMIN' ||
    user?.role === 'GERENTE' ||
    user?.permissions?.includes(permission) ||
    (permission === 'FINANCIAL_MANAGE' && user?.permissions?.includes('REPORTS_VIEW'));

  const navItems = [
    { label: 'Painel de Controle', path: '/', icon: 'dashboard', permission: 'DASHBOARD_VIEW' },
    { label: 'Nova Ordem de Serviço', path: '/nova-os', icon: 'add_circle', permission: 'ORDERS_CREATE' },
    { label: 'Orçamentos', path: '/orcamentos', icon: 'request_quote', permission: 'ORDERS_CREATE' },
    { label: 'Outros Serviços', path: '/outros-servicos', icon: 'build_circle', permission: 'ORDERS_CREATE' },
    { label: 'Fila de Serviços (Kanban)', path: '/kanban', icon: 'view_kanban', permission: 'KANBAN_MANAGE' },
    { label: 'Clube Primo Jato', path: '/clube', icon: 'workspace_premium', permission: 'DASHBOARD_VIEW' },
    { label: 'Créditos de Lavagem', path: '/creditos-lavagem', icon: 'confirmation_number', permission: 'ORDERS_CREATE' },
    { label: 'Despesas & Receitas', path: '/financeiro', icon: 'account_balance_wallet', permission: 'FINANCIAL_MANAGE' },
    { label: 'Ponto de Equilíbrio (Metas)', path: '/ponto-equilibrio', icon: 'monitoring', permission: 'FINANCIAL_MANAGE' },
    { label: 'Pendências & Crediário', path: '/pendentes', icon: 'pending_actions', permission: 'ORDERS_CREATE' },
    { label: 'Clientes a Faturar (Empresas)', path: '/clientes-faturar', icon: 'business', permission: 'CUSTOMERS_MANAGE' },
    { label: 'Clientes & Veículos', path: '/clientes', icon: 'groups', permission: 'CUSTOMERS_MANAGE' },
    { label: 'Catálogo de Serviços', path: '/catalogo', icon: 'local_car_wash', permission: 'SERVICES_MANAGE' },
    { label: 'Agendamentos', path: '/agendamentos', icon: 'calendar_month', permission: 'APPOINTMENTS_MANAGE' },
    { label: 'Leitura de Placas (ANPR)', path: '/placas', icon: 'camera', permission: 'PLATES_USE' },
    { label: 'Programa de Fidelidade', path: '/fidelidade', icon: 'loyalty', permission: 'LOYALTY_MANAGE' },
    { label: 'Relatórios & BI', path: '/relatorios', icon: 'bar_chart', permission: 'REPORTS_VIEW' },
    { label: 'Usuários e Equipe', path: '/equipe', icon: 'manage_accounts', permission: 'TEAM_MANAGE' },
    { label: 'Configurações Fiscais', path: '/fiscal', icon: 'receipt_long', permission: 'FISCAL_MANAGE' },
  ].filter((item) => can(item.permission as Permission));

  return (
    <aside className="w-72 bg-graphite-black border-r border-surface-container-highest flex flex-col shrink-0 h-screen sticky top-0 select-none z-30">
      {/* Header Logo */}
      <div className="p-5 border-b border-surface-container-highest flex items-center justify-between">
        <Logo size="md" />
        {onClose && (
          <button onClick={onClose} className="md:hidden text-brand-gray hover:text-brand-white">
            <span className="material-symbols-outlined">close</span>
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        <div className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-outline">
          Menu Operacional
        </div>
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            onClick={onClose}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-md font-sans text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'bg-surface-container-highest text-main-gold border-l-4 border-main-gold font-semibold shadow-inner'
                  : 'text-brand-gray hover:text-brand-white hover:bg-surface-container'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span className={`material-symbols-outlined text-xl ${isActive ? 'text-main-gold fill' : 'text-outline'}`}>
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* User Footer */}
      <div className="p-4 border-t border-surface-container-highest bg-surface-container-lowest flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={user?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'}
            alt={user?.name}
            className="w-9 h-9 rounded-full border border-main-gold/40 object-cover shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-brand-white truncate">{user?.name || 'Operador'}</p>
            <p className="text-[10px] font-medium text-main-gold uppercase tracking-wider">
              {user?.role || 'OPERADOR'}
            </p>
          </div>
        </div>
        <button
          onClick={logout}
          title="Sair do Sistema"
          className="p-1.5 text-brand-gray hover:text-color-error hover:bg-surface-container rounded transition"
        >
          <span className="material-symbols-outlined text-lg">logout</span>
        </button>
      </div>
    </aside>
  );
};
