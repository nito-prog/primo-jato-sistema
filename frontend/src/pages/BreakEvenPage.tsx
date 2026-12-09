import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import {
  BreakEvenFixedCost,
  BreakEvenOverviewResponse,
  BreakEvenPayrollMember,
  BreakEvenPeriodMetrics,
} from '../types';
import { formatCurrency } from '../utils/currency';
import { CurrencyInput } from '../components/CurrencyInput';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';

const WEEKS_PER_MONTH = 52 / 12;

export const BreakEvenPage: React.FC = () => {
  const [data, setData] = useState<BreakEvenOverviewResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Custom days input
  const [customDays, setCustomDays] = useState<number>(26);

  // Modal Custo Fixo
  const [costModalOpen, setCostModalOpen] = useState<boolean>(false);
  const [editingCost, setEditingCost] = useState<BreakEvenFixedCost | null>(null);
  const [costName, setCostName] = useState<string>('');
  const [costCategory, setCostCategory] = useState<string>('ESTRUTURAL');
  const [costAmount, setCostAmount] = useState<number>(0);

  // Modal Funcionário (Folha Semanal)
  const [payrollModalOpen, setPayrollModalOpen] = useState<boolean>(false);
  const [editingMember, setEditingMember] = useState<BreakEvenPayrollMember | null>(null);
  const [memberName, setMemberName] = useState<string>('');
  const [memberRole, setMemberRole] = useState<string>('Lavador / Operador');
  const [memberWeeklyAmount, setMemberWeeklyAmount] = useState<number>(0);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 3500);
  };

  const fetchOverview = async (overrideMode?: 'ALL' | 'PAID', overrideDays?: number) => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (overrideMode) params.set('mode', overrideMode);
      if (overrideDays) params.set('operatingDays', String(overrideDays));
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiRequest<BreakEvenOverviewResponse>(`/break-even/overview${qs}`, {
        forceRefresh: true,
      });
      setData(res);
      setCustomDays(res.config.operatingDaysPerMonth);
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao carregar Ponto de Equilíbrio.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const handleUpdateConfig = async (patch: {
    operatingDaysPerMonth?: number;
    revenueMode?: 'ALL' | 'PAID';
  }) => {
    try {
      setSaving(true);
      await apiRequest('/break-even/config', {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      await fetchOverview(patch.revenueMode, patch.operatingDaysPerMonth);
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao salvar configuração.');
    } finally {
      setSaving(false);
    }
  };

  // Fixed Cost CRUD
  const openNewCostModal = () => {
    setEditingCost(null);
    setCostName('');
    setCostCategory('ESTRUTURAL');
    setCostAmount(0);
    setCostModalOpen(true);
  };

  const openEditCostModal = (c: BreakEvenFixedCost) => {
    setEditingCost(c);
    setCostName(c.name);
    setCostCategory(c.category || 'ESTRUTURAL');
    setCostAmount(Number(c.monthlyAmount || 0));
    setCostModalOpen(true);
  };

  const handleSaveCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!costName.trim()) return;
    try {
      setSaving(true);
      if (editingCost) {
        await apiRequest(`/break-even/fixed-costs/${editingCost.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: costName.trim(),
            category: costCategory,
            monthlyAmount: costAmount,
          }),
        });
        showToast('success', 'Custo fixo atualizado!');
      } else {
        await apiRequest('/break-even/fixed-costs', {
          method: 'POST',
          body: JSON.stringify({
            name: costName.trim(),
            category: costCategory,
            monthlyAmount: costAmount,
            active: true,
          }),
        });
        showToast('success', 'Custo fixo adicionado!');
      }
      setCostModalOpen(false);
      await fetchOverview();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao salvar custo fixo.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCostActive = async (c: BreakEvenFixedCost) => {
    try {
      await apiRequest(`/break-even/fixed-costs/${c.id}`, {
        method: 'PUT',
        body: JSON.stringify({ active: !c.active }),
      });
      await fetchOverview();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao atualizar status.');
    }
  };

  const handleDeleteCost = async (c: BreakEvenFixedCost) => {
    if (!window.confirm(`Remover o custo fixo "${c.name}"?`)) return;
    try {
      await apiRequest(`/break-even/fixed-costs/${c.id}`, { method: 'DELETE' });
      showToast('success', 'Custo fixo removido.');
      await fetchOverview();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao remover custo fixo.');
    }
  };

  // Payroll CRUD
  const openNewPayrollModal = () => {
    setEditingMember(null);
    setMemberName('');
    setMemberRole('Lavador / Operador');
    setMemberWeeklyAmount(0);
    setPayrollModalOpen(true);
  };

  const openEditPayrollModal = (m: BreakEvenPayrollMember) => {
    setEditingMember(m);
    setMemberName(m.name);
    setMemberRole(m.role || 'Lavador / Operador');
    setMemberWeeklyAmount(Number(m.weeklyAmount || 0));
    setPayrollModalOpen(true);
  };

  const handleSavePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim()) return;
    try {
      setSaving(true);
      if (editingMember) {
        await apiRequest(`/break-even/payroll/${editingMember.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: memberName.trim(),
            role: memberRole.trim() || 'Operador',
            weeklyAmount: memberWeeklyAmount,
          }),
        });
        showToast('success', 'Funcionário atualizado!');
      } else {
        await apiRequest('/break-even/payroll', {
          method: 'POST',
          body: JSON.stringify({
            name: memberName.trim(),
            role: memberRole.trim() || 'Operador',
            weeklyAmount: memberWeeklyAmount,
            active: true,
          }),
        });
        showToast('success', 'Funcionário adicionado à folha semanal!');
      }
      setPayrollModalOpen(false);
      await fetchOverview();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao salvar funcionário.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePayrollActive = async (m: BreakEvenPayrollMember) => {
    try {
      await apiRequest(`/break-even/payroll/${m.id}`, {
        method: 'PUT',
        body: JSON.stringify({ active: !m.active }),
      });
      await fetchOverview();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao alterar status.');
    }
  };

  const handleDeletePayroll = async (m: BreakEvenPayrollMember) => {
    if (!window.confirm(`Remover "${m.name}" da folha semanal?`)) return;
    try {
      await apiRequest(`/break-even/payroll/${m.id}`, { method: 'DELETE' });
      showToast('success', 'Funcionário removido da folha.');
      await fetchOverview();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao remover funcionário.');
    }
  };

  const renderPeriodCard = (
    title: string,
    icon: string,
    period: BreakEvenPeriodMetrics,
    highlight = false
  ) => {
    const pctVisual = Math.min(100, Math.max(0, period.percentualAtingido));
    const mode = data?.config.revenueMode || 'ALL';
    const b = period.breakdown;

    const osVal = mode === 'PAID' ? b.osPaid : b.osPaid + b.osPending;
    const extraVal = mode === 'PAID' ? b.extraPaid : b.extraPaid + b.extraPending;
    const manualVal = mode === 'PAID' ? b.manualPaid : b.manualPaid + b.manualPending;
    const corpVal =
      mode === 'PAID'
        ? b.corporateFixedPaid
        : b.corporateFixedPaid + b.corporateFixedPending;

    return (
      <div
        className={`bg-graphite-black rounded-xl p-5 flex flex-col justify-between space-y-4 transition shadow-lg ${
          period.atingiuEquilibrio
            ? 'border-2 border-color-success/70 bg-gradient-to-b from-color-success/5 to-transparent'
            : highlight
              ? 'border-2 border-main-gold/70 bg-gradient-to-b from-main-gold/5 to-transparent'
              : 'border border-surface-container-highest'
        }`}
      >
        {/* Header */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-main-gold flex items-center gap-1.5">
              <span className="material-symbols-outlined text-lg">{icon}</span>
              {title}
            </span>
            <span
              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                period.atingiuEquilibrio
                  ? 'bg-color-success/15 text-color-success border-color-success/30'
                  : 'bg-color-warning/15 text-color-warning border-color-warning/30'
              }`}
            >
              {period.atingiuEquilibrio ? 'Meta Atingida' : 'Em Busca da Meta'}
            </span>
          </div>
          <p className="text-[11px] text-brand-gray">{period.label}</p>
        </div>

        {/* Main KPIs */}
        <div className="space-y-3">
          <div className="p-3 rounded-lg bg-surface-container-lowest border border-surface-container-highest">
            <span className="text-[10px] uppercase font-semibold text-outline block">
              Já Faturado no Período
            </span>
            <p className="font-headline font-black text-2xl text-brand-white font-mono mt-0.5">
              {formatCurrency(period.faturado)}
            </p>
            <p className="text-[10px] text-brand-gray mt-1">
              Pago: <strong className="text-color-success">{formatCurrency(b.totalPaid)}</strong>
              {b.totalPending > 0 && (
                <>
                  {' '}• A Receber:{' '}
                  <strong className="text-color-warning">{formatCurrency(b.totalPending)}</strong>
                </>
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-2.5 rounded-lg bg-surface-container border border-surface-container-highest">
              <span className="text-[10px] uppercase font-semibold text-outline block">
                Meta Mínima (Custo Fixo)
              </span>
              <p className="font-mono font-bold text-sm text-brand-white mt-0.5">
                {formatCurrency(period.metaMinima)}
              </p>
            </div>

            {!period.atingiuEquilibrio ? (
              <div className="p-2.5 rounded-lg bg-color-warning/10 border border-color-warning/40">
                <span className="text-[10px] uppercase font-bold text-color-warning block">
                  Falta Faturar
                </span>
                <p className="font-mono font-extrabold text-sm text-color-warning mt-0.5">
                  {formatCurrency(period.faltaFaturar)}
                </p>
              </div>
            ) : (
              <div className="p-2.5 rounded-lg bg-color-success/10 border border-color-success/40">
                <span className="text-[10px] uppercase font-bold text-color-success block">
                  Lucro Acima da Meta
                </span>
                <p className="font-mono font-extrabold text-sm text-color-success mt-0.5">
                  + {formatCurrency(period.excedente)}
                </p>
              </div>
            )}
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-brand-gray font-medium">Progresso do Ponto de Equilíbrio</span>
              <span
                className={`font-mono font-extrabold ${
                  period.atingiuEquilibrio ? 'text-color-success' : 'text-bright-gold'
                }`}
              >
                {period.percentualAtingido.toFixed(1)}%
              </span>
            </div>
            <div className="w-full h-3 bg-surface-container-lowest rounded-full overflow-hidden border border-surface-container-highest">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  period.atingiuEquilibrio
                    ? 'bg-gradient-to-r from-color-success to-emerald-400'
                    : 'bg-gradient-to-r from-dark-gold via-main-gold to-bright-gold'
                }`}
                style={{ width: `${pctVisual}%` }}
              />
            </div>
          </div>
        </div>

        {/* Composição de todo o saldo do sistema */}
        <div className="pt-3 border-t border-surface-container-highest space-y-1 text-[11px]">
          <span className="text-[10px] uppercase font-bold text-outline block mb-1">
            Origem do Saldo Somado:
          </span>
          <div className="flex justify-between text-brand-gray">
            <span>• O.S. Lava Jato ({b.osCount}):</span>
            <span className="font-mono text-brand-white">{formatCurrency(osVal)}</span>
          </div>
          <div className="flex justify-between text-brand-gray">
            <span>• Outros Serviços ({b.extraCount}):</span>
            <span className="font-mono text-brand-white">{formatCurrency(extraVal)}</span>
          </div>
          <div className="flex justify-between text-brand-gray">
            <span>• Receitas Avulsas ({b.manualCount}):</span>
            <span className="font-mono text-brand-white">{formatCurrency(manualVal)}</span>
          </div>
          <div className="flex justify-between text-brand-gray">
            <span>• Mensalidades Empresas ({b.corporateFixedCount}):</span>
            <span className="font-mono text-brand-white">{formatCurrency(corpVal)}</span>
          </div>
        </div>
      </div>
    );
  };

  const chartData = data
    ? [
        {
          periodo: 'Hoje',
          Faturado: data.periods.day.faturado,
          Meta: data.periods.day.metaMinima,
        },
        {
          periodo: 'Semana (Seg-Dom)',
          Faturado: data.periods.week.faturado,
          Meta: data.periods.week.metaMinima,
        },
        {
          periodo: 'Mês Atual',
          Faturado: data.periods.month.faturado,
          Meta: data.periods.month.metaMinima,
        },
      ]
    : [];

  return (
    <div className="space-y-6 pb-12">
      {feedback && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-xl text-sm font-medium border animate-fade-in ${
            feedback.type === 'success'
              ? 'bg-surface-container border-color-success text-color-success'
              : 'bg-surface-container border-color-error text-color-error'
          }`}
        >
          <span className="material-symbols-outlined text-lg">
            {feedback.type === 'success' ? 'check_circle' : 'error'}
          </span>
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-surface-container-highest pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-main-gold text-2xl">monitoring</span>
            <h1 className="font-headline text-2xl md:text-3xl font-bold text-brand-white">
              Ponto de Equilíbrio & Metas
            </h1>
          </div>
          <p className="text-xs md:text-sm text-brand-gray mt-1">
            Cálculo em tempo real somando todo o saldo do sistema (O.S., Outros Serviços, Receitas Avulsas e Faturado Mensal) • Semana de Segunda a Domingo.
          </p>
        </div>

        {/* Controles de Modo de Saldo e Dias Operacionais */}
        {data && (
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Modo de Faturamento */}
            <div className="flex items-center bg-surface-container border border-surface-container-highest rounded-lg p-1 text-xs">
              <button
                type="button"
                onClick={() => handleUpdateConfig({ revenueMode: 'ALL' })}
                className={`px-3 py-1.5 rounded-md font-bold transition ${
                  data.config.revenueMode === 'ALL'
                    ? 'bg-main-gold text-deep-black'
                    : 'text-brand-gray hover:text-brand-white'
                }`}
                title="Soma todas as vendas válidas (Pagas + Pendentes/A Receber)"
              >
                Todo o Saldo (Pago + A Receber)
              </button>
              <button
                type="button"
                onClick={() => handleUpdateConfig({ revenueMode: 'PAID' })}
                className={`px-3 py-1.5 rounded-md font-bold transition ${
                  data.config.revenueMode === 'PAID'
                    ? 'bg-color-success text-deep-black'
                    : 'text-brand-gray hover:text-brand-white'
                }`}
                title="Soma apenas os valores já efetivamente pagos"
              >
                Só Caixa Pago
              </button>
            </div>

            {/* Dias Operacionais no Mês */}
            <div className="flex items-center gap-1.5 bg-surface-container border border-surface-container-highest rounded-lg px-2.5 py-1 text-xs">
              <span className="text-outline font-semibold">Dias/Mês:</span>
              <button
                type="button"
                onClick={() => handleUpdateConfig({ operatingDaysPerMonth: 26 })}
                className={`px-2 py-1 rounded font-bold ${
                  data.config.operatingDaysPerMonth === 26
                    ? 'bg-main-gold text-deep-black'
                    : 'text-brand-gray hover:text-brand-white'
                }`}
              >
                26d
              </button>
              <button
                type="button"
                onClick={() => handleUpdateConfig({ operatingDaysPerMonth: 30 })}
                className={`px-2 py-1 rounded font-bold ${
                  data.config.operatingDaysPerMonth === 30
                    ? 'bg-main-gold text-deep-black'
                    : 'text-brand-gray hover:text-brand-white'
                }`}
              >
                30d
              </button>
              <input
                type="number"
                min={1}
                max={31}
                value={customDays}
                onChange={(e) => setCustomDays(Number(e.target.value) || 26)}
                onBlur={() => {
                  if (customDays >= 1 && customDays <= 31 && customDays !== data.config.operatingDaysPerMonth) {
                    handleUpdateConfig({ operatingDaysPerMonth: customDays });
                  }
                }}
                className="w-12 bg-surface-container-lowest border border-surface-container-highest rounded px-1.5 py-0.5 text-center font-mono text-brand-white"
              />
            </div>

            <button
              type="button"
              onClick={() => fetchOverview()}
              className="p-2 rounded-lg bg-surface-container hover:bg-surface-container-high border border-surface-container-highest text-brand-gray hover:text-brand-white"
              title="Atualizar dados"
            >
              <span className="material-symbols-outlined text-base">refresh</span>
            </button>
          </div>
        )}
      </div>

      {loading && !data ? (
        <div className="py-20 text-center text-main-gold">
          <span className="material-symbols-outlined animate-spin text-4xl">sync</span>
          <p className="text-xs text-brand-gray mt-2">Calculando ponto de equilíbrio...</p>
        </div>
      ) : data ? (
        <>
          {/* 3 Cards Principais: HOJE | ESTA SEMANA (SEG-DOM) | ESTE MÊS */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {renderPeriodCard('Hoje (Meta Diária)', 'today', data.periods.day)}
            {renderPeriodCard('Esta Semana (Seg a Dom)', 'date_range', data.periods.week)}
            {renderPeriodCard('Este Mês (Meta Mensal)', 'calendar_month', data.periods.month, true)}
          </div>

          {/* Resumo da Estrutura de Custos Fixos + Gráfico */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            {/* Resumo Matemático da Operação */}
            <div className="lg:col-span-2 bg-graphite-black border border-surface-container-highest rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-surface-container-highest pb-3">
                <span className="material-symbols-outlined text-main-gold">calculate</span>
                <div>
                  <h2 className="font-headline font-bold text-sm text-brand-white">
                    Composição da Meta de Custo Fixo
                  </h2>
                  <p className="text-[11px] text-brand-gray">
                    Conversão mensal padrão da folha: 52 ÷ 12 = 4,3333 semanas/mês
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between items-center p-2.5 rounded-lg bg-surface-container-lowest">
                  <span className="text-brand-gray">Custos Fixos Estruturais (Mês):</span>
                  <span className="font-mono font-bold text-brand-white">
                    {formatCurrency(data.costsStructure.structuralMonthlyTotal)}
                  </span>
                </div>
                <div className="flex justify-between items-center p-2.5 rounded-lg bg-surface-container-lowest">
                  <span className="text-brand-gray">
                    Folha Semanal ({data.costsStructure.activeEmployeesCount} func. ativos):
                  </span>
                  <span className="font-mono font-bold text-blue-400">
                    {formatCurrency(data.costsStructure.weeklyPayrollTotal)} / sem
                  </span>
                </div>
                <div className="flex justify-between items-center p-2.5 rounded-lg bg-surface-container-lowest">
                  <span className="text-brand-gray">Folha Convertida p/ Mês (× 4,3333):</span>
                  <span className="font-mono font-bold text-brand-white">
                    {formatCurrency(data.costsStructure.monthlyPayrollEquivalent)}
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-main-gold/10 border border-main-gold/40 space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="font-bold uppercase text-main-gold">Custo Fixo Mensal Total:</span>
                    <span className="font-mono font-black text-base text-bright-gold">
                      {formatCurrency(data.costsStructure.totalMonthlyFixedCost)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-brand-gray">
                    <span>Meta Semanal (÷ 4,3333):</span>
                    <strong className="font-mono text-brand-white">
                      {formatCurrency(data.costsStructure.weeklyFixedCost)}
                    </strong>
                  </div>
                  <div className="flex justify-between text-[11px] text-brand-gray">
                    <span>Meta Diária Ref. 26 dias:</span>
                    <strong className="font-mono text-brand-white">
                      {formatCurrency(data.costsStructure.dailyReference26Days)}
                    </strong>
                  </div>
                  <div className="flex justify-between text-[11px] text-brand-gray">
                    <span>Meta Diária Ref. 30 dias:</span>
                    <strong className="font-mono text-brand-white">
                      {formatCurrency(data.costsStructure.dailyReference30Days)}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Gráfico Faturado vs Meta */}
            <div className="lg:col-span-3 bg-graphite-black border border-surface-container-highest rounded-xl p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-surface-container-highest pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-main-gold">bar_chart</span>
                  <h2 className="font-headline font-bold text-sm text-brand-white">
                    Comparativo Visual: Já Faturado vs. Meta Mínima
                  </h2>
                </div>
                <span className="text-[11px] text-outline">
                  Base ativa: {data.config.operatingDaysPerMonth} dias/mês
                </span>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} barGap={8}>
                    <XAxis dataKey="periodo" stroke="#9CA3AF" fontSize={11} />
                    <YAxis
                      stroke="#9CA3AF"
                      fontSize={11}
                      tickFormatter={(v) => `R$${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#141414',
                        borderColor: '#D99A00',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#fff',
                      }}
                      formatter={(val: any) => formatCurrency(Number(val))}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="Faturado" name="Já Faturado" fill="#22A06B" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Meta" name="Meta Mínima (Custo Fixo)" fill="#FEBA31" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Tabelas Editáveis: Custos Fixos Mensais & Folha Semanal */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Custos Fixos Mensais */}
            <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden flex flex-col">
              <div className="p-4 border-b border-surface-container-highest bg-surface-container-high flex items-center justify-between">
                <div>
                  <h3 className="font-headline font-bold text-sm text-brand-white flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-main-gold text-base">domain</span>
                    Custos Fixos Mensais Estruturais
                  </h3>
                  <p className="text-[11px] text-brand-gray">
                    Aluguel, energia, internet e despesas fixas ativas
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openNewCostModal}
                  className="px-3 py-1.5 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-xs flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-sm">add</span>
                  Adicionar Custo
                </button>
              </div>

              <div className="divide-y divide-surface-container-highest/60 flex-1">
                {data.fixedCosts.length === 0 ? (
                  <p className="p-6 text-center text-xs text-outline">
                    Nenhum custo fixo cadastrado.
                  </p>
                ) : (
                  data.fixedCosts.map((c) => (
                    <div
                      key={c.id}
                      className={`p-3.5 flex items-center justify-between gap-3 text-xs transition ${
                        c.active ? 'hover:bg-surface-container/40' : 'opacity-50 bg-surface-container-lowest'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={c.active}
                          onChange={() => handleToggleCostActive(c)}
                          title="Ativar / Desativar este custo no cálculo"
                          className="rounded text-main-gold cursor-pointer"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-brand-white truncate">{c.name}</p>
                          <span className="text-[10px] text-outline uppercase">{c.category}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-sm text-brand-white">
                          {formatCurrency(c.monthlyAmount)}
                          <span className="text-[10px] text-outline font-normal">/mês</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditCostModal(c)}
                          className="p-1 text-brand-gray hover:text-main-gold"
                          title="Editar"
                        >
                          <span className="material-symbols-outlined text-base">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCost(c)}
                          className="p-1 text-brand-gray hover:text-color-error"
                          title="Excluir"
                        >
                          <span className="material-symbols-outlined text-base">delete</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="px-4 py-3 border-t border-surface-container-highest bg-surface-container flex justify-between text-xs font-bold">
                <span className="text-brand-gray">Subtotal Estrutural Ativo:</span>
                <span className="font-mono text-main-gold">
                  {formatCurrency(data.costsStructure.structuralMonthlyTotal)} / mês
                </span>
              </div>
            </div>

            {/* Folha de Pagamento Semanal */}
            <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden flex flex-col">
              <div className="p-4 border-b border-surface-container-highest bg-surface-container-high flex items-center justify-between">
                <div>
                  <h3 className="font-headline font-bold text-sm text-brand-white flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-blue-400 text-base">groups</span>
                    Folha de Pagamento Semanal ({data.costsStructure.activeEmployeesCount} ativos)
                  </h3>
                  <p className="text-[11px] text-brand-gray">
                    Pagamentos semanais convertidos p/ mês por (52 ÷ 12)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openNewPayrollModal}
                  className="px-3 py-1.5 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-xs flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-sm">person_add</span>
                  + Funcionário
                </button>
              </div>

              <div className="divide-y divide-surface-container-highest/60 flex-1 max-h-96 overflow-y-auto">
                {data.payrollMembers.length === 0 ? (
                  <p className="p-6 text-center text-xs text-outline">
                    Nenhum funcionário cadastrado na folha semanal.
                  </p>
                ) : (
                  data.payrollMembers.map((m) => (
                    <div
                      key={m.id}
                      className={`p-3.5 flex items-center justify-between gap-3 text-xs transition ${
                        m.active ? 'hover:bg-surface-container/40' : 'opacity-50 bg-surface-container-lowest'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={m.active}
                          onChange={() => handleTogglePayrollActive(m)}
                          title="Ativar / Desativar funcionário no cálculo"
                          className="rounded text-main-gold cursor-pointer"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-brand-white truncate">{m.name}</p>
                          <span className="text-[10px] text-outline">{m.role}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <span className="font-mono font-bold text-sm text-blue-400 block">
                            {formatCurrency(m.weeklyAmount)}
                            <span className="text-[10px] text-outline font-normal">/sem</span>
                          </span>
                          <span className="font-mono text-[10px] text-brand-gray">
                            ≈ {formatCurrency(m.weeklyAmount * WEEKS_PER_MONTH)}/mês
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openEditPayrollModal(m)}
                          className="p-1 text-brand-gray hover:text-main-gold"
                          title="Editar"
                        >
                          <span className="material-symbols-outlined text-base">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePayroll(m)}
                          className="p-1 text-brand-gray hover:text-color-error"
                          title="Excluir"
                        >
                          <span className="material-symbols-outlined text-base">delete</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="px-4 py-3 border-t border-surface-container-highest bg-surface-container flex flex-wrap justify-between gap-2 text-xs font-bold">
                <span className="text-brand-gray">
                  Total Semanal: <strong className="font-mono text-blue-400">{formatCurrency(data.costsStructure.weeklyPayrollTotal)}</strong>
                </span>
                <span className="font-mono text-main-gold">
                  Base Mensal: {formatCurrency(data.costsStructure.monthlyPayrollEquivalent)}
                </span>
              </div>
            </div>
          </div>
        </>
      ) : null}

      {/* Modal Adicionar / Editar Custo Fixo */}
      {costModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-graphite-black border border-main-gold/50 rounded-xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-surface-container-highest bg-surface-container-high flex items-center justify-between">
              <h3 className="font-headline font-bold text-base text-brand-white">
                {editingCost ? 'Editar Custo Fixo Mensal' : 'Novo Custo Fixo Mensal'}
              </h3>
              <button
                type="button"
                onClick={() => setCostModalOpen(false)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveCost} className="p-5 space-y-4 text-xs">
              <div>
                <label className="text-outline font-semibold block mb-1">Descrição do Custo Fixo *</label>
                <input
                  type="text"
                  required
                  value={costName}
                  onChange={(e) => setCostName(e.target.value)}
                  placeholder="Ex: Aluguel, Energia, Água, Internet, Contador..."
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                />
              </div>
              <div>
                <label className="text-outline font-semibold block mb-1">Categoria</label>
                <select
                  value={costCategory}
                  onChange={(e) => setCostCategory(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                >
                  <option value="ALUGUEL">Aluguel</option>
                  <option value="ENERGIA">Energia Elétrica</option>
                  <option value="AGUA">Água / Saneamento</option>
                  <option value="INTERNET">Internet / Sistemas</option>
                  <option value="CONTABILIDADE">Contabilidade / Impostos Fixos</option>
                  <option value="ESTRUTURAL">Outros Custos Fixos</option>
                </select>
              </div>
              <div>
                <label className="text-outline font-semibold block mb-1">Valor Mensal (R$) *</label>
                <CurrencyInput
                  value={costAmount}
                  onChange={setCostAmount}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white font-mono focus:outline-none focus:border-main-gold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-surface-container-highest">
                <button
                  type="button"
                  onClick={() => setCostModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-surface-container text-brand-gray font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase"
                >
                  {saving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Adicionar / Editar Funcionário na Folha Semanal */}
      {payrollModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-graphite-black border border-main-gold/50 rounded-xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-surface-container-highest bg-surface-container-high flex items-center justify-between">
              <h3 className="font-headline font-bold text-base text-brand-white">
                {editingMember ? 'Editar Funcionário (Folha Semanal)' : 'Adicionar Funcionário à Folha'}
              </h3>
              <button
                type="button"
                onClick={() => setPayrollModalOpen(false)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSavePayroll} className="p-5 space-y-4 text-xs">
              <div>
                <label className="text-outline font-semibold block mb-1">Nome do Funcionário *</label>
                <input
                  type="text"
                  required
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder="Nome do colaborador"
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                />
              </div>
              <div>
                <label className="text-outline font-semibold block mb-1">Função / Cargo</label>
                <input
                  type="text"
                  value={memberRole}
                  onChange={(e) => setMemberRole(e.target.value)}
                  placeholder="Ex: Lavador, Acabamento, Gerente..."
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                />
              </div>
              <div>
                <label className="text-outline font-semibold block mb-1">Pagamento Semanal (R$) *</label>
                <CurrencyInput
                  value={memberWeeklyAmount}
                  onChange={setMemberWeeklyAmount}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white font-mono focus:outline-none focus:border-main-gold"
                />
                <p className="text-[11px] text-brand-gray mt-1">
                  Equivalente mensal (× 4,3333):{' '}
                  <strong className="text-main-gold font-mono">
                    {formatCurrency(memberWeeklyAmount * WEEKS_PER_MONTH)}
                  </strong>
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-surface-container-highest">
                <button
                  type="button"
                  onClick={() => setPayrollModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-surface-container text-brand-gray font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase"
                >
                  {saving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default BreakEvenPage;
