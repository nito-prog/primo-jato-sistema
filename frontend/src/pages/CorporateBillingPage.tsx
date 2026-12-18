import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../services/api';
import { CorporateBillingResponse, CorporateCustomerSummary } from '../types';
import { formatCurrency } from '../utils/currency';
import { CorporateInvoiceModal } from '../components/CorporateInvoiceModal';
import { OrderEditModal } from '../components/OrderEditModal';
import { OrderDeleteModal } from '../components/OrderDeleteModal';
import { CurrencyInput } from '../components/CurrencyInput';

export const CorporateBillingPage: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<CorporateBillingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDENTE' | 'PAGO'>('ALL');
  const [expandedCompanyIds, setExpandedCompanyIds] = useState<Record<string, boolean>>({});
  const [selectedOrderIds, setSelectedOrderIds] = useState<Record<string, string[]>>({});
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Create corporate customer modal
  const [showNewCompanyModal, setShowNewCompanyModal] = useState(false);
  const [savingCompany, setSavingCompany] = useState(false);
  const [compName, setCompName] = useState('');
  const [compDoc, setCompDoc] = useState('');
  const [compPhone, setCompPhone] = useState('');
  const [compWhatsapp, setCompWhatsapp] = useState('');
  const [compEmail, setCompEmail] = useState('');
  const [compAddress, setCompAddress] = useState('');
  const [compNotes, setCompNotes] = useState('');
  const [compIsMonthlyFixed, setCompIsMonthlyFixed] = useState(false);
  const [compMonthlyFee, setCompMonthlyFee] = useState<number>(0);
  const [compBillingDay, setCompBillingDay] = useState<number>(5);

  // Month/Year selector for monthly fixed contracts
  const nowDate = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(nowDate.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(nowDate.getFullYear());

  // Contract modal (for existing company)
  const [contractTargetCompany, setContractTargetCompany] = useState<CorporateCustomerSummary | null>(null);
  const [ctrIsMonthlyFixed, setCtrIsMonthlyFixed] = useState(true);
  const [ctrMonthlyFee, setCtrMonthlyFee] = useState<number>(0);
  const [ctrBillingDay, setCtrBillingDay] = useState<number>(5);
  const [ctrNotes, setCtrNotes] = useState('');
  const [savingContract, setSavingContract] = useState(false);

  // Monthly Pay modal
  const [monthlyPayTarget, setMonthlyPayTarget] = useState<CorporateCustomerSummary | null>(null);
  const [monthlyPayMethod, setMonthlyPayMethod] = useState<'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'DINHEIRO'>('PIX');
  const [monthlyPayNotes, setMonthlyPayNotes] = useState('');
  const [savingMonthlyPay, setSavingMonthlyPay] = useState(false);

  // Wash Log modal (Data, Modelo, Placa e Valor para não-mensalistas)
  const [washTargetCompany, setWashTargetCompany] = useState<CorporateCustomerSummary | null>(null);
  const [washDate, setWashDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [washModel, setWashModel] = useState('');
  const [washPlate, setWashPlate] = useState('');
  const [washAmount, setWashAmount] = useState<number>(35);
  const [washService, setWashService] = useState('Lavagem');
  const [washNotes, setWashNotes] = useState('');
  const [savingWash, setSavingWash] = useState(false);

  // Lançamento Rápido Inline por Empresa (Manual com botão "+ Adicionar")
  const todayIsoStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const [inlineWashForms, setInlineWashForms] = useState<
    Record<string, { date: string; plate: string; model: string; amount: number; saving?: boolean }>
  >({});
  const plateInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const inFlightKeysRef = useRef<Record<string, boolean>>({});

  // Settle modal
  const [settleTarget, setSettleTarget] = useState<{
    companyName: string;
    orderIds: string[];
    totalAmount: number;
  } | null>(null);
  const [settlementMethod, setSettlementMethod] = useState<'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'DINHEIRO'>('PIX');
  const [settlementNotes, setSettlementNotes] = useState('');
  const [settling, setSettling] = useState(false);

  // Invoice print modal
  const [invoiceCompany, setInvoiceCompany] = useState<CorporateCustomerSummary | null>(null);
  const [invoiceOnlyPending, setInvoiceOnlyPending] = useState(true);

  // Order Edit / Delete modals
  const [editOrderId, setEditOrderId] = useState<string | null>(null);
  const [deleteOrder, setDeleteOrder] = useState<any | null>(null);

  // Add vehicle to existing company modal
  const [vehicleTargetCompany, setVehicleTargetCompany] = useState<CorporateCustomerSummary | null>(null);
  const [vehPlate, setVehPlate] = useState('');
  const [vehBrand, setVehBrand] = useState('');
  const [vehModel, setVehModel] = useState('');
  const [vehColor, setVehColor] = useState('');
  const [vehYear, setVehYear] = useState<string>(String(new Date().getFullYear()));
  const [vehNotes, setVehNotes] = useState('');
  const [savingVehicle, setSavingVehicle] = useState(false);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5000);
  };

  const fetchCorporateBilling = async (
    s = search,
    st = statusFilter,
    m = selectedMonth,
    y = selectedYear
  ) => {
    try {
      setLoading(true);
      const res = await apiRequest<CorporateBillingResponse>(
        `/billing/corporate?search=${encodeURIComponent(s)}&status=${st}&month=${m}&year=${y}`,
        { forceRefresh: true }
      );
      setData(res);
      // Auto-expand companies with pending orders or monthly fixed contracts on initial load
      if (Object.keys(expandedCompanyIds).length === 0 && res.companies.length > 0) {
        const autoExpand: Record<string, boolean> = {};
        res.companies.forEach((c) => {
          if (c.pendingCount > 0 || c.contract?.isMonthlyFixed) autoExpand[c.id] = true;
        });
        setExpandedCompanyIds(autoExpand);
      }
    } catch (err: any) {
      console.error('Erro ao carregar clientes a faturar:', err);
      showToast(err.message || 'Erro ao carregar dados de faturamento.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCorporateBilling(search, statusFilter, selectedMonth, selectedYear);
  }, [statusFilter, selectedMonth, selectedYear]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCorporateBilling(search, statusFilter);
  };

  const toggleExpand = (companyId: string) => {
    setExpandedCompanyIds((prev) => ({ ...prev, [companyId]: !prev[companyId] }));
  };

  const toggleSelectOrder = (companyId: string, orderId: string) => {
    setSelectedOrderIds((prev) => {
      const current = prev[companyId] || [];
      const exists = current.includes(orderId);
      return {
        ...prev,
        [companyId]: exists ? current.filter((id) => id !== orderId) : [...current, orderId],
      };
    });
  };

  const toggleSelectAllPending = (company: CorporateCustomerSummary) => {
    const pendingIds = company.orders
      .filter((o) => o.paymentStatus === 'PENDENTE' || o.paymentStatus === 'PARCIAL')
      .map((o) => o.id);
    const current = selectedOrderIds[company.id] || [];
    const allSelected = pendingIds.length > 0 && pendingIds.every((id) => current.includes(id));

    setSelectedOrderIds((prev) => ({
      ...prev,
      [company.id]: allSelected ? [] : pendingIds,
    }));
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingCompany(true);
      await apiRequest('/billing/corporate', {
        method: 'POST',
        body: JSON.stringify({
          name: compName,
          document: compDoc,
          phone: compPhone,
          whatsapp: compWhatsapp || compPhone,
          email: compEmail,
          address: compAddress,
          notes: compNotes,
          isMonthlyFixed: compIsMonthlyFixed,
          monthlyFee: compIsMonthlyFixed ? compMonthlyFee : 0,
          billingDay: compBillingDay,
        }),
      });
      setShowNewCompanyModal(false);
      setCompName('');
      setCompDoc('');
      setCompPhone('');
      setCompWhatsapp('');
      setCompEmail('');
      setCompAddress('');
      setCompNotes('');
      setCompIsMonthlyFixed(false);
      setCompMonthlyFee(0);
      setCompBillingDay(5);
      showToast('Empresa / cliente a faturar cadastrado com sucesso!');
      fetchCorporateBilling();
    } catch (err: any) {
      showToast(err.message || 'Erro ao cadastrar empresa.', 'error');
    } finally {
      setSavingCompany(false);
    }
  };

  const handleOpenContractModal = (company: CorporateCustomerSummary) => {
    setContractTargetCompany(company);
    setCtrIsMonthlyFixed(company.contract?.isMonthlyFixed ?? true);
    setCtrMonthlyFee(company.contract?.monthlyFee ?? 0);
    setCtrBillingDay(company.contract?.billingDay ?? 5);
    setCtrNotes(company.contract?.notes ?? '');
  };

  const handleSaveContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractTargetCompany) return;
    try {
      setSavingContract(true);
      await apiRequest(`/billing/corporate/${contractTargetCompany.id}/contract`, {
        method: 'PUT',
        body: JSON.stringify({
          isMonthlyFixed: ctrIsMonthlyFixed,
          monthlyFee: ctrIsMonthlyFixed ? ctrMonthlyFee : 0,
          billingDay: ctrBillingDay,
          notes: ctrNotes.trim() || null,
        }),
      });
      showToast(`Contrato mensal de ${contractTargetCompany.name} atualizado!`);
      setContractTargetCompany(null);
      fetchCorporateBilling();
    } catch (err: any) {
      showToast(err.message || 'Erro ao salvar contrato mensal.', 'error');
    } finally {
      setSavingContract(false);
    }
  };

  const handleConfirmMonthlyPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!monthlyPayTarget || !monthlyPayTarget.monthlyInvoice) return;
    try {
      setSavingMonthlyPay(true);
      const res = await apiRequest<{ message: string }>(
        `/billing/corporate/${monthlyPayTarget.id}/monthly-pay`,
        {
          method: 'POST',
          body: JSON.stringify({
            year: selectedYear,
            month: selectedMonth,
            amount: monthlyPayTarget.monthlyInvoice.amount,
            paymentMethod: monthlyPayMethod,
            notes: monthlyPayNotes.trim() || null,
          }),
        }
      );
      showToast(res.message || 'Mensalidade quitada!');
      setMonthlyPayTarget(null);
      setMonthlyPayNotes('');
      fetchCorporateBilling();
    } catch (err: any) {
      showToast(err.message || 'Erro ao quitar mensalidade.', 'error');
    } finally {
      setSavingMonthlyPay(false);
    }
  };

  const getDefaultCompanyWashAmount = (company: CorporateCustomerSummary): number => {
    if (company.contract?.isMonthlyFixed) return 0;
    const lastWithValue = (company.orders || []).find((o) => o.finalTotal > 0);
    return lastWithValue ? Number(lastWithValue.finalTotal) : 35;
  };

  const getInlineForm = (company: CorporateCustomerSummary) =>
    inlineWashForms[company.id] || {
      date: todayIsoStr(),
      plate: '',
      model: '',
      amount: getDefaultCompanyWashAmount(company),
      saving: false,
    };

  const handleAddInlineWash = async (company: CorporateCustomerSummary) => {
    const qForm = getInlineForm(company);
    const cleanPlate = qForm.plate.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const cleanModel = qForm.model.trim();
    const useDate = qForm.date || todayIsoStr();
    const isFixed = Boolean(company.contract?.isMonthlyFixed);
    const useAmount = isFixed ? 0 : Number(qForm.amount || 0);

    if (cleanPlate.length < 4 || cleanModel.length < 2) {
      showToast('Preencha a Placa e o Modelo do carro antes de adicionar.', 'error');
      return;
    }

    if (!isFixed && useAmount <= 0) {
      showToast('Informe o valor da lavagem para entrar no faturado.', 'error');
      return;
    }

    const lockKey = `${company.id}:${cleanPlate}:${useDate}`;
    if (inFlightKeysRef.current[lockKey]) return;
    inFlightKeysRef.current[lockKey] = true;

    try {
      setInlineWashForms((prev) => ({
        ...prev,
        [company.id]: { ...qForm, saving: true },
      }));

      await apiRequest(`/billing/corporate/${company.id}/washes`, {
        method: 'POST',
        body: JSON.stringify({
          washDate: useDate,
          vehicleModel: cleanModel,
          vehiclePlate: cleanPlate,
          amount: useAmount,
          serviceDescription: isFixed ? 'Lavagem (Incluso na Mensalidade)' : 'Lavagem Corporativa',
          notes: null,
        }),
      });

      showToast(
        isFixed
          ? `✓ ${cleanPlate} (${cleanModel}) adicionado!`
          : `✓ ${cleanPlate} (${cleanModel}) adicionado no faturado (${formatCurrency(useAmount)})!`
      );
      setInlineWashForms((prev) => ({
        ...prev,
        [company.id]: {
          date: useDate,
          plate: '',
          model: '',
          amount: isFixed ? 0 : useAmount,
          saving: false,
        },
      }));
      await fetchCorporateBilling();
      setTimeout(() => {
        plateInputRefs.current[company.id]?.focus();
      }, 60);
    } catch (err: any) {
      showToast(err.message || 'Erro ao adicionar carro lavado.', 'error');
      setInlineWashForms((prev) => ({
        ...prev,
        [company.id]: { ...getInlineForm(company), saving: false },
      }));
    } finally {
      setTimeout(() => {
        delete inFlightKeysRef.current[lockKey];
      }, 600);
    }
  };

  const handleInlinePlateChange = async (
    company: CorporateCustomerSummary,
    nextPlateRaw: string
  ) => {
    const upper = nextPlateRaw.toUpperCase();
    const clean = upper.replace(/[^A-Z0-9]/g, '');
    const current = getInlineForm(company);

    // Apenas autopreenche o Modelo se a placa já for conhecida (sem salvar automaticamente!)
    let matchedModel = current.model;
    if (clean.length === 7) {
      const fleetVeh = (company.vehicles || []).find(
        (v) => v.plate.replace(/[^A-Za-z0-9]/g, '').toUpperCase() === clean
      );
      const prevWash = (company.washLogs || []).find(
        (w) => w.vehiclePlate.replace(/[^A-Za-z0-9]/g, '').toUpperCase() === clean
      );
      if (fleetVeh) {
        matchedModel = `${fleetVeh.brand} ${fleetVeh.model}`.replace(/^FROTA\s+/i, '').trim();
      } else if (prevWash) {
        matchedModel = prevWash.vehicleModel;
      }
    }

    setInlineWashForms((prev) => ({
      ...prev,
      [company.id]: { ...current, plate: upper, model: matchedModel },
    }));

    if (clean.length === 7 && !matchedModel.trim()) {
      try {
        const check = await apiRequest<any>(`/vehicles/check-plate/${clean}`);
        if (check?.exists && check?.vehicle) {
          const sysModel = `${check.vehicle.brand || ''} ${check.vehicle.model || ''}`
            .replace(/^FROTA\s+/i, '')
            .trim();
          if (sysModel.length >= 2) {
            setInlineWashForms((prev) => ({
              ...prev,
              [company.id]: { ...getInlineForm(company), plate: upper, model: sysModel },
            }));
          }
        }
      } catch {
        // Placa nova: usuário digita o modelo e clica em Adicionar
      }
    }
  };

  const handleInlineModelChange = (company: CorporateCustomerSummary, nextModel: string) => {
    const current = getInlineForm(company);
    setInlineWashForms((prev) => ({
      ...prev,
      [company.id]: { ...current, model: nextModel },
    }));
  };

  const handleSaveWashLog = async (keepOpen: boolean) => {
    if (!washTargetCompany) return;
    if (!washDate || !washModel.trim() || !washPlate.trim()) {
      showToast('Preencha Data, Modelo e Placa do carro lavado.', 'error');
      return;
    }
    const isFixed = Boolean(washTargetCompany.contract?.isMonthlyFixed);
    if (!isFixed && Number(washAmount || 0) <= 0) {
      showToast('Informe o valor da lavagem para entrar no faturado.', 'error');
      return;
    }
    try {
      setSavingWash(true);
      await apiRequest(`/billing/corporate/${washTargetCompany.id}/washes`, {
        method: 'POST',
        body: JSON.stringify({
          washDate,
          vehicleModel: washModel.trim(),
          vehiclePlate: washPlate.trim().toUpperCase(),
          amount: isFixed ? 0 : Number(washAmount || 0),
          serviceDescription: washService.trim() || 'Lavagem',
          notes: washNotes.trim() || null,
        }),
      });
      showToast(
        isFixed
          ? `Lavagem de ${washPlate.trim().toUpperCase()} (${washModel.trim()}) adicionada!`
          : `Lavagem de ${washPlate.trim().toUpperCase()} (${washModel.trim()}) lançada no faturado (${formatCurrency(Number(washAmount || 0))})!`
      );
      setWashModel('');
      setWashPlate('');
      setWashNotes('');
      if (!keepOpen) {
        setWashTargetCompany(null);
      }
      fetchCorporateBilling();
    } catch (err: any) {
      showToast(err.message || 'Erro ao registrar lavagem.', 'error');
    } finally {
      setSavingWash(false);
    }
  };

  const handleDeleteWashLog = async (washId: string) => {
    if (!window.confirm('Deseja remover este registro de carro lavado?')) return;
    try {
      await apiRequest(`/billing/corporate/washes/${washId}`, { method: 'DELETE' });
      showToast('Registro de lavagem removido!');
      fetchCorporateBilling();
    } catch (err: any) {
      showToast(err.message || 'Erro ao remover registro.', 'error');
    }
  };

  const resetVehicleForm = () => {
    setVehPlate('');
    setVehBrand('');
    setVehModel('');
    setVehColor('');
    setVehYear(String(new Date().getFullYear()));
    setVehNotes('');
  };

  const handleSaveCompanyVehicle = async (keepOpen: boolean) => {
    if (!vehicleTargetCompany) return;
    if (!vehPlate.trim() || !vehBrand.trim() || !vehModel.trim() || !vehColor.trim()) {
      showToast('Preencha Placa, Marca, Modelo e Cor do veículo.', 'error');
      return;
    }

    try {
      setSavingVehicle(true);
      await apiRequest('/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          customerId: vehicleTargetCompany.id,
          plate: vehPlate.trim().toUpperCase(),
          brand: vehBrand.trim(),
          model: vehModel.trim(),
          color: vehColor.trim(),
          year: vehYear ? Number(vehYear) : undefined,
          notes: vehNotes.trim() || undefined,
        }),
      });
      showToast(`Veículo ${vehPlate.trim().toUpperCase()} adicionado à frota de ${vehicleTargetCompany.name}!`);
      resetVehicleForm();
      if (!keepOpen) {
        setVehicleTargetCompany(null);
      }
      fetchCorporateBilling();
    } catch (err: any) {
      showToast(err.message || 'Erro ao cadastrar veículo.', 'error');
    } finally {
      setSavingVehicle(false);
    }
  };

  const handleConfirmSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;

    try {
      setSettling(true);
      const res = await apiRequest<{ message: string }>('/billing/corporate/settle', {
        method: 'POST',
        body: JSON.stringify({
          orderIds: settleTarget.orderIds,
          settlementMethod,
          notes: settlementNotes.trim() || undefined,
        }),
      });
      setSettleTarget(null);
      setSettlementNotes('');
      setSelectedOrderIds({});
      showToast(res.message || 'Fatura quitada com sucesso!');
      fetchCorporateBilling();
    } catch (err: any) {
      showToast(err.message || 'Erro ao quitar ordens de serviço.', 'error');
    } finally {
      setSettling(false);
    }
  };

  const summary = data?.summary;

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-medium animate-fade-in shadow-xl ${
            toast.type === 'success'
              ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
              : 'bg-red-950/80 border-red-500/50 text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base">
              {toast.type === 'success' ? 'check_circle' : 'error'}
            </span>
            <span>{toast.text}</span>
          </div>
          <button onClick={() => setToast(null)} className="hover:opacity-75">
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-graphite-black border border-surface-container-highest p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-main-gold text-2xl">business</span>
            <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
              Clientes a Faturar (Empresas)
            </h1>
          </div>
          <p className="text-xs md:text-sm text-brand-gray mt-1">
            Controle de frotas, convênios corporativos, ordens faturadas em aberto, extratos e quitação em lote.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => navigate('/nova-os?paymentMethod=FATURADO')}
            className="px-4 py-2.5 bg-surface-container hover:bg-surface-container-high text-main-gold border border-main-gold/40 text-xs font-bold uppercase tracking-wider rounded-lg flex items-center gap-1.5 transition"
          >
            <span className="material-symbols-outlined text-base">add_circle</span>
            <span>Nova O.S. Faturada</span>
          </button>
          <button
            onClick={() => setShowNewCompanyModal(true)}
            className="px-4 py-2.5 bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold uppercase tracking-wider rounded-lg shadow-gold-glow flex items-center gap-1.5 transition"
          >
            <span className="material-symbols-outlined text-base">domain_add</span>
            <span>Cadastrar Empresa</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-graphite-black border border-amber-500/40 p-4 rounded-xl space-y-1">
          <div className="flex justify-between items-center text-amber-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">A Receber (Em Aberto)</span>
            <span className="material-symbols-outlined text-lg">pending_actions</span>
          </div>
          <p className="font-headline font-black text-2xl font-mono text-brand-white">
            {formatCurrency(summary?.totalPendingAmount || 0)}
          </p>
          <p className="text-[11px] text-brand-gray">
            {summary?.pendingOrdersCount || 0} O.S. aguardando pagamento
          </p>
        </div>

        <div className="bg-graphite-black border border-emerald-500/30 p-4 rounded-xl space-y-1">
          <div className="flex justify-between items-center text-color-success">
            <span className="text-[11px] font-bold uppercase tracking-wider">Faturas Quitadas</span>
            <span className="material-symbols-outlined text-lg">task_alt</span>
          </div>
          <p className="font-headline font-black text-2xl font-mono text-brand-white">
            {formatCurrency(summary?.totalPaidAmount || 0)}
          </p>
          <p className="text-[11px] text-brand-gray">Total já recebido de convênios</p>
        </div>

        <div className="bg-graphite-black border border-main-gold/30 p-4 rounded-xl space-y-1">
          <div className="flex justify-between items-center text-main-gold">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Faturado Geral</span>
            <span className="material-symbols-outlined text-lg">payments</span>
          </div>
          <p className="font-headline font-black text-2xl font-mono text-brand-white">
            {formatCurrency(summary?.totalBilledAmount || 0)}
          </p>
          <p className="text-[11px] text-brand-gray">Volume total em O.S. faturadas</p>
        </div>

        <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl space-y-1">
          <div className="flex justify-between items-center text-brand-gray">
            <span className="text-[11px] font-bold uppercase tracking-wider">Empresas Conveniadas</span>
            <span className="material-symbols-outlined text-lg text-main-gold">apartment</span>
          </div>
          <p className="font-headline font-black text-2xl font-mono text-brand-white">
            {summary?.companiesCount || 0}
          </p>
          <p className="text-[11px] text-brand-gray">
            {summary?.companiesWithPendingCount || 0} com saldo em aberto
          </p>
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <form onSubmit={handleSearchSubmit} className="flex-1 flex gap-2">
          <div className="relative flex-1">
            <span className="material-symbols-outlined text-outline text-lg absolute left-3 top-1/2 -translate-y-1/2">
              search
            </span>
            <input
              type="text"
              placeholder="Buscar por empresa, CNPJ, código ou placa do veículo..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg pl-9 pr-3 py-2 text-xs text-brand-white focus:border-main-gold outline-none"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-surface-container hover:bg-surface-container-high border border-surface-container-highest text-xs font-bold text-brand-white rounded-lg transition"
          >
            Buscar
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-surface-container-lowest px-2 py-1 rounded-lg border border-surface-container-highest text-xs">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="bg-transparent text-brand-white font-semibold outline-none cursor-pointer"
            >
              {[
                'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
                'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
              ].map((mName, idx) => (
                <option key={idx + 1} value={idx + 1} className="bg-graphite-black text-brand-white">
                  {mName}
                </option>
              ))}
            </select>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-transparent text-main-gold font-mono font-bold outline-none cursor-pointer"
            >
              {[2024, 2025, 2026, 2027].map((y) => (
                <option key={y} value={y} className="bg-graphite-black text-brand-white">
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-surface-container-lowest p-1 rounded-lg border border-surface-container-highest">
            {[
              { id: 'ALL', label: 'Todas' },
              { id: 'PENDENTE', label: 'Com Pendências' },
              { id: 'PAGO', label: 'Quitadas' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id as any)}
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
      </div>

      {/* Companies List */}
      {loading ? (
        <div className="p-16 text-center text-brand-gray flex flex-col items-center gap-3">
          <span className="material-symbols-outlined animate-spin text-4xl text-main-gold">sync</span>
          <span className="text-xs">Carregando empresas e faturas...</span>
        </div>
      ) : !data || data.companies.length === 0 ? (
        <div className="bg-graphite-black border border-surface-container-highest rounded-2xl p-12 text-center space-y-3">
          <span className="material-symbols-outlined text-5xl text-outline">domain_disabled</span>
          <h3 className="font-headline font-bold text-base text-brand-white">
            Nenhuma empresa ou cliente a faturar encontrado
          </h3>
          <p className="text-xs text-brand-gray max-w-md mx-auto">
            Cadastre uma empresa clicando em <strong>&ldquo;Cadastrar Empresa&rdquo;</strong> ou lance uma Ordem de Serviço com a forma de pagamento <strong>&ldquo;Faturado Corporativo&rdquo;</strong>.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {data.companies.map((company) => {
            const isExpanded = !!expandedCompanyIds[company.id];
            const pendingOrders = company.orders.filter(
              (o) => o.paymentStatus === 'PENDENTE' || o.paymentStatus === 'PARCIAL'
            );
            const selectedIds = selectedOrderIds[company.id] || [];
            const selectedOrdersTotal = company.orders
              .filter((o) => selectedIds.includes(o.id))
              .reduce((sum, o) => sum + o.finalTotal, 0);

            return (
              <div
                key={company.id}
                className={`bg-graphite-black border rounded-2xl overflow-hidden shadow-lg transition ${
                  company.totalPending > 0
                    ? 'border-amber-500/40'
                    : 'border-surface-container-highest'
                }`}
              >
                {/* Company Header Row */}
                <div
                  onClick={() => toggleExpand(company.id)}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer hover:bg-surface-container/30 transition"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-surface-container-high border border-main-gold/30 flex items-center justify-center text-main-gold shrink-0">
                      <span className="material-symbols-outlined text-2xl">apartment</span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-surface-container text-main-gold border border-main-gold/30">
                          {company.code}
                        </span>
                        <h3 className="font-headline font-bold text-base text-brand-white truncate">
                          {company.name}
                        </h3>
                        {company.contract?.isMonthlyFixed && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-main-gold/15 text-main-gold border border-main-gold/40">
                            Mensalista: {formatCurrency(company.contract.monthlyFee)}/mês
                          </span>
                        )}
                        {company.pendingCount > 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-950/70 text-amber-400 border border-amber-700/60">
                            {company.pendingCount} pendência(s)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-950/60 text-color-success border border-emerald-800/60">
                            Em dia
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-brand-gray mt-1">
                        {company.document && (
                          <span>
                            <strong className="text-outline">CNPJ/CPF:</strong> {company.document}
                          </span>
                        )}
                        <span>
                          <strong className="text-outline">Tel:</strong> {company.phone}
                        </span>
                        <span>
                          <strong className="text-outline">Veículos:</strong> {company.vehiclesCount}
                        </span>
                        {company.notes && (
                          <span className="text-main-gold/90 truncate max-w-xs">
                            • {company.notes}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Side Totals & Quick Actions */}
                  <div
                    className="flex flex-wrap items-center gap-3 justify-between lg:justify-end"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="text-left lg:text-right pr-2">
                      <span className="text-[10px] uppercase font-bold text-outline block">
                        Saldo a Faturar
                      </span>
                      <span
                        className={`font-mono font-black text-lg ${
                          company.totalPending > 0 ? 'text-amber-400' : 'text-color-success'
                        }`}
                      >
                        {formatCurrency(company.totalPending)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => {
                          setWashTargetCompany(company);
                          setWashModel('');
                          setWashPlate('');
                          setWashAmount(getDefaultCompanyWashAmount(company));
                          setWashNotes('');
                        }}
                        className="px-3 py-1.5 bg-main-gold/15 hover:bg-main-gold hover:text-deep-black text-main-gold text-[11px] font-bold rounded-lg border border-main-gold/40 flex items-center gap-1 transition"
                        title="Adicionar carro lavado"
                      >
                        <span className="material-symbols-outlined text-sm">local_car_wash</span>
                        <span>+ Lavagem</span>
                      </button>

                      <button
                        onClick={() => handleOpenContractModal(company)}
                        className="px-2.5 py-1.5 bg-surface-container hover:bg-surface-container-high text-brand-gray hover:text-main-gold text-[11px] font-semibold rounded-lg border border-surface-container-highest flex items-center gap-1 transition"
                        title="Configurar valor único mensal (Mensalista)"
                      >
                        <span className="material-symbols-outlined text-sm">event_repeat</span>
                        <span>Mensalidade</span>
                      </button>

                      <button
                        onClick={() => {
                          resetVehicleForm();
                          setVehicleTargetCompany(company);
                        }}
                        className="px-3 py-1.5 bg-surface-container hover:bg-surface-container-high text-brand-white text-[11px] font-bold rounded-lg border border-main-gold/40 flex items-center gap-1 transition"
                        title="Incluir mais um carro na frota desta empresa"
                      >
                        <span className="material-symbols-outlined text-sm text-main-gold">directions_car</span>
                        <span>+ Carro</span>
                      </button>

                      {!company.contract?.isMonthlyFixed && (
                        <button
                          onClick={() =>
                            navigate(`/nova-os?customerId=${company.id}&paymentMethod=FATURADO`)
                          }
                          className="px-3 py-1.5 bg-surface-container hover:bg-main-gold hover:text-deep-black text-main-gold text-[11px] font-bold rounded-lg border border-main-gold/30 flex items-center gap-1 transition"
                          title="Lançar nova O.S. faturada para esta empresa"
                        >
                          <span className="material-symbols-outlined text-sm">add</span>
                          <span>Nova O.S.</span>
                        </button>
                      )}

                      <button
                        onClick={() => {
                          setInvoiceCompany(company);
                          setInvoiceOnlyPending(false);
                        }}
                        className="px-3 py-1.5 bg-surface-container hover:bg-surface-container-high text-brand-white text-[11px] font-semibold rounded-lg border border-surface-container-highest flex items-center gap-1 transition"
                        title="Imprimir Fatura / Extrato PDF"
                      >
                        <span className="material-symbols-outlined text-sm text-main-gold">print</span>
                        <span>Fatura PDF</span>
                      </button>

                      {pendingOrders.length > 0 && (
                        <button
                          onClick={() =>
                            setSettleTarget({
                              companyName: company.name,
                              orderIds: pendingOrders.map((o) => o.id),
                              totalAmount: pendingOrders.reduce((s, o) => s + o.finalTotal, 0),
                            })
                          }
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-lg shadow flex items-center gap-1 transition"
                          title="Dar baixa em todas as O.S. em aberto desta empresa"
                        >
                          <span className="material-symbols-outlined text-sm">check_circle</span>
                          <span>Quitar O.S.</span>
                        </button>
                      )}

                      <button
                        onClick={() => navigate(`/clientes/${company.id}`)}
                        className="p-1.5 bg-surface-container hover:bg-surface-container-high text-brand-gray hover:text-brand-white rounded-lg border border-surface-container-highest transition"
                        title="Ver cadastro completo e veículos da empresa"
                      >
                        <span className="material-symbols-outlined text-base">open_in_new</span>
                      </button>

                      <button
                        onClick={() => toggleExpand(company.id)}
                        className="p-1.5 text-brand-gray hover:text-main-gold transition"
                        title={isExpanded ? 'Recolher ordens' : 'Expandir ordens'}
                      >
                        <span className="material-symbols-outlined text-xl">
                          {isExpanded ? 'expand_less' : 'expand_more'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Expanded Orders Table & Fleet */}
                {isExpanded && (
                  <div className="border-t border-surface-container-highest bg-surface-container-lowest/60 p-4 space-y-3">
                    {/* Contrato Mensal Fixo Banner (se habilitado) */}
                    {company.contract?.isMonthlyFixed && company.monthlyInvoice && (
                      <div className="p-3.5 rounded-xl border border-main-gold/40 bg-main-gold/5 flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-base text-main-gold">event_repeat</span>
                            <span className="font-bold text-xs text-brand-white">
                              Contrato Valor Único Mensal — Competência{' '}
                              {String(selectedMonth).padStart(2, '0')}/{selectedYear}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                                company.monthlyInvoice.status === 'PAGO'
                                  ? 'bg-emerald-950/70 text-color-success border border-emerald-700/60'
                                  : 'bg-amber-950/70 text-amber-400 border border-amber-700/60'
                              }`}
                            >
                              {company.monthlyInvoice.status === 'PAGO' ? 'Mensalidade Quitada' : 'Mensalidade em Aberto'}
                            </span>
                          </div>
                          <p className="text-[11px] text-brand-gray">
                            Valor único combinado: <strong className="text-main-gold font-mono">{formatCurrency(company.monthlyInvoice.amount)}</strong> • Vencimento todo dia {company.contract.billingDay}
                            {company.monthlyInvoice.paidAt && (
                              <span> • Pago em {new Date(company.monthlyInvoice.paidAt).toLocaleDateString('pt-BR')} ({company.monthlyInvoice.paymentMethod})</span>
                            )}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => handleOpenContractModal(company)}
                            className="px-3 py-1.5 bg-surface-container hover:bg-main-gold hover:text-deep-black text-main-gold border border-main-gold/40 text-xs font-bold rounded-lg flex items-center gap-1.5 transition"
                            title="Aumentar ou alterar o valor único mensal acordado"
                          >
                            <span className="material-symbols-outlined text-sm">edit</span>
                            <span>Alterar Valor Mensal</span>
                          </button>

                          {company.monthlyInvoice.status !== 'PAGO' && (
                            <button
                              onClick={() => setMonthlyPayTarget(company)}
                              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow flex items-center gap-1.5 transition"
                            >
                              <span className="material-symbols-outlined text-sm">payments</span>
                              <span>Quitar Mensalidade ({formatCurrency(company.monthlyInvoice.amount)})</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Carros Lavados Registrados (Lançamento com Botão Adicionar) */}
                    <div className="bg-surface-container-low border border-surface-container-highest rounded-xl p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold uppercase text-main-gold tracking-wider flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-sm">local_car_wash</span>
                            <span>Carros Lavados Registrados ({company.washLogs?.length || 0})</span>
                          </span>
                          <p className="text-[10px] text-brand-gray mt-0.5">
                            {company.contract?.isMonthlyFixed
                              ? 'Sem valor por lavagem (incluso no preço fixo mensal). Preencha Placa e Modelo e clique em Adicionar.'
                              : 'Preencha Placa, Modelo e Valor e clique em Adicionar — entra direto no Faturado (sem ir para o Kanban).'}
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            setWashTargetCompany(company);
                            setWashModel('');
                            setWashPlate('');
                            setWashAmount(getDefaultCompanyWashAmount(company));
                            setWashNotes('');
                          }}
                          className="text-[11px] font-bold text-main-gold hover:text-bright-gold flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-sm">open_in_full</span>
                          <span>Abrir Janela Completa</span>
                        </button>
                      </div>

                      {/* Barra de Lançamento Manual com Botão "+ Adicionar" */}
                      {(() => {
                        const qForm = getInlineForm(company);
                        const isFixed = Boolean(company.contract?.isMonthlyFixed);
                        const cleanP = qForm.plate.replace(/[^A-Za-z0-9]/g, '');
                        return (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleAddInlineWash(company);
                            }}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 rounded-xl bg-graphite-black border border-main-gold/30 items-center"
                          >
                            <div className={isFixed ? 'sm:col-span-3' : 'sm:col-span-2'}>
                              <label className="block text-[9px] uppercase font-bold text-outline mb-0.5">
                                Data
                              </label>
                              <input
                                type="date"
                                value={qForm.date}
                                onChange={(e) =>
                                  setInlineWashForms((prev) => ({
                                    ...prev,
                                    [company.id]: { ...qForm, date: e.target.value },
                                  }))
                                }
                                className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-2 py-1.5 text-xs text-brand-white font-mono focus:border-main-gold outline-none"
                              />
                            </div>

                            <div className={isFixed ? 'sm:col-span-3' : 'sm:col-span-2'}>
                              <label className="block text-[9px] uppercase font-bold text-main-gold mb-0.5">
                                Placa *
                              </label>
                              <input
                                ref={(el) => {
                                  plateInputRefs.current[company.id] = el;
                                }}
                                type="text"
                                maxLength={8}
                                placeholder="Ex: PCE8J11"
                                value={qForm.plate}
                                onChange={(e) => handleInlinePlateChange(company, e.target.value)}
                                className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-2.5 py-1.5 text-xs text-main-gold font-mono font-bold uppercase focus:border-main-gold outline-none"
                              />
                            </div>

                            <div className={isFixed ? 'sm:col-span-4' : 'sm:col-span-4'}>
                              <label className="block text-[9px] uppercase font-bold text-main-gold mb-0.5">
                                Modelo do Carro *
                              </label>
                              <input
                                type="text"
                                placeholder="Ex: HYUNDAI HB20"
                                value={qForm.model}
                                onChange={(e) => handleInlineModelChange(company, e.target.value)}
                                className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-2.5 py-1.5 text-xs text-brand-white uppercase focus:border-main-gold outline-none"
                              />
                            </div>

                            {!isFixed && (
                              <div className="sm:col-span-2">
                                <label className="block text-[9px] uppercase font-bold text-main-gold mb-0.5">
                                  Valor (R$) *
                                </label>
                                <CurrencyInput
                                  value={qForm.amount}
                                  onChange={(val) =>
                                    setInlineWashForms((prev) => ({
                                      ...prev,
                                      [company.id]: { ...qForm, amount: val },
                                    }))
                                  }
                                  prefix="R$"
                                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-2 py-1.5 text-right font-mono font-bold text-main-gold text-xs focus:border-main-gold outline-none"
                                />
                              </div>
                            )}

                            <div className="sm:col-span-2 flex items-end h-full pt-3 sm:pt-4">
                              <button
                                type="submit"
                                disabled={
                                  qForm.saving ||
                                  cleanP.length < 4 ||
                                  qForm.model.trim().length < 2 ||
                                  (!isFixed && Number(qForm.amount || 0) <= 0)
                                }
                                className="w-full py-1.5 px-2.5 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-[11px] flex items-center justify-center gap-1 transition disabled:opacity-40"
                                title="Adicionar carro lavado"
                              >
                                <span className="material-symbols-outlined text-sm">
                                  {qForm.saving ? 'sync' : 'add_circle'}
                                </span>
                                <span>{qForm.saving ? 'Salvando...' : 'Adicionar'}</span>
                              </button>
                            </div>
                          </form>
                        );
                      })()}

                      {company.washLogs && company.washLogs.length > 0 ? (
                        <div className="overflow-x-auto max-h-56 overflow-y-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-surface-container-highest text-outline font-semibold uppercase text-[10px]">
                              <tr>
                                <th className="pb-1.5">Data</th>
                                <th className="pb-1.5">Modelo do Carro</th>
                                <th className="pb-1.5">Placa</th>
                                <th className="pb-1.5">Serviço / Obs</th>
                                <th className="pb-1.5 text-right">Remover</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-surface-container-highest/40">
                              {company.washLogs.map((w) => (
                                <tr key={w.id} className="hover:bg-surface-container/30">
                                  <td className="py-1.5 text-brand-gray whitespace-nowrap text-[11px]">
                                    {new Date(w.washDate).toLocaleDateString('pt-BR')}
                                  </td>
                                  <td className="py-1.5 font-medium text-brand-white">
                                    {w.vehicleModel}
                                  </td>
                                  <td className="py-1.5 font-mono font-bold text-main-gold">
                                    {w.vehiclePlate}
                                  </td>
                                  <td className="py-1.5 text-brand-gray text-[11px]">
                                    {w.serviceDescription || 'Lavagem'}
                                    {w.notes ? ` • ${w.notes}` : ''}
                                  </td>
                                  <td className="py-1.5 text-right">
                                    <button
                                      onClick={() => handleDeleteWashLog(w.id)}
                                      className="p-1 text-red-400 hover:bg-red-950/50 rounded transition"
                                      title="Remover registro"
                                    >
                                      <span className="material-symbols-outlined text-[14px]">delete</span>
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="text-[11px] text-outline italic">
                          Nenhum carro lavado registrado manualmente ainda. Clique em &ldquo;+ Registrar Carro Lavado&rdquo; para lançar data, modelo e placa.
                        </p>
                      )}
                    </div>

                    {/* Fleet Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-surface-container-highest/60">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-bold uppercase text-outline tracking-wider flex items-center gap-1">
                          <span className="material-symbols-outlined text-sm text-main-gold">directions_car</span>
                          <span>Frota ({company.vehicles?.length || 0}):</span>
                        </span>
                        {company.vehicles && company.vehicles.length > 0 ? (
                          company.vehicles.map((v) => (
                            <button
                              key={v.id}
                              onClick={() => {
                                const qForm = getInlineForm(company);
                                setInlineWashForms((prev) => ({
                                  ...prev,
                                  [company.id]: {
                                    ...qForm,
                                    plate: v.plate,
                                    model: `${v.brand} ${v.model}`.replace(/^FROTA\s+/i, '').trim(),
                                  },
                                }));
                                plateInputRefs.current[company.id]?.focus();
                              }}
                              className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-main-gold/15 border border-surface-container-highest hover:border-main-gold/50 text-[11px] flex items-center gap-1.5 transition"
                              title="Clique para preencher Placa e Modelo acima e depois clique em Adicionar"
                            >
                              <span className="font-mono font-bold text-main-gold">{v.plate}</span>
                              <span className="text-brand-gray">
                                {`${v.brand} ${v.model}`.replace(/^FROTA\s+/i, '').trim()}
                              </span>
                            </button>
                          ))
                        ) : (
                          <span className="text-[11px] text-outline italic">Nenhum carro cadastrado</span>
                        )}
                      </div>
                      <button
                        onClick={() => {
                          resetVehicleForm();
                          setVehicleTargetCompany(company);
                        }}
                        className="text-[11px] font-bold text-main-gold hover:text-bright-gold flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-sm">add_circle</span>
                        <span>Incluir Mais Um Carro</span>
                      </button>
                    </div>
                    {selectedIds.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-emerald-950/40 border border-emerald-600/40 rounded-lg text-xs">
                        <span className="text-emerald-300 font-medium">
                          <strong>{selectedIds.length}</strong> O.S. selecionada(s) — Total:{' '}
                          <strong className="font-mono">{formatCurrency(selectedOrdersTotal)}</strong>
                        </span>
                        <button
                          onClick={() =>
                            setSettleTarget({
                              companyName: company.name,
                              orderIds: selectedIds,
                              totalAmount: selectedOrdersTotal,
                            })
                          }
                          className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded text-[11px] flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-sm">payments</span>
                          <span>Quitar Selecionadas</span>
                        </button>
                      </div>
                    )}

                    {/* Tabela de Ordens de Serviço Faturadas (Oculta para Mensalistas sem cobrança extra por O.S.) */}
                    {(!company.contract?.isMonthlyFixed ||
                      company.orders.some((o) => o.finalTotal > 0)) && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-surface-container-highest text-outline font-semibold uppercase text-[10px]">
                          <tr>
                            <th className="pb-2 w-8">
                              {pendingOrders.length > 0 && (
                                <input
                                  type="checkbox"
                                  checked={
                                    pendingOrders.length > 0 &&
                                    pendingOrders.every((o) => selectedIds.includes(o.id))
                                  }
                                  onChange={() => toggleSelectAllPending(company)}
                                  className="accent-main-gold cursor-pointer"
                                  title="Selecionar todas em aberto"
                                />
                              )}
                            </th>
                            <th className="pb-2">O.S.</th>
                            <th className="pb-2">Data</th>
                            <th className="pb-2">Placa / Veículo</th>
                            <th className="pb-2">Serviços</th>
                            <th className="pb-2 text-center">Status O.S.</th>
                            <th className="pb-2 text-center">Pagamento</th>
                            <th className="pb-2 text-right">Valor</th>
                            <th className="pb-2 text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-container-highest/40">
                          {company.orders.length > 0 ? (
                            company.orders.map((order) => {
                              const isPending =
                                order.paymentStatus === 'PENDENTE' ||
                                order.paymentStatus === 'PARCIAL';
                              return (
                                <tr key={order.id} className="hover:bg-surface-container/30 transition">
                                  <td className="py-2.5">
                                    {isPending && (
                                      <input
                                        type="checkbox"
                                        checked={selectedIds.includes(order.id)}
                                        onChange={() => toggleSelectOrder(company.id, order.id)}
                                        className="accent-main-gold cursor-pointer"
                                      />
                                    )}
                                  </td>
                                  <td className="py-2.5 font-mono font-bold text-main-gold">
                                    {order.orderNumber}
                                  </td>
                                  <td className="py-2.5 text-brand-gray whitespace-nowrap text-[11px]">
                                    {new Date(order.entryDate).toLocaleDateString('pt-BR')}
                                  </td>
                                  <td className="py-2.5">
                                    <span className="font-mono font-bold text-brand-white block">
                                      {order.vehicle?.plate}
                                    </span>
                                    <span className="text-[10px] text-brand-gray">
                                      {order.vehicle?.brand} {order.vehicle?.model}
                                    </span>
                                  </td>
                                  <td className="py-2.5 text-brand-gray max-w-xs truncate text-[11px]">
                                    {order.items?.map((i) => i.service?.name).join(', ')}
                                  </td>
                                  <td className="py-2.5 text-center">
                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-semibold uppercase bg-surface-container text-brand-gray border border-surface-container-highest">
                                      {order.status}
                                    </span>
                                  </td>
                                  <td className="py-2.5 text-center">
                                    <span
                                      className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                                        order.paymentStatus === 'PAGO'
                                          ? 'bg-emerald-950/60 text-color-success border border-emerald-800/60'
                                          : 'bg-amber-950/60 text-amber-400 border border-amber-800/60'
                                      }`}
                                    >
                                      {order.paymentStatus === 'PAGO' ? 'Quitado' : 'Em Aberto'}
                                    </span>
                                  </td>
                                  <td className="py-2.5 text-right font-mono font-bold text-brand-white">
                                    {formatCurrency(order.finalTotal)}
                                  </td>
                                  <td className="py-2.5 text-right whitespace-nowrap">
                                    <div className="flex items-center justify-end gap-1">
                                      {isPending && (
                                        <button
                                          onClick={() =>
                                            setSettleTarget({
                                              companyName: company.name,
                                              orderIds: [order.id],
                                              totalAmount: order.finalTotal,
                                            })
                                          }
                                          className="px-2 py-1 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white rounded text-[10px] font-bold border border-emerald-500/40 transition"
                                          title="Dar baixa nesta O.S."
                                        >
                                          Quitar
                                        </button>
                                      )}
                                      <button
                                        onClick={() => setEditOrderId(order.id)}
                                        className="p-1 bg-surface-container hover:bg-main-gold hover:text-deep-black text-main-gold rounded border border-main-gold/30 transition"
                                        title="Editar O.S."
                                      >
                                        <span className="material-symbols-outlined text-[14px]">edit</span>
                                      </button>
                                      <button
                                        onClick={() =>
                                          setDeleteOrder({
                                            id: order.id,
                                            orderNumber: order.orderNumber,
                                            customerName: company.name,
                                            plate: order.vehicle?.plate,
                                            vehicleModel: `${order.vehicle?.brand} ${order.vehicle?.model}`,
                                            finalTotal: order.finalTotal,
                                          })
                                        }
                                        className="p-1 bg-red-950/40 hover:bg-red-600 text-red-400 hover:text-white rounded border border-red-500/30 transition"
                                        title="Excluir O.S."
                                      >
                                        <span className="material-symbols-outlined text-[14px]">delete_forever</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          ) : (
                            <tr>
                              <td colSpan={9} className="py-6 text-center text-outline italic">
                                Nenhuma O.S. faturada registrada para esta empresa ainda. Clique em &ldquo;+ Nova O.S.&rdquo; para lançar.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Cadastrar Empresa / Cliente a Faturar */}
      {showNewCompanyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-graphite-black border border-main-gold/50 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="p-4 bg-surface-container-high border-b border-surface-container-highest flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">domain_add</span>
                <h3 className="font-headline font-bold text-sm text-brand-white">
                  Cadastrar Empresa (Cliente a Faturar)
                </h3>
              </div>
              <button
                onClick={() => setShowNewCompanyModal(false)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleCreateCompany} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-brand-white mb-1">
                  Razão Social / Nome da Empresa <span className="text-main-gold">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Transportadora Silva Ltda"
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-brand-white mb-1">CNPJ</label>
                  <input
                    type="text"
                    placeholder="00.000.000/0001-00"
                    value={compDoc}
                    onChange={(e) => setCompDoc(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white font-mono focus:border-main-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-brand-white mb-1">
                    Telefone / Financeiro <span className="text-main-gold">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="(81) 99999-9999"
                    value={compPhone}
                    onChange={(e) => setCompPhone(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-brand-white mb-1">WhatsApp</label>
                  <input
                    type="text"
                    placeholder="Mesmo do telefone"
                    value={compWhatsapp}
                    onChange={(e) => setCompWhatsapp(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-brand-white mb-1">
                    E-mail Financeiro
                  </label>
                  <input
                    type="email"
                    placeholder="financeiro@empresa.com.br"
                    value={compEmail}
                    onChange={(e) => setCompEmail(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-brand-white mb-1">Endereço</label>
                <input
                  type="text"
                  placeholder="Rua, número, bairro, cidade"
                  value={compAddress}
                  onChange={(e) => setCompAddress(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-brand-white mb-1">
                  Condições de Faturamento / Observações
                </label>
                <textarea
                  rows={2}
                  placeholder="Ex: Fechamento todo dia 30, envio de boleto/PIX para o financeiro..."
                  value={compNotes}
                  onChange={(e) => setCompNotes(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                />
              </div>

              <div className="p-3 bg-surface-container-low border border-main-gold/30 rounded-xl space-y-2.5">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-main-gold">
                  <input
                    type="checkbox"
                    checked={compIsMonthlyFixed}
                    onChange={(e) => setCompIsMonthlyFixed(e.target.checked)}
                    className="accent-main-gold"
                  />
                  <span>Contrato com Valor Único Mensal (Mensalidade Fixa)</span>
                </label>
                {compIsMonthlyFixed && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-semibold text-brand-white mb-1">
                        Valor Único Mensal (R$)
                      </label>
                      <CurrencyInput
                        value={compMonthlyFee}
                        onChange={(val) => setCompMonthlyFee(val)}
                        prefix="R$"
                        className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-1.5 text-right font-mono font-bold text-main-gold outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-brand-white mb-1">
                        Dia de Vencimento
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={compBillingDay}
                        onChange={(e) => setCompBillingDay(Math.min(31, Math.max(1, Number(e.target.value) || 5)))}
                        className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-1.5 text-brand-white font-mono outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewCompanyModal(false)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-high text-brand-gray rounded-lg font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCompany}
                  className="px-5 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase rounded-lg shadow-gold-glow"
                >
                  {savingCompany ? 'Salvando...' : 'Salvar Empresa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Quitar Fatura / Baixa de Pagamento */}
      {settleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-graphite-black border border-emerald-500/50 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="p-4 bg-emerald-950/30 border-b border-emerald-900/40 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-color-success">task_alt</span>
                <h3 className="font-headline font-bold text-sm text-brand-white">
                  Quitar Fatura Corporativa
                </h3>
              </div>
              <button
                onClick={() => setSettleTarget(null)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleConfirmSettle} className="p-5 space-y-4 text-xs">
              <div className="bg-surface-container-low border border-surface-container-highest p-3.5 rounded-xl space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-outline">Empresa:</span>
                  <span className="font-bold text-brand-white">{settleTarget.companyName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-outline">Ordens Selecionadas:</span>
                  <span className="font-mono font-bold text-main-gold">
                    {settleTarget.orderIds.length} O.S.
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-surface-container-highest">
                  <span className="text-outline font-bold">Total a Receber:</span>
                  <span className="font-mono font-black text-base text-color-success">
                    {formatCurrency(settleTarget.totalAmount)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-brand-white mb-1">
                  Forma de Recebimento da Quitação
                </label>
                <select
                  value={settlementMethod}
                  onChange={(e) => setSettlementMethod(e.target.value as any)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                >
                  <option value="PIX">PIX</option>
                  <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                  <option value="CARTAO_DEBITO">Cartão de Débito</option>
                  <option value="DINHEIRO">Dinheiro em Espécie</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-brand-white mb-1">
                  Observação / Comprovante (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Pago via TED/PIX ref. fechamento novembro"
                  value={settlementNotes}
                  onChange={(e) => setSettlementNotes(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                />
              </div>

              <div className="pt-2 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSettleTarget(null)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-high text-brand-gray rounded-lg font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={settling}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase rounded-lg shadow flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-sm">check_circle</span>
                  <span>{settling ? 'Quitando...' : 'Confirmar Quitação'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Fatura / Extrato PDF */}
      <CorporateInvoiceModal
        company={invoiceCompany}
        isOpen={!!invoiceCompany}
        onClose={() => setInvoiceCompany(null)}
        onlyPending={invoiceOnlyPending}
      />

      {/* Modal: Editar O.S. */}
      <OrderEditModal
        orderId={editOrderId}
        isOpen={!!editOrderId}
        onClose={() => setEditOrderId(null)}
        onUpdated={(msg) => {
          showToast(msg || 'Ordem atualizada!');
          fetchCorporateBilling();
        }}
      />

      {/* Modal: Excluir O.S. */}
      <OrderDeleteModal
        order={deleteOrder}
        isOpen={!!deleteOrder}
        onClose={() => setDeleteOrder(null)}
        onDeleted={(msg) => {
          showToast(msg || 'Ordem excluída!');
          fetchCorporateBilling();
        }}
      />

      {/* Modal: Incluir Veículo na Frota da Empresa */}
      {vehicleTargetCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-graphite-black border border-main-gold/50 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="p-4 bg-surface-container-high border-b border-surface-container-highest flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">directions_car</span>
                <div>
                  <h3 className="font-headline font-bold text-sm text-brand-white">
                    Incluir Carro na Frota
                  </h3>
                  <p className="text-[10px] text-main-gold font-semibold">
                    {vehicleTargetCompany.code} • {vehicleTargetCompany.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setVehicleTargetCompany(null)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveCompanyVehicle(false);
              }}
              className="p-5 space-y-3.5 text-xs"
            >
              <div>
                <label className="block font-semibold text-brand-white mb-1">
                  Placa (Antiga ou Mercosul) <span className="text-main-gold">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="BRA2E19 ou ABC-1234"
                  value={vehPlate}
                  onChange={(e) => setVehPlate(e.target.value.toUpperCase())}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white font-mono uppercase focus:border-main-gold outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-brand-white mb-1">
                    Marca <span className="text-main-gold">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Fiat, VW, Toyota"
                    value={vehBrand}
                    onChange={(e) => setVehBrand(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-brand-white mb-1">
                    Modelo <span className="text-main-gold">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Strada, Gol, Hilux"
                    value={vehModel}
                    onChange={(e) => setVehModel(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-brand-white mb-1">
                    Cor Predominante <span className="text-main-gold">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Branco, Prata, Preto"
                    value={vehColor}
                    onChange={(e) => setVehColor(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-brand-white mb-1">Ano</label>
                  <input
                    type="number"
                    value={vehYear}
                    onChange={(e) => setVehYear(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white font-mono focus:border-main-gold outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-brand-white mb-1">
                  Observações do Veículo (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Frota comercial, adesivado..."
                  value={vehNotes}
                  onChange={(e) => setVehNotes(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                />
              </div>

              <div className="pt-3 border-t border-surface-container-highest flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setVehicleTargetCompany(null)}
                  disabled={savingVehicle}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-high text-brand-gray rounded-lg font-semibold"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  disabled={savingVehicle}
                  onClick={() => handleSaveCompanyVehicle(true)}
                  className="px-4 py-2 bg-surface-container-high hover:bg-surface-container text-main-gold border border-main-gold/40 font-bold rounded-lg flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-sm">add_circle</span>
                  <span>{savingVehicle ? 'Salvando...' : 'Salvar e Incluir Outro'}</span>
                </button>
                <button
                  type="submit"
                  disabled={savingVehicle}
                  className="px-5 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase rounded-lg shadow-gold-glow"
                >
                  {savingVehicle ? 'Salvando...' : 'Salvar Carro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Configurar Contrato Mensal Fixo */}
      {contractTargetCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-graphite-black border border-main-gold/50 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="p-4 bg-surface-container-high border-b border-surface-container-highest flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">event_repeat</span>
                <div>
                  <h3 className="font-headline font-bold text-sm text-brand-white">
                    Contrato Valor Único Mensal
                  </h3>
                  <p className="text-[10px] text-main-gold font-semibold">
                    {contractTargetCompany.code} • {contractTargetCompany.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setContractTargetCompany(null)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveContract} className="p-5 space-y-4 text-xs">
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-surface-container-low border border-main-gold/30 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ctrIsMonthlyFixed}
                  onChange={(e) => setCtrIsMonthlyFixed(e.target.checked)}
                  className="accent-main-gold"
                />
                <div>
                  <span className="font-bold text-brand-white block">
                    Ativar Cobrança Mensal Fixa
                  </span>
                  <span className="text-[10px] text-brand-gray">
                    O cliente paga o mesmo valor fechado por mês, lavando ou não os veículos.
                  </span>
                </div>
              </label>

              {ctrIsMonthlyFixed && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-brand-white mb-1">
                      Valor Único Mensal (R$) *
                    </label>
                    <CurrencyInput
                      value={ctrMonthlyFee}
                      onChange={(val) => setCtrMonthlyFee(val)}
                      prefix="R$"
                      className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-right font-mono font-bold text-main-gold outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-brand-white mb-1">
                      Dia de Vencimento
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={ctrBillingDay}
                      onChange={(e) => setCtrBillingDay(Math.min(31, Math.max(1, Number(e.target.value) || 5)))}
                      className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white font-mono outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-brand-white mb-1">
                  Observações do Contrato
                </label>
                <input
                  type="text"
                  placeholder="Ex: Frota de até 10 veículos, lavagem semanal..."
                  value={ctrNotes}
                  onChange={(e) => setCtrNotes(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white outline-none"
                />
              </div>

              <div className="pt-2 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setContractTargetCompany(null)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-high text-brand-gray rounded-lg font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingContract}
                  className="px-5 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase rounded-lg shadow-gold-glow"
                >
                  {savingContract ? 'Salvando...' : 'Salvar Contrato'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Quitar Mensalidade Fixa */}
      {monthlyPayTarget && monthlyPayTarget.monthlyInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-graphite-black border border-emerald-500/50 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="p-4 bg-emerald-950/30 border-b border-emerald-900/40 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-color-success">payments</span>
                <h3 className="font-headline font-bold text-sm text-brand-white">
                  Quitar Mensalidade ({String(selectedMonth).padStart(2, '0')}/{selectedYear})
                </h3>
              </div>
              <button
                onClick={() => setMonthlyPayTarget(null)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleConfirmMonthlyPay} className="p-5 space-y-4 text-xs">
              <div className="bg-surface-container-low border border-surface-container-highest p-3.5 rounded-xl space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-outline">Empresa:</span>
                  <span className="font-bold text-brand-white">{monthlyPayTarget.name}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-surface-container-highest">
                  <span className="text-outline font-bold">Valor da Mensalidade:</span>
                  <span className="font-mono font-black text-base text-color-success">
                    {formatCurrency(monthlyPayTarget.monthlyInvoice.amount)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-brand-white mb-1">
                  Forma de Recebimento
                </label>
                <select
                  value={monthlyPayMethod}
                  onChange={(e) => setMonthlyPayMethod(e.target.value as any)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white outline-none"
                >
                  <option value="PIX">PIX</option>
                  <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                  <option value="CARTAO_DEBITO">Cartão de Débito</option>
                  <option value="DINHEIRO">Dinheiro em Espécie</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-brand-white mb-1">
                  Observação (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Pago via PIX ref. mensalidade"
                  value={monthlyPayNotes}
                  onChange={(e) => setMonthlyPayNotes(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white outline-none"
                />
              </div>

              <div className="pt-2 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMonthlyPayTarget(null)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-high text-brand-gray rounded-lg font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingMonthlyPay}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase rounded-lg shadow"
                >
                  {savingMonthlyPay ? 'Quitando...' : 'Confirmar Recebimento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar Carro Lavado (Data, Modelo, Placa) */}
      {washTargetCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-graphite-black border border-main-gold/50 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="p-4 bg-surface-container-high border-b border-surface-container-highest flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">local_car_wash</span>
                <div>
                  <h3 className="font-headline font-bold text-sm text-brand-white">
                    Registrar Carro Lavado
                  </h3>
                  <p className="text-[10px] text-main-gold font-semibold">
                    {washTargetCompany.code} • {washTargetCompany.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setWashTargetCompany(null)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveWashLog(false);
              }}
              className="p-5 space-y-3.5 text-xs"
            >
              {washTargetCompany.vehicles && washTargetCompany.vehicles.length > 0 && (
                <div>
                  <span className="text-[10px] uppercase font-bold text-outline block mb-1.5">
                    Atalho: Preencher com carro da frota
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {washTargetCompany.vehicles.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          const mdl = `${v.brand} ${v.model}`.replace(/^FROTA\s+/i, '').trim();
                          setWashPlate(v.plate);
                          setWashModel(mdl);
                        }}
                        className="px-2 py-1 rounded bg-surface-container hover:bg-main-gold/20 border border-surface-container-highest hover:border-main-gold/50 text-[11px] flex items-center gap-1 transition"
                        title="Clique para preencher placa e modelo"
                      >
                        <span className="font-mono font-bold text-main-gold">{v.plate}</span>
                        <span className="text-brand-gray">{v.model}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-brand-white mb-1">
                    Data da Lavagem <span className="text-main-gold">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={washDate}
                    onChange={(e) => setWashDate(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-brand-white mb-1">
                    Placa do Carro <span className="text-main-gold">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ABC1D23"
                    value={washPlate}
                    onChange={(e) => setWashPlate(e.target.value.toUpperCase())}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white font-mono uppercase focus:border-main-gold outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-brand-white mb-1">
                    Modelo do Carro <span className="text-main-gold">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Renault Megane, Fiat Strada"
                    value={washModel}
                    onChange={(e) => setWashModel(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-brand-white mb-1">
                    Serviço Realizado
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Lavagem Simples"
                    value={washService}
                    onChange={(e) => setWashService(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
              </div>

              {!washTargetCompany.contract?.isMonthlyFixed && (
                <div>
                  <label className="block font-semibold text-brand-white mb-1">
                    Valor para Faturar (R$) <span className="text-main-gold">*</span>
                  </label>
                  <CurrencyInput
                    value={washAmount}
                    onChange={(val) => setWashAmount(val)}
                    prefix="R$"
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-right font-mono font-bold text-main-gold outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-brand-white mb-1">
                  Observações (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Lavagem inclusa no pacote mensal"
                  value={washNotes}
                  onChange={(e) => setWashNotes(e.target.value)}
                  className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white outline-none"
                />
              </div>

              <div className="pt-3 border-t border-surface-container-highest flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWashTargetCompany(null)}
                  disabled={savingWash}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-high text-brand-gray rounded-lg font-semibold"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  disabled={savingWash}
                  onClick={() => handleSaveWashLog(true)}
                  className="px-4 py-2 bg-surface-container-high hover:bg-surface-container text-main-gold border border-main-gold/40 font-bold rounded-lg flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-sm">add_circle</span>
                  <span>{savingWash ? 'Salvando...' : 'Salvar e Incluir Outro'}</span>
                </button>
                <button
                  type="submit"
                  disabled={savingWash}
                  className="px-5 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase rounded-lg shadow-gold-glow"
                >
                  {savingWash ? 'Salvando...' : 'Salvar Lavagem'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
