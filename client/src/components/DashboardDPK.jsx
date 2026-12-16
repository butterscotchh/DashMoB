import React, { useState, useEffect } from 'react';
import authService from '../services/auth';
import { 
  DollarSign, 
  Wallet, 
  Coins, 
  CreditCard, 
  Landmark,
  TrendingUp, 
  TrendingDown,
  BarChart3,
  LineChart,
  Target,
  PieChart,
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import { sortByPeriodAsc, getYtdBaselineItem } from '../utils/periodUtils';

const DashboardDPK = ({ user, dashboardData }) => {
    const [dpkLoading, setDpkLoading] = useState(false);
    const [selectedPeriod, setSelectedPeriod] = useState('');
    const [dpkData, setDpkData] = useState({
        historical: [],
        targets: []
    });
    const [error, setError] = useState('');

    // Fungsi konversi ke number
    const toNumber = (value) => {
        if (value === null || value === undefined || value === '') return 0;
        if (typeof value === 'number') return Math.round(value * 100) / 100;
        if (typeof value === 'string') {
            const cleaned = value.replace(/[^\d.-]/g, '');
            const num = parseFloat(cleaned);
            return isNaN(num) ? 0 : Math.round(num * 100) / 100;
        }
        return 0;
    };

    // Load DPK data
    useEffect(() => {
        const loadDPKData = async () => {
            try {
                const dpkResponse = await authService.getDPKData();
                if (dpkResponse.success) {
                    processDPKData(dpkResponse.data);
                } else {
                    setError(dpkResponse.error);
                }
            } catch (error) {
                console.error('Failed to load DPK data:', error);
                setError('Gagal memuat data DPK');
            }
        };

        loadDPKData();
    }, []);

    // Update data ketika selectedPeriod berubah
    useEffect(() => {
        if (dpkData.historical.length > 0) {
            processDPKData(dpkData.historical);
        }
    }, [selectedPeriod]);

    // Process DPK data
    const processDPKData = (dataFromBackend) => {
        const sortedData = sortByPeriodAsc(dataFromBackend);

        const historicalData = sortedData.map(item => ({
            period: item.period,
            dpk: toNumber(item.dpk),
            tabungan: toNumber(item.tabungan),
            giro: toNumber(item.giro),
            deposito: toNumber(item.deposito),
            casa: toNumber(item.casa),
            casaPercentage: toNumber(item.casa_percentage ?? item.casaPercentage),
            target_dpk: toNumber(item.target_dpk),
            target_tabungan: toNumber(item.target_tabungan),
            target_giro: toNumber(item.target_giro),
            target_deposito: toNumber(item.target_deposito),
            target_casa: toNumber(item.target_casa),
            target_casa_percentage: toNumber(item.target_casa_percentage)
        }));

        const effectivePeriod = selectedPeriod || (historicalData.length > 0 ? historicalData[historicalData.length - 1].period : '');
        const selectedPeriodData = historicalData.find(item => item.period === effectivePeriod);
        const baselinePeriodData = effectivePeriod ? getYtdBaselineItem(historicalData, effectivePeriod) : null;
        
        let targetData = [];
        
        if (selectedPeriodData && baselinePeriodData) {
            targetData = [
                { 
                    name: 'DPK', 
                    target: selectedPeriodData.target_dpk, 
                    position: baselinePeriodData.dpk + selectedPeriodData.target_dpk,
                    achievement: 100,
                    gap: selectedPeriodData.target_dpk
                },
                { 
                    name: 'Tabungan', 
                    target: selectedPeriodData.target_tabungan, 
                    position: baselinePeriodData.tabungan + selectedPeriodData.target_tabungan,
                    achievement: 100,
                    gap: selectedPeriodData.target_tabungan
                },
                { 
                    name: 'Giro', 
                    target: selectedPeriodData.target_giro, 
                    position: baselinePeriodData.giro + selectedPeriodData.target_giro,
                    achievement: 100,
                    gap: selectedPeriodData.target_giro
                },
                { 
                    name: 'Deposito', 
                    target: selectedPeriodData.target_deposito, 
                    position: baselinePeriodData.deposito + selectedPeriodData.target_deposito,
                    achievement: 100,
                    gap: selectedPeriodData.target_deposito
                },
                { 
                    name: 'CASA', 
                    target: selectedPeriodData.target_casa, 
                    position: baselinePeriodData.casa + selectedPeriodData.target_casa,
                    achievement: 100,
                    gap: selectedPeriodData.target_casa
                }
            ];
        }

        setDpkData({
            historical: historicalData,
            targets: targetData
        });

        // Set selected period to latest if not set
        if (historicalData.length > 0 && !selectedPeriod) {
            setSelectedPeriod(historicalData[historicalData.length - 1].period);
        }
    };

    // Hitung MTD
    const calculateMTD = () => {
        if (dpkData.historical.length < 2) return { dpk: 0, tabungan: 0, giro: 0, deposito: 0, casa: 0 };
        
        const currentIndex = dpkData.historical.findIndex(item => item.period === selectedPeriod);
        if (currentIndex <= 0) return { dpk: 0, tabungan: 0, giro: 0, deposito: 0, casa: 0 };
        
        const currentData = dpkData.historical[currentIndex];
        const previousData = dpkData.historical[currentIndex - 1];
        
        return {
            dpk: currentData.dpk - previousData.dpk,
            tabungan: currentData.tabungan - previousData.tabungan,
            giro: currentData.giro - previousData.giro,
            deposito: currentData.deposito - previousData.deposito,
            casa: currentData.casa - previousData.casa
        };
    };

    // Hitung YTD (dibandingkan akhir Desember tahun sebelumnya)
    const calculateYTD = () => {
        if (dpkData.historical.length === 0) return { dpk: 0, tabungan: 0, giro: 0, deposito: 0, casa: 0 };
        
        const currentData = dpkData.historical.find(item => item.period === selectedPeriod);
        const baselineData = currentData ? getYtdBaselineItem(dpkData.historical, currentData.period) : null;
        
        if (!currentData || !baselineData) return { dpk: 0, tabungan: 0, giro: 0, deposito: 0, casa: 0 };
        
        return {
            dpk: currentData.dpk - baselineData.dpk,
            tabungan: currentData.tabungan - baselineData.tabungan,
            giro: currentData.giro - baselineData.giro,
            deposito: currentData.deposito - baselineData.deposito,
            casa: currentData.casa - baselineData.casa
        };
    };

    // Refresh DPK data
    const handleRefreshDPK = async () => {
        setDpkLoading(true);
        try {
            const dpkResponse = await authService.getDPKData();
            if (dpkResponse.success) {
                processDPKData(dpkResponse.data);
            } else {
                setError(dpkResponse.error);
            }
        } catch (error) {
            console.error('Failed to refresh data:', error);
            setError('Gagal merefresh data');
        } finally {
            setDpkLoading(false);
        }
    };

    // Format number
    const formatNumber = (num) => {
        if (num === null || num === undefined) return '-';
        
        const numberValue = toNumber(num);
        if (isNaN(numberValue)) return '-';
        
        if (numberValue % 1 === 0) {
            return new Intl.NumberFormat('id-ID').format(numberValue);
        }
        
        return new Intl.NumberFormat('id-ID', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        }).format(numberValue);
    };

   const formatForPerformanceCard = (num) => {
    if (num === null || num === undefined) return '-';
    
    const numberValue = toNumber(num);
    if (isNaN(numberValue)) return '-';
    
    if (numberValue === 0) return '0';
    
    const isNegative = numberValue < 0;
    const absValue = Math.abs(numberValue);
    const inBillion = absValue / 1000; // Konversi Juta ke Miliar
    
    // CEK APAKAH ADA DESIMAL SIGNIFIKAN (≥ 0,05 untuk M, ≥ 0,5 untuk Jt)
    const hasSignificantDecimal = (value, threshold = 0.05) => {
        const decimal = Math.abs(value - Math.floor(value));
        return decimal >= threshold;
    };
    
    // CEK APAKAH BILANGAN BULAT (desimal < 0,001)
    const isAlmostInteger = (value) => {
        const decimal = Math.abs(value - Math.round(value));
        return decimal < 0.001;
    };
    
    // ≥ 100 M (100.000 Juta)
    if (inBillion >= 100) {
        // Cek apakah bilangan bulat (contoh: 230.000)
        if (isAlmostInteger(inBillion)) {
            return `${isNegative ? '-' : ''}${Math.round(inBillion)} M`;
        } else {
            return `${isNegative ? '-' : ''}${inBillion.toFixed(1).replace('.', ',')} M`;
        }
    }
    // Di bagian 10-99,9 M:
else if (inBillion >= 10) {
    // Bulatkan dulu ke 1 desimal
    const roundedToOneDecimal = Math.round(inBillion * 10) / 10;
    
    // Cek apakah setelah dibulatkan jadi bilangan bulat
    if (Math.abs(roundedToOneDecimal - Math.round(roundedToOneDecimal)) < 0.001) {
        // Contoh: 21,968 → 22,0 → 22 M
        return `${isNegative ? '-' : ''}${Math.round(roundedToOneDecimal)} M`;
    }
    // Cek apakah ada desimal signifikan (≥ 0,05)
    else if (hasSignificantDecimal(inBillion, 0.05)) {
        // Contoh: 42,098 → 42,1 M
        return `${isNegative ? '-' : ''}${roundedToOneDecimal.toFixed(1).replace('.', ',')} M`;
    } 
    // Desimal kecil (< 50 juta), bulatkan ke integer
    else {
        // Contoh: 24,022 → 24 M
        return `${isNegative ? '-' : ''}${Math.round(inBillion)} M`;
    }
}
    // 1-9,9 M (1.000-9.999 Juta)
    else if (inBillion >= 1) {
        // Cek apakah bilangan bulat (contoh: 6.000 → 6 M)
        if (isAlmostInteger(inBillion)) {
            return `${isNegative ? '-' : ''}${Math.round(inBillion)} M`;
        } 
        // Cek apakah ada desimal signifikan (≥ 0,05 = 50 juta)
        else if (hasSignificantDecimal(inBillion, 0.05)) {
            return `${isNegative ? '-' : ''}${inBillion.toFixed(1).replace('.', ',')} M`;
        } 
        // Desimal kecil (< 50 juta), bulatkan
        else {
            return `${isNegative ? '-' : ''}${Math.round(inBillion)} M`;
        }
    }
    // 100-999 Jt
    else if (inBillion >= 0.1) {
        const inMillion = inBillion * 1000;
        return `${isNegative ? '-' : ''}${Math.round(inMillion)} Jt`;
    }
    // 10-99 Jt
    else if (inBillion >= 0.01) {
        const inMillion = inBillion * 1000;
        return `${isNegative ? '-' : ''}${Math.round(inMillion)} Jt`;
    }
    // 1-9,9 Jt
    else if (inBillion >= 0.001) {
        const inMillion = inBillion * 1000;
        // Cek apakah bilangan bulat (contoh: 2.000.000 → 2 Jt)
        if (isAlmostInteger(inMillion)) {
            return `${isNegative ? '-' : ''}${Math.round(inMillion)} Jt`;
        } 
        // Cek apakah ada desimal signifikan (≥ 0,5 = 500 ribu)
        else if (hasSignificantDecimal(inMillion, 0.5)) {
            return `${isNegative ? '-' : ''}${inMillion.toFixed(1).replace('.', ',')} Jt`;
        } 
        // Desimal kecil (< 500 ribu), bulatkan
        else {
            return `${isNegative ? '-' : ''}${Math.round(inMillion)} Jt`;
        }
    }
    // < 1 Jt
    else {
        const inThousand = inBillion * 1000000;
        return `${isNegative ? '-' : ''}${Math.round(inThousand)} Rb`;
    }
};

    // Helper functions
    const getTrendIcon = (value) => {
        return value >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />;
    };

    const getTrendColor = (value) => {
        return value >= 0 ? 'text-emerald-500' : 'text-red-500';
    };

    const getAchievementColor = (value) => {
        const num = typeof value === 'string' 
            ? parseFloat(value.replace('%', '')) 
            : typeof value === 'number' ? value : 0;
        
        if (num >= 100) return 'bg-emerald-100 text-emerald-800';
        if (num >= 95.5) return 'bg-amber-100 text-amber-800';
        return 'bg-red-100 text-red-800';
    };

    const getPerformanceCards = () => {
    const latestData = dpkData.historical.find(item => item.period === selectedPeriod);
    if (!latestData) return [];

    const mtdData = calculateMTD();
    const ytdData = calculateYTD();

    return [
        {
            name: 'DPK',
            value: formatForPerformanceCard(latestData.dpk),
            icon: <DollarSign className="w-6 h-6" />,
            mtd: formatForPerformanceCard(mtdData.dpk),
            ytd: formatForPerformanceCard(ytdData.dpk),
            achievement: '100%',
            mtdRaw: mtdData.dpk,
            ytdRaw: ytdData.dpk,
            color: 'from-blue-500 to-blue-600'
        },
        {
            name: 'CASA',
            value: formatForPerformanceCard(latestData.casa),
            icon: <Wallet className="w-6 h-6" />,
            mtd: formatForPerformanceCard(mtdData.casa),
            ytd: formatForPerformanceCard(ytdData.casa),
            achievement: '100%',
            mtdRaw: mtdData.casa,
            ytdRaw: ytdData.casa,
            color: 'from-emerald-500 to-emerald-600'
        },
        {
            name: 'Tabungan',
            value: formatForPerformanceCard(latestData.tabungan),
            icon: <Coins className="w-6 h-6" />,
            mtd: formatForPerformanceCard(mtdData.tabungan),
            ytd: formatForPerformanceCard(ytdData.tabungan),
            achievement: '100%',
            mtdRaw: mtdData.tabungan,
            ytdRaw: ytdData.tabungan,
            color: 'from-violet-500 to-violet-600'
        },
        {
            name: 'Giro',
            value: formatForPerformanceCard(latestData.giro),
            icon: <CreditCard className="w-6 h-6" />,
            mtd: formatForPerformanceCard(mtdData.giro),
            ytd: formatForPerformanceCard(ytdData.giro),
            achievement: '100%',
            mtdRaw: mtdData.giro,
            ytdRaw: ytdData.giro,
            color: 'from-amber-500 to-amber-600'
        },
        {
            name: 'Deposito',
            value: formatForPerformanceCard(latestData.deposito),
            icon: <Landmark className="w-6 h-6" />,
            mtd: formatForPerformanceCard(mtdData.deposito),
            ytd: formatForPerformanceCard(ytdData.deposito),
            achievement: '100%',
            mtdRaw: mtdData.deposito,
            ytdRaw: ytdData.deposito,
            color: 'from-rose-500 to-rose-600'
        }
    ];
};

    const performanceCards = getPerformanceCards();

    return (
        <>
            {/* Period Selector */}
            <div className="mb-5 sm:mb-8">
                <div className="bg-white rounded-xl sm:rounded-2xl shadow-lg p-3.5 sm:p-6">
                    <div className="flex items-center justify-between gap-2 mb-3 sm:mb-5">
                        <h2 className="text-base sm:text-xl font-bold text-gray-900 flex items-center gap-2 min-w-0">
                            <BarChart3 className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-500 shrink-0" />
                            <span className="truncate">Dashboard Period DPK</span>
                        </h2>
                        <div className="flex items-center gap-2 shrink-0">
                            <div className="hidden sm:block text-sm text-gray-500">
                                Pilih periode untuk melihat data
                            </div>
                            <button
                                onClick={handleRefreshDPK}
                                aria-label="Refresh data DPK"
                                className="inline-flex items-center justify-center p-2 sm:px-3 sm:py-1.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500"
                                disabled={dpkLoading}
                            >
                                <RefreshCw className={`w-4 h-4 ${dpkLoading ? 'animate-spin' : ''}`} />
                            </button>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 sm:gap-3">
                        {dpkData.historical.map((item) => (
                            <button
                                key={item.period}
                                onClick={() => setSelectedPeriod(item.period)}
                                className={`px-3 py-2 sm:px-5 sm:py-2.5 rounded-lg sm:rounded-xl text-xs sm:text-sm font-medium text-center transition-all duration-200 whitespace-nowrap ${
                                    selectedPeriod === item.period
                                        ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md sm:shadow-lg'
                                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                }`}
                            >
                                {item.period}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Performance Cards */}
<div className="mb-5 sm:mb-8">
    <h2 className="text-base sm:text-xl font-bold text-gray-900 mb-3 sm:mb-6 flex items-center gap-2">
        <LineChart className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-500 shrink-0" />
        <span>Kinerja DPK {selectedPeriod}</span>
    </h2>
    
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 sm:gap-6">
        <div className="lg:col-span-3 grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4 lg:gap-6">
            {performanceCards.map((item, index) => {
                let achievementPercentage = item.achievement;
                
                if (item.name === 'DPK') {
                    const targetItem = dpkData.targets.find(target => target.name === 'DPK');
                    if (targetItem) {
                        const actualData = dpkData.historical.find(hist => hist.period === selectedPeriod);
                        const actualValue = actualData ? actualData.dpk : 0;
                        const positionValue = targetItem.position;
                        const achievementValue = positionValue !== 0 
                            ? (actualValue / positionValue) * 100 
                            : 0;
                        achievementPercentage = `${achievementValue.toFixed(1)}%`;
                    }
                } else {
                    const targetItem = dpkData.targets.find(target => target.name === item.name);
                    
                    if (targetItem) {
                        const actualData = dpkData.historical.find(hist => hist.period === selectedPeriod);
                        let actualValue = 0;
                        
                        switch(item.name) {
                            case 'CASA': actualValue = actualData ? actualData.casa : 0; break;
                            case 'Tabungan': actualValue = actualData ? actualData.tabungan : 0; break;
                            case 'Giro': actualValue = actualData ? actualData.giro : 0; break;
                            case 'Deposito': actualValue = actualData ? actualData.deposito : 0; break;
                        }
                        
                        const positionValue = targetItem.position;
                        const achievementValue = positionValue !== 0 
                            ? (actualValue / positionValue) * 100 
                            : 0;
                        achievementPercentage = `${achievementValue.toFixed(1)}%`;
                    }
                }
                
                return (
                    <div 
                        key={index} 
                        className="bg-white rounded-xl sm:rounded-2xl shadow-lg border border-gray-100 hover:shadow-xl transition-shadow duration-300 overflow-hidden flex flex-col justify-between"
                    >
                        <div className={`h-1.5 sm:h-2 bg-gradient-to-r ${item.color}`}></div>
                        <div className="p-3 sm:p-5 lg:p-6 flex-1 flex flex-col justify-between">
                            <div>
                                <div className="flex justify-between items-start gap-1.5 mb-2.5 sm:mb-4">
                                    <div className="flex items-center min-w-0">
                                        <div className="p-1.5 sm:p-2 rounded-lg bg-gray-100 mr-1.5 sm:mr-3 shrink-0">
                                            <div className="text-emerald-500">
                                                {item.icon}
                                            </div>
                                        </div>
                                        <h3 className="text-xs sm:text-base lg:text-lg font-bold text-gray-900 leading-tight">{item.name}</h3>
                                    </div>
                                    <span className={`inline-flex items-center px-1.5 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-medium shrink-0 tabular-nums ${
                                        getAchievementColor(achievementPercentage)
                                    }`}>
                                        {achievementPercentage}
                                    </span>
                                </div>
                                
                                <p className="text-lg sm:text-2xl font-bold text-gray-900 mb-2.5 sm:mb-4 tabular-nums">{item.value}</p>
                            </div>
                            
                            <div className="space-y-1.5 sm:space-y-2 text-xs sm:text-sm">
                                <div className="flex justify-between items-center gap-1">
                                    <span className="text-gray-600">MTD:</span>
                                    <div className="flex items-center tabular-nums">
                                        <span className="font-medium text-gray-900">{item.mtd}</span>
                                        <span className={`ml-1 sm:ml-2 ${getTrendColor(item.mtdRaw)}`}>
                                            {getTrendIcon(item.mtdRaw)}
                                        </span>
                                    </div>
                                </div>
                                
                                <div className="flex justify-between items-center gap-1">
                                    <span className="text-gray-600">YTD:</span>
                                    <div className="flex items-center tabular-nums">
                                        <span className="font-medium text-gray-900">{item.ytd}</span>
                                        <span className={`ml-1 sm:ml-2 ${getTrendColor(item.ytdRaw)}`}>
                                            {getTrendIcon(item.ytdRaw)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                );
                        })}
                    </div>
                    
                    {/* Pie Chart */}
                    <div className="bg-white rounded-xl sm:rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
                        <div className="h-1.5 sm:h-2 bg-gradient-to-r from-blue-500 to-blue-600"></div>
                        <div className="p-3.5 sm:p-6">
                            <h3 className="text-base sm:text-lg font-bold text-gray-900 mb-3 sm:mb-4 flex items-center gap-2">
                                <PieChart className="w-4 h-4 sm:w-5 sm:h-5 text-blue-500 shrink-0" />
                                <span>Komposisi DPK</span>
                            </h3>
                            
                            <div className="flex flex-col items-center">
                                <div className="relative w-24 h-24 sm:w-32 sm:h-32 mb-3 sm:mb-4">
                                    {(() => {
                                        const periodData = dpkData.historical.find(hist => hist.period === selectedPeriod);
                                        
                                        if (periodData) {
                                            const dpk = periodData.dpk || 1;
                                            const tabungan = periodData.tabungan || 0;
                                            const giro = periodData.giro || 0;
                                            const deposito = periodData.deposito || 0;
                                            
                                            const tabunganPercent = (tabungan / dpk) * 100;
                                            const giroPercent = (giro / dpk) * 100;
                                            const depositoPercent = (deposito / dpk) * 100;
                                            
                                            return (
                                                <>
                                                    <svg className="w-full h-full" viewBox="0 0 100 100">
                                                        <circle
                                                            cx="50"
                                                            cy="50"
                                                            r="40"
                                                            fill="transparent"
                                                            stroke="#8b5cf6"
                                                            strokeWidth="20"
                                                            strokeDasharray={`${(tabunganPercent / 100) * 251.2} 251.2`}
                                                            strokeDashoffset="0"
                                                            transform="rotate(-90 50 50)"
                                                        />
                                                        
                                                        <circle
                                                            cx="50"
                                                            cy="50"
                                                            r="40"
                                                            fill="transparent"
                                                            stroke="#f59e0b"
                                                            strokeWidth="20"
                                                            strokeDasharray={`${(giroPercent / 100) * 251.2} 251.2`}
                                                            strokeDashoffset={`${-((tabunganPercent / 100) * 251.2)}`}
                                                            transform="rotate(-90 50 50)"
                                                        />
                                                        
                                                        <circle
                                                            cx="50"
                                                            cy="50"
                                                            r="40"
                                                            fill="transparent"
                                                            stroke="#f43f5e"
                                                            strokeWidth="20"
                                                            strokeDasharray={`${(depositoPercent / 100) * 251.2} 251.2`}
                                                            strokeDashoffset={`${-(((tabunganPercent + giroPercent) / 100) * 251.2)}`}
                                                            transform="rotate(-90 50 50)"
                                                        />
                                                        
                                                        <circle cx="50" cy="50" r="30" fill="white" />
                                                    </svg>
                                                    
                                                    <div className="absolute inset-0 flex items-center justify-center">
                                                        <div className="text-center">
                                                            <p className="text-lg font-bold text-gray-900">
                                                                {formatForPerformanceCard(dpk)}
                                                            </p>
                                                            <p className="text-xs text-gray-600">Total DPK</p>
                                                        </div>
                                                    </div>
                                                </>
                                            );
                                        }
                                        
                                        return (
                                            <div className="w-full h-full rounded-full bg-gray-100 flex items-center justify-center">
                                                <p className="text-gray-500 text-xs">No data</p>
                                            </div>
                                        );
                                    })()}
                                </div>
                                
                                <div className="w-full">
                                    <div className="space-y-2">
                                        {(() => {
                                            const periodData = dpkData.historical.find(hist => hist.period === selectedPeriod);
                                            
                                            if (!periodData) {
                                                return <p className="text-gray-500 text-xs">No data available</p>;
                                            }
                                            
                                            const dpk = periodData.dpk || 1;
                                            const tabungan = periodData.tabungan || 0;
                                            const giro = periodData.giro || 0;
                                            const deposito = periodData.deposito || 0;
                                            
                                            const items = [
                                                { 
                                                    name: 'Tabungan', 
                                                    value: tabungan, 
                                                    percent: (tabungan / dpk) * 100,
                                                    color: 'bg-violet-500',
                                                    icon: <Coins className="w-3 h-3" />
                                                },
                                                { 
                                                    name: 'Giro', 
                                                    value: giro, 
                                                    percent: (giro / dpk) * 100,
                                                    color: 'bg-amber-500',
                                                    icon: <CreditCard className="w-3 h-3" />
                                                },
                                                { 
                                                    name: 'Deposito', 
                                                    value: deposito, 
                                                    percent: (deposito / dpk) * 100,
                                                    color: 'bg-rose-500',
                                                    icon: <Landmark className="w-3 h-3" />
                                                }
                                            ];
                                            
                                            return items.map((item, index) => (
                                                <div key={index} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg">
                                                    <div className="flex items-center">
                                                        <div className={`w-2 h-2 rounded-full ${item.color} mr-2`}></div>
                                                        <div className="flex items-center text-xs text-gray-700">
                                                            {item.icon}
                                                            <span className="ml-1">{item.name}</span>
                                                        </div>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="text-xs font-medium text-gray-900">
                                                            {formatNumber(item.value)}
                                                        </p>
                                                        <p className="text-xs text-gray-500">
                                                            {item.percent.toFixed(1)}%
                                                        </p>
                                                    </div>
                                                </div>
                                            ));
                                        })()}
                                    </div>
                                </div>
                                
                                <div className="mt-4 pt-4 border-t border-gray-100 w-full">
                                    <div className="text-xs text-gray-600">
                                        <p className="text-xs text-gray-500">
                                            Data periode: {selectedPeriod}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Tabel Data Historis */}
            <div className="mb-5 sm:mb-8">
                <div className="bg-white rounded-xl sm:rounded-2xl shadow-lg overflow-hidden">
                    <div className="px-3.5 py-3 sm:px-6 sm:py-4 border-b border-gray-200 bg-gradient-to-r from-gray-50 to-gray-100">
                        <div className="flex justify-between items-center gap-2">
                            <h2 className="text-base sm:text-xl font-bold text-gray-900 flex items-center gap-2 min-w-0">
                                <DollarSign className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-500 shrink-0" />
                                <span className="truncate">Data Historis DPK {selectedPeriod}</span>
                            </h2>
                            <div className="text-xs sm:text-sm text-gray-500 shrink-0">
                                {dpkData.historical.length} periode
                            </div>
                        </div>
                    </div>
                    
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="sticky left-0 z-10 bg-gray-50 px-3 py-2.5 sm:px-6 sm:py-3 text-left text-[11px] sm:text-xs font-medium text-gray-500 uppercase tracking-wider shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                                        Item
                                    </th>
                                    {dpkData.historical.map((item, index) => (
                                        <th key={index} className="px-2.5 py-2.5 sm:px-6 sm:py-3 text-left text-[11px] sm:text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                                            {item.period}
                                        </th>
                                    ))}
                                    <th className="px-2.5 py-2.5 sm:px-6 sm:py-3 text-left text-[11px] sm:text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                                        Growth
                                    </th>
                                    <th className="px-2.5 py-2.5 sm:px-6 sm:py-3 text-left text-[11px] sm:text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                                        Δ MTD
                                    </th>
                                    <th className="px-2.5 py-2.5 sm:px-6 sm:py-3 text-left text-[11px] sm:text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                                        Δ YTD
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {[
                                    { key: 'dpk', label: 'DPK' },
                                    { key: 'tabungan', label: 'Tabungan' },
                                    { key: 'giro', label: 'Giro' },
                                    { key: 'deposito', label: 'Deposito' },
                                    { key: 'casa', label: 'CASA' },
                                ].map((row) => {
                                    const currentIndex = dpkData.historical.findIndex(item => item.period === selectedPeriod);
                                    
                                    if (currentIndex === -1) return null;
                                    
                                    const currentData = dpkData.historical[currentIndex];
                                    const baselineData = getYtdBaselineItem(dpkData.historical, currentData.period);
                                    const previousData = currentIndex > 0 ? dpkData.historical[currentIndex - 1] : null;
                                    
                                    const currentValue = currentData[row.key];
                                    const baselineValue = baselineData?.[row.key] || 0;
                                    const previousValue = previousData?.[row.key] || 0;
                                    
                                    const totalGrowth = baselineValue !== 0 ? ((currentValue - baselineValue) / baselineValue) * 100 : 0;
                                    const mtdDelta = previousData ? currentValue - previousValue : 0;
                                    const ytdDelta = baselineData ? currentValue - baselineValue : 0;

                                    return (
                                        <tr key={row.key} className="hover:bg-gray-50">
                                            <td className="sticky left-0 z-10 bg-white px-3 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm font-medium text-gray-900 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                                                {row.label}
                                            </td>
                                            {dpkData.historical.map((item, index) => (
                                                <td key={index} className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 tabular-nums">
                                                    {formatNumber(item[row.key])}
                                                </td>
                                            ))}
                                            <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap tabular-nums">
                                                <span className={`inline-flex items-center text-xs sm:text-sm ${getTrendColor(totalGrowth)}`}>
                                                    {getTrendIcon(totalGrowth)}
                                                    {`${totalGrowth.toFixed(2)}%`}
                                                </span>
                                            </td>
                                            <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 tabular-nums">
                                                {formatNumber(mtdDelta)}
                                            </td>
                                            <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 tabular-nums">
                                                {formatNumber(ytdDelta)}
                                            </td>
                                        </tr>
                                    );
                                })}
                                <tr className="hover:bg-gray-50">
                                    <td className="sticky left-0 z-10 bg-white px-3 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm font-medium text-gray-900 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                                        % CASA
                                    </td>
                                    {dpkData.historical.map((item, index) => {
                                        const casaValue = item.casa || 0;
                                        const dpkValue = item.dpk || 0;
                                        const casaPercentage = dpkValue !== 0 ? (casaValue / dpkValue) * 100 : 0;
                                        
                                        return (
                                            <td key={index} className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 tabular-nums">
                                                {casaPercentage.toFixed(2)}%
                                            </td>
                                        );
                                    })}
                                    <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">-</td>
                                    <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">-</td>
                                    <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">-</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* Tabel Target */}
            <div>
                <div className="bg-white rounded-xl sm:rounded-2xl shadow-lg overflow-hidden">
                    <div className="px-3.5 py-3 sm:px-6 sm:py-4 border-b border-gray-200 bg-gradient-to-r from-gray-50 to-gray-100">
                        <div className="flex justify-between items-center gap-2">
                            <h2 className="text-base sm:text-xl font-bold text-gray-900 flex items-center gap-2 min-w-0">
                                <PieChart className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-500 shrink-0" />
                                <span className="truncate">TARGET DPK</span>
                            </h2>
                            <div className="text-xs sm:text-sm text-gray-500 shrink-0">
                                {selectedPeriod}
                            </div>
                        </div>
                    </div>
                    
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="sticky left-0 z-10 bg-gray-50 px-3 py-2.5 sm:px-6 sm:py-3 text-left text-[11px] sm:text-xs font-medium text-gray-500 uppercase tracking-wider shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">Item</th>
                                    <th className="px-2.5 py-2.5 sm:px-6 sm:py-3 text-left text-[11px] sm:text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                                        Growth
                                    </th>
                                    <th className="px-2.5 py-2.5 sm:px-6 sm:py-3 text-left text-[11px] sm:text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                                        Posisi
                                    </th>
                                    <th className="px-2.5 py-2.5 sm:px-6 sm:py-3 text-left text-[11px] sm:text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                                        Ach Posisi
                                    </th>
                                    <th className="px-2.5 py-2.5 sm:px-6 sm:py-3 text-left text-[11px] sm:text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                                        GAP
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {dpkData.targets.map((item, index) => {
                                    const actualData = dpkData.historical.find(hist => hist.period === selectedPeriod);
                                    let actualValue = 0;
                                    
                                    switch(item.name) {
                                        case 'DPK': actualValue = actualData ? actualData.dpk : 0; break;
                                        case 'Tabungan': actualValue = actualData ? actualData.tabungan : 0; break;
                                        case 'Giro': actualValue = actualData ? actualData.giro : 0; break;
                                        case 'Deposito': actualValue = actualData ? actualData.deposito : 0; break;
                                        case 'CASA': actualValue = actualData ? actualData.casa : 0; break;
                                    }
                                    
                                    const targetValue = item.target;
                                    const positionValue = item.position;
                                    const actualValueNum = actualValue;
                                    
                                    const achievementValue = positionValue !== 0 
                                        ? (actualValueNum / positionValue) * 100 
                                        : 0;
                                    
                                    const gapValue = actualValueNum - positionValue;
                                    
                                    return (
                                        <tr key={index} className="hover:bg-gray-50">
                                            <td className="sticky left-0 z-10 bg-white px-3 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm font-medium text-gray-900 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                                                {item.name}
                                            </td>
                                            <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 tabular-nums">
                                                {targetValue > 0 ? formatNumber(targetValue) : '-'}
                                            </td>
                                            <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 tabular-nums">
                                                {formatNumber(positionValue)}
                                            </td>
                                            <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap tabular-nums">
                                                <span className={`inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-medium ${getAchievementColor(achievementValue)}`}>
                                                    {achievementValue.toFixed(1)}%
                                                </span>
                                            </td>
                                            <td className={`px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm font-medium tabular-nums ${
                                                gapValue < 0 ? 'text-red-600' : 'text-emerald-600'
                                            }`}>
                                                {gapValue < 0 
                                                    ? `(${formatNumber(Math.abs(gapValue))})`
                                                    : gapValue === 0 
                                                        ? '0' 
                                                        : formatNumber(gapValue)
                                                }
                                            </td>
                                        </tr>
                                    );
                                })}
                                <tr className="hover:bg-gray-50">
                                    <td className="sticky left-0 z-10 bg-white px-3 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm font-medium text-gray-900 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                                        % CASA
                                    </td>
                                    <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">-</td>
                                    <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm font-medium text-gray-900 tabular-nums">
                                        {(() => {
                                            const dpkItem = dpkData.targets.find(item => item.name === 'DPK');
                                            const casaItem = dpkData.targets.find(item => item.name === 'CASA');
                                            
                                            if (dpkItem && casaItem && dpkItem.position !== 0) {
                                                const casaPercentage = (casaItem.position / dpkItem.position) * 100;
                                                return `${casaPercentage.toFixed(2)}%`;
                                            }
                                            return '-';
                                        })()}
                                    </td>
                                    <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">-</td>
                                    <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">-</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    
                    <div className="px-3.5 py-2.5 sm:px-6 sm:py-3 bg-emerald-50 text-xs text-gray-600 border-t border-gray-200">
                        <div className="flex justify-between items-center gap-2">
                            <span>Data periode {selectedPeriod}</span>
                            <span className="text-emerald-700 font-medium">
                                {selectedPeriod && selectedPeriod.startsWith('31-Dec') ? 'Target Akhir Tahun' : 'Target Periode'}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
};

export default DashboardDPK;