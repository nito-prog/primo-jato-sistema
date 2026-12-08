import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../services/api';
import { Customer } from '../types';
import { VEHICLE_TYPE_OPTIONS } from '../utils/vehicleTypes';

export const CustomersPage: React.FC = () => {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [showModal, setShowModal] = useState<boolean>(false);

  // New customer form
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [document, setDocument] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [privacyConsent, setPrivacyConsent] = useState(true);

  // Optional vehicle fields inside New Customer modal
  const [vehPlate, setVehPlate] = useState('');
  const [vehType, setVehType] = useState('CARRO');
  const [vehBrand, setVehBrand] = useState('');
  const [vehModel, setVehModel] = useState('');
  const [vehColor, setVehColor] = useState('');
  const [vehYear, setVehYear] = useState<string>(String(new Date().getFullYear()));
  const [vehNotes, setVehNotes] = useState('');
  const [duplicatePlateInfo, setDuplicatePlateInfo] = useState<{
    id: string;
    plate: string;
    brand: string;
    model: string;
    color: string;
    customer: { id: string; code: string; name: string; phone: string };
  } | null>(null);
  const [checkingPlate, setCheckingPlate] = useState(false);

  // Edit customer form state
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editDocument, setEditDocument] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editStatus, setEditStatus] = useState('ATIVO');
  const [editPrivacyConsent, setEditPrivacyConsent] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete customer state
  const [deletingCustomer, setDeletingCustomer] = useState<Customer | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchCustomers = async (searchTerm = '') => {
    try {
      setLoading(true);
      const res = await apiRequest<{ data: Customer[] }>(
        `/customers?search=${encodeURIComponent(searchTerm)}&limit=100`,
        { forceRefresh: true }
      );
      setCustomers(res.data);
    } catch (err) {
      console.error('Erro ao buscar clientes:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCustomers(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const clean = vehPlate.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (!showModal || clean.length < 7) {
      setDuplicatePlateInfo(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setCheckingPlate(true);
        const res = await apiRequest<{ exists: boolean; vehicle?: any }>(
          `/vehicles/check-plate/${encodeURIComponent(clean)}`,
          { forceRefresh: true }
        );
        if (res.exists && res.vehicle) {
          setDuplicatePlateInfo(res.vehicle);
        } else {
          setDuplicatePlateInfo(null);
        }
      } catch {
        setDuplicatePlateInfo(null);
      } finally {
        setCheckingPlate(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [vehPlate, showModal]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCustomers(search);
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPlate = vehPlate.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

    if (cleanPlate.length >= 7) {
      const checkRes = await apiRequest<{ exists: boolean; vehicle?: any }>(
        `/vehicles/check-plate/${encodeURIComponent(cleanPlate)}`,
        { forceRefresh: true }
      ).catch(() => ({ exists: false, vehicle: undefined }));

      if (checkRes.exists && checkRes.vehicle) {
        setDuplicatePlateInfo(checkRes.vehicle);
        return;
      }
    }

    const hasVehicleData =
      vehPlate.trim() || vehBrand.trim() || vehModel.trim() || vehColor.trim();
    if (hasVehicleData) {
      if (!vehPlate.trim() || !vehBrand.trim() || !vehModel.trim() || !vehColor.trim()) {
        alert('Para cadastrar o veículo junto com o cliente, preencha Placa, Marca, Modelo e Cor.');
        return;
      }
    }

    try {
      const createdCustomer = await apiRequest<Customer>('/customers', {
        method: 'POST',
        body: JSON.stringify({
          name,
          phone,
          whatsapp: whatsapp || phone,
          email,
          document,
          address,
          notes,
          privacyConsent,
        }),
      });

      if (hasVehicleData && createdCustomer?.id) {
        try {
          await apiRequest('/vehicles', {
            method: 'POST',
            body: JSON.stringify({
              customerId: createdCustomer.id,
              plate: vehPlate.trim().toUpperCase(),
              vehicleType: vehType,
              brand: vehBrand.trim(),
              model: vehModel.trim(),
              color: vehColor.trim(),
              year: vehYear ? Number(vehYear) : undefined,
              notes: vehNotes.trim() || undefined,
            }),
          });
        } catch (vehErr: any) {
          alert(
            `Cliente cadastrado com sucesso, mas houve um erro ao cadastrar o veículo: ${vehErr.message}`
          );
        }
      }

      setShowModal(false);
      setDuplicatePlateInfo(null);
      setName('');
      setPhone('');
      setWhatsapp('');
      setEmail('');
      setDocument('');
      setAddress('');
      setNotes('');
      setVehPlate('');
      setVehType('CARRO');
      setVehBrand('');
      setVehModel('');
      setVehColor('');
      setVehYear(String(new Date().getFullYear()));
      setVehNotes('');
      fetchCustomers(search);
    } catch (err: any) {
      alert(err.message || 'Erro ao cadastrar cliente');
    }
  };

  const handleOpenEdit = (customer: Customer, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingCustomer(customer);
    setEditName(customer.name || '');
    setEditPhone(customer.phone || '');
    setEditWhatsapp(customer.whatsapp || '');
    setEditEmail(customer.email || '');
    setEditDocument(customer.document || '');
    setEditAddress(customer.address || '');
    setEditNotes(customer.notes || '');
    setEditStatus(customer.status || 'ATIVO');
    setEditPrivacyConsent(customer.privacyConsent ?? true);
  };

  const handleUpdateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;

    try {
      setSavingEdit(true);
      await apiRequest(`/customers/${editingCustomer.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editName,
          phone: editPhone,
          whatsapp: editWhatsapp || editPhone,
          email: editEmail,
          document: editDocument,
          address: editAddress,
          notes: editNotes,
          status: editStatus,
          privacyConsent: editPrivacyConsent,
        }),
      });

      setEditingCustomer(null);
      fetchCustomers(search);
    } catch (err: any) {
      alert(err.message || 'Erro ao atualizar cliente');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenDelete = (customer: Customer, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setDeletingCustomer(customer);
  };

  const handleConfirmDelete = async () => {
    if (!deletingCustomer) return;

    try {
      setIsDeleting(true);
      await apiRequest(`/customers/${deletingCustomer.id}`, {
        method: 'DELETE',
      });
      setDeletingCustomer(null);
      fetchCustomers(search);
    } catch (err: any) {
      alert(err.message || 'Erro ao excluir cliente');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
            Clientes & Veículos
          </h1>
          <p className="text-xs md:text-sm text-brand-gray mt-0.5">
            Gestão da base de clientes, frotas vinculadas e histórico de fidelidade.
          </p>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2 bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold uppercase tracking-wider rounded-lg shadow-gold-glow transition flex items-center gap-1.5 self-start sm:self-auto"
        >
          <span className="material-symbols-outlined text-base">person_add</span>
          <span>Novo Cliente</span>
        </button>
      </div>

      {/* Search Bar */}
      <form onSubmit={handleSearchSubmit} className="flex gap-2 max-w-lg">
        <div className="relative flex-1">
          <span className="material-symbols-outlined absolute left-3 top-2.5 text-outline text-lg">
            search
          </span>
          <input
            type="text"
            placeholder="Buscar por nome, placa, celular ou CPF..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-graphite-black border border-surface-container-highest rounded-lg pl-10 pr-4 py-2 text-xs text-brand-white focus:outline-none focus:border-main-gold"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 bg-surface-container hover:bg-surface-container-high border border-surface-container-highest text-brand-white text-xs font-semibold rounded-lg"
        >
          Buscar
        </button>
      </form>

      {/* Customers Table / Grid */}
      <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-surface-container-highest bg-surface-container text-outline font-semibold uppercase text-[10px]">
              <tr>
                <th className="p-3.5">Código</th>
                <th className="p-3.5">Nome do Cliente</th>
                <th className="p-3.5">Contato / WhatsApp</th>
                <th className="p-3.5">Veículos Vinculados</th>
                <th className="p-3.5">Ciclo Fidelidade</th>
                <th className="p-3.5">LGPD</th>
                <th className="p-3.5 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-highest/50">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-main-gold">
                    <span className="material-symbols-outlined animate-spin text-2xl">sync</span>
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-outline italic">
                    Nenhum cliente encontrado.
                  </td>
                </tr>
              ) : (
                customers.map((c) => {
                  const activeCycle = c.loyaltyCycles?.[0];
                  return (
                    <tr
                      key={c.id}
                      onClick={() => navigate(`/clientes/${c.id}`)}
                      className="hover:bg-surface-container/50 cursor-pointer transition"
                    >
                      <td className="p-3.5 font-mono font-bold text-main-gold">{c.code}</td>
                      <td className="p-3.5">
                        <div className="font-semibold text-brand-white">{c.name}</div>
                        {c.status && c.status !== 'ATIVO' && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.2 bg-red-950/60 border border-red-500/40 text-red-400 text-[9px] rounded font-bold uppercase">
                            {c.status}
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-brand-gray font-mono">{c.phone}</td>
                      <td className="p-3.5">
                        <div className="flex flex-wrap gap-1">
                          {c.vehicles && c.vehicles.length > 0 ? (
                            c.vehicles.map((v) => (
                              <span
                                key={v.id}
                                className="px-2 py-0.5 bg-surface-container-highest text-main-gold font-mono text-[10px] font-bold rounded border border-main-gold/30"
                              >
                                {v.plate} ({v.brand})
                              </span>
                            ))
                          ) : (
                            <span className="text-[10px] text-outline">Sem veículo</span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5">
                        {activeCycle ? (
                          <span className="font-bold text-main-gold bg-amber-950/40 px-2 py-0.5 rounded border border-main-gold/30 text-[11px]">
                            ★ {activeCycle.currentCount}/10
                          </span>
                        ) : (
                          <span className="text-outline text-[10px]">Inativo</span>
                        )}
                      </td>
                      <td className="p-3.5">
                        <span className="material-symbols-outlined text-color-success text-base" title="Consentimento LGPD Ativo">
                          verified
                        </span>
                      </td>
                      <td className="p-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => navigate(`/clientes/${c.id}`)}
                            title="Ver Perfil Completo"
                            className="px-2.5 py-1 bg-surface-container hover:bg-main-gold hover:text-deep-black text-main-gold text-[10px] font-bold uppercase rounded border border-main-gold/30 transition flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-xs">visibility</span>
                            <span>Perfil</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => handleOpenEdit(c, e)}
                            title="Editar Dados do Cliente"
                            className="px-2 py-1 bg-surface-container hover:bg-surface-container-highest text-brand-white hover:text-main-gold text-[10px] font-bold uppercase rounded border border-surface-container-highest transition flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-xs">edit</span>
                            <span>Editar</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => handleOpenDelete(c, e)}
                            title="Excluir Cliente e Itens Vinculados"
                            className="px-2 py-1 bg-red-950/40 hover:bg-red-600 hover:text-white text-red-400 text-[10px] font-bold uppercase rounded border border-red-500/30 transition flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-xs">delete</span>
                            <span>Excluir</span>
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

      {/* New Customer Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-surface-container border border-main-gold/50 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl animate-fade-in">
            <div className="p-4 border-b border-surface-container-highest flex justify-between items-center bg-surface-container-high sticky top-0 z-10">
              <h3 className="font-headline font-bold text-brand-white text-base flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">person_add</span>
                <span>Cadastrar Novo Cliente</span>
              </h3>
              <button onClick={() => setShowModal(false)} className="text-brand-gray hover:text-brand-white">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="text-outline font-semibold block mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  placeholder="Nome do cliente"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">Telefone *</label>
                  <input
                    type="text"
                    required
                    placeholder="(11) 98888-0000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">WhatsApp</label>
                  <input
                    type="text"
                    placeholder="(11) 98888-0000"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>

                {duplicatePlateInfo && (
                  <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/50 space-y-2 animate-fade-in">
                    <div className="flex items-start gap-2.5">
                      <span className="material-symbols-outlined text-red-400 text-lg shrink-0 mt-0.5">
                        warning
                      </span>
                      <div className="flex-1 text-xs">
                        <p className="font-bold text-red-400 uppercase tracking-wide">
                          Placa {duplicatePlateInfo.plate} já cadastrada no sistema!
                        </p>
                        <p className="text-brand-gray mt-1">
                          Não é permitido cadastrar outro cliente com esta mesma placa. Veja o cliente vinculado:
                        </p>
                        <div className="mt-2 p-2.5 rounded bg-surface-container-lowest border border-surface-container-highest flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-main-gold/20 text-main-gold font-bold">
                                {duplicatePlateInfo.customer.code}
                              </span>
                              <span className="font-bold text-brand-white text-xs">
                                {duplicatePlateInfo.customer.name}
                              </span>
                            </div>
                            <p className="text-[11px] text-brand-gray mt-0.5">
                              Tel: {duplicatePlateInfo.customer.phone} • Veículo: {duplicatePlateInfo.brand} {duplicatePlateInfo.model} ({duplicatePlateInfo.color})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowModal(false);
                              setDuplicatePlateInfo(null);
                              navigate(`/clientes/${duplicatePlateInfo.customer.id}`);
                            }}
                            className="px-3 py-1.5 rounded bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-[11px] uppercase flex items-center gap-1 shrink-0"
                          >
                            <span className="material-symbols-outlined text-sm">open_in_new</span>
                            Ver Cliente
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">CPF / CNPJ</label>
                  <input
                    type="text"
                    placeholder="000.000.000-00"
                    value={document}
                    onChange={(e) => setDocument(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">E-mail</label>
                  <input
                    type="email"
                    placeholder="cliente@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>

                {duplicatePlateInfo && (
                  <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/50 space-y-2 animate-fade-in">
                    <div className="flex items-start gap-2.5">
                      <span className="material-symbols-outlined text-red-400 text-lg shrink-0 mt-0.5">
                        warning
                      </span>
                      <div className="flex-1 text-xs">
                        <p className="font-bold text-red-400 uppercase tracking-wide">
                          Placa {duplicatePlateInfo.plate} já cadastrada no sistema!
                        </p>
                        <p className="text-brand-gray mt-1">
                          Não é permitido cadastrar outro cliente com esta mesma placa. Veja o cliente vinculado:
                        </p>
                        <div className="mt-2 p-2.5 rounded bg-surface-container-lowest border border-surface-container-highest flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-main-gold/20 text-main-gold font-bold">
                                {duplicatePlateInfo.customer.code}
                              </span>
                              <span className="font-bold text-brand-white text-xs">
                                {duplicatePlateInfo.customer.name}
                              </span>
                            </div>
                            <p className="text-[11px] text-brand-gray mt-0.5">
                              Tel: {duplicatePlateInfo.customer.phone} • Veículo: {duplicatePlateInfo.brand} {duplicatePlateInfo.model} ({duplicatePlateInfo.color})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowModal(false);
                              setDuplicatePlateInfo(null);
                              navigate(`/clientes/${duplicatePlateInfo.customer.id}`);
                            }}
                            className="px-3 py-1.5 rounded bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-[11px] uppercase flex items-center gap-1 shrink-0"
                          >
                            <span className="material-symbols-outlined text-sm">open_in_new</span>
                            Ver Cliente
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="text-outline font-semibold block mb-1">Endereço</label>
                <input
                  type="text"
                  placeholder="Rua, Número, Bairro, Cidade/UF"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                />
              </div>

              <div>
                <label className="text-outline font-semibold block mb-1">Observações Internas</label>
                <textarea
                  rows={2}
                  placeholder="Preferências, cuidados especiais, etc."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold resize-none"
                />
              </div>

              {/* Dados do Veículo (Opcional) */}
              <div className="pt-3 mt-2 border-t border-surface-container-highest space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-headline font-bold text-xs text-main-gold uppercase tracking-wider flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-base">directions_car</span>
                    <span>Dados do Veículo (Opcional)</span>
                  </h4>
                  <span className="text-[10px] text-outline">
                    Preencha para já vincular o carro ao cliente
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="text-outline font-semibold block mb-1">
                      Tipo de Veículo
                    </label>
                    <select
                      value={vehType}
                      onChange={(e) => setVehType(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                    >
                      {VEHICLE_TYPE_OPTIONS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-outline font-semibold block mb-1">
                      Placa (Antiga ou Mercosul)
                    </label>
                    <input
                      type="text"
                      placeholder="BRA2E19 ou ABC-1234"
                      value={vehPlate}
                      onChange={(e) => setVehPlate(e.target.value.toUpperCase())}
                      className={`w-full bg-surface-container-lowest border rounded px-3 py-1.5 text-brand-white font-mono uppercase focus:outline-none ${
                        duplicatePlateInfo
                          ? 'border-red-500 focus:border-red-400'
                          : 'border-surface-container-highest focus:border-main-gold'
                      }`}
                    />
                    {checkingPlate && (
                      <span className="text-[10px] text-main-gold mt-1 block">
                        Verificando placa...
                      </span>
                    )}
                  </div>
                  <div>
                    <label className="text-outline font-semibold block mb-1">Marca</label>
                    <input
                      type="text"
                      placeholder="Ex: BMW, Audi, Toyota"
                      value={vehBrand}
                      onChange={(e) => setVehBrand(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="text-outline font-semibold block mb-1">Modelo</label>
                    <input
                      type="text"
                      placeholder="Ex: 320i M Sport, Corolla"
                      value={vehModel}
                      onChange={(e) => setVehModel(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-outline font-semibold block mb-1">
                      Cor Predominante
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Preto Safira, Prata"
                      value={vehColor}
                      onChange={(e) => setVehColor(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="text-outline font-semibold block mb-1">Ano</label>
                    <input
                      type="number"
                      placeholder="2024"
                      value={vehYear}
                      onChange={(e) => setVehYear(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                  <div>
                    <label className="text-outline font-semibold block mb-1">
                      Obs. do Veículo
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Riscos, película..."
                      value={vehNotes}
                      onChange={(e) => setVehNotes(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                    />
                  </div>
                </div>

                {duplicatePlateInfo && (
                  <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/50 space-y-2 animate-fade-in">
                    <div className="flex items-start gap-2.5">
                      <span className="material-symbols-outlined text-red-400 text-lg shrink-0 mt-0.5">
                        warning
                      </span>
                      <div className="flex-1 text-xs">
                        <p className="font-bold text-red-400 uppercase tracking-wide">
                          Placa {duplicatePlateInfo.plate} já cadastrada no sistema!
                        </p>
                        <p className="text-brand-gray mt-1">
                          Não é permitido cadastrar outro cliente com esta mesma placa. Veja o cliente vinculado:
                        </p>
                        <div className="mt-2 p-2.5 rounded bg-surface-container-lowest border border-surface-container-highest flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-main-gold/20 text-main-gold font-bold">
                                {duplicatePlateInfo.customer.code}
                              </span>
                              <span className="font-bold text-brand-white text-xs">
                                {duplicatePlateInfo.customer.name}
                              </span>
                            </div>
                            <p className="text-[11px] text-brand-gray mt-0.5">
                              Tel: {duplicatePlateInfo.customer.phone} • Veículo: {duplicatePlateInfo.brand} {duplicatePlateInfo.model} ({duplicatePlateInfo.color})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowModal(false);
                              setDuplicatePlateInfo(null);
                              navigate(`/clientes/${duplicatePlateInfo.customer.id}`);
                            }}
                            className="px-3 py-1.5 rounded bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-[11px] uppercase flex items-center gap-1 shrink-0"
                          >
                            <span className="material-symbols-outlined text-sm">open_in_new</span>
                            Ver Cliente
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="privacy"
                  checked={privacyConsent}
                  onChange={(e) => setPrivacyConsent(e.target.checked)}
                  className="rounded text-main-gold focus:ring-0"
                />
                <label htmlFor="privacy" className="text-[11px] text-brand-gray cursor-pointer">
                  Cliente autoriza notificações de status e promoções de fidelidade via WhatsApp (LGPD).
                </label>
              </div>

              <div className="pt-3 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setDuplicatePlateInfo(null);
                  }}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white rounded text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!!duplicatePlateInfo || checkingPlate}
                  className={`px-5 py-2 font-bold uppercase rounded text-xs transition-all ${
                    duplicatePlateInfo || checkingPlate
                      ? 'bg-surface-container-highest text-outline cursor-not-allowed opacity-60'
                      : 'bg-main-gold hover:bg-bright-gold text-deep-black shadow-gold-glow'
                  }`}
                >
                  {duplicatePlateInfo ? 'Placa Já Cadastrada' : 'Salvar Cliente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-surface-container border border-main-gold/50 rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-fade-in">
            <div className="p-4 border-b border-surface-container-highest flex justify-between items-center bg-surface-container-high">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">edit</span>
                <h3 className="font-headline font-bold text-brand-white text-base">
                  Editar Cliente
                </h3>
                <span className="px-2 py-0.5 bg-surface-container-lowest text-main-gold font-mono text-[10px] font-bold rounded border border-main-gold/30">
                  {editingCustomer.code}
                </span>
              </div>
              <button
                onClick={() => setEditingCustomer(null)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleUpdateCustomer} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="text-outline font-semibold block mb-1">Nome Completo *</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  >
                    <option value="ATIVO">Ativo</option>
                    <option value="INATIVO">Inativo</option>
                    <option value="BLOQUEADO">Bloqueado</option>
                  </select>
                </div>

                {duplicatePlateInfo && (
                  <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/50 space-y-2 animate-fade-in">
                    <div className="flex items-start gap-2.5">
                      <span className="material-symbols-outlined text-red-400 text-lg shrink-0 mt-0.5">
                        warning
                      </span>
                      <div className="flex-1 text-xs">
                        <p className="font-bold text-red-400 uppercase tracking-wide">
                          Placa {duplicatePlateInfo.plate} já cadastrada no sistema!
                        </p>
                        <p className="text-brand-gray mt-1">
                          Não é permitido cadastrar outro cliente com esta mesma placa. Veja o cliente vinculado:
                        </p>
                        <div className="mt-2 p-2.5 rounded bg-surface-container-lowest border border-surface-container-highest flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-main-gold/20 text-main-gold font-bold">
                                {duplicatePlateInfo.customer.code}
                              </span>
                              <span className="font-bold text-brand-white text-xs">
                                {duplicatePlateInfo.customer.name}
                              </span>
                            </div>
                            <p className="text-[11px] text-brand-gray mt-0.5">
                              Tel: {duplicatePlateInfo.customer.phone} • Veículo: {duplicatePlateInfo.brand} {duplicatePlateInfo.model} ({duplicatePlateInfo.color})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowModal(false);
                              setDuplicatePlateInfo(null);
                              navigate(`/clientes/${duplicatePlateInfo.customer.id}`);
                            }}
                            className="px-3 py-1.5 rounded bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-[11px] uppercase flex items-center gap-1 shrink-0"
                          >
                            <span className="material-symbols-outlined text-sm">open_in_new</span>
                            Ver Cliente
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">Telefone *</label>
                  <input
                    type="text"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">WhatsApp</label>
                  <input
                    type="text"
                    value={editWhatsapp}
                    onChange={(e) => setEditWhatsapp(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>

                {duplicatePlateInfo && (
                  <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/50 space-y-2 animate-fade-in">
                    <div className="flex items-start gap-2.5">
                      <span className="material-symbols-outlined text-red-400 text-lg shrink-0 mt-0.5">
                        warning
                      </span>
                      <div className="flex-1 text-xs">
                        <p className="font-bold text-red-400 uppercase tracking-wide">
                          Placa {duplicatePlateInfo.plate} já cadastrada no sistema!
                        </p>
                        <p className="text-brand-gray mt-1">
                          Não é permitido cadastrar outro cliente com esta mesma placa. Veja o cliente vinculado:
                        </p>
                        <div className="mt-2 p-2.5 rounded bg-surface-container-lowest border border-surface-container-highest flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-main-gold/20 text-main-gold font-bold">
                                {duplicatePlateInfo.customer.code}
                              </span>
                              <span className="font-bold text-brand-white text-xs">
                                {duplicatePlateInfo.customer.name}
                              </span>
                            </div>
                            <p className="text-[11px] text-brand-gray mt-0.5">
                              Tel: {duplicatePlateInfo.customer.phone} • Veículo: {duplicatePlateInfo.brand} {duplicatePlateInfo.model} ({duplicatePlateInfo.color})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowModal(false);
                              setDuplicatePlateInfo(null);
                              navigate(`/clientes/${duplicatePlateInfo.customer.id}`);
                            }}
                            className="px-3 py-1.5 rounded bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-[11px] uppercase flex items-center gap-1 shrink-0"
                          >
                            <span className="material-symbols-outlined text-sm">open_in_new</span>
                            Ver Cliente
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">CPF / CNPJ</label>
                  <input
                    type="text"
                    value={editDocument}
                    onChange={(e) => setEditDocument(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">E-mail</label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>

                {duplicatePlateInfo && (
                  <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/50 space-y-2 animate-fade-in">
                    <div className="flex items-start gap-2.5">
                      <span className="material-symbols-outlined text-red-400 text-lg shrink-0 mt-0.5">
                        warning
                      </span>
                      <div className="flex-1 text-xs">
                        <p className="font-bold text-red-400 uppercase tracking-wide">
                          Placa {duplicatePlateInfo.plate} já cadastrada no sistema!
                        </p>
                        <p className="text-brand-gray mt-1">
                          Não é permitido cadastrar outro cliente com esta mesma placa. Veja o cliente vinculado:
                        </p>
                        <div className="mt-2 p-2.5 rounded bg-surface-container-lowest border border-surface-container-highest flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-main-gold/20 text-main-gold font-bold">
                                {duplicatePlateInfo.customer.code}
                              </span>
                              <span className="font-bold text-brand-white text-xs">
                                {duplicatePlateInfo.customer.name}
                              </span>
                            </div>
                            <p className="text-[11px] text-brand-gray mt-0.5">
                              Tel: {duplicatePlateInfo.customer.phone} • Veículo: {duplicatePlateInfo.brand} {duplicatePlateInfo.model} ({duplicatePlateInfo.color})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowModal(false);
                              setDuplicatePlateInfo(null);
                              navigate(`/clientes/${duplicatePlateInfo.customer.id}`);
                            }}
                            className="px-3 py-1.5 rounded bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-[11px] uppercase flex items-center gap-1 shrink-0"
                          >
                            <span className="material-symbols-outlined text-sm">open_in_new</span>
                            Ver Cliente
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="text-outline font-semibold block mb-1">Endereço</label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                />
              </div>

              <div>
                <label className="text-outline font-semibold block mb-1">Observações Internas</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold resize-none"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="editPrivacy"
                  checked={editPrivacyConsent}
                  onChange={(e) => setEditPrivacyConsent(e.target.checked)}
                  className="rounded text-main-gold focus:ring-0"
                />
                <label htmlFor="editPrivacy" className="text-[11px] text-brand-gray cursor-pointer">
                  Consentimento LGPD Ativo (autoriza avisos via WhatsApp)
                </label>
              </div>

              <div className="pt-3 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditingCustomer(null)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white rounded text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase rounded shadow-gold-glow text-xs flex items-center gap-1.5"
                >
                  {savingEdit ? (
                    <>
                      <span className="material-symbols-outlined animate-spin text-sm">sync</span>
                      <span>Salvando...</span>
                    </>
                  ) : (
                    <span>Salvar Alterações</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Customer Confirmation Modal */}
      {deletingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-surface-container border border-red-500/50 rounded-xl max-w-md w-full overflow-hidden shadow-2xl animate-fade-in">
            <div className="p-4 border-b border-surface-container-highest flex items-center gap-3 bg-red-950/40">
              <span className="material-symbols-outlined text-red-400 text-2xl">warning</span>
              <div>
                <h3 className="font-headline font-bold text-brand-white text-base">
                  Confirmar Exclusão
                </h3>
                <p className="text-[11px] text-red-300">Ação permanente e irreversível</p>
              </div>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-brand-white leading-relaxed">
                Tem certeza de que deseja excluir o cliente{' '}
                <strong className="text-main-gold font-bold">{deletingCustomer.name}</strong> ({deletingCustomer.code})?
              </p>

              <div className="bg-surface-container-lowest p-3 rounded-lg border border-red-500/20 text-brand-gray space-y-1.5">
                <p className="text-red-400 font-semibold flex items-center gap-1">
                  <span className="material-symbols-outlined text-xs">info</span>
                  Itens vinculados que serão removidos:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-[11px]">
                  <li>
                    {deletingCustomer.vehicles && deletingCustomer.vehicles.length > 0
                      ? `${deletingCustomer.vehicles.length} veículo(s) cadastrado(s)`
                      : 'Veículos cadastrados'}
                  </li>
                  <li>Ordens de serviço e históricos vinculados</li>
                  <li>Pontos e histórico de fidelidade</li>
                  <li>Agendamentos e registros de mensagens</li>
                </ul>
              </div>

              <div className="pt-3 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeletingCustomer(null)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white rounded font-semibold text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                  className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white font-bold uppercase rounded shadow-lg text-xs flex items-center gap-1.5 transition"
                >
                  {isDeleting ? (
                    <>
                      <span className="material-symbols-outlined animate-spin text-sm">sync</span>
                      <span>Excluindo...</span>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-sm">delete_forever</span>
                      <span>Excluir Permanentemente</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
