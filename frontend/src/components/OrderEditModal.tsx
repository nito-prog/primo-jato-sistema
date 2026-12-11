import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { Service, ServiceOrder } from '../types';
import { formatCurrency } from '../utils/currency';
import { CurrencyInput } from './CurrencyInput';

interface EditableOrderItem {
  serviceId: string;
  serviceName: string;
  customName?: string;
  quantity: number;
  originalPrice: number;
  adjustedPrice: number;
}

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
  const [catalogServices, setCatalogServices] = useState<Service[]>([]);
  const [items, setItems] = useState<EditableOrderItem[]>([]);
  const [status, setStatus] = useState<string>('AGUARDANDO');
  const [paymentStatus, setPaymentStatus] = useState<string>('PENDENTE');
  const [paymentMethod, setPaymentMethod] = useState<string>('PIX');
  const [boxNumber, setBoxNumber] = useState<number>(1);
  const [entryDate, setEntryDate] = useState<string>('');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [discountJustification, setDiscountJustification] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [customItemName, setCustomItemName] = useState<string>('');
  const [customItemPrice, setCustomItemPrice] = useState<number>(0);
  const [installmentsCount, setInstallmentsCount] = useState<number>(2);
  const [installmentIntervalDays, setInstallmentIntervalDays] = useState<number>(30);
  const [firstDueDate, setFirstDueDate] = useState<string>('');
  const [firstPaidNow, setFirstPaidNow] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && orderId) {
      loadOrder(orderId);
      apiRequest<Service[]>('/services')
        .then((s) => setCatalogServices(s || []))
        .catch(() => {});
    } else {
      setOrder(null);
      setItems([]);
      setError(null);
    }
  }, [isOpen, orderId]);

  const loadOrder = async (id: string) => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiRequest<ServiceOrder>(`/orders/${id}`, { forceRefresh: true });
      setOrder(data);
      setItems(
        (data.items || []).map((i) => ({
          serviceId: i.serviceId,
          serviceName: i.service?.name || 'Serviço',
          quantity: i.quantity || 1,
          originalPrice: i.originalPrice,
          adjustedPrice: i.adjustedPrice,
        }))
      );
      setStatus(data.status);
      setPaymentStatus(data.paymentStatus);
      setPaymentMethod(data.paymentMethod || 'PIX');
      setBoxNumber(data.boxNumber || 1);
      if (data.entryDate) {
        const d = new Date(data.entryDate);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        setEntryDate(iso);
        setFirstDueDate(iso);
      }
      const existingInst = (data as any).installments;
      if (Array.isArray(existingInst) && existingInst.length > 0) {
        setInstallmentsCount(existingInst.length);
      }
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

  const currentSubtotal = items.reduce(
    (sum, item) => sum + (Number(item.adjustedPrice) || 0) * (Number(item.quantity) || 1),
    0
  );
  const calculatedTotal = Math.max(0, currentSubtotal - (discountAmount || 0));

  const handleAddService = (serviceId: string) => {
    const srv = catalogServices.find((s) => s.id === serviceId);
    if (!srv) return;
    setItems((prev) => [
      ...prev,
      {
        serviceId: srv.id,
        serviceName: srv.name,
        quantity: 1,
        originalPrice: srv.defaultPrice,
        adjustedPrice: srv.defaultPrice,
      },
    ]);
  };

  const handleUpdateItemPrice = (idx: number, newPrice: number) => {
    setItems((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              adjustedPrice: newPrice,
              ...(item.serviceId.startsWith('custom-') ? { originalPrice: newPrice } : {}),
            }
          : item
      )
    );
  };

  const handleAddCustomItem = () => {
    const clean = customItemName.trim();
    if (clean.length < 2 || customItemPrice <= 0) return;
    setItems((prev) => [
      ...prev,
      {
        serviceId: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        serviceName: clean,
        customName: clean,
        quantity: 1,
        originalPrice: customItemPrice,
        adjustedPrice: customItemPrice,
      },
    ]);
    setCustomItemName('');
    setCustomItemPrice(0);
  };

  const handleUpdateItemQty = (idx: number, newQty: number) => {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, quantity: Math.max(1, newQty) } : item))
    );
  };

  const handleRemoveItem = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;

    if (items.length === 0) {
      setError('A ordem de serviço precisa ter ao menos um serviço.');
      return;
    }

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
          ...(paymentMethod === 'CREDIARIO'
            ? {
                installmentPlan: {
                  installmentsCount,
                  intervalDays: installmentIntervalDays,
                  firstDueDate: firstDueDate || entryDate || undefined,
                  firstPaidNow,
                  firstPaidMethod: 'PIX',
                },
              }
            : {}),
          boxNumber: Number(boxNumber),
          entryDate: entryDate || undefined,
          discountAmount: Number(discountAmount || 0),
          discountJustification: discountAmount > 0 && discountJustification?.trim() ? discountJustification.trim() : null,
          notes: notes?.trim() || null,
          items: items.map((item) => ({
            serviceId: item.serviceId,
            ...(item.customName ? { customName: item.customName } : {}),
            quantity: Number(item.quantity) || 1,
            originalPrice: Number(item.originalPrice) || 0,
            adjustedPrice: Number(item.adjustedPrice) || 0,
            discount: Math.max(0, (Number(item.originalPrice) || 0) - (Number(item.adjustedPrice) || 0)),
          })),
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-graphite-black border border-main-gold/50 rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="p-4 bg-surface-container-high border-b border-surface-container-highest flex justify-between items-center sticky top-0 z-10">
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-surface-container-low border border-surface-container-highest p-3 rounded-xl text-xs">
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
            </div>

            {/* Serviços e Valores (Editar valor e acrescentar serviços) */}
            <div className="bg-surface-container-low border border-surface-container-highest p-3.5 rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-main-gold uppercase tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-sm">local_car_wash</span>
                  <span>Serviços & Valores ({items.length})</span>
                </span>

                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) handleAddService(e.target.value);
                  }}
                  className="bg-surface-container border border-main-gold/40 rounded-lg px-2.5 py-1 text-[11px] text-main-gold font-semibold focus:border-main-gold outline-none"
                >
                  <option value="">+ Acrescentar Serviço...</option>
                  {catalogServices.map((srv) => (
                    <option key={srv.id} value={srv.id} className="bg-graphite-black text-brand-white">
                      {srv.name} ({formatCurrency(srv.defaultPrice)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Adicionar Serviço Personalizado Fora do Catálogo */}
              <div className="grid grid-cols-12 gap-2 items-center bg-surface-container p-2 rounded-lg border border-main-gold/30">
                <div className="col-span-12 sm:col-span-6">
                  <input
                    type="text"
                    value={customItemName}
                    onChange={(e) => setCustomItemName(e.target.value)}
                    placeholder="Serviço fora do catálogo (ex: Lavagem banco traseiro...)"
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2.5 py-1.5 text-xs text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
                <div className="col-span-7 sm:col-span-4">
                  <CurrencyInput
                    value={customItemPrice}
                    onChange={setCustomItemPrice}
                    prefix="R$"
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2 py-1.5 text-xs font-mono font-bold text-main-gold focus:border-main-gold outline-none"
                  />
                </div>
                <div className="col-span-5 sm:col-span-2">
                  <button
                    type="button"
                    onClick={handleAddCustomItem}
                    className="w-full py-1.5 px-2 rounded bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-[11px] uppercase"
                  >
                    + Somar
                  </button>
                </div>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {items.map((item, idx) => (
                  <div
                    key={`${item.serviceId}-${idx}`}
                    className="grid grid-cols-12 gap-2 items-center bg-surface-container-lowest border border-surface-container-highest p-2 rounded-lg text-xs"
                  >
                    <div className="col-span-12 sm:col-span-5">
                      <span className="font-medium text-brand-white block truncate" title={item.serviceName}>
                        {item.serviceName}
                      </span>
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) => handleUpdateItemQty(idx, parseInt(e.target.value) || 1)}
                        className="w-full bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-center font-mono text-brand-white focus:border-main-gold outline-none"
                        title="Quantidade"
                      />
                    </div>
                    <div className="col-span-6 sm:col-span-4">
                      <CurrencyInput
                        value={item.adjustedPrice}
                        onChange={(val) => handleUpdateItemPrice(idx, val)}
                        prefix="R$"
                        className="w-full bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-right font-mono font-bold text-main-gold focus:border-main-gold outline-none"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        disabled={items.length <= 1}
                        className="p-1 text-red-400 hover:bg-red-950/50 rounded disabled:opacity-30 transition"
                        title="Remover serviço"
                      >
                        <span className="material-symbols-outlined text-sm">delete</span>
                      </button>
                    </div>
                  </div>
                ))}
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
                  onChange={(e) => {
                    const val = e.target.value;
                    setPaymentMethod(val);
                    if (val === 'CREDIARIO' && paymentStatus === 'PAGO') {
                      setPaymentStatus('PENDENTE');
                    }
                  }}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:border-main-gold outline-none"
                >
                  <option value="PIX">PIX</option>
                  <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                  <option value="CARTAO_DEBITO">Cartão de Débito</option>
                  <option value="DINHEIRO">Dinheiro em Espécie</option>
                  <option value="CREDIARIO">Crediário da Casa (Parcelado)</option>
                  <option value="FATURADO">Faturado / Convênio</option>
                </select>
              </div>
            </div>

            {paymentMethod === 'CREDIARIO' && (
              <div className="p-3.5 rounded-xl bg-surface-container-low border border-main-gold/50 space-y-2.5 text-xs">
                <span className="font-bold uppercase text-main-gold text-[11px] block">
                  Crediário da Casa — Configurar Parcelas
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[10px] text-outline block mb-1">Dividir em</label>
                    <select
                      value={installmentsCount}
                      onChange={(e) => setInstallmentsCount(Number(e.target.value))}
                      className="w-full bg-surface-container border border-surface-container-highest rounded px-2.5 py-1.5 text-main-gold font-bold"
                    >
                      <option value={1}>À Vista (1x)</option>
                      {[2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map((n) => (
                        <option key={n} value={n}>
                          {n}x de {formatCurrency(calculatedTotal / n)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-outline block mb-1">Intervalo</label>
                    <select
                      value={installmentIntervalDays}
                      onChange={(e) => setInstallmentIntervalDays(Number(e.target.value))}
                      className="w-full bg-surface-container border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white"
                    >
                      <option value={30}>Mensal (30 dias)</option>
                      <option value={15}>Quinzenal (15 dias)</option>
                      <option value={7}>Semanal (7 dias)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-outline block mb-1">1º Vencimento</label>
                    <input
                      type="date"
                      value={firstDueDate}
                      onChange={(e) => setFirstDueDate(e.target.value)}
                      className="w-full bg-surface-container border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-[11px] text-brand-gray cursor-pointer">
                  <input
                    type="checkbox"
                    checked={firstPaidNow}
                    onChange={(e) => setFirstPaidNow(e.target.checked)}
                    className="rounded text-main-gold"
                  />
                  <span>Marcar 1ª parcela como já paga no ato</span>
                </label>
              </div>
            )}

            {/* Box, Data & Discount */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-brand-white mb-1">
                  Data da O.S.
                </label>
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-2.5 py-2 text-xs text-brand-white focus:border-main-gold outline-none"
                />
              </div>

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
