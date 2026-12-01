import React from 'react';
import logoImg from '../assets/logo.png';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  className?: string;
}

export const Logo: React.FC<LogoProps> = ({ size = 'md', showText = true, className = '' }) => {
  const iconSizes = {
    sm: 'w-8 h-8',
    md: 'w-10 h-10',
    lg: 'w-14 h-14',
    xl: 'w-20 h-20',
  };

  const titleSizes = {
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-2xl',
    xl: 'text-3xl',
  };

  const subSizes = {
    sm: 'text-[9px]',
    md: 'text-[10px]',
    lg: 'text-xs',
    xl: 'text-sm',
  };

  return (
    <div className={`flex items-center gap-3 select-none ${className}`}>
      {/* Official Primo Jato Logo Emblem */}
      <div className={`relative flex items-center justify-center ${iconSizes[size]} shrink-0 rounded-full bg-deep-black border border-main-gold/50 shadow-gold-glow overflow-hidden p-0.5`}>
        <img
          src={logoImg || '/logo.png'}
          alt="Primo Jato Logo"
          className="w-full h-full object-cover rounded-full"
        />
      </div>

      {/* Brand Typography */}
      {showText && (
        <div className="flex flex-col">
          <span className={`font-headline font-black tracking-wider text-brand-white leading-none ${titleSizes[size]}`}>
            PRIMO <span className="text-main-gold">JATO</span>
          </span>
          <span className={`font-sans uppercase tracking-[0.25em] text-brand-gray font-semibold leading-tight mt-0.5 ${subSizes[size]}`}>
            Estética Automotiva
          </span>
        </div>
      )}
    </div>
  );
};
