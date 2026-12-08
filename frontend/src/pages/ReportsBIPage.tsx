import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { BiReportData } from '../types';
import { formatCurrency } from '../utils/currency';
import { exportReportToExcel, exportReportToCsv } from '../utils/reportExport';
import { ReportPdfModal } from '../components/ReportPdfModal';
import { OrderDeleteModal } from '../components/OrderDeleteModal';
import { OrderEditModal } from '../components/OrderEditModal';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

function formatDateInput(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const ReportsBIPage: React.FC = () => {
  const todayStr = formatDateInput(new Date());
  const [period, setPeriod] = useState<string>('30d');
  const [startDate, setStartDate] = useState<string>(formatDateInput(new Date(Date.now() - 30 * 86400000)));
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [data, setData] = useState<BiReportData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState<boolean>(false);
  const [orderToDelete, setOrderToDelete] = useState<any | null>(null);
  const [orderIdToEdit, setOrderIdToEdit] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fetchBI = async (p = period, start = startDate, end = endDate) => {
    try {
      setLoading(true);
      let url = `/reports/bi?period=${p}`;
      if (p === 'custom' || (start && end && (p !== 'today' && p !== '7d' && p !== '30d' && p !== 'month' && p !== 'all'))) {
        url = `/reports/bi?startDate=${start}&endDate=${end}`;
      }
      const report = await apiRequest<BiReportData>(url, { forceRefresh: true });
      setData(report);
    } catch (err) {
      console.error('Erro ao carregar dados de BI:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBI(period, startDate, endDate);
  }, []);

  const handlePresetChange = (preset: string) => {
    setPeriod(preset);
    const now = new Date();
    let s = todayStr;
    let e = todayStr;

    if (preset === 'today') {
      s = todayStr;
      e = todayStr;
    } else if (preset === '7d') {
      s = formatDateInput(new Date(Date.now() - 7 * 86400000));
      e = todayStr;
    } else if (preset === '30d') {
      s = formatDateInput(new Date(Date.now() - 30 * 86400000));
      e = todayStr;
    } else if (preset === 'month') {
      s = formatDateInput(new Date(now.getFullYear(), now.getMonth(), 1));
      e = todayStr;
    } else if (preset === 'all') {
      s = '2024-01-01';
      e = todayStr;
    }

    setStartDate(s);
    setEndDate(e);
    fetchBI(preset, s, e);
  };

  const handleCustomDateFilter = (e: React.FormEvent) => {
    e.preventDefault();
    setPeriod('custom');
    fetchBI('custom', startDate, endDate);
  };

  const getDateLabel = (): string => {
    if (period === 'today') return `Hoje (${new Date().toLocaleDateString('pt-BR')})`;
    if (period === '7d') return 'Últimos 7 Dias';
    if (period === '30d') return 'Últimos 30 Dias';
    if (period === 'month') return `Mês Atual (${new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date())})`;
    if (period === 'all') return 'Histórico Completo';

    if (startDate && endDate) {
      const [sy, sm, sd] = startDate.split('-');
      const [ey, em, ed] = endDate.split('-');
      return `${sd}/${sm}/${sy} até ${ed}/${em}/${ey}`;
    }
    return 'Período Personalizado';
  };

  const COLORS = ['#FEBA31', '#F2B705', '#D99A00', '#8C6200', '#BFC0C2'];

  const paymentChartData = data
    ? Object.entries(data.paymentMethods)
        .filter(([_, val]) => val > 0)
        .map(([name, val]) => ({
          name,
          value: val,
        }))
    : [];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Toast Feedback */}
      {feedbackToast && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-medium animate-fade-in shadow-xl ${
            feedbackToast.type === 'success'
              ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
              : 'bg-red-950/80 border-red-500/50 text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base">
              {feedbackToast.type === 'success' ? 'check_circle' : 'error'}
            </span>
            <span>{feedbackToast.text}</span>
          </div>
          <button
            onClick={() => setFeedbackToast(null)}
            className="hover:opacity-75 transition"
          >
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        </div>
      )}

      {/* Header com Título e Botões de Exportação */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-graphite-black border border-surface-container-highest p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-main-gold text-2xl">monitoring</span>
            <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
              Relatórios Gerenciais & BI
            </h1>
          </div>
          <p className="text-xs md:text-sm text-brand-gray mt-1">
            Análise completa de faturamento, ticket médio, conversão e desempenho financeiro.
          </p>
        </div>

        {/* Botões de Exportação (PDF e Excel) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => data && exportReportToExcel(data, getDateLabel())}
            disabled={!data || loading}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-container border border-surface-container-highest hover:border-main-gold text-brand-white hover:text-main-gold text-xs font-semibold transition disabled:opacity-50"
            title="Exportar planilha formatada para Microsoft Excel"
          >
            <span className="material-symbols-outlined text-base text-main-gold">table_view</span>
            <span>Excel (.xls)</span>
          </button>

          <button
            onClick={() => data && exportReportToCsv(data, getDateLabel())}
            disabled={!data || loading}
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-container border border-surface-container-highest hover:border-brand-gray text-brand-gray hover:text-brand-white text-xs font-semibold transition disabled:opacity-50"
            title="Baixar em formato CSV padrão"
          >
            <span className="material-symbols-outlined text-base">file_download</span>
            <span>CSV</span>
          </button>

          <button
            onClick={() => setIsPdfModalOpen(true)}
            disabled={!data || loading}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold transition shadow-gold-glow disabled:opacity-50"
            title="Visualizar e salvar em PDF ou imprimir em folha A4"
          >
            <span className="material-symbols-outlined text-base">picture_as_pdf</span>
            <span>Exportar PDF</span>
          </button>
        </div>
      </div>

      {/* Barra de Filtros: Períodos Rápidos e Seletor de Datas Personalizado */}
      <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Presets Rápidos */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase text-outline mr-1">Período:</span>
          {[
            { id: 'today', label: 'Hoje' },
            { id: '7d', label: '7 Dias' },
            { id: '30d', label: '30 Dias' },
            { id: 'month', label: 'Mês Atual' },
            { id: 'all', label: 'Tudo' },
          ].map((btn) => (
            <button
              key={btn.id}
              onClick={() => handlePresetChange(btn.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                period === btn.id
                  ? 'bg-main-gold text-deep-black font-bold shadow'
                  : 'bg-surface-container-low text-brand-gray hover:text-brand-white hover:bg-surface-container'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        {/* Escolher data específica (Filtro por Data Inicial e Final) */}
        <form onSubmit={handleCustomDateFilter} className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-outline text-[11px] font-semibold uppercase">Filtrar Datas:</span>
          <div className="flex items-center gap-1.5 bg-surface-container-lowest border border-surface-container-highest px-2.5 py-1.5 rounded-lg text-brand-white">
            <span className="text-brand-gray text-[11px]">De:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPeriod('custom');
              }}
              className="bg-transparent text-brand-white text-xs focus:outline-none cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-surface-container-lowest border border-surface-container-highest px-2.5 py-1.5 rounded-lg text-brand-white">
            <span className="text-brand-gray text-[11px]">Até:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPeriod('custom');
              }}
              className="bg-transparent text-brand-white text-xs focus:outline-none cursor-pointer"
            />
          </div>

          <button
            type="submit"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container border border-main-gold/40 hover:bg-main-gold/20 text-main-gold font-bold transition"
            title="Atualizar relatório com as datas selecionadas"
          >
            <span className="material-symbols-outlined text-sm">calendar_month</span>
            <span>Aplicar</span>
          </button>
        </form>
      </div>

      {/* Indicador do Período Atual Ativo */}
      <div className="flex items-center justify-between text-xs text-brand-gray px-1">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-main-gold animate-pulse"></span>
          <span>Exibindo dados de: <strong className="text-brand-white">{getDateLabel()}</strong></span>
        </div>
        {data && (
          <span className="text-outline">
            {data.summary.totalOrders} {data.summary.totalOrders === 1 ? 'ordem encontrada' : 'ordens encontradas'}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center p-20 text-main-gold space-y-3">
          <span className="material-symbols-outlined animate-spin text-4xl">sync</span>
          <p className="text-xs text-brand-gray">Carregando métricas financeiras...</p>
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* Executive Totals Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-graphite-black border border-surface-container-highest p-3.5 rounded-xl space-y-1">
              <span className="text-[10px] font-semibold uppercase text-outline">Total Ordens</span>
              <p className="font-headline font-black text-xl text-brand-white">
                {data.summary.totalOrders}
              </p>
            </div>
            <div className="bg-graphite-black border border-surface-container-highest p-3.5 rounded-xl space-y-1">
              <span className="text-[10px] font-semibold uppercase text-outline">Faturamento Bruto</span>
              <p className="font-headline font-black text-base text-brand-white font-mono">
                {formatCurrency(data.summary.grossRevenue)}
              </p>
            </div>
            <div className="bg-graphite-black border border-surface-container-highest p-3.5 rounded-xl space-y-1">
              <span className="text-[10px] font-semibold uppercase text-color-warning">Descontos</span>
              <p className="font-headline font-black text-base text-color-warning font-mono">
                - {formatCurrency(data.summary.totalDiscounts)}
              </p>
            </div>
            <div className="bg-graphite-black border border-dark-gold/50 p-3.5 rounded-xl space-y-1 shadow-gold-glow">
              <span className="text-[10px] font-bold uppercase text-main-gold">Receita O.S.</span>
              <p className="font-headline font-black text-base text-bright-gold font-mono">
                {formatCurrency(data.summary.netRevenue)}
              </p>
            </div>
            <div className="bg-graphite-black border border-surface-container-highest p-3.5 rounded-xl space-y-1">
              <span className="text-[10px] font-semibold uppercase text-color-success">Recebido</span>
              <p className="font-headline font-black text-base text-color-success font-mono">
                {formatCurrency(data.summary.paidRevenue)}
              </p>
            </div>
            <div className="bg-graphite-black border border-surface-container-highest p-3.5 rounded-xl space-y-1">
              <span className="text-[10px] font-semibold uppercase text-outline">Ticket Médio</span>
              <p className="font-headline font-black text-base text-brand-white font-mono">
                {formatCurrency(data.summary.ticketMedio)}
              </p>
            </div>
          </div>

          {/* Soma Geral (Lava Jato + Outros Serviços) */}
          <div className="bg-graphite-black border-2 border-main-gold/50 bg-gradient-to-r from-main-gold/10 via-transparent to-color-success/10 p-4 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-outline block">
                Lava Jato (O.S.)
              </span>
              <p className="font-headline font-black text-lg text-brand-white font-mono mt-0.5">
                {formatCurrency(data.summary.netRevenue)}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400 block">
                Outros Serviços ({data.extraServices?.totalCount || 0})
              </span>
              <p className="font-headline font-black text-lg text-blue-400 font-mono mt-0.5">
                {formatCurrency(data.extraServices?.totalCharged || 0)}
              </p>
              <span className="text-[10px] text-color-success">
                Lucro líquido: {formatCurrency(data.extraServices?.totalProfit || 0)}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-bright-gold block">
                Soma Geral Faturada
              </span>
              <p className="font-headline font-black text-xl text-bright-gold font-mono mt-0.5">
                {formatCurrency(data.summary.combinedRevenue ?? data.summary.netRevenue)}
              </p>
              <span className="text-[10px] text-brand-gray">O.S. + Outros Serviços</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-color-success block">
                Ganho Geral (O.S. + Lucro Extras)
              </span>
              <p className="font-headline font-black text-xl text-color-success font-mono mt-0.5">
                {formatCurrency(data.summary.combinedProfit ?? data.summary.netRevenue)}
              </p>
              <span className="text-[10px] text-brand-gray">Já descontando custos dos extras</span>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Top Services Bar Chart */}
            <div className="lg:col-span-2 bg-graphite-black border border-surface-container-highest p-5 rounded-xl space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2">
                  <span className="material-symbols-outlined text-main-gold">leaderboard</span>
                  <span>Serviços Mais Rentáveis</span>
                </h3>
              </div>

              <div className="h-64 w-full">
                {data.topServices.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.topServices} layout="vertical" margin={{ left: 40, right: 20 }}>
                      <XAxis type="number" hide />
                      <YAxis dataKey="name" type="category" stroke="#BFC0C2" fontSize={11} width={130} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#151515', borderColor: '#8C6200', borderRadius: '8px', color: '#fff', fontSize: '11px' }}
                        formatter={(val: any) => [formatCurrency(Number(val)), 'Receita Total']}
                      />
                      <Bar dataKey="revenue" fill="#D99A00" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-outline italic">
                    Nenhum serviço registrado neste período
                  </div>
                )}
              </div>
            </div>

            {/* Payment Methods Pie Chart */}
            <div className="bg-graphite-black border border-surface-container-highest p-5 rounded-xl space-y-4 flex flex-col justify-between">
              <h3 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">pie_chart</span>
                <span>Formas de Pagamento</span>
              </h3>

              <div className="h-48 w-full flex items-center justify-center">
                {paymentChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={paymentChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={70}
                        innerRadius={35}
                        paddingAngle={4}
                      >
                        {paymentChartData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ backgroundColor: '#151515', borderColor: '#8C6200', borderRadius: '8px', color: '#fff', fontSize: '11px' }}
                        formatter={(val: any) => [formatCurrency(Number(val)), 'Total']}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-xs text-outline italic">Sem dados no período</p>
                )}
              </div>

              {/* Legend */}
              <div className="grid grid-cols-2 gap-2 text-[10px] text-brand-gray pt-2 border-t border-surface-container-highest">
                {paymentChartData.map((pm, idx) => (
                  <div key={pm.name} className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                    <span className="truncate">{pm.name}: {formatCurrency(pm.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Tabela de Ordens Realizadas no Período */}
          <div className="bg-graphite-black border border-surface-container-highest p-5 rounded-xl space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2">
                  <span className="material-symbols-outlined text-main-gold">format_list_bulleted</span>
                  <span>Ordens de Serviço do Período</span>
                </h3>
                <p className="text-[11px] text-brand-gray">Registros e atendimentos correspondentes ao filtro de datas</p>
              </div>

              <span className="text-xs font-mono font-semibold text-main-gold bg-surface-container px-2.5 py-1 rounded border border-surface-container-highest">
                {data.orders?.length || 0} Registros
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-surface-container-highest text-outline font-semibold uppercase text-[10px]">
                  <tr>
                    <th className="pb-2.5">O.S.</th>
                    <th className="pb-2.5">Data</th>
                    <th className="pb-2.5">Cliente</th>
                    <th className="pb-2.5">Placa / Veículo</th>
                    <th className="pb-2.5">Serviços</th>
                    <th className="pb-2.5 text-right">Valor Total</th>
                    <th className="pb-2.5 text-center">Pagamento</th>
                    <th className="pb-2.5 text-center">Status</th>
                    <th className="pb-2.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-highest/50">
                  {data.orders && data.orders.length > 0 ? (
                    data.orders.map((order) => (
                      <tr key={order.id} className="hover:bg-surface-container/40 transition">
                        <td className="py-2.5 font-mono font-bold text-main-gold">
                          {order.orderNumber}
                        </td>
                        <td className="py-2.5 text-brand-gray whitespace-nowrap text-[11px]">
                          {new Date(order.entryDate).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="py-2.5 font-medium text-brand-white">
                          {order.customerName}
                        </td>
                        <td className="py-2.5 font-mono">
                          <span className="font-bold text-brand-white block">{order.plate}</span>
                          <span className="text-[10px] text-brand-gray">{order.vehicleModel}</span>
                        </td>
                        <td className="py-2.5 text-brand-gray max-w-xs truncate text-[11px]">
                          {order.services}
                        </td>
                        <td className="py-2.5 text-right font-mono font-bold text-brand-white">
                          {formatCurrency(order.finalTotal)}
                        </td>
                        <td className="py-2.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                              order.paymentStatus === 'PAGO'
                                ? 'bg-emerald-950/60 text-color-success border border-emerald-800/60'
                                : 'bg-amber-950/60 text-amber-400 border border-amber-800/60'
                            }`}
                          >
                            {order.paymentStatus === 'PAGO' ? 'Pago' : 'Pendente'}
                          </span>
                        </td>
                        <td className="py-2.5 text-center">
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-semibold uppercase bg-surface-container text-brand-gray border border-surface-container-highest">
                            {order.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setOrderIdToEdit(order.id)}
                              className="p-1.5 bg-surface-container hover:bg-main-gold hover:text-deep-black text-main-gold rounded transition border border-main-gold/30 flex items-center justify-center"
                              title="Editar Ordem de Serviço"
                            >
                              <span className="material-symbols-outlined text-[15px]">edit</span>
                            </button>
                            <button
                              onClick={() => setOrderToDelete(order)}
                              className="p-1.5 bg-red-950/40 hover:bg-red-600 hover:text-white text-red-400 rounded transition border border-red-500/30 flex items-center justify-center"
                              title="Excluir O.S. de Todo o Sistema e Banco de Dados"
                            >
                              <span className="material-symbols-outlined text-[15px]">delete_forever</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-outline italic">
                        Nenhuma ordem de serviço encontrada para este intervalo de datas.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Relatório Separado: Outros Serviços */}
          <div className="bg-graphite-black border border-blue-500/40 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-surface-container-highest bg-surface-container-high flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-blue-400">build_circle</span>
                <div>
                  <h3 className="font-headline font-bold text-sm text-brand-white">
                    Relatório Separado — Outros Serviços (Pintura, Adesivagem, Lâmpadas, Elétrica, etc.)
                  </h3>
                  <p className="text-[11px] text-brand-gray">
                    Custo, venda, mão de obra e lucro líquido dos serviços extras no período
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="text-brand-gray">
                  Custo: <strong className="text-color-error">{formatCurrency(data.extraServices?.totalCost || 0)}</strong>
                </span>
                <span className="text-brand-gray">
                  Venda: <strong className="text-brand-white">{formatCurrency(data.extraServices?.totalSale || 0)}</strong>
                </span>
                <span className="text-brand-gray">
                  Mão de Obra: <strong className="text-blue-400">{formatCurrency(data.extraServices?.totalLabor || 0)}</strong>
                </span>
                <span className="text-brand-gray">
                  Total Cobrado: <strong className="text-brand-white">{formatCurrency(data.extraServices?.totalCharged || 0)}</strong>
                </span>
                <span className="px-2 py-0.5 rounded bg-color-success/15 text-color-success font-bold">
                  Lucro: {formatCurrency(data.extraServices?.totalProfit || 0)}
                </span>
              </div>
            </div>

            {data.extraServices && data.extraServices.byCategory.length > 0 && (
              <div className="p-4 border-b border-surface-container-highest grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {data.extraServices.byCategory.map((cat) => (
                  <div
                    key={cat.categoryId}
                    className="p-3 rounded-lg bg-surface-container-lowest border border-surface-container-highest text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-brand-white">
                      <span>{cat.label}</span>
                      <span className="text-[10px] text-outline">{cat.count}x</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-brand-gray">Cobrado: {formatCurrency(cat.totalCharged)}</span>
                      <span className="text-color-success font-bold">Lucro: {formatCurrency(cat.totalProfit)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-surface-container-highest bg-surface-container text-outline uppercase text-[10px]">
                    <th className="py-2.5 px-4">Data</th>
                    <th className="py-2.5 px-4">Tipo / Descrição</th>
                    <th className="py-2.5 px-4">Cliente / Placa</th>
                    <th className="py-2.5 px-4 text-right">Custo</th>
                    <th className="py-2.5 px-4 text-right">Venda</th>
                    <th className="py-2.5 px-4 text-right">Mão de Obra</th>
                    <th className="py-2.5 px-4 text-right">Cobrado</th>
                    <th className="py-2.5 px-4 text-right">Lucro</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-highest/50">
                  {(!data.extraServices || data.extraServices.items.length === 0) ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-brand-gray">
                        Nenhum serviço extra lançado neste período.
                      </td>
                    </tr>
                  ) : (
                    data.extraServices.items.map((item) => (
                      <tr key={item.id} className="hover:bg-surface-container/30">
                        <td className="py-2.5 px-4 font-mono text-brand-gray">
                          {new Date(item.serviceDate).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="text-[10px] font-bold text-blue-400 block">{item.category}</span>
                          <span className="text-brand-white font-medium">{item.description}</span>
                        </td>
                        <td className="py-2.5 px-4 text-brand-gray">
                          {item.customerName || 'Avulso'}{item.vehiclePlate ? ` • ${item.vehiclePlate}` : ''}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-color-error">
                          {formatCurrency(item.costValue)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-brand-white">
                          {formatCurrency(item.saleValue)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-blue-400">
                          {formatCurrency(item.laborValue)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-brand-white">
                          {formatCurrency(item.totalCharged)}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-bold ${
                            item.profitValue >= 0 ? 'text-bright-gold' : 'text-color-error'
                          }`}
                        >
                          {formatCurrency(item.profitValue)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* Modal de Exclusão Definitiva de O.S. */}
      <OrderDeleteModal
        isOpen={!!orderToDelete}
        order={orderToDelete}
        onClose={() => setOrderToDelete(null)}
        onDeleted={(msg) => {
          setFeedbackToast({
            text: msg || 'Ordem de serviço excluída com sucesso de todo o sistema e do banco de dados.',
            type: 'success',
          });
          setTimeout(() => setFeedbackToast(null), 5000);
          fetchBI(period, startDate, endDate);
        }}
      />

      {/* Modal de Edição Completa de O.S. */}
      <OrderEditModal
        isOpen={!!orderIdToEdit}
        orderId={orderIdToEdit}
        onClose={() => setOrderIdToEdit(null)}
        onUpdated={(msg) => {
          setFeedbackToast({
            text: msg || 'Ordem de serviço atualizada com sucesso!',
            type: 'success',
          });
          setTimeout(() => setFeedbackToast(null), 5000);
          fetchBI(period, startDate, endDate);
        }}
      />

      {/* Modal de Impressão e Download do Relatório PDF */}
      <ReportPdfModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        data={data}
        dateLabel={getDateLabel()}
      />
    </div>
  );
};
