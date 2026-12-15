import React from 'react';
import { BreakEvenHistoryResponse, BreakEvenOverviewResponse } from '../types';
import { formatCurrency } from '../utils/currency';
import { exportBreakEvenToExcel } from '../utils/reportExport';

interface BreakEvenPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  history: BreakEvenHistoryResponse | null;
  overview: BreakEvenOverviewResponse | null;
}

export const BreakEvenPdfModal: React.FC<BreakEvenPdfModalProps> = ({
  isOpen,
  onClose,
  history,
  overview,
}) => {
  if (!isOpen || !history) return null;

  const safeTotals = history.totals || {
    periodsCount: 0,
    periodsMetGoal: 0,
    totalFaturado: 0,
    totalPago: 0,
    totalPendente: 0,
    totalMetaAcumulada: 0,
    faltaAcumulada: 0,
    excedenteAcumulado: 0,
    saldoLiquido: 0,
    percentualAtingido: 0,
  };
  const safeRows = Array.isArray(history.rows) ? history.rows : [];

  const now = new Date().toLocaleString('pt-BR');

  const granularityTitles: Record<string, string> = {
    DAYS: 'Relatório por Dias Anteriores (Meta Diária)',
    WEEKS: 'Relatório por Semanas Anteriores – Seg a Dom (Meta Semanal)',
    MONTHS: 'Relatório por Meses Anteriores (Meta Mensal)',
    YEARS: 'Relatório por Anos Anteriores (Meta Anual)',
  };

  const granularityBadge: Record<string, string> = {
    DAYS: 'Histórico Diário',
    WEEKS: 'Histórico Semanal',
    MONTHS: 'Histórico Mensal',
    YEARS: 'Histórico Anual',
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = () => {
    exportBreakEvenToExcel(history, overview);
  };

  const activeCosts = overview?.fixedCosts?.filter((c) => c.active) || [];
  const activePayroll = overview?.payrollMembers?.filter((m) => m.active) || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm overflow-y-auto print-modal-reset">
      <div className="bg-surface-container border border-surface-container-highest rounded-2xl max-w-5xl w-full flex flex-col max-h-[95vh] shadow-2xl overflow-hidden my-auto print-modal-reset">
        {/* Barra Superior de Ações (Oculta na Impressão) */}
        <div className="px-5 py-3.5 bg-surface-container-high border-b border-surface-container-highest flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-main-gold">monitoring</span>
            <div>
              <h3 className="font-headline font-bold text-sm text-brand-white">
                {granularityTitles[history.granularity] || 'Relatório de Ponto de Equilíbrio'}
              </h3>
              <p className="text-[11px] text-brand-gray">
                Recorte: {history.periodTitle} • Folha A4 pronta para impressão ou salvar como PDF
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/50 text-emerald-400 hover:bg-emerald-500/10 text-xs font-semibold transition"
              title="Baixar planilha formatada em Excel (.xls)"
            >
              <span className="material-symbols-outlined text-sm">table_view</span>
              <span>Exportar Excel</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-main-gold hover:bg-bright-gold text-graphite-black text-xs font-bold transition shadow"
              title="Imprimir ou Salvar como PDF"
            >
              <span className="material-symbols-outlined text-sm">picture_as_pdf</span>
              <span>Imprimir / Salvar PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-brand-gray hover:text-brand-white hover:bg-surface-container transition"
              title="Fechar visualização"
            >
              <span className="material-symbols-outlined text-base">close</span>
            </button>
          </div>
        </div>

        {/* Folha A4 Estilizada para Impressão Multi-Página */}
        <div className="overflow-y-auto p-4 sm:p-6 bg-deep-black/60 block print-modal-reset">
          <div
            id="printable-report"
            className="bg-white text-black w-full max-w-[860px] mx-auto p-7 sm:p-9 rounded-lg shadow-xl font-sans text-xs leading-normal"
          >
            {/* Cabeçalho Oficial da Empresa */}
            <div className="border-b-2 border-black pb-4 mb-5 flex justify-between items-start gap-4">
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
                    Relatório Gerencial de Ponto de Equilíbrio (Break-Even) & Metas
                  </p>
                  <div className="text-[10px] text-neutral-600 mt-1 space-y-0.5">
                    <p>
                      <strong>CNPJ:</strong> 57.981.514/0001-92 • <strong>Telefone:</strong> (81) 99755-8716
                    </p>
                    <p>
                      <strong>Endereço:</strong> Rua Floriano Peixoto, 383 - Prazeres, Jaboatão dos Guararapes/PE
                    </p>
                  </div>
                </div>
              </div>

              <div className="text-right border-l-2 border-neutral-200 pl-4 shrink-0">
                <span className="inline-block bg-neutral-900 text-amber-400 font-bold px-2.5 py-0.5 rounded text-[10px] uppercase tracking-wider">
                  {granularityBadge[history.granularity] || 'Ponto de Equilíbrio'}
                </span>
                <p className="text-[11px] font-bold text-neutral-900 mt-1.5">
                  {history.periodTitle}
                </p>
                <p className="text-[10px] text-neutral-600 mt-0.5">
                  Base:{' '}
                  <strong>
                    {history.revenueMode === 'PAID'
                      ? 'Só Caixa Pago'
                      : 'Todo o Saldo (Pago + A Receber)'}
                  </strong>
                </p>
                <p className="text-[10px] text-neutral-500 mt-0.5">Emitido em: {now}</p>
              </div>
            </div>

            {/* 1. Estrutura de Custos Fixos & Metas Base */}
            <div className="mb-5">
              <h2 className="text-[11px] font-black uppercase tracking-wider bg-neutral-900 text-amber-400 px-3 py-1.5 rounded-t">
                1. Estrutura de Custo Fixo & Metas de Referência ({history.operatingDaysPerMonth} dias operacionais/mês)
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 border border-neutral-300 border-t-0 divide-x divide-y sm:divide-y-0 divide-neutral-300 bg-neutral-50">
                <div className="p-2.5">
                  <p className="text-[9px] uppercase font-bold text-neutral-500">Meta Diária</p>
                  <p className="text-sm font-black text-neutral-900 font-mono mt-0.5">
                    {formatCurrency(history.costsStructure.dailyFixedCost)}
                  </p>
                  <p className="text-[9px] text-neutral-500">
                    Custo fixo ÷ {history.operatingDaysPerMonth} dias
                  </p>
                </div>
                <div className="p-2.5">
                  <p className="text-[9px] uppercase font-bold text-neutral-500">
                    Meta Semanal (Seg–Dom)
                  </p>
                  <p className="text-sm font-black text-neutral-900 font-mono mt-0.5">
                    {formatCurrency(history.costsStructure.weeklyFixedCost)}
                  </p>
                  <p className="text-[9px] text-neutral-500">
                    Folha: {formatCurrency(history.costsStructure.weeklyPayrollTotal)}/sem
                  </p>
                </div>
                <div className="p-2.5">
                  <p className="text-[9px] uppercase font-bold text-neutral-500">Meta Mensal Total</p>
                  <p className="text-sm font-black text-amber-700 font-mono mt-0.5">
                    {formatCurrency(history.costsStructure.totalMonthlyFixedCost)}
                  </p>
                  <p className="text-[9px] text-neutral-500">
                    Estrutural {formatCurrency(history.costsStructure.structuralMonthlyTotal)} + Folha{' '}
                    {formatCurrency(history.costsStructure.monthlyPayrollEquivalent)}
                  </p>
                </div>
                <div className="p-2.5">
                  <p className="text-[9px] uppercase font-bold text-neutral-500">Meta Anual (12x)</p>
                  <p className="text-sm font-black text-neutral-900 font-mono mt-0.5">
                    {formatCurrency(history.costsStructure.annualFixedCost)}
                  </p>
                  <p className="text-[9px] text-neutral-500">
                    {history.costsStructure.activeEmployeesCount} colaboradores ativos
                  </p>
                </div>
              </div>
            </div>

            {/* 2. Resumo Consolidado do Período Selecionado */}
            <div className="mb-5">
              <h2 className="text-[11px] font-black uppercase tracking-wider bg-amber-500 text-neutral-950 px-3 py-1.5 rounded-t">
                2. Resumo Consolidado do Período ({history.periodTitle})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-5 border border-neutral-300 border-t-0 divide-x divide-neutral-300">
                <div className="p-2.5">
                  <p className="text-[9px] uppercase font-bold text-neutral-500">Total Faturado</p>
                  <p className="text-sm font-black text-neutral-900 font-mono mt-0.5">
                    {formatCurrency(safeTotals.totalFaturado)}
                  </p>
                  <p className="text-[9px] text-emerald-700 font-semibold">
                    Pago: {formatCurrency(safeTotals.totalPago)}
                  </p>
                </div>
                <div className="p-2.5">
                  <p className="text-[9px] uppercase font-bold text-neutral-500">A Receber</p>
                  <p className="text-sm font-black text-amber-700 font-mono mt-0.5">
                    {formatCurrency(safeTotals.totalPendente)}
                  </p>
                  <p className="text-[9px] text-neutral-500">Pendente / Crediário</p>
                </div>
                <div className="p-2.5">
                  <p className="text-[9px] uppercase font-bold text-neutral-500">Meta Acumulada</p>
                  <p className="text-sm font-black text-neutral-900 font-mono mt-0.5">
                    {formatCurrency(safeTotals.totalMetaAcumulada)}
                  </p>
                  <p className="text-[9px] text-neutral-500">
                    Soma de {safeTotals.periodsCount} período(s)
                  </p>
                </div>
                <div className="p-2.5">
                  <p className="text-[9px] uppercase font-bold text-neutral-500">
                    {safeTotals.saldoLiquido >= 0 ? 'Lucro Acima da Meta' : 'Faltou p/ Equilíbrio'}
                  </p>
                  <p
                    className={`text-sm font-black font-mono mt-0.5 ${
                      safeTotals.saldoLiquido >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {safeTotals.saldoLiquido >= 0 ? '+ ' : '- '}
                    {formatCurrency(Math.abs(safeTotals.saldoLiquido))}
                  </p>
                  <p className="text-[9px] text-neutral-600 font-semibold">
                    {safeTotals.percentualAtingido.toFixed(1)}% da meta total
                  </p>
                </div>
                <div className="p-2.5">
                  <p className="text-[9px] uppercase font-bold text-neutral-500">Metas Batidas</p>
                  <p className="text-sm font-black text-neutral-900 font-mono mt-0.5">
                    {safeTotals.periodsMetGoal} / {safeTotals.periodsCount}
                  </p>
                  <p className="text-[9px] text-neutral-500">Períodos no azul</p>
                </div>
              </div>
            </div>

            {/* 3. Tabela Detalhada de Cada Período */}
            <div className="mb-5">
              <h2 className="text-[11px] font-black uppercase tracking-wider bg-neutral-900 text-white px-3 py-1.5 rounded-t">
                3. Detalhamento Completo por Período ({granularityTitles[history.granularity]})
              </h2>
              <table className="w-full border-collapse border border-neutral-300 text-[10px]">
                <thead>
                  <tr className="bg-neutral-100 text-neutral-800 border-b border-neutral-300">
                    <th className="p-1.5 text-left font-bold border-r border-neutral-300">Período</th>
                    <th className="p-1.5 text-right font-bold border-r border-neutral-300">O.S.</th>
                    <th className="p-1.5 text-right font-bold border-r border-neutral-300">
                      Outros Serv.
                    </th>
                    <th className="p-1.5 text-right font-bold border-r border-neutral-300">
                      Rec. / Emp.
                    </th>
                    <th className="p-1.5 text-right font-bold border-r border-neutral-300">
                      Faturado
                    </th>
                    <th className="p-1.5 text-right font-bold border-r border-neutral-300">
                      Meta Mínima
                    </th>
                    <th className="p-1.5 text-right font-bold border-r border-neutral-300">
                      Faltou / Lucro
                    </th>
                    <th className="p-1.5 text-center font-bold">% Meta</th>
                  </tr>
                </thead>
                <tbody>
                  {safeRows.map((row, idx) => {
                    const osTotal = row.breakdown.osPaid + row.breakdown.osPending;
                    const extraTotal = row.breakdown.extraPaid + row.breakdown.extraPending;
                    const otherRev =
                      row.breakdown.manualPaid +
                      row.breakdown.manualPending +
                      row.breakdown.corporateFixedPaid +
                      row.breakdown.corporateFixedPending;

                    return (
                      <tr
                        key={row.key}
                        className={`border-b border-neutral-200 ${
                          idx % 2 === 1 ? 'bg-neutral-50/70' : 'bg-white'
                        }`}
                      >
                        <td className="p-1.5 border-r border-neutral-200">
                          <span className="font-bold text-neutral-900">{row.label}</span>
                          {row.subLabel && (
                            <span className="ml-1.5 text-[9px] text-neutral-500">
                              ({row.subLabel})
                            </span>
                          )}
                        </td>
                        <td className="p-1.5 text-right font-mono border-r border-neutral-200">
                          {formatCurrency(osTotal)}
                        </td>
                        <td className="p-1.5 text-right font-mono border-r border-neutral-200">
                          {formatCurrency(extraTotal)}
                        </td>
                        <td className="p-1.5 text-right font-mono border-r border-neutral-200">
                          {formatCurrency(otherRev)}
                        </td>
                        <td className="p-1.5 text-right font-mono font-bold text-neutral-900 border-r border-neutral-200">
                          {formatCurrency(row.faturado)}
                        </td>
                        <td className="p-1.5 text-right font-mono text-neutral-700 border-r border-neutral-200">
                          {formatCurrency(row.metaMinima)}
                        </td>
                        <td
                          className={`p-1.5 text-right font-mono font-bold border-r border-neutral-200 ${
                            row.atingiuEquilibrio ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {row.atingiuEquilibrio
                            ? `+ ${formatCurrency(row.excedente)}`
                            : `- ${formatCurrency(row.faltaFaturar)}`}
                        </td>
                        <td className="p-1.5 text-center">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded font-bold text-[9px] ${
                              row.atingiuEquilibrio
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {row.percentualAtingido.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* 4. Composição Resumida dos Custos Ativos */}
            {(activeCosts.length > 0 || activePayroll.length > 0) && (
              <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-neutral-300 rounded overflow-hidden">
                  <div className="bg-neutral-100 px-2.5 py-1.5 border-b border-neutral-300 font-bold text-[10px] uppercase text-neutral-800">
                    Custos Fixos Estruturais Ativos (Mês)
                  </div>
                  <div className="divide-y divide-neutral-200 text-[10px]">
                    {activeCosts.map((c) => (
                      <div key={c.id} className="px-2.5 py-1 flex justify-between">
                        <span>{c.name}</span>
                        <strong className="font-mono">{formatCurrency(c.monthlyAmount)}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-neutral-300 rounded overflow-hidden">
                  <div className="bg-neutral-100 px-2.5 py-1.5 border-b border-neutral-300 font-bold text-[10px] uppercase text-neutral-800">
                    Folha Semanal Ativa (Convertida × 4,3333/mês)
                  </div>
                  <div className="divide-y divide-neutral-200 text-[10px]">
                    {activePayroll.map((m) => (
                      <div key={m.id} className="px-2.5 py-1 flex justify-between">
                        <span>
                          {m.name} <span className="text-neutral-500">({m.role})</span>
                        </span>
                        <strong className="font-mono">
                          {formatCurrency(m.weeklyAmount)}/sem
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Rodapé Oficial */}
            <div className="mt-6 pt-3 border-t border-neutral-300 flex justify-between items-center text-[9px] text-neutral-500">
              <span>Primo Jato – Sistema Integrado de Gestão Automotiva & BI</span>
              <span>Documento emitido em {now}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BreakEvenPdfModal;
