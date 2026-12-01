import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { Permission, User } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatCurrency } from '../utils/currency';

type ManagedUser = User & { active: boolean; createdAt: string };
type Role = 'ADMIN' | 'ATENDENTE' | 'OPERADOR';

const permissionLabels: Record<Permission, string> = {
  DASHBOARD_VIEW: 'Visualizar painel', ORDERS_CREATE: 'Criar ordens de serviço',
  KANBAN_MANAGE: 'Gerenciar Kanban', CUSTOMERS_MANAGE: 'Clientes e veículos',
  SERVICES_MANAGE: 'Catálogo de serviços', APPOINTMENTS_MANAGE: 'Agendamentos',
  PLATES_USE: 'Leitura de placas', LOYALTY_MANAGE: 'Programa de fidelidade',
  REPORTS_VIEW: 'Relatórios e BI', TEAM_MANAGE: 'Usuários e permissões',
  FISCAL_MANAGE: 'Configurações fiscais',
  FINANCIAL_MANAGE: 'Despesas e receitas financeiras',
};

const defaultPermissions: Record<Role, Permission[]> = {
  ADMIN: Object.keys(permissionLabels) as Permission[],
  ATENDENTE: ['DASHBOARD_VIEW', 'ORDERS_CREATE', 'KANBAN_MANAGE', 'CUSTOMERS_MANAGE', 'APPOINTMENTS_MANAGE', 'PLATES_USE', 'LOYALTY_MANAGE'],
  OPERADOR: ['DASHBOARD_VIEW', 'KANBAN_MANAGE', 'PLATES_USE'],
};

const emptyForm = { name: '', username: '', email: '', phone: '', password: '', role: 'ATENDENTE' as Role, permissions: defaultPermissions.ATENDENTE, active: true };

export const TeamManagementPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [performance, setPerformance] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userToDelete, setUserToDelete] = useState<ManagedUser | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchData = async () => {
    try {
      setLoading(true);
      const [userData, performanceData] = await Promise.all([
        apiRequest<ManagedUser[]>('/team', { forceRefresh: true }),
        apiRequest<any[]>('/team/performance', { forceRefresh: true }),
      ]);
      setUsers(userData); setPerformance(performanceData);
    } catch (err) { setError(err instanceof Error ? err.message : 'Erro ao carregar equipe.'); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, []);

  const openNew = () => { setEditingId(null); setForm(emptyForm); setError(''); setSuccess(''); setShowForm(true); };
  const openEdit = (user: ManagedUser) => {
    setEditingId(user.id);
    setForm({ name: user.name, username: user.username, email: user.email, phone: user.phone || '', password: '', role: user.role as Role, permissions: user.permissions || [], active: user.active });
    setError(''); setSuccess(''); setShowForm(true);
  };
  const changeRole = (role: Role) => setForm((current) => ({ ...current, role, permissions: defaultPermissions[role] }));
  const togglePermission = (permission: Permission) => {
    if (form.role === 'ADMIN' || permission === 'TEAM_MANAGE' || permission === 'DASHBOARD_VIEW') return;
    setForm((current) => ({ ...current, permissions: current.permissions.includes(permission) ? current.permissions.filter((item) => item !== permission) : [...current.permissions, permission] }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setSuccess('');
    if (!editingId && form.password.length < 12) { setError('A senha inicial precisa ter pelo menos 12 caracteres.'); return; }
    try {
      setSaving(true);
      const body: any = { ...form };
      if (editingId && !body.password) delete body.password;
      await apiRequest(editingId ? `/team/${editingId}` : '/team', { method: editingId ? 'PUT' : 'POST', body: JSON.stringify(body) });
      setSuccess(editingId ? 'Usuário atualizado com sucesso.' : 'Usuário criado com sucesso.');
      setShowForm(false); await fetchData();
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
    finally { setSaving(false); }
  };

  const toggleActive = async (user: ManagedUser) => {
    try {
      await apiRequest(`/team/${user.id}`, { method: 'PUT', body: JSON.stringify({ active: !user.active }) });
      setSuccess(user.active ? 'Usuário desativado.' : 'Usuário reativado.'); await fetchData();
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível alterar o usuário.'); }
  };

  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    try {
      setDeleting(true);
      setError('');
      setSuccess('');
      await apiRequest(`/team/${userToDelete.id}`, { method: 'DELETE' });
      setSuccess(`Usuário "${userToDelete.name}" excluído com sucesso.`);
      setUserToDelete(null);
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir usuário.');
      setUserToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">Usuários, Funções e Equipe</h1>
          <p className="text-sm text-brand-gray mt-1">Cadastre acessos e determine exatamente o que cada pessoa pode fazer.</p>
        </div>
        <button onClick={openNew} className="px-4 py-2.5 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-black uppercase tracking-wider flex items-center gap-2">
          <span className="material-symbols-outlined">person_add</span>Novo usuário
        </button>
      </div>

      {error && <div className="p-3 rounded-lg border border-color-error/50 bg-color-error/10 text-color-error text-sm">{error}</div>}
      {success && <div className="p-3 rounded-lg border border-color-success/50 bg-color-success/10 text-color-success text-sm">{success}</div>}

      {showForm && (
        <form onSubmit={submit} className="bg-graphite-black border border-main-gold/40 rounded-xl p-5 space-y-5 shadow-gold-glow">
          <div className="flex justify-between items-center"><h2 className="font-bold text-brand-white">{editingId ? 'Editar usuário' : 'Cadastrar usuário'}</h2><button type="button" onClick={() => setShowForm(false)} className="text-brand-gray"><span className="material-symbols-outlined">close</span></button></div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="text-xs text-brand-gray">Nome completo<input required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full bg-deep-black border border-surface-container-highest rounded-lg p-3 text-brand-white" /></label>
            <label className="text-xs text-brand-gray">Nome de usuário<input required minLength={3} maxLength={40} pattern="[a-z0-9._-]+" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })} className="mt-1 w-full bg-deep-black border border-surface-container-highest rounded-lg p-3 text-brand-white" /></label>
            <label className="text-xs text-brand-gray">E-mail corporativo<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full bg-deep-black border border-surface-container-highest rounded-lg p-3 text-brand-white" /></label>
            <label className="text-xs text-brand-gray">Telefone<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full bg-deep-black border border-surface-container-highest rounded-lg p-3 text-brand-white" /></label>
            <div>
              <label className="text-xs text-brand-gray block mb-1">
                {editingId ? 'Nova senha (deixe vazia para manter)' : 'Senha inicial'}
              </label>
              <div className="relative flex items-center">
                <input
                  required={!editingId}
                  type={showPassword ? 'text' : 'password'}
                  minLength={12}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full bg-deep-black border border-surface-container-highest rounded-lg p-3 pr-10 text-brand-white focus:outline-none focus:border-main-gold font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  title={showPassword ? 'Ocultar senha' : 'Ver senha'}
                  className="absolute right-3 text-outline hover:text-main-gold transition"
                >
                  <span className="material-symbols-outlined text-lg">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>
          </div>
          <div>
            <p className="text-xs text-brand-gray mb-2">Perfil</p>
            <div className="grid grid-cols-3 gap-2">{(['ADMIN', 'ATENDENTE', 'OPERADOR'] as Role[]).map((role) => <button key={role} type="button" onClick={() => changeRole(role)} className={`p-3 rounded-lg border text-xs font-bold ${form.role === role ? 'bg-main-gold text-deep-black border-main-gold' : 'bg-deep-black text-brand-gray border-surface-container-highest'}`}>{role}</button>)}</div>
          </div>
          <div>
            <p className="text-xs text-brand-gray mb-2">Funções permitidas {form.role === 'ADMIN' && '(administrador possui acesso completo)'}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">{(Object.keys(permissionLabels) as Permission[]).map((permission) => <label key={permission} className={`flex items-center gap-2 p-3 rounded-lg border text-xs ${form.permissions.includes(permission) ? 'border-main-gold/50 bg-main-gold/10 text-brand-white' : 'border-surface-container-highest bg-deep-black text-brand-gray'}`}><input type="checkbox" checked={form.permissions.includes(permission)} disabled={form.role === 'ADMIN'} onChange={() => togglePermission(permission)} className="accent-main-gold" />{permissionLabels[permission]}</label>)}</div>
          </div>
          {editingId && <label className="flex items-center gap-2 text-sm text-brand-white"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="accent-main-gold" />Usuário ativo</label>}
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-lg border border-surface-container-highest text-brand-gray">Cancelar</button><button disabled={saving} className="px-5 py-2 rounded-lg bg-main-gold text-deep-black font-bold disabled:opacity-50">{saving ? 'Salvando...' : 'Salvar usuário'}</button></div>
        </form>
      )}

      {loading ? <div className="p-16 text-center text-main-gold"><span className="material-symbols-outlined animate-spin text-3xl">sync</span></div> : (
        <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden">
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-surface-container text-outline text-[10px] uppercase"><tr><th className="text-left p-4">Usuário</th><th className="text-left p-4">Perfil</th><th className="text-left p-4">Funções</th><th className="text-left p-4">Status</th><th className="text-right p-4">Ações</th></tr></thead><tbody>{users.map((user) => <tr key={user.id} className="border-t border-surface-container-highest"><td className="p-4"><div className="font-semibold text-brand-white">{user.name}</div><div className="text-xs text-outline">{user.email}</div></td><td className="p-4"><span className="px-2 py-1 rounded bg-main-gold/10 text-main-gold text-[10px] font-bold">{user.role}</span></td><td className="p-4 text-xs text-brand-gray">{user.role === 'ADMIN' ? 'Acesso completo' : `${user.permissions.length} funções`}</td><td className="p-4"><span className={user.active ? 'text-color-success' : 'text-color-error'}>● {user.active ? 'Ativo' : 'Inativo'}</span></td><td className="p-4"><div className="flex justify-end gap-2"><button onClick={() => openEdit(user)} className="p-2 text-main-gold hover:bg-surface-container rounded" title="Editar"><span className="material-symbols-outlined">edit</span></button><button onClick={() => toggleActive(user)} className="p-2 text-brand-gray hover:text-color-error hover:bg-surface-container rounded" title={user.active ? 'Desativar' : 'Reativar'}><span className="material-symbols-outlined">{user.active ? 'person_off' : 'person_check'}</span></button><button onClick={() => setUserToDelete(user)} disabled={user.id === currentUser?.id} className={`p-2 rounded transition ${user.id === currentUser?.id ? 'text-surface-container-highest opacity-30 cursor-not-allowed' : 'text-brand-gray hover:text-color-error hover:bg-surface-container'}`} title={user.id === currentUser?.id ? 'Você não pode excluir seu próprio usuário' : 'Excluir usuário'}><span className="material-symbols-outlined">delete</span></button></div></td></tr>)}</tbody></table></div>
        </div>
      )}

      {performance.length > 0 && <div><h2 className="font-bold text-brand-white mb-3">Produtividade</h2><div className="grid grid-cols-1 md:grid-cols-3 gap-3">{performance.map((member) => <div key={member.id} className="bg-graphite-black border border-surface-container-highest rounded-xl p-4"><div className="font-semibold text-brand-white">{member.name}</div><div className="text-[10px] text-main-gold">{member.role}</div><div className="grid grid-cols-2 gap-2 mt-3 text-xs"><div><span className="text-outline block">O.S. concluídas</span><strong className="text-brand-white text-lg">{member.ordersCompleted}</strong></div><div><span className="text-outline block">Comissão est.</span><strong className="text-color-success">{formatCurrency(member.estimatedCommission)}</strong></div></div></div>)}</div></div>}

      {/* Modal de Confirmação de Exclusão */}
      {userToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-surface-container border border-color-error/40 rounded-xl max-w-md w-full overflow-hidden shadow-2xl p-5 space-y-4">
            <div className="flex items-center gap-3 text-color-error">
              <div className="w-10 h-10 rounded-full bg-color-error/20 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-xl">delete_forever</span>
              </div>
              <div>
                <h3 className="font-bold text-sm text-brand-white">Excluir Usuário</h3>
                <p className="text-xs text-brand-gray">Esta ação removerá o usuário permanentemente.</p>
              </div>
            </div>

            <p className="text-xs text-brand-white bg-surface-container-high p-3 rounded border border-surface-container-highest">
              Tem certeza que deseja excluir o usuário <strong className="text-main-gold">"{userToDelete.name}"</strong> ({userToDelete.email})?
            </p>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setUserToDelete(null)}
                disabled={deleting}
                className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white text-xs font-semibold rounded"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                disabled={deleting}
                className="px-4 py-2 bg-color-error hover:bg-red-600 text-brand-white text-xs font-bold uppercase rounded shadow transition disabled:opacity-50 flex items-center gap-2"
              >
                {deleting ? (
                  <>
                    <span className="material-symbols-outlined text-sm animate-spin">sync</span>
                    Excluindo...
                  </>
                ) : (
                  'Confirmar Exclusão'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
