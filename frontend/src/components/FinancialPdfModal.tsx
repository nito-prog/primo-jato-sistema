import React from 'react';
import { FinancialSummary, Expense, ExpenseCategory } from '../types';
import { formatCurrency } from '../utils/currency';
import { exportFinancialToExcel } from '../utils/reportExport';

interface FinancialPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  summary: FinancialSummary | null;
  expenses: Expense[];
  categories: ExpenseCategory[];
  monthLabel: string;
}

export const FinancialPdfModal: React.FC<FinancialPdfModalProps> = ({
  isOpen,
  onClose,
  summary,
  expenses,
  categories,
  monthLabel,
}) => {
  if (!isOpen || !summary) return null;

  const now = new Date().toLocaleString('pt-BR');

  const getCategoryLabel = (catId: string) => {
    const found = categories.find((c) => c.id === catId);
    return found ? found.label : catId.replace(/_/g, ' ');
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = () => {
    exportFinancialToExcel(summary, expenses, monthLabel);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm overflow-y-auto print-modal-reset">
      {/* Container do Modal */}
      <div className="bg-surface-container border border-surface-container-highest rounded-2xl max-w-4xl w-full flex flex-col max-h-[95vh] shadow-2xl overflow-hidden my-auto print-modal-reset">
        {/* Barra Superior de Ações (Oculta na Impressão) */}
        <div className="px-5 py-3.5 bg-surface-container-high border-b border-surface-container-highest flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-main-gold">account_balance_wallet</span>
            <div>
              <h3 className="font-headline font-bold text-sm text-brand-white">
                Relatório Financeiro & Fluxo de Caixa – Primo Jato
              </h3>
              <p className="text-[11px] text-brand-gray">
                Competência: {monthLabel} • Visualização formatada em folha A4
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-main-gold/40 text-main-gold hover:bg-main-gold/10 text-xs font-semibold transition"
              title="Baixar planilha formatada para Excel"
            >
              <span className="material-symbols-outlined text-sm">table_view</span>
              <span>Exportar Excel</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-main-gold hover:bg-bright-gold text-graphite-black text-xs font-bold transition shadow"
              title="Imprimir ou Salvar como PDF"
            >
              <span className="material-symbols-outlined text-sm">print</span>
              <span>Imprimir / Salvar PDF</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-brand-gray hover:text-brand-white hover:bg-surface-container transition"
              title="Fechar visualização"
            >
              <span className="material-symbols-outlined text-base">close</span>
            </button>
          </div>
        </div>

        {/* Área de Visualização e Impressão (Folha A4 estilizada) */}
        <div className="overflow-y-auto p-4 sm:p-6 bg-deep-black/60 block print-modal-reset">
          <div
            id="printable-financial-report"
            className="bg-white text-black w-full max-w-[800px] mx-auto p-8 sm:p-10 rounded-lg shadow-xl font-sans text-xs leading-normal"
          >
            {/* Cabeçalho Oficial da Empresa */}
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
                    Excelência e Gestão de Alta Performance Automotiva
                  </p>
                  <div className="text-[10px] text-neutral-600 mt-1.5 space-y-0.5">
                    <p><strong>CNPJ:</strong> 57.981.514/0001-92 • <strong>Telefone:</strong> (81) 99755-8716</p>
                    <p><strong>Endereço:</strong> Rua Floriano Peixoto, 383 - Prazeres, Jaboatão dos Guararapes/PE</p>
                  </div>
                </div>
              </div>

              <div className="text-right border-l-2 border-neutral-200 pl-4">
                <span className="inline-block bg-neutral-900 text-amber-400 font-bold px-2 py-0.5 rounded text-[10px] uppercase tracking-wider">
                  Balanço Mensal
                </span>
                <p className="text-[11px] font-bold text-neutral-900 mt-2">
                  Competência: {monthLabel}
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

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {/* Total Faturado */}
                <div className="border border-emerald-300 bg-emerald-50/50 p-2.5 rounded text-center">
                  <span className="text-[9px] uppercase font-bold text-emerald-800 block">Total Faturado</span>
                  <span className="text-sm font-black text-emerald-950 block mt-0.5">
                    {formatCurrency(summary.revenue.totalRevenue)}
                  </span>
                  <span className="text-[9px] text-emerald-700 block mt-0.5">
                    {summary.revenue.serviceOrdersCount} OS + Balcão
                  </span>
                </div>

                {/* Total Gasto */}
                <div className="border border-rose-300 bg-rose-50/50 p-2.5 rounded text-center">
                  <span className="text-[9px] uppercase font-bold text-rose-800 block">Total Gasto (Despesas)</span>
                  <span className="text-sm font-black text-rose-950 block mt-0.5">
                    {formatCurrency(summary.expenses.totalExpenses)}
                  </span>
                  <span className="text-[9px] text-rose-700 block mt-0.5">
                    {summary.expenses.expensesCount} lançamentos
                  </span>
                </div>

                {/* Sobra de Caixa (Lucro) */}
                <div className="border-2 border-amber-400 bg-amber-50/60 p-2.5 rounded text-center shadow-sm">
                  <span className="text-[9px] uppercase font-bold text-amber-900 block">Sobra de Caixa (Lucro)</span>
                  <span className="text-base font-black text-amber-950 block mt-0.5">
                    {formatCurrency(summary.cashBalance.netCashProjected)}
                  </span>
                  <span className="text-[9px] font-bold text-amber-800 block mt-0.5">
                    Margem Líquida: {summary.cashBalance.profitMargin ? summary.cashBalance.profitMargin.toFixed(1) + '%' : '0%'}
                  </span>
                </div>

                {/* Caixa Realizado */}
                <div className="border border-neutral-300 bg-neutral-50 p-2.5 rounded text-center">
                  <span className="text-[9px] uppercase font-bold text-neutral-600 block">Caixa Efetivo (Realizado)</span>
                  <span className={`text-sm font-bold block mt-0.5 ${summary.cashBalance.netCashRealized >= 0 ? 'text-emerald-800' : 'text-rose-800'}`}>
                    {formatCurrency(summary.cashBalance.netCashRealized)}
                  </span>
                  <span className="text-[9px] text-neutral-500 block mt-0.5">
                    {summary.expenses.pendingExpenses > 0
                      ? `A pagar: ${formatCurrency(summary.expenses.pendingExpenses)}`
                      : '100% quitadas'}
                  </span>
                </div>
              </div>
            </div>

            {/* Quadro 2: Detalhamento por Centro de Custo */}
            <div className="mb-6">
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-300 pb-1 mb-2.5 flex items-center justify-between">
                <span>2. Detalhamento de Custos Operacionais do Lava Jato</span>
                <span className="text-[10px] font-normal text-neutral-500">Por Centro de Custo</span>
              </h2>

              <table className="w-full text-left text-[10px] border border-neutral-200">
                <thead className="bg-neutral-100 border-b border-neutral-200 text-neutral-700 font-bold uppercase text-[9px]">
                  <tr>
                    <th className="p-1.5">Centro de Custo</th>
                    <th className="p-1.5 text-center">Quantidade</th>
                    <th className="p-1.5 text-right">Valor Total</th>
                    <th className="p-1.5 text-right">Já Pago</th>
                    <th className="p-1.5 text-right">A Pagar</th>
                    <th className="p-1.5 text-right">% do Orçamento</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {summary.categoryBreakdown.map((cat, idx) => (
                    <tr key={cat.categoryId} className={idx % 2 === 0 ? 'bg-white' : 'bg-neutral-50/50'}>
                      <td className="p-1.5 font-bold text-neutral-900">{cat.label}</td>
                      <td className="p-1.5 text-center">{cat.count}x</td>
                      <td className="p-1.5 text-right font-bold font-mono text-neutral-900">{formatCurrency(cat.total)}</td>
                      <td className="p-1.5 text-right font-mono text-emerald-800">{formatCurrency(cat.paid)}</td>
                      <td className="p-1.5 text-right font-mono text-amber-800">
                        {cat.pending > 0 ? formatCurrency(cat.pending) : '—'}
                      </td>
                      <td className="p-1.5 text-right font-bold text-neutral-800">{cat.percentage.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Quadro 3: Relação de Lançamentos do Mês */}
            <div className="mb-6">
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-300 pb-1 mb-2.5 flex items-center justify-between">
                <span>3. Relação Completa de Lançamentos ({expenses.length})</span>
                <span className="text-[10px] font-normal text-neutral-500">Diárias, Insumos, Aluguel, Água/Luz</span>
              </h2>

              <table className="w-full text-left text-[10px] border border-neutral-200">
                <thead className="bg-neutral-100 border-b border-neutral-200 text-neutral-700 font-bold uppercase text-[9px]">
                  <tr>
                    <th className="p-1.5">Data</th>
                    <th className="p-1.5">Descrição</th>
                    <th className="p-1.5">Categoria</th>
                    <th className="p-1.5">Favorecido / Fornecedor</th>
                    <th className="p-1.5">Pagamento</th>
                    <th className="p-1.5 text-right">Valor</th>
                    <th className="p-1.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {expenses.length > 0 ? (
                    expenses.map((item, idx) => {
                      const isRevenue = item.category.startsWith('RECEITA');
                      const d = new Date(item.dueDate);
                      const formattedDate = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

                      return (
                        <tr key={item.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-neutral-50/50'}>
                          <td className="p-1.5 whitespace-nowrap text-neutral-600">{formattedDate}</td>
                          <td className="p-1.5 font-medium text-neutral-900">{item.description}</td>
                          <td className="p-1.5 text-[9px] font-semibold text-neutral-700">
                            {getCategoryLabel(item.category)}
                          </td>
                          <td className="p-1.5 text-neutral-600">{item.recipientOrSupplier || '—'}</td>
                          <td className="p-1.5 text-[9px] text-neutral-600">{item.paymentMethod || 'PIX'}</td>
                          <td className={`p-1.5 text-right font-bold font-mono ${isRevenue ? 'text-emerald-800' : 'text-rose-800'}`}>
                            {isRevenue ? '+' : '-'} {formatCurrency(item.amount)}
                          </td>
                          <td className="p-1.5 text-center">
                            <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase ${
                              item.status === 'PAGO' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {item.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={7} className="p-4 text-center text-neutral-400 italic">
                        Nenhum lançamento registrado no mês selecionado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Rodapé do Relatório */}
            <div className="border-t border-neutral-300 pt-3 mt-6 flex justify-between items-center text-[9px] text-neutral-500">
              <p>Documento de gestão interna & auditoria • Primo Jato Estética Automotiva Ltda</p>
              <p>Página 1 de 1</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FinancialPdfModal;
