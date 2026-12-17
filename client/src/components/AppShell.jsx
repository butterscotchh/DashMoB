import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  PlusCircle,
  LogOut,
  Menu,
  X,
  Building2
} from 'lucide-react';
import authService from '../services/auth';

const AppShell = ({
  pageTitle,
  branchName = 'KCP Jakarta Tempo Pavillion 2',
  user,
  headerAction,
  children
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleLogout = async () => {
    await authService.logout();
    navigate('/login');
  };

  const navItems = [
    { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/input', label: 'Input Data', icon: PlusCircle },
  ];

  const currentUser = user || authService.getCurrentUser();
  const initials = (currentUser?.full_name || 'Admin')
    .split(' ')
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  const renderSidebarContent = () => (
    <div className="flex flex-col">
      {/* Brand Header (Borderless Logo3 Only) */}
      <div className="h-16 px-5 pr-12 lg:pr-5 border-b border-slate-200 flex items-center shrink-0">
        {!logoFailed ? (
          <img
            src="/pic/logo3.png"
            alt="Logo BSI"
            referrerPolicy="no-referrer"
            onError={() => setLogoFailed(true)}
            className="h-8 w-auto object-contain shrink-0"
          />
        ) : (
          <Building2 className="w-6 h-6 text-teal-700 shrink-0" />
        )}
      </div>

      {/* Navigation Links */}
      <nav aria-label="Menu utama" className="px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className={`w-full min-h-[42px] px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-teal-50 text-teal-800 border border-teal-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Admin Tempo & Branch Info (Clickable to open /profile) */}
      <div className="px-3 pt-3 pb-4 border-t border-slate-200 space-y-2.5">
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className={`w-full px-3 py-2.5 rounded-lg border flex items-center gap-2.5 min-w-0 text-left transition-colors ${
            location.pathname === '/profile'
              ? 'bg-teal-50 border-teal-200'
              : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
          }`}
        >
          <div className="w-9 h-9 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
            {initials || 'A'}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {currentUser?.full_name || 'Admin'}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {currentUser?.position || 'Branch Manager'}
            </p>
          </div>
        </button>

        <div className="px-3.5 py-2.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
          <p className="text-xs font-semibold text-slate-800 truncate">{branchName}</p>
          <p className="text-xs text-slate-500 mt-0.5 truncate">Area Jakarta Saharjo</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar (Non-fixed natural flow so it never clips on short viewports) */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[82vw] bg-white max-h-[100dvh] h-full overflow-y-auto border-r border-slate-200 z-10 flex flex-col">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Tutup menu"
              className="absolute top-3 right-3 min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb Left · Primary Action + Logout Right */}
        <header className="h-14 lg:h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden min-w-[40px] min-h-[40px] -ml-1.5 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center text-sm min-w-0">
              <h1 className="font-semibold text-slate-900 truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {headerAction}
            <button
              type="button"
              onClick={handleLogout}
              className="h-9 sm:h-10 px-3 sm:px-3.5 rounded-lg text-xs sm:text-sm font-medium text-red-600 hover:text-red-700 hover:bg-red-50 border border-red-200/80 bg-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5 sm:py-6">
          {children}
        </main>

        {/* Minimal Footer */}
        <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 py-3.5 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-1.5">
          <span>© 2026 PT Bank Syariah Indonesia Tbk · {branchName}</span>
          <span>
            {new Date().toLocaleDateString('id-ID', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </span>
        </footer>
      </div>
    </div>
  );
};

export default AppShell;
