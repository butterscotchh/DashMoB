import React, { useState, Suspense, lazy } from 'react';
import {
  AlertCircle,
  TrendingUp,
  Banknote,
  LineChart,
  AlertTriangle,
  ChevronDown,
  FileUp
} from 'lucide-react';
import AppShell from '../components/AppShell';
import UnifiedInput from '../components/UnifiedInput';

const InputDPK = lazy(() => import('../components/InputDPK'));
const InputPBY = lazy(() => import('../components/InputPBY'));
const InputKol2 = lazy(() => import('../components/InputKol2'));
const InputNPF = lazy(() => import('../components/InputNPF'));

const Input = () => {
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('unified');

  const tabs = [
    { id: 'unified', label: 'Import PDF & 1 Halaman', description: 'Upload PDF RO atau isi semua segmen sekaligus', icon: FileUp },
    { id: 'dpk', label: 'DPK', description: 'Dana Pihak Ketiga', icon: Banknote },
    { id: 'pby', label: 'PBY', description: 'Pembiayaan', icon: TrendingUp },
    { id: 'kol2', label: 'Kol. 2', description: 'Kolektibilitas 2', icon: LineChart },
    { id: 'npf', label: 'NPF', description: 'Non-Performing Financing', icon: AlertTriangle },
  ];

  const activeMeta = tabs.find((t) => t.id === activeTab) || tabs[0];

  return (
    <AppShell pageTitle="Input Data & Target">
      {/* Toolbar Header + Segmented Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-200">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {activeTab === 'unified' ? 'Import PDF & Input 1 Halaman' : `Input Data & Target (${activeMeta.label})`}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {activeMeta.description} · KCP Jakarta Tempo Pavillion 2 · Area Jakarta Saharjo
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Pilih segmen input data"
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

      {/* Active Input Form */}
      <div className="mb-6">
        <Suspense fallback={
          <div className="py-12 flex justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-slate-200 border-t-teal-700" />
          </div>
        }>
          {activeTab === 'unified' && <UnifiedInput onError={setError} />}
          {activeTab === 'dpk' && <InputDPK onError={setError} />}
          {activeTab === 'pby' && <InputPBY onError={setError} />}
          {activeTab === 'kol2' && <InputKol2 onError={setError} />}
          {activeTab === 'npf' && <InputNPF onError={setError} />}
        </Suspense>
      </div>

      {/* Collapsible Compact Guide */}
      <details className="bg-white border border-slate-200 rounded-xl group">
        <summary className="px-5 py-3.5 cursor-pointer list-none flex items-center justify-between text-sm font-semibold text-slate-800 hover:bg-slate-50 rounded-xl">
          <span>Panduan Pengisian Data &amp; Import PDF</span>
          <ChevronDown className="w-4 h-4 text-slate-400 transition-transform group-open:rotate-180" />
        </summary>
        <div className="px-5 pb-5 pt-2 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-600">
          <div className="space-y-1.5">
            <p className="font-semibold text-slate-800">Cara Tercepat (Upload PDF)</p>
            <p>1. Pilih atau tarik file PDF Dashboard Performance ke kotak upload.</p>
            <p>2. Periksa angka realisasi, target, serta data pembanding yang otomatis terbaca.</p>
            <p>3. Centang hapus data lama jika ingin mengganti laporan sebelumnya, lalu klik Simpan.</p>
          </div>
          <div className="space-y-1.5">
            <p className="font-semibold text-slate-800">Input Manual &amp; Edit per Segmen</p>
            <p>• Gunakan tab DPK, PBY, Kol. 2, atau NPF jika ingin mengubah satu segmen tertentu.</p>
            <p>• Masukkan angka dalam satuan Rp Juta (contoh: <span className="font-mono">400410</span>).</p>
            <p>• Setelah tersimpan, buka tab Summary untuk langsung mengunduh PNG atau PDF landscape.</p>
          </div>
        </div>
      </details>
    </AppShell>
  );
};

export default Input;