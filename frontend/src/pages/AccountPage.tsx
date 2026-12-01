import React, { useState } from 'react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { User } from '../types';

export const AccountPage: React.FC = () => {
  const { user, updateSession } = useAuth();
  const [form, setForm] = useState({ name: user?.name || '', username: user?.username || '', email: user?.email || '', phone: user?.phone || '', currentPassword: '', newPassword: '', confirmation: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  if (!user) return null;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setSuccess('');
    if (form.newPassword && form.newPassword.length < 12) { setError('A nova senha precisa ter pelo menos 12 caracteres.'); return; }
    if (form.newPassword !== form.confirmation) { setError('A confirmação da nova senha não coincide.'); return; }
    const sensitive = form.username !== user.username || form.email !== user.email || !!form.newPassword;
    if (sensitive && !form.currentPassword) { setError('Informe sua senha atual para alterar usuário, e-mail ou senha.'); return; }
    setSaving(true);
    try {
      const result = await apiRequest<{ token: string; user: User }>('/auth/me', { method: 'PATCH', body: JSON.stringify({ name: form.name, username: form.username, email: form.email, phone: form.phone, currentPassword: form.currentPassword || undefined, newPassword: form.newPassword || undefined }) });
      updateSession(result.token, result.user); setForm((current) => ({ ...current, currentPassword: '', newPassword: '', confirmation: '' })); setSuccess('Dados de acesso atualizados com segurança.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível atualizar o perfil.'); }
    finally { setSaving(false); }
  };
  return <div className="max-w-3xl mx-auto space-y-6"><div><h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">Minha conta</h1><p className="text-sm text-brand-gray mt-1">Altere seu nome, usuário, e-mail e senha.</p></div>
    {error && <div className="p-3 rounded-lg border border-color-error/50 bg-color-error/10 text-color-error text-sm">{error}</div>}
    {success && <div className="p-3 rounded-lg border border-color-success/50 bg-color-success/10 text-color-success text-sm">{success}</div>}
    <form onSubmit={submit} className="bg-graphite-black border border-surface-container-highest rounded-xl p-5 space-y-5"><div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <label className="text-xs text-brand-gray">Nome completo<input required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full bg-deep-black border border-surface-container-highest rounded-lg p-3 text-brand-white" /></label>
      <label className="text-xs text-brand-gray">Nome de usuário<input required minLength={3} pattern="[a-z0-9._-]+" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })} className="mt-1 w-full bg-deep-black border border-surface-container-highest rounded-lg p-3 text-brand-white" /></label>
      <label className="text-xs text-brand-gray">E-mail<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full bg-deep-black border border-surface-container-highest rounded-lg p-3 text-brand-white" /></label>
      <label className="text-xs text-brand-gray">Telefone<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full bg-deep-black border border-surface-container-highest rounded-lg p-3 text-brand-white" /></label>
    </div><div className="border-t border-surface-container-highest pt-5"><div className="flex items-center justify-between mb-3"><h2 className="font-bold text-brand-white">Segurança</h2><button type="button" onClick={() => setShowPassword(!showPassword)} className="text-xs text-main-gold hover:underline flex items-center gap-1"><span className="material-symbols-outlined text-sm">{showPassword ? 'visibility_off' : 'visibility'}</span>{showPassword ? 'Ocultar senhas' : 'Ver senhas'}</button></div><div className="grid grid-cols-1 md:grid-cols-3 gap-4"><div><label className="text-xs text-brand-gray block mb-1">Senha atual</label><input type={showPassword ? 'text' : 'password'} value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} className="w-full bg-deep-black border border-surface-container-highest rounded-lg p-3 text-brand-white font-mono focus:outline-none focus:border-main-gold" /></div><div><label className="text-xs text-brand-gray block mb-1">Nova senha</label><input type={showPassword ? 'text' : 'password'} minLength={12} value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} className="w-full bg-deep-black border border-surface-container-highest rounded-lg p-3 text-brand-white font-mono focus:outline-none focus:border-main-gold" /></div><div><label className="text-xs text-brand-gray block mb-1">Confirmar senha</label><input type={showPassword ? 'text' : 'password'} minLength={12} value={form.confirmation} onChange={(e) => setForm({ ...form, confirmation: e.target.value })} className="w-full bg-deep-black border border-surface-container-highest rounded-lg p-3 text-brand-white font-mono focus:outline-none focus:border-main-gold" /></div></div><p className="text-xs text-outline mt-2">A senha atual é obrigatória para alterar usuário, e-mail ou senha.</p></div>
    <div className="flex justify-end"><button disabled={saving} className="px-5 py-2.5 rounded-lg bg-main-gold text-deep-black font-bold disabled:opacity-50">{saving ? 'Salvando...' : 'Salvar alterações'}</button></div></form>
  </div>;
};
