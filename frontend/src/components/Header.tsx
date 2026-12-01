import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface HeaderProps {
  onOpenMobileMenu?: () => void;
  onOpenPlateScanner?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenMobileMenu, onOpenPlateScanner }) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [time, setTime] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTime(
        now.toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="h-16 bg-graphite-black/90 backdrop-blur border-b border-surface-container-highest px-4 md:px-6 flex items-center justify-between sticky top-0 z-20">
      {/* Left section: mobile hamburger & live status */}
      <div className="flex items-center gap-3 md:gap-5">
        <button
          onClick={onOpenMobileMenu}
          className="md:hidden p-2 text-brand-gray hover:text-brand-white rounded hover:bg-surface-container"
        >
          <span className="material-symbols-outlined">menu</span>
        </button>

        {/* Live operational badge */}
        <div className="flex items-center gap-2 px-3 py-1 bg-surface-container-high border border-main-gold/30 rounded-full">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-color-success opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-color-success"></span>
          </span>
          <span className="text-xs font-semibold text-brand-white">Oficina em Operação</span>
          <span className="text-xs text-main-gold font-bold ml-1 hidden sm:inline">• 6 Boxes Ativos</span>
        </div>
      </div>

      {/* Right section: live clock & quick action buttons */}
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/minha-conta')} className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-surface-container border border-surface-container-highest rounded text-xs text-brand-white" title="Minha conta">
          <span className="material-symbols-outlined text-base text-main-gold">account_circle</span><span>{user?.name}</span>
        </button>
        <button onClick={() => { logout(); navigate('/login'); }} className="p-2 text-brand-gray hover:text-color-error" title="Sair"><span className="material-symbols-outlined text-base">logout</span></button>
        <div className="hidden lg:flex items-center gap-1.5 text-xs text-brand-gray font-mono bg-surface-container px-3 py-1.5 rounded border border-surface-container-highest">
          <span className="material-symbols-outlined text-sm text-main-gold">schedule</span>
          <span>{time}</span>
        </div>

        {/* Quick action: Camera / ANPR */}
        <button
          onClick={onOpenPlateScanner ? onOpenPlateScanner : () => navigate('/placas')}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-container hover:bg-surface-container-high border border-dark-gold/60 text-brand-white hover:text-main-gold text-xs font-semibold rounded transition"
          title="Reconhecimento de Placas ANPR"
        >
          <span className="material-symbols-outlined text-base text-main-gold">camera_alt</span>
          <span className="hidden sm:inline">Ler Placa</span>
        </button>

        {/* Primary action: New Service Order */}
        <button
          onClick={() => navigate('/nova-os')}
          className="flex items-center gap-1.5 px-3.5 py-1.5 bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold uppercase tracking-wider rounded transition shadow-gold-glow"
        >
          <span className="material-symbols-outlined text-base">add</span>
          <span>Nova O.S.</span>
        </button>
      </div>
    </header>
  );
};
