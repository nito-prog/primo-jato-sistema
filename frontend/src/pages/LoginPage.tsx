import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { Logo } from '../components/Logo';
import { Link } from 'react-router-dom';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      setErrorMsg(null);
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      login(data.token, data.user);
      navigate('/');
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao realizar login');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-deep-black flex items-center justify-center p-4 relative overflow-hidden">
      {/* Ambient background glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-main-gold/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-md w-full bg-graphite-black border border-dark-gold/50 rounded-2xl p-8 shadow-2xl relative z-10 space-y-6">
        {/* Logo & Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <Logo size="xl" showText={true} />
          <p className="text-xs text-brand-gray">
            Acesso Restrito • Sistema de Gestão de Estética Automotiva
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 bg-color-error/20 border border-color-error/50 rounded-lg text-xs text-color-error flex items-center gap-2">
            <span className="material-symbols-outlined text-base">error</span>
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="text-outline font-semibold uppercase tracking-wider block mb-1.5">
              Usuário ou e-mail
            </label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-2.5 text-outline text-lg">
                mail
              </span>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="usuario ou email@empresa.com.br"
                className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg pl-10 pr-3.5 py-2.5 text-brand-white focus:outline-none focus:border-main-gold font-sans"
              />
            </div>
          </div>

          <div className="text-right -mt-2">
            <Link to="/forgot-password" className="text-main-gold hover:text-bright-gold text-xs font-semibold">Esqueci minha senha</Link>
          </div>

          <div>
            <label className="text-outline font-semibold uppercase tracking-wider block mb-1.5">
              Senha de Acesso
            </label>
            <div className="relative flex items-center">
              <span className="material-symbols-outlined absolute left-3 top-2.5 text-outline text-lg pointer-events-none">
                lock
              </span>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg pl-10 pr-10 py-2.5 text-brand-white focus:outline-none focus:border-main-gold font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                title={showPassword ? 'Ocultar senha' : 'Ver senha'}
                className="absolute right-3 top-2.5 text-outline hover:text-main-gold transition flex items-center justify-center p-0.5 focus:outline-none"
              >
                <span className="material-symbols-outlined text-lg">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-main-gold hover:bg-bright-gold disabled:opacity-50 text-deep-black font-headline font-black text-xs uppercase tracking-wider rounded-lg shadow-gold-glow transition flex items-center justify-center gap-2 mt-2"
          >
            <span className="material-symbols-outlined text-base">login</span>
            <span>{loading ? 'Autenticando...' : 'Acessar Sistema'}</span>
          </button>
        </form>

      </div>
    </div>
  );
};
