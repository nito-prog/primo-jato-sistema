import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import {
  Customer,
  Service,
  WashCreditPackage,
  WashCreditsResponse,
} from '../types';
import { formatCurrency } from '../utils/currency';
import { CurrencyInput } from '../components/CurrencyInput';

export const WashCreditsPage: React.FC = () => {
  const [data, setData] = useState<WashCreditsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ATIVO' | 'CONCLUIDO' | 'TODOS'>('ATIVO');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Dados auxiliares para autopreencher no cadastro
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [services, setServices] = useState<Service[]>([]);

  // Modal Criar / Editar Crédito
  const [formModalOpen, setFormModalOpen] = useState<boolean>(false);
  const [editingCredit, setEditingCredit] = useState<WashCreditPackage | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [vehiclePlate, setVehiclePlate] = useState<string>('');
  const [vehicleModel, setVehicleModel] = useState<string>('');
  const [serviceName, setServiceName] = useState<string>('Lavagem Simples');
  const [unitPriceRef, setUnitPriceRef] = useState<number>(0);
  const [totalWashes, setTotalWashes] = useState<number>(2);
  const [totalPaid, setTotalPaid] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<string>('PIX');
  const [purchaseDate, setPurchaseDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  });
  const [expiresAt, setExpiresAt] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [registerInCashFlow, setRegisterInCashFlow] = useState<boolean>(true);

  // Modal Usar 1 Crédito
  const [useTarget, setUseTarget] = useState<WashCreditPackage | null>(null);
  const [useDate, setUseDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  });
  const [usePlate, setUsePlate] = useState<string>('');
  const [useModel, setUseModel] = useState<string>('');
  const [useNotes, setUseNotes] = useState<string>('');

  // Modal Histórico de Usos
  const [historyTarget, setHistoryTarget] = useState<WashCreditPackage | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchCredits = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<WashCreditsResponse>(
        `/wash-credits?status=${statusFilter}&search=${encodeURIComponent(search.trim())}`,
        { forceRefresh: true }
      );
      setData(res);
      setHistoryTarget((prev) => {
        if (!prev) return null;
        return res.credits.find((c) => c.id === prev.id) || null;
      });
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao carregar créditos de lavagem.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchCredits();
  }, [fetchCredits]);

  useEffect(() => {
    if (formModalOpen && customers.length === 0) {
      Promise.all([
        apiRequest<{ data: Customer[] } | Customer[]>('/customers?limit=200').catch(() => []),
        apiRequest<Service[]>('/services').catch(() => []),
      ]).then(([cRes, sRes]) => {
        const list = Array.isArray(cRes) ? cRes : cRes?.data || [];
        setCustomers(list);
        setServices(Array.isArray(sRes) ? sRes : []);
      });
    }
  }, [formModalOpen, customers.length]);

  const todayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  };

  const openNewCreditModal = () => {
    setEditingCredit(null);
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setVehiclePlate('');
    setVehicleModel('');
    setServiceName('Lavagem Simples');
    setUnitPriceRef(0);
    setTotalWashes(2);
    setTotalPaid(0);
    setPaymentMethod('PIX');
    setPurchaseDate(todayIso());
    setExpiresAt('');
    setNotes('');
    setRegisterInCashFlow(true);
    setFormModalOpen(true);
  };

  const openEditCreditModal = (credit: WashCreditPackage) => {
    setEditingCredit(credit);
    setSelectedCustomerId(credit.customerId || '');
    setCustomerName(credit.customerName || '');
    setCustomerPhone(credit.customerPhone || '');
    setVehiclePlate(credit.vehiclePlate || '');
    setVehicleModel(credit.vehicleModel || '');
    setServiceName(credit.serviceName || 'Lavagem');
    setUnitPriceRef(0);
    setTotalWashes(credit.totalWashes);
    setTotalPaid(credit.totalPaid);
    setPaymentMethod(credit.paymentMethod || 'PIX');
    setPurchaseDate(
      credit.purchaseDate ? new Date(credit.purchaseDate).toISOString().slice(0, 10) : todayIso()
    );
    setExpiresAt(credit.expiresAt ? new Date(credit.expiresAt).toISOString().slice(0, 10) : '');
    setNotes(credit.notes || '');
    setRegisterInCashFlow(false);
    setFormModalOpen(true);
  };

  const handleSaveCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      showToast('error', 'Informe o nome do cliente.');
      return;
    }

    try {
      setSaving(true);
      if (editingCredit) {
        await apiRequest(`/wash-credits/${editingCredit.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            customerName: customerName.trim(),
            customerPhone: customerPhone.trim() || null,
            vehiclePlate: vehiclePlate.trim().toUpperCase() || null,
            vehicleModel: vehicleModel.trim() || null,
            serviceName: serviceName.trim() || 'Lavagem',
            totalWashes,
            totalPaid,
            paymentMethod,
            expiresAt: expiresAt || null,
            notes: notes.trim() || null,
          }),
        });
        showToast('success', `Crédito de ${customerName.trim()} atualizado!`);
      } else {
        await apiRequest('/wash-credits', {
          method: 'POST',
          body: JSON.stringify({
            customerId: selectedCustomerId || null,
            customerName: customerName.trim(),
            customerPhone: customerPhone.trim() || null,
            vehiclePlate: vehiclePlate.trim().toUpperCase() || null,
            vehicleModel: vehicleModel.trim() || null,
            serviceName: serviceName.trim() || 'Lavagem',
            totalWashes,
            totalPaid,
            paymentMethod,
            purchaseDate,
            expiresAt: expiresAt || null,
            notes: notes.trim() || null,
            registerInCashFlow,
          }),
        });
        showToast(
          'success',
          `Crédito de ${totalWashes} lavagem(ns) criado para ${customerName.trim()}!`
        );
      }
      setFormModalOpen(false);
      await fetchCredits();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao salvar crédito.');
    } finally {
      setSaving(false);
    }
  };

  const openUseModal = (credit: WashCreditPackage) => {
    setUseTarget(credit);
    setUseDate(todayIso());
    setUsePlate(credit.vehiclePlate || '');
    setUseModel(credit.vehicleModel || '');
    setUseNotes('');
  };

  const handleConfirmUse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useTarget) return;
    try {
      setSaving(true);
      const res = await apiRequest<{ message: string }>(`/wash-credits/${useTarget.id}/use`, {
        method: 'POST',
        body: JSON.stringify({
          usedAt: useDate,
          vehiclePlate: usePlate.trim().toUpperCase() || null,
          vehicleModel: useModel.trim() || null,
          notes: useNotes.trim() || null,
        }),
      });
      showToast('success', res.message || '1 crédito de lavagem utilizado!');
      setUseTarget(null);
      await fetchCredits();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao usar crédito.');
    } finally {
      setSaving(false);
    }
  };

  const handleUndoUsage = async (creditId: string, usageId: string) => {
    if (!window.confirm('Deseja estornar este uso e devolver 1 lavagem ao saldo do cliente?')) {
      return;
    }
    try {
      setSaving(true);
      await apiRequest(`/wash-credits/${creditId}/usages/${usageId}`, {
        method: 'DELETE',
      });
      showToast('success', 'Uso estornado e crédito devolvido ao saldo!');
      await fetchCredits();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao estornar uso.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCredit = async (credit: WashCreditPackage) => {
    if (
      !window.confirm(
        `Deseja excluir o crédito de ${credit.customerName} (${credit.remainingWashes} lavagem(ns) restante(s))?`
      )
    ) {
      return;
    }
    try {
      setSaving(true);
      await apiRequest(`/wash-credits/${credit.id}`, { method: 'DELETE' });
      showToast('success', 'Crédito excluído com sucesso!');
      await fetchCredits();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao excluir crédito.');
    } finally {
      setSaving(false);
    }
  };

  const buildWhatsAppLink = (credit: WashCreditPackage) => {
    const digits = String(credit.customerPhone || '')
      .replace(/\D/g, '')
      .replace(/^0+/, '');
    if (digits.length < 10) return null;
    const full = digits.startsWith('55') ? digits : `55${digits}`;
    const msg = `Olá, ${credit.customerName}! Passando para avisar que você possui *${credit.remainingWashes} lavagem(ns) paga(s)* de crédito (${credit.serviceName}) disponível(is) aqui na Primo Jato Estética Automotiva. Quando quiser usar, é só avisar!`;
    return `https://wa.me/${full}?text=${encodeURIComponent(msg)}`;
  };

  const selectedCustomerObj = customers.find((c) => c.id === selectedCustomerId);

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-3 rounded-xl shadow-2xl border text-xs font-bold flex items-center gap-2 ${
            toast.type === 'success'
              ? 'bg-surface-container border-color-success text-color-success'
              : 'bg-surface-container border-color-error text-color-error'
          }`}
        >
          <span className="material-symbols-outlined text-lg">
            {toast.type === 'success' ? 'check_circle' : 'error'}
          </span>
          <span>{toast.text}</span>
        </div>
      )}

      {/* Cabeçalho */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-graphite-black border border-surface-container-highest p-5 rounded-2xl">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-main-gold/15 border border-main-gold/40 flex items-center justify-center text-main-gold shrink-0">
            <span className="material-symbols-outlined text-2xl">confirmation_number</span>
          </div>
          <div>
            <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
              Créditos de Lavagem
            </h1>
            <p className="text-xs md:text-sm text-brand-gray mt-0.5">
              Controle de lavagens pagas antecipadamente (fora do Clube) — registre créditos de 2 ou
              mais lavagens e dê baixa conforme o cliente utilizar.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openNewCreditModal}
          className="px-4 py-2.5 bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold uppercase tracking-wider rounded-xl shadow-gold-glow flex items-center gap-1.5 transition self-start md:self-auto"
        >
          <span className="material-symbols-outlined text-base">add_circle</span>
          <span>+ Novo Crédito de Lavagem</span>
        </button>
      </div>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-graphite-black border border-main-gold/40 p-4 rounded-xl">
          <div className="flex justify-between items-center text-main-gold">
            <span className="text-[11px] font-bold uppercase tracking-wider">
              Lavagens em Crédito
            </span>
            <span className="material-symbols-outlined text-lg">local_car_wash</span>
          </div>
          <p className="font-mono font-black text-3xl text-bright-gold mt-1">
            {data?.summary.totalRemainingWashes || 0}
          </p>
          <p className="text-[11px] text-brand-gray mt-0.5">
            Disponíveis para os clientes usarem
          </p>
        </div>

        <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl">
          <div className="flex justify-between items-center text-brand-gray">
            <span className="text-[11px] font-bold uppercase tracking-wider">
              Clientes com Crédito
            </span>
            <span className="material-symbols-outlined text-lg text-main-gold">group</span>
          </div>
          <p className="font-mono font-black text-3xl text-brand-white mt-1">
            {data?.summary.activeCount || 0}
          </p>
          <p className="text-[11px] text-brand-gray mt-0.5">
            {data?.summary.completedCount || 0} pacote(s) já concluído(s)
          </p>
        </div>

        <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl">
          <div className="flex justify-between items-center text-color-success">
            <span className="text-[11px] font-bold uppercase tracking-wider">
              Lavagens Já Usadas
            </span>
            <span className="material-symbols-outlined text-lg">task_alt</span>
          </div>
          <p className="font-mono font-black text-3xl text-color-success mt-1">
            {data?.summary.totalUsedWashes || 0}
          </p>
          <p className="text-[11px] text-brand-gray mt-0.5">Baixas registradas no balcão</p>
        </div>

        <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl">
          <div className="flex justify-between items-center text-brand-gray">
            <span className="text-[11px] font-bold uppercase tracking-wider">
              Total Pago em Créditos
            </span>
            <span className="material-symbols-outlined text-lg text-color-success">payments</span>
          </div>
          <p className="font-mono font-black text-2xl text-brand-white mt-1.5">
            {formatCurrency(data?.summary.totalPaidAmount || 0)}
          </p>
          <p className="text-[11px] text-brand-gray mt-0.5">Valor recebido antecipadamente</p>
        </div>
      </div>

      {/* Busca e Filtros */}
      <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <span className="material-symbols-outlined text-outline text-lg absolute left-3 top-1/2 -translate-y-1/2">
            search
          </span>
          <input
            type="text"
            placeholder="Buscar por nome do cliente, placa, modelo ou telefone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg pl-9 pr-3 py-2 text-xs text-brand-white focus:border-main-gold outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 bg-surface-container-lowest p-1 rounded-lg border border-surface-container-highest">
          {(
            [
              { id: 'ATIVO', label: 'Com Saldo Disponível' },
              { id: 'CONCLUIDO', label: 'Concluídos (0)' },
              { id: 'TODOS', label: 'Todos' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded text-xs font-semibold transition ${
                statusFilter === tab.id
                  ? 'bg-main-gold text-deep-black font-bold'
                  : 'text-brand-gray hover:text-brand-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de Créditos */}
      {loading && !data ? (
        <div className="py-16 text-center text-main-gold">
          <span className="material-symbols-outlined animate-spin text-4xl">sync</span>
        </div>
      ) : !data || data.credits.length === 0 ? (
        <div className="bg-graphite-black border border-surface-container-highest rounded-2xl p-12 text-center space-y-3">
          <span className="material-symbols-outlined text-5xl text-outline">
            confirmation_number
          </span>
          <h3 className="font-headline font-bold text-base text-brand-white">
            Nenhum crédito de lavagem encontrado
          </h3>
          <p className="text-xs text-brand-gray max-w-md mx-auto">
            Quando um cliente deixar 2 ou mais lavagens pagas antecipadamente, clique em{' '}
            <strong>&ldquo;+ Novo Crédito de Lavagem&rdquo;</strong> para controlar o saldo dele
            aqui.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.credits.map((credit) => {
            const pctUsed = Math.min(
              100,
              (credit.usedWashes / Math.max(1, credit.totalWashes)) * 100
            );
            const waUrl = buildWhatsAppLink(credit);

            return (
              <div
                key={credit.id}
                className={`bg-graphite-black border rounded-2xl p-5 flex flex-col justify-between space-y-4 shadow-lg ${
                  credit.remainingWashes > 0
                    ? 'border-main-gold/40'
                    : 'border-surface-container-highest opacity-80'
                }`}
              >
                {/* Topo: Cliente + Badge de Saldo */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-headline font-bold text-base text-brand-white truncate">
                        {credit.customerName}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                          credit.remainingWashes > 0
                            ? 'bg-color-success/15 text-color-success border-color-success/40'
                            : 'bg-neutral-800 text-neutral-400 border-neutral-700'
                        }`}
                      >
                        {credit.remainingWashes > 0
                          ? `${credit.remainingWashes} Disponível(is)`
                          : 'Concluído'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-brand-gray mt-1">
                      {credit.vehiclePlate && (
                        <span className="font-mono font-bold text-main-gold">
                          {credit.vehiclePlate}
                        </span>
                      )}
                      {credit.vehicleModel && <span>{credit.vehicleModel}</span>}
                      {credit.customerPhone && <span>• {credit.customerPhone}</span>}
                    </div>

                    <p className="text-xs text-brand-white font-semibold mt-1.5">
                      {credit.serviceName}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[10px] uppercase font-bold text-outline block">
                      Valor Pago
                    </span>
                    <span className="font-mono font-black text-base text-bright-gold">
                      {formatCurrency(credit.totalPaid)}
                    </span>
                    <span className="block text-[10px] text-outline">
                      {credit.paymentMethod} •{' '}
                      {new Date(credit.purchaseDate).toLocaleDateString('pt-BR')}
                    </span>
                  </div>
                </div>

                {/* Barra de Saldo Visual */}
                <div className="p-3 rounded-xl bg-surface-container-lowest border border-surface-container-highest space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-brand-gray">
                      Saldo:{' '}
                      <strong className="text-brand-white font-mono">
                        {credit.remainingWashes} de {credit.totalWashes} lavagem(ns)
                      </strong>
                    </span>
                    <span className="text-[11px] text-outline">
                      {credit.usedWashes} usada(s)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-surface-container rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        credit.remainingWashes === 0 ? 'bg-color-success' : 'bg-main-gold'
                      }`}
                      style={{ width: `${pctUsed}%` }}
                    />
                  </div>
                  {credit.expiresAt && (
                    <p
                      className={`text-[10px] ${
                        credit.isExpired ? 'text-color-error font-bold' : 'text-outline'
                      }`}
                    >
                      Validade: {new Date(credit.expiresAt).toLocaleDateString('pt-BR')}
                      {credit.isExpired ? ' (Expirado)' : ''}
                    </p>
                  )}
                  {credit.notes && (
                    <p className="text-[11px] text-brand-gray italic">Obs: {credit.notes}</p>
                  )}
                </div>

                {/* Botões de Ação */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {credit.remainingWashes > 0 && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => openUseModal(credit)}
                        className="px-3.5 py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold flex items-center gap-1.5 shadow transition"
                      >
                        <span className="material-symbols-outlined text-sm">check_circle</span>
                        <span>Usar 1 Lavagem</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setHistoryTarget(credit)}
                      className="px-3 py-2 rounded-lg bg-surface-container hover:bg-surface-container-high text-brand-white text-xs font-semibold border border-surface-container-highest flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-sm text-main-gold">
                        history
                      </span>
                      <span>Histórico ({credit.usages.length})</span>
                    </button>

                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30"
                        title="Avisar saldo no WhatsApp"
                      >
                        <span className="material-symbols-outlined text-sm leading-none">chat</span>
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditCreditModal(credit)}
                      className="p-2 rounded-lg bg-surface-container hover:bg-surface-container-high text-brand-gray hover:text-main-gold"
                      title="Editar ou adicionar mais lavagens pagas"
                    >
                      <span className="material-symbols-outlined text-base leading-none">edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCredit(credit)}
                      className="p-2 rounded-lg bg-surface-container hover:bg-color-error/20 text-brand-gray hover:text-color-error"
                      title="Excluir crédito"
                    >
                      <span className="material-symbols-outlined text-base leading-none">
                        delete
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Criar / Editar Crédito de Lavagem */}
      {formModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
          <form
            onSubmit={handleSaveCredit}
            className="bg-graphite-black border border-main-gold/50 rounded-2xl max-w-xl w-full overflow-hidden shadow-2xl my-auto text-xs"
          >
            <div className="px-5 py-4 bg-surface-container-high border-b border-surface-container-highest flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">
                  confirmation_number
                </span>
                <h3 className="font-headline font-bold text-sm sm:text-base text-brand-white">
                  {editingCredit
                    ? `Editar Crédito — ${editingCredit.customerName}`
                    : 'Novo Crédito de Lavagens Pagas'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                className="p-1 text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[76vh] overflow-y-auto">
              {/* Atalho: puxar cliente já cadastrado */}
              {!editingCredit && customers.length > 0 && (
                <div>
                  <label className="block text-outline font-semibold mb-1">
                    Puxar Cliente Cadastrado (Opcional)
                  </label>
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => {
                      const cId = e.target.value;
                      setSelectedCustomerId(cId);
                      const found = customers.find((c) => c.id === cId);
                      if (found) {
                        setCustomerName(found.name);
                        setCustomerPhone(found.whatsapp || found.phone || '');
                        if (found.vehicles && found.vehicles.length > 0) {
                          setVehiclePlate(found.vehicles[0].plate);
                          setVehicleModel(
                            `${found.vehicles[0].brand} ${found.vehicles[0].model}`.trim()
                          );
                        }
                      }
                    }}
                    className="w-full bg-surface-container-lowest border border-main-gold/40 rounded-lg px-3 py-2 text-brand-white focus:outline-none"
                  >
                    <option value="">-- Ou digite os dados manualmente abaixo --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.phone ? `(${c.phone})` : ''}
                      </option>
                    ))}
                  </select>

                  {selectedCustomerObj?.vehicles && selectedCustomerObj.vehicles.length > 1 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {selectedCustomerObj.vehicles.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            setVehiclePlate(v.plate);
                            setVehicleModel(`${v.brand} ${v.model}`.trim());
                          }}
                          className="px-2 py-1 rounded bg-surface-container border border-surface-container-highest hover:border-main-gold text-[11px]"
                        >
                          <strong className="font-mono text-main-gold">{v.plate}</strong>{' '}
                          {v.model}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-outline font-semibold mb-1">
                    Nome do Cliente *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Nome do cliente"
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-outline font-semibold mb-1">
                    WhatsApp / Telefone
                  </label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="(81) 99999-9999"
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-outline font-semibold mb-1">
                    Placa (Opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={8}
                    value={vehiclePlate}
                    onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                    placeholder="ABC1D23 (deixe vazio p/ qualquer carro)"
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono uppercase text-main-gold font-bold focus:border-main-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-outline font-semibold mb-1">
                    Modelo do Carro (Opcional)
                  </label>
                  <input
                    type="text"
                    value={vehicleModel}
                    onChange={(e) => setVehicleModel(e.target.value)}
                    placeholder="Ex: Honda Civic, Hyundai HB20"
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
              </div>

              {/* Tipo de Lavagem */}
              <div className="space-y-2">
                <label className="block text-outline font-semibold">
                  Tipo de Lavagem Paga *
                </label>
                {services.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      const srv = services.find((s) => s.id === e.target.value);
                      if (srv) {
                        setServiceName(srv.name);
                        setUnitPriceRef(srv.defaultPrice);
                        setTotalPaid(srv.defaultPrice * totalWashes);
                      }
                    }}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-1.5 text-brand-gray"
                  >
                    <option value="">Escolher do catálogo para preencher preço (opcional)...</option>
                    {services
                      .filter((s) => s.active)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} — {formatCurrency(s.defaultPrice)}
                        </option>
                      ))}
                  </select>
                )}
                <input
                  type="text"
                  required
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  placeholder="Ex: Lavagem Simples com Cera"
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                />
              </div>

              {/* Quantidade de Lavagens & Valor Pago */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-outline font-semibold mb-1">
                    Qtd. de Lavagens Pagas *
                  </label>
                  <div className="flex items-center gap-1.5 mb-1.5">
                    {[2, 3, 4, 5, 10].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => {
                          setTotalWashes(q);
                          if (unitPriceRef > 0 && !editingCredit) {
                            setTotalPaid(unitPriceRef * q);
                          }
                        }}
                        className={`px-2.5 py-1 rounded text-xs font-bold border ${
                          totalWashes === q
                            ? 'bg-main-gold text-deep-black border-main-gold'
                            : 'bg-surface-container text-brand-gray border-surface-container-highest'
                        }`}
                      >
                        {q}x
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={editingCredit ? editingCredit.usedWashes : 1}
                    max={100}
                    required
                    value={totalWashes}
                    onChange={(e) => {
                      const v = Math.max(1, Number(e.target.value) || 1);
                      setTotalWashes(v);
                      if (unitPriceRef > 0 && !editingCredit) {
                        setTotalPaid(unitPriceRef * v);
                      }
                    }}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono font-bold text-brand-white"
                  />
                </div>

                <div>
                  <label className="block text-outline font-semibold mb-1">
                    Valor Total Pago (R$)
                  </label>
                  <CurrencyInput
                    value={totalPaid}
                    onChange={setTotalPaid}
                    prefix="R$"
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono font-bold text-main-gold text-right"
                  />
                  <label className="block text-outline font-semibold mt-2 mb-1">
                    Forma de Pagamento
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                  >
                    <option value="PIX">PIX</option>
                    <option value="DINHEIRO">Dinheiro</option>
                    <option value="CARTAO_DEBITO">Cartão de Débito</option>
                    <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-outline font-semibold mb-1">
                    Data do Pagamento
                  </label>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono text-brand-white"
                  />
                </div>
                <div>
                  <label className="block text-outline font-semibold mb-1">
                    Validade (Opcional — vazio = sem prazo)
                  </label>
                  <input
                    type="date"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono text-brand-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-outline font-semibold mb-1">Observações</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Cliente pagou 2 lavagens adiantadas via PIX"
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                />
              </div>

              {!editingCredit && totalPaid > 0 && (
                <label className="flex items-center gap-2 p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 cursor-pointer text-emerald-300">
                  <input
                    type="checkbox"
                    checked={registerInCashFlow}
                    onChange={(e) => setRegisterInCashFlow(e.target.checked)}
                    className="rounded text-main-gold"
                  />
                  <span>
                    Lançar automaticamente <strong>{formatCurrency(totalPaid)}</strong> no Caixa /
                    Ponto de Equilíbrio como Receita Paga
                  </span>
                </label>
              )}
            </div>

            <div className="px-5 py-3.5 bg-surface-container-high border-t border-surface-container-highest flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-surface-container text-brand-gray font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase"
              >
                {saving ? 'Salvando...' : editingCredit ? 'Salvar Alterações' : 'Salvar Crédito'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Dar Baixa em 1 Crédito de Lavagem */}
      {useTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmUse}
            className="bg-graphite-black border border-main-gold/50 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl text-xs"
          >
            <div className="px-5 py-4 bg-surface-container-high border-b border-surface-container-highest flex items-center justify-between">
              <div>
                <h3 className="font-headline font-bold text-sm text-brand-white">
                  Usar 1 Crédito de Lavagem
                </h3>
                <p className="text-[11px] text-main-gold font-semibold">
                  {useTarget.customerName} • Restam {useTarget.remainingWashes} de{' '}
                  {useTarget.totalWashes}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUseTarget(null)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div>
                <label className="block text-outline font-semibold mb-1">Data do Uso *</label>
                <input
                  type="date"
                  required
                  value={useDate}
                  onChange={(e) => setUseDate(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono text-brand-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-outline font-semibold mb-1">Placa do Carro</label>
                  <input
                    type="text"
                    maxLength={8}
                    value={usePlate}
                    onChange={(e) => setUsePlate(e.target.value.toUpperCase())}
                    placeholder="ABC1D23"
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 font-mono uppercase text-main-gold font-bold"
                  />
                </div>
                <div>
                  <label className="block text-outline font-semibold mb-1">Modelo</label>
                  <input
                    type="text"
                    value={useModel}
                    onChange={(e) => setUseModel(e.target.value)}
                    placeholder="Ex: HB20"
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-outline font-semibold mb-1">
                  Observação (Opcional)
                </label>
                <input
                  type="text"
                  value={useNotes}
                  onChange={(e) => setUseNotes(e.target.value)}
                  placeholder="Ex: Box 2, lavagem realizada"
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-surface-container-high border-t border-surface-container-highest flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUseTarget(null)}
                className="px-4 py-2 rounded-lg bg-surface-container text-brand-gray font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase"
              >
                {saving ? 'Confirmando...' : 'Confirmar Uso (-1 Crédito)'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Histórico de Usos do Crédito */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-graphite-black border border-surface-container-highest rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl text-xs">
            <div className="px-5 py-4 bg-surface-container-high border-b border-surface-container-highest flex items-center justify-between">
              <div>
                <h3 className="font-headline font-bold text-sm text-brand-white">
                  Histórico de Lavagens Usadas — {historyTarget.customerName}
                </h3>
                <p className="text-[11px] text-main-gold">
                  {historyTarget.usedWashes} usada(s) • {historyTarget.remainingWashes}{' '}
                  disponível(is) de {historyTarget.totalWashes}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-5 max-h-96 overflow-y-auto space-y-2">
              {historyTarget.usages.length === 0 ? (
                <p className="py-8 text-center text-outline">
                  Nenhuma lavagem utilizada ainda. O cliente tem todos os{' '}
                  {historyTarget.totalWashes} créditos intactos.
                </p>
              ) : (
                historyTarget.usages.map((u, idx) => (
                  <div
                    key={u.id}
                    className="p-3 rounded-xl bg-surface-container-lowest border border-surface-container-highest flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-brand-white">
                        Uso #{historyTarget.usages.length - idx} •{' '}
                        <span className="font-mono text-main-gold">
                          {new Date(u.usedAt).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                      <p className="text-[11px] text-brand-gray mt-0.5">
                        {u.vehiclePlate ? `Placa ${u.vehiclePlate}` : 'Sem placa'}
                        {u.vehicleModel ? ` (${u.vehicleModel})` : ''} • por {u.usedBy}
                      </p>
                      {u.notes && (
                        <p className="text-[10px] text-outline italic mt-0.5">{u.notes}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleUndoUsage(historyTarget.id, u.id)}
                      className="px-2.5 py-1 rounded bg-color-error/15 hover:bg-color-error/30 text-color-error text-[11px] font-bold"
                      title="Estornar uso e devolver 1 crédito"
                    >
                      Estornar
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WashCreditsPage;
