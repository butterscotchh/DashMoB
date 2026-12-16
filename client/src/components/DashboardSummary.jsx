import React, { useState, useEffect, useRef } from 'react';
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
  Coins,
  CreditCard,
  Landmark,
  AlertTriangle,
  Wallet,
  Banknote,
  Building2,
  Gem as GemIcon,
  Download,
  ChevronDown,
  FileImage,
  FileText
} from 'lucide-react';
import { sortByPeriodAsc, getYtdBaselineItem, parsePeriodDate } from '../utils/periodUtils';

const DashboardSummary = () => {
    const landscapeExportRef = useRef(null);
    const exportMenuRef = useRef(null);
    const [loading, setLoading] = useState(false);
    const [exportingFormat, setExportingFormat] = useState(null);
    const [showExportMenu, setShowExportMenu] = useState(false);
    const [error, setError] = useState('');
    const [latestPeriod, setLatestPeriod] = useState('');
    
    // Data dari semua dashboard
    const [dpkData, setDpkData] = useState({ historical: [], targets: [] });
    const [pbyData, setPbyData] = useState({ historical: [], targets: [] });
    const [kol2Data, setKol2Data] = useState({ historical: [] });
    const [npfData, setNpfData] = useState({ historical: [] });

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

    // Format untuk performance card (M/Jt/Rb)
    const formatForPerformanceCard = (num) => {
        if (num === null || num === undefined) return '-';
        
        const numberValue = toNumber(num);
        if (isNaN(numberValue)) return '-';
        
        if (numberValue === 0) return '0';
        
        const isNegative = numberValue < 0;
        const absValue = Math.abs(numberValue);
        const inBillion = absValue / 1000; // Konversi Juta ke Miliar
        
        const hasSignificantDecimal = (value, threshold = 0.05) => {
            const decimal = Math.abs(value - Math.floor(value));
            return decimal >= threshold;
        };
        
        const isAlmostInteger = (value) => {
            const decimal = Math.abs(value - Math.round(value));
            return decimal < 0.001;
        };
        
        // ≥ 100 M
        if (inBillion >= 100) {
            if (isAlmostInteger(inBillion)) {
                return `${isNegative ? '-' : ''}${Math.round(inBillion)} M`;
            } else {
                return `${isNegative ? '-' : ''}${inBillion.toFixed(1).replace('.', ',')} M`;
            }
        }
        // 10-99,9 M
        else if (inBillion >= 10) {
            const roundedToOneDecimal = Math.round(inBillion * 10) / 10;
            
            if (Math.abs(roundedToOneDecimal - Math.round(roundedToOneDecimal)) < 0.001) {
                return `${isNegative ? '-' : ''}${Math.round(roundedToOneDecimal)} M`;
            }
            else if (hasSignificantDecimal(inBillion, 0.05)) {
                return `${isNegative ? '-' : ''}${roundedToOneDecimal.toFixed(1).replace('.', ',')} M`;
            } 
            else {
                return `${isNegative ? '-' : ''}${Math.round(inBillion)} M`;
            }
        }
        // 1-9,9 M
        else if (inBillion >= 1) {
            if (isAlmostInteger(inBillion)) {
                return `${isNegative ? '-' : ''}${Math.round(inBillion)} M`;
            } 
            else if (hasSignificantDecimal(inBillion, 0.05)) {
                return `${isNegative ? '-' : ''}${inBillion.toFixed(1).replace('.', ',')} M`;
            } 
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
            if (isAlmostInteger(inMillion)) {
                return `${isNegative ? '-' : ''}${Math.round(inMillion)} Jt`;
            } 
            else if (hasSignificantDecimal(inMillion, 0.5)) {
                return `${isNegative ? '-' : ''}${inMillion.toFixed(1).replace('.', ',')} Jt`;
            } 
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

    // Load semua data
    useEffect(() => {
        const loadAllData = async () => {
            try {
                setLoading(true);
                
                let latestDpkPeriod = '';
                let latestPbyPeriod = '';

                // Load DPK data (dengan tambahan tabungan khusus)
                const dpkResponse = await authService.getDPKData();
                if (dpkResponse.success) {
                    const sortedDpk = sortByPeriodAsc(dpkResponse.data);
                    
                    const historicalDpk = sortedDpk.map(item => ({
                        period: item.period,
                        dpk: toNumber(item.dpk),
                        tabungan: toNumber(item.tabungan),
                        giro: toNumber(item.giro),
                        deposito: toNumber(item.deposito),
                        casa: toNumber(item.casa),
                        casa_percentage: toNumber(item.casa_percentage),
                        target_dpk: toNumber(item.target_dpk),
                        target_tabungan: toNumber(item.target_tabungan),
                        target_giro: toNumber(item.target_giro),
                        target_deposito: toNumber(item.target_deposito),
                        target_casa: toNumber(item.target_casa),
                        tabungan_haji: toNumber(item.tabungan_haji || 0),
                        tabungan_bisnis: toNumber(item.tabungan_bisnis || 0),
                        tabungan_emas: toNumber(item.tabungan_emas || 0)
                    }));

                    const latestDpkItem = historicalDpk[historicalDpk.length - 1];
                    const baselineDpkItem = latestDpkItem
                        ? getYtdBaselineItem(historicalDpk, latestDpkItem.period)
                        : null;

                    const targetsDpk = latestDpkItem && baselineDpkItem ? [
                        { 
                            name: 'DPK', 
                            position: baselineDpkItem.dpk + latestDpkItem.target_dpk
                        },
                        { 
                            name: 'CASA', 
                            position: baselineDpkItem.casa + latestDpkItem.target_casa
                        },
                        { 
                            name: 'Tabungan', 
                            position: baselineDpkItem.tabungan + latestDpkItem.target_tabungan
                        },
                        { 
                            name: 'Giro', 
                            position: baselineDpkItem.giro + latestDpkItem.target_giro
                        },
                        { 
                            name: 'Deposito', 
                            position: baselineDpkItem.deposito + latestDpkItem.target_deposito
                        }
                    ] : [];

                    setDpkData({
                        historical: historicalDpk,
                        targets: targetsDpk
                    });

                    if (latestDpkItem) {
                        latestDpkPeriod = latestDpkItem.period;
                    }
                }
                
                // Load PBY data
                const pbyResponse = await authService.getPBYData();
                if (pbyResponse.success) {
                    const sortedPby = sortByPeriodAsc(pbyResponse.data);

                    const historicalPby = sortedPby.map(item => ({
                        period: item.period,
                        pby: toNumber(item.pby),
                        cfg: toNumber(item.cfg),
                        pwg: toNumber(item.pwg),
                        griya: toNumber(item.griya),
                        oto: toNumber(item.oto),
                        mitraguna: toNumber(item.mitraguna),
                        pensiun: toNumber(item.pensiun),
                        cicil_emas: toNumber(item.cicil_emas),
                        target_pby: toNumber(item.target_pby),
                        target_cfg: toNumber(item.target_cfg),
                        target_pwg: toNumber(item.target_pwg),
                        target_griya: toNumber(item.target_griya),
                        target_oto: toNumber(item.target_oto),
                        target_mitraguna: toNumber(item.target_mitraguna),
                        target_pensiun: toNumber(item.target_pensiun),
                        target_cicil_emas: toNumber(item.target_cicil_emas)
                    }));

                    const latestPbyItem = historicalPby[historicalPby.length - 1];
                    const baselinePbyItem = latestPbyItem
                        ? getYtdBaselineItem(historicalPby, latestPbyItem.period)
                        : null;

                    const targetsPby = latestPbyItem && baselinePbyItem ? [
                        { 
                            name: 'PBY', 
                            position: baselinePbyItem.pby + latestPbyItem.target_pby
                        },
                        { 
                            name: 'CFG', 
                            position: baselinePbyItem.cfg + latestPbyItem.target_cfg
                        },
                        { 
                            name: 'PWG', 
                            position: baselinePbyItem.pwg + latestPbyItem.target_pwg
                        },
                        { 
                            name: 'Griya', 
                            position: baselinePbyItem.griya + latestPbyItem.target_griya
                        },
                        { 
                            name: 'Oto', 
                            position: baselinePbyItem.oto + latestPbyItem.target_oto
                        },
                        { 
                            name: 'Mitraguna', 
                            position: baselinePbyItem.mitraguna + latestPbyItem.target_mitraguna
                        },
                        { 
                            name: 'Pensiun', 
                            position: baselinePbyItem.pensiun + latestPbyItem.target_pensiun
                        },
                        { 
                            name: 'Cicil Emas', 
                            position: baselinePbyItem.cicil_emas + latestPbyItem.target_cicil_emas
                        }
                    ] : [];

                    setPbyData({
                        historical: historicalPby,
                        targets: targetsPby
                    });

                    if (latestPbyItem) {
                        latestPbyPeriod = latestPbyItem.period;
                    }
                }

                if (latestDpkPeriod && latestPbyPeriod && latestDpkPeriod !== latestPbyPeriod) {
                    setLatestPeriod(`DPK ${latestDpkPeriod} · PBY ${latestPbyPeriod}`);
                } else {
                    setLatestPeriod(latestDpkPeriod || latestPbyPeriod);
                }
                
                // Load KOL2 data
                const kol2Response = await authService.getKol2Data();
                if (kol2Response.success) {
                    const sortedKol2 = sortByPeriodAsc(kol2Response.data);

                    const historicalKol2 = sortedKol2.map(item => ({
                        period: item.period,
                        kol2: toNumber(item.kol2),
                        cfg: toNumber(item.cfg),
                        pwg: toNumber(item.pwg),
                        griya: toNumber(item.griya),
                        oto: toNumber(item.oto),
                        mitraguna: toNumber(item.mitraguna),
                        pensiun: toNumber(item.pensiun),
                        cicil_emas: toNumber(item.cicil_emas)
                    }));

                    setKol2Data({ historical: historicalKol2 });
                }
                
                // Load NPF data
                const npfResponse = await authService.getNPFData();
                if (npfResponse.success) {
                    const sortedNpf = sortByPeriodAsc(npfResponse.data);

                    const historicalNpf = sortedNpf.map(item => ({
                        period: item.period,
                        npf: toNumber(item.npf),
                        cfg: toNumber(item.cfg),
                        pwg: toNumber(item.pwg),
                        griya: toNumber(item.griya),
                        oto: toNumber(item.oto),
                        mitraguna: toNumber(item.mitraguna),
                        pensiun: toNumber(item.pensiun),
                        cicil_emas: toNumber(item.cicil_emas)
                    }));

                    setNpfData({ historical: historicalNpf });
                }
                
            } catch (error) {
                console.error('Failed to load summary data:', error);
                setError('Gagal memuat data summary');
            } finally {
                setLoading(false);
            }
        };

        loadAllData();
    }, []);

    // Helper functions
    const getTrendIcon = (value) => {
        return value >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />;
    };

    const getTrendColor = (value, inverseTrend = false) => {
        if (value === 0) return 'text-slate-400';
        if (inverseTrend) {
            return value > 0 ? 'text-red-500' : 'text-emerald-500';
        }
        return value > 0 ? 'text-emerald-500' : 'text-red-500';
    };

    const getAchievementColor = (value) => {
        const num = typeof value === 'string' 
            ? parseFloat(value.replace('%', '')) 
            : typeof value === 'number' ? value : 0;
        
        if (num >= 100) return 'text-emerald-700';
        if (num >= 95.5) return 'text-amber-700';
        return 'text-red-700';
    };

    // Get icon for each segment
    const getSegmentIcon = (segmentName) => {
        switch(segmentName) {
            case 'DPK': return <Banknote className="w-5 h-5" />;
            case 'PBY': return <TrendingUp className="w-5 h-5" />;
            case 'Kol. 2': return <LineChart className="w-5 h-5" />;
            case 'NPF': return <AlertTriangle className="w-5 h-5" />;
            case 'CFG': return <BarChart3 className="w-5 h-5" />;
            case 'PWG': return <Gem className="w-5 h-5" />;
            case 'Griya': return <Home className="w-5 h-5" />;
            case 'Oto': return <Car className="w-5 h-5" />;
            case 'Mitraguna': return <Briefcase className="w-5 h-5" />;
            case 'Pensiun': return <Users className="w-5 h-5" />;
            case 'Cicil Emas': return <Gem className="w-5 h-5" />;
            case 'CASA': return <Wallet className="w-5 h-5" />;
            case 'Tabungan': return <Coins className="w-5 h-5" />;
            case 'Giro': return <CreditCard className="w-5 h-5" />;
            case 'Deposito': return <Landmark className="w-5 h-5" />;
            case 'Tabungan Haji': return <Landmark className="w-5 h-5" />;
            case 'Tabungan Bisnis': return <Building2 className="w-5 h-5" />;
            case 'Tabungan Emas': return <GemIcon className="w-5 h-5" />;
            default: return <DollarSign className="w-5 h-5" />;
        }
    };

    // Get color for each segment
    const getSegmentColor = (segmentName) => {
        switch(segmentName) {
            case 'DPK': return 'from-blue-500 to-blue-600';
            case 'PBY': return 'from-blue-500 to-blue-600';
            case 'Kol. 2': return 'from-purple-500 to-purple-600';
            case 'NPF': return 'from-red-500 to-red-600';
            case 'CFG': return 'from-emerald-500 to-emerald-600';
            case 'PWG': return 'from-pink-500 to-pink-600';
            case 'Griya': return 'from-blue-500 to-blue-600';
            case 'Oto': return 'from-green-500 to-green-600';
            case 'Mitraguna': return 'from-purple-500 to-purple-600';
            case 'Pensiun': return 'from-amber-500 to-amber-600';
            case 'Cicil Emas': return 'from-pink-500 to-pink-600';
            case 'CASA': return 'from-emerald-500 to-emerald-600';
            case 'Tabungan': return 'from-violet-500 to-violet-600';
            case 'Giro': return 'from-amber-500 to-amber-600';
            case 'Deposito': return 'from-rose-500 to-rose-600';
            case 'Tabungan Haji': return 'from-indigo-500 to-indigo-600';
            case 'Tabungan Bisnis': return 'from-teal-500 to-teal-600';
            case 'Tabungan Emas': return 'from-yellow-500 to-yellow-600';
            default: return 'from-gray-500 to-gray-600';
        }
    };

    // Get latest data
    const getLatestData = (data) => {
        if (!data || data.historical.length === 0) return null;
        return data.historical[data.historical.length - 1];
    };

    // Get previous period data for MTD calculation
    const getPreviousPeriodData = (data) => {
        if (!data || data.historical.length < 2) return null;
        return data.historical[data.historical.length - 2];
    };

    // Calculate MTD growth (selisih nominal)
    const calculateMTD = (currentValue, previousValue) => {
        if (previousValue === null || previousValue === undefined) return 0;
        return currentValue - previousValue;
    };

    // Calculate YTD growth (selisih nominal dari awal)
    const calculateYTD = (currentValue, oldestValue) => {
        if (oldestValue === null || oldestValue === undefined) return 0;
        return currentValue - oldestValue;
    };

    // ========== Achievement = Latest / Position × 100% (1 desimal sesuai PDF) ==========
    const calculateAchievement = (latest, position) => {
        if (!position || position === 0) return '0.0%';
        const achievement = (latest / position) * 100;
        return `${achievement.toFixed(1)}%`;
    };

    const findMatchingPby = (period) => {
        if (!pbyData.historical.length) return null;
        const exact = pbyData.historical.find((item) => item.period === period);
        if (exact) return exact;
        const targetDate = parsePeriodDate(period);
        const sameMonth = [...pbyData.historical]
            .reverse()
            .find((item) => {
                const d = parsePeriodDate(item.period);
                return d.getFullYear() === targetDate.getFullYear() && d.getMonth() === targetDate.getMonth();
            });
        return sameMonth || null;
    };

    // Get DPK performance cards (5 cards)
    const getDPKPerformanceCards = () => {
        const latestData = getLatestData(dpkData);
        const previousData = getPreviousPeriodData(dpkData);
        const baselineData = latestData ? getYtdBaselineItem(dpkData.historical, latestData.period) : null;
        
        if (!latestData) return [];

        const makeDpkCard = (name, key, iconKey) => {
            const mtdRaw = calculateMTD(latestData[key], previousData ? previousData[key] : null);
            const ytdRaw = calculateYTD(latestData[key], baselineData ? baselineData[key] : null);
            return {
                name,
                value: formatForPerformanceCard(latestData[key]),
                mtd: formatForPerformanceCard(mtdRaw),
                ytd: formatForPerformanceCard(ytdRaw),
                mtdRaw,
                ytdRaw,
                achievement: calculateAchievement(
                    latestData[key],
                    dpkData.targets.find(t => t.name === name)?.position || 0
                ),
                icon: getSegmentIcon(iconKey),
                color: getSegmentColor(iconKey),
                type: 'dpk',
                inverseTrend: false
            };
        };

        return [
            makeDpkCard('DPK', 'dpk', 'DPK'),
            makeDpkCard('CASA', 'casa', 'CASA'),
            makeDpkCard('Tabungan', 'tabungan', 'Tabungan'),
            makeDpkCard('Giro', 'giro', 'Giro'),
            makeDpkCard('Deposito', 'deposito', 'Deposito')
        ];
    };

    // Get Tabungan Khusus performance cards (3 cards - Haji, Bisnis, Emas) - tanpa MTD/YTD
    const getTabunganKhususCards = () => {
        const latestData = getLatestData(dpkData);
        
        if (!latestData) return [];

        return [
            {
                name: 'Tabungan Haji',
                value: formatForPerformanceCard(latestData.tabungan_haji || 0),
                icon: getSegmentIcon('Tabungan Haji'),
                color: getSegmentColor('Tabungan Haji'),
                type: 'tabungan_khusus'
            },
            {
                name: 'Tabungan Bisnis',
                value: formatForPerformanceCard(latestData.tabungan_bisnis || 0),
                icon: getSegmentIcon('Tabungan Bisnis'),
                color: getSegmentColor('Tabungan Bisnis'),
                type: 'tabungan_khusus'
            },
            {
                name: 'Tabungan Emas',
                value: formatForPerformanceCard(latestData.tabungan_emas || 0),
                icon: getSegmentIcon('Tabungan Emas'),
                color: getSegmentColor('Tabungan Emas'),
                type: 'tabungan_khusus'
            }
        ];
    };

    // Get PBY performance cards (8 cards)
    const getPBYPerformanceCards = () => {
        const latestData = getLatestData(pbyData);
        const previousData = getPreviousPeriodData(pbyData);
        const baselineData = latestData ? getYtdBaselineItem(pbyData.historical, latestData.period) : null;
        
        if (!latestData) return [];

        const makePbyCard = (name, key) => {
            const mtdRaw = calculateMTD(latestData[key], previousData ? previousData[key] : null);
            const ytdRaw = calculateYTD(latestData[key], baselineData ? baselineData[key] : null);
            return {
                name,
                value: formatForPerformanceCard(latestData[key]),
                mtd: formatForPerformanceCard(mtdRaw),
                ytd: formatForPerformanceCard(ytdRaw),
                mtdRaw,
                ytdRaw,
                achievement: calculateAchievement(
                    latestData[key],
                    pbyData.targets.find(t => t.name === name)?.position || 0
                ),
                icon: getSegmentIcon(name),
                color: getSegmentColor(name),
                type: 'pby',
                inverseTrend: false
            };
        };

        return [
            makePbyCard('PBY', 'pby'),
            makePbyCard('CFG', 'cfg'),
            makePbyCard('Griya', 'griya'),
            makePbyCard('Oto', 'oto'),
            makePbyCard('Mitraguna', 'mitraguna'),
            makePbyCard('Pensiun', 'pensiun'),
            makePbyCard('PWG', 'pwg'),
            makePbyCard('Cicil Emas', 'cicil_emas')
        ];
    };

    // Get Kol.2 performance card (1 card)
    const getKOL2PerformanceCard = () => {
        const latestData = getLatestData(kol2Data);
        const previousData = getPreviousPeriodData(kol2Data);
        const baselineData = latestData ? getYtdBaselineItem(kol2Data.historical, latestData.period) : null;
        
        if (!latestData) return null;

        const mtdRaw = calculateMTD(latestData.kol2, previousData ? previousData.kol2 : null);
        const ytdRaw = calculateYTD(latestData.kol2, baselineData ? baselineData.kol2 : null);
        const matchedPby = findMatchingPby(latestData.period);
        const ratio = matchedPby?.pby > 0 ? ((latestData.kol2 / matchedPby.pby) * 100).toFixed(2) : '0.00';

        return {
            name: 'Kol. 2',
            value: formatForPerformanceCard(latestData.kol2),
            mtd: formatForPerformanceCard(mtdRaw),
            ytd: formatForPerformanceCard(ytdRaw),
            mtdRaw,
            ytdRaw,
            achievement: '-',
            ratioLabel: `${ratio}%`,
            icon: getSegmentIcon('Kol. 2'),
            color: getSegmentColor('Kol. 2'),
            type: 'kol2',
            inverseTrend: true
        };
    };

    // Get NPF performance card (1 card)
    const getNPFPerformanceCard = () => {
        const latestData = getLatestData(npfData);
        const previousData = getPreviousPeriodData(npfData);
        const baselineData = latestData ? getYtdBaselineItem(npfData.historical, latestData.period) : null;
        
        if (!latestData) return null;

        const mtdRaw = calculateMTD(latestData.npf, previousData ? previousData.npf : null);
        const ytdRaw = calculateYTD(latestData.npf, baselineData ? baselineData.npf : null);
        const matchedPby = findMatchingPby(latestData.period);
        const ratio = matchedPby?.pby > 0 ? ((latestData.npf / matchedPby.pby) * 100).toFixed(2) : '0.00';

        return {
            name: 'NPF',
            value: formatForPerformanceCard(latestData.npf),
            mtd: formatForPerformanceCard(mtdRaw),
            ytd: formatForPerformanceCard(ytdRaw),
            mtdRaw,
            ytdRaw,
            achievement: '-',
            ratioLabel: `${ratio}%`,
            icon: getSegmentIcon('NPF'),
            color: getSegmentColor('NPF'),
            type: 'npf',
            inverseTrend: true
        };
    };

    const dpkCards = getDPKPerformanceCards();
    const tabunganKhususCards = getTabunganKhususCards();
    const pbyCards = getPBYPerformanceCards();
    const kol2Card = getKOL2PerformanceCard();
    const npfCard = getNPFPerformanceCard();

    // Combine all cards in correct order
    const allPerformanceCards = [
        ...dpkCards,
        ...tabunganKhususCards,
        ...pbyCards,
        ...(kol2Card ? [kol2Card] : []),
        ...(npfCard ? [npfCard] : [])
    ];

    // Get pie chart data dengan period terakhir masing-masing
    const getPieChartData = () => {
        const latestDpk = getLatestData(dpkData);
        const latestPby = getLatestData(pbyData);
        const latestKol2 = getLatestData(kol2Data);
        const latestNpf = getLatestData(npfData);

        return [
            {
                title: 'Komposisi DPK',
                color: 'from-green-500 to-green-600',
                iconColor: 'text-green-500',
                data: latestDpk,
                period: latestDpk?.period || '-',
                segments: latestDpk ? [
                    { name: 'Tabungan', value: latestDpk.tabungan || 0, color: '#8b5cf6' },
                    { name: 'Giro', value: latestDpk.giro || 0, color: '#f59e0b' },
                    { name: 'Deposito', value: latestDpk.deposito || 0, color: '#f43f5e' }
                ] : [],
                totalValue: latestDpk?.dpk || 0,
                formatValue: (val) => formatForPerformanceCard(val)
            },
            {
                title: 'Komposisi PBY',
                color: 'from-blue-500 to-blue-600',
                iconColor: 'text-blue-500',
                data: latestPby,
                period: latestPby?.period || '-',
                segments: latestPby ? [
                    { name: 'Griya', value: latestPby.griya || 0, color: '#3b82f6' },
                    { name: 'Oto', value: latestPby.oto || 0, color: '#10b981' },
                    { name: 'Mitraguna', value: latestPby.mitraguna || 0, color: '#8b5cf6' },
                    { name: 'Pensiun', value: latestPby.pensiun || 0, color: '#f59e0b' },
                    { name: 'Cicil Emas', value: latestPby.cicil_emas || 0, color: '#ec4899' }
                ] : [],
                totalValue: latestPby?.pby || 0,
                formatValue: (val) => formatForPerformanceCard(val)
            },
            {
                title: 'Komposisi Kol. 2',
                color: 'from-purple-500 to-purple-600',
                iconColor: 'text-purple-500',
                data: latestKol2,
                period: latestKol2?.period || '-',
                segments: latestKol2 ? [
                    { name: 'Griya', value: latestKol2.griya || 0, color: '#3b82f6' },
                    { name: 'Oto', value: latestKol2.oto || 0, color: '#10b981' },
                    { name: 'Mitraguna', value: latestKol2.mitraguna || 0, color: '#8b5cf6' },
                    { name: 'Pensiun', value: latestKol2.pensiun || 0, color: '#f59e0b' },
                    { name: 'Cicil Emas', value: latestKol2.cicil_emas || 0, color: '#ec4899' }
                ] : [],
                totalValue: latestKol2?.kol2 || 0,
                formatValue: (val) => formatForPerformanceCard(val)
            },
            {
                title: 'Komposisi NPF',
                color: 'from-red-500 to-red-600',
                iconColor: 'text-red-500',
                data: latestNpf,
                period: latestNpf?.period || '-',
                segments: latestNpf ? [
                    { name: 'Griya', value: latestNpf.griya || 0, color: '#3b82f6' },
                    { name: 'Oto', value: latestNpf.oto || 0, color: '#10b981' },
                    { name: 'Mitraguna', value: latestNpf.mitraguna || 0, color: '#8b5cf6' },
                    { name: 'Pensiun', value: latestNpf.pensiun || 0, color: '#f59e0b' },
                    { name: 'Cicil Emas', value: latestNpf.cicil_emas || 0, color: '#ec4899' }
                ] : [],
                totalValue: latestNpf?.npf || 0,
                formatValue: (val) => formatForPerformanceCard(val)
            }
        ];
    };

    const pieChartsData = getPieChartData();

    useEffect(() => {
        if (!showExportMenu) return;
        const handleOutsideClick = (event) => {
            if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
                setShowExportMenu(false);
            }
        };
        const handleEscape = (event) => {
            if (event.key === 'Escape') {
                setShowExportMenu(false);
            }
        };
        document.addEventListener('mousedown', handleOutsideClick);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [showExportMenu]);

    const handleExport = async (format) => {
        if (exportingFormat) return;
        setShowExportMenu(false);
        setExportingFormat(format);
        setError('');
        try {
            const exportLibPromises = [
                import('html-to-image'),
                format === 'pdf' ? import('jspdf') : Promise.resolve(null),
                new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            ];
            const [{ toPng }, jspdfMod] = await Promise.all(exportLibPromises);
            const exportNode = landscapeExportRef.current;
            if (!exportNode) {
                throw new Error('Export sheet not mounted');
            }

            const elWidth = exportNode.offsetWidth || 1480;
            const elHeight = exportNode.offsetHeight || 920;
            const dataUrl = await toPng(exportNode, {
                pixelRatio: 2,
                width: elWidth,
                height: elHeight,
                backgroundColor: '#f8fafc',
                skipFonts: true,
                cacheBust: true,
                style: {
                    position: 'static',
                    left: '0',
                    top: '0',
                    margin: '0',
                    opacity: '1',
                    transform: 'none'
                }
            });
            const safePeriod = (latestPeriod || 'terkini').replace(/[^a-zA-Z0-9-]+/g, '_');

            if (format === 'pdf') {
                const { jsPDF } = jspdfMod;
                const pdf = new jsPDF({
                    orientation: 'landscape',
                    unit: 'mm',
                    format: 'a4'
                });
                const pageWidth = pdf.internal.pageSize.getWidth();
                const pageHeight = pdf.internal.pageSize.getHeight();
                const margin = 8;
                const maxW = pageWidth - margin * 2;
                const maxH = pageHeight - margin * 2;
                const scale = Math.min(maxW / elWidth, maxH / elHeight);
                const drawW = elWidth * scale;
                const drawH = elHeight * scale;
                const offsetX = (pageWidth - drawW) / 2;
                const offsetY = (pageHeight - drawH) / 2;

                pdf.addImage(dataUrl, 'PNG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
                pdf.save(`Ringkasan-Kinerja-BSI-Tempo-${safePeriod}.pdf`);
            } else {
                const link = document.createElement('a');
                link.download = `Ringkasan-Kinerja-BSI-Tempo-${safePeriod}.png`;
                link.href = dataUrl;
                link.click();
            }
        } catch (err) {
            console.error(`Failed to export summary ${format.toUpperCase()}:`, err);
            setError(`Gagal mengunduh Summary ${format.toUpperCase()}`);
        } finally {
            setExportingFormat(null);
        }
    };

    return (
        <div className="space-y-4 sm:space-y-6">
            {/* Export Toolbar */}
            <div className="flex items-center justify-end">
                <div ref={exportMenuRef} className="relative">
                    <button
                        type="button"
                        onClick={() => setShowExportMenu((prev) => !prev)}
                        disabled={loading || Boolean(exportingFormat) || allPerformanceCards.length === 0}
                        aria-haspopup="menu"
                        aria-expanded={showExportMenu}
                        className="min-h-[38px] px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>
                            {exportingFormat === 'pdf'
                                ? 'Menyiapkan PDF...'
                                : exportingFormat === 'png'
                                ? 'Menyiapkan PNG...'
                                : 'Download'}
                        </span>
                        <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${showExportMenu ? 'rotate-180' : ''}`} />
                    </button>

                    {showExportMenu && (
                        <div
                            role="menu"
                            className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-slate-200 shadow-lg py-1.5 z-30"
                        >
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => handleExport('png')}
                                className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center gap-3 transition-colors"
                            >
                                <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                                    <FileImage className="w-4 h-4" />
                                </div>
                                <div>
                                    <p className="text-xs font-semibold text-slate-900">Download PNG</p>
                                    <p className="text-[11px] text-slate-500">Gambar HD Landscape</p>
                                </div>
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => handleExport('pdf')}
                                className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center gap-3 transition-colors"
                            >
                                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                                    <FileText className="w-4 h-4" />
                                </div>
                                <div>
                                    <p className="text-xs font-semibold text-slate-900">Download PDF</p>
                                    <p className="text-[11px] text-slate-500">Dokumen A4 Landscape</p>
                                </div>
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <div className="space-y-6 sm:space-y-8 bg-slate-50 rounded-xl p-2 sm:p-4">
                {/* Summary Header Stamp */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                    <div>
                        <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                            <BarChart3 className="w-5 h-5 text-teal-700" />
                            <span>Ringkasan Kinerja Cabang</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            KCP Jakarta Tempo Pavillion 2 · Area Jakarta Saharjo · Satuan Rp Juta
                        </p>
                    </div>
                    {latestPeriod && (
                        <span className="text-xs font-semibold text-teal-800 font-mono tabular-nums">
                            Periode · {latestPeriod}
                        </span>
                    )}
                </div>

                {/* All Performance Cards (2 columns on mobile) */}
                <section>
                    {loading ? (
                        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5 sm:gap-4">
                            {Array.from({ length: 6 }).map((_, idx) => (
                                <div key={idx} className="bg-white border border-slate-200 rounded-xl p-3 sm:p-5 animate-pulse">
                                    <div className="h-3.5 w-16 sm:w-20 bg-slate-200 rounded mb-3 sm:mb-4" />
                                    <div className="h-6 sm:h-7 w-20 sm:w-28 bg-slate-200 rounded mb-2.5 sm:mb-3" />
                                    <div className="h-3 w-full bg-slate-100 rounded" />
                                </div>
                            ))}
                        </div>
                    ) : allPerformanceCards.length === 0 ? (
                        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 text-center">
                            <p className="text-sm font-medium text-slate-700">Belum ada data kinerja cabang.</p>
                            <p className="text-xs text-slate-500 mt-1">Tambahkan data periode pertama melalui menu Input Data.</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5 sm:gap-4">
                            {allPerformanceCards.map((item, index) => (
                                <div
                                    key={index}
                                    className="bg-white rounded-xl border border-slate-200 p-3 sm:p-5 hover:border-slate-300 transition-colors flex flex-col justify-between"
                                >
                                    <div>
                                        <div className="flex items-start justify-between gap-1.5 mb-2 sm:mb-3">
                                            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                                                <div className={`shrink-0 ${
                                                    item.type === 'npf'
                                                        ? 'text-red-600'
                                                        : item.type === 'tabungan_khusus'
                                                        ? 'text-blue-600'
                                                        : 'text-teal-700'
                                                }`}>
                                                    {item.icon}
                                                </div>
                                                <h4 className="text-xs sm:text-sm font-semibold text-slate-900 leading-tight">{item.name}</h4>
                                            </div>
                                            {item.achievement && item.achievement !== '-' && (
                                                <span className={`text-[11px] sm:text-xs font-mono font-semibold tabular-nums shrink-0 ${
                                                    getAchievementColor(item.achievement)
                                                }`}>
                                                    {item.achievement}
                                                </span>
                                            )}
                                            {item.ratioLabel && (
                                                <span className="text-[11px] sm:text-xs font-mono font-semibold tabular-nums shrink-0 text-slate-600">
                                                    {item.ratioLabel}
                                                </span>
                                            )}
                                        </div>

                                        <p className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900 mb-2.5 sm:mb-3">
                                            {item.value}
                                        </p>
                                    </div>

                                    {item.type !== 'tabungan_khusus' && (
                                        <div className="pt-2.5 sm:pt-3 border-t border-slate-100 space-y-1 sm:space-y-1.5 text-[11px] sm:text-xs">
                                            <div className="flex justify-between items-center gap-1">
                                                <span className="text-slate-500">MTD</span>
                                                <div className="flex items-center gap-1 font-mono tabular-nums font-medium text-slate-800">
                                                    <span>{item.mtd}</span>
                                                    <span className={getTrendColor(item.mtdRaw, item.inverseTrend)}>
                                                        {getTrendIcon(item.mtdRaw)}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="flex justify-between items-center gap-1">
                                                <span className="text-slate-500">YTD</span>
                                                <div className="flex items-center gap-1 font-mono tabular-nums font-medium text-slate-800">
                                                    <span>{item.ytd}</span>
                                                    <span className={getTrendColor(item.ytdRaw, item.inverseTrend)}>
                                                        {getTrendIcon(item.ytdRaw)}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                {/* All Pie Charts (2 columns on mobile, 4 on desktop) */}
                <section>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-3 sm:mb-4 flex items-center gap-2">
                        <PieChart className="w-5 h-5 text-teal-700" />
                        <span>Ringkasan Komposisi Terkini</span>
                    </h3>

                    <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
                        {pieChartsData.map((chart, index) => (
                            <div key={index} className="bg-white rounded-xl border border-slate-200 p-3 sm:p-5 flex flex-col">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-2 mb-3 sm:mb-4">
                                    <h4 className="text-xs sm:text-sm font-semibold text-slate-900 flex items-center gap-1.5 sm:gap-2 leading-tight">
                                        <PieChart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${chart.iconColor}`} />
                                        <span>{chart.title}</span>
                                    </h4>
                                    <span className="text-[11px] sm:text-xs font-mono text-slate-500 tabular-nums">
                                        {chart.period}
                                    </span>
                                </div>

                                <div className="flex flex-col items-center flex-1">
                                    <div className="relative w-20 h-20 sm:w-28 sm:h-28 mb-3 sm:mb-4">
                                        {chart.data && chart.totalValue > 0 ? (
                                            <>
                                                <svg className="w-full h-full" viewBox="0 0 100 100">
                                                    {(() => {
                                                        let accumulatedOffset = 0;
                                                        return chart.segments.map((seg, idx) => {
                                                            const percent = chart.totalValue > 0 ? (seg.value / chart.totalValue) * 100 : 0;
                                                            const strokeLength = (percent / 100) * 251.2;
                                                            const segment = (
                                                                <circle
                                                                    key={idx}
                                                                    cx="50"
                                                                    cy="50"
                                                                    r="40"
                                                                    fill="transparent"
                                                                    stroke={seg.color}
                                                                    strokeWidth="18"
                                                                    strokeDasharray={`${strokeLength} 251.2`}
                                                                    strokeDashoffset={`${-accumulatedOffset}`}
                                                                    transform="rotate(-90 50 50)"
                                                                />
                                                            );
                                                            accumulatedOffset += strokeLength;
                                                            return segment;
                                                        });
                                                    })()}
                                                    <circle cx="50" cy="50" r="31" fill="white" />
                                                </svg>
                                                <div className="absolute inset-0 flex items-center justify-center">
                                                    <div className="text-center">
                                                        <p className="text-[11px] sm:text-sm font-bold font-mono tabular-nums text-slate-900 leading-tight">
                                                            {chart.formatValue(chart.totalValue)}
                                                        </p>
                                                        <p className="text-[9px] sm:text-[11px] text-slate-500">Total</p>
                                                    </div>
                                                </div>
                                            </>
                                        ) : (
                                            <div className="w-full h-full rounded-full bg-slate-100 flex items-center justify-center">
                                                <div className="text-center">
                                                    <p className="text-[11px] sm:text-sm font-bold font-mono text-slate-900">0</p>
                                                    <p className="text-[9px] sm:text-[11px] text-slate-500">Total</p>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Legend */}
                                    <div className="w-full divide-y divide-slate-100 text-[11px] sm:text-xs">
                                        {chart.segments.map((seg, idx) => (
                                            <div key={idx} className="py-1.5 sm:py-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <span
                                                        className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-sm shrink-0"
                                                        style={{ backgroundColor: seg.color }}
                                                    />
                                                    <span className="text-slate-700 leading-tight">{seg.name}</span>
                                                </div>
                                                <div className="flex items-center gap-1.5 sm:gap-2 font-mono tabular-nums shrink-0 ml-auto">
                                                    <span className="font-medium text-slate-900">
                                                        {chart.formatValue(seg.value)}
                                                    </span>
                                                    <span className="text-slate-400 text-[10px] sm:text-xs sm:w-11 text-right">
                                                        {chart.totalValue > 0
                                                            ? `${((seg.value / chart.totalValue) * 100).toFixed(1)}%`
                                                            : '0.0%'}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            </div>

            {/* Dedicated Fixed-Width Landscape Sheet (1480px) mounted only while exporting */}
            {exportingFormat && (
            <div
                aria-hidden="true"
                style={{
                    position: 'fixed',
                    left: 0,
                    top: 0,
                    width: '100%',
                    height: 0,
                    overflow: 'hidden',
                    zIndex: -50,
                    pointerEvents: 'none'
                }}
            >
                <div
                    ref={landscapeExportRef}
                    style={{ width: '1480px', fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' }}
                    className="bg-slate-50 p-7 space-y-5 select-none text-slate-900"
                >
                {/* Landscape Header Banner */}
                <div className="bg-[#0B2B26] text-white rounded-2xl px-6 py-4 flex items-center justify-between border border-teal-900/60">
                    <div className="flex items-center gap-3.5">
                        <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-200 shrink-0">
                            <BarChart3 className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold tracking-tight text-white">
                                Ringkasan Kinerja Cabang · KCP Jakarta Tempo Pavillion 2
                            </h3>
                            <p className="text-xs text-teal-100/80 mt-0.5">
                                Area Jakarta Saharjo · Monitoring Kinerja Harian &amp; Realisasi · Satuan Rp Juta
                            </p>
                        </div>
                    </div>
                    {latestPeriod && (
                        <div className="px-4 py-2 rounded-xl bg-white/10 border border-white/15 text-right shrink-0">
                            <p className="text-[10px] uppercase tracking-wider text-teal-200/80 font-semibold">
                                Periode Laporan
                            </p>
                            <p className="text-sm font-bold font-mono tabular-nums text-white mt-0.5">
                                {latestPeriod}
                            </p>
                        </div>
                    )}
                </div>

                {/* 18 KPI Cards in Clean 6x3 Landscape Matrix (No Truncated Labels) */}
                <div className="grid grid-cols-6 gap-3">
                    {allPerformanceCards.map((item, index) => (
                        <div
                            key={index}
                            className="bg-white rounded-xl border border-slate-200 px-3.5 py-3 flex flex-col justify-between min-h-[124px]"
                        >
                            <div>
                                <div className="flex items-start justify-between gap-2 mb-2">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                        <div className={`shrink-0 ${
                                            item.type === 'npf'
                                                ? 'text-red-600'
                                                : item.type === 'tabungan_khusus'
                                                ? 'text-blue-600'
                                                : 'text-teal-700'
                                        }`}>
                                            {item.icon}
                                        </div>
                                        <h4 className="text-[13px] font-semibold text-slate-900 leading-snug whitespace-normal">
                                            {item.name}
                                        </h4>
                                    </div>
                                    {item.achievement && item.achievement !== '-' && (
                                        <span className={`text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                                            getAchievementColor(item.achievement)
                                        }`}>
                                            {item.achievement}
                                        </span>
                                    )}
                                    {item.ratioLabel && (
                                        <span className="text-[11px] font-mono font-bold tabular-nums shrink-0 text-slate-600">
                                            {item.ratioLabel}
                                        </span>
                                    )}
                                </div>

                                <p className="text-xl font-bold font-mono tabular-nums text-slate-900 leading-tight mb-2">
                                    {item.value}
                                </p>
                            </div>

                            {item.type !== 'tabungan_khusus' && (
                                <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px]">
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-500 font-medium">MTD</span>
                                        <div className="flex items-center gap-1 font-mono tabular-nums font-semibold text-slate-800">
                                            <span>{item.mtd}</span>
                                            <span className={getTrendColor(item.mtdRaw, item.inverseTrend)}>
                                                {getTrendIcon(item.mtdRaw)}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-500 font-medium">YTD</span>
                                        <div className="flex items-center gap-1 font-mono tabular-nums font-semibold text-slate-800">
                                            <span>{item.ytd}</span>
                                            <span className={getTrendColor(item.ytdRaw, item.inverseTrend)}>
                                                {getTrendIcon(item.ytdRaw)}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>

                {/* 4 Composition Donut Cards in 1 Horizontal Row */}
                <div>
                    <h4 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                        <PieChart className="w-4 h-4 text-teal-700" />
                        <span>Ringkasan Komposisi Terkini</span>
                    </h4>
                    <div className="grid grid-cols-4 gap-4">
                        {pieChartsData.map((chart, index) => (
                            <div key={index} className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col">
                                <div className="flex items-center justify-between gap-2 mb-3">
                                    <h5 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                                        <PieChart className={`w-4 h-4 shrink-0 ${chart.iconColor}`} />
                                        <span>{chart.title}</span>
                                    </h5>
                                    <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                                        {chart.period}
                                    </span>
                                </div>

                                <div className="flex items-center gap-4 flex-1">
                                    <div className="relative w-24 h-24 shrink-0">
                                        {chart.data && chart.totalValue > 0 ? (
                                            <>
                                                <svg className="w-full h-full" viewBox="0 0 100 100">
                                                    {(() => {
                                                        let accumulatedOffset = 0;
                                                        return chart.segments.map((seg, idx) => {
                                                            const percent = chart.totalValue > 0 ? (seg.value / chart.totalValue) * 100 : 0;
                                                            const strokeLength = (percent / 100) * 251.2;
                                                            const segment = (
                                                                <circle
                                                                    key={idx}
                                                                    cx="50"
                                                                    cy="50"
                                                                    r="40"
                                                                    fill="transparent"
                                                                    stroke={seg.color}
                                                                    strokeWidth="18"
                                                                    strokeDasharray={`${strokeLength} 251.2`}
                                                                    strokeDashoffset={`${-accumulatedOffset}`}
                                                                    transform="rotate(-90 50 50)"
                                                                />
                                                            );
                                                            accumulatedOffset += strokeLength;
                                                            return segment;
                                                        });
                                                    })()}
                                                    <circle cx="50" cy="50" r="31" fill="white" />
                                                </svg>
                                                <div className="absolute inset-0 flex items-center justify-center">
                                                    <div className="text-center">
                                                        <p className="text-xs font-bold font-mono tabular-nums text-slate-900">
                                                            {chart.formatValue(chart.totalValue)}
                                                        </p>
                                                        <p className="text-[10px] text-slate-500">Total</p>
                                                    </div>
                                                </div>
                                            </>
                                        ) : (
                                            <div className="w-full h-full rounded-full bg-slate-100 flex items-center justify-center">
                                                <div className="text-center">
                                                    <p className="text-xs font-bold font-mono text-slate-900">0</p>
                                                    <p className="text-[10px] text-slate-500">Total</p>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex-1 divide-y divide-slate-100 text-[11px]">
                                        {chart.segments.map((seg, idx) => (
                                            <div key={idx} className="py-1.5 flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5">
                                                    <span
                                                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                                                        style={{ backgroundColor: seg.color }}
                                                    />
                                                    <span className="text-slate-700 whitespace-nowrap">{seg.name}</span>
                                                </div>
                                                <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                                                    <span className="font-semibold text-slate-900">
                                                        {chart.formatValue(seg.value)}
                                                    </span>
                                                    <span className="text-slate-500 w-10 text-right">
                                                        {chart.totalValue > 0
                                                            ? `${((seg.value / chart.totalValue) * 100).toFixed(1)}%`
                                                            : '0.0%'}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                </div>
            </div>
            )}

            {/* Error Display */}
            {error && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                    <div>
                        <h3 className="text-sm font-semibold text-red-800">Error</h3>
                        <p className="mt-1 text-sm text-red-700">{error}</p>
                    </div>
                </div>
            )}
        </div>
    );
};

export default DashboardSummary;