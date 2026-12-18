import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../services/api';
import {
  ClubConfig,
  ClubDashboardResponse,
  ClubPaymentMethod,
  ClubPaymentsResponse,
  ClubPlan,
  ClubReportsResponse,
  ClubSubscription,
  ClubVehicleSize,
  Customer,
} from '../types';
import { formatCurrency } from '../utils/currency';
import { CurrencyInput } from '../components/CurrencyInput';
import { ClubSubscriberDetailModal } from '../components/ClubSubscriberDetailModal';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';

type ClubTab =
  | 'dashboard'
  | 'wash'
  | 'subscribers'
  | 'new'
  | 'finance'
  | 'reminders'
  | 'reports'
  | 'settings';

const PORTE_LABELS: Record<ClubVehicleSize, string> = {
  carro_pequeno: 'Carro Pequeno',
  suv: 'SUV / Carro Grande',
  pickup: 'Pick-up',
};

const MONTH_NAMES = [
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

export const ClubPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ClubTab>('dashboard');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Dados globais do clube
  const [plans, setPlans] = useState<ClubPlan[]>([]);
  const [config, setConfig] = useState<ClubConfig>({
    id: 'default',
    dias_tolerancia_inadimplencia: 3,
  });
  const [dashboard, setDashboard] = useState<ClubDashboardResponse | null>(null);
  const [subscriptions, setSubscriptions] = useState<ClubSubscription[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  // Modal de Detalhe do Assinante
  const [detailSubId, setDetailSubId] = useState<string | null>(null);

  // Modal de Edição de Assinante
  const [editingSub, setEditingSub] = useState<ClubSubscription | null>(null);
  const [editCliNome, setEditCliNome] = useState<string>('');
  const [editCliWhatsapp, setEditCliWhatsapp] = useState<string>('');
  const [editCliEmail, setEditCliEmail] = useState<string>('');
  const [editCliCpf, setEditCliCpf] = useState<string>('');
  const [editCliObs, setEditCliObs] = useState<string>('');
  const [editVehPlaca, setEditVehPlaca] = useState<string>('');
  const [editVehModelo, setEditVehModelo] = useState<string>('');
  const [editVehCor, setEditVehCor] = useState<string>('');
  const [editVehPorte, setEditVehPorte] = useState<ClubVehicleSize>('carro_pequeno');
  const [editPlanoId, setEditPlanoId] = useState<string>('');
  const [editValorMensal, setEditValorMensal] = useState<number>(0);
  const [editDiaVencimento, setEditDiaVencimento] = useState<number>(10);
  const [editStatus, setEditStatus] = useState<'ativa' | 'pausada' | 'cancelada' | 'inadimplente'>(
    'ativa'
  );
  const [editCancelAgendado, setEditCancelAgendado] = useState<boolean>(false);

  // Filtros da Aba Assinantes
  const [subSearch, setSubSearch] = useState<string>('');
  const [subStatusFilter, setSubStatusFilter] = useState<string>('todos');
  const [subPlanFilter, setSubPlanFilter] = useState<string>('todos');

  // Aba Registrar Lavagem (Balcão 1-Clique)
  const [washPlateQuery, setWashPlateQuery] = useState<string>('');
  const [washSelectedSub, setWashSelectedSub] = useState<ClubSubscription | null>(null);
  const [washNotes, setWashNotes] = useState<string>('');
  const [washExceptionModalSub, setWashExceptionModalSub] = useState<{
    sub: ClubSubscription;
    dayName: string;
    message: string;
  } | null>(null);

  // Aba Novo Assinante
  const todayIso = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  }, []);
  const [existingShopCustomers, setExistingShopCustomers] = useState<Customer[]>([]);
  const [shopCustomerQuery, setShopCustomerQuery] = useState<string>('');
  const [newCliNome, setNewCliNome] = useState<string>('');
  const [newCliWhatsapp, setNewCliWhatsapp] = useState<string>('');
  const [newCliEmail, setNewCliEmail] = useState<string>('');
  const [newCliCpf, setNewCliCpf] = useState<string>('');
  const [newCliObs, setNewCliObs] = useState<string>('');
  const [newVehPlaca, setNewVehPlaca] = useState<string>('');
  const [newVehModelo, setNewVehModelo] = useState<string>('');
  const [newVehCor, setNewVehCor] = useState<string>('');
  const [newVehPorte, setNewVehPorte] = useState<ClubVehicleSize>('carro_pequeno');
  const [newVehFoto, setNewVehFoto] = useState<string>('');
  const [newPlanoId, setNewPlanoId] = useState<string>('');
  const [newDataInicio, setNewDataInicio] = useState<string>(todayIso);
  const [newDiaVencimento, setNewDiaVencimento] = useState<number>(
    Math.min(28, new Date().getDate())
  );
  const [newFormaPagto, setNewFormaPagto] = useState<ClubPaymentMethod>('pix');
  const [newPrimeiroPago, setNewPrimeiroPago] = useState<boolean>(true);

  // Aba Financeiro do Clube
  const nowRef = new Date();
  const [finMonth, setFinMonth] = useState<number>(nowRef.getMonth() + 1);
  const [finYear, setFinYear] = useState<number>(nowRef.getFullYear());
  const [finStatus, setFinStatus] = useState<string>('todos');
  const [financeData, setFinanceData] = useState<ClubPaymentsResponse | null>(null);
  const [finLoading, setFinLoading] = useState<boolean>(false);

  // Aba Relatórios
  const [reportsData, setReportsData] = useState<ClubReportsResponse | null>(null);
  const [repLoading, setRepLoading] = useState<boolean>(false);

  // Aba Configurações (Edição de Planos e Tolerância)
  const [editablePlans, setEditablePlans] = useState<ClubPlan[]>([]);
  const [toleranceInput, setToleranceInput] = useState<number>(3);
  const [newPlanModalOpen, setNewPlanModalOpen] = useState<boolean>(false);
  const [createPlanName, setCreatePlanName] = useState<string>('');
  const [createPlanWashes, setCreatePlanWashes] = useState<number>(2);
  const [createPlanType, setCreatePlanType] = useState<'simples' | 'cera_blend'>('simples');
  const [createPlanSmall, setCreatePlanSmall] = useState<number>(69.9);
  const [createPlanSuv, setCreatePlanSuv] = useState<number>(89.9);
  const [createPlanPickup, setCreatePlanPickup] = useState<number>(104.9);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const getPlanPrice = (plan: ClubPlan | undefined, porte: ClubVehicleSize): number => {
    if (!plan) return 0;
    if (porte === 'suv') return Number(plan.preco_suv || 0);
    if (porte === 'pickup') return Number(plan.preco_pickup || 0);
    return Number(plan.preco_carro_pequeno || 0);
  };

  const fetchCoreClubData = useCallback(async () => {
    try {
      setLoading(true);
      const [cfgRes, dashRes, subsRes] = await Promise.all([
        apiRequest<{ config: ClubConfig; plans: ClubPlan[] }>('/club/config', {
          forceRefresh: true,
        }),
        apiRequest<ClubDashboardResponse>('/club/dashboard', { forceRefresh: true }),
        apiRequest<ClubSubscription[]>('/club/subscriptions', { forceRefresh: true }),
      ]);
      setConfig(cfgRes.config);
      setToleranceInput(cfgRes.config.dias_tolerancia_inadimplencia);
      setPlans(cfgRes.plans || []);
      setEditablePlans((cfgRes.plans || []).map((p) => ({ ...p })));
      if (!newPlanoId && cfgRes.plans?.length > 0) {
        const firstActive = cfgRes.plans.find((p) => p.ativo) || cfgRes.plans[0];
        setNewPlanoId(firstActive.id);
      }
      setDashboard(dashRes);
      setSubscriptions(subsRes || []);

      // Atualizar card selecionado no balcão caso aberto
      setWashSelectedSub((prev) => {
        if (!prev) return null;
        return (subsRes || []).find((s) => s.id === prev.id) || prev;
      });
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao carregar Clube Primo Jato.');
    } finally {
      setLoading(false);
    }
  }, [newPlanoId]);

  useEffect(() => {
    fetchCoreClubData();
  }, []);

  // Carregar clientes da oficina quando abrir "Novo Assinante" (para autopreencher opcional)
  useEffect(() => {
    if (activeTab === 'new' && existingShopCustomers.length === 0) {
      apiRequest<Customer[]>('/customers')
        .then((list) => setExistingShopCustomers(Array.isArray(list) ? list : []))
        .catch(() => {});
    }
  }, [activeTab, existingShopCustomers.length]);

  // Carregar financeiro quando abrir aba Financeiro ou trocar mês/ano/status
  const fetchFinance = useCallback(async () => {
    try {
      setFinLoading(true);
      const res = await apiRequest<ClubPaymentsResponse>(
        `/club/payments?month=${finMonth}&year=${finYear}&status=${finStatus}`,
        { forceRefresh: true }
      );
      setFinanceData(res);
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao carregar financeiro do clube.');
    } finally {
      setFinLoading(false);
    }
  }, [finMonth, finYear, finStatus]);

  useEffect(() => {
    if (activeTab === 'finance') {
      fetchFinance();
    }
  }, [activeTab, fetchFinance]);

  // Carregar relatórios quando abrir aba Relatórios
  const fetchReports = useCallback(async () => {
    try {
      setRepLoading(true);
      const res = await apiRequest<ClubReportsResponse>('/club/reports', {
        forceRefresh: true,
      });
      setReportsData(res);
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao carregar relatórios do clube.');
    } finally {
      setRepLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'reports') {
      fetchReports();
    }
  }, [activeTab, fetchReports]);

  // Lista filtrada de assinantes na aba Assinantes
  const filteredSubscribers = useMemo(() => {
    return subscriptions.filter((s) => {
      if (subStatusFilter !== 'todos') {
        if (s.status_exibicao !== subStatusFilter) return false;
      }
      if (subPlanFilter !== 'todos' && s.plano_id !== subPlanFilter) {
        return false;
      }
      if (subSearch.trim()) {
        const q = subSearch.trim().toLowerCase();
        const qClean = q.replace(/[^a-z0-9]/g, '');
        const matchName = s.cliente_nome.toLowerCase().includes(q);
        const matchModel = s.veiculo_modelo.toLowerCase().includes(q);
        const matchPlate = qClean && s.veiculo_placa.toLowerCase().includes(qClean);
        const matchPhone =
          qClean && s.cliente_whatsapp.replace(/\D/g, '').includes(q.replace(/\D/g, ''));
        return Boolean(matchName || matchModel || matchPlate || matchPhone);
      }
      return true;
    });
  }, [subscriptions, subStatusFilter, subPlanFilter, subSearch]);

  // Resultados de busca rápida por placa no Balcão ("Registrar Lavagem")
  const washLookupMatches = useMemo(() => {
    const q = washPlateQuery.trim().toLowerCase();
    if (!q) return subscriptions.filter((s) => s.status !== 'cancelada').slice(0, 8);
    const qClean = q.replace(/[^a-z0-9]/g, '');
    return subscriptions.filter((s) => {
      const matchPlate = qClean && s.veiculo_placa.toLowerCase().includes(qClean);
      const matchName = s.cliente_nome.toLowerCase().includes(q);
      const matchModel = s.veiculo_modelo.toLowerCase().includes(q);
      return Boolean(matchPlate || matchName || matchModel);
    });
  }, [subscriptions, washPlateQuery]);

  // Executar registro de lavagem (com tratamento automático da exceção fora de Seg-Qui)
  const executeRegisterWash = async (
    targetSub: ClubSubscription,
    confirmarExcecao = false,
    extraObs?: string
  ) => {
    try {
      setSaving(true);
      const res = await apiRequest<{ message: string; subscription: ClubSubscription }>(
        '/club/usages',
        {
          method: 'POST',
          body: JSON.stringify({
            assinatura_id: targetSub.id,
            observacoes: extraObs ?? washNotes,
            confirmar_excecao: confirmarExcecao,
          }),
        }
      );
      showToast('success', res.message);
      setWashNotes('');
      setWashExceptionModalSub(null);
      setWashSelectedSub(res.subscription);
      await fetchCoreClubData();
    } catch (err: any) {
      // Verificar se o backend pediu confirmação manual de exceção p/ Sexta, Sábado ou Domingo
      const msg = String(err.message || '');
      if (
        msg.includes('Segunda a Quinta-feira') ||
        msg.toLowerCase().includes('autorizar manualmente uma exceção')
      ) {
        setWashExceptionModalSub({
          sub: targetSub,
          dayName: new Date().toLocaleDateString('pt-BR', { weekday: 'long' }),
          message: msg,
        });
      } else {
        showToast('error', msg || 'Não foi possível registrar a lavagem.');
      }
    } finally {
      setSaving(false);
    }
  };

  // Abrir modal de edição preenchido
  const openEditSubscriberModal = (sub: ClubSubscription) => {
    setDetailSubId(null);
    setEditingSub(sub);
    setEditCliNome(sub.cliente_nome || '');
    setEditCliWhatsapp(sub.cliente_whatsapp || '');
    setEditCliEmail(sub.cliente_email || '');
    setEditCliCpf(sub.cliente_cpf || '');
    setEditCliObs(sub.cliente_observacoes || '');
    setEditVehPlaca(sub.veiculo_placa || '');
    setEditVehModelo(sub.veiculo_modelo || '');
    setEditVehCor(sub.veiculo_cor || '');
    setEditVehPorte(sub.veiculo_porte || 'carro_pequeno');
    setEditPlanoId(sub.plano_id || '');
    setEditValorMensal(Number(sub.valor_mensal || 0));
    setEditDiaVencimento(Number(sub.dia_vencimento || 10));
    setEditStatus(sub.status || 'ativa');
    setEditCancelAgendado(Boolean(sub.cancelamento_agendado));
  };

  const handleSaveEditSubscriber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSub) return;
    try {
      setSaving(true);
      await apiRequest(`/club/subscriptions/${editingSub.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          cliente: {
            nome: editCliNome.trim(),
            whatsapp: editCliWhatsapp.trim(),
            email: editCliEmail.trim() || null,
            cpf: editCliCpf.trim() || null,
            observacoes: editCliObs.trim() || null,
          },
          veiculo: {
            placa: editVehPlaca.trim().toUpperCase(),
            modelo: editVehModelo.trim(),
            cor: editVehCor.trim(),
            porte: editVehPorte,
          },
          plano_id: editPlanoId,
          valor_mensal: editValorMensal,
          dia_vencimento: editDiaVencimento,
          status: editStatus,
          cancelamento_agendado: editCancelAgendado,
        }),
      });
      showToast('success', `Assinante ${editCliNome.trim()} atualizado com sucesso!`);
      setEditingSub(null);
      await fetchCoreClubData();
      if (activeTab === 'finance') await fetchFinance();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao salvar alterações do assinante.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSubscriber = async (sub: ClubSubscription) => {
    const confirmed = window.confirm(
      `Tem certeza que deseja EXCLUIR permanentemente o assinante "${sub.cliente_nome}" (veículo ${sub.veiculo_modelo} - placa ${sub.veiculo_placa})?\n\nEssa ação removerá a assinatura, o histórico de lavagens e os pagamentos do clube.`
    );
    if (!confirmed) return;
    try {
      setSaving(true);
      await apiRequest(`/club/subscriptions/${sub.id}`, {
        method: 'DELETE',
      });
      showToast('success', `Assinante ${sub.cliente_nome} excluído com sucesso!`);
      if (detailSubId === sub.id) setDetailSubId(null);
      if (washSelectedSub?.id === sub.id) setWashSelectedSub(null);
      await fetchCoreClubData();
      if (activeTab === 'finance') await fetchFinance();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao excluir assinante.');
    } finally {
      setSaving(false);
    }
  };

  // Abrir tela de balcão já com o assinante selecionado
  const jumpToWashCounter = (sub: ClubSubscription) => {
    setDetailSubId(null);
    setWashSelectedSub(sub);
    setWashPlateQuery(sub.veiculo_placa);
    setActiveTab('wash');
  };

  // Registrar pagamento rápido direto da tabela de assinantes ou dashboard
  const handleQuickPayFromList = async (
    sub: ClubSubscription,
    forma: ClubPaymentMethod = 'pix'
  ) => {
    try {
      setSaving(true);
      await apiRequest(`/club/subscriptions/${sub.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({ forma_pagamento: forma }),
      });
      showToast('success', `Pagamento de ${sub.cliente_nome} confirmado!`);
      await fetchCoreClubData();
      if (activeTab === 'finance') await fetchFinance();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao registrar pagamento.');
    } finally {
      setSaving(false);
    }
  };

  const handlePayInvoiceId = async (paymentId: string, forma: ClubPaymentMethod = 'pix') => {
    try {
      setSaving(true);
      await apiRequest(`/club/payments/${paymentId}/pay`, {
        method: 'POST',
        body: JSON.stringify({ forma_pagamento: forma }),
      });
      showToast('success', 'Pagamento baixado com sucesso!');
      await Promise.all([fetchCoreClubData(), fetchFinance()]);
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao baixar pagamento.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelFromList = async (sub: ClubSubscription) => {
    const motivo = window.prompt(
      sub.ciclo_pago
        ? `Cancelar assinatura de ${sub.cliente_nome}? O cliente manterá acesso até ${new Date(
            sub.ciclo_fim
          ).toLocaleDateString('pt-BR')} (fim do ciclo já pago). Informe o motivo:`
        : `Cancelar assinatura de ${sub.cliente_nome}? Informe o motivo:`,
      'Solicitação do cliente (sem fidelidade)'
    );
    if (motivo === null) return;
    try {
      setSaving(true);
      await apiRequest(`/club/subscriptions/${sub.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ motivo }),
      });
      showToast(
        'success',
        sub.ciclo_pago
          ? 'Cancelamento registrado! Acesso mantido até o fim do ciclo pago.'
          : 'Assinatura cancelada!'
      );
      await fetchCoreClubData();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao cancelar assinatura.');
    } finally {
      setSaving(false);
    }
  };

  // Criar Nova Assinatura
  const handleCreateSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanoId) {
      showToast('error', 'Selecione um plano do Clube.');
      return;
    }
    try {
      setSaving(true);
      const created = await apiRequest<ClubSubscription>('/club/subscriptions', {
        method: 'POST',
        body: JSON.stringify({
          cliente: {
            nome: newCliNome.trim(),
            whatsapp: newCliWhatsapp.trim(),
            email: newCliEmail.trim() || null,
            cpf: newCliCpf.trim() || null,
            observacoes: newCliObs.trim() || null,
          },
          veiculo: {
            placa: newVehPlaca.trim().toUpperCase(),
            modelo: newVehModelo.trim(),
            cor: newVehCor.trim(),
            porte: newVehPorte,
            foto_url: newVehFoto.trim() || null,
          },
          plano_id: newPlanoId,
          dia_vencimento: newDiaVencimento,
          data_inicio: newDataInicio,
          forma_pagamento: newFormaPagto,
          primeiro_pagamento_pago: newPrimeiroPago,
        }),
      });

      showToast(
        'success',
        `Assinatura de ${created.cliente_nome} (${created.veiculo_placa}) criada com sucesso!`
      );
      // Limpar campos
      setNewCliNome('');
      setNewCliWhatsapp('');
      setNewCliEmail('');
      setNewCliCpf('');
      setNewCliObs('');
      setNewVehPlaca('');
      setNewVehModelo('');
      setNewVehCor('');
      setNewVehFoto('');
      setShopCustomerQuery('');
      await fetchCoreClubData();
      setActiveTab('subscribers');
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao cadastrar novo assinante.');
    } finally {
      setSaving(false);
    }
  };

  // Exportar CSV Financeiro do Clube
  const handleExportFinanceCsv = () => {
    if (!financeData) return;
    const rows: string[] = [];
    rows.push('"CLUBE PRIMO JATO - RELATÓRIO FINANCEIRO DE ASSINATURAS"');
    rows.push(`"Competência: ${financeData.competencia}";"Gerado em: ${new Date().toLocaleString('pt-BR')}"`);
    rows.push(
      `"Total Recebido: ${formatCurrency(financeData.summary.totalRecebido)}";"Total a Receber: ${formatCurrency(financeData.summary.totalAReceber)}";"Em Atraso: ${formatCurrency(financeData.summary.totalAtrasado)}"`
    );
    rows.push('');
    rows.push(
      '"Cliente";"WhatsApp";"Placa";"Veículo";"Porte";"Plano";"Competência";"Vencimento";"Valor";"Forma Pagto";"Status";"Data Pagamento"'
    );

    financeData.payments.forEach((p) => {
      rows.push(
        [
          `"${(p.cliente_nome || '').replace(/"/g, '""')}"`,
          `"${p.cliente_whatsapp || ''}"`,
          `"${p.veiculo_placa || ''}"`,
          `"${(p.veiculo_modelo || '').replace(/"/g, '""')}"`,
          `"${p.veiculo_porte ? PORTE_LABELS[p.veiculo_porte] : ''}"`,
          `"${p.plano_nome || ''}"`,
          `"${p.competencia}"`,
          `"${new Date(p.data_vencimento).toLocaleDateString('pt-BR')}"`,
          `"${formatCurrency(p.valor)}"`,
          `"${p.forma_pagamento === 'cartao' ? 'Cartão' : 'Pix'}"`,
          `"${p.status.toUpperCase()}"`,
          `"${p.data_pagamento ? new Date(p.data_pagamento).toLocaleDateString('pt-BR') : '-'}"`,
        ].join(';')
      );
    });

    const blob = new Blob(['\ufeff' + rows.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `clube_primo_jato_financeiro_${financeData.competencia.replace('/', '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Salvar alterações de um plano nas Configurações
  const handleSavePlanConfig = async (plan: ClubPlan) => {
    try {
      setSaving(true);
      await apiRequest(`/club/plans/${plan.id}`, {
        method: 'PUT',
        body: JSON.stringify(plan),
      });
      showToast('success', `Plano ${plan.nome} atualizado com sucesso!`);
      await fetchCoreClubData();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao salvar plano.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTolerance = async () => {
    try {
      setSaving(true);
      await apiRequest('/club/config', {
        method: 'PUT',
        body: JSON.stringify({ dias_tolerancia_inadimplencia: toleranceInput }),
      });
      showToast('success', 'Dias de tolerância de inadimplência atualizados!');
      await fetchCoreClubData();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao salvar configuração.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNewPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiRequest('/club/plans', {
        method: 'POST',
        body: JSON.stringify({
          nome: createPlanName.trim(),
          lavagens_por_mes: createPlanWashes,
          tipo_lavagem: createPlanType,
          preco_carro_pequeno: createPlanSmall,
          preco_suv: createPlanSuv,
          preco_pickup: createPlanPickup,
        }),
      });
      showToast('success', 'Novo plano adicionado ao Clube!');
      setNewPlanModalOpen(false);
      setCreatePlanName('');
      await fetchCoreClubData();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao criar plano.');
    } finally {
      setSaving(false);
    }
  };

  const selectedNewPlanObj = useMemo(
    () => plans.find((p) => p.id === newPlanoId),
    [plans, newPlanoId]
  );
  const autoCalculatedPrice = getPlanPrice(selectedNewPlanObj, newVehPorte);

  const renderStatusPill = (s: ClubSubscription) => {
    if (s.cancelamento_agendado && s.status === 'ativa') {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
          Ativa (Até Fim Ciclo)
        </span>
      );
    }
    const styles: Record<string, { label: string; cls: string }> = {
      ativa: {
        label: 'Ativa',
        cls: 'bg-color-success/20 text-color-success border-color-success/30',
      },
      aguardando_pagamento: {
        label: 'Aguardando Pagto',
        cls: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
      },
      inadimplente: {
        label: 'Inadimplente',
        cls: 'bg-color-error/20 text-color-error border-color-error/30',
      },
      pausada: {
        label: 'Pausada',
        cls: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
      },
      cancelada: {
        label: 'Cancelada',
        cls: 'bg-neutral-700/40 text-neutral-400 border-neutral-600',
      },
    };
    const st = styles[s.status_exibicao] || styles[s.status] || styles.ativa;
    return (
      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${st.cls}`}>
        {st.label}
      </span>
    );
  };

  const buildWaUrl = (phone: string, text?: string) => {
    const digits = String(phone || '')
      .replace(/\D/g, '')
      .replace(/^0+/, '');
    const full = digits.startsWith('55') ? digits : `55${digits}`;
    return text
      ? `https://wa.me/${full}?text=${encodeURIComponent(text)}`
      : `https://wa.me/${full}`;
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Toast Feedback */}
      {feedback && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-3 rounded-xl shadow-2xl border text-xs font-bold flex items-center gap-2 ${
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

      {/* Cabeçalho Oficial do Clube Primo Jato */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-surface-container-highest pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-main-gold to-dark-gold text-deep-black flex items-center justify-center shadow-gold-glow">
              <span className="material-symbols-outlined text-2xl font-bold">
                workspace_premium
              </span>
            </div>
            <div>
              <h1 className="font-headline text-2xl md:text-3xl font-bold text-brand-white">
                Clube Primo Jato
              </h1>
              <p className="text-xs text-brand-gray">
                Assinatura mensal de lavagens • Seg. a Qui. • 1 veículo por plano • Sem fidelidade •
                Prioridade + 15% OFF extras + Leva e Traz
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('wash')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow"
          >
            <span className="material-symbols-outlined text-base">local_car_wash</span>
            <span>Registrar Lavagem (Balcão)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('new')}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold transition shadow"
          >
            <span className="material-symbols-outlined text-base">person_add</span>
            <span>+ Novo Assinante</span>
          </button>

          <button
            type="button"
            onClick={fetchCoreClubData}
            className="p-2 rounded-lg bg-surface-container hover:bg-surface-container-high border border-surface-container-highest text-brand-gray hover:text-brand-white"
            title="Atualizar dados do Clube"
          >
            <span className="material-symbols-outlined text-base">refresh</span>
          </button>
        </div>
      </div>

      {/* Barra de Sub-Abas do Clube */}
      <div className="flex flex-wrap gap-1.5 bg-graphite-black p-1.5 rounded-xl border border-surface-container-highest">
        {(
          [
            { id: 'dashboard', label: 'Dashboard', icon: 'space_dashboard' },
            { id: 'wash', label: 'Registrar Lavagem', icon: 'local_car_wash' },
            {
              id: 'subscribers',
              label: `Assinantes (${subscriptions.length})`,
              icon: 'card_membership',
            },
            { id: 'new', label: 'Novo Assinante', icon: 'person_add' },
            { id: 'finance', label: 'Financeiro do Clube', icon: 'payments' },
            {
              id: 'reminders',
              label: `Lembretes WhatsApp (${dashboard?.reminders?.length || 0})`,
              icon: 'notifications_active',
            },
            { id: 'reports', label: 'Relatórios & Churn', icon: 'monitoring' },
            { id: 'settings', label: 'Configurações & Preços', icon: 'tune' },
          ] as { id: ClubTab; label: string; icon: string }[]
        ).map((tab) => {
          const isAct = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition ${
                isAct
                  ? 'bg-main-gold text-deep-black shadow'
                  : 'text-brand-gray hover:text-brand-white hover:bg-surface-container'
              }`}
            >
              <span className="material-symbols-outlined text-base">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading && !dashboard ? (
        <div className="py-20 text-center text-main-gold">
          <span className="material-symbols-outlined animate-spin text-4xl">sync</span>
          <p className="text-xs text-brand-gray mt-2">Carregando Clube Primo Jato...</p>
        </div>
      ) : (
        <>
          {/* =================================================================== */}
          {/* 1. DASHBOARD DO CLUBE                                               */}
          {/* =================================================================== */}
          {activeTab === 'dashboard' && dashboard && (
            <div className="space-y-6">
              {/* 4 KPI Cards Principais */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-xl bg-graphite-black border border-surface-container-highest">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase font-bold text-outline">
                      Assinantes Ativos
                    </span>
                    <span className="material-symbols-outlined text-main-gold">
                      workspace_premium
                    </span>
                  </div>
                  <p className="font-mono text-3xl font-black text-brand-white mt-2">
                    {dashboard.cards.activeSubscribers}
                  </p>
                  <p className="text-[11px] text-brand-gray mt-1">
                    {dashboard.cards.totalNonCancelled} vínculo(s) não cancelado(s)
                  </p>
                </div>

                <div className="p-5 rounded-xl bg-graphite-black border border-main-gold/40 bg-gradient-to-b from-main-gold/5 to-transparent">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase font-bold text-main-gold">
                      Receita Mensal Recorrente
                    </span>
                    <span className="material-symbols-outlined text-main-gold">autorenew</span>
                  </div>
                  <p className="font-mono text-3xl font-black text-bright-gold mt-2">
                    {formatCurrency(dashboard.cards.mrr)}
                  </p>
                  <p className="text-[11px] text-brand-gray mt-1">
                    Soma das assinaturas ativas e pagas
                  </p>
                </div>

                <div className="p-5 rounded-xl bg-graphite-black border border-surface-container-highest">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase font-bold text-outline">
                      Pendentes / Atrasados (Mês)
                    </span>
                    <span className="material-symbols-outlined text-amber-400">
                      pending_actions
                    </span>
                  </div>
                  <p className="font-mono text-3xl font-black text-amber-400 mt-2">
                    {formatCurrency(dashboard.cards.pendingPaymentsAmount)}
                  </p>
                  <p className="text-[11px] text-brand-gray mt-1">
                    {dashboard.cards.pendingPaymentsCount} cobrança(s) pendente(s) no mês
                  </p>
                </div>

                <div className="p-5 rounded-xl bg-graphite-black border border-surface-container-highest">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase font-bold text-outline">
                      Lavagens Realizadas no Mês
                    </span>
                    <span className="material-symbols-outlined text-color-success">
                      local_car_wash
                    </span>
                  </div>
                  <p className="font-mono text-3xl font-black text-color-success mt-2">
                    {dashboard.cards.washesThisMonth}
                  </p>
                  <p className="text-[11px] text-brand-gray mt-1">
                    Lavagens consumidas pelos assinantes
                  </p>
                </div>
              </div>

              {/* Faixa de Benefícios & Regras Oficiais */}
              <div className="p-4 rounded-xl bg-surface-container border border-main-gold/30 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-main-gold text-xl shrink-0">
                    verified
                  </span>
                  <div className="text-brand-gray">
                    <strong className="text-brand-white">Benefícios Oficiais do Assinante:</strong>{' '}
                    Prioridade de agenda • <strong className="text-main-gold">15% OFF</strong> em
                    higienização, descontaminação de pintura e limpeza de chassis • Sistema{' '}
                    <strong className="text-main-gold">Leva e Traz</strong> • Uso de Segunda a
                    Quinta (não cumulativo).
                  </div>
                </div>
                {dashboard.reminders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('reminders')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 font-bold whitespace-nowrap hover:bg-emerald-600/30"
                  >
                    {dashboard.reminders.length} Lembrete(s) WhatsApp prontos →
                  </button>
                )}
              </div>

              {/* 2 Colunas: Vencimentos Próximos 7 Dias & Inadimplentes */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Vencimentos dos Próximos 7 Dias */}
                <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden">
                  <div className="p-4 bg-surface-container-high border-b border-surface-container-highest flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-main-gold">event</span>
                      <h2 className="font-headline font-bold text-sm text-brand-white">
                        Vencimentos nos Próximos 7 Dias
                      </h2>
                    </div>
                    <span className="text-xs font-mono font-bold text-main-gold">
                      {dashboard.upcomingExpirations.length}
                    </span>
                  </div>

                  <div className="divide-y divide-surface-container-highest/60 max-h-96 overflow-y-auto">
                    {dashboard.upcomingExpirations.length === 0 ? (
                      <p className="p-8 text-center text-xs text-outline">
                        Nenhum vencimento pendente para os próximos 7 dias.
                      </p>
                    ) : (
                      dashboard.upcomingExpirations.map((item: any) => (
                        <div
                          key={item.id}
                          className="p-3.5 flex items-center justify-between gap-3 text-xs hover:bg-surface-container/40"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-brand-white truncate">
                              {item.cliente_nome}
                            </p>
                            <p className="text-[11px] text-brand-gray truncate">
                              {item.veiculo_modelo} •{' '}
                              <span className="font-mono text-main-gold">{item.veiculo_placa}</span>{' '}
                              • Plano {item.plano_nome}
                            </p>
                            <p className="text-[10px] text-amber-400 mt-0.5">
                              Vence em:{' '}
                              <strong>
                                {new Date(item.data_vencimento).toLocaleDateString('pt-BR')}
                              </strong>
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-bold text-brand-white">
                              {formatCurrency(Number(item.valor || 0))}
                            </span>
                            {item.status !== 'renovacao_proxima' && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handlePayInvoiceId(item.id, 'pix')}
                                className="px-2.5 py-1 rounded bg-color-success text-deep-black font-bold text-[11px]"
                                title="Confirmar pagamento"
                              >
                                Pagar
                              </button>
                            )}
                            <a
                              href={buildWaUrl(
                                item.cliente_whatsapp,
                                `Olá, ${item.cliente_nome}! Passando para lembrar da renovação do seu Clube Primo Jato (Plano ${item.plano_nome} - ${item.veiculo_placa}) com vencimento em ${new Date(
                                  item.data_vencimento
                                ).toLocaleDateString('pt-BR')} no valor de ${formatCurrency(
                                  Number(item.valor || 0)
                                )}.`
                              )}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30"
                              title="Enviar lembrete no WhatsApp"
                            >
                              <span className="material-symbols-outlined text-sm leading-none">
                                chat
                              </span>
                            </a>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Lista de Inadimplentes / Pagamentos Vencidos */}
                <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden">
                  <div className="p-4 bg-surface-container-high border-b border-surface-container-highest flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-color-error">warning</span>
                      <h2 className="font-headline font-bold text-sm text-brand-white">
                        Inadimplentes / Pagamentos Vencidos
                      </h2>
                    </div>
                    <span className="text-xs font-mono font-bold text-color-error">
                      {dashboard.inadimplentes.length}
                    </span>
                  </div>

                  <div className="divide-y divide-surface-container-highest/60 max-h-96 overflow-y-auto">
                    {dashboard.inadimplentes.length === 0 ? (
                      <p className="p-8 text-center text-xs text-outline">
                        Nenhum assinante inadimplente no momento.
                      </p>
                    ) : (
                      dashboard.inadimplentes.map((sub) => (
                        <div
                          key={sub.id}
                          className="p-3.5 flex items-center justify-between gap-3 text-xs hover:bg-surface-container/40"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-brand-white truncate">
                                {sub.cliente_nome}
                              </p>
                              {renderStatusPill(sub)}
                            </div>
                            <p className="text-[11px] text-brand-gray truncate">
                              {sub.veiculo_modelo} •{' '}
                              <span className="font-mono text-main-gold">{sub.veiculo_placa}</span>{' '}
                              • Plano {sub.plano_nome}
                            </p>
                            <p className="text-[10px] text-color-error mt-0.5">
                              Vencido desde:{' '}
                              {new Date(sub.proximo_vencimento).toLocaleDateString('pt-BR')} • Uso
                              bloqueado
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-bold text-brand-white">
                              {formatCurrency(sub.valor_mensal)}
                            </span>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleQuickPayFromList(sub, 'pix')}
                              className="px-2.5 py-1 rounded bg-color-success text-deep-black font-bold text-[11px]"
                            >
                              Regularizar
                            </button>
                            <a
                              href={buildWaUrl(
                                sub.cliente_whatsapp,
                                `Olá, ${sub.cliente_nome}! Sua assinatura do Clube Primo Jato (${sub.veiculo_modelo} - ${sub.veiculo_placa}) encontra-se com pagamento pendente (${formatCurrency(
                                  sub.valor_mensal
                                )}). Vamos regularizar hoje via Pix ou Cartão para liberar suas lavagens?`
                              )}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30"
                              title="Cobrar no WhatsApp"
                            >
                              <span className="material-symbols-outlined text-sm leading-none">
                                chat
                              </span>
                            </a>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =================================================================== */}
          {/* 2. REGISTRAR LAVAGEM (AÇÃO RÁPIDA DE BALCÃO 1-CLIQUE)               */}
          {/* =================================================================== */}
          {activeTab === 'wash' && (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
              {/* Coluna Esquerda: Busca Rápida por Placa */}
              <div className="lg:col-span-2 bg-graphite-black border border-surface-container-highest rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="font-headline font-bold text-base text-brand-white flex items-center gap-2">
                    <span className="material-symbols-outlined text-main-gold">pin</span>
                    Buscar Veículo no Balcão
                  </h2>
                  <p className="text-xs text-brand-gray mt-0.5">
                    Digite a placa (ou nome do cliente) para localizar a assinatura e confirmar a
                    lavagem em 1 clique.
                  </p>
                </div>

                <div className="relative">
                  <span className="material-symbols-outlined text-outline absolute left-3 top-2.5">
                    search
                  </span>
                  <input
                    type="text"
                    value={washPlateQuery}
                    onChange={(e) => setWashPlateQuery(e.target.value.toUpperCase())}
                    placeholder="Ex: ABC1D23 ou Nome..."
                    autoFocus
                    className="w-full bg-surface-container-lowest border-2 border-main-gold/40 rounded-xl pl-10 pr-4 py-2.5 text-brand-white font-mono text-sm uppercase focus:outline-none focus:border-main-gold"
                  />
                </div>

                <div className="space-y-2 max-h-[420px] overflow-y-auto">
                  {washLookupMatches.length === 0 ? (
                    <p className="p-6 text-center text-xs text-outline">
                      Nenhum assinante encontrado para "{washPlateQuery}".
                    </p>
                  ) : (
                    washLookupMatches.map((item) => {
                      const selected = washSelectedSub?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setWashSelectedSub(item)}
                          className={`w-full text-left p-3 rounded-xl border transition flex items-center justify-between gap-3 ${
                            selected
                              ? 'bg-main-gold/15 border-main-gold'
                              : 'bg-surface-container-lowest border-surface-container-highest hover:border-main-gold/40'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded bg-surface-container-highest font-mono font-black text-xs text-main-gold">
                                {item.veiculo_placa}
                              </span>
                              <span className="font-bold text-xs text-brand-white truncate">
                                {item.veiculo_modelo}
                              </span>
                            </div>
                            <p className="text-[11px] text-brand-gray truncate mt-1">
                              {item.cliente_nome} • Plano {item.plano_nome}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            {renderStatusPill(item)}
                            <p className="text-[11px] font-mono font-bold text-brand-white mt-1">
                              Saldo: {item.saldo_disponivel}/{item.plano_lavagens_por_mes}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Coluna Direita: Painel 1-Clique de Confirmação da Lavagem */}
              <div className="lg:col-span-3 bg-graphite-black border border-surface-container-highest rounded-xl p-5 flex flex-col justify-between">
                {!washSelectedSub ? (
                  <div className="py-20 text-center space-y-2">
                    <span className="material-symbols-outlined text-5xl text-outline">
                      directions_car
                    </span>
                    <p className="text-sm font-bold text-brand-white">
                      Selecione um veículo ao lado para registrar a lavagem
                    </p>
                    <p className="text-xs text-brand-gray">
                      O sistema verificará automaticamente o saldo do ciclo, pagamento e dia da
                      semana (Segunda a Quinta).
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* Card de Identificação do Veículo & Foto */}
                    <div className="p-4 rounded-xl bg-surface-container-lowest border border-surface-container-highest flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        {washSelectedSub.veiculo_foto_url ? (
                          <img
                            src={washSelectedSub.veiculo_foto_url}
                            alt={washSelectedSub.veiculo_modelo}
                            className="w-16 h-16 rounded-xl object-cover border border-main-gold/40"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-xl bg-main-gold/15 border border-main-gold/40 flex items-center justify-center text-main-gold">
                            <span className="material-symbols-outlined text-3xl">
                              directions_car
                            </span>
                          </div>
                        )}
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2.5 py-0.5 rounded bg-main-gold text-deep-black font-mono font-black text-sm">
                              {washSelectedSub.veiculo_placa}
                            </span>
                            <h3 className="font-headline font-bold text-lg text-brand-white">
                              {washSelectedSub.veiculo_modelo}
                            </h3>
                            {renderStatusPill(washSelectedSub)}
                          </div>
                          <p className="text-xs text-brand-gray mt-1">
                            Cliente: <strong className="text-brand-white">{washSelectedSub.cliente_nome}</strong>{' '}
                            • Cor: {washSelectedSub.veiculo_cor || 'Não informada'} •{' '}
                            {PORTE_LABELS[washSelectedSub.veiculo_porte]}
                          </p>
                          <p className="text-xs text-main-gold font-semibold mt-0.5">
                            Plano {washSelectedSub.plano_nome} —{' '}
                            {washSelectedSub.plano_tipo_lavagem === 'cera_blend'
                              ? 'Lavagem Técnica + Cera Blend'
                              : 'Lavagem Simples'}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setDetailSubId(washSelectedSub.id)}
                        className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-brand-white border border-surface-container-highest"
                      >
                        Ficha Completa
                      </button>
                    </div>

                    {/* Medidor Grande de Saldo do Ciclo */}
                    <div className="p-4 rounded-xl bg-surface-container border border-surface-container-highest space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="uppercase font-bold text-outline">
                          Saldo de Lavagens neste Ciclo
                        </span>
                        <span className="text-brand-gray">
                          Ciclo: {new Date(washSelectedSub.ciclo_inicio).toLocaleDateString('pt-BR')}{' '}
                          até {new Date(washSelectedSub.ciclo_fim).toLocaleDateString('pt-BR')}
                        </span>
                      </div>

                      <div className="flex items-end justify-between">
                        <div>
                          <span
                            className={`font-mono text-4xl font-black ${
                              washSelectedSub.saldo_disponivel > 0
                                ? 'text-color-success'
                                : 'text-color-error'
                            }`}
                          >
                            {washSelectedSub.saldo_disponivel}
                          </span>
                          <span className="text-sm text-brand-gray ml-2">
                            restante(s) •{' '}
                            <strong className="text-brand-white">
                              {washSelectedSub.usos_no_ciclo} de{' '}
                              {washSelectedSub.plano_lavagens_por_mes} usadas
                            </strong>
                          </span>
                        </div>
                      </div>

                      <div className="w-full h-3.5 bg-surface-container-lowest rounded-full overflow-hidden border border-surface-container-highest">
                        <div
                          className={`h-full transition-all ${
                            washSelectedSub.saldo_disponivel === 0
                              ? 'bg-color-error'
                              : 'bg-color-success'
                          }`}
                          style={{
                            width: `${Math.min(
                              100,
                              (washSelectedSub.usos_no_ciclo /
                                Math.max(1, washSelectedSub.plano_lavagens_por_mes)) *
                                100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* Alertas de Regras de Negócio */}
                    {!washSelectedSub.dia_semana_valido_hoje && (
                      <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs flex items-start gap-2.5">
                        <span className="material-symbols-outlined text-lg shrink-0">warning</span>
                        <div>
                          <strong>Aviso de Dia Restrito (Sexta, Sábado ou Domingo):</strong> Os
                          planos do Clube Primo Jato são válidos somente de{' '}
                          <strong>Segunda a Quinta-feira</strong>. Caso clique em registrar, o
                          sistema solicitará confirmação manual de exceção e gravará nas observações.
                        </div>
                      </div>
                    )}

                    {washSelectedSub.motivo_bloqueio_uso && (
                      <div className="p-4 rounded-xl bg-color-error/15 border-2 border-color-error/50 text-color-error text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <span className="material-symbols-outlined text-xl shrink-0">block</span>
                          <div>
                            <strong className="block text-sm">Uso Bloqueado</strong>
                            <span>{washSelectedSub.motivo_bloqueio_uso}</span>
                          </div>
                        </div>

                        {!washSelectedSub.ciclo_pago && washSelectedSub.status !== 'cancelada' && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleQuickPayFromList(washSelectedSub, 'pix')}
                            className="px-3.5 py-2 rounded-lg bg-color-success text-deep-black font-bold text-xs whitespace-nowrap"
                          >
                            Confirmar Pagamento Agora
                          </button>
                        )}
                      </div>
                    )}

                    {/* Observação opcional + Botão 1-Clique */}
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs text-outline font-semibold mb-1">
                          Observações desta Lavagem (Opcional)
                        </label>
                        <input
                          type="text"
                          value={washNotes}
                          onChange={(e) => setWashNotes(e.target.value)}
                          placeholder="Ex: Agendado via WhatsApp, Leva e Traz, higienização c/ 15% OFF..."
                          className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:outline-none focus:border-main-gold"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={saving || !washSelectedSub.liberada_para_uso}
                        onClick={() => executeRegisterWash(washSelectedSub, false)}
                        className="w-full py-3.5 rounded-xl bg-main-gold hover:bg-bright-gold text-deep-black font-headline font-black text-sm uppercase tracking-wider shadow-lg transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                      >
                        <span className="material-symbols-outlined">check_circle</span>
                        <span>
                          {saving
                            ? 'Registrando...'
                            : `Confirmar 1 Lavagem (${
                                washSelectedSub.plano_tipo_lavagem === 'cera_blend'
                                  ? 'Lavagem + Cera Blend'
                                  : 'Lavagem Simples'
                              })`}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =================================================================== */}
          {/* 3. ASSINANTES (TABELA COMPLETA COM BUSCA E FILTROS)                 */}
          {/* =================================================================== */}
          {activeTab === 'subscribers' && (
            <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden">
              {/* Filtros */}
              <div className="p-4 bg-surface-container-high border-b border-surface-container-highest flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <div className="relative flex-1 min-w-[220px] max-w-md">
                    <span className="material-symbols-outlined text-outline text-base absolute left-3 top-2.5">
                      search
                    </span>
                    <input
                      type="text"
                      value={subSearch}
                      onChange={(e) => setSubSearch(e.target.value)}
                      placeholder="Buscar por nome, placa ou WhatsApp..."
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg pl-9 pr-3 py-2 text-xs text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>

                  <select
                    value={subStatusFilter}
                    onChange={(e) => setSubStatusFilter(e.target.value)}
                    className="bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:outline-none focus:border-main-gold"
                  >
                    <option value="todos">Todos os Status</option>
                    <option value="ativa">Ativas (Ciclo Pago)</option>
                    <option value="aguardando_pagamento">Aguardando Pagamento</option>
                    <option value="inadimplente">Inadimplentes</option>
                    <option value="pausada">Pausadas</option>
                    <option value="cancelada">Canceladas</option>
                  </select>

                  <select
                    value={subPlanFilter}
                    onChange={(e) => setSubPlanFilter(e.target.value)}
                    className="bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:outline-none focus:border-main-gold"
                  >
                    <option value="todos">Todos os Planos</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        Plano {p.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('new')}
                  className="px-4 py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold flex items-center gap-1.5 shrink-0"
                >
                  <span className="material-symbols-outlined text-sm">person_add</span>
                  <span>Novo Assinante</span>
                </button>
              </div>

              {/* Tabela */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-container text-outline uppercase text-[10px] tracking-wider border-b border-surface-container-highest">
                      <th className="py-3 px-3.5 font-bold">Cliente</th>
                      <th className="py-3 px-3 font-bold">Veículo / Placa</th>
                      <th className="py-3 px-3 font-bold">Plano</th>
                      <th className="py-3 px-3 font-bold">Porte</th>
                      <th className="py-3 px-3 text-right font-bold">Valor</th>
                      <th className="py-3 px-3 font-bold">Saldo do Ciclo</th>
                      <th className="py-3 px-3 font-bold">Vencimento</th>
                      <th className="py-3 px-3 font-bold">Status</th>
                      <th className="py-3 px-3.5 text-right font-bold">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container-highest/60">
                    {filteredSubscribers.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-outline">
                          Nenhum assinante encontrado.
                        </td>
                      </tr>
                    ) : (
                      filteredSubscribers.map((s) => (
                        <tr key={s.id} className="hover:bg-surface-container/40 transition">
                          <td className="py-3 px-3.5">
                            <div className="font-bold text-brand-white">{s.cliente_nome}</div>
                            <div className="text-[11px] text-brand-gray">{s.cliente_whatsapp}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-brand-white">{s.veiculo_modelo}</div>
                            <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-surface-container-highest font-mono font-bold text-[11px] text-main-gold">
                              {s.veiculo_placa}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-brand-white">{s.plano_nome}</div>
                            <div className="text-[10px] text-outline">
                              {s.plano_tipo_lavagem === 'cera_blend' ? '+ Cera Blend' : 'Simples'}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-brand-gray">
                            {PORTE_LABELS[s.veiculo_porte]}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-main-gold whitespace-nowrap">
                            {formatCurrency(s.valor_mensal)}
                          </td>
                          <td className="py-3 px-3 min-w-[140px]">
                            <div className="flex items-center justify-between text-[11px]">
                              <strong className="text-brand-white">
                                {s.usos_no_ciclo} de {s.plano_lavagens_por_mes} usadas
                              </strong>
                              <span className="text-outline">({s.saldo_disponivel} rest.)</span>
                            </div>
                            <div className="w-full h-1.5 bg-surface-container-highest rounded-full overflow-hidden mt-1">
                              <div
                                className={`h-full ${
                                  s.saldo_disponivel === 0 ? 'bg-color-error' : 'bg-main-gold'
                                }`}
                                style={{
                                  width: `${Math.min(
                                    100,
                                    (s.usos_no_ciclo / Math.max(1, s.plano_lavagens_por_mes)) * 100
                                  )}%`,
                                }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-mono text-brand-white">
                              Dia {s.dia_vencimento}
                            </div>
                            <div className="text-[10px] text-outline">
                              Próx: {new Date(s.proximo_vencimento).toLocaleDateString('pt-BR')}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">{renderStatusPill(s)}</td>
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setDetailSubId(s.id)}
                                className="px-2.5 py-1 rounded bg-surface-container-high hover:bg-surface-container-highest text-brand-white font-semibold text-[11px]"
                                title="Ver detalhes do assinante"
                              >
                                Detalhes
                              </button>
                              {s.status !== 'cancelada' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => jumpToWashCounter(s)}
                                    className="px-2.5 py-1 rounded bg-main-gold/20 hover:bg-main-gold/30 text-main-gold font-bold text-[11px]"
                                    title="Registrar lavagem"
                                  >
                                    Lavar
                                  </button>
                                  {!s.ciclo_pago && (
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() => handleQuickPayFromList(s, 'pix')}
                                      className="px-2.5 py-1 rounded bg-color-success/20 hover:bg-color-success/30 text-color-success font-bold text-[11px]"
                                      title="Registrar pagamento do ciclo"
                                    >
                                      Pagar
                                    </button>
                                  )}
                                  {!s.cancelamento_agendado && (
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() => handleCancelFromList(s)}
                                      className="p-1 rounded text-brand-gray hover:text-amber-400"
                                      title="Cancelar assinatura"
                                    >
                                      <span className="material-symbols-outlined text-base leading-none">
                                        cancel
                                      </span>
                                    </button>
                                  )}
                                </>
                              )}
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => openEditSubscriberModal(s)}
                                className="p-1 rounded text-brand-gray hover:text-main-gold"
                                title="Editar assinante"
                              >
                                <span className="material-symbols-outlined text-base leading-none">
                                  edit
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleDeleteSubscriber(s)}
                                className="p-1 rounded text-brand-gray hover:text-color-error"
                                title="Excluir assinante"
                              >
                                <span className="material-symbols-outlined text-base leading-none">
                                  delete
                                </span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* =================================================================== */}
          {/* 4. NOVO ASSINANTE (FORMULÁRIO COMPLETO COM CÁLCULO AUTOMÁTICO)      */}
          {/* =================================================================== */}
          {activeTab === 'new' && (
            <form
              onSubmit={handleCreateSubscription}
              className="bg-graphite-black border border-surface-container-highest rounded-xl p-5 sm:p-6 space-y-6 max-w-5xl"
            >
              <div className="border-b border-surface-container-highest pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline font-bold text-lg text-brand-white">
                    Cadastrar Novo Assinante — Clube Primo Jato
                  </h2>
                  <p className="text-xs text-brand-gray">
                    1 veículo por plano • Valor mensal congelado no ato da assinatura conforme Plano
                    + Porte.
                  </p>
                </div>

                {/* Autopreencher opcional de cliente já existente na oficina */}
                {existingShopCustomers.length > 0 && (
                  <div className="w-full sm:w-72">
                    <select
                      value={shopCustomerQuery}
                      onChange={(e) => {
                        const cId = e.target.value;
                        setShopCustomerQuery(cId);
                        const found = existingShopCustomers.find((c) => c.id === cId);
                        if (found) {
                          setNewCliNome(found.name || '');
                          setNewCliWhatsapp(found.whatsapp || found.phone || '');
                          setNewCliEmail(found.email || '');
                          setNewCliCpf(found.document || '');
                          if (found.vehicles && found.vehicles.length > 0) {
                            const v0 = found.vehicles[0];
                            setNewVehPlaca(v0.plate || '');
                            setNewVehModelo(`${v0.brand || ''} ${v0.model || ''}`.trim());
                            setNewVehCor(v0.color || '');
                            if (v0.vehicleType === 'SUV') setNewVehPorte('suv');
                            else if (v0.vehicleType === 'PICAPE') setNewVehPorte('pickup');
                            else setNewVehPorte('carro_pequeno');
                          }
                        }
                      }}
                      className="w-full bg-surface-container-lowest border border-main-gold/40 rounded-lg px-3 py-1.5 text-xs text-brand-white"
                    >
                      <option value="">Importar dados de cliente da oficina (opcional)...</option>
                      {existingShopCustomers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.whatsapp || c.phone})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Etapa 1: Dados do Cliente */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-main-gold">
                  1. Dados do Assinante
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="sm:col-span-2">
                    <label className="block text-outline font-semibold mb-1">
                      Nome Completo *
                    </label>
                    <input
                      type="text"
                      required
                      value={newCliNome}
                      onChange={(e) => setNewCliNome(e.target.value)}
                      placeholder="Nome do assinante"
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">
                      WhatsApp (com DDD) *
                    </label>
                    <input
                      type="text"
                      required
                      value={newCliWhatsapp}
                      onChange={(e) => setNewCliWhatsapp(e.target.value)}
                      placeholder="(81) 99999-9999"
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">CPF (Opcional)</label>
                    <input
                      type="text"
                      value={newCliCpf}
                      onChange={(e) => setNewCliCpf(e.target.value)}
                      placeholder="000.000.000-00"
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-outline font-semibold mb-1">
                      E-mail (Opcional)
                    </label>
                    <input
                      type="email"
                      value={newCliEmail}
                      onChange={(e) => setNewCliEmail(e.target.value)}
                      placeholder="cliente@email.com"
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-outline font-semibold mb-1">
                      Observações (Opcional)
                    </label>
                    <input
                      type="text"
                      value={newCliObs}
                      onChange={(e) => setNewCliObs(e.target.value)}
                      placeholder="Preferência de dia/horário, endereço Leva e Traz..."
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                </div>
              </div>

              {/* Etapa 2: Dados do Veículo & Porte */}
              <div className="space-y-3 pt-3 border-t border-surface-container-highest">
                <h3 className="text-xs font-bold uppercase tracking-wider text-main-gold">
                  2. Veículo Vinculado ao Plano (Placa Única)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-outline font-semibold mb-1">Placa *</label>
                    <input
                      type="text"
                      required
                      maxLength={8}
                      value={newVehPlaca}
                      onChange={(e) => setNewVehPlaca(e.target.value.toUpperCase())}
                      placeholder="ABC1D23"
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono uppercase font-bold text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">
                      Modelo do Veículo *
                    </label>
                    <input
                      type="text"
                      required
                      value={newVehModelo}
                      onChange={(e) => setNewVehModelo(e.target.value)}
                      placeholder="Ex: Hyundai HB20 / Compass / Hilux"
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">Cor</label>
                    <input
                      type="text"
                      value={newVehCor}
                      onChange={(e) => setNewVehCor(e.target.value)}
                      placeholder="Ex: Preto, Branco, Prata"
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">
                      Porte do Veículo *
                    </label>
                    <select
                      value={newVehPorte}
                      onChange={(e) => setNewVehPorte(e.target.value as ClubVehicleSize)}
                      className="w-full bg-surface-container-lowest border-2 border-main-gold/50 rounded-lg px-3 py-2 font-bold text-brand-white focus:outline-none focus:border-main-gold"
                    >
                      <option value="carro_pequeno">Carro Pequeno</option>
                      <option value="suv">SUV / Carro Grande</option>
                      <option value="pickup">Pick-up</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Etapa 3: Escolha do Plano (Preço calculado automaticamente por Plano + Porte) */}
              <div className="space-y-3 pt-3 border-t border-surface-container-highest">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-main-gold">
                    3. Escolha do Plano ({PORTE_LABELS[newVehPorte]})
                  </h3>
                  <span className="text-[11px] text-brand-gray">
                    Preços exibidos automaticamente para{' '}
                    <strong className="text-brand-white">{PORTE_LABELS[newVehPorte]}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {plans
                    .filter((p) => p.ativo)
                    .map((plan) => {
                      const price = getPlanPrice(plan, newVehPorte);
                      const isSelected = newPlanoId === plan.id;
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setNewPlanoId(plan.id)}
                          className={`text-left p-4 rounded-xl border-2 transition flex flex-col justify-between space-y-3 ${
                            isSelected
                              ? 'border-main-gold bg-main-gold/10 shadow-gold-glow'
                              : 'border-surface-container-highest bg-surface-container-lowest hover:border-main-gold/40'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="font-headline font-black text-base text-brand-white">
                                {plan.nome}
                              </span>
                              {isSelected && (
                                <span className="material-symbols-outlined text-main-gold">
                                  check_circle
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-brand-gray mt-1">
                              {plan.lavagens_por_mes} lavagens por mês •{' '}
                              {plan.tipo_lavagem === 'cera_blend'
                                ? 'Lavagem + Cera Blend'
                                : 'Lavagem Simples'}
                            </p>
                          </div>

                          <div className="pt-2 border-t border-surface-container-highest">
                            <span className="text-[10px] uppercase text-outline block">
                              Mensalidade p/ {PORTE_LABELS[newVehPorte]}
                            </span>
                            <span className="font-mono font-black text-2xl text-bright-gold">
                              {formatCurrency(price)}
                            </span>
                            <span className="text-xs text-brand-gray">/mês</span>
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Etapa 4: Vencimento & 1º Pagamento */}
              <div className="space-y-3 pt-3 border-t border-surface-container-highest">
                <h3 className="text-xs font-bold uppercase tracking-wider text-main-gold">
                  4. Vencimento & Primeiro Pagamento Antecipado
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-outline font-semibold mb-1">
                      Data de Início *
                    </label>
                    <input
                      type="date"
                      required
                      value={newDataInicio}
                      onChange={(e) => setNewDataInicio(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">
                      Dia de Vencimento Mensal (1 a 28) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={28}
                      required
                      value={newDiaVencimento}
                      onChange={(e) =>
                        setNewDiaVencimento(
                          Math.min(28, Math.max(1, Number(e.target.value) || 1))
                        )
                      }
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">
                      Forma de Pagamento *
                    </label>
                    <select
                      value={newFormaPagto}
                      onChange={(e) => setNewFormaPagto(e.target.value as ClubPaymentMethod)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    >
                      <option value="pix">Pix</option>
                      <option value="cartao">Cartão</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">
                      Status do 1º Pagamento *
                    </label>
                    <select
                      value={newPrimeiroPago ? 'pago' : 'pendente'}
                      onChange={(e) => setNewPrimeiroPago(e.target.value === 'pago')}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-bold text-brand-white focus:outline-none focus:border-main-gold"
                    >
                      <option value="pago">PAGO (Ativar e liberar lavagens agora)</option>
                      <option value="pendente">PENDENTE (Aguardar pagamento)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Resumo e Botão Confirmar */}
              <div className="p-4 rounded-xl bg-surface-container border border-main-gold/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-xs">
                  <span className="text-brand-gray">Resumo da Assinatura:</span>
                  <div className="font-headline font-bold text-base text-brand-white mt-0.5">
                    Plano {selectedNewPlanObj?.nome || '—'} • {PORTE_LABELS[newVehPorte]} •{' '}
                    <span className="text-bright-gold font-mono">
                      {formatCurrency(autoCalculatedPrice)}/mês
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-3 rounded-xl bg-main-gold hover:bg-bright-gold text-deep-black font-headline font-black text-xs uppercase tracking-wider shadow-lg"
                >
                  {saving ? 'Salvando Assinatura...' : 'Confirmar Assinatura do Clube'}
                </button>
              </div>
            </form>
          )}

          {/* =================================================================== */}
          {/* 5. FINANCEIRO DO CLUBE                                              */}
          {/* =================================================================== */}
          {activeTab === 'finance' && (
            <div className="space-y-5">
              {/* Barra de Filtros + Exportar CSV */}
              <div className="p-4 rounded-xl bg-graphite-black border border-surface-container-highest flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={finMonth}
                    onChange={(e) => setFinMonth(Number(e.target.value))}
                    className="bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white font-bold"
                  >
                    {MONTH_NAMES.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>

                  <select
                    value={finYear}
                    onChange={(e) => setFinYear(Number(e.target.value))}
                    className="bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white font-mono font-bold"
                  >
                    {Array.from({ length: 6 }, (_, i) => nowRef.getFullYear() - 3 + i).map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>

                  <select
                    value={finStatus}
                    onChange={(e) => setFinStatus(e.target.value)}
                    className="bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                  >
                    <option value="todos">Todos os Status</option>
                    <option value="pago">Pagos</option>
                    <option value="pendente">Pendentes</option>
                    <option value="atrasado">Atrasados</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleExportFinanceCsv}
                  disabled={!financeData || financeData.payments.length === 0}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-xs font-bold transition disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-base">download</span>
                  <span>Exportar CSV</span>
                </button>
              </div>

              {finLoading && !financeData ? (
                <div className="py-12 text-center text-main-gold">
                  <span className="material-symbols-outlined animate-spin text-3xl">sync</span>
                </div>
              ) : financeData ? (
                <>
                  {/* Cards Financeiros */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-xl bg-graphite-black border border-color-success/40">
                      <span className="text-[10px] uppercase font-bold text-outline">
                        Total Recebido ({financeData.summary.paidCount} pagos)
                      </span>
                      <p className="font-mono text-2xl font-black text-color-success mt-1">
                        {formatCurrency(financeData.summary.totalRecebido)}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-graphite-black border border-amber-500/40">
                      <span className="text-[10px] uppercase font-bold text-outline">
                        Total a Receber ({financeData.summary.pendingCount + financeData.summary.overdueCount})
                      </span>
                      <p className="font-mono text-2xl font-black text-amber-400 mt-1">
                        {formatCurrency(financeData.summary.totalAReceber)}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-graphite-black border border-color-error/40">
                      <span className="text-[10px] uppercase font-bold text-outline">
                        Em Atraso ({financeData.summary.overdueCount})
                      </span>
                      <p className="font-mono text-2xl font-black text-color-error mt-1">
                        {formatCurrency(financeData.summary.totalAtrasado)}
                      </p>
                    </div>
                  </div>

                  {/* Tabela de Pagamentos do Mês */}
                  <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-surface-container-high text-outline uppercase text-[10px]">
                          <tr>
                            <th className="py-3 px-3.5">Cliente</th>
                            <th className="py-3 px-3">Veículo / Placa</th>
                            <th className="py-3 px-3">Plano</th>
                            <th className="py-3 px-3">Competência</th>
                            <th className="py-3 px-3">Vencimento</th>
                            <th className="py-3 px-3 text-right">Valor</th>
                            <th className="py-3 px-3">Forma</th>
                            <th className="py-3 px-3">Status</th>
                            <th className="py-3 px-3.5 text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-container-highest/60">
                          {financeData.payments.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="py-10 text-center text-outline">
                                Nenhum lançamento encontrado para {financeData.competencia}.
                              </td>
                            </tr>
                          ) : (
                            financeData.payments.map((p) => (
                              <tr key={p.id} className="hover:bg-surface-container/40">
                                <td className="py-3 px-3.5 font-bold text-brand-white">
                                  {p.cliente_nome}
                                </td>
                                <td className="py-3 px-3">
                                  {p.veiculo_modelo} •{' '}
                                  <span className="font-mono text-main-gold">
                                    {p.veiculo_placa}
                                  </span>
                                </td>
                                <td className="py-3 px-3">{p.plano_nome}</td>
                                <td className="py-3 px-3 font-mono">{p.competencia}</td>
                                <td className="py-3 px-3 font-mono text-brand-gray">
                                  {new Date(p.data_vencimento).toLocaleDateString('pt-BR')}
                                </td>
                                <td className="py-3 px-3 text-right font-mono font-bold text-brand-white">
                                  {formatCurrency(p.valor)}
                                </td>
                                <td className="py-3 px-3 uppercase text-brand-gray">
                                  {p.forma_pagamento === 'cartao' ? 'Cartão' : 'Pix'}
                                </td>
                                <td className="py-3 px-3">
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                      p.status === 'pago'
                                        ? 'bg-color-success/20 text-color-success'
                                        : p.status === 'atrasado'
                                          ? 'bg-color-error/20 text-color-error'
                                          : 'bg-amber-500/20 text-amber-400'
                                    }`}
                                  >
                                    {p.status}
                                  </span>
                                </td>
                                <td className="py-3 px-3.5 text-right whitespace-nowrap">
                                  {p.status !== 'pago' ? (
                                    <div className="inline-flex gap-1">
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => handlePayInvoiceId(p.id, 'pix')}
                                        className="px-2.5 py-1 rounded bg-color-success text-deep-black font-bold text-[11px]"
                                      >
                                        Baixar Pix
                                      </button>
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => handlePayInvoiceId(p.id, 'cartao')}
                                        className="px-2.5 py-1 rounded bg-blue-500 text-white font-bold text-[11px]"
                                      >
                                        Cartão
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-outline">
                                      Pago em{' '}
                                      {p.data_pagamento
                                        ? new Date(p.data_pagamento).toLocaleDateString('pt-BR')
                                        : '—'}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          )}

          {/* =================================================================== */}
          {/* 6. CENTRAL DE LEMBRETES WHATSAPP PRONTOS PARA ENVIAR                */}
          {/* =================================================================== */}
          {activeTab === 'reminders' && dashboard && (
            <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden">
              <div className="p-4 sm:p-5 bg-surface-container-high border-b border-surface-container-highest">
                <h2 className="font-headline font-bold text-base text-brand-white flex items-center gap-2">
                  <span className="material-symbols-outlined text-emerald-400">
                    notifications_active
                  </span>
                  Central de Lembretes WhatsApp (Mensagens Prontas)
                </h2>
                <p className="text-xs text-brand-gray mt-0.5">
                  Gerados automaticamente para: (1) 3 dias antes do vencimento, (2) vencimento/atraso
                  sem pagamento e (3) quando resta 1 lavagem ou ciclo virando com saldo ("use até
                  quinta").
                </p>
              </div>

              <div className="divide-y divide-surface-container-highest/60">
                {dashboard.reminders.length === 0 ? (
                  <p className="p-12 text-center text-xs text-outline">
                    Nenhum lembrete pendente de envio hoje! Todos os assinantes estão em dia.
                  </p>
                ) : (
                  dashboard.reminders.map((rem) => (
                    <div
                      key={rem.id}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              rem.tipo === 'PENDENCIA_VENCIMENTO'
                                ? 'bg-color-error/20 text-color-error'
                                : rem.tipo === 'RENOVACAO_3_DIAS'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-blue-500/20 text-blue-300'
                            }`}
                          >
                            {rem.titulo}
                          </span>
                          <strong className="text-xs text-brand-white">{rem.cliente_nome}</strong>
                          <span className="text-xs text-brand-gray">
                            • {rem.veiculo_modelo} ({rem.veiculo_placa}) • Plano {rem.plano_nome}
                          </span>
                        </div>
                        <p className="p-3 rounded-lg bg-surface-container-lowest border border-surface-container-highest text-xs text-brand-gray">
                          {rem.mensagem}
                        </p>
                      </div>

                      <a
                        href={rem.whatsapp_url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shrink-0 shadow"
                      >
                        <span className="material-symbols-outlined text-base">send</span>
                        <span>Enviar no WhatsApp</span>
                      </a>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* =================================================================== */}
          {/* 7. RELATÓRIOS & BI DO CLUBE                                         */}
          {/* =================================================================== */}
          {activeTab === 'reports' && (
            <div className="space-y-6">
              {repLoading || !reportsData ? (
                <div className="py-16 text-center text-main-gold">
                  <span className="material-symbols-outlined animate-spin text-3xl">sync</span>
                </div>
              ) : (
                <>
                  {/* 1. Assinantes por Plano e por Porte */}
                  <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden">
                    <div className="p-4 bg-surface-container-high border-b border-surface-container-highest">
                      <h2 className="font-headline font-bold text-sm text-brand-white">
                        1. Assinantes Ativos por Plano e por Porte do Veículo
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-container text-outline uppercase text-[10px]">
                          <tr>
                            <th className="py-3 px-4">Plano</th>
                            <th className="py-3 px-3 text-center">Carro Pequeno</th>
                            <th className="py-3 px-3 text-center">SUV / Grande</th>
                            <th className="py-3 px-3 text-center">Pick-up</th>
                            <th className="py-3 px-3 text-center">Total Assinantes</th>
                            <th className="py-3 px-4 text-right">Receita Mensal do Plano</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-container-highest/60">
                          {reportsData.byPlan.map((row) => (
                            <tr key={row.plano_id}>
                              <td className="py-3 px-4 font-bold text-brand-white">
                                {row.plano_nome} ({row.lavagens_por_mes} lav./mês)
                              </td>
                              <td className="py-3 px-3 text-center font-mono">
                                {row.carro_pequeno}
                              </td>
                              <td className="py-3 px-3 text-center font-mono">{row.suv}</td>
                              <td className="py-3 px-3 text-center font-mono">{row.pickup}</td>
                              <td className="py-3 px-3 text-center font-mono font-bold text-main-gold">
                                {row.total}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-brand-white">
                                {formatCurrency(row.receita_mensal)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 2 & 3. Evolução de Receita Recorrente e Taxa de Cancelamento (Churn - Últimos 6 Meses) */}
                  <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
                    <div className="lg:col-span-3 bg-graphite-black border border-surface-container-highest rounded-xl p-5">
                      <h2 className="font-headline font-bold text-sm text-brand-white mb-4">
                        2. Evolução da Receita Recorrente (Últimos 6 Meses)
                      </h2>
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={reportsData.monthlyEvolution}>
                            <XAxis dataKey="label" stroke="#9CA3AF" fontSize={11} />
                            <YAxis
                              stroke="#9CA3AF"
                              fontSize={11}
                              tickFormatter={(v) => `R$${v}`}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#141414',
                                borderColor: '#D99A00',
                                borderRadius: '8px',
                                fontSize: '12px',
                              }}
                              formatter={(val: any) => formatCurrency(Number(val))}
                            />
                            <Legend wrapperStyle={{ fontSize: '12px' }} />
                            <Bar
                              dataKey="receita_recebida"
                              name="Receita Recebida"
                              fill="#22A06B"
                              radius={[6, 6, 0, 0]}
                            />
                            <Bar
                              dataKey="receita_prevista"
                              name="Receita Prevista"
                              fill="#FEBA31"
                              radius={[6, 6, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="lg:col-span-2 bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden">
                      <div className="p-4 bg-surface-container-high border-b border-surface-container-highest">
                        <h2 className="font-headline font-bold text-sm text-brand-white">
                          3. Taxa de Cancelamento (Churn Mensal)
                        </h2>
                      </div>
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-container text-outline uppercase text-[10px]">
                          <tr>
                            <th className="py-2.5 px-3">Mês</th>
                            <th className="py-2.5 px-3 text-center">Base Ativa</th>
                            <th className="py-2.5 px-3 text-center">Cancel.</th>
                            <th className="py-2.5 px-3 text-right">Churn %</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-container-highest/60">
                          {reportsData.monthlyEvolution.map((m) => (
                            <tr key={m.competencia}>
                              <td className="py-2.5 px-3 font-bold text-brand-white">
                                {m.competencia}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono">{m.base_ativa}</td>
                              <td className="py-2.5 px-3 text-center font-mono text-color-error">
                                {m.cancelamentos}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold text-brand-white">
                                {m.churn_percentual.toFixed(1)}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 4. Lavagens Não Utilizadas por Ciclo */}
                  <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden">
                    <div className="p-4 bg-surface-container-high border-b border-surface-container-highest flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-headline font-bold text-sm text-brand-white">
                          4. Lavagens Não Utilizadas por Ciclo (Dimensionamento dos Planos)
                        </h2>
                        <p className="text-[11px] text-brand-gray">
                          Taxa global de uso:{' '}
                          <strong className="text-main-gold">
                            {reportsData.unusedWashesSummary.overallUtilizationRate}%
                          </strong>{' '}
                          • Lavagens não usadas (total):{' '}
                          <strong className="text-brand-white">
                            {reportsData.unusedWashesSummary.totalUnusedWashes} de{' '}
                            {reportsData.unusedWashesSummary.totalContractedWashes}
                          </strong>
                        </p>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-container text-outline uppercase text-[10px]">
                          <tr>
                            <th className="py-2.5 px-3.5">Assinante / Veículo</th>
                            <th className="py-2.5 px-3">Plano</th>
                            <th className="py-2.5 px-3">Ciclo</th>
                            <th className="py-2.5 px-3 text-center">Contratadas</th>
                            <th className="py-2.5 px-3 text-center">Usadas</th>
                            <th className="py-2.5 px-3 text-center">Não Usadas</th>
                            <th className="py-2.5 px-3.5 text-right">% Uso</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-container-highest/60">
                          {reportsData.cyclesList.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="py-8 text-center text-outline">
                                Nenhum ciclo pago registrado ainda.
                              </td>
                            </tr>
                          ) : (
                            reportsData.cyclesList.map((c) => (
                              <tr key={c.pagamento_id}>
                                <td className="py-2.5 px-3.5">
                                  <strong className="text-brand-white">{c.cliente_nome}</strong> •{' '}
                                  <span className="font-mono text-main-gold">
                                    {c.veiculo_placa}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3">{c.plano_nome}</td>
                                <td className="py-2.5 px-3 text-brand-gray">
                                  {new Date(c.ciclo_inicio).toLocaleDateString('pt-BR')} a{' '}
                                  {new Date(c.ciclo_fim).toLocaleDateString('pt-BR')}{' '}
                                  <span className="text-[10px] text-outline">
                                    ({c.ciclo_encerrado ? 'Encerrado' : 'Em andamento'})
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-center font-mono">
                                  {c.contratadas}
                                </td>
                                <td className="py-2.5 px-3 text-center font-mono text-color-success">
                                  {c.utilizadas}
                                </td>
                                <td className="py-2.5 px-3 text-center font-mono font-bold text-amber-400">
                                  {c.nao_utilizadas}
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono font-bold">
                                  {c.taxa_uso_percentual}%
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* =================================================================== */}
          {/* 8. CONFIGURAÇÕES DO CLUBE (PREÇOS EDITÁVEIS & TOLERÂNCIA)           */}
          {/* =================================================================== */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              {/* Tolerância de Inadimplência */}
              <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-headline font-bold text-base text-brand-white">
                    Regra de Inadimplência Automática
                  </h2>
                  <p className="text-xs text-brand-gray mt-0.5">
                    Quantidade de dias após o vencimento sem pagamento para a assinatura virar{' '}
                    <strong className="text-color-error">inadimplente</strong> (padrão: 3 dias).
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={toleranceInput}
                    onChange={(e) => setToleranceInput(Math.max(0, Number(e.target.value) || 0))}
                    className="w-20 bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-center font-mono font-bold text-brand-white"
                  />
                  <span className="text-xs text-brand-gray">dias</span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveTolerance}
                    className="px-4 py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold"
                  >
                    Salvar Tolerância
                  </button>
                </div>
              </div>

              {/* Tabela Editável de Planos & Preços por Porte */}
              <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-container-highest pb-3">
                  <div>
                    <h2 className="font-headline font-bold text-base text-brand-white">
                      Tabela de Planos e Preços por Porte
                    </h2>
                    <p className="text-xs text-brand-gray">
                      Reajustes salvos aqui valem imediatamente para novas assinaturas e trocas de
                      plano (assinaturas antigas mantêm o valor congelado do ato da contratação).
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setNewPlanModalOpen(true)}
                    className="px-3.5 py-2 rounded-lg border border-main-gold/50 text-main-gold hover:bg-main-gold/10 text-xs font-bold"
                  >
                    + Adicionar Novo Plano
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {editablePlans.map((plan, idx) => (
                    <div
                      key={plan.id}
                      className={`p-4 rounded-xl border space-y-3 text-xs ${
                        plan.ativo
                          ? 'bg-surface-container-lowest border-surface-container-highest'
                          : 'bg-surface-container-lowest/40 border-neutral-800 opacity-65'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={plan.nome}
                          onChange={(e) => {
                            const next = [...editablePlans];
                            next[idx] = { ...plan, nome: e.target.value };
                            setEditablePlans(next);
                          }}
                          className="font-headline font-black text-base text-brand-white bg-transparent border-b border-surface-container-highest focus:border-main-gold focus:outline-none w-full"
                        />
                        <label className="flex items-center gap-1.5 cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={plan.ativo}
                            onChange={(e) => {
                              const next = [...editablePlans];
                              next[idx] = { ...plan, ativo: e.target.checked };
                              setEditablePlans(next);
                            }}
                            className="rounded text-main-gold"
                          />
                          <span className="font-bold text-[11px]">
                            {plan.ativo ? 'Ativo' : 'Inativo'}
                          </span>
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-outline text-[10px] mb-1">
                            Lavagens / Mês
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={plan.lavagens_por_mes}
                            onChange={(e) => {
                              const next = [...editablePlans];
                              next[idx] = {
                                ...plan,
                                lavagens_por_mes: Math.max(1, Number(e.target.value) || 1),
                              };
                              setEditablePlans(next);
                            }}
                            className="w-full bg-surface-container border border-surface-container-highest rounded px-2.5 py-1.5 font-mono text-brand-white"
                          />
                        </div>
                        <div>
                          <label className="block text-outline text-[10px] mb-1">
                            Tipo de Lavagem
                          </label>
                          <select
                            value={plan.tipo_lavagem}
                            onChange={(e) => {
                              const next = [...editablePlans];
                              next[idx] = {
                                ...plan,
                                tipo_lavagem: e.target.value as 'simples' | 'cera_blend',
                              };
                              setEditablePlans(next);
                            }}
                            className="w-full bg-surface-container border border-surface-container-highest rounded px-2 py-1.5 text-brand-white"
                          >
                            <option value="simples">Simples</option>
                            <option value="cera_blend">Cera Blend</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-surface-container-highest">
                        <div>
                          <label className="block text-outline text-[10px] mb-0.5">
                            Preço Carro Pequeno (R$)
                          </label>
                          <CurrencyInput
                            value={plan.preco_carro_pequeno}
                            onChange={(val) => {
                              const next = [...editablePlans];
                              next[idx] = { ...plan, preco_carro_pequeno: val };
                              setEditablePlans(next);
                            }}
                            className="w-full bg-surface-container border border-surface-container-highest rounded px-2.5 py-1.5 font-mono text-brand-white"
                          />
                        </div>
                        <div>
                          <label className="block text-outline text-[10px] mb-0.5">
                            Preço SUV / Carro Grande (R$)
                          </label>
                          <CurrencyInput
                            value={plan.preco_suv}
                            onChange={(val) => {
                              const next = [...editablePlans];
                              next[idx] = { ...plan, preco_suv: val };
                              setEditablePlans(next);
                            }}
                            className="w-full bg-surface-container border border-surface-container-highest rounded px-2.5 py-1.5 font-mono text-brand-white"
                          />
                        </div>
                        <div>
                          <label className="block text-outline text-[10px] mb-0.5">
                            Preço Pick-up (R$)
                          </label>
                          <CurrencyInput
                            value={plan.preco_pickup}
                            onChange={(val) => {
                              const next = [...editablePlans];
                              next[idx] = { ...plan, preco_pickup: val };
                              setEditablePlans(next);
                            }}
                            className="w-full bg-surface-container border border-surface-container-highest rounded px-2.5 py-1.5 font-mono text-brand-white"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSavePlanConfig(plan)}
                        className="w-full py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-xs"
                      >
                        Salvar Plano {plan.nome}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal de Confirmação Manual de Exceção de Dia (Sexta, Sábado ou Domingo) */}
      {washExceptionModalSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-graphite-black border-2 border-amber-500/60 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-amber-400 text-3xl">warning</span>
              <div>
                <h3 className="font-headline font-bold text-base text-brand-white">
                  Plano válido somente de Segunda a Quinta
                </h3>
                <p className="text-xs text-brand-gray mt-1">{washExceptionModalSub.message}</p>
              </div>
            </div>

            <div className="text-xs">
              <label className="block text-outline font-semibold mb-1">
                Justificativa / Observação da Exceção:
              </label>
              <input
                type="text"
                value={washNotes}
                onChange={(e) => setWashNotes(e.target.value)}
                placeholder="Ex: Autorizado pela gerência"
                className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setWashExceptionModalSub(null)}
                className="px-4 py-2 rounded-lg bg-surface-container text-brand-gray text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => executeRegisterWash(washExceptionModalSub.sub, true, washNotes)}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-deep-black text-xs font-black"
              >
                Autorizar Exceção e Registrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Criar Novo Plano */}
      {newPlanModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <form
            onSubmit={handleCreateNewPlan}
            className="bg-graphite-black border border-surface-container-highest rounded-2xl max-w-md w-full p-5 space-y-4 text-xs"
          >
            <h3 className="font-headline font-bold text-base text-brand-white">
              Criar Novo Plano do Clube
            </h3>
            <div>
              <label className="block text-outline mb-1">Nome do Plano *</label>
              <input
                type="text"
                required
                value={createPlanName}
                onChange={(e) => setCreatePlanName(e.target.value)}
                placeholder="Ex: VIP Gold"
                className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-outline mb-1">Lavagens/Mês *</label>
                <input
                  type="number"
                  min={1}
                  value={createPlanWashes}
                  onChange={(e) => setCreatePlanWashes(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono text-brand-white"
                />
              </div>
              <div>
                <label className="block text-outline mb-1">Tipo *</label>
                <select
                  value={createPlanType}
                  onChange={(e) => setCreatePlanType(e.target.value as 'simples' | 'cera_blend')}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                >
                  <option value="simples">Simples</option>
                  <option value="cera_blend">Cera Blend</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-outline mb-1">Carro Peq.</label>
                <CurrencyInput
                  value={createPlanSmall}
                  onChange={setCreatePlanSmall}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-2 py-2 font-mono text-brand-white"
                />
              </div>
              <div>
                <label className="block text-outline mb-1">SUV</label>
                <CurrencyInput
                  value={createPlanSuv}
                  onChange={setCreatePlanSuv}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-2 py-2 font-mono text-brand-white"
                />
              </div>
              <div>
                <label className="block text-outline mb-1">Pick-up</label>
                <CurrencyInput
                  value={createPlanPickup}
                  onChange={setCreatePlanPickup}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-2 py-2 font-mono text-brand-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewPlanModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-surface-container text-brand-gray font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-main-gold text-deep-black font-bold"
              >
                Criar Plano
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Edição Completa do Assinante */}
      {editingSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
          <form
            onSubmit={handleSaveEditSubscriber}
            className="bg-graphite-black border border-main-gold/50 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl my-auto text-xs"
          >
            <div className="px-5 py-4 bg-surface-container-high border-b border-surface-container-highest flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">edit</span>
                <div>
                  <h3 className="font-headline font-bold text-sm sm:text-base text-brand-white">
                    Editar Assinante — {editingSub.cliente_nome}
                  </h3>
                  <p className="text-[11px] text-brand-gray">
                    Atualize dados do cliente, veículo, plano, valor mensal ou status.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingSub(null)}
                className="p-1 rounded text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Dados do Cliente */}
              <div className="space-y-2.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-main-gold">
                  Dados do Cliente
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-outline font-semibold mb-1">Nome *</label>
                    <input
                      type="text"
                      required
                      value={editCliNome}
                      onChange={(e) => setEditCliNome(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">
                      WhatsApp (com DDD) *
                    </label>
                    <input
                      type="text"
                      required
                      value={editCliWhatsapp}
                      onChange={(e) => setEditCliWhatsapp(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">CPF</label>
                    <input
                      type="text"
                      value={editCliCpf}
                      onChange={(e) => setEditCliCpf(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">E-mail</label>
                    <input
                      type="email"
                      value={editCliEmail}
                      onChange={(e) => setEditCliEmail(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-outline font-semibold mb-1">Observações</label>
                    <input
                      type="text"
                      value={editCliObs}
                      onChange={(e) => setEditCliObs(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                </div>
              </div>

              {/* Dados do Veículo */}
              <div className="space-y-2.5 pt-3 border-t border-surface-container-highest">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-main-gold">
                  Dados do Veículo
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-outline font-semibold mb-1">Placa *</label>
                    <input
                      type="text"
                      required
                      maxLength={8}
                      value={editVehPlaca}
                      onChange={(e) => setEditVehPlaca(e.target.value.toUpperCase())}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono uppercase font-bold text-main-gold focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">Modelo *</label>
                    <input
                      type="text"
                      required
                      value={editVehModelo}
                      onChange={(e) => setEditVehModelo(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">Cor</label>
                    <input
                      type="text"
                      value={editVehCor}
                      onChange={(e) => setEditVehCor(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">Porte *</label>
                    <select
                      value={editVehPorte}
                      onChange={(e) => {
                        const nextPorte = e.target.value as ClubVehicleSize;
                        setEditVehPorte(nextPorte);
                        const pl = plans.find((p) => p.id === editPlanoId);
                        if (pl) setEditValorMensal(getPlanPrice(pl, nextPorte));
                      }}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    >
                      <option value="carro_pequeno">Carro Pequeno</option>
                      <option value="suv">SUV / Carro Grande</option>
                      <option value="pickup">Pick-up</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Dados da Assinatura */}
              <div className="space-y-2.5 pt-3 border-t border-surface-container-highest">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-main-gold">
                  Plano, Valor & Status
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-outline font-semibold mb-1">Plano *</label>
                    <select
                      value={editPlanoId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setEditPlanoId(nextId);
                        const pl = plans.find((p) => p.id === nextId);
                        if (pl) setEditValorMensal(getPlanPrice(pl, editVehPorte));
                      }}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    >
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome} ({p.lavagens_por_mes}/mês)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">
                      Valor Mensal (R$) *
                    </label>
                    <CurrencyInput
                      value={editValorMensal}
                      onChange={setEditValorMensal}
                      prefix="R$"
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono font-bold text-main-gold text-right focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">
                      Dia Vencimento (1-28)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={28}
                      value={editDiaVencimento}
                      onChange={(e) =>
                        setEditDiaVencimento(Math.min(28, Math.max(1, Number(e.target.value) || 1)))
                      }
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-outline font-semibold mb-1">Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as any)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                    >
                      <option value="ativa">Ativa</option>
                      <option value="pausada">Pausada</option>
                      <option value="inadimplente">Inadimplente</option>
                      <option value="cancelada">Cancelada</option>
                    </select>
                  </div>
                </div>

                {editCancelAgendado && (
                  <label className="flex items-center gap-2 pt-1 text-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editCancelAgendado}
                      onChange={(e) => setEditCancelAgendado(e.target.checked)}
                      className="rounded text-main-gold"
                    />
                    <span>
                      Cancelamento agendado para o fim do ciclo atual (desmarque para manter
                      renovando normalmente)
                    </span>
                  </label>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-surface-container-high border-t border-surface-container-highest flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSub(null)}
                className="px-4 py-2 rounded-lg bg-surface-container text-brand-gray font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase"
              >
                {saving ? 'Salvando...' : 'Salvar Alterações'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Detalhe Completo do Assinante */}
      <ClubSubscriberDetailModal
        subscriptionId={detailSubId}
        plans={plans}
        onClose={() => setDetailSubId(null)}
        onUpdated={fetchCoreClubData}
        onRequestWash={jumpToWashCounter}
        onRequestEdit={openEditSubscriberModal}
        onRequestDelete={handleDeleteSubscriber}
        showToast={showToast}
      />
    </div>
  );
};

export default ClubPage;
