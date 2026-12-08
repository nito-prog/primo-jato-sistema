import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../services/api';
import { ServiceOrder } from '../types';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';
import { WhatsAppModal } from '../components/WhatsAppModal';
import { formatCurrency } from '../utils/currency';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [loyaltyOverview, setLoyaltyOverview] = useState<{
    activeCycles: any[];
    pendingRewards: any[];
    recentTransactions: any[];
  }>({ activeCycles: [], pendingRewards: [], recentTransactions: [] });
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedReceiptOrderId, setSelectedReceiptOrderId] = useState<string | null>(null);
  const [selectedWhatsAppOrderId, setSelectedWhatsAppOrderId] = useState<string | null>(null);

  // Modais detalhados (apenas Faturamento Hoje e Fidelidade Ativa)
  const [kpiDetailModal, setKpiDetailModal] = useState<'TODAY_REVENUE' | 'LOYALTY' | null>(null);
  const [kpiSearch, setKpiSearch] = useState<string>('');
  const [revenueTab, setRevenueTab] = useState<'ALL' | 'PAGO' | 'PENDENTE'>('ALL');
  const [loyaltyTab, setLoyaltyTab] = useState<'CYCLES' | 'REWARDS' | 'HISTORY'>('CYCLES');

  const openKpiModal = (type: 'TODAY_REVENUE' | 'LOYALTY') => {
    setKpiDetailModal(type);
    setKpiSearch('');
    setRevenueTab('ALL');
    setLoyaltyTab('CYCLES');
  };

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [ordersData, loyaltyData] = await Promise.all([
        apiRequest<ServiceOrder[]>('/orders', { forceRefresh: true }),
        apiRequest<{ activeCycles: any[]; pendingRewards: any[]; recentTransactions: any[] }>(
          '/loyalty/overview',
          { forceRefresh: true }
        ).catch(() => ({ activeCycles: [], pendingRewards: [], recentTransactions: [] })),
      ]);
      setOrders(ordersData);
      setLoyaltyOverview(loyaltyData);
    } catch (err) {
      console.error('Erro ao carregar dados do dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') fetchDashboardData();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => document.removeEventListener('visibilitychange', refreshWhenVisible);
  }, []);

  // Helper to check if a date is today in user's local timezone
  const isToday = (dateString?: string | Date | null) => {
    if (!dateString) return false;
    const d = new Date(dateString);
    const today = new Date();
    return (
      d.getDate() === today.getDate() &&
      d.getMonth() === today.getMonth() &&
      d.getFullYear() === today.getFullYear()
    );
  };

  // Compute live KPIs
  const activeOrders = orders.filter(
    (o) => !['ENTREGUE', 'CANCELADO'].includes(o.status)
  );

  const todayOrders = orders.filter(
    (o) => isToday(o.entryDate) && o.status !== 'CANCELADO'
  );
  const todayPaidOrders = todayOrders.filter((o) => o.paymentStatus === 'PAGO');
  const todayPendingOrders = todayOrders.filter((o) => o.paymentStatus === 'PENDENTE');

  const todayRevenue = todayPaidOrders.reduce((acc, o) => acc + o.finalTotal, 0);
  const todayPendingRevenue = todayPendingOrders.reduce((acc, o) => acc + o.finalTotal, 0);
  const todayTicketMedio = todayPaidOrders.length > 0
    ? todayRevenue / todayPaidOrders.length
    : (todayOrders.length > 0 ? (todayRevenue + todayPendingRevenue) / todayOrders.length : 0);

  const readyOrders = orders.filter((o) => o.status === 'PRONTO');

  // Boxes Map (1 to 6)
  const boxes = [1, 2, 3, 4, 5, 6].map((boxNum) => {
    const currentOrder = activeOrders.find((o) => o.boxNumber === boxNum);
    return {
      boxNumber: boxNum,
      order: currentOrder,
    };
  });

  const occupiedBoxesCount = boxes.filter((b) => b.order).length;

  const handleTogglePayment = async (order: ServiceOrder) => {
    try {
      const nextStatus = order.paymentStatus === 'PAGO' ? 'PENDENTE' : 'PAGO';
      await apiRequest(`/orders/${order.id}/payment-status`, {
        method: 'PATCH',
        body: JSON.stringify({ paymentStatus: nextStatus }),
      });
      fetchDashboardData();
    } catch (err) {
      console.error('Erro ao atualizar status de pagamento:', err);
    }
  };

  // Chart data for weekly volume
  const chartData = [
    { day: 'Seg', faturamento: 2400, volume: 14 },
    { day: 'Ter', faturamento: 3100, volume: 18 },
    { day: 'Qua', faturamento: 2800, volume: 16 },
    { day: 'Qui', faturamento: 3900, volume: 22 },
    { day: 'Sex', faturamento: 5200, volume: 28 },
    { day: 'Sáb', faturamento: 6800, volume: 34 },
    { day: 'Hoje', faturamento: todayRevenue, volume: todayOrders.length },
  ];

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'AGUARDANDO':
        return { label: 'Aguardando', bg: 'bg-neutral-800 text-brand-gray border-neutral-700' };
      case 'EM_AVALIACAO':
        return { label: 'Em Avaliação', bg: 'bg-blue-950/60 text-blue-400 border-blue-800/60' };
      case 'EM_LAVAGEM':
        return { label: 'Em Lavagem', bg: 'bg-main-gold/20 text-main-gold border-main-gold/40' };
      case 'EM_DETALHAMENTO':
        return { label: 'Detalhamento', bg: 'bg-amber-950/60 text-bright-gold border-amber-800/60' };
      case 'PRONTO':
        return { label: 'Pronto p/ Retirada', bg: 'bg-emerald-950/60 text-color-success border-emerald-800/60' };
      case 'ENTREGUE':
        return { label: 'Entregue', bg: 'bg-neutral-900 text-neutral-400 border-neutral-800' };
      default:
        return { label: status, bg: 'bg-neutral-800 text-neutral-400 border-neutral-700' };
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white tracking-tight">
            Painel de Controle
          </h1>
          <p className="text-xs md:text-sm text-brand-gray mt-0.5">
            Visão operacional em tempo real dos boxes, fluxo financeiro e fila de atendimento.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/kanban')}
            className="px-3.5 py-2 bg-surface-container hover:bg-surface-container-high border border-surface-container-highest text-brand-white text-xs font-semibold rounded-lg transition flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-base text-main-gold">view_kanban</span>
            <span>Ver Fila Kanban</span>
          </button>
          <button
            onClick={() => navigate('/nova-os')}
            className="px-4 py-2 bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold uppercase tracking-wider rounded-lg shadow-gold-glow transition flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-base">add</span>
            <span>Nova Ordem</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-4">
        {/* Card 1: Veículos no Pátio */}
        <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl relative overflow-hidden group hover:border-main-gold/40 transition">
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-outline">
              Pátio em Operação
            </span>
            <div className="p-2 bg-surface-container rounded-lg border border-surface-container-highest text-main-gold">
              <span className="material-symbols-outlined text-lg">directions_car</span>
            </div>
          </div>
          <div className="mt-2">
            <span className="font-headline font-black text-2xl md:text-3xl text-brand-white">
              {activeOrders.length}
            </span>
            <span className="text-xs text-brand-gray ml-1.5 font-medium">veículos</span>
          </div>
          <div className="mt-2 flex items-center gap-1 text-[11px] text-color-success">
            <span className="material-symbols-outlined text-xs">
              {occupiedBoxesCount > 0 ? 'trending_up' : 'info'}
            </span>
            <span>
              {occupiedBoxesCount === 0
                ? 'Nenhum box ocupado no momento'
                : `${occupiedBoxesCount} de ${boxes.length} boxes ocupados`}
            </span>
          </div>
        </div>

        {/* Card 2: Faturamento Hoje */}
        <div
          onClick={() => openKpiModal('TODAY_REVENUE')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && openKpiModal('TODAY_REVENUE')}
          title="Clique para ver o detalhamento do faturamento de hoje"
          className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl relative overflow-hidden group hover:border-main-gold hover:scale-[1.01] transition cursor-pointer"
        >
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-outline flex items-center gap-1">
              Faturamento Hoje
              <span className="material-symbols-outlined text-xs text-main-gold opacity-70 group-hover:opacity-100">
                open_in_new
              </span>
            </span>
            <div className="p-2 bg-surface-container rounded-lg border border-surface-container-highest text-bright-gold">
              <span className="material-symbols-outlined text-lg">payments</span>
            </div>
          </div>
          <div className="mt-2">
            <span className="font-headline font-black text-2xl md:text-3xl text-brand-white">
              {formatCurrency(todayRevenue)}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px]">
            <span className="text-main-gold flex items-center gap-1 font-medium">
              <span className="material-symbols-outlined text-xs">receipt_long</span>
              {todayPaidOrders.length} {todayPaidOrders.length === 1 ? 'ordem paga' : 'ordens pagas'}
            </span>
            {todayPendingRevenue > 0 && (
              <span className="text-amber-400 font-semibold">
                + {formatCurrency(todayPendingRevenue)} a receber
              </span>
            )}
          </div>
        </div>

        {/* Card 3: Veículos Prontos */}
        <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl relative overflow-hidden group hover:border-main-gold/40 transition">
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-outline">
              Prontos p/ Retirada
            </span>
            <div className="p-2 bg-surface-container rounded-lg border border-surface-container-highest text-color-success">
              <span className="material-symbols-outlined text-lg">check_circle</span>
            </div>
          </div>
          <div className="mt-2">
            <span className="font-headline font-black text-2xl md:text-3xl text-color-success">
              {readyOrders.length}
            </span>
            <span className="text-xs text-brand-gray ml-1.5 font-medium">aguardando cliente</span>
          </div>
          <div className="mt-2 flex items-center gap-1 text-[11px] text-brand-gray">
            <span className="material-symbols-outlined text-xs text-color-success">chat</span>
            <span>
              {readyOrders.length > 0
                ? `${readyOrders.length} pronto(s) para aviso WhatsApp`
                : 'Notificações WhatsApp ativas'}
            </span>
          </div>
        </div>

        {/* Card 4: Índice de Fidelização */}
        <div
          onClick={() => openKpiModal('LOYALTY')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && openKpiModal('LOYALTY')}
          title="Clique para ver detalhes dos cartões fidelidade e prêmios"
          className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl relative overflow-hidden group hover:border-main-gold hover:scale-[1.01] transition cursor-pointer"
        >
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-outline flex items-center gap-1">
              Fidelidade Ativa
              <span className="material-symbols-outlined text-xs text-main-gold opacity-70 group-hover:opacity-100">
                open_in_new
              </span>
            </span>
            <div className="p-2 bg-surface-container rounded-lg border border-surface-container-highest text-main-gold">
              <span className="material-symbols-outlined text-lg">loyalty</span>
            </div>
          </div>
          <div className="mt-2">
            <span className="font-headline font-black text-2xl md:text-3xl text-brand-white">
              94%
            </span>
            <span className="text-xs text-brand-gray ml-1.5 font-medium">recorrência</span>
          </div>
          <div className="mt-2 flex items-center gap-1 text-[11px] text-main-gold">
            <span className="material-symbols-outlined text-xs">card_membership</span>
            <span>Regra: 10 lavagens / 60 dias</span>
          </div>
        </div>
      </div>

      {/* Boxes Status Live Grid (6 Boxes do Stitch) */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-headline font-bold text-lg text-brand-white flex items-center gap-2">
            <span className="material-symbols-outlined text-main-gold">grid_view</span>
            <span>Status dos Boxes de Atendimento</span>
          </h2>
          <span className="text-xs text-outline font-medium">Tempo real</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {boxes.map(({ boxNumber, order }) => {
            const badge = order ? getStatusBadge(order.status) : null;
            return (
              <div
                key={boxNumber}
                className={`p-4 rounded-xl border transition-all ${
                  order
                    ? 'bg-graphite-black border-dark-gold/50 shadow-md hover:border-main-gold'
                    : 'bg-surface-container-low border-surface-container-highest opacity-70'
                }`}
              >
                <div className="flex items-center justify-between pb-3 border-b border-surface-container-highest">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-md bg-surface-container flex items-center justify-center font-headline font-black text-sm text-main-gold border border-main-gold/30">
                      B{boxNumber}
                    </span>
                    <span className="font-headline font-bold text-sm text-brand-white">
                      Box {boxNumber}
                    </span>
                  </div>

                  {order ? (
                    <span
                      className={`px-2.5 py-0.5 text-[10px] font-bold uppercase rounded-full border ${badge?.bg}`}
                    >
                      {badge?.label}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 text-[10px] font-semibold text-neutral-400 bg-neutral-900 rounded border border-neutral-800">
                      Disponível
                    </span>
                  )}
                </div>

                {order ? (
                  <div className="mt-3 space-y-2">
                    <div className="flex justify-between items-baseline">
                      <div>
                        <span className="text-xs font-mono font-bold text-main-gold bg-surface-container px-2 py-0.5 rounded border border-main-gold/30">
                          {order.vehicle.plate}
                        </span>
                        <p className="text-xs font-semibold text-brand-white mt-1">
                          {order.vehicle.brand} {order.vehicle.model}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-bold text-brand-white">
                          {formatCurrency(order.finalTotal)}
                        </span>
                        <p className="text-[10px] text-brand-gray">{order.customer.name}</p>
                      </div>
                    </div>

                    <div className="text-[11px] text-outline truncate bg-surface-container-lowest p-1.5 rounded">
                      🔧 {order.items.map((i) => i.service.name).join(', ')}
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center justify-between pt-1 text-xs">
                      <span className="text-[10px] text-brand-gray">
                        Entrada: {new Date(order.entryDate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => setSelectedReceiptOrderId(order.id)}
                          className="p-1 text-brand-gray hover:text-main-gold rounded hover:bg-surface-container"
                          title="Imprimir Comprovante Térmico"
                        >
                          <span className="material-symbols-outlined text-base">print</span>
                        </button>
                        {order.status === 'PRONTO' && (
                          <button
                            onClick={() => setSelectedWhatsAppOrderId(order.id)}
                            className="p-1 text-color-success hover:bg-surface-container rounded"
                            title="Avisar no WhatsApp"
                          >
                            <span className="material-symbols-outlined text-base">chat</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-6 text-center">
                    <button
                      onClick={() => navigate(`/nova-os?box=${boxNumber}`)}
                      className="text-xs text-main-gold hover:text-bright-gold font-semibold flex items-center justify-center gap-1 mx-auto"
                    >
                      <span className="material-symbols-outlined text-sm">add_circle</span>
                      <span>Alocar Veículo</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bi Flow Chart & Recent Orders Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Weekly Revenue Flow (Area Chart) */}
        <div className="lg:col-span-1 bg-graphite-black border border-surface-container-highest p-5 rounded-xl flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-1">
              <h3 className="font-headline font-bold text-sm text-brand-white flex items-center gap-1.5">
                <span className="material-symbols-outlined text-main-gold text-base">show_chart</span>
                <span>Fluxo Financeiro Semanal</span>
              </h3>
              <span className="text-[11px] text-main-gold font-bold">R$ 28.340 / sem</span>
            </div>
            <p className="text-[11px] text-brand-gray mb-4">Volume e faturamento dos últimos 7 dias</p>
          </div>

          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="goldGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#D99A00" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#D99A00" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" stroke="#75777a" fontSize={10} tickLine={false} />
                <YAxis hide />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#151515',
                    borderColor: '#8C6200',
                    borderRadius: '8px',
                    fontSize: '11px',
                    color: '#fff',
                  }}
                  formatter={(value: any) => [formatCurrency(Number(value)), 'Faturamento']}
                />
                <Area
                  type="monotone"
                  dataKey="faturamento"
                  stroke="#F2B705"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#goldGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Service Orders Table */}
        <div className="lg:col-span-2 bg-graphite-black border border-surface-container-highest p-5 rounded-xl flex flex-col">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="font-headline font-bold text-sm text-brand-white flex items-center gap-1.5">
                <span className="material-symbols-outlined text-main-gold text-base">list_alt</span>
                <span>Últimas Ordens de Serviço</span>
              </h3>
              <p className="text-[11px] text-brand-gray">Registros recentes de atendimento</p>
            </div>
            <button
              onClick={() => navigate('/kanban')}
              className="text-xs text-main-gold hover:text-bright-gold font-semibold"
            >
              Ver todas →
            </button>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-surface-container-highest text-outline font-semibold uppercase text-[10px]">
                <tr>
                  <th className="pb-2.5">O.S.</th>
                  <th className="pb-2.5">Placa / Veículo</th>
                  <th className="pb-2.5">Cliente</th>
                  <th className="pb-2.5">Status</th>
                  <th className="pb-2.5 text-right">Valor</th>
                  <th className="pb-2.5 text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-highest/50">
                {[...orders]
                  .sort((a, b) => {
                    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                    if (tb !== ta) return tb - ta;
                    return (b.orderNumber || '').localeCompare(a.orderNumber || '');
                  })
                  .slice(0, 6)
                  .map((order) => {
                  const badge = getStatusBadge(order.status);
                  return (
                    <tr key={order.id} className="hover:bg-surface-container/50 transition">
                      <td className="py-3 font-mono font-bold text-main-gold">
                        {order.orderNumber}
                      </td>
                      <td className="py-3">
                        <span className="font-mono font-bold text-brand-white block">
                          {order.vehicle.plate}
                        </span>
                        <span className="text-[10px] text-brand-gray">
                          {order.vehicle.brand} {order.vehicle.model}
                        </span>
                      </td>
                      <td className="py-3 font-medium text-brand-white">
                        {order.customer.name}
                      </td>
                      <td className="py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border ${badge.bg}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <span className="font-bold text-brand-white block">
                          {formatCurrency(order.finalTotal)}
                        </span>
                        <button
                          onClick={() => handleTogglePayment(order)}
                          title="Clique para alternar status do pagamento"
                          className={`mt-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase transition cursor-pointer ${
                            order.paymentStatus === 'PAGO'
                              ? 'bg-emerald-950/60 text-color-success border border-emerald-800/60 hover:bg-emerald-900/60'
                              : 'bg-amber-950/60 text-amber-400 border border-amber-800/60 hover:bg-amber-900/60'
                          }`}
                        >
                          ● {order.paymentStatus === 'PAGO' ? 'Pago' : 'Pendente'}
                        </button>
                      </td>
                      <td className="py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setSelectedReceiptOrderId(order.id)}
                            className="p-1 text-brand-gray hover:text-main-gold rounded"
                            title="Imprimir comprovante"
                          >
                            <span className="material-symbols-outlined text-sm">print</span>
                          </button>
                          {order.status === 'PRONTO' && (
                            <button
                              onClick={() => setSelectedWhatsAppOrderId(order.id)}
                              className="p-1 text-color-success hover:bg-surface-container rounded"
                              title="Notificar cliente"
                            >
                              <span className="material-symbols-outlined text-sm">chat</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modals */}
      {selectedReceiptOrderId && (
        <ThermalReceiptModal
          orderId={selectedReceiptOrderId}
          isOpen={!!selectedReceiptOrderId}
          onClose={() => setSelectedReceiptOrderId(null)}
        />
      )}

      {selectedWhatsAppOrderId && (
        <WhatsAppModal
          orderId={selectedWhatsAppOrderId}
          isOpen={!!selectedWhatsAppOrderId}
          onClose={() => setSelectedWhatsAppOrderId(null)}
          onSent={() => fetchDashboardData()}
        />
      )}

      {/* Modal Detalhado: Faturamento Hoje */}
      {kpiDetailModal === 'TODAY_REVENUE' && (() => {
        const q = kpiSearch.trim().toLowerCase();
        const filteredToday = todayOrders.filter((o) => {
          if (revenueTab !== 'ALL' && o.paymentStatus !== revenueTab) return false;
          if (!q) return true;
          return (
            String(o.orderNumber).toLowerCase().includes(q) ||
            (o.customer?.name || '').toLowerCase().includes(q) ||
            (o.vehicle?.plate || '').toLowerCase().includes(q) ||
            (o.vehicle?.model || '').toLowerCase().includes(q)
          );
        });
        const totalFiltered = filteredToday.reduce((acc, o) => acc + o.finalTotal, 0);

        return (
          <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
            <div className="bg-graphite-black border border-main-gold/50 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-fade-in">
              {/* Header */}
              <div className="px-5 py-4 border-b border-surface-container-highest bg-surface-container-high flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-2xl text-bright-gold">payments</span>
                  <div>
                    <h3 className="font-headline text-base sm:text-lg font-bold text-brand-white">
                      Detalhamento — Faturamento Hoje
                    </h3>
                    <p className="text-[11px] text-brand-gray">
                      Ordens de serviço registradas hoje ({new Date().toLocaleDateString('pt-BR')})
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setKpiDetailModal(null)}
                  className="p-1.5 rounded-lg text-brand-gray hover:text-brand-white hover:bg-surface-container transition"
                >
                  <span className="material-symbols-outlined text-xl">close</span>
                </button>
              </div>

              {/* Resumo */}
              <div className="px-5 py-3 border-b border-surface-container-highest bg-surface-container/60 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-surface-container-lowest rounded-lg p-2.5 border border-surface-container-highest">
                  <span className="text-[10px] uppercase text-outline block">Pago Hoje</span>
                  <span className="font-bold text-sm text-color-success">
                    {formatCurrency(todayRevenue)}
                  </span>
                </div>
                <div className="bg-surface-container-lowest rounded-lg p-2.5 border border-surface-container-highest">
                  <span className="text-[10px] uppercase text-outline block">A Receber Hoje</span>
                  <span className="font-bold text-sm text-amber-400">
                    {formatCurrency(todayPendingRevenue)}
                  </span>
                </div>
                <div className="bg-surface-container-lowest rounded-lg p-2.5 border border-surface-container-highest">
                  <span className="text-[10px] uppercase text-outline block">Total Bruto do Dia</span>
                  <span className="font-bold text-sm text-bright-gold">
                    {formatCurrency(todayRevenue + todayPendingRevenue)}
                  </span>
                </div>
                <div className="bg-surface-container-lowest rounded-lg p-2.5 border border-surface-container-highest">
                  <span className="text-[10px] uppercase text-outline block">Ticket Médio</span>
                  <span className="font-bold text-sm text-brand-white">
                    {formatCurrency(todayTicketMedio)}
                  </span>
                </div>
              </div>

              {/* Filtros */}
              <div className="px-5 py-3 border-b border-surface-container-highest flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {[
                    { id: 'ALL', label: `Todas (${todayOrders.length})` },
                    { id: 'PAGO', label: `Pagas (${todayPaidOrders.length})` },
                    { id: 'PENDENTE', label: `A Receber (${todayPendingOrders.length})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setRevenueTab(tab.id as any)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                        revenueTab === tab.id
                          ? 'bg-main-gold text-deep-black'
                          : 'bg-surface-container text-brand-gray hover:text-brand-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <span className="material-symbols-outlined text-outline text-base absolute left-2.5 top-1/2 -translate-y-1/2">
                    search
                  </span>
                  <input
                    type="text"
                    value={kpiSearch}
                    onChange={(e) => setKpiSearch(e.target.value)}
                    placeholder="Buscar O.S., cliente ou placa..."
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg pl-8 pr-3 py-1.5 text-xs text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
              </div>

              {/* Lista */}
              <div className="flex-1 overflow-y-auto p-5 space-y-2">
                {filteredToday.length === 0 ? (
                  <div className="py-12 text-center text-brand-gray text-sm">
                    <span className="material-symbols-outlined text-4xl text-outline block mb-2">
                      receipt_long
                    </span>
                    Nenhuma ordem de serviço encontrada para hoje neste filtro.
                  </div>
                ) : (
                  filteredToday.map((o) => {
                    const statusMeta = getStatusBadge(o.status);
                    return (
                      <div
                        key={o.id}
                        className="p-3 rounded-lg bg-surface-container-lowest border border-surface-container-highest hover:border-main-gold/40 transition flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-main-gold">
                              O.S. #{o.orderNumber}
                            </span>
                            <span className={`text-[10px] px-2 py-0.5 rounded border font-semibold ${statusMeta.bg}`}>
                              {statusMeta.label}
                            </span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                                o.paymentStatus === 'PAGO'
                                  ? 'bg-color-success/15 text-color-success'
                                  : 'bg-amber-500/15 text-amber-400'
                              }`}
                            >
                              {o.paymentStatus}
                            </span>
                            {o.paymentMethod && (
                              <span className="text-[10px] text-outline">• {o.paymentMethod}</span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm font-semibold text-brand-white mt-1 truncate">
                            {o.customer?.name || 'Cliente'}
                          </p>
                          <p className="text-[11px] text-brand-gray truncate">
                            {o.vehicle ? `${o.vehicle.plate} • ${o.vehicle.brand} ${o.vehicle.model}` : 'Sem veículo'}
                            {o.items && o.items.length > 0
                              ? ` • ${o.items.map((i) => i.service?.name).filter(Boolean).join(', ')}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                          <span
                            className={`font-headline font-bold text-sm sm:text-base ${
                              o.paymentStatus === 'PAGO' ? 'text-color-success' : 'text-amber-400'
                            }`}
                          >
                            {formatCurrency(o.finalTotal)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleTogglePayment(o)}
                            className={`px-2.5 py-1 rounded text-[11px] font-bold transition ${
                              o.paymentStatus === 'PAGO'
                                ? 'bg-surface-container text-brand-gray hover:text-amber-400'
                                : 'bg-color-success/15 hover:bg-color-success/25 text-color-success'
                            }`}
                            title="Alternar status de pagamento"
                          >
                            {o.paymentStatus === 'PAGO' ? 'Estornar' : 'Marcar Pago'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setKpiDetailModal(null);
                              navigate(`/ordens/${o.id}`);
                            }}
                            className="px-2.5 py-1 rounded bg-surface-container hover:bg-surface-container-high text-main-gold border border-main-gold/30 text-[11px] font-semibold flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-xs">open_in_new</span>
                            Abrir
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3 border-t border-surface-container-highest bg-surface-container-high flex items-center justify-between text-xs">
                <span className="text-brand-gray">
                  Exibindo <strong className="text-brand-white">{filteredToday.length}</strong> O.S. • Total:{' '}
                  <strong className="text-bright-gold">{formatCurrency(totalFiltered)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setKpiDetailModal(null)}
                  className="px-4 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-highest text-brand-white font-semibold"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Detalhado: Fidelidade Ativa */}
      {kpiDetailModal === 'LOYALTY' && (() => {
        const q = kpiSearch.trim().toLowerCase();
        const cycles = loyaltyOverview.activeCycles.filter((c) => {
          if (!q) return true;
          return (
            (c.customer?.name || '').toLowerCase().includes(q) ||
            (c.customer?.code || '').toLowerCase().includes(q) ||
            (c.vehicle?.plate || '').toLowerCase().includes(q) ||
            (c.vehicle?.model || '').toLowerCase().includes(q)
          );
        });
        const rewards = loyaltyOverview.pendingRewards.filter((r) => {
          if (!q) return true;
          return (
            (r.customer?.name || '').toLowerCase().includes(q) ||
            (r.customer?.code || '').toLowerCase().includes(q)
          );
        });
        const history = loyaltyOverview.recentTransactions.filter((t) => {
          if (!q) return true;
          return (
            (t.cycle?.customer?.name || '').toLowerCase().includes(q) ||
            (t.cycle?.vehicle?.plate || '').toLowerCase().includes(q) ||
            (t.notes || '').toLowerCase().includes(q)
          );
        });

        return (
          <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
            <div className="bg-graphite-black border border-main-gold/50 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-fade-in">
              {/* Header */}
              <div className="px-5 py-4 border-b border-surface-container-highest bg-surface-container-high flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-2xl text-main-gold">loyalty</span>
                  <div>
                    <h3 className="font-headline text-base sm:text-lg font-bold text-brand-white">
                      Detalhamento — Fidelidade Ativa
                    </h3>
                    <p className="text-[11px] text-brand-gray">
                      Regra atual: 10 lavagens em até 60 dias = 1 Lavagem Simples Grátis
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setKpiDetailModal(null)}
                  className="p-1.5 rounded-lg text-brand-gray hover:text-brand-white hover:bg-surface-container transition"
                >
                  <span className="material-symbols-outlined text-xl">close</span>
                </button>
              </div>

              {/* Resumo */}
              <div className="px-5 py-3 border-b border-surface-container-highest bg-surface-container/60 grid grid-cols-3 gap-3 text-xs">
                <div className="bg-surface-container-lowest rounded-lg p-2.5 border border-surface-container-highest">
                  <span className="text-[10px] uppercase text-outline block">Cartões Ativos</span>
                  <span className="font-bold text-sm text-main-gold">
                    {loyaltyOverview.activeCycles.length} veículo(s)
                  </span>
                </div>
                <div className="bg-surface-container-lowest rounded-lg p-2.5 border border-surface-container-highest">
                  <span className="text-[10px] uppercase text-outline block">Prêmios a Resgatar</span>
                  <span className="font-bold text-sm text-color-success">
                    {loyaltyOverview.pendingRewards.length} prêmio(s)
                  </span>
                </div>
                <div className="bg-surface-container-lowest rounded-lg p-2.5 border border-surface-container-highest">
                  <span className="text-[10px] uppercase text-outline block">Movimentações Recentes</span>
                  <span className="font-bold text-sm text-brand-white">
                    {loyaltyOverview.recentTransactions.length} registro(s)
                  </span>
                </div>
              </div>

              {/* Tabs & Busca */}
              <div className="px-5 py-3 border-b border-surface-container-highest flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {[
                    { id: 'CYCLES', label: `Cartões Ativos (${cycles.length})` },
                    { id: 'REWARDS', label: `Prêmios (${rewards.length})` },
                    { id: 'HISTORY', label: `Histórico (${history.length})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setLoyaltyTab(tab.id as any)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                        loyaltyTab === tab.id
                          ? 'bg-main-gold text-deep-black'
                          : 'bg-surface-container text-brand-gray hover:text-brand-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <span className="material-symbols-outlined text-outline text-base absolute left-2.5 top-1/2 -translate-y-1/2">
                    search
                  </span>
                  <input
                    type="text"
                    value={kpiSearch}
                    onChange={(e) => setKpiSearch(e.target.value)}
                    placeholder="Buscar cliente ou placa..."
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg pl-8 pr-3 py-1.5 text-xs text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
              </div>

              {/* Conteúdo */}
              <div className="flex-1 overflow-y-auto p-5 space-y-2">
                {loyaltyTab === 'CYCLES' && (
                  cycles.length === 0 ? (
                    <div className="py-12 text-center text-brand-gray text-sm">
                      Nenhum cartão fidelidade ativo encontrado.
                    </div>
                  ) : (
                    cycles.map((c) => {
                      const pct = Math.min(100, Math.round((c.currentCount / (c.targetCount || 10)) * 100));
                      return (
                        <div
                          key={c.id}
                          className="p-3 rounded-lg bg-surface-container-lowest border border-surface-container-highest flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-main-gold/15 text-main-gold font-bold">
                                {c.customer?.code || 'CLI'}
                              </span>
                              <span className="text-xs sm:text-sm font-semibold text-brand-white truncate">
                                {c.customer?.name || 'Cliente'}
                              </span>
                            </div>
                            <p className="text-[11px] text-brand-gray mt-0.5">
                              {c.vehicle ? `${c.vehicle.plate} • ${c.vehicle.brand} ${c.vehicle.model}` : 'Veículo'} •
                              Validade até {new Date(c.expirationDate).toLocaleDateString('pt-BR')}
                            </p>
                            <div className="mt-2 flex items-center gap-2">
                              <div className="flex-1 h-2 bg-surface-container rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-main-gold rounded-full transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="text-[11px] font-bold text-main-gold shrink-0">
                                {c.currentCount}/{c.targetCount || 10} lavagens
                              </span>
                            </div>
                          </div>
                          {c.customerId && (
                            <button
                              type="button"
                              onClick={() => {
                                setKpiDetailModal(null);
                                navigate(`/clientes/${c.customerId}`);
                              }}
                              className="px-3 py-1.5 rounded bg-surface-container hover:bg-surface-container-high text-main-gold border border-main-gold/30 text-[11px] font-semibold shrink-0"
                            >
                              Ver Cliente
                            </button>
                          )}
                        </div>
                      );
                    })
                  )
                )}

                {loyaltyTab === 'REWARDS' && (
                  rewards.length === 0 ? (
                    <div className="py-12 text-center text-brand-gray text-sm">
                      Nenhum prêmio pendente de resgate no momento.
                    </div>
                  ) : (
                    rewards.map((r) => (
                      <div
                        key={r.id}
                        className="p-3 rounded-lg bg-color-success/5 border border-color-success/30 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-xs sm:text-sm font-bold text-brand-white">
                            {r.customer?.name || 'Cliente'} ({r.customer?.code})
                          </p>
                          <p className="text-[11px] text-color-success mt-0.5">
                            Lavagem Simples Grátis disponível • Gerado em{' '}
                            {new Date(r.generatedAt).toLocaleDateString('pt-BR')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setKpiDetailModal(null);
                            navigate(`/clientes/${r.customerId}`);
                          }}
                          className="px-3 py-1.5 rounded bg-color-success text-deep-black text-[11px] font-bold uppercase"
                        >
                          Ver Cliente
                        </button>
                      </div>
                    ))
                  )
                )}

                {loyaltyTab === 'HISTORY' && (
                  history.length === 0 ? (
                    <div className="py-12 text-center text-brand-gray text-sm">
                      Nenhuma movimentação de fidelidade registrada.
                    </div>
                  ) : (
                    history.map((t) => (
                      <div
                        key={t.id}
                        className="p-2.5 rounded-lg bg-surface-container-lowest border border-surface-container-highest flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-brand-white truncate">
                            {t.cycle?.customer?.name || 'Cliente'} •{' '}
                            <span className="font-mono text-main-gold">{t.cycle?.vehicle?.plate}</span>
                          </p>
                          <p className="text-[11px] text-brand-gray truncate">
                            {t.notes || 'Ponto acumulado'}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-xs font-bold text-color-success">+{t.pointsAdded} pt</span>
                          <p className="text-[10px] text-outline">
                            {new Date(t.createdAt).toLocaleDateString('pt-BR')}
                          </p>
                        </div>
                      </div>
                    ))
                  )
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3 border-t border-surface-container-highest bg-surface-container-high flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setKpiDetailModal(null);
                    navigate('/fidelidade');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-main-gold/15 hover:bg-main-gold/25 text-main-gold font-semibold"
                >
                  Abrir Página de Fidelidade
                </button>
                <button
                  type="button"
                  onClick={() => setKpiDetailModal(null)}
                  className="px-4 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-highest text-brand-white font-semibold"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
