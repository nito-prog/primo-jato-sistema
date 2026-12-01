import React, { useState } from 'react';
import { apiRequest } from '../services/api';
import { formatCurrency } from '../utils/currency';

export interface OrderDeleteModalProps {
  order: {
    id: string;
    orderNumber: string;
    customerName?: string;
    plate?: string;
    vehicleModel?: string;
    finalTotal?: number;
  } | null;
  isOpen: boolean;
  onClose: () => void;
  onDeleted: (message?: string) => void;
}

export const OrderDeleteModal: React.FC<OrderDeleteModalProps> = ({
  order,
  isOpen,
  onClose,
  onDeleted,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !order) return null;

  const handleConfirmDelete = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await apiRequest<{ success: boolean; message: string }>(
        `/orders/${order.id}`,
        { method: 'DELETE' }
      );

      onDeleted(
        response.message ||
          `Ordem de serviço ${order.orderNumber} excluída permanentemente com sucesso.`
      );
      onClose();
    } catch (err: any) {
      console.error('Erro ao excluir ordem:', err);
      setError(err.message || 'Erro ao excluir ordem de serviço.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-graphite-black border border-red-500/50 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl space-y-0">
        {/* Header */}
        <div className="p-4 bg-red-950/30 border-b border-red-900/40 flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400">
              <span className="material-symbols-outlined text-lg">delete_forever</span>
            </div>
            <div>
              <h3 className="font-headline font-bold text-sm text-brand-white">
                Excluir Ordem de Serviço
              </h3>
              <p className="text-[10px] text-red-400 font-medium">
                Remoção definitiva do sistema e do banco de dados
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="text-brand-gray hover:text-brand-white p-1 rounded-lg hover:bg-surface-container transition"
          >
            <span className="material-symbols-outlined text-base">close</span>
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          {/* Danger Alert Box */}
          <div className="p-3.5 bg-red-950/50 border border-red-600/40 rounded-xl space-y-1.5">
            <div className="flex items-center gap-2 text-red-400 font-bold text-xs">
              <span className="material-symbols-outlined text-base">warning</span>
              <span>ATENÇÃO: AÇÃO PERMANENTE E IRREVERSÍVEL</span>
            </div>
            <p className="text-[11px] text-brand-gray leading-relaxed">
              Você está prestes a excluir permanentemente a ordem de serviço{' '}
              <strong className="text-brand-white font-mono">{order.orderNumber}</strong>.
              Ela será <strong className="text-red-300">completamente apagada do banco de dados PostgreSQL</strong>{' '}
              e sairá de todos os relatórios de BI, Kanban, fluxo financeiro de receitas, mensagens e histórico.
            </p>
          </div>

          {/* Order Details Card */}
          <div className="bg-surface-container-low border border-surface-container-highest p-3.5 rounded-xl space-y-2 text-xs">
            <div className="flex justify-between items-center border-b border-surface-container-highest/60 pb-2">
              <span className="text-outline">Número da O.S.:</span>
              <span className="font-mono font-bold text-main-gold text-sm">{order.orderNumber}</span>
            </div>
            {order.customerName && (
              <div className="flex justify-between items-center border-b border-surface-container-highest/60 pb-2">
                <span className="text-outline">Cliente:</span>
                <span className="font-medium text-brand-white">{order.customerName}</span>
              </div>
            )}
            {order.plate && (
              <div className="flex justify-between items-center border-b border-surface-container-highest/60 pb-2">
                <span className="text-outline">Veículo:</span>
                <span className="font-mono font-semibold text-brand-white">
                  {order.plate} {order.vehicleModel ? `(${order.vehicleModel})` : ''}
                </span>
              </div>
            )}
            {order.finalTotal !== undefined && (
              <div className="flex justify-between items-center pt-1">
                <span className="text-outline">Valor Total:</span>
                <span className="font-mono font-bold text-brand-white">
                  {formatCurrency(order.finalTotal)}
                </span>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 bg-red-950/70 border border-red-500 rounded-lg text-red-300 text-xs flex items-center gap-2">
              <span className="material-symbols-outlined text-sm">error</span>
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-surface-container-lowest border-t border-surface-container-highest flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 bg-surface-container hover:bg-surface-container-high text-brand-gray hover:text-brand-white text-xs font-semibold rounded-lg border border-surface-container-highest transition"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirmDelete}
            disabled={loading}
            className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider rounded-lg shadow-lg flex items-center gap-1.5 transition"
          >
            {loading ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Excluindo...</span>
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-sm">delete_forever</span>
                <span>Excluir de Todo o Sistema</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
