import React, { useState } from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { PlateScannerModal } from './PlateScannerModal';

export const Layout: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  return (
    <div className="flex h-screen bg-deep-black text-on-surface overflow-hidden">
      {/* Desktop Sidebar */}
      <div className="hidden md:flex">
        <Sidebar />
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-4/5 max-w-xs bg-graphite-black h-full">
            <Sidebar isOpen={true} onClose={() => setMobileMenuOpen(false)} />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenPlateScanner={() => setScannerOpen(true)}
        />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 pb-20 md:pb-6">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-graphite-black/95 backdrop-blur border-t border-surface-container-highest flex items-center justify-around z-20 px-2">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center flex-1 py-1 ${
                isActive ? 'text-main-gold font-bold' : 'text-brand-gray'
              }`
            }
          >
            <span className="material-symbols-outlined text-xl">dashboard</span>
            <span className="text-[10px] mt-0.5">Início</span>
          </NavLink>

          <NavLink
            to="/kanban"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center flex-1 py-1 ${
                isActive ? 'text-main-gold font-bold' : 'text-brand-gray'
              }`
            }
          >
            <span className="material-symbols-outlined text-xl">view_kanban</span>
            <span className="text-[10px] mt-0.5">Fila</span>
          </NavLink>

          {/* Central Action: New Order */}
          <NavLink
            to="/nova-os"
            className="flex flex-col items-center justify-center -mt-5 bg-main-gold text-deep-black w-12 h-12 rounded-full shadow-gold-glow-lg border-2 border-deep-black"
          >
            <span className="material-symbols-outlined text-2xl font-bold">add</span>
          </NavLink>

          <NavLink
            to="/clientes"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center flex-1 py-1 ${
                isActive ? 'text-main-gold font-bold' : 'text-brand-gray'
              }`
            }
          >
            <span className="material-symbols-outlined text-xl">groups</span>
            <span className="text-[10px] mt-0.5">Clientes</span>
          </NavLink>

          <button
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center flex-1 py-1 text-brand-gray"
          >
            <span className="material-symbols-outlined text-xl">menu</span>
            <span className="text-[10px] mt-0.5">Mais</span>
          </button>
        </div>
      </div>

      {/* Global ANPR Scanner Modal */}
      {scannerOpen && (
        <PlateScannerModal isOpen={scannerOpen} onClose={() => setScannerOpen(false)} />
      )}
    </div>
  );
};
