import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { HouseCreditInstallment, ServiceOrder } from '../types';
import { formatCurrency } from '../utils/currency';
import { OrderEditModal } from '../components/OrderEditModal';
import { OrderDeleteModal } from '../components/OrderDeleteModal';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';

interface InstallmentsResponse {
  items: HouseCreditInstallment[];
  summary: {
    totalReceivable: number;
    overdueTotal: number;
    paidTotal: number;
    pendingCount: number;
    overdueCount: number;
  };
}

export const PendingOrdersPage: React.FC = () => {
  const [activeView, setActiveView] = useState<'ORDERS' | 'CREDIARIO'>('ORDERS');

  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<
    'ALL' | 'PARTICULAR' | 'CREDIARIO' | 'FATURADO' | 'ENTREGUE'
  >('ALL');
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Installments state (Crediário da Casa)
  const [installmentsData, setInstallmentsData] = useState<InstallmentsResponse | null>(null);
  const [instFilter, setInstFilter] = useState<'PENDENTE' | 'VENCIDAS' | 'PAGO' | 'ALL'>('PENDENTE');
  const [payingInstallment, setPayingInstallment] = useState<HouseCreditInstallment | null>(null);
  const [instPayMethod, setInstPayMethod] = useState<string>('PIX');

  // Create Installment Plan for existing Order modal
  const [planOrder, setPlanOrder] = useState<ServiceOrder | null>(null);
  const [planCount, setPlanCount] = useState<number>(2);
  const [planInterval, setPlanInterval] = useState<number>(30);
  const [planFirstDate, setPlanFirstDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [planFirstPaidNow, setPlanFirstPaidNow] = useState<boolean>(false);
  const [planFirstMethod, setPlanFirstMethod] = useState<string>('PIX');
  const [savingPlan, setSavingPlan] = useState<boolean>(false);

  // Quick pay modal (full order)
  const [payingOrder, setPayingOrder] = useState<ServiceOrder | null>(null);
  const [payMethod, setPayMethod] = useState<
    'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'DINHEIRO'
  >('PIX');
  const [paying, setPaying] = useState(false);

  // Edit, Delete, Print modals
  const [editOrderId, setEditOrderId] = useState<string | null>(null);
  const [deleteOrder, setDeleteOrder] = useState<any | null>(null);
  const [receiptOrderId, setReceiptOrderId] = useState<string | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5000);
  };

  const fetchAllData = async (searchTerm = search, currentInstFilter = instFilter) => {
    try {
      setLoading(true);
      const [ordersRes, instRes] = await Promise.all([
        apiRequest<ServiceOrder[]>(
          `/orders?paymentStatus=PENDENTE_ALL&limit=500&search=${encodeURIComponent(searchTerm)}`,
          { forceRefresh: true }
        ),
        apiRequest<InstallmentsResponse>(
          `/installments?status=${currentInstFilter}&search=${encodeURIComponent(searchTerm)}`,
          { forceRefresh: true }
        ).catch(() => ({
          items: [],
          summary: {
            totalReceivable: 0,
            overdueTotal: 0,
            paidTotal: 0,
            pendingCount: 0,
            overdueCount: 0,
          },
        })),
      ]);
      setOrders(ordersRes);
      setInstallmentsData(instRes);
    } catch (err: any) {
      console.error('Erro ao carregar pendentes:', err);
      showToast(err.message || 'Erro ao carregar ordens pendentes.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAllData(search, instFilter);
    }, 250);
    return () => clearTimeout(timer);
  }, [search, instFilter]);

  const filteredOrders = orders.filter((o) => {
    if (filterMode === 'PARTICULAR')
      return o.paymentMethod !== 'FATURADO' && o.paymentMethod !== 'CREDIARIO';
    if (filterMode === 'CREDIARIO') return o.paymentMethod === 'CREDIARIO';
    if (filterMode === 'FATURADO') return o.paymentMethod === 'FATURADO';
    if (filterMode === 'ENTREGUE') return o.status === 'ENTREGUE';
    return true;
  });

  const totalPendingAll = orders.reduce((s, o) => s + o.finalTotal, 0);
  const totalCrediario =
    installmentsData?.summary.totalReceivable ||
    orders.filter((o) => o.paymentMethod === 'CREDIARIO').reduce((s, o) => s + o.finalTotal, 0);
  const totalFaturado = orders
    .filter((o) => o.paymentMethod === 'FATURADO')
    .reduce((s, o) => s + o.finalTotal, 0);
  const deliveredPendingCount = orders.filter((o) => o.status === 'ENTREGUE').length;

  const handleOpenPay = (order: ServiceOrder) => {
    setPayingOrder(order);
    if (
      order.paymentMethod === 'PIX' ||
      order.paymentMethod === 'CARTAO_CREDITO' ||
      order.paymentMethod === 'CARTAO_DEBITO' ||
      order.paymentMethod === 'DINHEIRO'
    ) {
      setPayMethod(order.paymentMethod);
    } else {
      setPayMethod('PIX');
    }
  };

  const handleConfirmPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingOrder) return;
    try {
      setPaying(true);
      await apiRequest(`/orders/${payingOrder.id}/payment-status`, {
        method: 'PATCH',
        body: JSON.stringify({
          paymentStatus: 'PAGO',
          paymentMethod: payMethod,
        }),
      });
      showToast(`Pagamento da O.S. ${payingOrder.orderNumber} confirmado (${payMethod})!`);
      setPayingOrder(null);
      fetchAllData(search, instFilter);
    } catch (err: any) {
      showToast(err.message || 'Erro ao confirmar pagamento.', 'error');
    } finally {
      setPaying(false);
    }
  };

  const handleOpenCreatePlan = (order: ServiceOrder) => {
    setPlanOrder(order);
    setPlanCount(2);
    setPlanInterval(30);
    const d = new Date();
    d.setDate(d.getDate() + 30);
    setPlanFirstDate(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    );
    setPlanFirstPaidNow(false);
    setPlanFirstMethod('PIX');
  };

  const handleConfirmCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planOrder) return;
    try {
      setSavingPlan(true);
      await apiRequest('/installments/plan', {
        method: 'POST',
        body: JSON.stringify({
          orderId: planOrder.id,
          installmentsCount: planCount,
          intervalDays: planInterval,
          firstDueDate: planFirstDate,
          firstPaidNow: planFirstPaidNow,
          firstPaidMethod: planFirstMethod,
        }),
      });
      showToast(
        `Crediário em ${planCount}x gerado para a O.S. ${planOrder.orderNumber}!`
      );
      setPlanOrder(null);
      setActiveView('CREDIARIO');
      fetchAllData(search, instFilter);
    } catch (err: any) {
      showToast(err.message || 'Erro ao gerar crediário.', 'error');
    } finally {
      setSavingPlan(false);
    }
  };

  const handlePayInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInstallment) return;
    try {
      setPaying(true);
      await apiRequest(`/installments/${payingInstallment.id}/pay`, {
        method: 'PATCH',
        body: JSON.stringify({ paidMethod: instPayMethod }),
      });
      showToast(
        `Parcela ${payingInstallment.installmentNumber}/${payingInstallment.totalInstallments} de ${payingInstallment.customerName} recebida!`
      );
      setPayingInstallment(null);
      fetchAllData(search, instFilter);
    } catch (err: any) {
      showToast(err.message || 'Erro ao dar baixa na parcela.', 'error');
    } finally {
      setPaying(false);
    }
  };

  const handleRevertInstallment = async (inst: HouseCreditInstallment) => {
    if (!window.confirm(`Reabrir parcela ${inst.installmentNumber}/${inst.totalInstallments} como pendente?`))
      return;
    try {
      await apiRequest(`/installments/${inst.id}/pay`, {
        method: 'PATCH',
        body: JSON.stringify({ revert: true }),
      });
      showToast('Parcela reaberta como pendente.');
      fetchAllData(search, instFilter);
    } catch (err: any) {
      showToast(err.message || 'Erro ao estornar parcela.', 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Toast */}
      {toast && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-medium animate-fade-in shadow-xl ${
            toast.type === 'success'
              ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
              : 'bg-red-950/80 border-red-500/50 text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base">
              {toast.type === 'success' ? 'check_circle' : 'error'}
            </span>
            <span>{toast.text}</span>
          </div>
          <button onClick={() => setToast(null)}>
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-graphite-black border border-surface-container-highest p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-amber-400 text-2xl">pending_actions</span>
            <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
              Pendências & Crediário da Casa
            </h1>
          </div>
          <p className="text-xs md:text-sm text-brand-gray mt-1">
            Controle de O.S. pendentes, parcelamentos internos no Crediário da Casa (À vista, 2x, 3x, 4x...) e baixa por parcela.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-surface-container-lowest p-1 rounded-xl border border-surface-container-highest text-xs">
            <button
              type="button"
              onClick={() => setActiveView('ORDERS')}
              className={`px-3.5 py-2 rounded-lg font-bold transition flex items-center gap-1.5 ${
                activeView === 'ORDERS'
                  ? 'bg-main-gold text-deep-black'
                  : 'text-brand-gray hover:text-brand-white'
              }`}
            >
              <span className="material-symbols-outlined text-base">receipt_long</span>
              O.S. Pendentes ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveView('CREDIARIO')}
              className={`px-3.5 py-2 rounded-lg font-bold transition flex items-center gap-1.5 ${
                activeView === 'CREDIARIO'
                  ? 'bg-main-gold text-deep-black'
                  : 'text-brand-gray hover:text-brand-white'
              }`}
            >
              <span className="material-symbols-outlined text-base">calendar_month</span>
              Crediário da Casa ({installmentsData?.summary.pendingCount || 0})
            </button>
          </div>

          <button
            onClick={() => fetchAllData(search, instFilter)}
            className="p-2.5 bg-surface-container hover:bg-surface-container-high border border-surface-container-highest text-xs font-bold text-brand-white rounded-lg transition"
            title="Atualizar"
          >
            <span className="material-symbols-outlined text-base text-main-gold">refresh</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-graphite-black border border-amber-500/40 p-4 rounded-xl space-y-1">
          <div className="flex justify-between items-center text-amber-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total O.S. em Aberto</span>
            <span className="material-symbols-outlined text-lg">payments</span>
          </div>
          <p className="font-headline font-black text-2xl font-mono text-brand-white">
            {formatCurrency(totalPendingAll)}
          </p>
          <p className="text-[11px] text-brand-gray">{orders.length} O.S. aguardando quitação</p>
        </div>

        <div
          onClick={() => setActiveView('CREDIARIO')}
          className="bg-graphite-black border border-main-gold/50 p-4 rounded-xl space-y-1 cursor-pointer hover:border-main-gold transition"
        >
          <div className="flex justify-between items-center text-main-gold">
            <span className="text-[11px] font-bold uppercase tracking-wider">Crediário a Receber</span>
            <span className="material-symbols-outlined text-lg">calendar_month</span>
          </div>
          <p className="font-headline font-black text-2xl font-mono text-bright-gold">
            {formatCurrency(totalCrediario)}
          </p>
          <p className="text-[11px] text-brand-gray">
            {installmentsData?.summary.pendingCount || 0} parcela(s) em aberto
            {(installmentsData?.summary.overdueCount || 0) > 0 && (
              <span className="text-red-400 font-bold">
                {' '}• {installmentsData?.summary.overdueCount} vencida(s)
              </span>
            )}
          </p>
        </div>

        <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl space-y-1">
          <div className="flex justify-between items-center text-brand-gray">
            <span className="text-[11px] font-bold uppercase tracking-wider">Faturado Empresas</span>
            <span className="material-symbols-outlined text-lg text-main-gold">business</span>
          </div>
          <p className="font-headline font-black text-2xl font-mono text-brand-white">
            {formatCurrency(totalFaturado)}
          </p>
          <p className="text-[11px] text-brand-gray">
            {orders.filter((o) => o.paymentMethod === 'FATURADO').length} O.S. corporativas
          </p>
        </div>

        <div className="bg-graphite-black border border-red-500/30 p-4 rounded-xl space-y-1">
          <div className="flex justify-between items-center text-red-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Entregues Sem Baixa</span>
            <span className="material-symbols-outlined text-lg">warning</span>
          </div>
          <p className="font-headline font-black text-2xl font-mono text-brand-white">
            {deliveredPendingCount}
          </p>
          <p className="text-[11px] text-brand-gray">Veículos já entregues e pendentes</p>
        </div>
      </div>

      {/* Search & Quick Filters */}
      <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchAllData(search, instFilter);
          }}
          className="flex-1 flex gap-2"
        >
          <div className="relative flex-1">
            <span className="material-symbols-outlined text-outline text-lg absolute left-3 top-1/2 -translate-y-1/2">
              search
            </span>
            <input
              type="text"
              placeholder="Procurar por cliente, placa, modelo ou O.S...."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg pl-9 pr-8 py-2 text-xs text-brand-white focus:border-main-gold outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-outline hover:text-brand-white"
              >
                <span className="material-symbols-outlined text-sm">close</span>
              </button>
            )}
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-surface-container hover:bg-surface-container-high border border-surface-container-highest text-xs font-bold text-brand-white rounded-lg"
          >
            Buscar
          </button>
        </form>

        {activeView === 'ORDERS' ? (
          <div className="flex flex-wrap items-center gap-1 bg-surface-container-lowest p-1 rounded-lg border border-surface-container-highest">
            {[
              { id: 'ALL', label: 'Todos' },
              { id: 'PARTICULAR', label: 'Particulares' },
              { id: 'CREDIARIO', label: 'Crediário' },
              { id: 'FATURADO', label: 'Empresas' },
              { id: 'ENTREGUE', label: 'Já Entregues' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterMode(tab.id as any)}
                className={`px-3 py-1.5 rounded text-xs font-semibold transition ${
                  filterMode === tab.id
                    ? 'bg-main-gold text-deep-black font-bold'
                    : 'text-brand-gray hover:text-brand-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1 bg-surface-container-lowest p-1 rounded-lg border border-surface-container-highest">
            {[
              { id: 'PENDENTE', label: 'Parcelas em Aberto' },
              { id: 'VENCIDAS', label: 'Vencidas' },
              { id: 'PAGO', label: 'Já Pagas' },
              { id: 'ALL', label: 'Todas' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setInstFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded text-xs font-semibold transition ${
                  instFilter === tab.id
                    ? 'bg-main-gold text-deep-black font-bold'
                    : 'text-brand-gray hover:text-brand-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* VIEW 1: Pending Orders Table */}
      {activeView === 'ORDERS' ? (
        <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden shadow-lg">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-surface-container-highest bg-surface-container text-outline font-semibold uppercase text-[10px]">
                <tr>
                  <th className="p-3.5">O.S.</th>
                  <th className="p-3.5">Data</th>
                  <th className="p-3.5">Cliente</th>
                  <th className="p-3.5">Placa / Veículo</th>
                  <th className="p-3.5">Serviços</th>
                  <th className="p-3.5 text-center">Status O.S.</th>
                  <th className="p-3.5 text-center">Forma</th>
                  <th className="p-3.5 text-right">Valor</th>
                  <th className="p-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-highest/50">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="p-10 text-center text-main-gold">
                      <span className="material-symbols-outlined animate-spin text-2xl">sync</span>
                    </td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-10 text-center text-outline italic">
                      Nenhuma ordem pendente encontrada para esta busca.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-surface-container/40 transition">
                      <td className="p-3.5 font-mono font-bold text-main-gold">
                        {order.orderNumber}
                      </td>
                      <td className="p-3.5 text-brand-gray whitespace-nowrap text-[11px]">
                        {new Date(order.entryDate).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="p-3.5">
                        <span className="font-semibold text-brand-white block">
                          {order.customer?.name}
                        </span>
                        <span className="text-[10px] text-brand-gray">{order.customer?.phone}</span>
                      </td>
                      <td className="p-3.5">
                        <span className="font-mono font-bold text-brand-white block">
                          {order.vehicle?.plate}
                        </span>
                        <span className="text-[10px] text-brand-gray">
                          {order.vehicle?.brand} {order.vehicle?.model}
                        </span>
                      </td>
                      <td className="p-3.5 text-brand-gray max-w-xs truncate text-[11px]">
                        {order.items?.map((i) => i.service?.name).join(', ')}
                      </td>
                      <td className="p-3.5 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-semibold uppercase border ${
                            order.status === 'ENTREGUE'
                              ? 'bg-red-950/50 text-red-300 border-red-700/50'
                              : 'bg-surface-container text-brand-gray border-surface-container-highest'
                          }`}
                        >
                          {order.status}
                        </span>
                      </td>
                      <td className="p-3.5 text-center">
                        <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-amber-950/60 text-amber-400 border border-amber-800/60">
                          {order.paymentMethod || 'PENDENTE'}
                        </span>
                        {order.paymentStatus === 'PARCIAL' && (
                          <span className="block text-[9px] text-color-success font-bold mt-0.5">
                            PARCIAL
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-right font-mono font-bold text-brand-white whitespace-nowrap">
                        {formatCurrency(order.finalTotal)}
                      </td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenPay(order)}
                            className="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white rounded border border-emerald-500/40 text-[10px] font-bold flex items-center gap-1 transition"
                            title="Quitar valor total"
                          >
                            <span className="material-symbols-outlined text-sm">check_circle</span>
                            <span>Quitar</span>
                          </button>
                          <button
                            onClick={() => handleOpenCreatePlan(order)}
                            className="px-2 py-1 bg-main-gold/15 hover:bg-main-gold hover:text-deep-black text-main-gold rounded border border-main-gold/40 text-[10px] font-bold flex items-center gap-1 transition"
                            title="Dividir em parcelas no Crediário da Casa (À vista, 2x, 3x, 4x...)"
                          >
                            <span className="material-symbols-outlined text-sm">calendar_month</span>
                            <span>Parcelar</span>
                          </button>
                          <button
                            onClick={() => setReceiptOrderId(order.id)}
                            className="p-1.5 bg-surface-container hover:bg-main-gold hover:text-deep-black text-brand-gray rounded border border-surface-container-highest transition"
                            title="Imprimir Comprovante / Carnê"
                          >
                            <span className="material-symbols-outlined text-[15px]">print</span>
                          </button>
                          <button
                            onClick={() => setEditOrderId(order.id)}
                            className="p-1.5 bg-surface-container hover:bg-main-gold hover:text-deep-black text-main-gold rounded border border-main-gold/30 transition"
                            title="Editar O.S."
                          >
                            <span className="material-symbols-outlined text-[15px]">edit</span>
                          </button>
                          <button
                            onClick={() =>
                              setDeleteOrder({
                                id: order.id,
                                orderNumber: order.orderNumber,
                                customerName: order.customer?.name,
                                plate: order.vehicle?.plate,
                                vehicleModel: `${order.vehicle?.brand} ${order.vehicle?.model}`,
                                finalTotal: order.finalTotal,
                              })
                            }
                            className="p-1.5 bg-red-950/40 hover:bg-red-600 text-red-400 hover:text-white rounded border border-red-500/30 transition"
                            title="Excluir O.S."
                          >
                            <span className="material-symbols-outlined text-[15px]">delete_forever</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* VIEW 2: Crediário da Casa — Parcelas */
        <div className="bg-graphite-black border border-main-gold/40 rounded-xl overflow-hidden shadow-lg">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-surface-container-highest bg-surface-container text-outline font-semibold uppercase text-[10px]">
                <tr>
                  <th className="p-3.5">Parcela</th>
                  <th className="p-3.5">Vencimento</th>
                  <th className="p-3.5">Cliente</th>
                  <th className="p-3.5">Veículo</th>
                  <th className="p-3.5">Referência / Serviço</th>
                  <th className="p-3.5 text-right">Valor da Parcela</th>
                  <th className="p-3.5 text-center">Status</th>
                  <th className="p-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-highest/50">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="p-10 text-center text-main-gold">
                      <span className="material-symbols-outlined animate-spin text-2xl">sync</span>
                    </td>
                  </tr>
                ) : !installmentsData || installmentsData.items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-10 text-center text-outline italic">
                      Nenhuma parcela encontrada neste filtro do Crediário da Casa.
                    </td>
                  </tr>
                ) : (
                  installmentsData.items.map((inst) => (
                    <tr key={inst.id} className="hover:bg-surface-container/40 transition">
                      <td className="p-3.5 font-mono font-bold text-main-gold">
                        {inst.installmentNumber}/{inst.totalInstallments}
                      </td>
                      <td className="p-3.5 font-mono whitespace-nowrap">
                        <span className="text-brand-white">
                          {new Date(inst.dueDate).toLocaleDateString('pt-BR')}
                        </span>
                        {inst.isOverdue && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-600/20 text-red-400 border border-red-500/40">
                            VENCIDA
                          </span>
                        )}
                      </td>
                      <td className="p-3.5">
                        <span className="font-semibold text-brand-white block">
                          {inst.customerName}
                        </span>
                        {inst.customerPhone && (
                          <span className="text-[10px] text-brand-gray">{inst.customerPhone}</span>
                        )}
                      </td>
                      <td className="p-3.5">
                        <span className="font-mono font-bold text-brand-white block">
                          {inst.vehiclePlate || '—'}
                        </span>
                        <span className="text-[10px] text-brand-gray">
                          {inst.vehicleModel || ''}
                        </span>
                      </td>
                      <td className="p-3.5 text-brand-gray max-w-xs truncate text-[11px]" title={inst.description}>
                        {inst.description}
                      </td>
                      <td className="p-3.5 text-right font-mono font-bold text-brand-white whitespace-nowrap">
                        {formatCurrency(inst.amount)}
                      </td>
                      <td className="p-3.5 text-center">
                        {inst.status === 'PAGO' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-color-success/15 text-color-success">
                            PAGO ({inst.paidMethod || 'PIX'})
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-950/60 text-amber-400 border border-amber-800/60">
                            PENDENTE
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {inst.status !== 'PAGO' ? (
                            <button
                              onClick={() => {
                                setPayingInstallment(inst);
                                setInstPayMethod('PIX');
                              }}
                              className="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white rounded border border-emerald-500/40 text-[10px] font-bold flex items-center gap-1 transition"
                            >
                              <span className="material-symbols-outlined text-sm">check_circle</span>
                              Receber Parcela
                            </button>
                          ) : (
                            <button
                              onClick={() => handleRevertInstallment(inst)}
                              className="px-2 py-1 bg-surface-container hover:bg-surface-container-high text-brand-gray hover:text-amber-400 rounded text-[10px] font-semibold"
                            >
                              Estornar
                            </button>
                          )}
                          {inst.orderId && (
                            <button
                              onClick={() => setReceiptOrderId(inst.orderId!)}
                              className="p-1.5 bg-surface-container hover:bg-main-gold hover:text-deep-black text-brand-gray rounded border border-surface-container-highest transition"
                              title="Imprimir Comprovante / Carnê"
                            >
                              <span className="material-symbols-outlined text-[15px]">print</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Dividir O.S. existente no Crediário da Casa */}
      {planOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-graphite-black border border-main-gold/50 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="p-4 bg-surface-container-high border-b border-surface-container-highest flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">calendar_month</span>
                <h3 className="font-headline font-bold text-sm text-brand-white">
                  Crediário da Casa — {planOrder.orderNumber}
                </h3>
              </div>
              <button
                onClick={() => setPlanOrder(null)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleConfirmCreatePlan} className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container-highest space-y-1">
                <div className="flex justify-between">
                  <span className="text-outline">Cliente:</span>
                  <strong className="text-brand-white">{planOrder.customer?.name}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-outline">Valor Total do Serviço:</span>
                  <strong className="font-mono text-bright-gold text-sm">
                    {formatCurrency(planOrder.finalTotal)}
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">Dividir em</label>
                  <select
                    value={planCount}
                    onChange={(e) => setPlanCount(Number(e.target.value))}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-main-gold font-bold"
                  >
                    <option value={1}>À Vista (1x p/ data)</option>
                    {[2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map((n) => (
                      <option key={n} value={n}>
                        {n}x de {formatCurrency(planOrder.finalTotal / n)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Intervalo</label>
                  <select
                    value={planInterval}
                    onChange={(e) => setPlanInterval(Number(e.target.value))}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                  >
                    <option value={30}>Mensal (30 dias)</option>
                    <option value={15}>Quinzenal (15 dias)</option>
                    <option value={7}>Semanal (7 dias)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-outline font-semibold block mb-1">Data do 1º Vencimento</label>
                <input
                  type="date"
                  value={planFirstDate}
                  onChange={(e) => setPlanFirstDate(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                />
              </div>

              <div className="space-y-2">
                <label className="inline-flex items-center gap-2 text-brand-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planFirstPaidNow}
                    onChange={(e) => setPlanFirstPaidNow(e.target.checked)}
                    className="rounded text-main-gold"
                  />
                  <span>1ª parcela paga agora (Entrada)</span>
                </label>

                {planFirstPaidNow && (
                  <select
                    value={planFirstMethod}
                    onChange={(e) => setPlanFirstMethod(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                  >
                    <option value="PIX">Entrada via PIX</option>
                    <option value="DINHEIRO">Entrada em Dinheiro</option>
                    <option value="CARTAO_DEBITO">Entrada no Débito</option>
                    <option value="CARTAO_CREDITO">Entrada no Crédito</option>
                  </select>
                )}
              </div>

              <div className="pt-2 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPlanOrder(null)}
                  className="px-4 py-2 bg-surface-container text-brand-gray rounded-lg font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="px-5 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase rounded-lg"
                >
                  {savingPlan ? 'Gerando...' : 'Confirmar Crediário'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Receber Parcela Individual do Crediário */}
      {payingInstallment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-graphite-black border border-emerald-500/50 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="p-4 bg-emerald-950/30 border-b border-emerald-900/40 flex justify-between items-center">
              <h3 className="font-headline font-bold text-sm text-brand-white">
                Receber Parcela {payingInstallment.installmentNumber}/
                {payingInstallment.totalInstallments}
              </h3>
              <button
                onClick={() => setPayingInstallment(null)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handlePayInstallment} className="p-5 space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-surface-container-low border border-surface-container-highest space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-outline">Cliente:</span>
                  <strong className="text-brand-white">{payingInstallment.customerName}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-outline">Vencimento:</span>
                  <span className="font-mono text-brand-white">
                    {new Date(payingInstallment.dueDate).toLocaleDateString('pt-BR')}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-surface-container-highest">
                  <span className="text-outline font-bold">Valor da Parcela:</span>
                  <strong className="font-mono text-base text-color-success">
                    {formatCurrency(payingInstallment.amount)}
                  </strong>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-brand-white mb-1">
                  Forma de Pagamento Recebida
                </label>
                <select
                  value={instPayMethod}
                  onChange={(e) => setInstPayMethod(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                >
                  <option value="PIX">PIX</option>
                  <option value="DINHEIRO">Dinheiro em Espécie</option>
                  <option value="CARTAO_DEBITO">Cartão de Débito</option>
                  <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                </select>
              </div>

              <div className="pt-2 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayingInstallment(null)}
                  className="px-4 py-2 bg-surface-container text-brand-gray rounded-lg font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={paying}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase rounded-lg"
                >
                  {paying ? 'Confirmando...' : 'Confirmar Baixa da Parcela'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Receber / Dar Baixa Total da O.S. */}
      {payingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-graphite-black border border-emerald-500/50 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="p-4 bg-emerald-950/30 border-b border-emerald-900/40 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-color-success">payments</span>
                <h3 className="font-headline font-bold text-sm text-brand-white">
                  Confirmar Pagamento Total — {payingOrder.orderNumber}
                </h3>
              </div>
              <button
                onClick={() => setPayingOrder(null)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleConfirmPay} className="p-5 space-y-4 text-xs">
              <div className="bg-surface-container-low border border-surface-container-highest p-3.5 rounded-xl space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-outline">Cliente:</span>
                  <span className="font-bold text-brand-white">{payingOrder.customer?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-outline">Veículo:</span>
                  <span className="font-mono font-bold text-main-gold">
                    {payingOrder.vehicle?.plate}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-surface-container-highest">
                  <span className="text-outline font-bold">Valor Total:</span>
                  <span className="font-mono font-black text-base text-color-success">
                    {formatCurrency(payingOrder.finalTotal)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-brand-white mb-1">
                  Forma de Pagamento Recebida
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as any)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                >
                  <option value="PIX">PIX</option>
                  <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                  <option value="CARTAO_DEBITO">Cartão de Débito</option>
                  <option value="DINHEIRO">Dinheiro em Espécie</option>
                </select>
              </div>

              <div className="pt-2 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayingOrder(null)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-high text-brand-gray rounded-lg font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={paying}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase rounded-lg shadow flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-sm">check_circle</span>
                  <span>{paying ? 'Confirmando...' : 'Confirmar Recebimento'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modals: Edit, Delete, Print */}
      <OrderEditModal
        orderId={editOrderId}
        isOpen={!!editOrderId}
        onClose={() => setEditOrderId(null)}
        onUpdated={(msg) => {
          showToast(msg || 'Ordem atualizada!');
          fetchAllData(search, instFilter);
        }}
      />

      <OrderDeleteModal
        order={deleteOrder}
        isOpen={!!deleteOrder}
        onClose={() => setDeleteOrder(null)}
        onDeleted={(msg) => {
          showToast(msg || 'Ordem excluída!');
          fetchAllData(search, instFilter);
        }}
      />

      {receiptOrderId && (
        <ThermalReceiptModal
          orderId={receiptOrderId}
          isOpen={!!receiptOrderId}
          onClose={() => setReceiptOrderId(null)}
        />
      )}
    </div>
  );
};
