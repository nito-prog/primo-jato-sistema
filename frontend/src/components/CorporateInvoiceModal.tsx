import React from 'react';
import { CorporateCustomerSummary } from '../types';
import { formatCurrency } from '../utils/currency';

interface CorporateInvoiceModalProps {
  company: CorporateCustomerSummary | null;
  isOpen: boolean;
  onClose: () => void;
  onlyPending?: boolean;
}

export const CorporateInvoiceModal: React.FC<CorporateInvoiceModalProps> = ({
  company,
  isOpen,
  onClose,
  onlyPending = true,
}) => {
  if (!isOpen || !company) return null;

  const ordersToShow = company.contract?.isMonthlyFixed
    ? []
    : onlyPending
      ? company.orders.filter((o) => o.paymentStatus === 'PENDENTE' || o.paymentStatus === 'PARCIAL')
      : company.orders;

  const ordersTotal = company.contract?.isMonthlyFixed
    ? 0
    : ordersToShow.reduce((sum, o) => sum + o.finalTotal, 0);
  const monthlyFeeToAdd =
    company.contract?.isMonthlyFixed && company.monthlyInvoice
      ? !onlyPending || company.monthlyInvoice.status !== 'PAGO'
        ? company.monthlyInvoice.amount
        : 0
      : 0;
  const totalAmount = ordersTotal + monthlyFeeToAdd;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto print-modal-reset">
      <div className="bg-graphite-black border border-main-gold/50 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl my-8 print-modal-reset">
        {/* Modal Toolbar (no-print) */}
        <div className="no-print p-4 bg-surface-container-high border-b border-surface-container-highest flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-main-gold">receipt_long</span>
            <div>
              <h3 className="font-headline font-bold text-sm text-brand-white">
                Fatura / Extrato Corporativo — {company.name}
              </h3>
              <p className="text-[10px] text-brand-gray">
                Documento pronto para impressão ou salvamento em PDF para envio ao financeiro
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold uppercase tracking-wider rounded-lg shadow-gold-glow flex items-center gap-1.5 transition"
            >
              <span className="material-symbols-outlined text-sm">print</span>
              <span>Imprimir / Salvar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-brand-gray hover:text-brand-white rounded-lg hover:bg-surface-container transition"
            >
              <span className="material-symbols-outlined text-base">close</span>
            </button>
          </div>
        </div>

        {/* Printable A4 Area */}
        <div className="p-6 bg-neutral-900/60 overflow-y-auto max-h-[75vh] print-modal-reset">
          <div
            id="printable-report"
            className="bg-white text-black p-8 rounded-lg shadow-lg max-w-3xl mx-auto space-y-6 font-sans text-xs"
          >
            {/* Header */}
            <div className="flex justify-between items-start border-b-2 border-amber-500 pb-4">
              <div>
                <h1 className="text-xl font-black tracking-tight text-neutral-900 uppercase">
                  PRIMO JATO — ESTÉTICA AUTOMOTIVA
                </h1>
                <p className="text-[11px] text-neutral-600 font-medium mt-0.5">
                  Extrato de Serviços Prestados / Faturamento Corporativo
                </p>
              </div>
              <div className="text-right">
                <span className="inline-block px-2.5 py-1 bg-amber-100 text-amber-900 font-bold rounded text-[10px] uppercase border border-amber-300">
                  {onlyPending ? 'Fatura em Aberto' : 'Extrato Completo'}
                </span>
                <p className="text-[10px] text-neutral-500 mt-1">
                  Emitido em: {new Date().toLocaleDateString('pt-BR')} às{' '}
                  {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>

            {/* Company Info */}
            <div className="grid grid-cols-2 gap-4 bg-neutral-50 border border-neutral-200 p-4 rounded-lg">
              <div className="space-y-1">
                <p className="text-[10px] font-bold uppercase text-neutral-500">Dados da Empresa / Cliente</p>
                <p className="font-bold text-sm text-neutral-900">{company.name}</p>
                <p className="text-neutral-700">
                  <strong>Código:</strong> {company.code}
                  {company.document ? ` • CNPJ/CPF: ${company.document}` : ''}
                </p>
                {company.address && (
                  <p className="text-neutral-600">
                    <strong>Endereço:</strong> {company.address}
                  </p>
                )}
              </div>
              <div className="space-y-1 text-right">
                <p className="text-[10px] font-bold uppercase text-neutral-500">Contato Financeiro</p>
                <p className="text-neutral-700">
                  <strong>Telefone:</strong> {company.phone}
                </p>
                {company.email && (
                  <p className="text-neutral-700">
                    <strong>E-mail:</strong> {company.email}
                  </p>
                )}
                <p className="text-neutral-700">
                  <strong>{company.contract?.isMonthlyFixed ? 'Carros Lavados:' : 'Qtd. de Ordens:'}</strong>{' '}
                  {company.contract?.isMonthlyFixed
                    ? `${company.washLogs?.length || 0} lavagem(ns)`
                    : `${ordersToShow.length} registro(s)`}
                </p>
              </div>
            </div>

            {/* Monthly Fixed Contract Box */}
            {company.contract?.isMonthlyFixed && company.monthlyInvoice && (
              <div className="bg-amber-50 border border-amber-300 rounded-lg p-3.5 flex justify-between items-center">
                <div>
                  <p className="text-[10px] font-bold uppercase text-amber-800">
                    Contrato Valor Único Mensal — Competência{' '}
                    {String(company.monthlyInvoice.month).padStart(2, '0')}/
                    {company.monthlyInvoice.year}
                  </p>
                  <p className="text-[11px] text-neutral-700 mt-0.5">
                    Mensalidade fixa acordada (independente da quantidade de lavagens). Status:{' '}
                    <strong>
                      {company.monthlyInvoice.status === 'PAGO' ? 'QUITADA' : 'EM ABERTO'}
                    </strong>
                  </p>
                </div>
                <span className="font-mono font-black text-base text-neutral-900">
                  {formatCurrency(company.monthlyInvoice.amount)}
                </span>
              </div>
            )}

            {/* Washed Vehicles Log Table */}
            {company.washLogs && company.washLogs.length > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase text-neutral-600 mb-1.5">
                  Relação de Carros Lavados Registrados ({company.washLogs.length})
                </p>
                <table className="w-full text-left border-collapse border border-neutral-200">
                  <thead>
                    <tr className="bg-neutral-100 border-b border-neutral-300 text-[10px] uppercase text-neutral-600">
                      <th className="p-2">Data</th>
                      <th className="p-2">Modelo do Carro</th>
                      <th className="p-2">Placa</th>
                      <th className="p-2">Serviço / Observação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {company.washLogs.map((w) => (
                      <tr key={w.id} className="text-[11px]">
                        <td className="p-2 text-neutral-600 whitespace-nowrap">
                          {new Date(w.washDate).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="p-2 font-semibold text-neutral-900">{w.vehicleModel}</td>
                        <td className="p-2 font-mono font-bold text-neutral-900">
                          {w.vehiclePlate}
                        </td>
                        <td className="p-2 text-neutral-700">
                          {w.serviceDescription || 'Lavagem'}
                          {w.notes ? ` • ${w.notes}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Orders Table */}
            {(ordersToShow.length > 0 || !company.contract?.isMonthlyFixed) && (
              <div>
                <p className="text-[10px] font-bold uppercase text-neutral-600 mb-1.5">
                  Ordens de Serviço Faturadas
                </p>
                <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b-2 border-neutral-300 text-[10px] uppercase text-neutral-600">
                    <th className="py-2 pr-2">O.S.</th>
                    <th className="py-2 pr-2">Data</th>
                    <th className="py-2 pr-2">Placa / Veículo</th>
                    <th className="py-2 pr-2">Serviços Realizados</th>
                    <th className="py-2 pr-2 text-center">Situação</th>
                    <th className="py-2 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {ordersToShow.length > 0 ? (
                    ordersToShow.map((order) => (
                      <tr key={order.id} className="text-[11px]">
                        <td className="py-2.5 pr-2 font-mono font-bold text-neutral-900">
                          {order.orderNumber}
                        </td>
                        <td className="py-2.5 pr-2 text-neutral-600 whitespace-nowrap">
                          {new Date(order.entryDate).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="py-2.5 pr-2">
                          <span className="font-mono font-bold text-neutral-900 block">
                            {order.vehicle?.plate}
                          </span>
                          <span className="text-[10px] text-neutral-500">
                            {order.vehicle?.brand} {order.vehicle?.model}
                          </span>
                        </td>
                        <td className="py-2.5 pr-2 text-neutral-700">
                          {order.items?.map((i) => `${i.quantity}x ${i.service?.name}`).join(', ')}
                        </td>
                        <td className="py-2.5 pr-2 text-center">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                              order.paymentStatus === 'PAGO'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {order.paymentStatus === 'PAGO' ? 'Pago' : 'Em Aberto'}
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-mono font-bold text-neutral-900 whitespace-nowrap">
                          {formatCurrency(order.finalTotal)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-neutral-500 italic">
                        Nenhuma ordem de serviço encontrada para este extrato.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              </div>
            )}

            {/* Totals Footer */}
            <div className="border-t-2 border-neutral-800 pt-4 flex justify-between items-center">
              <div className="text-[10px] text-neutral-500 max-w-md">
                {company.notes && (
                  <p>
                    <strong>Observações do Convênio:</strong> {company.notes}
                  </p>
                )}
                <p className="mt-1">
                  Favor confirmar o pagamento enviando o comprovante para o nosso atendimento.
                </p>
              </div>
              <div className="text-right bg-amber-50 border border-amber-300 px-5 py-3 rounded-lg">
                <span className="text-[10px] font-bold uppercase text-neutral-600 block">
                  {onlyPending ? 'Total a Pagar' : 'Total do Extrato'}
                </span>
                <span className="text-xl font-black font-mono text-neutral-900">
                  {formatCurrency(totalAmount)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
