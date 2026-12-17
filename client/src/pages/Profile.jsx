import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import authService from '../services/auth';
import AppShell from '../components/AppShell';
import {
  User,
  Edit,
  Save,
  X,
  Shield,
  Clock,
  Monitor,
  Smartphone,
  AlertCircle,
  Briefcase,
  Hash,
  Lock,
  UserPlus,
  Users,
  Search,
  RefreshCw,
} from 'lucide-react';

const Profile = () => {
  const [user, setUser] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [branchUsers, setBranchUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState({
    full_name: '',
    username: '',
    position: '',
  });
  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [changingPassword, setChangingPassword] = useState(false);
  const [showAddUser, setShowAddUser] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    full_name: '',
    username: '',
    position: '',
    role: 'staff',
    password: '',
  });
  const [logFilterType, setLogFilterType] = useState('all'); // 'all' | 'login'
  const [logRoleFilter, setLogRoleFilter] = useState('all'); // 'all' | 'admin' | 'staff'
  const [logSearch, setLogSearch] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [stats, setStats] = useState({
    todayLogins: 0,
    totalActivities: 0,
  });
  const navigate = useNavigate();

  const calculateStats = useCallback((logs) => {
    const today = new Date().toISOString().split('T')[0];
    const todayLogins = logs.filter((log) => {
      const parsed = log.timestamp ? new Date(log.timestamp) : null;
      if (!parsed || Number.isNaN(parsed.getTime())) return false;
      const logDate = parsed.toISOString().split('T')[0];
      return log.action === 'login' && logDate === today;
    }).length;

    setStats({
      todayLogins,
      totalActivities: logs.length,
    });
  }, []);

  const loadActivityLogs = useCallback(
    async (currentUser) => {
      if (currentUser?.role !== 'admin') {
        setActivityLogs([]);
        calculateStats([]);
        return;
      }

      try {
        setLoadingLogs(true);
        const response = await authService.getRecentActivityLogs(100, 1);

        if (response.success) {
          const formattedLogs = response.data.map((log) => ({
            id: log.id,
            user_name: log.user_name,
            username: log.username,
            role: log.role === 'admin' ? 'admin' : 'staff',
            action: log.action,
            description: log.description || log.action,
            timestamp: log.created_at,
            device: log.device_type || 'Desktop',
          }));

          setActivityLogs(formattedLogs);
          calculateStats(formattedLogs);
        } else {
          setActivityLogs([]);
          calculateStats([]);
        }
      } catch (err) {
        console.error('Failed to load activity logs:', err);
      } finally {
        setLoadingLogs(false);
      }
    },
    [calculateStats]
  );

  const loadBranchUsers = useCallback(async (currentUser) => {
    if (currentUser?.role !== 'admin') {
      setBranchUsers([]);
      return;
    }

    try {
      setLoadingUsers(true);
      const response = await authService.getAllUsers();
      if (response.success) {
        setBranchUsers(response.data || []);
      }
    } catch (err) {
      console.error('Failed to load users:', err);
    } finally {
      setLoadingUsers(false);
    }
  }, []);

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
          position: userData?.position || '',
        });

        await Promise.all([loadActivityLogs(userData), loadBranchUsers(userData)]);
      } catch (err) {
        console.error('Failed to load profile:', err);
        setError('Gagal memuat profil');
      } finally {
        setLoading(false);
      }
    };

    loadUserData();
  }, [navigate, loadActivityLogs, loadBranchUsers]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) setError('');
  };

  const validateForm = () => {
    if (!formData.full_name.trim()) {
      setError('Nama lengkap tidak boleh kosong');
      return false;
    }
    if (!formData.username.trim()) {
      setError('Username tidak boleh kosong');
      return false;
    }
    if (!/^[a-zA-Z0-9_.-]+$/.test(formData.username.trim())) {
      setError('Username hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung');
      return false;
    }
    if (!formData.position.trim()) {
      setError('Jabatan tidak boleh kosong');
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    try {
      const payload = {
        full_name: formData.full_name.trim(),
        username: formData.username.trim(),
        position: formData.position.trim(),
      };

      const profileResponse = await authService.updateProfile(payload);
      if (!profileResponse.success) {
        setError(profileResponse.error || 'Gagal menyimpan perubahan');
        return;
      }

      const updatedUser = profileResponse.user || (await authService.fetchUserProfile());
      if (updatedUser) setUser(updatedUser);

      setSuccess('Profil berhasil diperbarui.');
      setEditing(false);

      await Promise.all([
        loadActivityLogs(updatedUser || user),
        loadBranchUsers(updatedUser || user),
      ]);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      console.error('Failed to update profile:', err);
      setError('Gagal menyimpan perubahan');
    }
  };

  const handlePasswordChangeSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!passwordForm.current_password) {
      setError('Password saat ini wajib diisi.');
      return;
    }
    if (passwordForm.new_password.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setError('Konfirmasi password baru tidak sama.');
      return;
    }

    setChangingPassword(true);
    try {
      const res = await authService.changePassword({
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password,
      });
      if (!res.success) {
        setError(res.error || 'Gagal mengubah password.');
        return;
      }
      setPasswordForm({ current_password: '', new_password: '', confirm_password: '' });
      setSuccess('Password berhasil diubah.');
      await loadActivityLogs(user);
      setTimeout(() => setSuccess(''), 3500);
    } finally {
      setChangingPassword(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    setCreatingUser(true);
    try {
      const res = await authService.createUserByAdmin(newUserForm);
      if (!res.success) {
        setError(res.error || 'Gagal membuat akun baru.');
        return;
      }

      setNewUserForm({
        full_name: '',
        username: '',
        position: '',
        role: 'staff',
        password: '',
      });
      setShowAddUser(false);
      setSuccess(`Akun @${res.user?.username} (${res.user?.role}) berhasil dibuat.`);
      await Promise.all([loadBranchUsers(user), loadActivityLogs(user)]);
      setTimeout(() => setSuccess(''), 3500);
    } finally {
      setCreatingUser(false);
    }
  };

  const handleRoleToggle = async (targetUser) => {
    setError('');
    setSuccess('');
    const nextRole = targetUser.role === 'admin' ? 'staff' : 'admin';
    const res = await authService.updateUserByAdmin(targetUser.uid, {
      role: nextRole,
      is_active: targetUser.is_active,
    });
    if (!res.success) {
      setError(res.error || 'Gagal mengubah role pengguna.');
      return;
    }
    setSuccess(`Role @${targetUser.username} diubah menjadi ${nextRole.toUpperCase()}.`);
    await Promise.all([loadBranchUsers(user), loadActivityLogs(user)]);
    setTimeout(() => setSuccess(''), 3000);
  };

  const handleActiveToggle = async (targetUser) => {
    setError('');
    setSuccess('');
    const nextActive = !targetUser.is_active;
    const res = await authService.updateUserByAdmin(targetUser.uid, {
      role: targetUser.role,
      is_active: nextActive,
    });
    if (!res.success) {
      setError(res.error || 'Gagal mengubah status pengguna.');
      return;
    }
    setSuccess(
      `Akun @${targetUser.username} ${nextActive ? 'diaktifkan kembali' : 'dinonaktifkan'}.`
    );
    await Promise.all([loadBranchUsers(user), loadActivityLogs(user)]);
    setTimeout(() => setSuccess(''), 3000);
  };

  const getTimeAgo = (timestamp) => {
    const now = new Date();
    const past = new Date(timestamp);
    if (Number.isNaN(past.getTime())) return '-';
    const diffInMinutes = Math.floor((now - past) / (1000 * 60));

    if (diffInMinutes < 1) return 'Baru saja';
    if (diffInMinutes < 60) return `${diffInMinutes} mnt lalu`;
    if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)} jam lalu`;
    return `${Math.floor(diffInMinutes / 1440)} hari lalu`;
  };

  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getDeviceIcon = (device = '') => {
    if (device.toLowerCase().includes('mobile') || device.toLowerCase().includes('app')) {
      return <Smartphone className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
    }
    return <Monitor className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  };

  const isAdmin = user?.role === 'admin';

  const filteredLogs = activityLogs.filter((log) => {
    if (logFilterType === 'login' && log.action !== 'login') return false;
    if (logRoleFilter !== 'all' && log.role !== logRoleFilter) return false;
    if (logSearch.trim()) {
      const q = logSearch.trim().toLowerCase();
      return (
        String(log.user_name || '').toLowerCase().includes(q) ||
        String(log.username || '').toLowerCase().includes(q) ||
        String(log.description || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const initials = (user?.full_name || 'U')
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
                  position: user?.position || '',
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

      <div className={`grid grid-cols-1 gap-6 ${isAdmin ? 'lg:grid-cols-3' : 'max-w-4xl'}`}>
        {/* Left Column: Profile Details, Change Password, and Admin User Management */}
        <div className={`${isAdmin ? 'lg:col-span-2' : ''} space-y-6`}>
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-teal-700 text-white text-xl font-bold flex items-center justify-center shrink-0">
                {initials || 'U'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-bold text-slate-900 truncate">
                    {user?.full_name || 'User'}
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-semibold uppercase tracking-wide ${
                      isAdmin
                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                        : 'bg-teal-50 text-teal-800 border border-teal-200'
                    }`}
                  >
                    {isAdmin ? 'Admin' : 'Staff'}
                  </span>
                </div>
                <p className="text-sm text-slate-500 mt-0.5 truncate">
                  {user?.position || 'Staff Cabang'} · {user?.employee_id || 'BSI-001'}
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
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1.5">
                          Jabatan
                        </label>
                        <input
                          type="text"
                          name="position"
                          value={formData.position}
                          onChange={handleInputChange}
                          className="w-full h-11 px-3.5 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                          placeholder="Masukkan jabatan"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1.5">
                          Username Tampilan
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
                          <span className="font-mono text-sm text-slate-700">
                            {user?.employee_id}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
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
                        <Shield className="w-3.5 h-3.5 text-slate-400" />
                        <span>Role Akses</span>
                      </dt>
                      <dd className="text-sm font-semibold text-slate-900 mt-1 uppercase">
                        {user?.role || 'staff'}
                      </dd>
                    </div>

                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                      <dt className="text-xs text-slate-500 flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                        <span>Jabatan · ID</span>
                      </dt>
                      <dd className="text-sm font-semibold text-slate-900 mt-1 truncate">
                        {user?.position || '-'} ·{' '}
                        <span className="font-mono">{user?.employee_id}</span>
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            </div>
          </section>

          {/* Change Password Card */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <Lock className="w-4 h-4 text-teal-700" />
              <span>Ubah Password</span>
            </h3>
            <form
              onSubmit={handlePasswordChangeSubmit}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <input
                type="password"
                value={passwordForm.current_password}
                onChange={(e) =>
                  setPasswordForm((prev) => ({ ...prev, current_password: e.target.value }))
                }
                placeholder="Password saat ini"
                className="h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
              <input
                type="password"
                value={passwordForm.new_password}
                onChange={(e) =>
                  setPasswordForm((prev) => ({ ...prev, new_password: e.target.value }))
                }
                placeholder="Password baru (min. 6)"
                className="h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
              <div className="flex gap-2">
                <input
                  type="password"
                  value={passwordForm.confirm_password}
                  onChange={(e) =>
                    setPasswordForm((prev) => ({ ...prev, confirm_password: e.target.value }))
                  }
                  placeholder="Konfirmasi"
                  className="min-w-0 flex-1 h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="h-10 px-4 rounded-lg text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {changingPassword ? 'Menyimpan...' : 'Ubah'}
                </button>
              </div>
            </form>
          </section>

          {/* Admin-Only Account & Role Management */}
          {isAdmin && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <Users className="w-4 h-4 text-teal-700" />
                    <span>Kelola Akun Cabang (Admin)</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tambah akun Staff/Admin dan atur hak akses pengguna.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddUser((prev) => !prev)}
                  className="h-9 px-3.5 rounded-lg text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 inline-flex items-center gap-1.5"
                >
                  {showAddUser ? <X className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                  <span>{showAddUser ? 'Tutup Form' : 'Tambah Akun'}</span>
                </button>
              </div>

              {showAddUser && (
                <form
                  onSubmit={handleCreateUser}
                  className="p-5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
                >
                  <input
                    type="text"
                    required
                    value={newUserForm.full_name}
                    onChange={(e) =>
                      setNewUserForm((prev) => ({ ...prev, full_name: e.target.value }))
                    }
                    placeholder="Nama Lengkap"
                    className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={newUserForm.username}
                    onChange={(e) =>
                      setNewUserForm((prev) => ({ ...prev, username: e.target.value }))
                    }
                    placeholder="Username (tanpa spasi)"
                    className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={newUserForm.position}
                    onChange={(e) =>
                      setNewUserForm((prev) => ({ ...prev, position: e.target.value }))
                    }
                    placeholder="Jabatan"
                    className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                  <select
                    value={newUserForm.role}
                    onChange={(e) =>
                      setNewUserForm((prev) => ({ ...prev, role: e.target.value }))
                    }
                    className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="staff">Role: Staff</option>
                    <option value="admin">Role: Admin</option>
                  </select>
                  <input
                    type="password"
                    required
                    value={newUserForm.password}
                    onChange={(e) =>
                      setNewUserForm((prev) => ({ ...prev, password: e.target.value }))
                    }
                    placeholder="Password (min. 6 karakter)"
                    className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={creatingUser}
                    className="h-10 px-4 rounded-lg text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60"
                  >
                    {creatingUser ? 'Membuat Akun...' : 'Simpan Akun Baru'}
                  </button>
                </form>
              )}

              <div className="divide-y divide-slate-100">
                {loadingUsers ? (
                  <div className="py-8 text-center text-xs text-slate-500">Memuat daftar akun...</div>
                ) : branchUsers.length > 0 ? (
                  branchUsers.map((item) => {
                    const isSelf = item.uid === user?.uid;
                    return (
                      <div
                        key={item.uid}
                        className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {item.full_name}
                            </p>
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${
                                item.role === 'admin'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {item.role}
                            </span>
                            {!item.is_active && (
                              <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-red-100 text-red-700">
                                Nonaktif
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            @{item.username} · {item.position || '-'}
                          </p>
                        </div>
                        {!isSelf && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleRoleToggle(item)}
                              className="h-8 px-2.5 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50"
                            >
                              Jadikan {item.role === 'admin' ? 'Staff' : 'Admin'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleActiveToggle(item)}
                              className={`h-8 px-2.5 rounded-lg text-xs font-medium border ${
                                item.is_active
                                  ? 'border-red-200 text-red-700 hover:bg-red-50'
                                  : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                              }`}
                            >
                              {item.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Belum ada pengguna terdaftar.
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Login & Activity Logs (Admin Only — hidden from Staff) */}
        {isAdmin && (
          <section className="lg:col-span-1 bg-white border border-slate-200 rounded-xl flex flex-col self-start">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Log Login Semua User</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Audit akses seluruh Staff &amp; Admin
                </p>
              </div>
              <button
                type="button"
                onClick={() => loadActivityLogs(user)}
                disabled={loadingLogs}
                aria-label="Segarkan aktivitas"
                className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50"
              >
                <RefreshCw className={`w-4 h-4 ${loadingLogs ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Filter Bar */}
            <div className="px-4 py-3 border-b border-slate-100 space-y-2 bg-slate-50/60">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Cari nama atau username..."
                  className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={logFilterType}
                  onChange={(e) => setLogFilterType(e.target.value)}
                  className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value="all">Semua Aktivitas</option>
                  <option value="login">Login Saja</option>
                </select>
                <select
                  value={logRoleFilter}
                  onChange={(e) => setLogRoleFilter(e.target.value)}
                  className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value="all">Semua Role</option>
                  <option value="admin">Admin</option>
                  <option value="staff">Staff</option>
                </select>
              </div>
            </div>

            <div className="p-4 flex-1 max-h-[480px] overflow-y-auto divide-y divide-slate-100">
              {loadingLogs ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Memuat log login...
                </div>
              ) : filteredLogs.length > 0 ? (
                filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {log.user_name}
                        </p>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            log.role === 'admin'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {log.role}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        @{log.username} ·{' '}
                        <span
                          className={
                            log.action === 'login'
                              ? 'text-emerald-700 font-medium'
                              : 'text-slate-600'
                          }
                        >
                          {log.description || log.action}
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
                      <p className="text-[11px] text-slate-400 mt-0.5 flex items-center justify-end gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{getTimeAgo(log.timestamp)}</span>
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-10 text-center text-xs text-slate-500">
                  Belum ada log aktivitas yang cocok.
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
                <p className="text-xs text-slate-500">Total Log Tercatat</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {stats.totalActivities}
                </p>
              </div>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
};

export default Profile;