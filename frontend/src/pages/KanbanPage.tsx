import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { ServiceOrder } from '../types';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';
import { WhatsAppModal } from '../components/WhatsAppModal';
import { OrderDeleteModal } from '../components/OrderDeleteModal';
import { OrderEditModal } from '../components/OrderEditModal';
import { formatCurrency } from '../utils/currency';
import { getVehicleTypeShort } from '../utils/vehicleTypes';

interface KanbanLane {
  id: string;
  title: string;
  color: string;
  orders: ServiceOrder[];
}

export const KanbanPage: React.FC = () => {
  const [lanes, setLanes] = useState<KanbanLane[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedReceiptOrderId, setSelectedReceiptOrderId] = useState<string | null>(null);
  const [selectedWhatsAppOrderId, setSelectedWhatsAppOrderId] = useState<string | null>(null);
  const [selectedEditOrderId, setSelectedEditOrderId] = useState<string | null>(null);
  const [selectedDeleteOrder, setSelectedDeleteOrder] = useState<any | null>(null);

  const fetchKanban = async () => {
    try {
      const data = await apiRequest<{ lanes: KanbanLane[] }>('/kanban', { forceRefresh: true });
      setLanes(data.lanes);
    } catch (err) {
      console.error('Erro ao carregar kanban:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchKanban();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') fetchKanban();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => document.removeEventListener('visibilitychange', refreshWhenVisible);
  }, []);

  const handleStatusChange = async (orderId: string, newStatus: string) => {
    try {
      await apiRequest(`/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      if (newStatus === 'PRONTO') {
        setSelectedWhatsAppOrderId(orderId);
      }
      fetchKanban();
    } catch (err) {
      console.error('Erro ao alterar status:', err);
    }
  };

  const handleTogglePayment = async (order: ServiceOrder) => {
    try {
      const nextStatus = order.paymentStatus === 'PAGO' ? 'PENDENTE' : 'PAGO';
      await apiRequest(`/orders/${order.id}/payment-status`, {
        method: 'PATCH',
        body: JSON.stringify({ paymentStatus: nextStatus }),
      });
      fetchKanban();
    } catch (err) {
      console.error('Erro ao alternar status do pagamento:', err);
    }
  };

  const getLaneHeaderColor = (id: string) => {
    switch (id) {
      case 'AGUARDANDO':
        return 'border-t-neutral-600 bg-neutral-900/50';
      case 'EM_AVALIACAO':
        return 'border-t-blue-500 bg-blue-950/20';
      case 'EM_LAVAGEM':
        return 'border-t-main-gold bg-amber-950/20';
      case 'EM_DETALHAMENTO':
        return 'border-t-bright-gold bg-amber-950/30';
      case 'PRONTO':
        return 'border-t-color-success bg-emerald-950/30';
      case 'ENTREGUE':
        return 'border-t-neutral-700 bg-neutral-900/30';
      default:
        return 'border-t-neutral-600';
    }
  };

  const getNextStatus = (current: string): string | null => {
    const sequence = [
      'AGUARDANDO',
      'EM_AVALIACAO',
      'EM_LAVAGEM',
      'EM_DETALHAMENTO',
      'PRONTO',
      'ENTREGUE',
    ];
    const idx = sequence.indexOf(current);
    if (idx > -1 && idx < sequence.length - 1) {
      return sequence[idx + 1];
    }
    return null;
  };

  return (
    <div className="space-y-6 h-full flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
            Fila de Atendimento (Kanban)
          </h1>
          <p className="text-xs md:text-sm text-brand-gray mt-0.5">
            Acompanhamento visual dos veículos nos boxes de lavagem e detalhamento.
          </p>
        </div>

        <button
          onClick={fetchKanban}
          className="px-3 py-1.5 bg-surface-container hover:bg-surface-container-high border border-surface-container-highest text-brand-gray hover:text-brand-white text-xs font-semibold rounded flex items-center gap-1.5 self-start sm:self-auto"
        >
          <span className="material-symbols-outlined text-sm">refresh</span>
          <span>Atualizar Fila</span>
        </button>
      </div>

      {/* Kanban Board Horizontal Scroll */}
      <div className="flex-1 overflow-x-auto pb-4">
        <div className="flex gap-4 min-w-[1300px] h-[calc(100vh-210px)]">
          {lanes.map((lane) => {
            const laneStyle = getLaneHeaderColor(lane.id);
            return (
              <div
                key={lane.id}
                className="w-72 bg-graphite-black border border-surface-container-highest rounded-xl flex flex-col shrink-0 overflow-hidden shadow-lg"
              >
                {/* Lane Header */}
                <div className={`p-3.5 border-t-4 ${laneStyle} border-b border-surface-container-highest flex items-center justify-between`}>
                  <div className="flex items-center gap-2">
                    <span className="font-headline font-bold text-xs text-brand-white uppercase tracking-wider">
                      {lane.title}
                    </span>
                  </div>
                  <span className="w-5 h-5 rounded-full bg-surface-container-highest text-main-gold font-mono text-xs font-bold flex items-center justify-center">
                    {lane.orders.length}
                  </span>
                </div>

                {/* Lane Cards Container */}
                <div className="flex-1 overflow-y-auto p-3 space-y-3">
                  {lane.orders.length === 0 ? (
                    <div className="h-28 flex items-center justify-center text-outline text-xs italic">
                      Nenhum veículo nesta etapa
                    </div>
                  ) : (
                    lane.orders.map((order) => {
                      const next = getNextStatus(order.status);
                      return (
                        <div
                          key={order.id}
                          className="bg-surface-container-low border border-surface-container-highest hover:border-main-gold/60 p-3.5 rounded-lg space-y-2.5 shadow transition group"
                        >
                          {/* Top: Plate & Box */}
                          <div className="flex justify-between items-start">
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono font-bold text-xs text-main-gold bg-surface-container-highest px-2 py-0.5 rounded border border-main-gold/30 block w-max">
                                  {order.vehicle.plate}
                                </span>
                                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-main-gold/15 text-main-gold border border-main-gold/30">
                                  {getVehicleTypeShort(order.vehicle.vehicleType)}
                                </span>
                              </div>
                              <p className="font-semibold text-xs text-brand-white mt-1">
                                {order.vehicle.brand} {order.vehicle.model}
                              </p>
                            </div>
                            <span className="text-[10px] font-bold text-outline uppercase bg-surface-container px-1.5 py-0.5 rounded">
                              Box {order.boxNumber || 1}
                            </span>
                          </div>

                          {/* Customer & Services */}
                          <div className="text-[11px] space-y-1">
                            <p className="text-brand-gray truncate">
                              👤 {order.customer.name}
                            </p>
                            <div className="text-outline text-[10px] truncate bg-surface-container-lowest p-1 rounded">
                              🔧 {order.items.map((i) => i.service.name).join(', ')}
                            </div>
                          </div>

                          {/* Total & Time & Payment */}
                          <div className="flex justify-between items-baseline pt-1 border-t border-surface-container-highest/60 text-xs">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-brand-white font-mono">
                                {formatCurrency(order.finalTotal)}
                              </span>
                              <button
                                onClick={() => handleTogglePayment(order)}
                                title="Clique para alternar status do pagamento"
                                className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase transition cursor-pointer ${
                                  order.paymentStatus === 'PAGO'
                                    ? 'bg-emerald-950/60 text-color-success border border-emerald-800/60'
                                    : 'bg-amber-950/60 text-amber-400 border border-amber-800/60 hover:bg-amber-900/60'
                                }`}
                              >
                                {order.paymentStatus === 'PAGO' ? 'PAGO' : 'PENDENTE'}
                              </button>
                            </div>
                            <span className="text-[10px] text-outline">
                              {new Date(order.entryDate).toLocaleTimeString('pt-BR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>

                          {/* Card Action Buttons */}
                          <div className="flex items-center justify-between pt-1 gap-1.5">
                            <div className="flex gap-1">
                              <button
                                onClick={() => setSelectedReceiptOrderId(order.id)}
                                className="p-1 text-brand-gray hover:text-main-gold rounded hover:bg-surface-container"
                                title="Imprimir Comprovante"
                              >
                                <span className="material-symbols-outlined text-sm">print</span>
                              </button>
                              {order.status === 'PRONTO' && (
                                <button
                                  onClick={() => setSelectedWhatsAppOrderId(order.id)}
                                  className="p-1 text-color-success hover:bg-surface-container rounded"
                                  title="Notificar via WhatsApp"
                                >
                                  <span className="material-symbols-outlined text-sm">chat</span>
                                </button>
                              )}
                              <button
                                onClick={() => setSelectedEditOrderId(order.id)}
                                className="p-1 text-brand-gray hover:text-main-gold rounded hover:bg-surface-container"
                                title="Editar Ordem de Serviço"
                              >
                                <span className="material-symbols-outlined text-sm">edit</span>
                              </button>
                              <button
                                onClick={() => setSelectedDeleteOrder({
                                  id: order.id,
                                  orderNumber: order.orderNumber,
                                  customerName: order.customer?.name,
                                  plate: order.vehicle?.plate,
                                  vehicleModel: `${order.vehicle?.brand} ${order.vehicle?.model}`,
                                  finalTotal: order.finalTotal,
                                })}
                                className="p-1 text-brand-gray hover:text-red-400 rounded hover:bg-surface-container"
                                title="Excluir O.S. Definitivamente"
                              >
                                <span className="material-symbols-outlined text-sm">delete_forever</span>
                              </button>
                            </div>

                            {/* Advance button */}
                            {next && (
                              <button
                                onClick={() => handleStatusChange(order.id, next)}
                                className="flex items-center gap-1 px-2.5 py-1 bg-surface-container-high hover:bg-main-gold hover:text-deep-black text-main-gold text-[10px] font-bold uppercase rounded transition border border-main-gold/30"
                              >
                                <span>Avançar</span>
                                <span className="material-symbols-outlined text-xs">arrow_forward</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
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
          onSent={fetchKanban}
        />
      )}

      {/* Modal de Exclusão Definitiva de O.S. */}
      <OrderDeleteModal
        isOpen={!!selectedDeleteOrder}
        order={selectedDeleteOrder}
        onClose={() => setSelectedDeleteOrder(null)}
        onDeleted={fetchKanban}
      />

      {/* Modal de Edição Completa de O.S. */}
      <OrderEditModal
        isOpen={!!selectedEditOrderId}
        orderId={selectedEditOrderId}
        onClose={() => setSelectedEditOrderId(null)}
        onUpdated={fetchKanban}
      />
    </div>
  );
};
