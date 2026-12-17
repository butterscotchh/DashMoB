import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  Eye,
  EyeOff,
  Lock,
  User,
  UserPlus,
  Briefcase,
  LogIn,
} from 'lucide-react';
import authService from '../services/auth';

const Login = () => {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [position, setPosition] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [logoFailed, setLogoFailed] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const initAuth = async () => {
      try {
        const verifyRes = await authService.verifyToken();
        if (!active) return;
        if (verifyRes?.success) {
          navigate('/dashboard', { replace: true });
          return;
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    };
    initAuth();
    return () => {
      active = false;
    };
  }, [navigate]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (mode === 'login') {
      if (!username.trim() || !password) {
        setError('Username dan password wajib diisi.');
        return;
      }
    } else {
      if (!fullName.trim()) {
        setError('Nama lengkap wajib diisi.');
        return;
      }
      if (!username.trim()) {
        setError('Username wajib diisi.');
        return;
      }
      if (password.length < 6) {
        setError('Password minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi password tidak sama.');
        return;
      }
    }

    setLoading(true);
    try {
      const response =
        mode === 'login'
          ? await authService.login(username, password)
          : await authService.registerStaff({
              full_name: fullName,
              username,
              position: position || 'Staff Cabang',
              password,
            });

      if (response?.success) {
        navigate('/dashboard', { replace: true });
      } else {
        setError(response?.error || 'Gagal memproses autentikasi.');
      }
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Left Brand Panel (Desktop) — Enlarged BSI Logo + Bank Frosted Blur Frame */}
      <aside className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 items-center justify-center p-12 overflow-hidden bg-gradient-to-br from-[#072622] via-[#0B3B35] to-[#0E544C] border-r border-teal-900/20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-teal-400/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -right-20 w-[28rem] h-[28rem] rounded-full bg-amber-300/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.08)_0%,transparent_70%)]"
        />

        <div className="relative z-10 p-4 xl:p-5 rounded-3xl bg-white/85 backdrop-blur-2xl shadow-2xl ring-1 ring-white/40 flex items-center justify-center">
          {!logoFailed ? (
            <img
              src="/pic/logo2.png"
              alt="Logo Bank Syariah Indonesia"
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="w-80 h-80 xl:w-[25rem] xl:h-[25rem] object-contain select-none"
            />
          ) : (
            <Building2 className="w-32 h-32 text-teal-700" />
          )}
        </div>
      </aside>

      {/* Right Auth Form Panel */}
      <main className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center items-center py-8 px-6 sm:px-10 lg:px-14 bg-white overflow-y-auto">
        <div className="w-full max-w-[400px]">
          {/* Compact Mobile Logo Header */}
          <div className="lg:hidden flex items-center gap-3.5 mb-5 pb-4 border-b border-slate-200">
            {!logoFailed ? (
              <img
                src="/pic/logo2.png"
                alt="Logo Bank Syariah Indonesia"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="h-14 w-auto object-contain shrink-0"
              />
            ) : (
              <Building2 className="w-10 h-10 text-teal-700 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">
                KCP Jakarta Tempo Pavillion 2
              </p>
              <p className="text-xs text-slate-500 truncate">
                Area Jakarta Saharjo
              </p>
            </div>
          </div>

          {/* Mode Tabs (Login or Register Staff Only) */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200 mb-5">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-white text-teal-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-white text-teal-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftar Staff
            </button>
          </div>

          {/* Title */}
          <div>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              {mode === 'login' ? 'Masuk ke Dashboard' : 'Registrasi Akun Staff'}
            </h2>
            <p className="text-sm text-slate-500 mt-1 leading-relaxed">
              {mode === 'login'
                ? 'Masukkan username dan password akun KCP Jakarta Tempo Pavillion 2.'
                : 'Buat akun Staff untuk mengakses dashboard dan input laporan cabang.'}
            </p>
          </div>

          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              className="mt-4 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 flex items-start gap-2.5"
            >
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              <p className="text-xs sm:text-sm text-red-700 leading-snug">{error}</p>
            </div>
          )}

          {/* Username + Password Form */}
          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            {mode === 'register' && (
              <>
                <div>
                  <label
                    htmlFor="fullName"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Nama Lengkap
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="fullName"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Contoh: Ahmad Fauzi"
                      className="w-full h-11 pl-10 pr-3.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="position"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Jabatan
                  </label>
                  <div className="relative">
                    <Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="position"
                      type="text"
                      value={position}
                      onChange={(e) => setPosition(e.target.value)}
                      placeholder="Staff Operasional / BO"
                      className="w-full h-11 pl-10 pr-3.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="username"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Contoh: ahmad.fauzi"
                  className="w-full h-11 pl-10 pr-3.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full h-11 pl-10 pr-11 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label
                  htmlFor="confirmPassword"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Konfirmasi Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password"
                    className="w-full h-11 pl-10 pr-3.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    required
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || checkingSession}
              className="w-full h-11 px-4 mt-1 rounded-xl font-semibold text-sm text-white bg-teal-700 hover:bg-teal-800 shadow-sm disabled:opacity-60 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
            >
              {loading || checkingSession ? (
                <span>{checkingSession ? 'Memeriksa sesi...' : 'Memproses...'}</span>
              ) : mode === 'login' ? (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>Masuk</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>Daftar sebagai Staff</span>
                </>
              )}
            </button>
          </form>

          {/* Compact Footer */}
          <footer className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-500">
            <span>© 2026 PT Bank Syariah Indonesia Tbk</span>
          </footer>
        </div>
      </main>
    </div>
  );
};

export default Login;