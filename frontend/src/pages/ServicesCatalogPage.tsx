import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { Service, ServiceCategory } from '../types';
import { formatCurrency } from '../utils/currency';
import { CurrencyInput } from '../components/CurrencyInput';

export const ServicesCatalogPage: React.FC = () => {
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  
  // Create / Edit modal state
  const [showModal, setShowModal] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [currentServiceId, setCurrentServiceId] = useState<string | null>(null);

  // Service form fields
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [defaultPrice, setDefaultPrice] = useState<number>(100);
  const [estimatedDurationMinutes, setEstimatedDurationMinutes] = useState<number>(60);
  const [loyaltyEligible, setLoyaltyEligible] = useState<boolean>(true);
  const [maxDiscountPercent, setMaxDiscountPercent] = useState<number>(15);

  // Category management
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [categoryDescription, setCategoryDescription] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);

  // Delete confirmation modal state
  const [serviceToDelete, setServiceToDelete] = useState<Service | null>(null);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchCatalog = async () => {
    try {
      setLoading(true);
      const [sData, catData] = await Promise.all([
        apiRequest<Service[]>('/services', { forceRefresh: true }),
        apiRequest<ServiceCategory[]>('/services/categories', { forceRefresh: true }),
      ]);
      setServices(sData);
      setCategories(catData);
      if (catData.length > 0 && !categoryId) setCategoryId(catData[0].id);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCatalog();
  }, []);

  const openCreateModal = () => {
    setIsEditing(false);
    setCurrentServiceId(null);
    setName('');
    setDescription('');
    setDefaultPrice(100);
    setEstimatedDurationMinutes(60);
    setLoyaltyEligible(true);
    setMaxDiscountPercent(15);
    if (categories.length > 0) setCategoryId(categories[0].id);
    setShowModal(true);
  };

  const openCategoryModal = (category?: ServiceCategory) => {
    setEditingCategoryId(category?.id || null);
    setCategoryName(category?.name || '');
    setCategoryDescription(category?.description || '');
    setShowCategoryModal(true);
  };

  const handleSaveCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      setActionLoading(true);
      const saved = await apiRequest<ServiceCategory>(editingCategoryId ? `/services/categories/${editingCategoryId}` : '/services/categories', {
        method: editingCategoryId ? 'PUT' : 'POST',
        body: JSON.stringify({ name: categoryName, description: categoryDescription }),
      });
      setShowCategoryModal(false);
      setFeedbackMsg({ type: 'success', text: editingCategoryId ? 'Categoria atualizada com sucesso!' : 'Categoria criada com sucesso!' });
      await fetchCatalog();
      if (!editingCategoryId) setCategoryId(saved.id);
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err) {
      setFeedbackMsg({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao salvar categoria.' });
    } finally { setActionLoading(false); }
  };

  const handleDeleteCategory = async (category: ServiceCategory) => {
    if (!window.confirm(`Excluir a categoria "${category.name}"?`)) return;
    try {
      setActionLoading(true);
      await apiRequest(`/services/categories/${category.id}`, { method: 'DELETE' });
      setFeedbackMsg({ type: 'success', text: 'Categoria excluída com sucesso!' });
      await fetchCatalog();
    } catch (err) {
      setFeedbackMsg({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao excluir categoria.' });
    } finally { setActionLoading(false); }
  };

  const openEditModal = (service: Service) => {
    setIsEditing(true);
    setCurrentServiceId(service.id);
    setName(service.name);
    setDescription(service.description || '');
    setCategoryId(service.categoryId);
    setDefaultPrice(service.defaultPrice);
    setEstimatedDurationMinutes(service.estimatedDurationMinutes);
    setLoyaltyEligible(service.loyaltyEligible);
    setMaxDiscountPercent(service.maxDiscountPercent);
    setShowModal(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryId) {
      setFeedbackMsg({ type: 'error', text: 'Cadastre e selecione uma categoria antes de criar o serviço.' });
      return;
    }
    try {
      setActionLoading(true);
      if (isEditing && currentServiceId) {
        await apiRequest(`/services/${currentServiceId}`, {
          method: 'PUT',
          body: JSON.stringify({
            name,
            description,
            categoryId,
            defaultPrice: Number(defaultPrice),
            estimatedDurationMinutes: Number(estimatedDurationMinutes),
            loyaltyEligible,
            maxDiscountPercent: Number(maxDiscountPercent),
          }),
        });
        setFeedbackMsg({ type: 'success', text: `Serviço "${name}" atualizado com sucesso!` });
      } else {
        await apiRequest('/services', {
          method: 'POST',
          body: JSON.stringify({
            name,
            description,
            categoryId,
            defaultPrice: Number(defaultPrice),
            estimatedDurationMinutes: Number(estimatedDurationMinutes),
            loyaltyEligible,
            maxDiscountPercent: Number(maxDiscountPercent),
          }),
        });
        setFeedbackMsg({ type: 'success', text: `Serviço "${name}" cadastrado com sucesso!` });
      }
      setShowModal(false);
      fetchCatalog();
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Erro ao salvar serviço');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteService = async () => {
    if (!serviceToDelete) return;
    try {
      setActionLoading(true);
      await apiRequest(`/services/${serviceToDelete.id}`, {
        method: 'DELETE',
      });
      setFeedbackMsg({
        type: 'success',
        text: `Serviço "${serviceToDelete.name}" foi excluído do catálogo.`,
      });
      setServiceToDelete(null);
      fetchCatalog();
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Erro ao excluir serviço');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
            Catálogo de Serviços
          </h1>
          <p className="text-xs md:text-sm text-brand-gray mt-0.5">
            Gerencie valores, descrições, tempos de atendimento e exclusão de serviços.
          </p>
        </div>

        <div className="flex gap-2 self-start sm:self-auto">
          <button onClick={() => openCategoryModal()} className="px-4 py-2 border border-main-gold text-main-gold hover:bg-main-gold/10 text-xs font-bold uppercase tracking-wider rounded-lg transition flex items-center gap-1.5">
            <span className="material-symbols-outlined text-base">category</span><span>Nova Categoria</span>
          </button>
          <button onClick={openCreateModal} className="px-4 py-2 bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold uppercase tracking-wider rounded-lg shadow-gold-glow transition flex items-center gap-1.5">
            <span className="material-symbols-outlined text-base">add</span><span>Novo Serviço</span>
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div
          className={`p-3.5 rounded-lg text-xs font-semibold flex items-center gap-2 border ${
            feedbackMsg.type === 'success'
              ? 'bg-emerald-950/60 text-color-success border-emerald-800/60'
              : 'bg-rose-950/60 text-color-error border-rose-800/60'
          }`}
        >
          <span className="material-symbols-outlined text-base">
            {feedbackMsg.type === 'success' ? 'check_circle' : 'error'}
          </span>
          <span>{feedbackMsg.text}</span>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center p-16 text-main-gold">
          <span className="material-symbols-outlined animate-spin text-3xl">sync</span>
        </div>
      ) : (
        /* Categories & Services Grid */
        <div className="space-y-8">
          {categories.length === 0 && (
            <div className="bg-graphite-black border border-main-gold/30 rounded-xl p-10 text-center">
              <span className="material-symbols-outlined text-4xl text-main-gold">category</span>
              <h2 className="text-brand-white font-bold mt-3">Nenhuma categoria cadastrada</h2>
              <p className="text-brand-gray text-sm mt-1">Crie a primeira categoria para poder cadastrar os serviços.</p>
              <button onClick={() => openCategoryModal()} className="mt-5 px-5 py-2.5 bg-main-gold text-deep-black font-bold rounded-lg">Criar primeira categoria</button>
            </div>
          )}
          {categories.map((cat) => {
            const catServices = services.filter((s) => s.categoryId === cat.id);

            return (
              <div key={cat.id} className="space-y-3">
                <div className="flex items-center gap-2 border-b border-surface-container-highest pb-2">
                  <span className="material-symbols-outlined text-main-gold text-xl">
                    verified_user
                  </span>
                  <h2 className="font-headline font-bold text-base text-brand-white">
                    {cat.name}
                  </h2>
                  <span className="text-xs text-outline ml-2 font-mono">
                    ({catServices.length} serviços)
                  </span>
                  <button onClick={() => openCategoryModal(cat)} className="ml-auto p-1 text-brand-gray hover:text-main-gold" title="Editar categoria"><span className="material-symbols-outlined text-base">edit</span></button>
                  {catServices.length === 0 && <button onClick={() => handleDeleteCategory(cat)} className="p-1 text-brand-gray hover:text-color-error" title="Excluir categoria"><span className="material-symbols-outlined text-base">delete</span></button>}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {catServices.map((service) => (
                    <div
                      key={service.id}
                      className="bg-graphite-black border border-surface-container-highest hover:border-main-gold/50 p-4 rounded-xl flex flex-col justify-between shadow-md transition group"
                    >
                      <div>
                        <div className="flex justify-between items-start">
                          <h3 className="font-semibold text-sm text-brand-white group-hover:text-main-gold transition">
                            {service.name}
                          </h3>
                          <span className="font-mono font-black text-sm text-main-gold bg-surface-container px-2 py-0.5 rounded border border-main-gold/30 shrink-0">
                            {formatCurrency(service.defaultPrice)}
                          </span>
                        </div>

                        <p className="text-xs text-brand-gray mt-2 line-clamp-2 leading-relaxed">
                          {service.description || 'Serviço técnico de estética automotiva.'}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-surface-container-highest flex items-center justify-between text-[11px]">
                        <div className="flex items-center gap-2 text-outline">
                          <span className="flex items-center gap-1">
                            <span className="material-symbols-outlined text-xs">timer</span>
                            <span>{service.estimatedDurationMinutes} min</span>
                          </span>

                          {service.loyaltyEligible && (
                            <span className="px-1.5 py-0.5 bg-amber-950/40 text-bright-gold text-[9px] font-bold rounded border border-main-gold/30">
                              ★ Fidelidade
                            </span>
                          )}
                        </div>

                        {/* Action buttons: Edit & Delete */}
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => openEditModal(service)}
                            className="p-1.5 text-brand-gray hover:text-main-gold hover:bg-surface-container rounded transition"
                            title="Editar valores e informações do serviço"
                          >
                            <span className="material-symbols-outlined text-sm">edit</span>
                          </button>
                          <button
                            onClick={() => setServiceToDelete(service)}
                            className="p-1.5 text-brand-gray hover:text-color-error hover:bg-surface-container rounded transition"
                            title="Excluir este serviço"
                          >
                            <span className="material-symbols-outlined text-sm">delete</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Category Modal */}
      {showCategoryModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-surface-container border border-main-gold/50 rounded-xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-surface-container-highest flex justify-between items-center bg-surface-container-high">
              <h3 className="font-headline font-bold text-brand-white flex items-center gap-2"><span className="material-symbols-outlined text-main-gold">category</span>{editingCategoryId ? 'Editar Categoria' : 'Cadastrar Categoria'}</h3>
              <button type="button" onClick={() => setShowCategoryModal(false)} className="text-brand-gray hover:text-brand-white"><span className="material-symbols-outlined">close</span></button>
            </div>
            <form onSubmit={handleSaveCategory} className="p-5 space-y-4">
              <label className="block text-xs text-outline font-semibold">Nome da categoria *<input autoFocus required minLength={2} maxLength={80} value={categoryName} onChange={(e) => setCategoryName(e.target.value)} placeholder="Ex: Lavagem, Polimento, Vitrificação" className="mt-1 w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2.5 text-brand-white focus:outline-none focus:border-main-gold" /></label>
              <label className="block text-xs text-outline font-semibold">Descrição<textarea rows={3} maxLength={300} value={categoryDescription} onChange={(e) => setCategoryDescription(e.target.value)} placeholder="Descrição opcional da categoria" className="mt-1 w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2.5 text-brand-white focus:outline-none focus:border-main-gold" /></label>
              <div className="pt-3 border-t border-surface-container-highest flex justify-end gap-2"><button type="button" onClick={() => setShowCategoryModal(false)} className="px-4 py-2 text-brand-white">Cancelar</button><button disabled={actionLoading} className="px-5 py-2 bg-main-gold text-deep-black font-bold rounded disabled:opacity-50">{actionLoading ? 'Salvando...' : 'Salvar categoria'}</button></div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Service Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-surface-container border border-main-gold/50 rounded-xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-surface-container-highest flex justify-between items-center bg-surface-container-high">
              <h3 className="font-headline font-bold text-brand-white text-base flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">
                  {isEditing ? 'edit_note' : 'add_circle'}
                </span>
                <span>{isEditing ? 'Editar Serviço' : 'Cadastrar Novo Serviço'}</span>
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveService} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="text-outline font-semibold block mb-1">Nome do Serviço *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Vitrificação de Faróis"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                />
              </div>

              <div>
                <label className="text-outline font-semibold block mb-1">Categoria *</label>
                <div className="flex gap-2">
                  <select required disabled={categories.length === 0} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="flex-1 bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold disabled:opacity-60">
                    {categories.length === 0 && <option className="bg-white text-black" value="">Cadastre uma categoria primeiro</option>}
                    {categories.map((c) => <option className="bg-white text-black" key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <button type="button" onClick={() => openCategoryModal()} className="px-3 border border-main-gold text-main-gold rounded hover:bg-main-gold/10" title="Cadastrar categoria"><span className="material-symbols-outlined text-base">add</span></button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">Valor Padrão (R$) *</label>
                  <CurrencyInput
                    required
                    value={defaultPrice}
                    onChange={setDefaultPrice}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white font-mono font-bold text-main-gold focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Duração (minutos)</label>
                  <input
                    type="number"
                    step="15"
                    value={estimatedDurationMinutes}
                    onChange={(e) => setEstimatedDurationMinutes(parseInt(e.target.value) || 60)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
              </div>

              <div>
                <label className="text-outline font-semibold block mb-1">Descrição do Serviço</label>
                <textarea
                  rows={2}
                  placeholder="Detalhes técnicos dos produtos utilizados..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded p-2 text-xs text-brand-white focus:outline-none focus:border-main-gold"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="loyaltyCheck"
                  checked={loyaltyEligible}
                  onChange={(e) => setLoyaltyEligible(e.target.checked)}
                  className="rounded text-main-gold"
                />
                <label htmlFor="loyaltyCheck" className="text-brand-gray text-[11px]">
                  Elegível para pontuação no Programa de Fidelidade (10/60d)
                </label>
              </div>

              <div className="pt-3 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white rounded"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase rounded shadow-gold-glow transition"
                >
                  {actionLoading ? 'Salvando...' : isEditing ? 'Salvar Alterações' : 'Criar Serviço'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {serviceToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-surface-container border border-color-error/40 rounded-xl max-w-sm w-full overflow-hidden shadow-2xl p-5 space-y-4">
            <div className="flex items-center gap-3 text-color-error">
              <div className="w-10 h-10 rounded-full bg-color-error/20 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-xl">delete_forever</span>
              </div>
              <div>
                <h3 className="font-bold text-sm text-brand-white">Excluir Serviço</h3>
                <p className="text-xs text-brand-gray">Esta ação removerá o serviço do catálogo.</p>
              </div>
            </div>

            <p className="text-xs text-brand-white bg-surface-container-high p-3 rounded border border-surface-container-highest">
              Tem certeza que deseja excluir o serviço{' '}
              <strong className="text-main-gold">"{serviceToDelete.name}"</strong> ({formatCurrency(serviceToDelete.defaultPrice)})?
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setServiceToDelete(null)}
                className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white text-xs font-semibold rounded"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteService}
                disabled={actionLoading}
                className="px-4 py-2 bg-color-error hover:bg-red-600 text-brand-white text-xs font-bold uppercase rounded shadow transition"
              >
                {actionLoading ? 'Excluindo...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
