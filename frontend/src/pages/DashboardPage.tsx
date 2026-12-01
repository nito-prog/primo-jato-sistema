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
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedReceiptOrderId, setSelectedReceiptOrderId] = useState<string | null>(null);
  const [selectedWhatsAppOrderId, setSelectedWhatsAppOrderId] = useState<string | null>(null);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const ordersData = await apiRequest<ServiceOrder[]>('/orders');
      setOrders(ordersData);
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
        <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl relative overflow-hidden group hover:border-main-gold/40 transition">
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-outline">
              Faturamento Hoje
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
        <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl relative overflow-hidden group hover:border-main-gold/40 transition">
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-outline">
              Fidelidade Ativa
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
                {orders.slice(0, 5).map((order) => {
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
    </div>
  );
};
