import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { apiRequest } from '../services/api';

export const ResetPasswordPage: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError('');
    if (password.length < 12) { setError('A senha precisa ter pelo menos 12 caracteres.'); return; }
    if (password !== confirmation) { setError('As senhas não coincidem.'); return; }
    setLoading(true);
    try { const result = await apiRequest<{ message: string }>('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) }); setMessage(result.message); setPassword(''); setConfirmation(''); }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível redefinir a senha.'); }
    finally { setLoading(false); }
  };
  return <div className="min-h-screen bg-deep-black flex items-center justify-center p-4"><div className="max-w-md w-full bg-graphite-black border border-dark-gold/50 rounded-2xl p-8 shadow-2xl space-y-6">
    <div className="flex flex-col items-center text-center gap-3"><Logo size="xl" showText /><div><h1 className="text-xl font-black text-brand-white">Criar nova senha</h1><p className="text-xs text-brand-gray mt-1">Use pelo menos 12 caracteres.</p></div></div>
    {!token && <div className="p-3 rounded border border-color-error/50 text-color-error text-sm">Link de recuperação inválido.</div>}
    {error && <div className="p-3 rounded border border-color-error/50 bg-color-error/10 text-color-error text-sm">{error}</div>}
    {message && <div className="p-3 rounded border border-color-success/50 bg-color-success/10 text-color-success text-sm">{message}</div>}
    {!message && token && (
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-xs text-outline mb-1">Nova senha</label>
          <div className="relative flex items-center">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={12}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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

        <div>
          <label className="block text-xs text-outline mb-1">Confirmar nova senha</label>
          <div className="relative flex items-center">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={12}
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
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

        <button disabled={loading} className="w-full py-3 bg-main-gold text-deep-black font-black rounded-lg disabled:opacity-50">
          {loading ? 'Salvando...' : 'Redefinir senha'}
        </button>
      </form>
    )}
    <Link to="/login" className="block text-center text-sm text-main-gold">Voltar ao login</Link>
  </div></div>;
};
