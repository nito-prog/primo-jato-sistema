import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { ServiceOrder } from '../types';
import { formatCurrency } from '../utils/currency';

export interface OrderEditModalProps {
  orderId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: (message?: string) => void;
}

export const OrderEditModal: React.FC<OrderEditModalProps> = ({
  orderId,
  isOpen,
  onClose,
  onUpdated,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [order, setOrder] = useState<ServiceOrder | null>(null);
  const [status, setStatus] = useState<string>('AGUARDANDO');
  const [paymentStatus, setPaymentStatus] = useState<string>('PENDENTE');
  const [paymentMethod, setPaymentMethod] = useState<string>('PIX');
  const [boxNumber, setBoxNumber] = useState<number>(1);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [discountJustification, setDiscountJustification] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    if (isOpen && orderId) {
      loadOrder(orderId);
    } else {
      setOrder(null);
      setError(null);
    }
  }, [isOpen, orderId]);

  const loadOrder = async (id: string) => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiRequest<ServiceOrder>(`/orders/${id}`);
      setOrder(data);
      setStatus(data.status);
      setPaymentStatus(data.paymentStatus);
      setPaymentMethod(data.paymentMethod || 'PIX');
      setBoxNumber(data.boxNumber || 1);
      setDiscountAmount(data.discountAmount || 0);
      setDiscountJustification(data.discountJustification || '');
      setNotes(data.notes || '');
    } catch (err: any) {
      console.error('Erro ao carregar O.S. para edição:', err);
      setError(err.message || 'Erro ao carregar detalhes da ordem de serviço.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !orderId) return null;

  const currentSubtotal = order?.adjustedPrice || 0;
  const calculatedTotal = Math.max(0, currentSubtotal - (discountAmount || 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;

    if (discountAmount > 0 && (!discountJustification || discountJustification.trim().length < 3)) {
      setError('Informe uma justificativa para a aplicação do desconto (mínimo 3 caracteres).');
      return;
    }

    try {
      setSaving(true);
      setError(null);

      await apiRequest(`/orders/${order.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status,
          paymentStatus,
          paymentMethod: paymentMethod || null,
          boxNumber: Number(boxNumber),
          discountAmount: Number(discountAmount || 0),
          discountJustification: discountAmount > 0 && discountJustification?.trim() ? discountJustification.trim() : null,
          notes: notes?.trim() || null,
        }),
      });

      onUpdated(`Ordem ${order.orderNumber} atualizada com sucesso!`);
      onClose();
    } catch (err: any) {
      console.error('Erro ao salvar alterações da O.S.:', err);
      setError(err.message || 'Erro ao salvar alterações da ordem de serviço.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="bg-graphite-black border border-main-gold/50 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl my-8">
        {/* Header */}
        <div className="p-4 bg-surface-container-high border-b border-surface-container-highest flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-main-gold/20 border border-main-gold/40 flex items-center justify-center text-main-gold">
              <span className="material-symbols-outlined text-lg">edit_document</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-headline font-bold text-sm text-brand-white">
                  Editar Ordem de Serviço
                </h3>
                {order && (
                  <span className="px-2 py-0.5 rounded bg-surface-container-lowest text-main-gold font-mono text-xs font-bold border border-main-gold/30">
                    {order.orderNumber}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-brand-gray">
                Atualização de status, faturamento, box, descontos e observações
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={saving}
            className="text-brand-gray hover:text-brand-white p-1 rounded-lg hover:bg-surface-container transition"
          >
            <span className="material-symbols-outlined text-base">close</span>
          </button>
        </div>

        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center gap-3">
            <span className="w-8 h-8 border-2 border-main-gold/30 border-t-main-gold rounded-full animate-spin" />
            <span className="text-xs text-brand-gray">Carregando dados da O.S....</span>
          </div>
        ) : order ? (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {/* Info Summary Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-surface-container-low border border-surface-container-highest p-3 rounded-xl text-xs">
              <div>
                <span className="text-outline block text-[10px] uppercase font-semibold">Cliente</span>
                <span className="font-medium text-brand-white truncate block">
                  {order.customer?.name}
                </span>
                <span className="text-[10px] text-brand-gray">{order.customer?.phone}</span>
              </div>
              <div>
                <span className="text-outline block text-[10px] uppercase font-semibold">Veículo</span>
                <span className="font-mono font-bold text-main-gold block">{order.vehicle?.plate}</span>
                <span className="text-[10px] text-brand-gray truncate block">
                  {order.vehicle?.brand} {order.vehicle?.model}
                </span>
              </div>
              <div>
                <span className="text-outline block text-[10px] uppercase font-semibold">Serviços ({order.items?.length || 0})</span>
                <span className="text-[10px] text-brand-gray line-clamp-2">
                  {order.items?.map((i) => i.service?.name).join(', ') || 'Nenhum'}
                </span>
              </div>
            </div>

            {/* Status & Box Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-brand-white mb-1">
                  Status da O.S. <span className="text-main-gold">*</span>
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:border-main-gold outline-none"
                >
                  <option value="AGUARDANDO">Aguardando (Fila)</option>
                  <option value="EM_AVALIACAO">Em Avaliação</option>
                  <option value="EM_LAVAGEM">Em Lavagem</option>
                  <option value="EM_DETALHAMENTO">Em Detalhamento</option>
                  <option value="PRONTO">Pronto (Retirada)</option>
                  <option value="ENTREGUE">Entregue</option>
                  <option value="CANCELADO">Cancelado</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-brand-white mb-1">
                  Status do Pagamento <span className="text-main-gold">*</span>
                </label>
                <select
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:border-main-gold outline-none"
                >
                  <option value="PENDENTE">Pendente</option>
                  <option value="PAGO">Pago</option>
                  <option value="PARCIAL">Parcial</option>
                  <option value="CANCELADO">Cancelado</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-brand-white mb-1">
                  Forma de Pagamento
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:border-main-gold outline-none"
                >
                  <option value="PIX">PIX</option>
                  <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                  <option value="CARTAO_DEBITO">Cartão de Débito</option>
                  <option value="DINHEIRO">Dinheiro em Espécie</option>
                  <option value="FATURADO">Faturado / Convênio</option>
                </select>
              </div>
            </div>

            {/* Box & Discount */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-brand-white mb-1">
                  Box de Atendimento
                </label>
                <select
                  value={boxNumber}
                  onChange={(e) => setBoxNumber(Number(e.target.value))}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:border-main-gold outline-none"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      Box {n}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-brand-white mb-1">
                  Desconto (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white font-mono focus:border-main-gold outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-brand-white mb-1">
                  Valor Final Recalculado
                </label>
                <div className="w-full bg-surface-container-lowest border border-main-gold/30 rounded-lg px-3 py-2 text-xs text-main-gold font-mono font-bold flex items-center justify-between">
                  <span>Total:</span>
                  <span>{formatCurrency(calculatedTotal)}</span>
                </div>
              </div>
            </div>

            {/* Discount justification if applicable */}
            {discountAmount > 0 && (
              <div>
                <label className="block text-xs font-semibold text-brand-white mb-1">
                  Justificativa do Desconto <span className="text-main-gold">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Parceria, cortesia concedida pelo gerente, etc."
                  value={discountJustification}
                  onChange={(e) => setDiscountJustification(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:border-main-gold outline-none"
                />
              </div>
            )}

            {/* Notes */}
            <div>
              <label className="block text-xs font-semibold text-brand-white mb-1">
                Observações da O.S.
              </label>
              <textarea
                rows={2}
                placeholder="Observações internas sobre o atendimento, itens específicos do veículo..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:border-main-gold outline-none"
              />
            </div>

            {error && (
              <div className="p-3 bg-red-950/70 border border-red-500 rounded-lg text-red-300 text-xs flex items-center gap-2">
                <span className="material-symbols-outlined text-sm">error</span>
                <span>{error}</span>
              </div>
            )}

            {/* Footer Actions */}
            <div className="pt-2 border-t border-surface-container-highest flex justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-4 py-2 bg-surface-container hover:bg-surface-container-high text-brand-gray hover:text-brand-white text-xs font-semibold rounded-lg border border-surface-container-highest transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-main-gold hover:bg-bright-gold disabled:opacity-50 text-deep-black text-xs font-bold uppercase tracking-wider rounded-lg shadow-gold-glow flex items-center gap-1.5 transition"
              >
                {saving ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-deep-black/30 border-t-deep-black rounded-full animate-spin" />
                    <span>Salvando...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-sm">save</span>
                    <span>Salvar Alterações</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
};
