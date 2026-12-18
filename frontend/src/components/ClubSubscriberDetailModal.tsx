import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import {
  ClubHistoryEvent,
  ClubPayment,
  ClubPaymentMethod,
  ClubPlan,
  ClubSubscription,
  ClubUsage,
  ClubVehicleSize,
} from '../types';
import { formatCurrency } from '../utils/currency';

interface ClubSubscriberDetailModalProps {
  subscriptionId: string | null;
  plans: ClubPlan[];
  onClose: () => void;
  onUpdated: () => void;
  onRequestWash: (sub: ClubSubscription) => void;
  onRequestEdit?: (sub: ClubSubscription) => void;
  onRequestDelete?: (sub: ClubSubscription) => void;
  showToast: (type: 'success' | 'error', text: string) => void;
}

const PORTE_LABELS: Record<ClubVehicleSize, string> = {
  carro_pequeno: 'Carro Pequeno',
  suv: 'SUV / Carro Grande',
  pickup: 'Pick-up',
};

export const ClubSubscriberDetailModal: React.FC<ClubSubscriberDetailModalProps> = ({
  subscriptionId,
  plans,
  onClose,
  onUpdated,
  onRequestWash,
  onRequestEdit,
  onRequestDelete,
  showToast,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sub, setSub] = useState<ClubSubscription | null>(null);
  const [usages, setUsages] = useState<ClubUsage[]>([]);
  const [payments, setPayments] = useState<ClubPayment[]>([]);
  const [history, setHistory] = useState<ClubHistoryEvent[]>([]);
  const [activeTab, setActiveTab] = useState<'usages' | 'payments' | 'change' | 'history'>(
    'usages'
  );

  // Troca de plano / veículo (próximo ciclo)
  const [nextPlanId, setNextPlanId] = useState<string>('');
  const [changeVehicle, setChangeVehicle] = useState<boolean>(false);
  const [newPlate, setNewPlate] = useState<string>('');
  const [newModel, setNewModel] = useState<string>('');
  const [newColor, setNewColor] = useState<string>('');
  const [newPorte, setNewPorte] = useState<ClubVehicleSize>('carro_pequeno');

  // Pagamento rápido modal interno
  const [payMethod, setPayMethod] = useState<ClubPaymentMethod>('pix');

  const fetchDetail = async () => {
    if (!subscriptionId) return;
    try {
      setLoading(true);
      const res = await apiRequest<{
        subscription: ClubSubscription;
        usages: ClubUsage[];
        payments: ClubPayment[];
        history: ClubHistoryEvent[];
      }>(`/club/subscriptions/${subscriptionId}`, { forceRefresh: true });
      setSub(res.subscription);
      setUsages(res.usages || []);
      setPayments(res.payments || []);
      setHistory(res.history || []);
      setNextPlanId(res.subscription.proximo_plano_id || res.subscription.plano_id);
      setNewPorte(res.subscription.veiculo_porte);
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao carregar detalhes do assinante.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (subscriptionId) {
      setActiveTab('usages');
      setChangeVehicle(false);
      fetchDetail();
    }
  }, [subscriptionId]);

  if (!subscriptionId) return null;

  const buildWhatsAppLink = (phone: string, customText?: string) => {
    const digits = String(phone || '')
      .replace(/\D/g, '')
      .replace(/^0+/, '');
    const full = digits.startsWith('55') ? digits : `55${digits}`;
    if (customText) {
      return `https://wa.me/${full}?text=${encodeURIComponent(customText)}`;
    }
    return `https://wa.me/${full}`;
  };

  const handlePayInvoice = async (paymentId: string) => {
    try {
      setSaving(true);
      await apiRequest(`/club/payments/${paymentId}/pay`, {
        method: 'POST',
        body: JSON.stringify({ forma_pagamento: payMethod }),
      });
      showToast('success', 'Pagamento confirmado! Lavagens do ciclo liberadas.');
      await fetchDetail();
      onUpdated();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao registrar pagamento.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPaySubscription = async () => {
    if (!sub) return;
    try {
      setSaving(true);
      await apiRequest(`/club/subscriptions/${sub.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({ forma_pagamento: payMethod }),
      });
      showToast('success', 'Pagamento registrado com sucesso!');
      await fetchDetail();
      onUpdated();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao registrar pagamento.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePause = async () => {
    if (!sub) return;
    const actionTxt = sub.status === 'pausada' ? 'reativar' : 'pausar';
    if (!window.confirm(`Deseja realmente ${actionTxt} esta assinatura?`)) return;
    try {
      setSaving(true);
      await apiRequest(`/club/subscriptions/${sub.id}/toggle-pause`, {
        method: 'POST',
      });
      showToast(
        'success',
        sub.status === 'pausada' ? 'Assinatura reativada!' : 'Assinatura pausada!'
      );
      await fetchDetail();
      onUpdated();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao alterar pausa.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelSubscription = async () => {
    if (!sub) return;
    const motivo = window.prompt(
      sub.ciclo_pago
        ? 'Informe o motivo do cancelamento (o cliente manterá acesso às lavagens restantes até o fim do ciclo já pago):'
        : 'Informe o motivo do cancelamento:',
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
          ? 'Cancelamento agendado! Acesso mantido até o fim do ciclo pago.'
          : 'Assinatura cancelada!'
      );
      await fetchDetail();
      onUpdated();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao cancelar assinatura.');
    } finally {
      setSaving(false);
    }
  };

  const handleScheduleChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sub) return;
    try {
      setSaving(true);
      const body: any = {};
      if (nextPlanId && nextPlanId !== sub.plano_id) {
        body.novo_plano_id = nextPlanId;
      }
      if (changeVehicle) {
        if (!newPlate.trim() || !newModel.trim()) {
          showToast('error', 'Preencha a placa e o modelo do novo veículo.');
          setSaving(false);
          return;
        }
        body.novo_veiculo = {
          placa: newPlate.trim(),
          modelo: newModel.trim(),
          cor: newColor.trim(),
          porte: newPorte,
        };
      }

      if (!body.novo_plano_id && !body.novo_veiculo) {
        showToast('error', 'Selecione um novo plano ou marque a troca de veículo.');
        setSaving(false);
        return;
      }

      const res = await apiRequest<{ message: string }>(`/club/subscriptions/${sub.id}/schedule-change`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      showToast('success', res.message || 'Alteração agendada para o próximo ciclo!');
      setChangeVehicle(false);
      setNewPlate('');
      setNewModel('');
      setNewColor('');
      await fetchDetail();
      onUpdated();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao agendar alteração.');
    } finally {
      setSaving(false);
    }
  };

  const renderStatusBadge = (s: ClubSubscription) => {
    if (s.cancelamento_agendado && s.status === 'ativa') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40">
          Ativa (Cancela Fim do Ciclo)
        </span>
      );
    }
    const map: Record<string, { label: string; cls: string }> = {
      ativa: {
        label: 'Ativa',
        cls: 'bg-color-success/20 text-color-success border-color-success/40',
      },
      aguardando_pagamento: {
        label: 'Aguardando Pagto',
        cls: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
      },
      inadimplente: {
        label: 'Inadimplente',
        cls: 'bg-color-error/20 text-color-error border-color-error/40',
      },
      pausada: {
        label: 'Pausada',
        cls: 'bg-blue-500/20 text-blue-400 border-blue-500/40',
      },
      cancelada: {
        label: 'Cancelada',
        cls: 'bg-neutral-700/40 text-neutral-400 border-neutral-600',
      },
    };
    const item = map[s.status_exibicao] || map[s.status] || map.ativa;
    return (
      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${item.cls}`}>
        {item.label}
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
      <div className="bg-graphite-black border border-surface-container-highest rounded-2xl max-w-4xl w-full max-h-[94vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 bg-surface-container-high border-b border-surface-container-highest flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-main-gold/15 border border-main-gold/40 flex items-center justify-center text-main-gold shrink-0">
              <span className="material-symbols-outlined">workspace_premium</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-headline font-bold text-base sm:text-lg text-brand-white truncate">
                  {sub ? sub.cliente_nome : 'Carregando Assinante...'}
                </h2>
                {sub && renderStatusBadge(sub)}
              </div>
              {sub && (
                <p className="text-xs text-brand-gray truncate">
                  {sub.veiculo_modelo} ({sub.veiculo_cor || 'S/ cor'}) • Placa{' '}
                  <strong className="font-mono text-main-gold">{sub.veiculo_placa}</strong> •{' '}
                  {PORTE_LABELS[sub.veiculo_porte]}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-brand-gray hover:text-brand-white hover:bg-surface-container"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {loading || !sub ? (
          <div className="p-12 text-center text-main-gold">
            <span className="material-symbols-outlined animate-spin text-3xl">sync</span>
            <p className="text-xs text-brand-gray mt-2">Carregando ficha do assinante...</p>
          </div>
        ) : (
          <div className="overflow-y-auto p-5 space-y-5">
            {/* Cards Principais de Plano & Saldo do Ciclo */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Plano & Contato */}
              <div className="p-4 rounded-xl bg-surface-container-lowest border border-surface-container-highest space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-outline">
                    Plano & Mensalidade Congelada
                  </span>
                  <span className="font-mono font-black text-base text-main-gold">
                    {formatCurrency(sub.valor_mensal)}/mês
                  </span>
                </div>
                <div className="font-headline font-bold text-sm text-brand-white">
                  Plano {sub.plano_nome} •{' '}
                  {sub.plano_tipo_lavagem === 'cera_blend'
                    ? 'Lavagem + Cera Blend'
                    : 'Lavagem Simples'}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-brand-gray">
                  <div>
                    <span className="text-outline block text-[10px]">WhatsApp:</span>
                    <strong className="text-brand-white">{sub.cliente_whatsapp}</strong>
                  </div>
                  <div>
                    <span className="text-outline block text-[10px]">Dia de Vencimento:</span>
                    <strong className="text-brand-white">Todo dia {sub.dia_vencimento}</strong>
                  </div>
                  {sub.cliente_cpf && (
                    <div>
                      <span className="text-outline block text-[10px]">CPF:</span>
                      <strong className="text-brand-white">{sub.cliente_cpf}</strong>
                    </div>
                  )}
                  {sub.cliente_email && (
                    <div>
                      <span className="text-outline block text-[10px]">E-mail:</span>
                      <strong className="text-brand-white truncate block">
                        {sub.cliente_email}
                      </strong>
                    </div>
                  )}
                </div>

                {(sub.proximo_plano_nome || sub.proximo_veiculo_placa) && (
                  <div className="p-2 rounded-lg bg-blue-500/10 border border-blue-500/30 text-[11px] text-blue-300">
                    <strong>Agendado p/ próximo ciclo:</strong>{' '}
                    {sub.proximo_plano_nome && `Plano ${sub.proximo_plano_nome} `}
                    {sub.proximo_veiculo_placa &&
                      `• Veículo ${sub.proximo_veiculo_modelo} (${sub.proximo_veiculo_placa})`}
                  </div>
                )}

                {sub.cancelamento_agendado && (
                  <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300">
                    <strong>Cancelamento solicitado:</strong> acesso mantido até{' '}
                    {new Date(sub.ciclo_fim).toLocaleDateString('pt-BR')} (sem novas cobranças).
                  </div>
                )}
              </div>

              {/* Saldo do Ciclo com Barra de Progresso */}
              <div className="p-4 rounded-xl bg-surface-container-lowest border border-surface-container-highest flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[10px] uppercase font-bold text-outline">
                      Saldo do Ciclo Atual (Seg a Qui)
                    </span>
                    <span className="text-[11px] text-brand-gray">
                      {new Date(sub.ciclo_inicio).toLocaleDateString('pt-BR')} até{' '}
                      {new Date(sub.ciclo_fim).toLocaleDateString('pt-BR')}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between mt-2">
                    <div>
                      <span className="font-mono text-2xl font-black text-brand-white">
                        {sub.saldo_disponivel}
                      </span>
                      <span className="text-xs text-brand-gray ml-1.5">
                        disponível(is) •{' '}
                        <strong>
                          {sub.usos_no_ciclo} de {sub.plano_lavagens_por_mes} usadas
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="w-full h-3 bg-surface-container rounded-full overflow-hidden border border-surface-container-highest mt-2.5">
                    <div
                      className={`h-full transition-all ${
                        sub.saldo_disponivel === 0 ? 'bg-color-error' : 'bg-main-gold'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          (sub.usos_no_ciclo / Math.max(1, sub.plano_lavagens_por_mes)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {sub.motivo_bloqueio_uso ? (
                  <div className="p-2 rounded-lg bg-color-error/10 border border-color-error/30 text-[11px] text-color-error flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-sm">block</span>
                    <span>{sub.motivo_bloqueio_uso}</span>
                  </div>
                ) : (
                  <div className="p-2 rounded-lg bg-color-success/10 border border-color-success/30 text-[11px] text-color-success flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-sm">verified</span>
                    <span>
                      Ciclo pago e liberado! Benefícios ativos: prioridade + 15% OFF extras + Leva e Traz.
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Barra de Botões de Ação */}
            <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-surface-container border border-surface-container-highest">
              <a
                href={buildWhatsAppLink(
                  sub.cliente_whatsapp,
                  `Olá, ${sub.cliente_nome}! Aqui é da Primo Jato Estética Automotiva sobre sua assinatura do Clube Primo Jato (${sub.veiculo_modelo} - ${sub.veiculo_placa}).`
                )}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
              >
                <span className="material-symbols-outlined text-sm">chat</span>
                <span>Chamar no WhatsApp</span>
              </a>

              {sub.status !== 'cancelada' && (
                <>
                  <button
                    type="button"
                    onClick={() => onRequestWash(sub)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold transition"
                  >
                    <span className="material-symbols-outlined text-sm">local_car_wash</span>
                    <span>Registrar Lavagem</span>
                  </button>

                  {!sub.ciclo_pago && (
                    <div className="flex items-center gap-1 bg-surface-container-lowest border border-color-success/40 rounded-lg p-1">
                      <select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value as ClubPaymentMethod)}
                        className="bg-transparent text-brand-white text-xs px-1.5 py-1 focus:outline-none"
                      >
                        <option value="pix">Pix</option>
                        <option value="cartao">Cartão</option>
                      </select>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleQuickPaySubscription}
                        className="flex items-center gap-1 px-2.5 py-1 rounded bg-color-success text-deep-black text-xs font-bold hover:opacity-90"
                      >
                        <span className="material-symbols-outlined text-sm">payments</span>
                        <span>Confirmar Pagamento</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setActiveTab('change')}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-brand-white text-xs font-semibold transition"
                  >
                    <span className="material-symbols-outlined text-sm">swap_horiz</span>
                    <span>Trocar Plano / Veículo</span>
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleTogglePause}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 border border-blue-500/30 text-xs font-semibold transition"
                  >
                    <span className="material-symbols-outlined text-sm">
                      {sub.status === 'pausada' ? 'play_arrow' : 'pause'}
                    </span>
                    <span>{sub.status === 'pausada' ? 'Reativar' : 'Pausar'}</span>
                  </button>

                  {!sub.cancelamento_agendado && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleCancelSubscription}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-semibold transition"
                    >
                      <span className="material-symbols-outlined text-sm">cancel</span>
                      <span>Cancelar</span>
                    </button>
                  )}
                </>
              )}

              {onRequestEdit && (
                <button
                  type="button"
                  onClick={() => onRequestEdit(sub)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-high hover:bg-main-gold/20 text-main-gold border border-main-gold/30 text-xs font-semibold transition"
                >
                  <span className="material-symbols-outlined text-sm">edit</span>
                  <span>Editar</span>
                </button>
              )}

              {onRequestDelete && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onRequestDelete(sub)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-color-error/15 hover:bg-color-error/30 text-color-error border border-color-error/40 text-xs font-semibold transition ml-auto"
                >
                  <span className="material-symbols-outlined text-sm">delete</span>
                  <span>Excluir</span>
                </button>
              )}
            </div>

            {/* Abas Internas: Lavagens | Pagamentos | Trocar Plano/Veículo | Histórico */}
            <div className="border-b border-surface-container-highest flex gap-2 text-xs">
              {(
                [
                  { id: 'usages', label: `Histórico de Lavagens (${usages.length})` },
                  { id: 'payments', label: `Pagamentos (${payments.length})` },
                  { id: 'change', label: 'Trocar Plano ou Veículo' },
                  { id: 'history', label: `Auditoria (${history.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3.5 py-2.5 font-bold border-b-2 transition ${
                    activeTab === t.id
                      ? 'border-main-gold text-main-gold'
                      : 'border-transparent text-brand-gray hover:text-brand-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Conteúdo da Aba Selecionada */}
            {activeTab === 'usages' && (
              <div className="rounded-xl border border-surface-container-highest overflow-hidden">
                {usages.length === 0 ? (
                  <p className="p-6 text-center text-xs text-outline">
                    Nenhuma lavagem registrada para esta assinatura até o momento.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-container-high text-outline uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-3">Data / Hora</th>
                        <th className="py-2.5 px-3">Tipo de Lavagem</th>
                        <th className="py-2.5 px-3">Registrado Por</th>
                        <th className="py-2.5 px-3">Observações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-container-highest/60">
                      {usages.map((u) => (
                        <tr key={u.id}>
                          <td className="py-2.5 px-3 font-mono text-brand-white whitespace-nowrap">
                            {new Date(u.data_uso).toLocaleString('pt-BR')}
                          </td>
                          <td className="py-2.5 px-3">
                            {u.tipo_lavagem === 'cera_blend'
                              ? 'Lavagem + Cera Blend'
                              : 'Lavagem Simples'}
                            {u.excecao_dia && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                                Exceção Fim de Semana
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-brand-gray">{u.registrado_por}</td>
                          <td className="py-2.5 px-3 text-brand-gray">{u.observacoes || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {activeTab === 'payments' && (
              <div className="rounded-xl border border-surface-container-highest overflow-hidden">
                {payments.length === 0 ? (
                  <p className="p-6 text-center text-xs text-outline">
                    Nenhum pagamento encontrado.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-container-high text-outline uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-3">Competência</th>
                        <th className="py-2.5 px-3">Vencimento</th>
                        <th className="py-2.5 px-3 text-right">Valor</th>
                        <th className="py-2.5 px-3">Forma</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-container-highest/60">
                      {payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 px-3 font-bold text-brand-white">
                            {p.competencia}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-brand-gray">
                            {new Date(p.data_vencimento).toLocaleDateString('pt-BR')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-brand-white">
                            {formatCurrency(p.valor)}
                          </td>
                          <td className="py-2.5 px-3 uppercase text-brand-gray">
                            {p.forma_pagamento === 'cartao' ? 'Cartão' : 'Pix'}
                          </td>
                          <td className="py-2.5 px-3">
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
                            {p.data_pagamento && (
                              <span className="ml-1.5 text-[10px] text-outline">
                                ({new Date(p.data_pagamento).toLocaleDateString('pt-BR')})
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {p.status !== 'pago' && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handlePayInvoice(p.id)}
                                className="px-2.5 py-1 rounded bg-color-success text-deep-black font-bold text-[11px] hover:opacity-90"
                              >
                                Dar Baixa
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {activeTab === 'change' && (
              <form
                onSubmit={handleScheduleChange}
                className="p-4 rounded-xl bg-surface-container-lowest border border-surface-container-highest space-y-4 text-xs"
              >
                <div className="p-2.5 rounded-lg bg-main-gold/10 border border-main-gold/30 text-brand-gray">
                  Conforme a regra do Clube Primo Jato, a troca de plano ou de veículo fica
                  registrada no histórico e passa a valer automaticamente{' '}
                  <strong className="text-main-gold">a partir da virada do próximo ciclo</strong> (
                  {new Date(new Date(sub.ciclo_fim).getTime() + 1).toLocaleDateString('pt-BR')}).
                </div>

                <div>
                  <label className="block text-outline font-bold mb-1">
                    Plano para o Próximo Ciclo
                  </label>
                  <select
                    value={nextPlanId}
                    onChange={(e) => setNextPlanId(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                  >
                    {plans
                      .filter((pl) => pl.ativo || pl.id === sub.plano_id)
                      .map((pl) => {
                        const porteRef = changeVehicle ? newPorte : sub.veiculo_porte;
                        const price =
                          porteRef === 'suv'
                            ? pl.preco_suv
                            : porteRef === 'pickup'
                              ? pl.preco_pickup
                              : pl.preco_carro_pequeno;
                        return (
                          <option key={pl.id} value={pl.id}>
                            {pl.nome} ({pl.lavagens_por_mes} lavagens/mês) —{' '}
                            {formatCurrency(price)} ({PORTE_LABELS[porteRef]})
                          </option>
                        );
                      })}
                  </select>
                </div>

                <div className="pt-2 border-t border-surface-container-highest">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-brand-white">
                    <input
                      type="checkbox"
                      checked={changeVehicle}
                      onChange={(e) => setChangeVehicle(e.target.checked)}
                      className="rounded text-main-gold"
                    />
                    <span>Trocar também o veículo cadastrado para o próximo ciclo</span>
                  </label>

                  {changeVehicle && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mt-3">
                      <div>
                        <label className="block text-outline mb-1">Nova Placa *</label>
                        <input
                          type="text"
                          value={newPlate}
                          onChange={(e) => setNewPlate(e.target.value.toUpperCase())}
                          maxLength={8}
                          placeholder="ABC1D23"
                          className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 font-mono uppercase text-brand-white"
                        />
                      </div>
                      <div>
                        <label className="block text-outline mb-1">Modelo *</label>
                        <input
                          type="text"
                          value={newModel}
                          onChange={(e) => setNewModel(e.target.value)}
                          placeholder="Ex: Jeep Compass"
                          className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                        />
                      </div>
                      <div>
                        <label className="block text-outline mb-1">Cor</label>
                        <input
                          type="text"
                          value={newColor}
                          onChange={(e) => setNewColor(e.target.value)}
                          placeholder="Branco"
                          className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                        />
                      </div>
                      <div>
                        <label className="block text-outline mb-1">Porte *</label>
                        <select
                          value={newPorte}
                          onChange={(e) => setNewPorte(e.target.value as ClubVehicleSize)}
                          className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                        >
                          <option value="carro_pequeno">Carro Pequeno</option>
                          <option value="suv">SUV / Carro Grande</option>
                          <option value="pickup">Pick-up</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black font-bold"
                  >
                    {saving ? 'Salvando...' : 'Agendar p/ Próximo Ciclo'}
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'history' && (
              <div className="space-y-2">
                {history.length === 0 ? (
                  <p className="p-6 text-center text-xs text-outline">Sem registros no histórico.</p>
                ) : (
                  history.map((h) => (
                    <div
                      key={h.id}
                      className="p-3 rounded-lg bg-surface-container-lowest border border-surface-container-highest flex items-start justify-between gap-3 text-xs"
                    >
                      <div>
                        <span className="text-[10px] font-bold uppercase text-main-gold">
                          {h.tipo_evento.replace(/_/g, ' ')}
                        </span>
                        <p className="text-brand-white mt-0.5">{h.descricao}</p>
                      </div>
                      <div className="text-right text-[10px] text-outline whitespace-nowrap">
                        <div>{new Date(h.created_at).toLocaleString('pt-BR')}</div>
                        {h.registrado_por && <div>por {h.registrado_por}</div>}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ClubSubscriberDetailModal;
