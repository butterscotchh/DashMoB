import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import authService from '../services/auth';
import AppShell from '../components/AppShell';
import {
  User,
  Key,
  Edit,
  Save,
  X,
  Shield,
  Eye,
  EyeOff,
  Clock,
  Monitor,
  Smartphone,
  AlertCircle,
  Briefcase,
  Hash
} from 'lucide-react';

const Profile = () => {
  const [user, setUser] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formData, setFormData] = useState({
    full_name: '',
    username: '',
    current_password: '',
    new_password: '',
    confirm_password: ''
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [stats, setStats] = useState({
    todayLogins: 0,
    totalActivities: 0
  });
  const navigate = useNavigate();

  useEffect(() => {
    const loadUserData = async () => {
      try {
        const authStatus = await authService.checkAuthStatus();
        if (!authStatus.authenticated) {
          navigate('/login');
          return;
        }

        const userData = authStatus.user || authService.getCurrentUser();
        setUser(userData);

        setFormData({
          full_name: userData?.full_name || '',
          username: userData?.username || '',
          current_password: '',
          new_password: '',
          confirm_password: ''
        });

        await loadActivityLogs(userData);
      } catch (err) {
        console.error('Failed to load profile:', err);
        setError('Gagal memuat profil');
      } finally {
        setLoading(false);
      }
    };

    loadUserData();
  }, [navigate]);

  const calculateStats = (logs) => {
    const today = new Date().toISOString().split('T')[0];
    const todayLogins = logs.filter((log) => {
      const logDate = new Date(log.timestamp).toISOString().split('T')[0];
      return log.action === 'login' && logDate === today;
    }).length;

    setStats({
      todayLogins,
      totalActivities: logs.length
    });
  };

  const loadActivityLogs = async (currentUser = user) => {
    try {
      setLoadingLogs(true);
      const response = await authService.getRecentActivityLogs(20, 1);

      if (response.success) {
        const formattedLogs = response.data.map((log) => ({
          id: log.id,
          user_name: log.user_name,
          username: log.username,
          action: log.action,
          timestamp: log.created_at,
          device: log.device_type || 'Unknown Device'
        }));

        setActivityLogs(formattedLogs);
        calculateStats(formattedLogs);
      } else {
        const fallbackLogs = [
          {
            id: 1,
            user_name: currentUser?.full_name || 'Admin User',
            username: currentUser?.username || 'admin',
            action: 'login',
            timestamp: new Date().toISOString(),
            device: 'Desktop'
          }
        ];
        setActivityLogs(fallbackLogs);
        calculateStats(fallbackLogs);
      }
    } catch (err) {
      console.error('Failed to load activity logs:', err);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) setError('');
  };

  const validateForm = () => {
    if (!formData.username.trim()) {
      setError('Username tidak boleh kosong');
      return false;
    }

    if (formData.new_password || formData.confirm_password) {
      if (!formData.current_password) {
        setError('Masukkan password saat ini untuk mengubah password');
        return false;
      }
      if (formData.new_password.length < 6) {
        setError('Password baru minimal 6 karakter');
        return false;
      }
      if (formData.new_password !== formData.confirm_password) {
        setError('Password baru dan konfirmasi password tidak sama');
        return false;
      }
    }
    return true;
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    try {
      const payload = {
        full_name: formData.full_name,
        username: formData.username
      };

      const profileResponse = await authService.updateProfile(payload);

      if (!profileResponse.success) {
        setError(profileResponse.error || 'Gagal menyimpan perubahan');
        return;
      }

      if (formData.new_password) {
        const passwordResponse = await authService.changePassword({
          current_password: formData.current_password,
          new_password: formData.new_password
        });

        if (!passwordResponse.success) {
          setError(passwordResponse.error || 'Profil diperbarui, tetapi gagal mengubah password');
          return;
        }
      }

      if (profileResponse.user) {
        setUser(profileResponse.user);
      } else {
        const refreshedUser = await authService.fetchUserProfile();
        if (refreshedUser) setUser(refreshedUser);
      }

      setSuccess('Profil berhasil diperbarui.');
      setEditing(false);

      setFormData((prev) => ({
        ...prev,
        current_password: '',
        new_password: '',
        confirm_password: ''
      }));

      await loadActivityLogs();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      console.error('Failed to update profile:', err);
      setError('Gagal menyimpan perubahan');
    }
  };

  const getTimeAgo = (timestamp) => {
    const now = new Date();
    const past = new Date(timestamp);
    const diffInMinutes = Math.floor((now - past) / (1000 * 60));

    if (diffInMinutes < 1) return 'Baru saja';
    if (diffInMinutes < 60) return `${diffInMinutes} mnt lalu`;
    if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)} jam lalu`;
    return `${Math.floor(diffInMinutes / 1440)} hari lalu`;
  };

  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getDeviceIcon = (device = '') => {
    if (device.toLowerCase().includes('mobile') || device.toLowerCase().includes('app')) {
      return <Smartphone className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
    }
    return <Monitor className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  };

  const initials = (user?.full_name || 'A')
    .split(' ')
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-slate-200 border-t-teal-700 mx-auto" />
          <p className="mt-3 text-sm text-slate-600">Memuat profil...</p>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      pageTitle="Profil & Aktivitas"
      user={user}
      headerAction={
        editing ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setFormData({
                  full_name: user?.full_name || '',
                  username: user?.username || '',
                  current_password: '',
                  new_password: '',
                  confirm_password: ''
                });
                setError('');
              }}
              className="h-9 sm:h-10 px-3 sm:px-4 rounded-lg text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <X className="w-4 h-4" />
              <span>Batal</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="h-9 sm:h-10 px-3 sm:px-4 rounded-lg text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Save className="w-4 h-4" />
              <span>Simpan</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="h-9 sm:h-10 px-3.5 sm:px-4 rounded-lg text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Edit className="w-4 h-4" />
            <span>Edit Profil</span>
          </button>
        )
      }
    >
      {/* Notifications */}
      {error && (
        <div className="mb-5 bg-red-50 border border-red-200 rounded-xl p-3.5 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <p className="text-sm font-medium text-red-700">{error}</p>
        </div>
      )}

      {success && (
        <div className="mb-5 bg-emerald-50 border border-emerald-200 rounded-xl p-3.5">
          <p className="text-sm font-medium text-emerald-800">{success}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Profile Details */}
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Identity Banner */}
          <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-teal-700 text-white text-xl font-bold flex items-center justify-center shrink-0">
              {initials || 'A'}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold text-slate-900 truncate">
                {user?.full_name || 'User'}
              </h2>
              <p className="text-sm text-slate-500 mt-0.5 truncate">
                {user?.position || 'Staff'} · {user?.role || 'Admin'} · {user?.employee_id || 'BSI-001'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-teal-800 shrink-0">
              <Shield className="w-4 h-4 text-teal-700" />
              <span>{user?.is_active ? 'Akun Aktif' : 'Nonaktif'}</span>
            </div>
          </div>

          <div className="p-6 space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
                <User className="w-4 h-4 text-teal-700" />
                <span>Informasi Pribadi</span>
              </h3>

              {editing ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                      Nama Lengkap
                    </label>
                    <input
                      type="text"
                      name="full_name"
                      value={formData.full_name}
                      onChange={handleInputChange}
                      className="w-full h-11 px-3.5 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                      placeholder="Masukkan nama lengkap"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Username
                      </label>
                      <input
                        type="text"
                        name="username"
                        value={formData.username}
                        onChange={handleInputChange}
                        className="w-full h-11 px-3.5 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                        placeholder="Masukkan username"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Employee ID
                      </label>
                      <div className="h-11 px-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center">
                        <span className="font-mono text-sm text-slate-700">{user?.employee_id}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                    <dt className="text-xs text-slate-500 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      <span>Nama Lengkap</span>
                    </dt>
                    <dd className="text-sm font-semibold text-slate-900 mt-1 truncate">
                      {user?.full_name}
                    </dd>
                  </div>

                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                    <dt className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Hash className="w-3.5 h-3.5 text-slate-400" />
                      <span>Username</span>
                    </dt>
                    <dd className="text-sm font-semibold text-slate-900 mt-1 truncate">
                      @{user?.username}
                    </dd>
                  </div>

                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                    <dt className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                      <span>Employee ID</span>
                    </dt>
                    <dd className="text-sm font-mono font-semibold text-slate-900 mt-1 truncate">
                      {user?.employee_id}
                    </dd>
                  </div>
                </dl>
              )}
            </div>

            {editing && (
              <div className="pt-6 border-t border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <Key className="w-4 h-4 text-teal-700" />
                  <span>Ubah Password</span>
                </h3>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                      Password Saat Ini
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        name="current_password"
                        value={formData.current_password}
                        onChange={handleInputChange}
                        className="w-full h-11 px-3.5 pr-11 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                        placeholder="••••••••"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label="Toggle password visibility"
                        className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Password Baru
                      </label>
                      <div className="relative">
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          name="new_password"
                          value={formData.new_password}
                          onChange={handleInputChange}
                          className="w-full h-11 px-3.5 pr-11 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                          placeholder="Minimal 6 karakter"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          aria-label="Toggle new password visibility"
                          className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-slate-400 hover:text-slate-600"
                        >
                          {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Konfirmasi Password Baru
                      </label>
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        name="confirm_password"
                        value={formData.confirm_password}
                        onChange={handleInputChange}
                        className="w-full h-11 px-3.5 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                        placeholder="Ulangi password baru"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">
                    Biarkan kosong jika tidak ingin mengubah password.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Activity Logs */}
        <section className="lg:col-span-1 bg-white border border-slate-200 rounded-xl flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Aktivitas Login</h3>
              <p className="text-xs text-slate-500 mt-0.5">Riwayat akses terkini</p>
            </div>
            <button
              type="button"
              onClick={() => loadActivityLogs()}
              disabled={loadingLogs}
              aria-label="Segarkan aktivitas"
              className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50"
            >
              <Clock className={`w-4 h-4 ${loadingLogs ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="p-4 flex-1 max-h-[460px] overflow-y-auto divide-y divide-slate-100">
            {loadingLogs ? (
              <div className="py-10 text-center text-xs text-slate-500">Memuat aktivitas...</div>
            ) : activityLogs.length > 0 ? (
              activityLogs.map((log) => (
                <div key={log.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {log.user_name}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      @{log.username} ·{' '}
                      <span className={log.action === 'login' ? 'text-emerald-700 font-medium' : 'text-slate-600'}>
                        {log.action === 'login' ? 'Login' : log.action}
                      </span>
                    </p>
                    <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-400">
                      {getDeviceIcon(log.device)}
                      <span className="truncate">{log.device}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-xs font-mono font-medium text-slate-800">
                      {formatTime(log.timestamp)}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {getTimeAgo(log.timestamp)}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-10 text-center text-xs text-slate-500">
                Belum ada aktivitas login.
              </div>
            )}
          </div>

          <div className="px-5 py-4 border-t border-slate-200 grid grid-cols-2 gap-4 bg-slate-50/70 rounded-b-xl">
            <div>
              <p className="text-xs text-slate-500">Login Hari Ini</p>
              <p className="text-lg font-bold font-mono tabular-nums text-teal-800 mt-0.5">
                {stats.todayLogins}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Total Aktivitas</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {stats.totalActivities}
              </p>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
};

export default Profile;