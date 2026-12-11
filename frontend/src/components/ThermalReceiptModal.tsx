import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { formatCurrency } from '../utils/currency';

function formatCnpj(cnpj?: string | null): string {
  if (!cnpj) return '57.981.514/0001-92';
  const clean = cnpj.replace(/\D/g, '');
  if (clean.length === 14) {
    return clean.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }
  return cnpj;
}

function formatPhone(phone?: string | null): string {
  if (!phone) return '(81) 99755-8716';
  const clean = phone.replace(/\D/g, '');
  if (clean.length === 11) {
    return clean.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  }
  if (clean.length === 10) {
    return clean.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
  }
  return phone;
}

interface ThermalReceiptModalProps {
  orderId: string;
  isOpen: boolean;
  onClose: () => void;
}

export const ThermalReceiptModal: React.FC<ThermalReceiptModalProps> = ({
  orderId,
  isOpen,
  onClose,
}) => {
  const [receiptData, setReceiptData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (isOpen && orderId) {
      setLoading(true);
      apiRequest(`/printing/receipt/${orderId}`)
        .then((data) => setReceiptData(data))
        .catch((err) => console.error(err))
        .finally(() => setLoading(false));
    }
  }, [isOpen, orderId]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
      <div className="bg-surface-container-high border border-main-gold/40 rounded-xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-surface-container-highest flex items-center justify-between bg-surface-container">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-main-gold">receipt_long</span>
            <h3 className="font-headline font-bold text-brand-white text-base">
              Comprovante Térmico (80mm) - Primo Jato
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-brand-gray hover:text-brand-white p-1 rounded hover:bg-surface-container-high"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Modal Body: Thermal Paper Container */}
        <div className="flex-1 overflow-y-auto p-6 flex justify-center bg-deep-black/60">
          {loading ? (
            <div className="flex items-center justify-center p-12 text-main-gold">
              <span className="material-symbols-outlined animate-spin text-3xl">sync</span>
            </div>
          ) : receiptData ? (
            <div
              id="thermal-receipt-area"
              className="w-[320px] bg-white text-black p-5 font-mono text-xs shadow-lg leading-relaxed select-text rounded-sm border border-neutral-300"
            >
              {/* Header */}
              <div className="text-center border-b border-dashed border-black pb-3 mb-3">
                <p className="font-bold text-sm tracking-wider uppercase">
                  {receiptData.header.companyName}
                </p>
                <p className="text-[10px] text-neutral-800 font-semibold">CNPJ: {formatCnpj(receiptData.header.cnpj)}</p>
                <p className="text-[10px] text-neutral-700 whitespace-pre-line">{receiptData.header.address}</p>
                <p className="text-[10px] text-neutral-700">telefone: {formatPhone(receiptData.header.phone)}</p>
              </div>

              {/* Order Info */}
              <div className="border-b border-dashed border-black pb-2 mb-2">
                <div className="flex justify-between font-bold">
                  <span>ORDEM: {receiptData.order.number}</span>
                  <span>BOX: {receiptData.order.boxNumber || '01'}</span>
                </div>
                <p className="text-[10px]">
                  DATA: {new Date(receiptData.order.date).toLocaleString('pt-BR')}
                </p>
                <p className="text-[10px]">ATENDENTE: {receiptData.order.employee}</p>
              </div>

              {/* Customer & Vehicle */}
              <div className="border-b border-dashed border-black pb-2 mb-2">
                <p className="font-semibold uppercase">CLIENTE: {receiptData.customer.name}</p>
                <p className="text-[10px]">TEL: {formatPhone(receiptData.customer.phone)}</p>
                <div className="flex justify-between font-bold mt-1 bg-neutral-100 px-1 py-0.5 border border-neutral-300">
                  <span>PLACA: {receiptData.vehicle.plate}</span>
                  <span>{receiptData.vehicle.model}</span>
                </div>
                <p className="text-[10px] text-neutral-600">Cor: {receiptData.vehicle.color}</p>
              </div>

              {/* Checklist & Detalhes do Veículo */}
              <div className="border-b border-dashed border-black pb-2 mb-2">
                <div className="flex justify-between items-center text-[10px] font-bold border-b border-neutral-300 pb-0.5 mb-1">
                  <span>CHECKLIST & DETALHES DO VEÍCULO</span>
                  <span>INSPEÇÃO</span>
                </div>
                <div className="bg-neutral-50 p-1.5 rounded border border-neutral-300 text-[10px] leading-snug">
                  {receiptData.checklist ? (
                    <p className="font-semibold text-neutral-900 whitespace-pre-wrap">
                      {receiptData.checklist}
                    </p>
                  ) : (
                    <p className="italic text-neutral-500">
                      Nenhuma avaria ou observação registrada na entrada.
                    </p>
                  )}
                </div>
              </div>

              {/* Items List */}
              <div className="border-b border-dashed border-black pb-2 mb-2">
                <p className="font-bold border-b border-black pb-1 mb-1 flex justify-between text-[11px]">
                  <span>SERVIÇO</span>
                  <span>VALOR</span>
                </p>
                {receiptData.items.map((item: any, idx: number) => (
                  <div key={idx} className="flex justify-between py-0.5 text-[11px]">
                    <span className="truncate max-w-[200px]">
                      {item.qty}x {item.name}
                    </span>
                    <span>{formatCurrency(item.total)}</span>
                  </div>
                ))}
              </div>

              {/* Totals */}
              <div className="border-b border-dashed border-black pb-2 mb-2 space-y-0.5 text-right text-[11px]">
                {receiptData.financial.discount > 0 && (
                  <>
                    <div className="flex justify-between text-neutral-600">
                      <span>Subtotal Bruto:</span>
                      <span>{formatCurrency(receiptData.financial.originalSubtotal)}</span>
                    </div>
                    <div className="flex justify-between text-neutral-600 font-bold">
                      <span>Desconto Aplicado:</span>
                      <span>- {formatCurrency(receiptData.financial.discount)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between font-bold text-sm border-t border-black pt-1">
                  <span>TOTAL A PAGAR:</span>
                  <span>{formatCurrency(receiptData.financial.total)}</span>
                </div>
                <div className="flex justify-between text-[10px] text-neutral-600 pt-0.5">
                  <span>Forma de Pagto:</span>
                  <span className="font-semibold uppercase">
                    {receiptData.financial.paymentMethod === 'CREDIARIO'
                      ? 'CREDIÁRIO DA CASA'
                      : receiptData.financial.paymentMethod}
                  </span>
                </div>
              </div>

              {/* Crediário da Casa Installments Block */}
              {Array.isArray(receiptData.financial.installments) &&
                receiptData.financial.installments.length > 0 && (
                  <div className="border-b border-dashed border-black pb-2 mb-2 text-[10px] space-y-1">
                    <p className="font-bold uppercase text-center bg-neutral-200 py-0.5">
                      CREDIÁRIO DA CASA ({receiptData.financial.installments.length}x)
                    </p>
                    {receiptData.financial.installments.map((inst: any) => (
                      <div key={inst.id} className="flex justify-between font-mono">
                        <span>
                          {inst.installmentNumber}/{inst.totalInstallments} •{' '}
                          {new Date(inst.dueDate).toLocaleDateString('pt-BR')}
                        </span>
                        <span className="font-bold">
                          {formatCurrency(Number(inst.amount || 0))}{' '}
                          {inst.status === 'PAGO' ? '[PAGO]' : '[A VENCER]'}
                        </span>
                      </div>
                    ))}
                    <div className="pt-4 mt-2 border-t border-dotted border-black text-center text-[9px]">
                      ________________________________________
                      <p className="mt-0.5 font-semibold">Assinatura: {receiptData.customer.name}</p>
                    </div>
                  </div>
                )}

              {/* Loyalty Block */}
              <div className="border border-black p-2 mb-3 bg-neutral-50 text-center">
                <p className="font-bold text-[10px] uppercase tracking-wider">
                  ★ PROGRAMA DE FIDELIDADE ★
                </p>
                <p className="text-xs font-bold my-1">
                  Progresso: {receiptData.loyalty.currentProgress} Lavagens
                </p>
                {receiptData.loyalty.rewardNotice ? (
                  <p className="text-[10px] font-bold text-neutral-900 bg-neutral-200 py-0.5">
                    {receiptData.loyalty.rewardNotice}
                  </p>
                ) : (
                  <p className="text-[9px] text-neutral-600">
                    A cada 10 lavagens em 60 dias, ganhe 1 simples grátis!
                  </p>
                )}
              </div>

              {/* Footer */}
              <div className="text-center text-[9px] text-neutral-600 space-y-1">
                <p className="font-semibold uppercase">{receiptData.footer.legalNote}</p>
                <p>{receiptData.footer.thankYouMessage}</p>
                <p className="text-[8px] pt-1">primo-jato-system • v1.0</p>
              </div>
            </div>
          ) : (
            <p className="text-brand-gray text-sm">Erro ao carregar dados do comprovante.</p>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-4 border-t border-surface-container-highest flex items-center justify-between bg-surface-container">
          <span className="text-xs text-brand-gray">Compatível com impressoras térmicas ESC/POS e USB/Rede 80mm</span>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-surface-container-high hover:bg-surface-container-highest text-brand-white text-xs font-semibold rounded"
            >
              Fechar
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-2 bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold rounded shadow-gold-glow uppercase tracking-wider"
            >
              <span className="material-symbols-outlined text-sm">print</span>
              <span>Imprimir (80mm)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
