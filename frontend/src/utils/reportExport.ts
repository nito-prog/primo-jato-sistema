import {
  BiReportData,
  FinancialSummary,
  Expense,
  BreakEvenHistoryResponse,
  BreakEvenOverviewResponse,
} from '../types';
import { formatCurrency } from './currency';

/**
 * Utilitários para exportação de Relatórios Gerenciais do Primo Jato em Excel (.xls / .csv)
 */

function getCleanFilename(prefix: string, dateLabel: string, ext: string): string {
  const sanitized = dateLabel.replace(/[\/\\:*?"<>|]/g, '-').replace(/\s+/g, '_');
  return `${prefix}_${sanitized}.${ext}`;
}

/**
 * Exporta o relatório completo para Excel (.xls) com formatação visual e tabelas estruturadas
 */
export function exportReportToExcel(data: BiReportData, dateLabel: string) {
  const now = new Date().toLocaleString('pt-BR');
  
  const paymentLabels: Record<string, string> = {
    PIX: 'Pix Instantâneo',
    CARTAO_CREDITO: 'Cartão de Crédito',
    CARTAO_DEBITO: 'Cartão de Débito',
    DINHEIRO: 'Dinheiro em Espécie',
    FATURADO: 'Boleto / Faturado',
  };

  const statusLabels: Record<string, string> = {
    AGUARDANDO: 'Aguardando Início',
    EM_AVALIACAO: 'Em Avaliação Técnica',
    EM_LAVAGEM: 'Em Lavagem',
    EM_DETALHAMENTO: 'Em Detalhamento',
    PRONTO: 'Pronto p/ Retirada',
    ENTREGUE: 'Entregue ao Cliente',
    CANCELADO: 'Cancelado',
  };

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta http-equiv="content-type" content="application/vnd.ms-excel; charset=UTF-8">
        <style>
          body { font-family: Calibri, Arial, sans-serif; }
          .title { font-size: 16pt; font-weight: bold; color: #151515; }
          .subtitle { font-size: 10pt; color: #555555; }
          .section-title { font-size: 12pt; font-weight: bold; background-color: #D99A00; color: #ffffff; padding: 6px 10px; }
          table { border-collapse: collapse; width: 100%; margin-bottom: 20px; }
          th { background-color: #1F1F1F; color: #F2B705; font-weight: bold; border: 1px solid #CCCCCC; padding: 6px 8px; font-size: 10pt; text-align: left; }
          td { border: 1px solid #DDDDDD; padding: 5px 8px; font-size: 9pt; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .highlight { font-weight: bold; color: #000000; }
          .success { color: #10B981; font-weight: bold; }
          .warning { color: #F59E0B; font-weight: bold; }
          .kpi-table th { background-color: #262626; color: #FFFFFF; }
          .kpi-table td { font-size: 11pt; font-weight: bold; }
        </style>
      </head>
      <body>
        <table>
          <tr>
            <td colspan="7" class="title">PRIMO JATO – ESTÉTICA AUTOMOTIVA</td>
          </tr>
          <tr>
            <td colspan="7" class="subtitle">CNPJ: 57.981.514/0001-92 | Telefone: (81) 99755-8716</td>
          </tr>
          <tr>
            <td colspan="7" class="subtitle">Endereço: Rua Floriano Peixoto, 383 - Prazeres, Jaboatão dos Guararapes/PE</td>
          </tr>
          <tr>
            <td colspan="7" class="subtitle"><strong>Relatório Gerencial & Financeiro</strong> | Período: <strong>${dateLabel}</strong> | Gerado em: ${now}</td>
          </tr>
        </table>

        <!-- RESUMO FINANCEIRO (KPIS) -->
        <table>
          <tr>
            <th colspan="7" class="section-title">1. RESUMO EXECUTIVO E FINANCEIRO</th>
          </tr>
          <tr class="kpi-table">
            <th>Total de Ordens</th>
            <th>Faturamento Bruto</th>
            <th>Descontos</th>
            <th>Receita Líquida</th>
            <th>Total Recebido (Pago)</th>
            <th>A Receber (Pendente)</th>
            <th>Ticket Médio</th>
          </tr>
          <tr>
            <td class="text-center highlight">${data.summary.totalOrders}</td>
            <td class="text-right">${formatCurrency(data.summary.grossRevenue)}</td>
            <td class="text-right warning">- ${formatCurrency(data.summary.totalDiscounts)}</td>
            <td class="text-right highlight" style="color: #D99A00;">${formatCurrency(data.summary.netRevenue)}</td>
            <td class="text-right success">${formatCurrency(data.summary.paidRevenue)}</td>
            <td class="text-right warning">${formatCurrency(data.summary.pendingRevenue)}</td>
            <td class="text-right highlight">${formatCurrency(data.summary.ticketMedio)}</td>
          </tr>
        </table>

        <!-- SERVIÇOS MAIS RENTÁVEIS -->
        <table>
          <tr>
            <th colspan="4" class="section-title">2. SERVIÇOS MAIS RENTÁVEIS</th>
          </tr>
          <tr>
            <th style="width: 60px;" class="text-center">#</th>
            <th>Nome do Serviço</th>
            <th style="width: 120px;" class="text-center">Qtd. Realizada</th>
            <th style="width: 160px;" class="text-right">Receita Total Gerada</th>
          </tr>
          ${data.topServices.length > 0 ? data.topServices.map((svc, index) => `
            <tr>
              <td class="text-center highlight">${index + 1}º</td>
              <td>${svc.name}</td>
              <td class="text-center">${svc.count}</td>
              <td class="text-right highlight">${formatCurrency(svc.revenue)}</td>
            </tr>
          `).join('') : `
            <tr>
              <td colspan="4" class="text-center" style="color: #888;">Nenhum serviço registrado no período.</td>
            </tr>
          `}
        </table>

        <!-- FORMAS DE PAGAMENTO -->
        <table>
          <tr>
            <th colspan="3" class="section-title">3. DISTRIBUIÇÃO POR FORMA DE PAGAMENTO</th>
          </tr>
          <tr>
            <th>Forma de Pagamento</th>
            <th style="width: 180px;" class="text-right">Total Faturado</th>
            <th style="width: 120px;" class="text-center">% do Faturamento</th>
          </tr>
          ${Object.entries(data.paymentMethods).map(([method, amount]) => {
            const pct = data.summary.netRevenue > 0 ? ((amount / data.summary.netRevenue) * 100).toFixed(1) : '0.0';
            return `
              <tr>
                <td>${paymentLabels[method] || method}</td>
                <td class="text-right highlight">${formatCurrency(amount)}</td>
                <td class="text-center">${pct}%</td>
              </tr>
            `;
          }).join('')}
        </table>

        <!-- ORDENS DE SERVIÇO DETALHADAS -->
        <table>
          <tr>
            <th colspan="11" class="section-title">4. DETALHAMENTO DAS ORDENS DE SERVIÇO</th>
          </tr>
          <tr>
            <th style="width: 80px;">O.S.</th>
            <th style="width: 120px;">Data/Hora</th>
            <th>Cliente</th>
            <th style="width: 110px;">Telefone</th>
            <th style="width: 90px;">Placa</th>
            <th>Veículo</th>
            <th>Serviços Realizados</th>
            <th style="width: 100px;" class="text-right">Valor Total</th>
            <th style="width: 120px;">Forma Pagto</th>
            <th style="width: 90px;" class="text-center">Pagamento</th>
            <th style="width: 110px;" class="text-center">Status</th>
          </tr>
          ${data.orders && data.orders.length > 0 ? data.orders.map((o) => `
            <tr>
              <td class="highlight">${o.orderNumber}</td>
              <td>${new Date(o.entryDate).toLocaleString('pt-BR')}</td>
              <td>${o.customerName}</td>
              <td>${o.customerPhone}</td>
              <td class="highlight">${o.plate}</td>
              <td>${o.vehicleModel}</td>
              <td>${o.services}</td>
              <td class="text-right highlight">${formatCurrency(o.finalTotal)}</td>
              <td>${paymentLabels[o.paymentMethod] || o.paymentMethod}</td>
              <td class="text-center ${o.paymentStatus === 'PAGO' ? 'success' : 'warning'}">
                ${o.paymentStatus === 'PAGO' ? 'PAGO' : 'PENDENTE'}
              </td>
              <td class="text-center">${statusLabels[o.status] || o.status}</td>
            </tr>
          `).join('') : `
            <tr>
              <td colspan="11" class="text-center" style="color: #888;">Nenhuma ordem registrada no período selecionado.</td>
            </tr>
          `}
        </table>
      </body>
    </html>
  `;

  const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', getCleanFilename('relatorio_primo_jato', dateLabel, 'xls'));
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exporta o Relatório Financeiro e Fluxo de Caixa completo para Excel (.xls)
 */
export function exportFinancialToExcel(summary: FinancialSummary, expenses: Expense[], dateLabel: string) {
  const now = new Date().toLocaleString('pt-BR');

  const categoryLabels: Record<string, string> = {
    DIARIAS_FUNCIONARIOS: 'Diárias dos Funcionários',
    PRODUTOS_INSUMOS: 'Insumos do Lava Jato',
    ALUGUEL: 'Aluguel do Imóvel',
    ENERGIA_AGUA: 'Água e Energia',
    AGUA: 'Conta de Água',
    ENERGIA: 'Conta de Energia',
    MANUTENCAO: 'Manutenção de Equipamentos',
    OUTROS: 'Outras Despesas',
    RECEITA_AVULSA: 'Receita Avulsa / Balcão',
    OUTRAS_RECEITAS: 'Outras Receitas',
  };

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta http-equiv="content-type" content="application/vnd.ms-excel; charset=UTF-8">
        <style>
          body { font-family: Calibri, Arial, sans-serif; }
          .title { font-size: 16pt; font-weight: bold; color: #151515; }
          .subtitle { font-size: 10pt; color: #555555; }
          .section-title { font-size: 12pt; font-weight: bold; background-color: #D99A00; color: #ffffff; padding: 6px 10px; }
          table { border-collapse: collapse; width: 100%; margin-bottom: 20px; }
          th { background-color: #1F1F1F; color: #F2B705; font-weight: bold; border: 1px solid #CCCCCC; padding: 6px 8px; font-size: 10pt; text-align: left; }
          td { border: 1px solid #DDDDDD; padding: 5px 8px; font-size: 9pt; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .highlight { font-weight: bold; color: #000000; }
          .success { color: #10B981; font-weight: bold; }
          .error { color: #D64545; font-weight: bold; }
          .warning { color: #F59E0B; font-weight: bold; }
          .kpi-table th { background-color: #262626; color: #FFFFFF; }
          .kpi-table td { font-size: 11pt; font-weight: bold; }
        </style>
      </head>
      <body>
        <table>
          <tr>
            <td colspan="7" class="title">PRIMO JATO – ESTÉTICA AUTOMOTIVA</td>
          </tr>
          <tr>
            <td colspan="7" class="subtitle">CNPJ: 57.981.514/0001-92 | Telefone: (81) 99755-8716</td>
          </tr>
          <tr>
            <td colspan="7" class="subtitle">Endereço: Rua Floriano Peixoto, 383 - Prazeres, Jaboatão dos Guararapes/PE</td>
          </tr>
          <tr>
            <td colspan="7" class="subtitle"><strong>Relatório de Gestão Financeira & Fluxo de Caixa</strong> | Competência: <strong>${dateLabel}</strong> | Gerado em: ${now}</td>
          </tr>
        </table>

        <!-- RESUMO DOS KPIS -->
        <table>
          <tr>
            <th colspan="6" class="section-title">1. RESUMO EXECUTIVO FINANCEIRO (MÊS)</th>
          </tr>
          <tr class="kpi-table">
            <th>Total Faturado (Receitas)</th>
            <th>Total Gasto (Despesas)</th>
            <th>Sobra de Caixa (Lucro Líquido)</th>
            <th>Caixa Realizado</th>
            <th>Margem Líquida</th>
            <th>Contas a Pagar</th>
          </tr>
          <tr>
            <td class="text-right success">${formatCurrency(summary.revenue.totalRevenue)}</td>
            <td class="text-right error">${formatCurrency(summary.expenses.totalExpenses)}</td>
            <td class="text-right highlight" style="color: #D99A00;">${formatCurrency(summary.cashBalance.netCashProjected)}</td>
            <td class="text-right ${summary.cashBalance.netCashRealized >= 0 ? 'success' : 'error'}">${formatCurrency(summary.cashBalance.netCashRealized)}</td>
            <td class="text-center highlight">${summary.cashBalance.profitMargin ? summary.cashBalance.profitMargin.toFixed(1) + '%' : '0%'}</td>
            <td class="text-right warning">${formatCurrency(summary.expenses.pendingExpenses)}</td>
          </tr>
        </table>

        <!-- DETALHAMENTO POR CENTRO DE CUSTO -->
        <table>
          <tr>
            <th colspan="4" class="section-title">2. DETALHAMENTO POR CENTRO DE CUSTO / CATEGORIA</th>
          </tr>
          <tr>
            <th>Centro de Custo</th>
            <th class="text-center">Quantidade de Contas</th>
            <th class="text-right">Valor Total</th>
            <th class="text-right">% do Orçamento</th>
          </tr>
          ${summary.categoryBreakdown.map((cat) => `
            <tr>
              <td class="highlight">${cat.label}</td>
              <td class="text-center">${cat.count}</td>
              <td class="text-right">${formatCurrency(cat.total)}</td>
              <td class="text-right font-bold">${cat.percentage.toFixed(1)}%</td>
            </tr>
          `).join('')}
        </table>

        <!-- LANÇAMENTOS DETALHADOS -->
        <table>
          <tr>
            <th colspan="7" class="section-title">3. LANÇAMENTOS DO PERÍODO</th>
          </tr>
          <tr>
            <th style="width: 90px;">Data</th>
            <th>Descrição do Lançamento</th>
            <th style="width: 140px;">Categoria</th>
            <th style="width: 140px;">Favorecido / Fornecedor</th>
            <th style="width: 100px;">Forma Pagto</th>
            <th style="width: 110px;" class="text-right">Valor</th>
            <th style="width: 90px;" class="text-center">Status</th>
          </tr>
          ${expenses.length > 0 ? expenses.map((item) => {
            const isRevenue = item.category.startsWith('RECEITA');
            return `
              <tr>
                <td>${new Date(item.dueDate).toLocaleDateString('pt-BR')}</td>
                <td class="highlight">${item.description}</td>
                <td>${categoryLabels[item.category] || item.category}</td>
                <td>${item.recipientOrSupplier || '—'}</td>
                <td>${item.paymentMethod || 'PIX'}</td>
                <td class="text-right ${isRevenue ? 'success' : 'error'}">
                  ${isRevenue ? '+' : '-'} ${formatCurrency(item.amount)}
                </td>
                <td class="text-center ${item.status === 'PAGO' ? 'success' : 'warning'}">
                  ${item.status}
                </td>
              </tr>
            `;
          }).join('') : `
            <tr>
              <td colspan="7" class="text-center" style="color: #888;">Nenhum lançamento no período.</td>
            </tr>
          `}
        </table>
      </body>
    </html>
  `;

  const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', getCleanFilename('financeiro_primo_jato', dateLabel, 'xls'));
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exporta em formato CSV com delimitador ponto-e-vírgula (padrão Excel brasileiro)
 */
export function exportReportToCsv(data: BiReportData, dateLabel: string) {
  const rows: string[] = [];
  const now = new Date().toLocaleString('pt-BR');

  rows.push('"PRIMO JATO - ESTÉTICA AUTOMOTIVA"');
  rows.push('"CNPJ: 57.981.514/0001-92 - Tel: (81) 99755-8716"');
  rows.push(`"Relatório Gerencial & Financeiro";"Período: ${dateLabel}";"Gerado em: ${now}"`);
  rows.push('');

  rows.push('"1. RESUMO FINANCEIRO"');
  rows.push('"Total Ordens";"Faturamento Bruto";"Descontos";"Receita Líquida";"Recebido";"A Receber";"Ticket Médio"');
  rows.push([
    data.summary.totalOrders,
    `"${formatCurrency(data.summary.grossRevenue)}"`,
    `"- ${formatCurrency(data.summary.totalDiscounts)}"`,
    `"${formatCurrency(data.summary.netRevenue)}"`,
    `"${formatCurrency(data.summary.paidRevenue)}"`,
    `"${formatCurrency(data.summary.pendingRevenue)}"`,
    `"${formatCurrency(data.summary.ticketMedio)}"`,
  ].join(';'));
  rows.push('');

  rows.push('"2. SERVIÇOS MAIS RENTÁVEIS"');
  rows.push('"Posição";"Serviço";"Quantidade";"Receita Gerada"');
  data.topServices.forEach((s, idx) => {
    rows.push(`"${idx + 1}º";"${s.name}";${s.count};"${formatCurrency(s.revenue)}"`);
  });
  rows.push('');

  rows.push('"3. FORMAS DE PAGAMENTO"');
  rows.push('"Forma";"Valor Faturado"');
  Object.entries(data.paymentMethods).forEach(([method, val]) => {
    rows.push(`"${method}";"${formatCurrency(val)}"`);
  });
  rows.push('');

  rows.push('"4. ORDENS DE SERVIÇO"');
  rows.push('"O.S.";"Data";"Cliente";"Telefone";"Placa";"Veículo";"Serviços";"Valor Total";"Forma Pagto";"Status Pagto";"Status O.S."');
  if (data.orders) {
    data.orders.forEach((o) => {
      rows.push([
        `"${o.orderNumber}"`,
        `"${new Date(o.entryDate).toLocaleString('pt-BR')}"`,
        `"${o.customerName}"`,
        `"${o.customerPhone}"`,
        `"${o.plate}"`,
        `"${o.vehicleModel}"`,
        `"${o.services.replace(/"/g, '""')}"`,
        `"${formatCurrency(o.finalTotal)}"`,
        `"${o.paymentMethod}"`,
        `"${o.paymentStatus}"`,
        `"${o.status}"`,
      ].join(';'));
    });
  }

  const csvContent = '\ufeff' + rows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', getCleanFilename('relatorio_primo_jato', dateLabel, 'csv'));
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exporta o Relatório Histórico do Ponto de Equilíbrio (Dias, Semanas, Meses ou Anos Anteriores) para Excel (.xls)
 */
export function exportBreakEvenToExcel(
  history: BreakEvenHistoryResponse,
  overview?: BreakEvenOverviewResponse | null
) {
  const now = new Date().toLocaleString('pt-BR');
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

  const granularityLabels: Record<string, string> = {
    DAYS: 'DIAS ANTERIORES (META DIÁRIA)',
    WEEKS: 'SEMANAS ANTERIORES - SEGUNDA A DOMINGO (META SEMANAL)',
    MONTHS: 'MESES ANTERIORES (META MENSAL)',
    YEARS: 'ANOS ANTERIORES (META ANUAL)',
  };

  const granularityShort: Record<string, string> = {
    DAYS: 'dias',
    WEEKS: 'semanas',
    MONTHS: 'meses',
    YEARS: 'anos',
  };

  const modeLabel =
    history.revenueMode === 'PAID'
      ? 'SÓ CAIXA PAGO (VALORES EFETIVAMENTE RECEBIDOS)'
      : 'TODO O SALDO (PAGO + A RECEBER)';

  const activeFixedCosts = overview?.fixedCosts?.filter((c) => c.active) || [];
  const activePayroll = overview?.payrollMembers?.filter((m) => m.active) || [];

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta http-equiv="content-type" content="application/vnd.ms-excel; charset=UTF-8">
        <style>
          body { font-family: Calibri, Arial, sans-serif; }
          .title { font-size: 16pt; font-weight: bold; color: #151515; }
          .subtitle { font-size: 10pt; color: #555555; }
          .section-title { font-size: 11pt; font-weight: bold; background-color: #D99A00; color: #ffffff; padding: 6px 10px; text-align: left; }
          table { border-collapse: collapse; width: 100%; margin-bottom: 20px; }
          th { background-color: #1F1F1F; color: #F2B705; font-weight: bold; border: 1px solid #CCCCCC; padding: 6px 8px; font-size: 9.5pt; text-align: left; }
          td { border: 1px solid #DDDDDD; padding: 5px 8px; font-size: 9pt; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .highlight { font-weight: bold; color: #000000; }
          .success { color: #10B981; font-weight: bold; }
          .warning { color: #F59E0B; font-weight: bold; }
          .danger { color: #DC2626; font-weight: bold; }
          .kpi-table th { background-color: #262626; color: #FFFFFF; }
          .kpi-table td { font-size: 10.5pt; font-weight: bold; }
        </style>
      </head>
      <body>
        <table>
          <tr>
            <td colspan="13" class="title">PRIMO JATO – ESTÉTICA AUTOMOTIVA</td>
          </tr>
          <tr>
            <td colspan="13" class="subtitle">CNPJ: 57.981.514/0001-92 | Telefone: (81) 99755-8716 | Endereço: Rua Floriano Peixoto, 383 - Prazeres, Jaboatão dos Guararapes/PE</td>
          </tr>
          <tr>
            <td colspan="13" class="subtitle">
              <strong>RELATÓRIO DE PONTO DE EQUILÍBRIO & METAS – ${granularityLabels[history.granularity] || history.granularity}</strong>
            </td>
          </tr>
          <tr>
            <td colspan="13" class="subtitle">
              Recorte Analisado: <strong>${history.periodTitle}</strong> | Base: <strong>${modeLabel}</strong> | Operação: <strong>${history.operatingDaysPerMonth} dias/mês</strong> | Gerado em: ${now}
            </td>
          </tr>
        </table>

        <!-- 1. ESTRUTURA DE CUSTOS FIXOS & METAS DE REFERÊNCIA -->
        <table>
          <tr>
            <th colspan="7" class="section-title">1. ESTRUTURA DE CUSTO FIXO & METAS DE PONTO DE EQUILÍBRIO</th>
          </tr>
          <tr class="kpi-table">
            <th>Custos Fixos Estruturais (Mês)</th>
            <th>Folha Semanal (${history.costsStructure.activeEmployeesCount} func.)</th>
            <th>Folha Mensal (× 4,3333)</th>
            <th>Meta Diária (${history.operatingDaysPerMonth}d/mês)</th>
            <th>Meta Semanal (Seg-Dom)</th>
            <th>Meta Mensal Total</th>
            <th>Meta Anual (12 Meses)</th>
          </tr>
          <tr>
            <td class="text-right">${formatCurrency(history.costsStructure.structuralMonthlyTotal)}</td>
            <td class="text-right">${formatCurrency(history.costsStructure.weeklyPayrollTotal)}</td>
            <td class="text-right">${formatCurrency(history.costsStructure.monthlyPayrollEquivalent)}</td>
            <td class="text-right highlight">${formatCurrency(history.costsStructure.dailyFixedCost)}</td>
            <td class="text-right highlight">${formatCurrency(history.costsStructure.weeklyFixedCost)}</td>
            <td class="text-right highlight" style="color: #D99A00;">${formatCurrency(history.costsStructure.totalMonthlyFixedCost)}</td>
            <td class="text-right highlight">${formatCurrency(history.costsStructure.annualFixedCost)}</td>
          </tr>
        </table>

        <!-- 2. RESUMO CONSOLIDADO DO PERÍODO HISTÓRICO -->
        <table>
          <tr>
            <th colspan="7" class="section-title">2. CONSOLIDADO ACUMULADO DO PERÍODO (${history.periodTitle})</th>
          </tr>
          <tr class="kpi-table">
            <th>Períodos Analisados</th>
            <th>Períodos que Bateram Meta</th>
            <th>Total Faturado Acumulado</th>
            <th>Total Pago (Caixa)</th>
            <th>Total A Receber</th>
            <th>Meta Mínima Acumulada</th>
            <th>Saldo Líquido vs. Meta (% Atingido)</th>
          </tr>
          <tr>
            <td class="text-center highlight">${safeTotals.periodsCount}</td>
            <td class="text-center success">${safeTotals.periodsMetGoal} de ${safeTotals.periodsCount}</td>
            <td class="text-right highlight">${formatCurrency(safeTotals.totalFaturado)}</td>
            <td class="text-right success">${formatCurrency(safeTotals.totalPago)}</td>
            <td class="text-right warning">${formatCurrency(safeTotals.totalPendente)}</td>
            <td class="text-right highlight">${formatCurrency(safeTotals.totalMetaAcumulada)}</td>
            <td class="text-right ${safeTotals.saldoLiquido >= 0 ? 'success' : 'danger'}">
              ${safeTotals.saldoLiquido >= 0 ? '+ ' : '- '}${formatCurrency(Math.abs(safeTotals.saldoLiquido))} (${safeTotals.percentualAtingido.toFixed(1)}%)
            </td>
          </tr>
        </table>

        <!-- 3. DETALHAMENTO POR PERÍODO (DIAS / SEMANAS / MESES / ANOS) -->
        <table>
          <tr>
            <th colspan="13" class="section-title">3. HISTÓRICO DETALHADO POR PERÍODO (${granularityLabels[history.granularity] || ''})</th>
          </tr>
          <tr>
            <th>Período</th>
            <th>Ref.</th>
            <th class="text-right">O.S. Lava Jato</th>
            <th class="text-right">Outros Serviços</th>
            <th class="text-right">Receitas Avulsas</th>
            <th class="text-right">Mensal. Empresas</th>
            <th class="text-right">Pago (Caixa)</th>
            <th class="text-right">A Receber</th>
            <th class="text-right">Total Faturado</th>
            <th class="text-right">Meta Mínima</th>
            <th class="text-right">Faltou Faturar</th>
            <th class="text-right">Lucro Acima da Meta</th>
            <th class="text-center">Status (% Meta)</th>
          </tr>
          ${safeRows
            .map((row) => {
              const osTotal = row.breakdown.osPaid + row.breakdown.osPending;
              const extraTotal = row.breakdown.extraPaid + row.breakdown.extraPending;
              const manualTotal = row.breakdown.manualPaid + row.breakdown.manualPending;
              const corpTotal =
                row.breakdown.corporateFixedPaid + row.breakdown.corporateFixedPending;

              return `
                <tr>
                  <td class="highlight">${row.label}</td>
                  <td>${row.subLabel || '-'}</td>
                  <td class="text-right">${formatCurrency(osTotal)} (${row.breakdown.osCount})</td>
                  <td class="text-right">${formatCurrency(extraTotal)} (${row.breakdown.extraCount})</td>
                  <td class="text-right">${formatCurrency(manualTotal)} (${row.breakdown.manualCount})</td>
                  <td class="text-right">${formatCurrency(corpTotal)} (${row.breakdown.corporateFixedCount})</td>
                  <td class="text-right success">${formatCurrency(row.breakdown.totalPaid)}</td>
                  <td class="text-right warning">${formatCurrency(row.breakdown.totalPending)}</td>
                  <td class="text-right highlight">${formatCurrency(row.faturado)}</td>
                  <td class="text-right">${formatCurrency(row.metaMinima)}</td>
                  <td class="text-right ${row.faltaFaturar > 0 ? 'danger' : ''}">
                    ${row.faltaFaturar > 0 ? formatCurrency(row.faltaFaturar) : 'R$ 0,00'}
                  </td>
                  <td class="text-right ${row.excedente > 0 ? 'success' : ''}">
                    ${row.excedente > 0 ? '+ ' + formatCurrency(row.excedente) : 'R$ 0,00'}
                  </td>
                  <td class="text-center ${row.atingiuEquilibrio ? 'success' : 'warning'}">
                    ${row.atingiuEquilibrio ? 'META BATIDA' : 'ABAIXO DA META'} (${row.percentualAtingido.toFixed(1)}%)
                  </td>
                </tr>
              `;
            })
            .join('')}
        </table>

        ${
          activeFixedCosts.length > 0 || activePayroll.length > 0
            ? `
          <table>
            <tr>
              <th colspan="4" class="section-title">4. COMPOSIÇÃO ATIVA DOS CUSTOS FIXOS E FOLHA SEMANAL</th>
            </tr>
            <tr>
              <th>Tipo</th>
              <th>Descrição / Colaborador</th>
              <th>Categoria / Função</th>
              <th class="text-right">Valor Mensal Considerado</th>
            </tr>
            ${activeFixedCosts
              .map(
                (c) => `
              <tr>
                <td>Custo Fixo Mensal</td>
                <td class="highlight">${c.name}</td>
                <td>${c.category}</td>
                <td class="text-right">${formatCurrency(c.monthlyAmount)}</td>
              </tr>
            `
              )
              .join('')}
            ${activePayroll
              .map(
                (m) => `
              <tr>
                <td>Folha Semanal (${formatCurrency(m.weeklyAmount)}/sem × 4,3333)</td>
                <td class="highlight">${m.name}</td>
                <td>${m.role}</td>
                <td class="text-right">${formatCurrency(m.weeklyAmount * (52 / 12))}</td>
              </tr>
            `
              )
              .join('')}
          </table>
        `
            : ''
        }
      </body>
    </html>
  `;

  const blob = new Blob(['\ufeff', html], {
    type: 'application/vnd.ms-excel;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = getCleanFilename(
    `ponto_equilibrio_${granularityShort[history.granularity] || 'historico'}`,
    history.periodTitle,
    'xls'
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
