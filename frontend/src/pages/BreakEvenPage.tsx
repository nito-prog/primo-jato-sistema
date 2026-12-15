import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import {
  BreakEvenFixedCost,
  BreakEvenHistoryGranularity,
  BreakEvenHistoryResponse,
  BreakEvenOverviewResponse,
  BreakEvenPayrollMember,
  BreakEvenPeriodMetrics,
} from '../types';
import { formatCurrency } from '../utils/currency';
import { CurrencyInput } from '../components/CurrencyInput';
import { BreakEvenPdfModal } from '../components/BreakEvenPdfModal';
import { exportBreakEvenToExcel } from '../utils/reportExport';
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

  // Histórico & Relatórios (Dias, Semanas, Meses e Anos Anteriores)
  const nowRef = new Date();
  const currentYear = nowRef.getFullYear();
  const currentMonthNum = nowRef.getMonth() + 1;

  const toIsoDate = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const snapDateToMonday = (d: Date) => {
    const jsD = d.getDay();
    const diff = jsD === 0 ? -6 : 1 - jsD;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff, 0, 0, 0, 0);
  };

  const isValidIsoDate = (val: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
    const [y, m, d] = val.split('-').map(Number);
    return y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31;
  };

  const todayIso = toIsoDate(nowRef);
  const currentMondayIso = toIsoDate(snapDateToMonday(nowRef));
  const currentMonthIso = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}`;

  const fifteenDaysAgoIso = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return toIsoDate(d);
  })();

  const eightWeeksAgoMondayIso = (() => {
    const m = snapDateToMonday(new Date());
    m.setDate(m.getDate() - 7 * 7);
    return toIsoDate(m);
  })();

  // Lista das últimas 60 semanas (Seg a Dom) para escolha rápida nos seletores
  const weekOptions = React.useMemo(() => {
    const baseMon = snapDateToMonday(new Date());
    const list: { mondayIso: string; label: string; shortLabel: string }[] = [];
    for (let i = 0; i < 60; i++) {
      const wStart = new Date(
        baseMon.getFullYear(),
        baseMon.getMonth(),
        baseMon.getDate() - i * 7,
        0,
        0,
        0,
        0
      );
      const wEnd = new Date(
        wStart.getFullYear(),
        wStart.getMonth(),
        wStart.getDate() + 6,
        0,
        0,
        0,
        0
      );
      const sFmt = wStart.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
      const eFmt = wEnd.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
      list.push({
        mondayIso: toIsoDate(wStart),
        label:
          i === 0
            ? `Esta Semana (Seg ${sFmt} a Dom ${eFmt})`
            : `Seg ${sFmt} a Dom ${eFmt}`,
        shortLabel: `Seg ${wStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} a Dom ${wEnd.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })}`,
      });
    }
    return list;
  }, []);

  const monthNamesPt = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];

  // Seletores dos 3 Cards Principais exibidos no topo da Tela
  const [screenDay, setScreenDay] = useState<string>(todayIso);
  const [screenWeekMonday, setScreenWeekMonday] = useState<string>(currentMondayIso);
  const [screenMonthYear, setScreenMonthYear] = useState<number>(currentYear);
  const [screenMonthNum, setScreenMonthNum] = useState<number>(currentMonthNum);

  // Filtros do Histórico & Relatórios (PDF / Excel / Tabela na Tela)
  const [histGranularity, setHistGranularity] = useState<BreakEvenHistoryGranularity>('DAYS');
  const [histStartDate, setHistStartDate] = useState<string>(fifteenDaysAgoIso);
  const [histEndDate, setHistEndDate] = useState<string>(todayIso);
  const [histWeekStart, setHistWeekStart] = useState<string>(eightWeeksAgoMondayIso);
  const [histWeekEnd, setHistWeekEnd] = useState<string>(currentMondayIso);
  const [histMonthsMode, setHistMonthsMode] = useState<'SINGLE' | 'RANGE' | 'YEAR'>('RANGE');
  const [histSingleMonthYear, setHistSingleMonthYear] = useState<number>(currentYear);
  const [histSingleMonthNum, setHistSingleMonthNum] = useState<number>(currentMonthNum);
  const [histRangeStartYear, setHistRangeStartYear] = useState<number>(currentYear);
  const [histRangeStartMonth, setHistRangeStartMonth] = useState<number>(1);
  const [histRangeEndYear, setHistRangeEndYear] = useState<number>(currentYear);
  const [histRangeEndMonth, setHistRangeEndMonth] = useState<number>(currentMonthNum);
  const [histYear, setHistYear] = useState<number>(currentYear);
  const [histStartYear, setHistStartYear] = useState<number>(Math.max(2023, currentYear - 3));
  const [histEndYear, setHistEndYear] = useState<number>(currentYear);

  const [historyData, setHistoryData] = useState<BreakEvenHistoryResponse | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [pdfModalOpen, setPdfModalOpen] = useState<boolean>(false);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 3500);
  };

  const fetchOverview = useCallback(
    async (
      overrideMode?: 'ALL' | 'PAID',
      overrideDays?: number,
      overrides?: { refDate?: string; refWeek?: string; refMonth?: string }
    ) => {
      try {
        setLoading(true);
        const params = new URLSearchParams();
        if (overrideMode) params.set('mode', overrideMode);
        if (overrideDays) params.set('operatingDays', String(overrideDays));

        const activeDay = overrides?.refDate ?? screenDay;
        const activeWeek = overrides?.refWeek ?? screenWeekMonday;
        const activeMonth =
          overrides?.refMonth ??
          `${screenMonthYear}-${String(screenMonthNum).padStart(2, '0')}`;

        if (isValidIsoDate(activeDay)) {
          params.set('refDate', activeDay);
        }
        if (isValidIsoDate(activeWeek)) {
          params.set('refWeek', activeWeek);
        }
        if (/^\d{4}-\d{2}$/.test(activeMonth)) {
          params.set('refMonth', activeMonth);
        }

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
    },
    [screenDay, screenWeekMonday, screenMonthYear, screenMonthNum]
  );

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const shiftScreenDay = (deltaDays: number) => {
    if (!isValidIsoDate(screenDay)) {
      setScreenDay(todayIso);
      return;
    }
    const [y, m, d] = screenDay.split('-').map(Number);
    const next = new Date(y, m - 1, d + deltaDays, 0, 0, 0, 0);
    setScreenDay(toIsoDate(next));
  };

  const shiftScreenWeek = (deltaWeeks: number) => {
    if (!isValidIsoDate(screenWeekMonday)) {
      setScreenWeekMonday(currentMondayIso);
      return;
    }
    const [y, m, d] = screenWeekMonday.split('-').map(Number);
    const next = snapDateToMonday(new Date(y, m - 1, d + deltaWeeks * 7, 0, 0, 0, 0));
    setScreenWeekMonday(toIsoDate(next));
  };

  const shiftScreenMonth = (deltaMonths: number) => {
    const d = new Date(screenMonthYear, screenMonthNum - 1 + deltaMonths, 1, 0, 0, 0, 0);
    setScreenMonthYear(d.getFullYear());
    setScreenMonthNum(d.getMonth() + 1);
  };

  const applyDaysPreset = (preset: 'TODAY' | 'YESTERDAY' | 'THIS_MONTH' | 'LAST_MONTH' | number) => {
    const today = new Date();
    if (preset === 'TODAY') {
      const iso = toIsoDate(today);
      setHistStartDate(iso);
      setHistEndDate(iso);
    } else if (preset === 'YESTERDAY') {
      const y = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
      const iso = toIsoDate(y);
      setHistStartDate(iso);
      setHistEndDate(iso);
    } else if (preset === 'THIS_MONTH') {
      const first = new Date(today.getFullYear(), today.getMonth(), 1);
      setHistStartDate(toIsoDate(first));
      setHistEndDate(toIsoDate(today));
    } else if (preset === 'LAST_MONTH') {
      const first = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const last = new Date(today.getFullYear(), today.getMonth(), 0);
      setHistStartDate(toIsoDate(first));
      setHistEndDate(toIsoDate(last));
    } else if (typeof preset === 'number') {
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (preset - 1));
      setHistStartDate(toIsoDate(start));
      setHistEndDate(toIsoDate(today));
    }
  };

  const applyWeeksPreset = (weeksCount: number) => {
    const endMon = snapDateToMonday(new Date());
    const startMon = new Date(
      endMon.getFullYear(),
      endMon.getMonth(),
      endMon.getDate() - (weeksCount - 1) * 7,
      0,
      0,
      0,
      0
    );
    setHistWeekStart(toIsoDate(startMon));
    setHistWeekEnd(toIsoDate(endMon));
  };

  const fetchHistory = useCallback(async () => {
    if (histGranularity === 'DAYS') {
      if (!isValidIsoDate(histStartDate) || !isValidIsoDate(histEndDate)) {
        return;
      }
    }
    if (histGranularity === 'WEEKS') {
      if (!isValidIsoDate(histWeekStart) || !isValidIsoDate(histWeekEnd)) {
        return;
      }
    }

    try {
      setHistoryLoading(true);
      const params = new URLSearchParams();
      params.set('granularity', histGranularity);
      if (data?.config?.revenueMode) {
        params.set('mode', data.config.revenueMode);
      }
      if (data?.config?.operatingDaysPerMonth) {
        params.set('operatingDays', String(data.config.operatingDaysPerMonth));
      }

      if (histGranularity === 'DAYS') {
        params.set('startDate', histStartDate);
        params.set('endDate', histEndDate);
      } else if (histGranularity === 'WEEKS') {
        params.set('startDate', histWeekStart);
        params.set('endDate', histWeekEnd);
      } else if (histGranularity === 'MONTHS') {
        if (histMonthsMode === 'SINGLE') {
          const ym = `${histSingleMonthYear}-${String(histSingleMonthNum).padStart(2, '0')}`;
          params.set('startMonth', ym);
          params.set('endMonth', ym);
        } else if (histMonthsMode === 'RANGE') {
          const sYm = `${histRangeStartYear}-${String(histRangeStartMonth).padStart(2, '0')}`;
          const eYm = `${histRangeEndYear}-${String(histRangeEndMonth).padStart(2, '0')}`;
          params.set('startMonth', sYm);
          params.set('endMonth', eYm);
        } else {
          params.set('year', String(histYear));
        }
      } else if (histGranularity === 'YEARS') {
        const sY = Math.min(histStartYear, histEndYear);
        const eY = Math.max(histStartYear, histEndYear);
        params.set('startYear', String(sY));
        params.set('endYear', String(eY));
      }

      const res = await apiRequest<BreakEvenHistoryResponse>(
        `/break-even/history?${params.toString()}`,
        { forceRefresh: true }
      );
      const safeRows = Array.isArray(res.rows) ? res.rows : [];
      setHistoryData({
        ...res,
        rows: safeRows,
        totals: res.totals || {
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
        },
      });
      setSelectedRowKeys(safeRows.map((r) => r.key));
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao carregar histórico de períodos.');
    } finally {
      setHistoryLoading(false);
    }
  }, [
    histGranularity,
    histStartDate,
    histEndDate,
    histWeekStart,
    histWeekEnd,
    histMonthsMode,
    histSingleMonthYear,
    histSingleMonthNum,
    histRangeStartYear,
    histRangeStartMonth,
    histRangeEndYear,
    histRangeEndMonth,
    histYear,
    histStartYear,
    histEndYear,
    data?.config?.revenueMode,
    data?.config?.operatingDaysPerMonth,
  ]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const effectiveHistoryData = React.useMemo<BreakEvenHistoryResponse | null>(() => {
    if (!historyData) return null;
    const allRows = Array.isArray(historyData.rows) ? historyData.rows : [];
    const chosenRows =
      selectedRowKeys.length > 0
        ? allRows.filter((r) => selectedRowKeys.includes(r.key))
        : [];

    const totalFaturado = chosenRows.reduce((a, r) => a + Number(r.faturado || 0), 0);
    const totalMetaAcumulada = chosenRows.reduce((a, r) => a + Number(r.metaMinima || 0), 0);
    const totalPago = chosenRows.reduce((a, r) => a + Number(r.breakdown?.totalPaid || 0), 0);
    const totalPendente = chosenRows.reduce(
      (a, r) => a + Number(r.breakdown?.totalPending || 0),
      0
    );
    const periodsMetGoal = chosenRows.filter((r) => r.atingiuEquilibrio).length;
    const saldoLiquido = totalFaturado - totalMetaAcumulada;
    const percentualAtingido =
      totalMetaAcumulada > 0 ? (totalFaturado / totalMetaAcumulada) * 100 : 0;

    let customTitle = historyData.periodTitle || 'Período Selecionado';
    if (chosenRows.length === 1) {
      customTitle = chosenRows[0].label;
    } else if (chosenRows.length > 1 && chosenRows.length < allRows.length) {
      const oldest = chosenRows[chosenRows.length - 1].label;
      const newest = chosenRows[0].label;
      customTitle = `${chosenRows.length} períodos selecionados (${oldest} a ${newest})`;
    } else if (chosenRows.length === 0) {
      customTitle = 'Nenhum período marcado';
    }

    return {
      ...historyData,
      periodTitle: customTitle,
      totals: {
        periodsCount: chosenRows.length,
        periodsMetGoal,
        totalFaturado: Number(totalFaturado.toFixed(2)),
        totalPago: Number(totalPago.toFixed(2)),
        totalPendente: Number(totalPendente.toFixed(2)),
        totalMetaAcumulada: Number(totalMetaAcumulada.toFixed(2)),
        faltaAcumulada: Number(Math.max(totalMetaAcumulada - totalFaturado, 0).toFixed(2)),
        excedenteAcumulado: Number(Math.max(totalFaturado - totalMetaAcumulada, 0).toFixed(2)),
        saldoLiquido: Number(saldoLiquido.toFixed(2)),
        percentualAtingido: Number(percentualAtingido.toFixed(2)),
      },
      rows: chosenRows,
    };
  }, [historyData, selectedRowKeys]);

  const toggleRowSelection = (key: string) => {
    setSelectedRowKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const toggleAllRows = () => {
    const allRows = historyData?.rows || [];
    if (selectedRowKeys.length === allRows.length) {
      setSelectedRowKeys([]);
    } else {
      setSelectedRowKeys(allRows.map((r) => r.key));
    }
  };

  const showRowOnTopScreenCard = (rowKey: string) => {
    if (histGranularity === 'DAYS' && isValidIsoDate(rowKey)) {
      setScreenDay(rowKey);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast('success', `Exibindo o dia ${rowKey.split('-').reverse().join('/')} no card principal!`);
    } else if (histGranularity === 'WEEKS' && rowKey.startsWith('W-')) {
      const monIso = rowKey.slice(2);
      if (isValidIsoDate(monIso)) {
        setScreenWeekMonday(monIso);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        showToast('success', 'Exibindo a semana escolhida no card principal!');
      }
    } else if (histGranularity === 'MONTHS' && /^\d{4}-\d{2}$/.test(rowKey)) {
      const [y, m] = rowKey.split('-').map(Number);
      setScreenMonthYear(y);
      setScreenMonthNum(m);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast('success', `Exibindo ${monthNamesPt[m - 1]}/${y} no card principal!`);
    }
  };

  const handleExportExcelReport = () => {
    if (!effectiveHistoryData || effectiveHistoryData.rows.length === 0) {
      showToast('error', 'Selecione pelo menos 1 período na tabela para exportar.');
      return;
    }
    exportBreakEvenToExcel(effectiveHistoryData, data);
    showToast('success', 'Planilha Excel gerada com sucesso!');
  };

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
    highlight = false,
    selectorControl?: React.ReactNode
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
        {/* Header + Seletor do Período Exibido na Tela */}
        <div className="space-y-2">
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
          {selectorControl && <div>{selectorControl}</div>}
          <p className="text-[11px] text-brand-gray font-medium">{period.label}</p>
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
          periodo: screenDay === todayIso ? 'Hoje' : data.periods.day.label,
          Faturado: data.periods.day.faturado,
          Meta: data.periods.day.metaMinima,
        },
        {
          periodo:
            screenWeekMonday === currentMondayIso
              ? 'Esta Semana'
              : 'Semana Selecionada',
          Faturado: data.periods.week.faturado,
          Meta: data.periods.week.metaMinima,
        },
        {
          periodo: data.periods.month.label,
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
              onClick={() => {
                fetchOverview();
                fetchHistory();
              }}
              className="p-2 rounded-lg bg-surface-container hover:bg-surface-container-high border border-surface-container-highest text-brand-gray hover:text-brand-white"
              title="Atualizar dados"
            >
              <span className="material-symbols-outlined text-base">refresh</span>
            </button>

            {/* Atalhos Rápidos de Exportação */}
            <button
              type="button"
              onClick={handleExportExcelReport}
              disabled={!historyData || historyLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-xs font-bold transition disabled:opacity-50"
              title="Exportar relatório do período selecionado em Excel (.xls)"
            >
              <span className="material-symbols-outlined text-sm">table_view</span>
              <span>Excel</span>
            </button>

            <button
              type="button"
              onClick={() => setPdfModalOpen(true)}
              disabled={!historyData || historyLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold transition shadow disabled:opacity-50"
              title="Abrir relatório A4 para imprimir ou salvar como PDF"
            >
              <span className="material-symbols-outlined text-sm">picture_as_pdf</span>
              <span>Relatório PDF</span>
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
          {/* 3 Cards Principais com Escolha de Dia, Semana e Mês na Tela */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {renderPeriodCard(
              screenDay === todayIso ? 'Hoje (Meta Diária)' : 'Dia Escolhido (Meta Diária)',
              'today',
              data.periods.day,
              false,
              <div className="flex items-center gap-1.5 bg-surface-container-lowest border border-surface-container-highest rounded-lg p-1 text-xs">
                <button
                  type="button"
                  onClick={() => shiftScreenDay(-1)}
                  className="p-1 rounded hover:bg-surface-container text-brand-gray hover:text-brand-white"
                  title="Dia anterior"
                >
                  <span className="material-symbols-outlined text-sm leading-none">
                    chevron_left
                  </span>
                </button>
                <input
                  type="date"
                  value={screenDay}
                  onChange={(e) => {
                    if (e.target.value) setScreenDay(e.target.value);
                  }}
                  className="flex-1 bg-transparent text-brand-white font-mono text-xs text-center focus:outline-none cursor-pointer"
                  title="Escolher dia para exibir na tela"
                />
                <button
                  type="button"
                  onClick={() => shiftScreenDay(1)}
                  className="p-1 rounded hover:bg-surface-container text-brand-gray hover:text-brand-white"
                  title="Próximo dia"
                >
                  <span className="material-symbols-outlined text-sm leading-none">
                    chevron_right
                  </span>
                </button>
                {screenDay !== todayIso && (
                  <button
                    type="button"
                    onClick={() => setScreenDay(todayIso)}
                    className="px-2 py-0.5 rounded bg-main-gold/20 text-main-gold font-bold text-[10px] hover:bg-main-gold/30"
                  >
                    Hoje
                  </button>
                )}
              </div>
            )}

            {renderPeriodCard(
              screenWeekMonday === currentMondayIso
                ? 'Esta Semana (Seg a Dom)'
                : 'Semana Escolhida (Seg a Dom)',
              'date_range',
              data.periods.week,
              false,
              <div className="flex items-center gap-1 bg-surface-container-lowest border border-surface-container-highest rounded-lg p-1 text-xs">
                <button
                  type="button"
                  onClick={() => shiftScreenWeek(-1)}
                  className="p-1 rounded hover:bg-surface-container text-brand-gray hover:text-brand-white"
                  title="Semana anterior"
                >
                  <span className="material-symbols-outlined text-sm leading-none">
                    chevron_left
                  </span>
                </button>
                <select
                  value={screenWeekMonday}
                  onChange={(e) => setScreenWeekMonday(e.target.value)}
                  className="flex-1 min-w-0 bg-surface-container-lowest text-brand-white font-semibold text-[11px] px-1 py-0.5 rounded focus:outline-none truncate cursor-pointer"
                  title="Escolher semana (Segunda a Domingo) para exibir na tela"
                >
                  {!weekOptions.some((w) => w.mondayIso === screenWeekMonday) && (
                    <option value={screenWeekMonday}>Semana de {screenWeekMonday}</option>
                  )}
                  {weekOptions.map((w) => (
                    <option key={w.mondayIso} value={w.mondayIso}>
                      {w.shortLabel}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => shiftScreenWeek(1)}
                  className="p-1 rounded hover:bg-surface-container text-brand-gray hover:text-brand-white"
                  title="Próxima semana"
                >
                  <span className="material-symbols-outlined text-sm leading-none">
                    chevron_right
                  </span>
                </button>
                {screenWeekMonday !== currentMondayIso && (
                  <button
                    type="button"
                    onClick={() => setScreenWeekMonday(currentMondayIso)}
                    className="px-2 py-0.5 rounded bg-main-gold/20 text-main-gold font-bold text-[10px] hover:bg-main-gold/30 shrink-0"
                  >
                    Atual
                  </button>
                )}
              </div>
            )}

            {renderPeriodCard(
              `${screenMonthYear}-${String(screenMonthNum).padStart(2, '0')}` === currentMonthIso
                ? 'Este Mês (Meta Mensal)'
                : 'Mês Escolhido (Meta Mensal)',
              'calendar_month',
              data.periods.month,
              true,
              <div className="flex items-center gap-1 bg-surface-container-lowest border border-surface-container-highest rounded-lg p-1 text-xs">
                <button
                  type="button"
                  onClick={() => shiftScreenMonth(-1)}
                  className="p-1 rounded hover:bg-surface-container text-brand-gray hover:text-brand-white"
                  title="Mês anterior"
                >
                  <span className="material-symbols-outlined text-sm leading-none">
                    chevron_left
                  </span>
                </button>
                <select
                  value={screenMonthNum}
                  onChange={(e) => setScreenMonthNum(Number(e.target.value))}
                  className="flex-1 bg-surface-container-lowest text-brand-white font-semibold text-xs px-1 py-0.5 rounded focus:outline-none cursor-pointer"
                  title="Escolher mês"
                >
                  {monthNamesPt.map((mName, idx) => (
                    <option key={mName} value={idx + 1}>
                      {mName}
                    </option>
                  ))}
                </select>
                <select
                  value={screenMonthYear}
                  onChange={(e) => setScreenMonthYear(Number(e.target.value))}
                  className="bg-surface-container-lowest text-brand-white font-mono font-semibold text-xs px-1 py-0.5 rounded focus:outline-none cursor-pointer"
                  title="Escolher ano"
                >
                  {Array.from({ length: 7 }, (_, i) => currentYear - 4 + i).map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => shiftScreenMonth(1)}
                  className="p-1 rounded hover:bg-surface-container text-brand-gray hover:text-brand-white"
                  title="Próximo mês"
                >
                  <span className="material-symbols-outlined text-sm leading-none">
                    chevron_right
                  </span>
                </button>
                {(screenMonthYear !== currentYear || screenMonthNum !== currentMonthNum) && (
                  <button
                    type="button"
                    onClick={() => {
                      setScreenMonthYear(currentYear);
                      setScreenMonthNum(currentMonthNum);
                    }}
                    className="px-2 py-0.5 rounded bg-main-gold/20 text-main-gold font-bold text-[10px] hover:bg-main-gold/30 shrink-0"
                  >
                    Atual
                  </button>
                )}
              </div>
            )}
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

          {/* SEÇÃO DE HISTÓRICO & RELATÓRIOS (DIAS, SEMANAS, MESES E ANOS ANTERIORES) */}
          <div
            id="historico-ponto-equilibrio"
            className="bg-graphite-black border border-main-gold/30 rounded-xl overflow-hidden shadow-lg"
          >
            {/* Cabeçalho da Seção + Botões de Exportação PDF e Excel */}
            <div className="p-4 sm:p-5 bg-surface-container-high border-b border-surface-container-highest flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-main-gold">history_edu</span>
                  <h2 className="font-headline font-bold text-base sm:text-lg text-brand-white">
                    Escolher Dias, Semanas, Meses ou Anos (Tela, PDF e Excel)
                  </h2>
                </div>
                <p className="text-xs text-brand-gray mt-0.5">
                  Escolha abaixo o intervalo ou marque na tabela exatamente quais dias, semanas (Seg–Dom), meses ou anos deseja somar na tela e gerar em PDF ou Excel.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleExportExcelReport}
                  disabled={
                    !effectiveHistoryData ||
                    effectiveHistoryData.rows.length === 0 ||
                    historyLoading
                  }
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-xs font-bold transition disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-base">table_view</span>
                  <span>Exportar Excel ({effectiveHistoryData?.rows.length || 0})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPdfModalOpen(true)}
                  disabled={
                    !effectiveHistoryData ||
                    effectiveHistoryData.rows.length === 0 ||
                    historyLoading
                  }
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold transition shadow disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-base">picture_as_pdf</span>
                  <span>Gerar Relatório PDF ({effectiveHistoryData?.rows.length || 0})</span>
                </button>
              </div>
            </div>

            {/* Abas de Granularidade + Seletores de Datas / Semanas / Meses / Anos */}
            <div className="p-4 bg-surface-container border-b border-surface-container-highest space-y-3">
              {/* 4 Abas: Dias | Semanas | Meses | Anos */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 bg-surface-container-lowest p-1 rounded-lg border border-surface-container-highest">
                  {(
                    [
                      { id: 'DAYS', label: 'Escolher Dias', icon: 'today' },
                      { id: 'WEEKS', label: 'Escolher Semanas', icon: 'date_range' },
                      { id: 'MONTHS', label: 'Escolher Mês / Meses', icon: 'calendar_month' },
                      { id: 'YEARS', label: 'Escolher Anos', icon: 'event_note' },
                    ] as { id: BreakEvenHistoryGranularity; label: string; icon: string }[]
                  ).map((tab) => {
                    const active = histGranularity === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setHistGranularity(tab.id)}
                        className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-bold transition ${
                          active
                            ? 'bg-main-gold text-deep-black shadow'
                            : 'text-brand-gray hover:text-brand-white hover:bg-surface-container'
                        }`}
                      >
                        <span className="material-symbols-outlined text-sm">{tab.icon}</span>
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Filtros Dinâmicos Sempre Visíveis por Aba */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs pt-1">
                {histGranularity === 'DAYS' && (
                  <>
                    <div className="flex flex-wrap items-center gap-2 bg-surface-container-lowest px-3 py-1.5 rounded-lg border border-main-gold/40">
                      <span className="text-main-gold font-bold">De:</span>
                      <input
                        type="date"
                        value={histStartDate}
                        onChange={(e) => setHistStartDate(e.target.value)}
                        className="bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-brand-white font-mono text-xs focus:outline-none focus:border-main-gold"
                      />
                      <span className="text-main-gold font-bold">Até:</span>
                      <input
                        type="date"
                        value={histEndDate}
                        onChange={(e) => setHistEndDate(e.target.value)}
                        className="bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-brand-white font-mono text-xs focus:outline-none focus:border-main-gold"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-1 bg-surface-container-lowest p-1 rounded-lg border border-surface-container-highest">
                      <button
                        type="button"
                        onClick={() => applyDaysPreset('TODAY')}
                        className="px-2.5 py-1 rounded font-semibold text-brand-gray hover:text-brand-white hover:bg-surface-container"
                      >
                        Hoje
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDaysPreset('YESTERDAY')}
                        className="px-2.5 py-1 rounded font-semibold text-brand-gray hover:text-brand-white hover:bg-surface-container"
                      >
                        Ontem
                      </button>
                      {[7, 15, 30].map((dCount) => (
                        <button
                          key={dCount}
                          type="button"
                          onClick={() => applyDaysPreset(dCount)}
                          className="px-2.5 py-1 rounded font-semibold text-brand-gray hover:text-brand-white hover:bg-surface-container"
                        >
                          Últimos {dCount}d
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => applyDaysPreset('THIS_MONTH')}
                        className="px-2.5 py-1 rounded font-semibold text-brand-gray hover:text-brand-white hover:bg-surface-container"
                      >
                        Este Mês
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDaysPreset('LAST_MONTH')}
                        className="px-2.5 py-1 rounded font-semibold text-brand-gray hover:text-brand-white hover:bg-surface-container"
                      >
                        Mês Passado
                      </button>
                    </div>
                  </>
                )}

                {histGranularity === 'WEEKS' && (
                  <>
                    <div className="flex flex-wrap items-center gap-2 bg-surface-container-lowest px-3 py-1.5 rounded-lg border border-main-gold/40">
                      <span className="text-main-gold font-bold">Da Semana:</span>
                      <select
                        value={histWeekStart}
                        onChange={(e) => setHistWeekStart(e.target.value)}
                        className="bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-brand-white font-semibold text-xs focus:outline-none focus:border-main-gold"
                      >
                        {weekOptions.map((w) => (
                          <option key={w.mondayIso} value={w.mondayIso}>
                            {w.label}
                          </option>
                        ))}
                      </select>

                      <span className="text-main-gold font-bold">Até a Semana:</span>
                      <select
                        value={histWeekEnd}
                        onChange={(e) => setHistWeekEnd(e.target.value)}
                        className="bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-brand-white font-semibold text-xs focus:outline-none focus:border-main-gold"
                      >
                        {weekOptions.map((w) => (
                          <option key={w.mondayIso} value={w.mondayIso}>
                            {w.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 bg-surface-container-lowest p-1 rounded-lg border border-surface-container-highest">
                      <button
                        type="button"
                        onClick={() => applyWeeksPreset(1)}
                        className="px-2.5 py-1 rounded font-semibold text-brand-gray hover:text-brand-white hover:bg-surface-container"
                      >
                        Só Esta Semana
                      </button>
                      {[4, 8, 12, 24].map((wCount) => (
                        <button
                          key={wCount}
                          type="button"
                          onClick={() => applyWeeksPreset(wCount)}
                          className="px-2.5 py-1 rounded font-semibold text-brand-gray hover:text-brand-white hover:bg-surface-container"
                        >
                          Últimas {wCount} sem.
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {histGranularity === 'MONTHS' && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="flex items-center gap-1 bg-surface-container-lowest p-1 rounded-lg border border-surface-container-highest">
                      <button
                        type="button"
                        onClick={() => setHistMonthsMode('SINGLE')}
                        className={`px-2.5 py-1 rounded font-bold transition ${
                          histMonthsMode === 'SINGLE'
                            ? 'bg-main-gold/20 text-main-gold border border-main-gold/40'
                            : 'text-brand-gray hover:text-brand-white'
                        }`}
                      >
                        1 Mês Específico
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistMonthsMode('RANGE')}
                        className={`px-2.5 py-1 rounded font-bold transition ${
                          histMonthsMode === 'RANGE'
                            ? 'bg-main-gold/20 text-main-gold border border-main-gold/40'
                            : 'text-brand-gray hover:text-brand-white'
                        }`}
                      >
                        Intervalo de Meses
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistMonthsMode('YEAR')}
                        className={`px-2.5 py-1 rounded font-bold transition ${
                          histMonthsMode === 'YEAR'
                            ? 'bg-main-gold/20 text-main-gold border border-main-gold/40'
                            : 'text-brand-gray hover:text-brand-white'
                        }`}
                      >
                        Ano Inteiro
                      </button>
                    </div>

                    {histMonthsMode === 'SINGLE' && (
                      <div className="flex items-center gap-2 bg-surface-container-lowest px-3 py-1.5 rounded-lg border border-main-gold/40">
                        <span className="text-main-gold font-bold">Mês:</span>
                        <select
                          value={histSingleMonthNum}
                          onChange={(e) => setHistSingleMonthNum(Number(e.target.value))}
                          className="bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-brand-white font-semibold"
                        >
                          {monthNamesPt.map((mName, idx) => (
                            <option key={mName} value={idx + 1}>
                              {mName}
                            </option>
                          ))}
                        </select>
                        <select
                          value={histSingleMonthYear}
                          onChange={(e) => setHistSingleMonthYear(Number(e.target.value))}
                          className="bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-brand-white font-mono font-semibold"
                        >
                          {Array.from({ length: 7 }, (_, i) => currentYear - 4 + i).map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {histMonthsMode === 'RANGE' && (
                      <div className="flex flex-wrap items-center gap-2 bg-surface-container-lowest px-3 py-1.5 rounded-lg border border-main-gold/40">
                        <span className="text-main-gold font-bold">De:</span>
                        <select
                          value={histRangeStartMonth}
                          onChange={(e) => setHistRangeStartMonth(Number(e.target.value))}
                          className="bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-brand-white font-semibold"
                        >
                          {monthNamesPt.map((mName, idx) => (
                            <option key={mName} value={idx + 1}>
                              {mName}
                            </option>
                          ))}
                        </select>
                        <select
                          value={histRangeStartYear}
                          onChange={(e) => setHistRangeStartYear(Number(e.target.value))}
                          className="bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-brand-white font-mono font-semibold"
                        >
                          {Array.from({ length: 7 }, (_, i) => currentYear - 4 + i).map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>

                        <span className="text-main-gold font-bold">Até:</span>
                        <select
                          value={histRangeEndMonth}
                          onChange={(e) => setHistRangeEndMonth(Number(e.target.value))}
                          className="bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-brand-white font-semibold"
                        >
                          {monthNamesPt.map((mName, idx) => (
                            <option key={mName} value={idx + 1}>
                              {mName}
                            </option>
                          ))}
                        </select>
                        <select
                          value={histRangeEndYear}
                          onChange={(e) => setHistRangeEndYear(Number(e.target.value))}
                          className="bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-brand-white font-mono font-semibold"
                        >
                          {Array.from({ length: 7 }, (_, i) => currentYear - 4 + i).map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {histMonthsMode === 'YEAR' && (
                      <select
                        value={histYear}
                        onChange={(e) => setHistYear(Number(e.target.value))}
                        className="bg-surface-container-lowest border border-main-gold/40 rounded-lg px-3 py-1.5 text-brand-white font-bold focus:outline-none focus:border-main-gold"
                      >
                        {Array.from({ length: 7 }, (_, idx) => currentYear - 4 + idx).map((yr) => (
                          <option key={yr} value={yr}>
                            Todos os Meses de {yr}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                {histGranularity === 'YEARS' && (
                  <div className="flex flex-wrap items-center gap-2 bg-surface-container-lowest px-3 py-1.5 rounded-lg border border-main-gold/40">
                    <span className="text-main-gold font-bold">De:</span>
                    <select
                      value={histStartYear}
                      onChange={(e) => setHistStartYear(Number(e.target.value))}
                      className="bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-brand-white font-mono"
                    >
                      {Array.from({ length: 8 }, (_, idx) => currentYear - 6 + idx).map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                    <span className="text-main-gold font-bold">Até:</span>
                    <select
                      value={histEndYear}
                      onChange={(e) => setHistEndYear(Number(e.target.value))}
                      className="bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-brand-white font-mono"
                    >
                      {Array.from({ length: 8 }, (_, idx) => currentYear - 6 + idx).map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Resumo Consolidado + Tabela do Histórico */}
            {historyLoading && !historyData ? (
              <div className="py-12 text-center text-main-gold">
                <span className="material-symbols-outlined animate-spin text-3xl">sync</span>
                <p className="text-xs text-brand-gray mt-2">Carregando histórico do período...</p>
              </div>
            ) : historyData && effectiveHistoryData ? (
              <div className="p-4 sm:p-5 space-y-4">
                {/* 4 Cards Consolidados (Calculados sobre os itens marcados na tela) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest">
                    <span className="text-[10px] uppercase tracking-wider text-outline font-bold">
                      Total Faturado ({effectiveHistoryData.totals.periodsCount} selecionado(s))
                    </span>
                    <p className="font-mono text-lg font-black text-brand-white mt-0.5">
                      {formatCurrency(effectiveHistoryData.totals.totalFaturado)}
                    </p>
                    <p className="text-[11px] text-brand-gray mt-0.5">
                      Pago:{' '}
                      <strong className="text-color-success">
                        {formatCurrency(effectiveHistoryData.totals.totalPago)}
                      </strong>{' '}
                      • A rec.:{' '}
                      <strong className="text-amber-400">
                        {formatCurrency(effectiveHistoryData.totals.totalPendente)}
                      </strong>
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest">
                    <span className="text-[10px] uppercase tracking-wider text-outline font-bold">
                      Meta Mínima Acumulada
                    </span>
                    <p className="font-mono text-lg font-black text-main-gold mt-0.5">
                      {formatCurrency(effectiveHistoryData.totals.totalMetaAcumulada)}
                    </p>
                    <p
                      className="text-[11px] text-brand-gray mt-0.5 truncate"
                      title={effectiveHistoryData.periodTitle}
                    >
                      {effectiveHistoryData.periodTitle}
                    </p>
                  </div>

                  <div
                    className={`p-3.5 rounded-xl border ${
                      effectiveHistoryData.totals.saldoLiquido >= 0
                        ? 'bg-color-success/10 border-color-success/30'
                        : 'bg-amber-500/10 border-amber-500/30'
                    }`}
                  >
                    <span className="text-[10px] uppercase tracking-wider text-outline font-bold">
                      {effectiveHistoryData.totals.saldoLiquido >= 0
                        ? 'Lucro Acima da Meta Acumulada'
                        : 'Faltou p/ Meta Acumulada'}
                    </span>
                    <p
                      className={`font-mono text-lg font-black mt-0.5 ${
                        effectiveHistoryData.totals.saldoLiquido >= 0
                          ? 'text-color-success'
                          : 'text-amber-400'
                      }`}
                    >
                      {effectiveHistoryData.totals.saldoLiquido >= 0 ? '+ ' : '- '}
                      {formatCurrency(Math.abs(effectiveHistoryData.totals.saldoLiquido))}
                    </p>
                    <p className="text-[11px] text-brand-gray mt-0.5">
                      Média atingida:{' '}
                      <strong className="text-brand-white">
                        {effectiveHistoryData.totals.percentualAtingido.toFixed(1)}%
                      </strong>
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest">
                    <span className="text-[10px] uppercase tracking-wider text-outline font-bold">
                      Períodos com Meta Batida
                    </span>
                    <p className="font-mono text-lg font-black text-brand-white mt-0.5">
                      {effectiveHistoryData.totals.periodsMetGoal}{' '}
                      <span className="text-xs font-normal text-brand-gray">
                        de {effectiveHistoryData.totals.periodsCount}
                      </span>
                    </p>
                    <p className="text-[11px] text-brand-gray mt-0.5">
                      Taxa de sucesso:{' '}
                      <strong className="text-main-gold">
                        {effectiveHistoryData.totals.periodsCount > 0
                          ? (
                              (effectiveHistoryData.totals.periodsMetGoal /
                                effectiveHistoryData.totals.periodsCount) *
                              100
                            ).toFixed(0)
                          : 0}
                        %
                      </strong>
                    </p>
                  </div>
                </div>

                {/* Barra de controle de seleção das linhas */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                  <div className="text-brand-gray">
                    Marcados para soma na tela e relatório:{' '}
                    <strong className="text-main-gold">{selectedRowKeys.length}</strong> de{' '}
                    <strong>{historyData.rows.length}</strong> período(s) listado(s).
                  </div>
                  <button
                    type="button"
                    onClick={toggleAllRows}
                    className="text-xs font-bold text-main-gold hover:underline"
                  >
                    {selectedRowKeys.length === historyData.rows.length
                      ? 'Desmarcar Todos'
                      : 'Marcar Todos'}
                  </button>
                </div>

                {/* Tabela Detalhada dos Períodos */}
                <div className="overflow-x-auto rounded-xl border border-surface-container-highest">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-surface-container-high text-outline uppercase text-[10px] tracking-wider border-b border-surface-container-highest">
                        <th className="py-3 px-3 w-9 text-center">
                          <input
                            type="checkbox"
                            checked={
                              historyData.rows.length > 0 &&
                              selectedRowKeys.length === historyData.rows.length
                            }
                            onChange={toggleAllRows}
                            className="rounded text-main-gold cursor-pointer"
                            title="Marcar ou desmarcar todos os períodos"
                          />
                        </th>
                        <th className="py-3 px-3 font-bold">Período</th>
                        <th className="py-3 px-3 text-right font-bold">O.S. Lava Jato</th>
                        <th className="py-3 px-3 text-right font-bold">Outros Serv.</th>
                        <th className="py-3 px-3 text-right font-bold">Rec. / Mensal.</th>
                        <th className="py-3 px-3 text-right font-bold text-brand-white">
                          Já Faturado
                        </th>
                        <th className="py-3 px-3 text-right font-bold">Meta Mínima</th>
                        <th className="py-3 px-3 text-right font-bold">Faltou / Excedente</th>
                        <th className="py-3 px-3.5 text-center font-bold">Progresso</th>
                        {histGranularity !== 'YEARS' && (
                          <th className="py-3 px-2.5 text-center font-bold">Tela</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-container-highest/60">
                      {historyData.rows.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-8 text-center text-outline">
                            Nenhum período encontrado para o filtro selecionado.
                          </td>
                        </tr>
                      ) : (
                        historyData.rows.map((row) => {
                          const isChecked = selectedRowKeys.includes(row.key);
                          const mode = historyData.revenueMode;
                          const b = row.breakdown;
                          const osVal = mode === 'PAID' ? b.osPaid : b.osPaid + b.osPending;
                          const extraVal =
                            mode === 'PAID' ? b.extraPaid : b.extraPaid + b.extraPending;
                          const otherVal =
                            mode === 'PAID'
                              ? b.manualPaid + b.corporateFixedPaid
                              : b.manualPaid +
                                b.manualPending +
                                b.corporateFixedPaid +
                                b.corporateFixedPending;
                          const pctBar = Math.min(100, Math.max(0, row.percentualAtingido));

                          return (
                            <tr
                              key={row.key}
                              className={`transition ${
                                isChecked
                                  ? 'hover:bg-surface-container/50'
                                  : 'opacity-45 bg-surface-container-lowest/60 hover:opacity-75'
                              }`}
                            >
                              <td className="py-3 px-3 text-center">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleRowSelection(row.key)}
                                  className="rounded text-main-gold cursor-pointer"
                                  title="Incluir este período na soma da tela e no PDF/Excel"
                                />
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <div className="font-bold text-brand-white">{row.label}</div>
                                {row.subLabel && (
                                  <div className="text-[10px] text-outline">{row.subLabel}</div>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right font-mono text-brand-gray whitespace-nowrap">
                                {formatCurrency(osVal)}
                                <span className="text-[10px] text-outline ml-1">({b.osCount})</span>
                              </td>
                              <td className="py-3 px-3 text-right font-mono text-brand-gray whitespace-nowrap">
                                {formatCurrency(extraVal)}
                                <span className="text-[10px] text-outline ml-1">
                                  ({b.extraCount})
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right font-mono text-brand-gray whitespace-nowrap">
                                {formatCurrency(otherVal)}
                              </td>
                              <td className="py-3 px-3 text-right whitespace-nowrap">
                                <div className="font-mono font-bold text-brand-white">
                                  {formatCurrency(row.faturado)}
                                </div>
                                {b.totalPending > 0 && (
                                  <div className="text-[10px] text-amber-400 font-mono">
                                    A rec: {formatCurrency(b.totalPending)}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right font-mono text-brand-gray whitespace-nowrap">
                                {formatCurrency(row.metaMinima)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-bold whitespace-nowrap">
                                {row.atingiuEquilibrio ? (
                                  <span className="text-color-success">
                                    + {formatCurrency(row.excedente)}
                                  </span>
                                ) : (
                                  <span className="text-amber-400">
                                    - {formatCurrency(row.faltaFaturar)}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3.5 min-w-[130px]">
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                      row.atingiuEquilibrio
                                        ? 'bg-color-success/20 text-color-success'
                                        : 'bg-amber-500/15 text-amber-400'
                                    }`}
                                  >
                                    {row.atingiuEquilibrio ? 'META BATIDA' : 'ABAIXO'}
                                  </span>
                                  <span className="font-mono text-[11px] font-bold text-brand-white">
                                    {row.percentualAtingido.toFixed(1)}%
                                  </span>
                                </div>
                                <div className="w-full h-1.5 bg-surface-container-highest rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      row.atingiuEquilibrio ? 'bg-color-success' : 'bg-main-gold'
                                    }`}
                                    style={{ width: `${pctBar}%` }}
                                  />
                                </div>
                              </td>
                              {histGranularity !== 'YEARS' && (
                                <td className="py-3 px-2.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() => showRowOnTopScreenCard(row.key)}
                                    className="p-1.5 rounded-lg bg-surface-container hover:bg-main-gold/20 text-brand-gray hover:text-main-gold transition"
                                    title="Exibir este período no Card Principal do topo da tela"
                                  >
                                    <span className="material-symbols-outlined text-sm leading-none">
                                      visibility
                                    </span>
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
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

      {/* Modal de Visualização / Impressão A4 em PDF do Ponto de Equilíbrio */}
      <BreakEvenPdfModal
        isOpen={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        history={effectiveHistoryData}
        overview={data}
      />
    </div>
  );
};

export default BreakEvenPage;
