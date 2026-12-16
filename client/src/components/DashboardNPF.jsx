import React, { useState, useEffect } from 'react';
import authService from '../services/auth';
import { 
  DollarSign, 
  TrendingUp, 
  TrendingDown,
  BarChart3,
  LineChart,
  PieChart,
  Home,
  Car,
  Briefcase,
  Users,
  Gem,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import { sortByPeriodAsc, getYtdBaselineItem, parsePeriodDate } from '../utils/periodUtils';

const DashboardNPF = ({ user, dashboardData }) => {
    const [npfLoading, setNpfLoading] = useState(false);
    const [selectedPeriod, setSelectedPeriod] = useState('');
    const [npfData, setNpfData] = useState({
        historical: []
    });
    const [pbyData, setPbyData] = useState({
        historical: []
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

    // Load semua data (NPF dan PBY)
    useEffect(() => {
        const loadAllData = async () => {
            try {
                // Load NPF data
                const npfResponse = await authService.getNPFData();
                if (npfResponse.success) {
                    processNpfData(npfResponse.data);
                } else {
                    setError(npfResponse.error);
                }

                // Load PBY data
                const pbyResponse = await authService.getPBYData();
                if (pbyResponse.success) {
                    processPbyData(pbyResponse.data);
                } else {
                    console.error('Gagal memuat data PBY:', pbyResponse.error);
                    // Bisa tambahkan error handling khusus untuk PBY jika perlu
                }
            } catch (error) {
                console.error('Failed to load dashboard data:', error);
                setError('Gagal memuat data dashboard');
            }
        };

        loadAllData();
    }, []);

    // Process NPF data
    const processNpfData = (dataFromBackend) => {
        const sortedData = sortByPeriodAsc(dataFromBackend);

        const historicalData = sortedData.map(item => ({
            period: item.period,
            // Main values
            npf: toNumber(item.npf),
            cfg: toNumber(item.cfg),
            pwg: toNumber(item.pwg),
            // Segment values
            griya: toNumber(item.griya),
            oto: toNumber(item.oto),
            mitraguna: toNumber(item.mitraguna),
            pensiun: toNumber(item.pensiun),
            cicil_emas: toNumber(item.cicil_emas),
            notes: item.notes || ''
        }));

        setNpfData({
            historical: historicalData
        });

        // Set selected period to latest if not set
        if (historicalData.length > 0 && !selectedPeriod) {
            setSelectedPeriod(historicalData[historicalData.length - 1].period);
        }
    };

    // Process PBY data
    const processPbyData = (dataFromBackend) => {
        const sortedData = sortByPeriodAsc(dataFromBackend);

        const historicalData = sortedData.map(item => ({
            period: item.period,
            // PBY values
            pby: toNumber(item.pby),
            cfg: toNumber(item.cfg),
            pwg: toNumber(item.pwg),
            // Segment values (untuk kemungkinan perhitungan lain)
            griya: toNumber(item.griya),
            oto: toNumber(item.oto),
            mitraguna: toNumber(item.mitraguna),
            pensiun: toNumber(item.pensiun),
            cicil_emas: toNumber(item.cicil_emas)
        }));

        setPbyData({
            historical: historicalData
        });
    };

    // Helper untuk mendapatkan data PBY berdasarkan periode (fallback bulan/tahun sama)
    const getPbyDataByPeriod = (period) => {
        const exact = pbyData.historical.find(item => item.period === period);
        if (exact) return exact;
        const targetDate = parsePeriodDate(period);
        if (targetDate.getTime() <= 0) return null;
        return [...pbyData.historical].reverse().find(item => {
            const d = parsePeriodDate(item.period);
            return d.getFullYear() === targetDate.getFullYear() && d.getMonth() === targetDate.getMonth();
        }) || null;
    };

    // Hitung persentase NPF vs PBY (NPF Ratio)
    const calculateNPFRatio = (npfValue, pbyValue) => {
        if (!pbyValue || pbyValue === 0) return 0;
        return (npfValue / pbyValue) * 100;
    };

    // Update data ketika selectedPeriod berubah
    useEffect(() => {
        if (npfData.historical.length > 0) {
            // Tidak perlu memproses ulang, cukup trigger re-render
        }
    }, [selectedPeriod]);

    // Hitung MTD
    const calculateMTD = () => {
        if (npfData.historical.length < 2) return {
            npf: 0, cfg: 0, pwg: 0,
            griya: 0, oto: 0, mitraguna: 0, pensiun: 0, cicil_emas: 0
        };
        
        const currentIndex = npfData.historical.findIndex(item => item.period === selectedPeriod);
        if (currentIndex <= 0) return {
            npf: 0, cfg: 0, pwg: 0,
            griya: 0, oto: 0, mitraguna: 0, pensiun: 0, cicil_emas: 0
        };
        
        const currentData = npfData.historical[currentIndex];
        const previousData = npfData.historical[currentIndex - 1];
        
        return {
            npf: currentData.npf - previousData.npf,
            cfg: currentData.cfg - previousData.cfg,
            pwg: currentData.pwg - previousData.pwg,
            griya: currentData.griya - previousData.griya,
            oto: currentData.oto - previousData.oto,
            mitraguna: currentData.mitraguna - previousData.mitraguna,
            pensiun: currentData.pensiun - previousData.pensiun,
            cicil_emas: currentData.cicil_emas - previousData.cicil_emas
        };
    };

    // Hitung YTD (dibandingkan akhir Desember tahun sebelumnya)
    const calculateYTD = () => {
        if (npfData.historical.length === 0) return {
            npf: 0, cfg: 0, pwg: 0,
            griya: 0, oto: 0, mitraguna: 0, pensiun: 0, cicil_emas: 0
        };
        
        const currentData = npfData.historical.find(item => item.period === selectedPeriod);
        const baselineData = currentData ? getYtdBaselineItem(npfData.historical, currentData.period) : null;
        
        if (!currentData || !baselineData) return {
            npf: 0, cfg: 0, pwg: 0,
            griya: 0, oto: 0, mitraguna: 0, pensiun: 0, cicil_emas: 0
        };
        
        return {
            npf: currentData.npf - baselineData.npf,
            cfg: currentData.cfg - baselineData.cfg,
            pwg: currentData.pwg - baselineData.pwg,
            griya: currentData.griya - baselineData.griya,
            oto: currentData.oto - baselineData.oto,
            mitraguna: currentData.mitraguna - baselineData.mitraguna,
            pensiun: currentData.pensiun - baselineData.pensiun,
            cicil_emas: currentData.cicil_emas - baselineData.cicil_emas
        };
    };

    // Refresh semua data
    const handleRefresh = async () => {
        setNpfLoading(true);
        try {
            // Refresh NPF data
            const npfResponse = await authService.getNPFData();
            if (npfResponse.success) {
                processNpfData(npfResponse.data);
            } else {
                setError(npfResponse.error);
            }

            // Refresh PBY data
            const pbyResponse = await authService.getPBYData();
            if (pbyResponse.success) {
                processPbyData(pbyResponse.data);
            }
        } catch (error) {
            console.error('Failed to refresh data:', error);
            setError('Gagal merefresh data');
        } finally {
            setNpfLoading(false);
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

    // Helper functions (untuk NPF, naik = merah, turun = hijau, 0 = netral)
    const getTrendIcon = (value) => {
        return value >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />;
    };

    const getTrendColor = (value) => {
        if (value === 0) return 'text-slate-400';
        return value > 0 ? 'text-red-500' : 'text-emerald-500';
    };

    // Get icon for each segment
    const getSegmentIcon = (segmentName) => {
        switch(segmentName) {
            case 'NPF': return <AlertTriangle className="w-5 h-5" />;
            case 'CFG': return <BarChart3 className="w-5 h-5" />;
            case 'PWG': return <Gem className="w-5 h-5" />;
            case 'Griya': return <Home className="w-5 h-5" />;
            case 'Oto': return <Car className="w-5 h-5" />;
            case 'Mitraguna': return <Briefcase className="w-5 h-5" />;
            case 'Pensiun': return <Users className="w-5 h-5" />;
            case 'Cicil Emas': return <Gem className="w-5 h-5" />;
            default: return <AlertTriangle className="w-5 h-5" />;
        }
    };

    // Get color for each segment
    const getSegmentColor = (segmentName) => {
        switch(segmentName) {
            case 'NPF': return 'from-red-500 to-red-600';
            case 'CFG': return 'from-emerald-500 to-emerald-600';
            case 'PWG': return 'from-pink-500 to-pink-600';
            case 'Griya': return 'from-blue-500 to-blue-600';
            case 'Oto': return 'from-green-500 to-green-600';
            case 'Mitraguna': return 'from-purple-500 to-purple-600';
            case 'Pensiun': return 'from-amber-500 to-amber-600';
            case 'Cicil Emas': return 'from-pink-500 to-pink-600';
            default: return 'from-gray-500 to-gray-600';
        }
    };

    // Get performance cards - URUTAN: NPF → CFG → Griya → Oto → Mitraguna → Pensiun → PWG → Cicil Emas
    const getPerformanceCards = () => {
        const latestData = npfData.historical.find(item => item.period === selectedPeriod);
        if (!latestData) return [];

        const mtdData = calculateMTD();
        const ytdData = calculateYTD();

        return [
            {
                name: 'NPF',
                value: formatForPerformanceCard(latestData.npf),
                icon: getSegmentIcon('NPF'),
                mtd: formatForPerformanceCard(mtdData.npf),
                ytd: formatForPerformanceCard(ytdData.npf),
                mtdRaw: mtdData.npf,
                ytdRaw: ytdData.npf,
                color: getSegmentColor('NPF'),
                type: 'main'
            },
            {
                name: 'CFG',
                value: formatForPerformanceCard(latestData.cfg),
                icon: getSegmentIcon('CFG'),
                mtd: formatForPerformanceCard(mtdData.cfg),
                ytd: formatForPerformanceCard(ytdData.cfg),
                mtdRaw: mtdData.cfg,
                ytdRaw: ytdData.cfg,
                color: getSegmentColor('CFG'),
                type: 'sub'
            },
            {
                name: 'Griya',
                value: formatForPerformanceCard(latestData.griya),
                icon: getSegmentIcon('Griya'),
                mtd: formatForPerformanceCard(mtdData.griya),
                ytd: formatForPerformanceCard(ytdData.griya),
                mtdRaw: mtdData.griya,
                ytdRaw: ytdData.griya,
                color: getSegmentColor('Griya'),
                type: 'segment'
            },
            {
                name: 'Oto',
                value: formatForPerformanceCard(latestData.oto),
                icon: getSegmentIcon('Oto'),
                mtd: formatForPerformanceCard(mtdData.oto),
                ytd: formatForPerformanceCard(ytdData.oto),
                mtdRaw: mtdData.oto,
                ytdRaw: ytdData.oto,
                color: getSegmentColor('Oto'),
                type: 'segment'
            },
            {
                name: 'Mitraguna',
                value: formatForPerformanceCard(latestData.mitraguna),
                icon: getSegmentIcon('Mitraguna'),
                mtd: formatForPerformanceCard(mtdData.mitraguna),
                ytd: formatForPerformanceCard(ytdData.mitraguna),
                mtdRaw: mtdData.mitraguna,
                ytdRaw: ytdData.mitraguna,
                color: getSegmentColor('Mitraguna'),
                type: 'segment'
            },
            {
                name: 'Pensiun',
                value: formatForPerformanceCard(latestData.pensiun),
                icon: getSegmentIcon('Pensiun'),
                mtd: formatForPerformanceCard(mtdData.pensiun),
                ytd: formatForPerformanceCard(ytdData.pensiun),
                mtdRaw: mtdData.pensiun,
                ytdRaw: ytdData.pensiun,
                color: getSegmentColor('Pensiun'),
                type: 'segment'
            },
            {
                name: 'PWG',
                value: formatForPerformanceCard(latestData.pwg),
                icon: getSegmentIcon('PWG'),
                mtd: formatForPerformanceCard(mtdData.pwg),
                ytd: formatForPerformanceCard(ytdData.pwg),
                mtdRaw: mtdData.pwg,
                ytdRaw: ytdData.pwg,
                color: getSegmentColor('PWG'),
                type: 'sub'
            },
            {
                name: 'Cicil Emas',
                value: formatForPerformanceCard(latestData.cicil_emas),
                icon: getSegmentIcon('Cicil Emas'),
                mtd: formatForPerformanceCard(mtdData.cicil_emas),
                ytd: formatForPerformanceCard(ytdData.cicil_emas),
                mtdRaw: mtdData.cicil_emas,
                ytdRaw: ytdData.cicil_emas,
                color: getSegmentColor('Cicil Emas'),
                type: 'segment'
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
                            <AlertTriangle className="w-5 h-5 sm:w-6 sm:h-6 text-red-500 shrink-0" />
                            <span className="truncate">Dashboard Period NPF</span>
                        </h2>
                        <div className="flex items-center gap-2 shrink-0">
                            <div className="hidden sm:block text-sm text-gray-500">
                                Pilih periode untuk melihat data
                            </div>
                            <button
                                onClick={handleRefresh}
                                aria-label="Refresh data NPF"
                                className="inline-flex items-center justify-center p-2 sm:px-3 sm:py-1.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                                disabled={npfLoading}
                            >
                                <RefreshCw className={`w-4 h-4 ${npfLoading ? 'animate-spin' : ''}`} />
                            </button>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 sm:gap-3">
                        {npfData.historical.map((item) => (
                            <button
                                key={item.period}
                                onClick={() => setSelectedPeriod(item.period)}
                                className={`px-3 py-2 sm:px-5 sm:py-2.5 rounded-lg sm:rounded-xl text-xs sm:text-sm font-medium text-center transition-all duration-200 whitespace-nowrap ${
                                    selectedPeriod === item.period
                                        ? 'bg-gradient-to-r from-red-500 to-orange-500 text-white shadow-md sm:shadow-lg'
                                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                }`}
                            >
                                {item.period}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Performance Cards - URUTAN: NPF → CFG → Griya → Oto → Mitraguna → Pensiun → PWG → Cicil Emas */}
            <div className="mb-5 sm:mb-8">
                <h2 className="text-base sm:text-xl font-bold text-gray-900 mb-3 sm:mb-6 flex items-center gap-2">
                    <LineChart className="w-5 h-5 sm:w-6 sm:h-6 text-red-500 shrink-0" />
                    <span>Kinerja NPF {selectedPeriod}</span>
                </h2>
                
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 sm:gap-6">
                    <div className="lg:col-span-3 grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4 lg:gap-6">
                        {performanceCards.map((item, index) => (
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
                                                    <div className="text-red-500">
                                                        {item.icon}
                                                    </div>
                                                </div>
                                                <h3 className="text-xs sm:text-base lg:text-lg font-bold text-gray-900 leading-tight">{item.name}</h3>
                                            </div>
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
                        ))}
                    </div>
                    
                    {/* Pie Chart - Komposisi NPF per Segment */}
                    <div className="bg-white rounded-xl sm:rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
                        <div className="h-1.5 sm:h-2 bg-gradient-to-r from-red-500 to-red-600"></div>
                        <div className="p-3.5 sm:p-6">
                            <h3 className="text-base sm:text-lg font-bold text-gray-900 mb-3 sm:mb-4 flex items-center gap-2">
                                <PieChart className="w-4 h-4 sm:w-5 sm:h-5 text-red-500 shrink-0" />
                                <span>Komposisi NPF</span>
                            </h3>
                            
                            <div className="flex flex-col items-center">
                                <div className="relative w-24 h-24 sm:w-32 sm:h-32 mb-3 sm:mb-4">
                                    {(() => {
                                        const periodData = npfData.historical.find(hist => hist.period === selectedPeriod);
                                        
                                        if (periodData) {
                                            const npfValue = periodData.npf || 0;
                                            
                                            // Jika npfValue = 0, tampilkan lingkaran kosong dengan angka 0
                                            if (npfValue === 0) {
                                                return (
                                                    <div className="w-full h-full rounded-full bg-gray-100 flex items-center justify-center">
                                                        <div className="text-center">
                                                            <p className="text-lg font-bold text-gray-900">0</p>
                                                            <p className="text-xs text-gray-600">Total NPF</p>
                                                        </div>
                                                    </div>
                                                );
                                            }
                                            
                                            const segments = [
                                                { name: 'Griya', value: periodData.griya || 0, color: '#3b82f6' },
                                                { name: 'Oto', value: periodData.oto || 0, color: '#10b981' },
                                                { name: 'Mitraguna', value: periodData.mitraguna || 0, color: '#8b5cf6' },
                                                { name: 'Pensiun', value: periodData.pensiun || 0, color: '#f59e0b' },
                                                { name: 'Cicil Emas', value: periodData.cicil_emas || 0, color: '#ec4899' }
                                            ];
                                            
                                            // Calculate percentages
                                            const percentages = segments.map(seg => ({
                                                ...seg,
                                                percent: (seg.value / npfValue) * 100
                                            }));
                                            
                                            // Calculate stroke dasharray
                                            let accumulatedOffset = 0;
                                            const strokeSegments = percentages.map(seg => {
                                                const strokeLength = (seg.percent / 100) * 251.2; // 2 * π * 40
                                                const segment = {
                                                    ...seg,
                                                    strokeLength,
                                                    dashOffset: accumulatedOffset
                                                };
                                                accumulatedOffset += strokeLength;
                                                return segment;
                                            });
                                            
                                            return (
                                                <>
                                                    <svg className="w-full h-full" viewBox="0 0 100 100">
                                                        {strokeSegments.map((seg, index) => (
                                                            <circle
                                                                key={index}
                                                                cx="50"
                                                                cy="50"
                                                                r="40"
                                                                fill="transparent"
                                                                stroke={seg.color}
                                                                strokeWidth="20"
                                                                strokeDasharray={`${seg.strokeLength} 251.2`}
                                                                strokeDashoffset={`${-seg.dashOffset}`}
                                                                transform="rotate(-90 50 50)"
                                                            />
                                                        ))}
                                                        <circle cx="50" cy="50" r="30" fill="white" />
                                                    </svg>
                                                    
                                                    <div className="absolute inset-0 flex items-center justify-center">
                                                        <div className="text-center">
                                                            <p className="text-lg font-bold text-gray-900">
                                                                {formatForPerformanceCard(npfValue)}
                                                            </p>
                                                            <p className="text-xs text-gray-600">Total NPF</p>
                                                        </div>
                                                    </div>
                                                </>
                                            );
                                        }
                                        
                                        // Jika tidak ada periodData (periode belum dipilih atau tidak ada data)
                                        return (
                                            <div className="w-full h-full rounded-full bg-gray-100 flex items-center justify-center">
                                                <div className="text-center">
                                                    <p className="text-lg font-bold text-gray-900">0</p>
                                                    <p className="text-xs text-gray-600">Total NPF</p>
                                                </div>
                                            </div>
                                        );
                                    })()}
                                </div>
                                
                                <div className="w-full">
                                    <div className="space-y-2">
                                        {(() => {
                                            const periodData = npfData.historical.find(hist => hist.period === selectedPeriod);
                                            
                                            if (!periodData) {
                                                return <p className="text-gray-500 text-xs">No data available</p>;
                                            }
                                            
                                            const npfValue = periodData.npf || 0;
                                            
                                            // Jika npfValue = 0, tampilkan semua segment dengan nilai 0
                                            const segments = [
                                                { 
                                                    name: 'Griya', 
                                                    value: periodData.griya || 0, 
                                                    color: 'bg-blue-500',
                                                    icon: <Home className="w-3 h-3" />
                                                },
                                                { 
                                                    name: 'Oto', 
                                                    value: periodData.oto || 0, 
                                                    color: 'bg-green-500',
                                                    icon: <Car className="w-3 h-3" />
                                                },
                                                { 
                                                    name: 'Mitraguna', 
                                                    value: periodData.mitraguna || 0, 
                                                    color: 'bg-purple-500',
                                                    icon: <Briefcase className="w-3 h-3" />
                                                },
                                                { 
                                                    name: 'Pensiun', 
                                                    value: periodData.pensiun || 0, 
                                                    color: 'bg-amber-500',
                                                    icon: <Users className="w-3 h-3" />
                                                },
                                                { 
                                                    name: 'Cicil Emas', 
                                                    value: periodData.cicil_emas || 0, 
                                                    color: 'bg-pink-500',
                                                    icon: <Gem className="w-3 h-3" />
                                                }
                                            ];
                                            
                                            return segments.map((item, index) => (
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
                                                            {npfValue !== 0 ? ((item.value / npfValue) * 100).toFixed(1) : '0.0'}%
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

            {/* Tabel Data Historis - URUTAN: NPF → CFG → Griya → Oto → Mitraguna → Pensiun → PWG → Cicil Emas */}
            <div className="mb-5 sm:mb-8">
                <div className="bg-white rounded-xl sm:rounded-2xl shadow-lg overflow-hidden">
                    <div className="px-3.5 py-3 sm:px-6 sm:py-4 border-b border-gray-200 bg-gradient-to-r from-gray-50 to-gray-100">
                        <div className="flex justify-between items-center gap-2">
                            <h2 className="text-base sm:text-xl font-bold text-gray-900 flex items-center gap-2 min-w-0">
                                <AlertTriangle className="w-5 h-5 sm:w-6 sm:h-6 text-red-500 shrink-0" />
                                <span className="truncate">Data Historis NPF {selectedPeriod}</span>
                            </h2>
                            <div className="text-xs sm:text-sm text-gray-500 shrink-0">
                                {npfData.historical.length} periode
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
                                    {npfData.historical.map((item, index) => (
                                        <th key={index} className="px-2.5 py-2.5 sm:px-6 sm:py-3 text-left text-[11px] sm:text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                                            {item.period}
                                        </th>
                                    ))}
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
                                    { key: 'npf', label: 'NPF', type: 'main' },
                                    { key: 'cfg', label: 'CFG', type: 'sub' },
                                    { key: 'griya', label: 'Griya', type: 'segment' },
                                    { key: 'oto', label: 'Oto', type: 'segment' },
                                    { key: 'mitraguna', label: 'Mitraguna', type: 'segment' },
                                    { key: 'pensiun', label: 'Pensiun', type: 'segment' },
                                    { key: 'pwg', label: 'PWG', type: 'sub' },
                                    { key: 'cicil_emas', label: 'Cicil Emas', type: 'segment' },
                                ].map((row) => {
                                    const currentIndex = npfData.historical.findIndex(item => item.period === selectedPeriod);
                                    
                                    if (currentIndex === -1) return null;
                                    
                                    const currentData = npfData.historical[currentIndex];
                                    const baselineData = getYtdBaselineItem(npfData.historical, currentData.period);
                                    const previousData = currentIndex > 0 ? npfData.historical[currentIndex - 1] : null;
                                    
                                    // Helper function to get value based on label
                                    const getValue = (label, data) => {
                                        switch(label) {
                                            case 'NPF': return data.npf || 0;
                                            case 'CFG': return data.cfg || 0;
                                            case 'Griya': return data.griya || 0;
                                            case 'Oto': return data.oto || 0;
                                            case 'Mitraguna': return data.mitraguna || 0;
                                            case 'Pensiun': return data.pensiun || 0;
                                            case 'PWG': return data.pwg || 0;
                                            case 'Cicil Emas': return data.cicil_emas || 0;
                                            default: return 0;
                                        }
                                    };
                                    
                                    const currentValue = getValue(row.label, currentData);
                                    const baselineValue = baselineData ? getValue(row.label, baselineData) : 0;
                                    const previousValue = previousData ? getValue(row.label, previousData) : 0;
                                    
                                    const mtdDelta = previousData ? currentValue - previousValue : 0;
                                    const ytdDelta = baselineData ? currentValue - baselineValue : 0;

                                    return (
                                        <tr key={row.key} className="hover:bg-gray-50">
                                            <td className="sticky left-0 z-10 bg-white px-3 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm font-medium text-gray-900 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                                                {row.label}
                                            </td>
                                            {npfData.historical.map((item, index) => (
                                                <td key={index} className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 tabular-nums">
                                                    {formatNumber(getValue(row.label, item))}
                                                </td>
                                            ))}
                                            <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 tabular-nums">
                                                {formatNumber(mtdDelta)}
                                            </td>
                                            <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 tabular-nums">
                                                {formatNumber(ytdDelta)}
                                            </td>
                                        </tr>
                                    );
                                })}
                                
                                {/* Row % NPF Ratio - Auto Calculated: NPF / PBY * 100% */}
                                <tr className="hover:bg-gray-50 bg-gray-50/50">
                                    <td className="sticky left-0 z-10 bg-gray-50 px-3 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm font-medium text-gray-900 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                                        % NPF Retail
                                    </td>
                                    {npfData.historical.map((npfItem, index) => {
                                        const pbyItem = getPbyDataByPeriod(npfItem.period);
                                        const npfValue = npfItem.npf || 0;
                                        const pbyValue = pbyItem?.pby || 0;
                                        const percentage = calculateNPFRatio(npfValue, pbyValue);
                                        
                                        return (
                                            <td key={index} className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 tabular-nums">
                                                {percentage.toFixed(2)}%
                                            </td>
                                        );
                                    })}
                                    <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">-</td>
                                    <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">-</td>
                                </tr>
                                
                                {/* Row % CFG Ratio - Auto Calculated: CFG(NPF) / CFG(PBY) * 100% */}
                                <tr className="hover:bg-gray-50 bg-gray-50/50">
                                    <td className="sticky left-0 z-10 bg-gray-50 px-3 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm font-medium text-gray-900 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                                        % CFG
                                    </td>
                                    {npfData.historical.map((npfItem, index) => {
                                        const pbyItem = getPbyDataByPeriod(npfItem.period);
                                        const cfgNpfValue = npfItem.cfg || 0;
                                        const cfgPbyValue = pbyItem?.cfg || 0;
                                        const percentage = calculateNPFRatio(cfgNpfValue, cfgPbyValue);
                                        
                                        return (
                                            <td key={index} className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 tabular-nums">
                                                {percentage.toFixed(2)}%
                                            </td>
                                        );
                                    })}
                                    <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">-</td>
                                    <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">-</td>
                                </tr>
                                
                                {/* Row % PWG Ratio - Auto Calculated: PWG(NPF) / PWG(PBY) * 100% */}
                                <tr className="hover:bg-gray-50 bg-gray-50/50">
                                    <td className="sticky left-0 z-10 bg-gray-50 px-3 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm font-medium text-gray-900 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                                        % PWG
                                    </td>
                                    {npfData.historical.map((npfItem, index) => {
                                        const pbyItem = getPbyDataByPeriod(npfItem.period);
                                        const pwgNpfValue = npfItem.pwg || 0;
                                        const pwgPbyValue = pbyItem?.pwg || 0;
                                        const percentage = calculateNPFRatio(pwgNpfValue, pwgPbyValue);
                                        
                                        return (
                                            <td key={index} className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 tabular-nums">
                                                {percentage.toFixed(2)}%
                                            </td>
                                        );
                                    })}
                                    <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">-</td>
                                    <td className="px-2.5 py-2.5 sm:px-6 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">-</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* Error Display */}
            {error && (
                <div className="mb-6">
                    <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                        <div className="flex items-center">
                            <div className="flex-shrink-0">
                                <svg className="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                                </svg>
                            </div>
                            <div className="ml-3">
                                <h3 className="text-sm font-medium text-red-800">Error</h3>
                                <div className="mt-1 text-sm text-red-700">
                                    <p>{error}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default DashboardNPF;