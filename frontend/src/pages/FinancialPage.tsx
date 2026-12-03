import React, { useEffect, useState, useMemo } from 'react';
import { apiRequest } from '../services/api';
import { Expense, ExpenseCategory, FinancialSummary } from '../types';
import { formatCurrency } from '../utils/currency';
import { CurrencyInput } from '../components/CurrencyInput';
import { FinancialPdfModal } from '../components/FinancialPdfModal';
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
  Legend,
} from 'recharts';

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const DEFAULT_CATEGORIES: ExpenseCategory[] = [
  { id: 'DIARIAS_FUNCIONARIOS', label: 'Diárias dos Funcionários', type: 'EXPENSE', icon: 'badge', color: '#D99A00' },
  { id: 'PRODUTOS_INSUMOS', label: 'Insumos do Lava Jato', type: 'EXPENSE', icon: 'local_car_wash', color: '#2563EB' },
  { id: 'ALUGUEL', label: 'Aluguel do Imóvel', type: 'EXPENSE', icon: 'domain', color: '#8B5CF6' },
  { id: 'ENERGIA_AGUA', label: 'Água e Energia', type: 'EXPENSE', icon: 'bolt', color: '#E39A20' },
  { id: 'AGUA', label: 'Conta de Água', type: 'EXPENSE', icon: 'water_drop', color: '#06B6D4' },
  { id: 'ENERGIA', label: 'Conta de Energia', type: 'EXPENSE', icon: 'electric_bolt', color: '#F59E0B' },
  { id: 'MANUTENCAO', label: 'Manutenção de Equipamentos', type: 'EXPENSE', icon: 'build', color: '#64748B' },
  { id: 'OUTROS', label: 'Outras Despesas', type: 'EXPENSE', icon: 'receipt', color: '#71717A' },
  { id: 'RECEITA_AVULSA', label: 'Receita Avulsa / Balcão', type: 'REVENUE', icon: 'point_of_sale', color: '#22A06B' },
  { id: 'OUTRAS_RECEITAS', label: 'Outras Receitas', type: 'REVENUE', icon: 'savings', color: '#10B981' },
];

export const FinancialPage: React.FC = () => {
  const currentDate = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(currentDate.getMonth() + 1); // 1 - 12
  const [selectedYear, setSelectedYear] = useState<number>(currentDate.getFullYear());

  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>(DEFAULT_CATEGORIES);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filtros da tabela
  const [filterType, setFilterType] = useState<'ALL' | 'EXPENSE' | 'REVENUE'>('ALL');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('TODOS');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modal de Criação / Edição
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryType, setEntryType] = useState<'EXPENSE' | 'REVENUE'>('EXPENSE');
  const [formCategory, setFormCategory] = useState<string>('DIARIAS_FUNCIONARIOS');
  const [formDescription, setFormDescription] = useState<string>('');
  const [formAmount, setFormAmount] = useState<number>(0);
  const [formDueDate, setFormDueDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [formStatus, setFormStatus] = useState<'PAGO' | 'PENDENTE'>('PAGO');
  const [formPaymentMethod, setFormPaymentMethod] = useState<string>('PIX');
  const [formSupplier, setFormSupplier] = useState<string>('');
  const [formNotes, setFormNotes] = useState<string>('');

  // Modal de Exclusão
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);

  // Carregar dados financeiros do mês
  const loadFinancialData = async () => {
    try {
      setLoading(true);
      const [sumRes, expRes, catRes] = await Promise.all([
        apiRequest<FinancialSummary>(`/expenses/summary?month=${selectedMonth}&year=${selectedYear}`, { forceRefresh: true }),
        apiRequest<Expense[]>(`/expenses?month=${selectedMonth}&year=${selectedYear}`, { forceRefresh: true }),
        apiRequest<ExpenseCategory[]>('/expenses/categories', { forceRefresh: true }).catch(() => DEFAULT_CATEGORIES),
      ]);
      setSummary(sumRes);
      setExpenses(expRes);
      if (catRes && catRes.length > 0) setCategories(catRes);
    } catch (err: any) {
      console.error('Erro ao carregar dados financeiros:', err);
      showFeedback('error', err.message || 'Erro ao carregar lançamentos');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFinancialData();
  }, [selectedMonth, selectedYear]);

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  // Navegação de meses
  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((prev) => prev - 1);
    } else {
      setSelectedMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((prev) => prev + 1);
    } else {
      setSelectedMonth((prev) => prev + 1);
    }
  };

  const handleCurrentMonth = () => {
    const now = new Date();
    setSelectedMonth(now.getMonth() + 1);
    setSelectedYear(now.getFullYear());
  };

  // Abrir modal para novo lançamento
  const openNewModal = (type: 'EXPENSE' | 'REVENUE' = 'EXPENSE') => {
    setEditingId(null);
    setEntryType(type);
    setFormCategory(type === 'EXPENSE' ? 'DIARIAS_FUNCIONARIOS' : 'RECEITA_AVULSA');
    setFormDescription('');
    setFormAmount(0);
    setFormDueDate(new Date().toISOString().split('T')[0]);
    setFormStatus('PAGO');
    setFormPaymentMethod('PIX');
    setFormSupplier('');
    setFormNotes('');
    setIsModalOpen(true);
  };

  // Abrir modal para editar lançamento
  const openEditModal = (item: Expense) => {
    setEditingId(item.id);
    const isRevenue = item.category.startsWith('RECEITA');
    setEntryType(isRevenue ? 'REVENUE' : 'EXPENSE');
    setFormCategory(item.category);
    setFormDescription(item.description);
    setFormAmount(item.amount);
    if (item.dueDate) {
      const d = new Date(item.dueDate);
      setFormDueDate(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      );
    } else {
      const d = new Date();
      setFormDueDate(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      );
    }
    setFormStatus(item.status);
    setFormPaymentMethod(item.paymentMethod || 'PIX');
    setFormSupplier(item.recipientOrSupplier || '');
    setFormNotes(item.notes || '');
    setIsModalOpen(true);
  };

  // Salvar formulário (criar ou atualizar)
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDescription.trim()) {
      showFeedback('error', 'Por favor, informe a descrição do lançamento.');
      return;
    }
    if (formAmount <= 0) {
      showFeedback('error', 'O valor deve ser maior que zero.');
      return;
    }

    try {
      setActionLoading(true);
      const payload = {
        description: formDescription.trim(),
        category: formCategory,
        amount: formAmount,
        dueDate: formDueDate,
        status: formStatus,
        paymentMethod: formPaymentMethod,
        recipientOrSupplier: formSupplier.trim() || undefined,
        notes: formNotes.trim() || undefined,
      };

      if (editingId) {
        await apiRequest(`/expenses/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showFeedback('success', 'Lançamento atualizado com sucesso!');
      } else {
        await apiRequest('/expenses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showFeedback('success', `${entryType === 'EXPENSE' ? 'Despesa' : 'Receita'} cadastrada com sucesso!`);
      }

      setIsModalOpen(false);
      await loadFinancialData();
    } catch (err: any) {
      console.error(err);
      showFeedback('error', err.message || 'Erro ao salvar lançamento.');
    } finally {
      setActionLoading(false);
    }
  };

  // Alternar rapidamente status entre PAGO e PENDENTE
  const handleToggleStatus = async (item: Expense) => {
    try {
      await apiRequest(`/expenses/${item.id}/toggle-status`, { method: 'PATCH' });
      showFeedback('success', `Status alterado para ${item.status === 'PAGO' ? 'Pendente' : 'Pago'}`);
      await loadFinancialData();
    } catch (err: any) {
      showFeedback('error', err.message || 'Erro ao alterar status.');
    }
  };

  // Confirmar e excluir lançamento
  const handleDeleteConfirm = async () => {
    if (!deletingExpense) return;
    try {
      setActionLoading(true);
      await apiRequest(`/expenses/${deletingExpense.id}`, { method: 'DELETE' });
      showFeedback('success', 'Lançamento excluído com sucesso!');
      setDeletingExpense(null);
      await loadFinancialData();
    } catch (err: any) {
      showFeedback('error', err.message || 'Erro ao excluir lançamento.');
    } finally {
      setActionLoading(false);
    }
  };

  // Filtragem dos lançamentos
  const filteredExpenses = useMemo(() => {
    return expenses.filter((item) => {
      const isRevenue = item.category.startsWith('RECEITA');
      if (filterType === 'EXPENSE' && isRevenue) return false;
      if (filterType === 'REVENUE' && !isRevenue) return false;

      if (filterCategory !== 'ALL' && item.category !== filterCategory) return false;
      if (filterStatus !== 'TODOS' && item.status !== filterStatus) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesDesc = item.description.toLowerCase().includes(q);
        const matchesSupplier = item.recipientOrSupplier?.toLowerCase().includes(q);
        const matchesNotes = item.notes?.toLowerCase().includes(q);
        if (!matchesDesc && !matchesSupplier && !matchesNotes) return false;
      }

      return true;
    });
  }, [expenses, filterType, filterCategory, filterStatus, searchQuery]);

  // Categoria ativa info helper
  const getCategoryInfo = (catId: string) => {
    const found = categories.find((c) => c.id === catId);
    if (found) return found;
    return {
      id: catId,
      label: catId.replace(/_/g, ' '),
      icon: 'receipt',
      color: '#71717A',
      type: catId.startsWith('RECEITA') ? 'REVENUE' : 'EXPENSE',
    };
  };

  // Dados para o gráfico de pizza (categorias de despesas)
  const pieChartData = useMemo(() => {
    if (!summary || !summary.categoryBreakdown) return [];
    return summary.categoryBreakdown
      .filter((c) => c.total > 0)
      .map((c) => ({
        name: c.label,
        value: c.total,
        color: c.color,
      }));
  }, [summary]);

  return (
    <div className="space-y-6 pb-12 print:p-0">
      {/* Feedback Toast */}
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

      {/* Header Principal com Navegador Mensal */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-surface-container-highest pb-4 print:hidden">
        <div>
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-main-gold text-2xl">account_balance_wallet</span>
            <h1 className="font-headline text-2xl md:text-3xl font-bold text-brand-white">
              Despesas e Receitas
            </h1>
          </div>
          <p className="text-xs md:text-sm text-brand-gray mt-1">
            Controle financeiro do lava jato: diárias, insumos, aluguel, água, luz e faturamento mensal.
          </p>
        </div>

        {/* Controles de Mês & Ações Rápidas */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Seletor de Mês/Ano */}
          <div className="flex items-center bg-surface-container border border-surface-container-highest rounded-lg p-1">
            <button
              onClick={handlePrevMonth}
              title="Mês Anterior"
              className="p-1.5 text-brand-gray hover:text-main-gold hover:bg-surface-container-high rounded transition"
            >
              <span className="material-symbols-outlined text-base">chevron_left</span>
            </button>

            <div className="flex items-center gap-1.5 px-2">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="bg-transparent text-brand-white font-medium text-xs md:text-sm focus:outline-none cursor-pointer"
              >
                {MONTH_NAMES.map((name, index) => (
                  <option key={name} value={index + 1} className="bg-graphite-black text-brand-white">
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="bg-transparent text-main-gold font-bold text-xs md:text-sm focus:outline-none cursor-pointer"
              >
                {[2024, 2025, 2026, 2027].map((year) => (
                  <option key={year} value={year} className="bg-graphite-black text-brand-white">
                    {year}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handleNextMonth}
              title="Próximo Mês"
              className="p-1.5 text-brand-gray hover:text-main-gold hover:bg-surface-container-high rounded transition"
            >
              <span className="material-symbols-outlined text-base">chevron_right</span>
            </button>
          </div>

          <button
            onClick={handleCurrentMonth}
            className="px-2.5 py-1.5 text-xs font-semibold text-brand-gray hover:text-brand-white bg-surface-container hover:bg-surface-container-high border border-surface-container-highest rounded-lg transition"
          >
            Mês Atual
          </button>

          <button
            onClick={() => setIsPdfModalOpen(true)}
            title="Imprimir Relatório do Mês ou Salvar PDF"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-brand-gray hover:text-brand-white bg-surface-container hover:bg-surface-container-high border border-surface-container-highest rounded-lg transition"
          >
            <span className="material-symbols-outlined text-base">print</span>
            <span className="hidden sm:inline">Imprimir / PDF</span>
          </button>

          {/* Botão + Nova Receita Avulsa */}
          <button
            onClick={() => openNewModal('REVENUE')}
            className="flex items-center gap-1.5 px-3 py-2 bg-color-success/15 hover:bg-color-success/25 text-color-success border border-color-success/40 text-xs md:text-sm font-semibold rounded-lg transition"
          >
            <span className="material-symbols-outlined text-base">add</span>
            <span>+ Receita Avulsa</span>
          </button>

          {/* Botão + Nova Despesa (Destaque) */}
          <button
            onClick={() => openNewModal('EXPENSE')}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-main-gold hover:bg-bright-gold text-graphite-black font-semibold text-xs md:text-sm rounded-lg transition shadow-md"
          >
            <span className="material-symbols-outlined text-base">add_circle</span>
            <span>+ Nova Despesa</span>
          </button>
        </div>
      </div>

      {/* Titulo para Impressão */}
      <div className="hidden print:block mb-4 text-black">
        <h1 className="text-xl font-bold">Primo Jato – Relatório Financeiro Mensal</h1>
        <p className="text-sm">
          Competência: {MONTH_NAMES[selectedMonth - 1]} de {selectedYear}
        </p>
      </div>

      {/* CARDS DE KPIS FINANCEIROS (Resumo do Mês) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Faturamento (Receitas) */}
        <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-4 flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-bold tracking-wider text-color-success flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base">trending_up</span>
              Total Faturado
            </span>
            <span className="text-[10px] bg-color-success/10 text-color-success px-2 py-0.5 rounded font-semibold border border-color-success/20">
              Receitas
            </span>
          </div>

          <div className="my-3">
            <p className="font-headline text-2xl lg:text-3xl font-extrabold text-color-success">
              {formatCurrency(summary?.revenue.totalRevenue || 0)}
            </p>
            <p className="text-[11px] text-brand-gray mt-1">
              {summary ? (
                <>
                  Pagas: <span className="text-brand-white font-medium">{formatCurrency(summary.revenue.totalRevenuePaid)}</span>
                  {summary.revenue.totalRevenuePending > 0 && (
                    <> • A receber: <span className="text-color-warning font-medium">{formatCurrency(summary.revenue.totalRevenuePending)}</span></>
                  )}
                </>
              ) : 'Carregando...'}
            </p>
          </div>

          <div className="text-[10px] text-outline border-t border-surface-container-highest/60 pt-2 flex items-center justify-between">
            <span>OS de Serviços: {formatCurrency(summary?.revenue.totalOsRevenue || 0)}</span>
            <span>{summary?.revenue.serviceOrdersCount || 0} OS</span>
          </div>
        </div>

        {/* Card 2: Total Gasto (Despesas) */}
        <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-4 flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-bold tracking-wider text-color-error flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base">trending_down</span>
              Total Gasto
            </span>
            <span className="text-[10px] bg-color-error/10 text-color-error px-2 py-0.5 rounded font-semibold border border-color-error/20">
              Despesas
            </span>
          </div>

          <div className="my-3">
            <p className="font-headline text-2xl lg:text-3xl font-extrabold text-color-error">
              {formatCurrency(summary?.expenses.totalExpenses || 0)}
            </p>
            <p className="text-[11px] text-brand-gray mt-1">
              {summary ? (
                <>
                  Já Pagas: <span className="text-brand-white font-medium">{formatCurrency(summary.expenses.paidExpenses)}</span>
                  {summary.expenses.pendingExpenses > 0 && (
                    <> • A Pagar: <span className="text-color-warning font-medium">{formatCurrency(summary.expenses.pendingExpenses)}</span></>
                  )}
                </>
              ) : 'Carregando...'}
            </p>
          </div>

          <div className="text-[10px] text-outline border-t border-surface-container-highest/60 pt-2 flex items-center justify-between">
            <span>Total de Lançamentos:</span>
            <span>{summary?.expenses.expensesCount || 0} contas</span>
          </div>
        </div>

        {/* Card 3: SOBRA DE CAIXA (Resultado / Lucro da Empresa) - DESTAQUE */}
        <div className={`bg-graphite-black border-2 rounded-xl p-4 flex flex-col justify-between relative overflow-hidden shadow-lg ${
          (summary?.cashBalance.netCashProjected ?? 0) >= 0
            ? 'border-main-gold/70 bg-gradient-to-b from-main-gold/5 to-transparent'
            : 'border-color-error/70 bg-gradient-to-b from-color-error/5 to-transparent'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-bold tracking-wider text-main-gold flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base">savings</span>
              Sobra de Caixa
            </span>
            <span className={`text-[10px] px-2 py-0.5 rounded font-bold border ${
              (summary?.cashBalance.netCashProjected ?? 0) >= 0
                ? 'bg-color-success/15 text-color-success border-color-success/30'
                : 'bg-color-error/15 text-color-error border-color-error/30'
            }`}>
              {(summary?.cashBalance.netCashProjected ?? 0) >= 0 ? 'LUCRO' : 'PREJUÍZO'}
            </span>
          </div>

          <div className="my-3">
            <p className={`font-headline text-2xl lg:text-3xl font-extrabold ${
              (summary?.cashBalance.netCashProjected ?? 0) >= 0 ? 'text-bright-gold' : 'text-color-error'
            }`}>
              {formatCurrency(summary?.cashBalance.netCashProjected || 0)}
            </p>
            <p className="text-[11px] text-brand-gray mt-1">
              Caixa Efetivo (Realizado):{' '}
              <span className={`font-semibold ${
                (summary?.cashBalance.netCashRealized ?? 0) >= 0 ? 'text-color-success' : 'text-color-error'
              }`}>
                {formatCurrency(summary?.cashBalance.netCashRealized || 0)}
              </span>
            </p>
          </div>

          <div className="text-[10px] text-outline border-t border-surface-container-highest/60 pt-2 flex items-center justify-between">
            <span>Margem Líquida da Empresa:</span>
            <span className="font-bold text-main-gold">
              {summary?.cashBalance.profitMargin ? `${summary.cashBalance.profitMargin.toFixed(1)}%` : '0%'}
            </span>
          </div>
        </div>

        {/* Card 4: Contas a Pagar / Pendentes */}
        <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-4 flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-bold tracking-wider text-color-warning flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base">pending_actions</span>
              A Pagar / Pendentes
            </span>
            <span className="text-[10px] bg-color-warning/10 text-color-warning px-2 py-0.5 rounded font-semibold border border-color-warning/20">
              Controle
            </span>
          </div>

          <div className="my-3">
            <p className="font-headline text-2xl lg:text-3xl font-extrabold text-color-warning">
              {formatCurrency(summary?.expenses.pendingExpenses || 0)}
            </p>
            <p className="text-[11px] text-brand-gray mt-1">
              {summary?.expenses.pendingCount || 0} conta(s) em aberto no mês
            </p>
          </div>

          <div className="text-[10px] text-outline border-t border-surface-container-highest/60 pt-2 flex items-center justify-between">
            <span>Status das Despesas:</span>
            <span>
              {summary && summary.expenses.totalExpenses > 0
                ? `${(((summary.expenses.paidExpenses) / summary.expenses.totalExpenses) * 100).toFixed(0)}% quitadas`
                : '100% quitadas'}
            </span>
          </div>
        </div>
      </div>

      {/* SEÇÃO: GRÁFICOS E COMPOSIÇÃO DOS GASTOS DO LAVA JATO */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Gráfico 1: Categorias de Despesas (Diárias, Insumos, Aluguel, Água/Energia, etc.) */}
        <div className="lg:col-span-1 bg-graphite-black border border-surface-container-highest rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-headline text-sm font-bold text-brand-white flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold text-lg">pie_chart</span>
                Distribuição dos Gastos
              </h3>
              <span className="text-[10px] text-outline uppercase font-semibold">Categorias</span>
            </div>
            <p className="text-xs text-brand-gray mb-4">
              Para onde foi o dinheiro do lava jato em {MONTH_NAMES[selectedMonth - 1]}:
            </p>
          </div>

          {pieChartData.length > 0 ? (
            <div className="h-48 w-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {pieChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: number) => formatCurrency(val)}
                    contentStyle={{ backgroundColor: '#151515', borderColor: '#353534', color: '#F5F5F5' }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-[10px] text-outline font-semibold uppercase">Total</span>
                <span className="text-xs font-bold text-brand-white">
                  {formatCurrency(summary?.expenses.totalExpenses || 0)}
                </span>
              </div>
            </div>
          ) : (
            <div className="h-48 flex flex-col items-center justify-center text-center text-brand-gray text-xs">
              <span className="material-symbols-outlined text-3xl text-outline mb-1">donut_small</span>
              Nenhuma despesa registrada neste mês
            </div>
          )}

          {/* Mini lista resumida */}
          <div className="space-y-1.5 mt-3 pt-3 border-t border-surface-container-highest/60">
            {summary?.categoryBreakdown
              .filter((c) => c.total > 0)
              .slice(0, 4)
              .map((c) => (
                <div key={c.categoryId} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                    <span className="text-brand-white truncate">{c.label}</span>
                  </div>
                  <span className="font-semibold text-brand-white shrink-0">
                    {formatCurrency(c.total)} ({c.percentage.toFixed(0)}%)
                  </span>
                </div>
              ))}
          </div>
        </div>

        {/* Gráfico 2: Cards de Detalhe por Categoria (Diárias, Insumos, Aluguel, Água/Luz) */}
        <div className="lg:col-span-2 bg-graphite-black border border-surface-container-highest rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-headline text-sm font-bold text-brand-white flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold text-lg">category</span>
                Detalhamento dos Principais Custos Operacionais
              </h3>
              <p className="text-xs text-brand-gray mt-0.5">
                Valores acumulados no mês para cada centro de custo
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 my-2">
            {summary?.categoryBreakdown.map((cat) => (
              <div
                key={cat.categoryId}
                onClick={() => setFilterCategory(filterCategory === cat.categoryId ? 'ALL' : cat.categoryId)}
                className={`p-3 rounded-lg border transition cursor-pointer flex flex-col justify-between ${
                  filterCategory === cat.categoryId
                    ? 'bg-surface-container-highest border-main-gold shadow-md'
                    : 'bg-surface-container border-surface-container-highest hover:border-outline'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="material-symbols-outlined text-base p-1 rounded"
                      style={{ color: cat.color, backgroundColor: `${cat.color}20` }}
                    >
                      {cat.icon}
                    </span>
                    <span className="text-xs font-semibold text-brand-white truncate" title={cat.label}>
                      {cat.label}
                    </span>
                  </div>
                  <span className="text-[10px] text-outline font-medium shrink-0">
                    {cat.count}x
                  </span>
                </div>

                <div className="mt-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-bold text-brand-white font-headline">
                      {formatCurrency(cat.total)}
                    </span>
                    <span className="text-[10px] font-semibold text-main-gold">
                      {cat.percentage.toFixed(1)}%
                    </span>
                  </div>

                  {/* Barra de progresso */}
                  <div className="w-full bg-surface-container-highest rounded-full h-1.5 mt-1.5 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(cat.percentage, 100)}%`, backgroundColor: cat.color }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Dica de Filtro */}
          <div className="text-[11px] text-outline bg-surface-container-low px-3 py-2 rounded-lg mt-3 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-sm text-main-gold">info</span>
              Clique em um card acima para filtrar rapidamente a tabela de lançamentos abaixo.
            </span>
            {filterCategory !== 'ALL' && (
              <button
                onClick={() => setFilterCategory('ALL')}
                className="text-main-gold hover:underline font-semibold"
              >
                Limpar filtro
              </button>
            )}
          </div>
        </div>
      </div>

      {/* TABELA DE LANÇAMENTOS (Despesas e Receitas) */}
      <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-5 shadow-sm space-y-4">
        {/* Barra de Filtros e Busca */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-main-gold text-lg">receipt_long</span>
            <h3 className="font-headline text-base font-bold text-brand-white">
              Lançamentos de {MONTH_NAMES[selectedMonth - 1]} ({filteredExpenses.length})
            </h3>
          </div>

          {/* Controles de Filtros */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Campo de Busca */}
            <div className="relative">
              <span className="material-symbols-outlined text-sm text-outline absolute left-2.5 top-2.5">
                search
              </span>
              <input
                type="text"
                placeholder="Buscar descrição ou fornecedor..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-surface-container border border-surface-container-highest rounded-lg pl-8 pr-3 py-1.5 text-xs text-brand-white placeholder-outline focus:outline-none focus:border-main-gold w-48 lg:w-60"
              />
            </div>

            {/* Filtro Tipo: Todas, Despesas, Receitas */}
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as any)}
              className="bg-surface-container border border-surface-container-highest rounded-lg px-2.5 py-1.5 text-xs text-brand-white focus:outline-none focus:border-main-gold"
            >
              <option value="ALL">Tipo: Todos</option>
              <option value="EXPENSE">Somente Despesas</option>
              <option value="REVENUE">Somente Receitas</option>
            </select>

            {/* Filtro Categoria */}
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="bg-surface-container border border-surface-container-highest rounded-lg px-2.5 py-1.5 text-xs text-brand-white focus:outline-none focus:border-main-gold max-w-[150px]"
            >
              <option value="ALL">Categoria: Todas</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            {/* Filtro Status */}
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="bg-surface-container border border-surface-container-highest rounded-lg px-2.5 py-1.5 text-xs text-brand-white focus:outline-none focus:border-main-gold"
            >
              <option value="TODOS">Status: Todos</option>
              <option value="PAGO">Pago</option>
              <option value="PENDENTE">Pendente</option>
            </select>
          </div>
        </div>

        {/* Tabela de Dados */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-surface-container-highest text-outline uppercase tracking-wider text-[10px]">
                <th className="py-2.5 px-3">Data</th>
                <th className="py-2.5 px-3">Descrição / Lançamento</th>
                <th className="py-2.5 px-3">Categoria</th>
                <th className="py-2.5 px-3">Fornecedor / Favorecido</th>
                <th className="py-2.5 px-3">Pagamento</th>
                <th className="py-2.5 px-3 text-right">Valor</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-right print:hidden">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-highest/60">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-brand-gray">
                    <span className="material-symbols-outlined animate-spin text-2xl text-main-gold mb-1">
                      sync
                    </span>
                    <p>Carregando lançamentos do mês...</p>
                  </td>
                </tr>
              ) : filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-brand-gray">
                    <span className="material-symbols-outlined text-3xl text-outline mb-1">
                      inbox
                    </span>
                    <p>Nenhum lançamento encontrado para os filtros selecionados.</p>
                    <button
                      onClick={() => openNewModal('EXPENSE')}
                      className="mt-3 px-3 py-1.5 bg-main-gold text-graphite-black font-semibold rounded text-xs hover:bg-bright-gold transition"
                    >
                      Cadastrar Primeira Despesa
                    </button>
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((item) => {
                  const catInfo = getCategoryInfo(item.category);
                  const isRevenue = item.category.startsWith('RECEITA');
                  const d = new Date(item.dueDate);
                  const formattedDate = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-surface-container/50 transition-colors group"
                    >
                      {/* Data */}
                      <td className="py-3 px-3 text-brand-gray whitespace-nowrap">
                        {formattedDate}
                      </td>

                      {/* Descrição */}
                      <td className="py-3 px-3 font-medium text-brand-white">
                        <div className="flex flex-col">
                          <span className="font-semibold">{item.description}</span>
                          {item.notes && (
                            <span className="text-[10px] text-outline truncate max-w-xs" title={item.notes}>
                              {item.notes}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Categoria com Badge */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold"
                          style={{
                            color: catInfo.color,
                            backgroundColor: `${catInfo.color}15`,
                            border: `1px solid ${catInfo.color}30`,
                          }}
                        >
                          <span className="material-symbols-outlined text-xs">{catInfo.icon}</span>
                          {catInfo.label}
                        </span>
                      </td>

                      {/* Fornecedor / Favorecido */}
                      <td className="py-3 px-3 text-brand-gray truncate max-w-[150px]">
                        {item.recipientOrSupplier || '—'}
                      </td>

                      {/* Forma de Pagamento */}
                      <td className="py-3 px-3 text-brand-gray whitespace-nowrap text-[11px]">
                        {item.paymentMethod || 'PIX'}
                      </td>

                      {/* Valor */}
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span
                          className={`font-headline font-bold text-xs ${
                            isRevenue ? 'text-color-success' : 'text-color-error'
                          }`}
                        >
                          {isRevenue ? '+' : '-'} {formatCurrency(item.amount)}
                        </span>
                      </td>

                      {/* Status com Toggle */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <button
                          onClick={() => handleToggleStatus(item)}
                          title="Clique para alternar entre Pago e Pendente"
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase transition hover:opacity-80 ${
                            item.status === 'PAGO'
                              ? 'bg-color-success/15 text-color-success border border-color-success/30'
                              : 'bg-color-warning/15 text-color-warning border border-color-warning/30'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[10px]">
                            {item.status === 'PAGO' ? 'check' : 'schedule'}
                          </span>
                          {item.status}
                        </button>
                      </td>

                      {/* Ações */}
                      <td className="py-3 px-3 text-right whitespace-nowrap print:hidden">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => openEditModal(item)}
                            title="Editar lançamento"
                            className="p-1 text-brand-gray hover:text-main-gold hover:bg-surface-container rounded transition"
                          >
                            <span className="material-symbols-outlined text-base">edit</span>
                          </button>
                          <button
                            onClick={() => setDeletingExpense(item)}
                            title="Excluir lançamento"
                            className="p-1 text-brand-gray hover:text-color-error hover:bg-surface-container rounded transition"
                          >
                            <span className="material-symbols-outlined text-base">delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL DE CRIAÇÃO / EDIÇÃO */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-graphite-black border border-surface-container-highest rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl p-6">
            <div className="flex items-center justify-between border-b border-surface-container-highest pb-3 mb-4">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold text-2xl">
                  {editingId ? 'edit_note' : 'add_circle'}
                </span>
                <h2 className="font-headline text-lg font-bold text-brand-white">
                  {editingId
                    ? 'Editar Lançamento'
                    : entryType === 'EXPENSE'
                    ? 'Nova Despesa do Lava Jato'
                    : 'Nova Receita Avulsa'}
                </h2>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4">
              {/* Seletor Tipo: Despesa ou Receita (apenas se for novo) */}
              {!editingId && (
                <div className="grid grid-cols-2 gap-2 bg-surface-container p-1 rounded-lg border border-surface-container-highest">
                  <button
                    type="button"
                    onClick={() => {
                      setEntryType('EXPENSE');
                      setFormCategory('DIARIAS_FUNCIONARIOS');
                    }}
                    className={`py-2 text-xs font-bold rounded flex items-center justify-center gap-1.5 transition ${
                      entryType === 'EXPENSE'
                        ? 'bg-color-error/20 text-color-error border border-color-error/40'
                        : 'text-brand-gray hover:text-brand-white'
                    }`}
                  >
                    <span className="material-symbols-outlined text-sm">remove_circle</span>
                    Despesa (Saída)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEntryType('REVENUE');
                      setFormCategory('RECEITA_AVULSA');
                    }}
                    className={`py-2 text-xs font-bold rounded flex items-center justify-center gap-1.5 transition ${
                      entryType === 'REVENUE'
                        ? 'bg-color-success/20 text-color-success border border-color-success/40'
                        : 'text-brand-gray hover:text-brand-white'
                    }`}
                  >
                    <span className="material-symbols-outlined text-sm">add_circle</span>
                    Receita Avulsa (Entrada)
                  </button>
                </div>
              )}

              {/* Categoria */}
              <div>
                <label className="block text-xs font-semibold text-brand-white mb-1.5">
                  Categoria <span className="text-color-error">*</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {categories
                    .filter((c) => (entryType === 'EXPENSE' ? c.type === 'EXPENSE' : c.type === 'REVENUE'))
                    .map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setFormCategory(cat.id)}
                        className={`p-2 rounded-lg border text-left flex items-center gap-2 transition ${
                          formCategory === cat.id
                            ? 'bg-surface-container-highest border-main-gold text-main-gold font-semibold shadow'
                            : 'bg-surface-container border-surface-container-highest text-brand-gray hover:text-brand-white'
                        }`}
                      >
                        <span className="material-symbols-outlined text-base" style={{ color: cat.color }}>
                          {cat.icon}
                        </span>
                        <span className="text-xs truncate">{cat.label}</span>
                      </button>
                    ))}
                </div>
              </div>

              {/* Descrição */}
              <div>
                <label className="block text-xs font-semibold text-brand-white mb-1">
                  Descrição do Lançamento <span className="text-color-error">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    formCategory === 'DIARIAS_FUNCIONARIOS'
                      ? 'Ex: Diária Lavador João - Sábado'
                      : formCategory === 'PRODUTOS_INSUMOS'
                      ? 'Ex: Galão 5L Shampoo Neutro Vonixx + Cera Líquida'
                      : formCategory === 'ALUGUEL'
                      ? 'Ex: Aluguel do Galpão / Ponto Comercial'
                      : formCategory === 'ENERGIA_AGUA' || formCategory === 'ENERGIA'
                      ? 'Ex: Conta de Luz / Energia - Neoenergia'
                      : formCategory === 'AGUA'
                      ? 'Ex: Conta de Água - Sabesp'
                      : 'Ex: Descrição da despesa'
                  }
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white placeholder-outline focus:outline-none focus:border-main-gold"
                />
              </div>

              {/* Valor e Data */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-brand-white mb-1">
                    Valor (R$) <span className="text-color-error">*</span>
                  </label>
                  <CurrencyInput
                    value={formAmount}
                    onChange={(val) => setFormAmount(val)}
                    className="bg-surface-container border border-surface-container-highest rounded-lg py-2 pr-3 text-xs text-brand-white focus:outline-none focus:border-main-gold font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brand-white mb-1">
                    Data de Vencimento / Competência <span className="text-color-error">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
              </div>

              {/* Status e Forma de Pagamento */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-brand-white mb-1">
                    Status de Pagamento
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as any)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:outline-none focus:border-main-gold"
                  >
                    <option value="PAGO">PAGO (Já quitado)</option>
                    <option value="PENDENTE">PENDENTE (A pagar)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brand-white mb-1">
                    Forma de Pagamento
                  </label>
                  <select
                    value={formPaymentMethod}
                    onChange={(e) => setFormPaymentMethod(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:outline-none focus:border-main-gold"
                  >
                    <option value="PIX">PIX</option>
                    <option value="DINHEIRO">Dinheiro</option>
                    <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                    <option value="CARTAO_DEBITO">Cartão de Débito</option>
                    <option value="BOLETO">Boleto Bancário</option>
                    <option value="TRANSFERENCIA">Transferência / TED</option>
                  </select>
                </div>
              </div>

              {/* Favorecido / Fornecedor */}
              <div>
                <label className="block text-xs font-semibold text-brand-white mb-1">
                  {entryType === 'EXPENSE' ? 'Fornecedor / Favorecido' : 'Cliente / Pagador'}
                </label>
                <input
                  type="text"
                  placeholder={
                    formCategory === 'DIARIAS_FUNCIONARIOS'
                      ? 'Nome do funcionário / lavador'
                      : formCategory === 'PRODUTOS_INSUMOS'
                      ? 'Distribuidora ou loja de estética automotiva'
                      : formCategory === 'ALUGUEL'
                      ? 'Nome do locador / imobiliária'
                      : 'Nome da empresa ou pessoa'
                  }
                  value={formSupplier}
                  onChange={(e) => setFormSupplier(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white placeholder-outline focus:outline-none focus:border-main-gold"
                />
              </div>

              {/* Observações */}
              <div>
                <label className="block text-xs font-semibold text-brand-white mb-1">
                  Observações adicionais
                </label>
                <textarea
                  rows={2}
                  placeholder="Detalhes adicionais, número de nota, chave PIX, etc."
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white placeholder-outline focus:outline-none focus:border-main-gold resize-none"
                />
              </div>

              {/* Botões do Rodapé */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-surface-container-highest">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-brand-gray hover:text-brand-white bg-surface-container rounded-lg transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 text-xs font-bold text-graphite-black bg-main-gold hover:bg-bright-gold rounded-lg transition shadow flex items-center gap-1.5 disabled:opacity-50"
                >
                  {actionLoading && <span className="material-symbols-outlined text-sm animate-spin">sync</span>}
                  {editingId ? 'Salvar Alterações' : 'Confirmar Lançamento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO */}
      {deletingExpense && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-graphite-black border border-surface-container-highest rounded-xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center gap-3 text-color-error mb-3">
              <span className="material-symbols-outlined text-2xl">warning</span>
              <h3 className="font-headline text-base font-bold text-brand-white">Excluir Lançamento</h3>
            </div>
            <p className="text-xs text-brand-gray mb-4">
              Tem certeza que deseja excluir o lançamento{' '}
              <strong className="text-brand-white">"{deletingExpense.description}"</strong> no valor de{' '}
              <strong className="text-brand-white">{formatCurrency(deletingExpense.amount)}</strong>?
              Esta ação não pode ser desfeita.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingExpense(null)}
                className="px-4 py-2 text-xs font-medium text-brand-gray hover:text-brand-white bg-surface-container rounded-lg transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleDeleteConfirm}
                className="px-4 py-2 text-xs font-bold text-brand-white bg-color-error hover:bg-red-700 rounded-lg transition flex items-center gap-1.5 disabled:opacity-50"
              >
                {actionLoading && <span className="material-symbols-outlined text-sm animate-spin">sync</span>}
                Sim, Excluir
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL DE RELATÓRIO A4 E IMPRESSÃO */}
      <FinancialPdfModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        summary={summary}
        expenses={filteredExpenses}
        categories={categories}
        monthLabel={`${MONTH_NAMES[selectedMonth - 1]} de ${selectedYear}`}
      />
    </div>
  );
};

export default FinancialPage;
