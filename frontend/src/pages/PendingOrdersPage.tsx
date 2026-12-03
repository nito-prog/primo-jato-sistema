import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { ServiceOrder } from '../types';
import { formatCurrency } from '../utils/currency';
import { OrderEditModal } from '../components/OrderEditModal';
import { OrderDeleteModal } from '../components/OrderDeleteModal';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';

export const PendingOrdersPage: React.FC = () => {
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'PARTICULAR' | 'FATURADO' | 'ENTREGUE'>('ALL');
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Quick pay modal
  const [payingOrder, setPayingOrder] = useState<ServiceOrder | null>(null);
  const [payMethod, setPayMethod] = useState<'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'DINHEIRO'>('PIX');
  const [paying, setPaying] = useState(false);

  // Edit, Delete, Print modals
  const [editOrderId, setEditOrderId] = useState<string | null>(null);
  const [deleteOrder, setDeleteOrder] = useState<any | null>(null);
  const [receiptOrderId, setReceiptOrderId] = useState<string | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5000);
  };

  const fetchPendingOrders = async (searchTerm = search) => {
    try {
      setLoading(true);
      const data = await apiRequest<ServiceOrder[]>(
        `/orders?paymentStatus=PENDENTE_ALL&limit=500&search=${encodeURIComponent(searchTerm)}`,
        { forceRefresh: true }
      );
      setOrders(data);
    } catch (err: any) {
      console.error('Erro ao carregar pendentes:', err);
      showToast(err.message || 'Erro ao carregar ordens pendentes.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPendingOrders(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const filteredOrders = orders.filter((o) => {
    if (filterMode === 'PARTICULAR') return o.paymentMethod !== 'FATURADO';
    if (filterMode === 'FATURADO') return o.paymentMethod === 'FATURADO';
    if (filterMode === 'ENTREGUE') return o.status === 'ENTREGUE';
    return true;
  });

  const totalPendingAll = orders.reduce((s, o) => s + o.finalTotal, 0);
  const totalParticular = orders
    .filter((o) => o.paymentMethod !== 'FATURADO')
    .reduce((s, o) => s + o.finalTotal, 0);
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
      fetchPendingOrders(search);
    } catch (err: any) {
      showToast(err.message || 'Erro ao confirmar pagamento.', 'error');
    } finally {
      setPaying(false);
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
              Pendências & A Receber
            </h1>
          </div>
          <p className="text-xs md:text-sm text-brand-gray mt-1">
            Visualize e pesquise todas as Ordens de Serviço com pagamento pendente, dê baixa rápida ou edite valores.
          </p>
        </div>

        <button
          onClick={() => fetchPendingOrders(search)}
          className="px-4 py-2 bg-surface-container hover:bg-surface-container-high border border-surface-container-highest text-xs font-bold text-brand-white rounded-lg flex items-center gap-1.5 self-start md:self-auto transition"
        >
          <span className="material-symbols-outlined text-sm text-main-gold">refresh</span>
          <span>Atualizar Lista</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-graphite-black border border-amber-500/40 p-4 rounded-xl space-y-1">
          <div className="flex justify-between items-center text-amber-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Pendente</span>
            <span className="material-symbols-outlined text-lg">payments</span>
          </div>
          <p className="font-headline font-black text-2xl font-mono text-brand-white">
            {formatCurrency(totalPendingAll)}
          </p>
          <p className="text-[11px] text-brand-gray">{orders.length} O.S. em aberto</p>
        </div>

        <div className="bg-graphite-black border border-main-gold/30 p-4 rounded-xl space-y-1">
          <div className="flex justify-between items-center text-main-gold">
            <span className="text-[11px] font-bold uppercase tracking-wider">Balcão / Particulares</span>
            <span className="material-symbols-outlined text-lg">person</span>
          </div>
          <p className="font-headline font-black text-2xl font-mono text-brand-white">
            {formatCurrency(totalParticular)}
          </p>
          <p className="text-[11px] text-brand-gray">
            {orders.filter((o) => o.paymentMethod !== 'FATURADO').length} O.S. particulares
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
            {orders.filter((o) => o.paymentMethod === 'FATURADO').length} O.S. faturadas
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
            fetchPendingOrders(search);
          }}
          className="flex-1 flex gap-2"
        >
          <div className="relative flex-1">
            <span className="material-symbols-outlined text-outline text-lg absolute left-3 top-1/2 -translate-y-1/2">
              search
            </span>
            <input
              type="text"
              placeholder="Procurar pendente por O.S., nome do cliente, placa, modelo ou telefone..."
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

        <div className="flex flex-wrap items-center gap-1 bg-surface-container-lowest p-1 rounded-lg border border-surface-container-highest">
          {[
            { id: 'ALL', label: 'Todos Pendentes' },
            { id: 'PARTICULAR', label: 'Particulares' },
            { id: 'FATURADO', label: 'Empresas (Faturado)' },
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
      </div>

      {/* Pending Orders Table */}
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
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-brand-white whitespace-nowrap">
                      {formatCurrency(order.finalTotal)}
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenPay(order)}
                          className="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white rounded border border-emerald-500/40 text-[10px] font-bold flex items-center gap-1 transition"
                          title="Confirmar Recebimento / Dar Baixa"
                        >
                          <span className="material-symbols-outlined text-sm">check_circle</span>
                          <span>Receber</span>
                        </button>
                        <button
                          onClick={() => setReceiptOrderId(order.id)}
                          className="p-1.5 bg-surface-container hover:bg-main-gold hover:text-deep-black text-brand-gray rounded border border-surface-container-highest transition"
                          title="Imprimir Comprovante"
                        >
                          <span className="material-symbols-outlined text-[15px]">print</span>
                        </button>
                        <button
                          onClick={() => setEditOrderId(order.id)}
                          className="p-1.5 bg-surface-container hover:bg-main-gold hover:text-deep-black text-main-gold rounded border border-main-gold/30 transition"
                          title="Editar O.S., Valor ou Serviços"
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

      {/* Modal: Receber / Dar Baixa */}
      {payingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-graphite-black border border-emerald-500/50 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="p-4 bg-emerald-950/30 border-b border-emerald-900/40 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-color-success">payments</span>
                <h3 className="font-headline font-bold text-sm text-brand-white">
                  Confirmar Pagamento — {payingOrder.orderNumber}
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
                  <span className="text-outline font-bold">Valor a Receber:</span>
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
          fetchPendingOrders(search);
        }}
      />

      <OrderDeleteModal
        order={deleteOrder}
        isOpen={!!deleteOrder}
        onClose={() => setDeleteOrder(null)}
        onDeleted={(msg) => {
          showToast(msg || 'Ordem excluída!');
          fetchPendingOrders(search);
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
