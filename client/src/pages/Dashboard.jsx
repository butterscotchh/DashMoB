import React, { useState, useEffect, Suspense, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import authService from '../services/auth';
import AppShell from '../components/AppShell';
import {
  AlertCircle,
  Banknote,
  TrendingUp,
  LineChart,
  AlertTriangle,
  LayoutDashboard
} from 'lucide-react';
import DashboardSummary from '../components/DashboardSummary';

const DashboardDPK = lazy(() => import('../components/DashboardDPK'));
const DashboardPBY = lazy(() => import('../components/DashboardPBY'));
const DashboardKol2 = lazy(() => import('../components/DashboardKol2'));
const DashboardNPF = lazy(() => import('../components/DashboardNPF'));

const Dashboard = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState(null);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('summary');
  const navigate = useNavigate();

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const authStatus = await authService.checkAuthStatus();
        if (!authStatus.authenticated) {
          navigate('/login');
          return;
        }
        setUser(authStatus.user);

        const dashboardResponse = await authService.getDashboardData();
        if (dashboardResponse.success) {
          setDashboardData(dashboardResponse.data);
        } else {
          setError(dashboardResponse.error);
        }
      } catch (err) {
        console.error('Failed to load dashboard data:', err);
        setError('Gagal memuat data dashboard');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [navigate]);

  const tabs = [
    { id: 'summary', label: 'Summary', subtitle: 'Ringkasan Semua Data', icon: LayoutDashboard },
    { id: 'dpk', label: 'DPK', subtitle: 'Dana Pihak Ketiga', icon: Banknote },
    { id: 'pby', label: 'PBY', subtitle: 'Pembiayaan', icon: TrendingUp },
    { id: 'kol2', label: 'Kol. 2', subtitle: 'Kolektibilitas 2', icon: LineChart },
    { id: 'npf', label: 'NPF', subtitle: 'Non-Performing Financing', icon: AlertTriangle },
  ];

  const activeTabMeta = tabs.find((t) => t.id === activeTab) || tabs[0];
  const branchName = dashboardData?.branch_info?.name || 'KCP Jakarta Tempo Pavillion 2';

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-slate-200 border-t-teal-700 mx-auto" />
          <p className="mt-3 text-sm text-slate-600">Memuat dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      pageTitle={`Dashboard ${activeTabMeta.label}`}
      branchName={branchName}
      user={user}
    >
      {/* Workspace Toolbar: Context & Segmented Navigation */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-200">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight truncate">
            {activeTabMeta.label === 'Summary'
              ? 'Ringkasan Kinerja Cabang'
              : `Dashboard ${activeTabMeta.label}`}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 truncate">
            {activeTabMeta.subtitle} · {user?.full_name || 'Admin'} · Area Jakarta Saharjo
          </p>
        </div>

        {/* Single-line scrollable segment tabs */}
        <div
          role="tablist"
          aria-label="Kategori dashboard"
          className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full shrink-0"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          <p className="text-sm font-medium text-red-700">{error}</p>
        </div>
      )}

      {/* Active Segment Viewport */}
      <Suspense fallback={
        <div className="py-12 flex justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-slate-200 border-t-teal-700" />
        </div>
      }>
        {activeTab === 'summary' && <DashboardSummary />}
        {activeTab === 'dpk' && <DashboardDPK user={user} dashboardData={dashboardData} />}
        {activeTab === 'pby' && <DashboardPBY user={user} dashboardData={dashboardData} />}
        {activeTab === 'kol2' && <DashboardKol2 user={user} dashboardData={dashboardData} />}
        {activeTab === 'npf' && <DashboardNPF user={user} dashboardData={dashboardData} />}
      </Suspense>
    </AppShell>
  );
};

export default Dashboard;