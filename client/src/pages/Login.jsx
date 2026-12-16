import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, User, AlertCircle, Building2, ArrowRight } from 'lucide-react';
import authService from '../services/auth';

const Login = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [fullName, setFullName] = useState('Admin Tempo Pavillion 2');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [needsSetup, setNeedsSetup] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [logoFailed, setLogoFailed] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        let active = true;
        const initAuth = async () => {
            const verifyRes = await authService.verifyToken();
            if (!active) return;
            if (verifyRes?.success) {
                navigate('/dashboard', { replace: true });
                return;
            }
            const setupRes = await authService.getSetupStatus();
            if (active && setupRes?.needsSetup) {
                setNeedsSetup(true);
                setUsername('admin');
            }
        };
        initAuth();
        return () => {
            active = false;
        };
    }, [navigate]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        if (needsSetup) {
            if (!username.trim() || !password.trim()) {
                setError('Username dan password admin wajib diisi');
                setLoading(false);
                return;
            }
            if (password.length < 6) {
                setError('Password minimal 6 karakter');
                setLoading(false);
                return;
            }
            if (password !== confirmPassword) {
                setError('Konfirmasi password tidak sesuai');
                setLoading(false);
                return;
            }

            try {
                const response = await authService.setupAdmin({
                    username: username.trim(),
                    full_name: fullName.trim() || 'Admin Tempo Pavillion 2',
                    password
                });

                if (response.success) {
                    navigate('/dashboard');
                } else {
                    setError(response.error || 'Gagal mengaktifkan akun admin');
                }
            } catch (err) {
                setError(err.response?.data?.error || err.message || 'Terjadi kesalahan. Silakan coba lagi.');
            } finally {
                setLoading(false);
            }
            return;
        }

        if (!username.trim() || !password.trim()) {
            setError('Username dan password harus diisi');
            setLoading(false);
            return;
        }

        try {
            const response = await authService.login(username, password);

            if (response.success) {
                navigate('/dashboard');
            } else {
                if (response.needsSetup) {
                    setNeedsSetup(true);
                }
                setError(response.error || 'Login gagal');
            }
        } catch (err) {
            const errorMsg =
                err.response?.data?.error ||
                err.message ||
                'Terjadi kesalahan. Silakan coba lagi.';
            setError(errorMsg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="h-[100dvh] w-full overflow-hidden grid grid-cols-1 lg:grid-cols-12 bg-white">
            {/* Left Brand Panel (Desktop) — BSI Logo with Bank-Style Frosted Blur Backdrop */}
            <aside className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 items-center justify-center p-12 overflow-hidden bg-gradient-to-br from-[#072622] via-[#0B3B35] to-[#0E544C] border-r border-teal-900/20">
                {/* Ambient banking light orbs */}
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

                {/* Frosted glass frame holding crisp white logo card */}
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

            {/* Right Auth Form Panel (Zero-Scroll Mobile & Desktop) */}
            <main className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center items-center h-full px-6 sm:px-10 lg:px-14 bg-white">
                <div className="w-full max-w-[380px]">
                    {/* Compact Mobile Logo Header (No Border) */}
                    <div className="lg:hidden flex items-center gap-3.5 mb-6 pb-5 border-b border-slate-200">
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

                    {/* Title */}
                    <div>
                        <h2 className="text-2xl sm:text-[26px] font-bold text-slate-900 tracking-tight">
                            {needsSetup ? 'Aktivasi Admin Cabang' : 'Masuk ke Dashboard'}
                        </h2>
                        <p className="text-sm text-slate-500 mt-1.5">
                            {needsSetup
                                ? 'Buat kredensial admin untuk mengaktifkan dashboard pertama kali.'
                                : 'Masukkan kredensial admin cabang Anda untuk melanjutkan.'}
                        </p>
                    </div>

                    {/* Error Banner */}
                    {error && (
                        <div
                            role="alert"
                            className="mt-4 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 flex items-start gap-2.5"
                        >
                            <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                            <p className="text-sm text-red-700 leading-snug">{error}</p>
                        </div>
                    )}

                    {/* Form */}
                    <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
                        {needsSetup && (
                            <div>
                                <label
                                    htmlFor="setup-fullname"
                                    className="block text-sm font-medium text-slate-700 mb-1"
                                >
                                    Nama Admin
                                </label>
                                <input
                                    id="setup-fullname"
                                    type="text"
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    className="block w-full h-10 px-3.5 text-base sm:text-sm text-slate-900 placeholder-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 transition-colors"
                                    placeholder="Nama lengkap admin"
                                    disabled={loading}
                                />
                            </div>
                        )}

                        <div>
                            <label
                                htmlFor="login-username"
                                className="block text-sm font-medium text-slate-700 mb-1"
                            >
                                Username
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                    <User className="h-4 w-4 text-slate-400" />
                                </div>
                                <input
                                    id="login-username"
                                    type="text"
                                    autoComplete="username"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    className="block w-full h-11 pl-10 pr-3.5 text-base sm:text-sm text-slate-900 placeholder-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 transition-colors"
                                    placeholder="Masukkan username"
                                    disabled={loading}
                                />
                            </div>
                        </div>

                        <div>
                            <label
                                htmlFor="login-password"
                                className="block text-sm font-medium text-slate-700 mb-1"
                            >
                                Password
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                    <Lock className="h-4 w-4 text-slate-400" />
                                </div>
                                <input
                                    id="login-password"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="block w-full h-11 pl-10 pr-12 text-base sm:text-sm text-slate-900 placeholder-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 transition-colors"
                                    placeholder={needsSetup ? 'Minimal 6 karakter' : 'Masukkan password'}
                                    disabled={loading}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                                    className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-slate-400 hover:text-slate-700 focus-visible:outline-none focus-visible:text-teal-700"
                                >
                                    {showPassword ? (
                                        <EyeOff className="h-4 w-4" />
                                    ) : (
                                        <Eye className="h-4 w-4" />
                                    )}
                                </button>
                            </div>
                        </div>

                        {needsSetup && (
                            <div>
                                <label
                                    htmlFor="setup-confirm-password"
                                    className="block text-sm font-medium text-slate-700 mb-1"
                                >
                                    Konfirmasi Password
                                </label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                        <Lock className="h-4 w-4 text-slate-400" />
                                    </div>
                                    <input
                                        id="setup-confirm-password"
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="new-password"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        className="block w-full h-11 pl-10 pr-3.5 text-base sm:text-sm text-slate-900 placeholder-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 transition-colors"
                                        placeholder="Ulangi password"
                                        disabled={loading}
                                    />
                                </div>
                            </div>
                        )}

                        <div className="pt-1">
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full h-11 px-4 rounded-lg font-semibold text-sm text-white bg-teal-700 hover:bg-teal-800 active:bg-teal-900 disabled:bg-teal-400 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2"
                            >
                                {loading ? (
                                    <>
                                        <svg
                                            className="animate-spin h-4 w-4 text-white"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                        >
                                            <circle
                                                className="opacity-25"
                                                cx="12"
                                                cy="12"
                                                r="10"
                                                stroke="currentColor"
                                                strokeWidth="4"
                                            />
                                            <path
                                                className="opacity-75"
                                                fill="currentColor"
                                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                            />
                                        </svg>
                                        <span>Memproses...</span>
                                    </>
                                ) : (
                                    <>
                                        <span>{needsSetup ? 'Aktifkan & Masuk' : 'Login'}</span>
                                        <ArrowRight className="w-4 h-4" />
                                    </>
                                )}
                            </button>
                        </div>
                    </form>

                    {/* Compact Footer */}
                    <footer className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate">© 2026 PT Bank Syariah Indonesia Tbk</span>
                        <span className="shrink-0">Khusus Petugas</span>
                    </footer>
                </div>
            </main>
        </div>
    );
};

export default Login;