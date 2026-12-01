import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { apiRequest } from '../services/api';

export const ForgotPasswordPage: React.FC = () => {
  const [identifier, setIdentifier] = useState('');
  const [message, setMessage] = useState('');
  const [debugUrl, setDebugUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setMessage(''); setDebugUrl(''); setLoading(true);
    try {
      const result = await apiRequest<{ message: string; debugResetUrl?: string }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ identifier }) });
      setMessage(result.message); setDebugUrl(result.debugResetUrl || '');
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível solicitar a recuperação.'); }
    finally { setLoading(false); }
  };
  return <div className="min-h-screen bg-deep-black flex items-center justify-center p-4">
    <div className="max-w-md w-full bg-graphite-black border border-dark-gold/50 rounded-2xl p-8 shadow-2xl space-y-6">
      <div className="flex flex-col items-center text-center gap-3"><Logo size="xl" showText /><div><h1 className="text-xl font-black text-brand-white">Recuperar acesso</h1><p className="text-xs text-brand-gray mt-1">Informe seu usuário ou e-mail corporativo.</p></div></div>
      {error && <div className="p-3 rounded border border-color-error/50 bg-color-error/10 text-color-error text-sm">{error}</div>}
      {message && <div className="p-3 rounded border border-color-success/50 bg-color-success/10 text-color-success text-sm">{message}</div>}
      {debugUrl && <a href={debugUrl} className="block p-3 rounded border border-main-gold/50 text-main-gold text-sm break-all">Abrir link de teste local</a>}
      <form onSubmit={submit} className="space-y-4"><label className="text-xs text-outline font-semibold uppercase">Usuário ou e-mail<input autoFocus required value={identifier} onChange={(e) => setIdentifier(e.target.value)} className="mt-2 w-full bg-deep-black border border-surface-container-highest rounded-lg p-3 text-brand-white normal-case" /></label><button disabled={loading} className="w-full py-3 bg-main-gold text-deep-black font-black rounded-lg disabled:opacity-50">{loading ? 'Enviando...' : 'Enviar instruções'}</button></form>
      <Link to="/login" className="block text-center text-sm text-main-gold">Voltar ao login</Link>
    </div>
  </div>;
};
