import React from 'react';
import { BiReportData } from '../types';
import { formatCurrency } from '../utils/currency';
import { exportReportToExcel } from '../utils/reportExport';

interface ReportPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: BiReportData | null;
  dateLabel: string;
}

export const ReportPdfModal: React.FC<ReportPdfModalProps> = ({
  isOpen,
  onClose,
  data,
  dateLabel,
}) => {
  if (!isOpen || !data) return null;

  const now = new Date().toLocaleString('pt-BR');

  const paymentLabels: Record<string, string> = {
    PIX: 'Pix Instantâneo',
    CARTAO_CREDITO: 'Cartão de Crédito',
    CARTAO_DEBITO: 'Cartão de Débito',
    DINHEIRO: 'Dinheiro em Espécie',
    FATURADO: 'Boleto / Faturado',
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = () => {
    exportReportToExcel(data, dateLabel);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
      {/* Container do Modal */}
      <div className="bg-surface-container border border-surface-container-highest rounded-2xl max-w-4xl w-full flex flex-col max-h-[95vh] shadow-2xl overflow-hidden my-auto">
        {/* Barra Superior de Ações (não imprime) */}
        <div className="px-5 py-3.5 bg-surface-container-high border-b border-surface-container-highest flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-main-gold">description</span>
            <div>
              <h3 className="font-headline font-bold text-sm text-brand-white">
                Relatório Gerencial Oficial – Primo Jato
              </h3>
              <p className="text-[11px] text-brand-gray">
                Período: {dateLabel} • Visualização formatada em folha A4
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-main-gold/40 text-main-gold hover:bg-main-gold/10 text-xs font-semibold transition"
              title="Baixar planilha compatível com Microsoft Excel"
            >
              <span className="material-symbols-outlined text-sm">table_view</span>
              <span>Baixar Excel</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold transition shadow-gold-glow"
              title="Salvar como PDF ou Imprimir"
            >
              <span className="material-symbols-outlined text-sm">print</span>
              <span>Salvar PDF / Imprimir</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 text-brand-gray hover:text-brand-white rounded-lg hover:bg-surface-container transition"
            >
              <span className="material-symbols-outlined text-lg">close</span>
            </button>
          </div>
        </div>

        {/* Área de Visualização e Impressão (Folha A4 estilizada) */}
        <div className="overflow-y-auto p-4 sm:p-6 bg-deep-black/60 flex justify-center">
          <div
            id="printable-report"
            className="bg-white text-black w-full max-w-[800px] p-8 sm:p-10 rounded-lg shadow-xl font-sans text-xs leading-normal"
            style={{ minHeight: '1050px' }}
          >
            {/* Cabeçalho da Empresa */}
            <div className="border-b-2 border-black pb-4 mb-5 flex justify-between items-start">
              <div className="flex items-center gap-3.5">
                <img
                  src="/logo.png"
                  alt="Primo Jato Logo"
                  className="w-14 h-14 rounded-full object-cover border border-neutral-300 shrink-0"
                />
                <div>
                  <h1 className="text-xl font-black tracking-tight text-neutral-900">
                    PRIMO JATO – ESTÉTICA AUTOMOTIVA
                  </h1>
                  <p className="text-[11px] font-semibold text-neutral-700 mt-0.5">
                    Excelência e Cuidado de Alta Performance Automotiva
                  </p>
                  <div className="text-[10px] text-neutral-600 mt-1.5 space-y-0.5">
                    <p><strong>CNPJ:</strong> 57.981.514/0001-92 • <strong>Telefone:</strong> (81) 99755-8716</p>
                    <p><strong>Endereço:</strong> Rua Floriano Peixoto, 383 - Prazeres, Jaboatão dos Guararapes/PE</p>
                  </div>
                </div>
              </div>

              <div className="text-right border-l-2 border-neutral-200 pl-4">
                <span className="inline-block bg-neutral-900 text-amber-400 font-bold px-2 py-0.5 rounded text-[10px] uppercase tracking-wider">
                  Relatório de BI
                </span>
                <p className="text-[11px] font-bold text-neutral-900 mt-2">
                  Período: {dateLabel}
                </p>
                <p className="text-[10px] text-neutral-500 mt-0.5">
                  Emissão: {now}
                </p>
              </div>
            </div>

            {/* Quadro de Resumo de Indicadores (KPIs) */}
            <div className="mb-6">
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-300 pb-1 mb-2.5 flex items-center justify-between">
                <span>1. Resumo Executivo & Indicadores Financeiros</span>
                <span className="text-[10px] font-normal text-neutral-500">Valores em Reais (BRL)</span>
              </h2>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                <div className="border border-neutral-200 p-2 rounded bg-neutral-50 text-center">
                  <span className="text-[9px] uppercase font-bold text-neutral-500 block">Total O.S.</span>
                  <span className="text-base font-black text-neutral-900 block mt-0.5">{data.summary.totalOrders}</span>
                </div>
                <div className="border border-neutral-200 p-2 rounded bg-neutral-50 text-center">
                  <span className="text-[9px] uppercase font-bold text-neutral-500 block">Faturamento</span>
                  <span className="text-xs font-bold text-neutral-900 block mt-0.5">{formatCurrency(data.summary.grossRevenue)}</span>
                </div>
                <div className="border border-neutral-200 p-2 rounded bg-neutral-50 text-center">
                  <span className="text-[9px] uppercase font-bold text-amber-700 block">Descontos</span>
                  <span className="text-xs font-bold text-amber-800 block mt-0.5">- {formatCurrency(data.summary.totalDiscounts)}</span>
                </div>
                <div className="border border-amber-300 bg-amber-50/50 p-2 rounded text-center">
                  <span className="text-[9px] uppercase font-bold text-amber-900 block">Receita Líquida</span>
                  <span className="text-xs font-black text-amber-950 block mt-0.5">{formatCurrency(data.summary.netRevenue)}</span>
                </div>
                <div className="border border-emerald-300 bg-emerald-50/50 p-2 rounded text-center">
                  <span className="text-[9px] uppercase font-bold text-emerald-800 block">Total Recebido</span>
                  <span className="text-xs font-bold text-emerald-900 block mt-0.5">{formatCurrency(data.summary.paidRevenue)}</span>
                </div>
                <div className="border border-neutral-200 p-2 rounded bg-neutral-50 text-center">
                  <span className="text-[9px] uppercase font-bold text-neutral-500 block">Ticket Médio</span>
                  <span className="text-xs font-bold text-neutral-900 block mt-0.5">{formatCurrency(data.summary.ticketMedio)}</span>
                </div>
              </div>
            </div>

            {/* Duas Colunas: Serviços Mais Rentáveis + Formas de Pagamento */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-6">
              {/* Ranking de Serviços */}
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-300 pb-1 mb-2">
                  2. Serviços Mais Rentáveis
                </h2>
                <table className="w-full text-left text-[11px] border border-neutral-200">
                  <thead className="bg-neutral-100 border-b border-neutral-200 text-neutral-700 font-bold">
                    <tr>
                      <th className="p-1.5">Serviço</th>
                      <th className="p-1.5 text-center">Qtd.</th>
                      <th className="p-1.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {data.topServices.length > 0 ? (
                      data.topServices.map((svc, idx) => (
                        <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-neutral-50/50'}>
                          <td className="p-1.5 font-medium">{svc.name}</td>
                          <td className="p-1.5 text-center">{svc.count}</td>
                          <td className="p-1.5 text-right font-bold text-neutral-900">{formatCurrency(svc.revenue)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={3} className="p-3 text-center text-neutral-400 italic">Sem serviços no período</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Formas de Pagamento */}
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-300 pb-1 mb-2">
                  3. Distribuição por Meio de Pagamento
                </h2>
                <table className="w-full text-left text-[11px] border border-neutral-200">
                  <thead className="bg-neutral-100 border-b border-neutral-200 text-neutral-700 font-bold">
                    <tr>
                      <th className="p-1.5">Forma</th>
                      <th className="p-1.5 text-right">Faturado</th>
                      <th className="p-1.5 text-right">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {Object.entries(data.paymentMethods).map(([method, amount], idx) => {
                      const pct = data.summary.netRevenue > 0 ? ((amount / data.summary.netRevenue) * 100).toFixed(1) : '0.0';
                      return (
                        <tr key={method} className={idx % 2 === 0 ? 'bg-white' : 'bg-neutral-50/50'}>
                          <td className="p-1.5">{paymentLabels[method] || method}</td>
                          <td className="p-1.5 text-right font-bold text-neutral-900">{formatCurrency(amount)}</td>
                          <td className="p-1.5 text-right text-neutral-600">{pct}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tabela de Ordens Realizadas */}
            <div className="mb-6">
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-300 pb-1 mb-2 flex justify-between items-center">
                <span>4. Detalhamento de Ordens de Serviço Realizadas ({data.orders?.length || 0})</span>
              </h2>

              <table className="w-full text-left text-[10px] border border-neutral-200">
                <thead className="bg-neutral-100 border-b border-neutral-200 text-neutral-700 font-bold uppercase text-[9px]">
                  <tr>
                    <th className="p-1.5">O.S.</th>
                    <th className="p-1.5">Data</th>
                    <th className="p-1.5">Cliente</th>
                    <th className="p-1.5">Veículo / Placa</th>
                    <th className="p-1.5">Serviços</th>
                    <th className="p-1.5 text-right">Valor Total</th>
                    <th className="p-1.5 text-center">Pagto</th>
                    <th className="p-1.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {data.orders && data.orders.length > 0 ? (
                    data.orders.map((o, idx) => (
                      <tr key={o.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-neutral-50/50'}>
                        <td className="p-1.5 font-bold font-mono text-neutral-900">{o.orderNumber}</td>
                        <td className="p-1.5 whitespace-nowrap">{new Date(o.entryDate).toLocaleDateString('pt-BR')}</td>
                        <td className="p-1.5 font-medium truncate max-w-[120px]">{o.customerName}</td>
                        <td className="p-1.5 font-mono">
                          <span className="font-bold">{o.plate}</span>
                          <span className="text-neutral-500 block text-[9px]">{o.vehicleModel}</span>
                        </td>
                        <td className="p-1.5 truncate max-w-[150px]">{o.services}</td>
                        <td className="p-1.5 text-right font-bold font-mono text-neutral-900">{formatCurrency(o.finalTotal)}</td>
                        <td className="p-1.5 text-center">
                          <span className={`px-1 py-0.5 rounded text-[8px] font-bold uppercase ${o.paymentStatus === 'PAGO' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                            {o.paymentStatus === 'PAGO' ? 'Pago' : 'Pend.'}
                          </span>
                        </td>
                        <td className="p-1.5 text-center uppercase text-[9px] text-neutral-600">{o.status}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} className="p-4 text-center text-neutral-400 italic">
                        Nenhuma ordem de serviço registrada no período selecionado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Rodapé do Relatório */}
            <div className="border-t border-neutral-300 pt-3 mt-6 flex justify-between items-center text-[9px] text-neutral-500">
              <p>Documento de conferência e análise de gestão interna • Primo Jato Estética Automotiva</p>
              <p>Página 1 de 1</p>
            </div>
          </div>
        </div>
      </div>

      {/* Regras CSS de Impressão A4 */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .no-print {
            display: none !important;
          }
          #printable-report, #printable-report * {
            visibility: visible;
          }
          #printable-report {
            position: absolute;
            left: 0;
            top: 0;
            width: 100% !important;
            max-width: 100% !important;
            padding: 10mm !important;
            margin: 0 !important;
            box-shadow: none !important;
            border-radius: 0 !important;
          }
          @page {
            size: A4 portrait;
            margin: 8mm;
          }
        }
      `}</style>
    </div>
  );
};
