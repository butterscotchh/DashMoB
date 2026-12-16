import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Upload,
  FileText,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  ArrowRight,
  ChevronDown
} from 'lucide-react';
import authService from '../services/auth';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const isoToPeriod = (isoDate) => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-');
  const monthIdx = parseInt(m, 10) - 1;
  if (monthIdx < 0 || monthIdx > 11) return '';
  return `${d.padStart(2, '0')}-${MONTH_NAMES[monthIdx]}-${y}`;
};

const toInputStr = (val) => {
  if (val === null || val === undefined || val === '') return '';
  return String(val);
};

const parseNumOrZero = (val) => {
  if (val === null || val === undefined || val === '') return 0;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

const parseNullableNum = (val) => {
  if (val === null || val === undefined || String(val).trim() === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
};

const formatRp = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(num);
};

const EMPTY_FORM = {
  dpkDate: '2026-01-07',
  pbyDate: '2026-01-08',
  sameDateForPby: false,
  dpk: {
    tabungan: '',
    giro: '',
    deposito: '',
    target_tabungan: '',
    target_giro: '',
    target_deposito: '',
    tabungan_haji: '',
    tabungan_bisnis: '',
    tabungan_emas: '',
    overrideDpkTotal: null,
  },
  pby: {
    griya: '', griya_cair: '', griya_runoff: '', target_griya: '',
    oto: '', oto_cair: '', oto_runoff: '', target_oto: '',
    mitraguna: '', mitraguna_cair: '', mitraguna_runoff: '', target_mitraguna: '',
    pensiun: '', pensiun_cair: '', pensiun_runoff: '', target_pensiun: '',
    cicil_emas: '', cicil_emas_cair: '', cicil_emas_runoff: '', target_cicil_emas: '',
    overrideCfg: null,
    overridePby: null,
    overrideTargetCfg: null,
    overrideTargetPby: null,
  },
  kol2: {
    griya: '',
    oto: '',
    mitraguna: '',
    pensiun: '',
    cicil_emas: '',
    overrideCfg: null,
    overrideKol2: null,
  },
  npf: {
    griya: '',
    oto: '',
    mitraguna: '',
    pensiun: '',
    cicil_emas: '',
    overrideCfg: null,
    overrideNpf: null,
  },
};

const EMPTY_MANUAL_BASELINE = {
  enabled: false,
  decDate: '2025-12-31',
  dpk: { tabungan: '', giro: '', deposito: '' },
  pby: { griya: '', oto: '', mitraguna: '', pensiun: '', cicil_emas: '' },
  kol2: { griya: '', oto: '', mitraguna: '', pensiun: '', cicil_emas: '' },
  npf: { griya: '', oto: '', mitraguna: '', pensiun: '', cicil_emas: '' },
};

const PBY_PRODUCTS = [
  { key: 'griya', label: 'Griya', group: 'CFG' },
  { key: 'oto', label: 'Oto', group: 'CFG' },
  { key: 'mitraguna', label: 'Mitraguna', group: 'CFG' },
  { key: 'pensiun', label: 'Pensiun', group: 'CFG' },
  { key: 'cicil_emas', label: 'Cicil Emas', group: 'PWG' },
];

const UnifiedInput = ({ onError }) => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [manualBaseline, setManualBaseline] = useState(EMPTY_MANUAL_BASELINE);
  const [pdfBaselines, setPdfBaselines] = useState(null); // { dpk, pby, kol2, npf, fileName, metadata }
  const [replaceAll, setReplaceAll] = useState(true);

  const [parsingPdf, setParsingPdf] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null); // { type: 'success' | 'error', text: string }

  const showToast = (type, text) => {
    setStatusMessage({ type, text });
    if (onError) {
      onError(type === 'error' ? text : '');
    }
  };

  // Computed DPK values
  const dpkTabungan = parseNumOrZero(form.dpk.tabungan);
  const dpkGiro = parseNumOrZero(form.dpk.giro);
  const dpkDeposito = parseNumOrZero(form.dpk.deposito);
  const dpkCasa = dpkTabungan + dpkGiro;
  const dpkTotal = form.dpk.overrideDpkTotal !== null
    ? form.dpk.overrideDpkTotal
    : (dpkCasa + dpkDeposito);
  const dpkCasaPct = dpkTotal > 0 ? ((dpkCasa / dpkTotal) * 100).toFixed(2) : '0.00';

  const tTab = parseNullableNum(form.dpk.target_tabungan);
  const tGiro = parseNullableNum(form.dpk.target_giro);
  const tDep = parseNullableNum(form.dpk.target_deposito);
  const targetCasa = (tTab !== null || tGiro !== null) ? ((tTab ?? 0) + (tGiro ?? 0)) : null;
  const targetDpk = (tTab !== null || tGiro !== null || tDep !== null)
    ? ((tTab ?? 0) + (tGiro ?? 0) + (tDep ?? 0))
    : null;

  // Computed PBY values
  const pbyCfgSum = parseNumOrZero(form.pby.griya) + parseNumOrZero(form.pby.oto) + parseNumOrZero(form.pby.mitraguna) + parseNumOrZero(form.pby.pensiun);
  const pbyPwgSum = parseNumOrZero(form.pby.cicil_emas);
  const pbyCfg = form.pby.overrideCfg !== null ? form.pby.overrideCfg : pbyCfgSum;
  const pbyTotal = form.pby.overridePby !== null ? form.pby.overridePby : (pbyCfg + pbyPwgSum);

  const pbyCairTotal = PBY_PRODUCTS.reduce((sum, p) => sum + parseNumOrZero(form.pby[`${p.key}_cair`]), 0);
  const pbyRunoffTotal = PBY_PRODUCTS.reduce((sum, p) => sum + parseNumOrZero(form.pby[`${p.key}_runoff`]), 0);

  const tGriya = parseNullableNum(form.pby.target_griya);
  const tOto = parseNullableNum(form.pby.target_oto);
  const tMitra = parseNullableNum(form.pby.target_mitraguna);
  const tPensiun = parseNullableNum(form.pby.target_pensiun);
  const tCicil = parseNullableNum(form.pby.target_cicil_emas);
  const targetCfg = form.pby.overrideTargetCfg !== null
    ? form.pby.overrideTargetCfg
    : ((tGriya !== null || tOto !== null || tMitra !== null || tPensiun !== null)
        ? ((tGriya ?? 0) + (tOto ?? 0) + (tMitra ?? 0) + (tPensiun ?? 0))
        : null);
  const targetPwg = tCicil !== null ? tCicil : null;
  const targetPby = form.pby.overrideTargetPby !== null
    ? form.pby.overrideTargetPby
    : ((targetCfg !== null || targetPwg !== null) ? ((targetCfg ?? 0) + (targetPwg ?? 0)) : null);

  // Computed Kol. 2 & NPF
  const kol2Cfg = form.kol2.overrideCfg !== null
    ? form.kol2.overrideCfg
    : (parseNumOrZero(form.kol2.griya) + parseNumOrZero(form.kol2.oto) + parseNumOrZero(form.kol2.mitraguna) + parseNumOrZero(form.kol2.pensiun));
  const kol2Pwg = parseNumOrZero(form.kol2.cicil_emas);
  const kol2Total = form.kol2.overrideKol2 !== null ? form.kol2.overrideKol2 : (kol2Cfg + kol2Pwg);

  const npfCfg = form.npf.overrideCfg !== null
    ? form.npf.overrideCfg
    : (parseNumOrZero(form.npf.griya) + parseNumOrZero(form.npf.oto) + parseNumOrZero(form.npf.mitraguna) + parseNumOrZero(form.npf.pensiun));
  const npfPwg = parseNumOrZero(form.npf.cicil_emas);
  const npfTotal = form.npf.overrideNpf !== null ? form.npf.overrideNpf : (npfCfg + npfPwg);

  const handleDpkFieldChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      dpk: {
        ...prev.dpk,
        [field]: value,
        overrideDpkTotal: ['tabungan', 'giro', 'deposito'].includes(field) ? null : prev.dpk.overrideDpkTotal,
      },
    }));
  };

  const handlePbyFieldChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      pby: {
        ...prev.pby,
        [field]: value,
        overrideCfg: ['griya', 'oto', 'mitraguna', 'pensiun'].includes(field) ? null : prev.pby.overrideCfg,
        overridePby: ['griya', 'oto', 'mitraguna', 'pensiun', 'cicil_emas'].includes(field) ? null : prev.pby.overridePby,
        overrideTargetCfg: ['target_griya', 'target_oto', 'target_mitraguna', 'target_pensiun'].includes(field) ? null : prev.pby.overrideTargetCfg,
        overrideTargetPby: field.startsWith('target_') ? null : prev.pby.overrideTargetPby,
      },
    }));
  };

  const handleCreditFieldChange = (section, field, value) => {
    setForm((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value,
        overrideCfg: ['griya', 'oto', 'mitraguna', 'pensiun'].includes(field) ? null : prev[section].overrideCfg,
        [section === 'kol2' ? 'overrideKol2' : 'overrideNpf']: null,
      },
    }));
  };

  const applyParsedPdfData = (parsed, fileName) => {
    const { dpkRecords = [], pbyRecords = [], kol2Records = [], npfRecords = [], metadata = {} } = parsed;
    const latestDpk = dpkRecords[dpkRecords.length - 1];
    const latestPby = pbyRecords[pbyRecords.length - 1];
    const latestKol2 = kol2Records[kol2Records.length - 1];
    const latestNpf = npfRecords[npfRecords.length - 1];

    const dpkDate = latestDpk?.date || '2026-01-07';
    const pbyDate = latestPby?.date || dpkDate;

    setForm({
      dpkDate,
      pbyDate,
      sameDateForPby: dpkDate === pbyDate,
      dpk: {
        tabungan: toInputStr(latestDpk?.tabungan),
        giro: toInputStr(latestDpk?.giro),
        deposito: toInputStr(latestDpk?.deposito),
        target_tabungan: toInputStr(latestDpk?.target_tabungan),
        target_giro: toInputStr(latestDpk?.target_giro),
        target_deposito: toInputStr(latestDpk?.target_deposito),
        tabungan_haji: toInputStr(latestDpk?.tabungan_haji || ''),
        tabungan_bisnis: toInputStr(latestDpk?.tabungan_bisnis || ''),
        tabungan_emas: toInputStr(latestDpk?.tabungan_emas || ''),
        overrideDpkTotal: latestDpk?.dpk ?? null,
      },
      pby: {
        griya: toInputStr(latestPby?.griya),
        griya_cair: toInputStr(latestPby?.griya_cair),
        griya_runoff: toInputStr(latestPby?.griya_runoff),
        target_griya: toInputStr(latestPby?.target_griya),
        oto: toInputStr(latestPby?.oto),
        oto_cair: toInputStr(latestPby?.oto_cair),
        oto_runoff: toInputStr(latestPby?.oto_runoff),
        target_oto: toInputStr(latestPby?.target_oto),
        mitraguna: toInputStr(latestPby?.mitraguna),
        mitraguna_cair: toInputStr(latestPby?.mitraguna_cair),
        mitraguna_runoff: toInputStr(latestPby?.mitraguna_runoff),
        target_mitraguna: toInputStr(latestPby?.target_mitraguna),
        pensiun: toInputStr(latestPby?.pensiun),
        pensiun_cair: toInputStr(latestPby?.pensiun_cair),
        pensiun_runoff: toInputStr(latestPby?.pensiun_runoff),
        target_pensiun: toInputStr(latestPby?.target_pensiun),
        cicil_emas: toInputStr(latestPby?.cicil_emas),
        cicil_emas_cair: toInputStr(latestPby?.cicil_emas_cair),
        cicil_emas_runoff: toInputStr(latestPby?.cicil_emas_runoff),
        target_cicil_emas: toInputStr(latestPby?.target_cicil_emas),
        overrideCfg: latestPby?.cfg ?? null,
        overridePby: latestPby?.pby ?? null,
        overrideTargetCfg: latestPby?.target_cfg ?? null,
        overrideTargetPby: latestPby?.target_pby ?? null,
      },
      kol2: {
        griya: toInputStr(latestKol2?.griya),
        oto: toInputStr(latestKol2?.oto),
        mitraguna: toInputStr(latestKol2?.mitraguna),
        pensiun: toInputStr(latestKol2?.pensiun),
        cicil_emas: toInputStr(latestKol2?.cicil_emas),
        overrideCfg: latestKol2?.cfg ?? null,
        overrideKol2: latestKol2?.kol2 ?? null,
      },
      npf: {
        griya: toInputStr(latestNpf?.griya),
        oto: toInputStr(latestNpf?.oto),
        mitraguna: toInputStr(latestNpf?.mitraguna),
        pensiun: toInputStr(latestNpf?.pensiun),
        cicil_emas: toInputStr(latestNpf?.cicil_emas),
        overrideCfg: latestNpf?.cfg ?? null,
        overrideNpf: latestNpf?.npf ?? null,
      },
    });

    setPdfBaselines({
      fileName,
      metadata,
      dpk: dpkRecords.slice(0, -1),
      pby: pbyRecords.slice(0, -1),
      kol2: kol2Records.slice(0, -1),
      npf: npfRecords.slice(0, -1),
    });
    setManualBaseline(EMPTY_MANUAL_BASELINE);
  };

  const handleFileProcess = async (file) => {
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showToast('error', 'Harap pilih file PDF laporan kinerja BSI (.pdf).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('error', 'Ukuran file PDF maksimal 10 MB.');
      return;
    }

    setParsingPdf(true);
    setStatusMessage(null);

    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file dari perangkat'));
        reader.readAsDataURL(file);
      });

      const res = await authService.parsePdfReport(base64, file.name);
      if (!res.success || !res.data) {
        showToast('error', res.error || 'Gagal membaca tabel dari PDF');
        return;
      }

      applyParsedPdfData(res.data, file.name);
      showToast(
        'success',
        `PDF "${file.name}" berhasil dibaca (${res.data.metadata?.periodsCount || 1} periode ditemukan). Periksa angka di bawah lalu simpan.`
      );
    } catch (err) {
      showToast('error', err.message || 'Gagal memproses file PDF');
    } finally {
      setParsingPdf(false);
    }
  };

  const handleResetForm = () => {
    setForm(EMPTY_FORM);
    setManualBaseline(EMPTY_MANUAL_BASELINE);
    setPdfBaselines(null);
    setStatusMessage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleResetOldDatabase = async () => {
    setResetting(true);
    try {
      const res = await authService.resetAllData();
      if (res.success) {
        setShowResetConfirm(false);
        showToast('success', 'Seluruh data laporan lama berhasil dihapus dari sistem.');
      } else {
        showToast('error', res.error || 'Gagal menghapus data lama.');
      }
    } catch (err) {
      showToast('error', 'Terjadi kesalahan saat menghapus data lama.');
    } finally {
      setResetting(false);
    }
  };

  const handleBatchSave = async (e) => {
    e.preventDefault();
    const dpkPeriod = isoToPeriod(form.dpkDate);
    const effectivePbyDate = form.sameDateForPby ? form.dpkDate : form.pbyDate;
    const pbyPeriod = isoToPeriod(effectivePbyDate);

    if (!dpkPeriod || !pbyPeriod) {
      showToast('error', 'Tanggal periode DPK dan PBY wajib diisi.');
      return;
    }

    setSaving(true);
    setStatusMessage(null);

    try {
      const latestDpkRecord = {
        period: dpkPeriod,
        date: form.dpkDate,
        dpk: dpkTotal,
        tabungan: dpkTabungan,
        giro: dpkGiro,
        deposito: dpkDeposito,
        casa: dpkCasa,
        casa_percentage: Number(dpkCasaPct),
        target_dpk: targetDpk,
        target_tabungan: tTab,
        target_giro: tGiro,
        target_deposito: tDep,
        target_casa: targetCasa,
        tabungan_haji: parseNumOrZero(form.dpk.tabungan_haji),
        tabungan_bisnis: parseNumOrZero(form.dpk.tabungan_bisnis),
        tabungan_emas: parseNumOrZero(form.dpk.tabungan_emas),
        notes: pdfBaselines?.fileName ? `Import PDF ${pdfBaselines.fileName}` : `Input 1 Halaman (${dpkPeriod})`,
      };

      const latestPbyRecord = {
        period: pbyPeriod,
        date: effectivePbyDate,
        griya: parseNumOrZero(form.pby.griya),
        griya_cair: parseNumOrZero(form.pby.griya_cair),
        griya_runoff: parseNumOrZero(form.pby.griya_runoff),
        oto: parseNumOrZero(form.pby.oto),
        oto_cair: parseNumOrZero(form.pby.oto_cair),
        oto_runoff: parseNumOrZero(form.pby.oto_runoff),
        mitraguna: parseNumOrZero(form.pby.mitraguna),
        mitraguna_cair: parseNumOrZero(form.pby.mitraguna_cair),
        mitraguna_runoff: parseNumOrZero(form.pby.mitraguna_runoff),
        pensiun: parseNumOrZero(form.pby.pensiun),
        pensiun_cair: parseNumOrZero(form.pby.pensiun_cair),
        pensiun_runoff: parseNumOrZero(form.pby.pensiun_runoff),
        cicil_emas: parseNumOrZero(form.pby.cicil_emas),
        cicil_emas_cair: parseNumOrZero(form.pby.cicil_emas_cair),
        cicil_emas_runoff: parseNumOrZero(form.pby.cicil_emas_runoff),
        cfg: pbyCfg,
        pwg: pbyPwgSum,
        pby: pbyTotal,
        target_griya: tGriya,
        target_oto: tOto,
        target_mitraguna: tMitra,
        target_pensiun: tPensiun,
        target_cicil_emas: tCicil,
        target_cfg: targetCfg,
        target_pwg: targetPwg,
        target_pby: targetPby,
        notes: pdfBaselines?.fileName ? `Import PDF ${pdfBaselines.fileName}` : `Input 1 Halaman (${pbyPeriod})`,
      };

      const latestKol2Record = {
        period: pbyPeriod,
        date: effectivePbyDate,
        griya: parseNumOrZero(form.kol2.griya),
        oto: parseNumOrZero(form.kol2.oto),
        mitraguna: parseNumOrZero(form.kol2.mitraguna),
        pensiun: parseNumOrZero(form.kol2.pensiun),
        cicil_emas: parseNumOrZero(form.kol2.cicil_emas),
        cfg: kol2Cfg,
        pwg: kol2Pwg,
        kol2: kol2Total,
        notes: pdfBaselines?.fileName ? `Import PDF ${pdfBaselines.fileName}` : `Input 1 Halaman (${pbyPeriod})`,
      };

      const latestNpfRecord = {
        period: pbyPeriod,
        date: effectivePbyDate,
        griya: parseNumOrZero(form.npf.griya),
        oto: parseNumOrZero(form.npf.oto),
        mitraguna: parseNumOrZero(form.npf.mitraguna),
        pensiun: parseNumOrZero(form.npf.pensiun),
        cicil_emas: parseNumOrZero(form.npf.cicil_emas),
        cfg: npfCfg,
        pwg: npfPwg,
        npf: npfTotal,
        notes: pdfBaselines?.fileName ? `Import PDF ${pdfBaselines.fileName}` : `Input 1 Halaman (${pbyPeriod})`,
      };

      // Build baseline arrays (from PDF or manual baseline)
      let baseDpk = pdfBaselines?.dpk ? [...pdfBaselines.dpk] : [];
      let basePby = pdfBaselines?.pby ? [...pdfBaselines.pby] : [];
      let baseKol2 = pdfBaselines?.kol2 ? [...pdfBaselines.kol2] : [];
      let baseNpf = pdfBaselines?.npf ? [...pdfBaselines.npf] : [];

      if (!pdfBaselines && manualBaseline.enabled) {
        const basePeriod = isoToPeriod(manualBaseline.decDate);
        if (basePeriod) {
          const bTab = parseNumOrZero(manualBaseline.dpk.tabungan);
          const bGiro = parseNumOrZero(manualBaseline.dpk.giro);
          const bDep = parseNumOrZero(manualBaseline.dpk.deposito);
          const bCasa = bTab + bGiro;
          const bDpk = bCasa + bDep;
          baseDpk.push({
            period: basePeriod,
            date: manualBaseline.decDate,
            dpk: bDpk,
            tabungan: bTab,
            giro: bGiro,
            deposito: bDep,
            casa: bCasa,
            casa_percentage: bDpk > 0 ? Math.round(((bCasa / bDpk) * 100) * 100) / 100 : 0,
            notes: `Patokan manual (${basePeriod})`,
          });

          const bCfg = parseNumOrZero(manualBaseline.pby.griya) + parseNumOrZero(manualBaseline.pby.oto) + parseNumOrZero(manualBaseline.pby.mitraguna) + parseNumOrZero(manualBaseline.pby.pensiun);
          const bPwg = parseNumOrZero(manualBaseline.pby.cicil_emas);
          basePby.push({
            period: basePeriod,
            date: manualBaseline.decDate,
            griya: parseNumOrZero(manualBaseline.pby.griya),
            oto: parseNumOrZero(manualBaseline.pby.oto),
            mitraguna: parseNumOrZero(manualBaseline.pby.mitraguna),
            pensiun: parseNumOrZero(manualBaseline.pby.pensiun),
            cicil_emas: bPwg,
            cfg: bCfg,
            pwg: bPwg,
            pby: bCfg + bPwg,
            notes: `Patokan manual (${basePeriod})`,
          });

          const bKolCfg = parseNumOrZero(manualBaseline.kol2.griya) + parseNumOrZero(manualBaseline.kol2.oto) + parseNumOrZero(manualBaseline.kol2.mitraguna) + parseNumOrZero(manualBaseline.kol2.pensiun);
          const bKolPwg = parseNumOrZero(manualBaseline.kol2.cicil_emas);
          baseKol2.push({
            period: basePeriod,
            date: manualBaseline.decDate,
            griya: parseNumOrZero(manualBaseline.kol2.griya),
            oto: parseNumOrZero(manualBaseline.kol2.oto),
            mitraguna: parseNumOrZero(manualBaseline.kol2.mitraguna),
            pensiun: parseNumOrZero(manualBaseline.kol2.pensiun),
            cicil_emas: bKolPwg,
            cfg: bKolCfg,
            pwg: bKolPwg,
            kol2: bKolCfg + bKolPwg,
            notes: `Patokan manual (${basePeriod})`,
          });

          const bNpfCfg = parseNumOrZero(manualBaseline.npf.griya) + parseNumOrZero(manualBaseline.npf.oto) + parseNumOrZero(manualBaseline.npf.mitraguna) + parseNumOrZero(manualBaseline.npf.pensiun);
          const bNpfPwg = parseNumOrZero(manualBaseline.npf.cicil_emas);
          baseNpf.push({
            period: basePeriod,
            date: manualBaseline.decDate,
            griya: parseNumOrZero(manualBaseline.npf.griya),
            oto: parseNumOrZero(manualBaseline.npf.oto),
            mitraguna: parseNumOrZero(manualBaseline.npf.mitraguna),
            pensiun: parseNumOrZero(manualBaseline.npf.pensiun),
            cicil_emas: bNpfPwg,
            cfg: bNpfCfg,
            pwg: bNpfPwg,
            npf: bNpfCfg + bNpfPwg,
            notes: `Patokan manual (${basePeriod})`,
          });
        }
      }

      const payload = {
        replaceAll,
        dpkRecords: [...baseDpk.filter((r) => r.period !== latestDpkRecord.period), latestDpkRecord],
        pbyRecords: [...basePby.filter((r) => r.period !== latestPbyRecord.period), latestPbyRecord],
        kol2Records: [...baseKol2.filter((r) => r.period !== latestKol2Record.period), latestKol2Record],
        npfRecords: [...baseNpf.filter((r) => r.period !== latestNpfRecord.period), latestNpfRecord],
      };

      const res = await authService.batchSaveData(payload);
      if (res.success) {
        navigate('/dashboard');
      } else {
        showToast('error', res.error || 'Gagal menyimpan data laporan');
      }
    } catch (err) {
      showToast('error', 'Terjadi kesalahan saat menyimpan seluruh data');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      {statusMessage && (
        <div
          className={`rounded-xl border p-4 flex items-start gap-3 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          )}
          <p className="text-sm font-medium">{statusMessage.text}</p>
        </div>
      )}

      {/* 1. PDF Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const dropped = e.dataTransfer.files?.[0];
          if (dropped) handleFileProcess(dropped);
        }}
        className={`bg-white border-2 border-dashed rounded-xl p-6 transition-colors ${
          isDragging ? 'border-teal-600 bg-teal-50/40' : 'border-slate-300'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
              <Upload className="w-5 h-5 text-teal-700" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Upload PDF Laporan RO (Otomatis Terisi)
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Tarik &amp; lepas file PDF Dashboard Performance di sini, atau pilih file untuk mengisi DPK, PBY, Kol. 2, NPF, dan patokan pembandingnya secara otomatis.
              </p>
              {pdfBaselines && (
                <p className="text-xs font-medium text-teal-800 mt-2 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>
                    Terbaca: {pdfBaselines.fileName} · DPK {isoToPeriod(form.dpkDate)} · PBY/Risiko {isoToPeriod(form.sameDateForPby ? form.dpkDate : form.pbyDate)}
                    {pdfBaselines.dpk.length > 0 ? ` · ${pdfBaselines.dpk.length} periode pembanding ikut tersimpan` : ''}
                  </span>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileProcess(file);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={parsingPdf}
              className="min-h-[40px] px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>{parsingPdf ? 'Membaca PDF...' : 'Pilih File PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetForm}
              className="min-h-[40px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Kosongkan</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Unified Form */}
      <form onSubmit={handleBatchSave} className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {/* Periode & Mode Ganti Laporan */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Periode Laporan</h3>
              <p className="text-xs text-slate-500 mt-0.5">Satuan nominal dalam Rp. Juta</p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={replaceAll}
                onChange={(e) => setReplaceAll(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>Hapus data lama sebelum menyimpan laporan ini</span>
            </label>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4 items-end">
            <div>
              <label className="block text-[11px] sm:text-xs font-semibold text-slate-700 mb-1.5 leading-tight">
                Tanggal DPK ({isoToPeriod(form.dpkDate) || '-'})
              </label>
              <input
                type="date"
                value={form.dpkDate}
                onChange={(e) => setForm((prev) => ({ ...prev, dpkDate: e.target.value }))}
                className="w-full min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 border border-slate-300 rounded-lg text-xs sm:text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] sm:text-xs font-semibold text-slate-700 mb-1.5 leading-tight">
                Tanggal PBY ({isoToPeriod(form.sameDateForPby ? form.dpkDate : form.pbyDate) || '-'})
              </label>
              <input
                type="date"
                value={form.sameDateForPby ? form.dpkDate : form.pbyDate}
                disabled={form.sameDateForPby}
                onChange={(e) => setForm((prev) => ({ ...prev, pbyDate: e.target.value }))}
                className="w-full min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 border border-slate-300 rounded-lg text-xs sm:text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-100 disabled:text-slate-500"
                required
              />
            </div>

            <div className="col-span-2 lg:col-span-1 pb-1 sm:pb-2">
              <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.sameDateForPby}
                  onChange={(e) => setForm((prev) => ({ ...prev, sameDateForPby: e.target.checked }))}
                  className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>Tanggal PBY sama dengan DPK</span>
              </label>
            </div>
          </div>

          {/* PDF Baseline Preview OR Manual Baseline Expander */}
          {pdfBaselines && pdfBaselines.dpk.length > 0 ? (
            <div className="pt-2 text-xs text-slate-600">
              <p className="font-semibold text-slate-800 mb-1.5">
                Data Pembanding dari PDF ({pdfBaselines.dpk.map((d) => d.period).join(', ')})
              </p>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold">Periode</th>
                      <th className="px-3 py-2 text-right font-semibold">DPK</th>
                      <th className="px-3 py-2 text-right font-semibold">Pembiayaan</th>
                      <th className="px-3 py-2 text-right font-semibold">Kol. 2</th>
                      <th className="px-3 py-2 text-right font-semibold">NPF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {pdfBaselines.dpk.map((d, idx) => (
                      <tr key={d.period}>
                        <td className="px-3 py-1.5 text-left font-medium text-slate-800">{d.period}</td>
                        <td className="px-3 py-1.5 text-right text-slate-700">{formatRp(d.dpk)}</td>
                        <td className="px-3 py-1.5 text-right text-slate-700">{formatRp(pdfBaselines.pby[idx]?.pby ?? 0)}</td>
                        <td className="px-3 py-1.5 text-right text-slate-700">{formatRp(pdfBaselines.kol2[idx]?.kol2 ?? 0)}</td>
                        <td className="px-3 py-1.5 text-right text-slate-700">{formatRp(pdfBaselines.npf[idx]?.npf ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <details
              open={manualBaseline.enabled}
              onToggle={(e) => setManualBaseline((prev) => ({ ...prev, enabled: e.currentTarget.open }))}
              className="border border-slate-200 rounded-lg bg-slate-50/60"
            >
              <summary className="px-4 py-2.5 cursor-pointer list-none flex items-center justify-between text-xs sm:text-sm font-semibold text-slate-700">
                <span>Opsional: Isi Patokan Akhir Tahun Lalu untuk Hitungan YTD &amp; Target Posisi (Input Manual)</span>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </summary>
              <div className="px-4 pb-4 pt-2 border-t border-slate-200 space-y-3">
                <div className="max-w-xs">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tanggal Patokan ({isoToPeriod(manualBaseline.decDate)})
                  </label>
                  <input
                    type="date"
                    value={manualBaseline.decDate}
                    onChange={(e) => setManualBaseline((prev) => ({ ...prev, decDate: e.target.value }))}
                    className="w-full min-h-[38px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 text-xs">
                  <div className="space-y-1.5">
                    <p className="font-semibold text-slate-700">DPK Patokan</p>
                    <input type="number" step="any" min="0" placeholder="Tabungan" value={manualBaseline.dpk.tabungan} onChange={(e) => setManualBaseline((p) => ({ ...p, dpk: { ...p.dpk, tabungan: e.target.value } }))} className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono" />
                    <input type="number" step="any" min="0" placeholder="Giro" value={manualBaseline.dpk.giro} onChange={(e) => setManualBaseline((p) => ({ ...p, dpk: { ...p.dpk, giro: e.target.value } }))} className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono" />
                    <input type="number" step="any" min="0" placeholder="Deposito" value={manualBaseline.dpk.deposito} onChange={(e) => setManualBaseline((p) => ({ ...p, dpk: { ...p.dpk, deposito: e.target.value } }))} className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono" />
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-semibold text-slate-700">PBY Patokan</p>
                    {PBY_PRODUCTS.map((prod) => (
                      <input key={prod.key} type="number" step="any" min="0" placeholder={prod.label} value={manualBaseline.pby[prod.key]} onChange={(e) => setManualBaseline((p) => ({ ...p, pby: { ...p.pby, [prod.key]: e.target.value } }))} className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono" />
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-semibold text-slate-700">Kol. 2 Patokan</p>
                    {PBY_PRODUCTS.map((prod) => (
                      <input key={prod.key} type="number" step="any" min="0" placeholder={prod.label} value={manualBaseline.kol2[prod.key]} onChange={(e) => setManualBaseline((p) => ({ ...p, kol2: { ...p.kol2, [prod.key]: e.target.value } }))} className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono" />
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-semibold text-slate-700">NPF Patokan</p>
                    {PBY_PRODUCTS.map((prod) => (
                      <input key={prod.key} type="number" step="any" min="0" placeholder={prod.label} value={manualBaseline.npf[prod.key]} onChange={(e) => setManualBaseline((p) => ({ ...p, npf: { ...p.npf, [prod.key]: e.target.value } }))} className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono" />
                    ))}
                  </div>
                </div>
              </div>
            </details>
          )}
        </div>

        {/* Bagian 1: DPK */}
        <div className="p-3.5 sm:p-6 space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">01. Dana Pihak Ketiga (DPK)</h3>
            <div className="flex items-center gap-3 sm:gap-4 text-xs sm:text-sm font-mono tabular-nums text-slate-700">
              <span>CASA: <strong className="text-slate-900">{formatRp(dpkCasa)}</strong> ({dpkCasaPct}%)</span>
              <span>Total DPK: <strong className="text-teal-800">{formatRp(dpkTotal)}</strong></span>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
            {[
              { key: 'tabungan', targetKey: 'target_tabungan', label: 'Tabungan' },
              { key: 'giro', targetKey: 'target_giro', label: 'Giro' },
              { key: 'deposito', targetKey: 'target_deposito', label: 'Deposito' },
            ].map((row) => (
              <div key={row.key} className="p-2.5 sm:p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <p className="text-xs font-bold text-slate-800">{row.label}</p>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Realisasi (Rp Juta)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={form.dpk[row.key]}
                    onChange={(e) => handleDpkFieldChange(row.key, e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs sm:text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Target Growth</label>
                  <input
                    type="number"
                    step="any"
                    value={form.dpk[row.targetKey]}
                    onChange={(e) => handleDpkFieldChange(row.targetKey, e.target.value)}
                    placeholder="-"
                    className="w-full min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs sm:text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Tabungan Khusus (tidak ada di PDF RO, opsional) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4 pt-1">
            {[
              { key: 'tabungan_haji', label: 'Tabungan Haji (Opsional)' },
              { key: 'tabungan_bisnis', label: 'Tabungan Bisnis (Opsional)' },
              { key: 'tabungan_emas', label: 'Tabungan Emas (Opsional)' },
            ].map((item) => (
              <div key={item.key}>
                <label className="block text-[11px] sm:text-xs font-medium text-slate-600 mb-1 leading-tight">{item.label}</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={form.dpk[item.key]}
                  onChange={(e) => handleDpkFieldChange(item.key, e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 border border-slate-300 rounded-md text-xs sm:text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Bagian 2: Pembiayaan (PBY) */}
        <div className="p-3.5 sm:p-6 space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">02. Pembiayaan (PBY)</h3>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:gap-4 text-xs sm:text-sm font-mono tabular-nums text-slate-700">
              <span>CFG: <strong className="text-slate-900">{formatRp(pbyCfg)}</strong></span>
              <span>PWG: <strong className="text-slate-900">{formatRp(pbyPwgSum)}</strong></span>
              <span>Cair: <strong className="text-emerald-700">{formatRp(pbyCairTotal)}</strong></span>
              <span>Run Off: <strong className="text-red-600">{formatRp(pbyRunoffTotal)}</strong></span>
              <span>Total PBY: <strong className="text-teal-800">{formatRp(pbyTotal)}</strong></span>
            </div>
          </div>

          {/* Mobile 2-Column PBY Cards */}
          <div className="grid grid-cols-2 gap-2.5 md:hidden">
            {PBY_PRODUCTS.map((prod) => (
              <div key={prod.key} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-xs font-bold text-slate-800 leading-tight">{prod.label}</p>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">{prod.group}</span>
                </div>
                <div className="space-y-1.5">
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Realisasi</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={form.pby[prod.key]}
                      onChange={(e) => handlePbyFieldChange(prod.key, e.target.value)}
                      placeholder="0"
                      className="w-full min-h-[34px] px-2 py-1 bg-white border border-slate-300 rounded font-mono tabular-nums text-xs focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Cair</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={form.pby[`${prod.key}_cair`]}
                        onChange={(e) => handlePbyFieldChange(`${prod.key}_cair`, e.target.value)}
                        placeholder="0"
                        className="w-full min-h-[32px] px-1.5 py-1 bg-white border border-slate-300 rounded font-mono tabular-nums text-xs focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Run Off</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={form.pby[`${prod.key}_runoff`]}
                        onChange={(e) => handlePbyFieldChange(`${prod.key}_runoff`, e.target.value)}
                        placeholder="0"
                        className="w-full min-h-[32px] px-1.5 py-1 bg-white border border-slate-300 rounded font-mono tabular-nums text-xs focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Target Growth</label>
                    <input
                      type="number"
                      step="any"
                      value={form.pby[`target_${prod.key}`]}
                      onChange={(e) => handlePbyFieldChange(`target_${prod.key}`, e.target.value)}
                      placeholder="-"
                      className="w-full min-h-[34px] px-2 py-1 bg-white border border-slate-300 rounded font-mono tabular-nums text-xs focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop/Tablet PBY Table */}
          <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-lg">
            <table className="min-w-full text-xs sm:text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold">Produk</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Realisasi</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Cair</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Run Off</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Target Growth</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {PBY_PRODUCTS.map((prod) => (
                  <tr key={prod.key}>
                    <td className="px-3 py-2 font-medium text-slate-800 whitespace-nowrap">
                      {prod.label} <span className="text-slate-400 text-xs">· {prod.group}</span>
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={form.pby[prod.key]}
                        onChange={(e) => handlePbyFieldChange(prod.key, e.target.value)}
                        placeholder="0"
                        className="w-full min-w-[110px] min-h-[36px] px-2.5 py-1 border border-slate-300 rounded font-mono tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={form.pby[`${prod.key}_cair`]}
                        onChange={(e) => handlePbyFieldChange(`${prod.key}_cair`, e.target.value)}
                        placeholder="0"
                        className="w-full min-w-[95px] min-h-[36px] px-2.5 py-1 border border-slate-300 rounded font-mono tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={form.pby[`${prod.key}_runoff`]}
                        onChange={(e) => handlePbyFieldChange(`${prod.key}_runoff`, e.target.value)}
                        placeholder="0"
                        className="w-full min-w-[95px] min-h-[36px] px-2.5 py-1 border border-slate-300 rounded font-mono tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        step="any"
                        value={form.pby[`target_${prod.key}`]}
                        onChange={(e) => handlePbyFieldChange(`target_${prod.key}`, e.target.value)}
                        placeholder="-"
                        className="w-full min-w-[100px] min-h-[36px] px-2.5 py-1 border border-slate-300 rounded font-mono tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bagian 3 & 4: Kol. 2 dan NPF */}
        <div className="p-3.5 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
          {/* Kol. 2 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">03. Kolektibilitas 2 (Kol. 2)</h3>
              <span className="text-xs sm:text-sm font-mono tabular-nums text-slate-700">
                Total: <strong className="text-slate-900">{formatRp(kol2Total)}</strong> ({pbyTotal > 0 ? ((kol2Total / pbyTotal) * 100).toFixed(2) : '0.00'}%)
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {PBY_PRODUCTS.map((prod) => (
                <div key={prod.key}>
                  <label className="block text-xs font-medium text-slate-600 mb-1">{prod.label}</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={form.kol2[prod.key]}
                    onChange={(e) => handleCreditFieldChange('kol2', prod.key, e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-md text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* NPF */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">04. Non-Performing Financing (NPF)</h3>
              <span className="text-xs sm:text-sm font-mono tabular-nums text-slate-700">
                Total: <strong className="text-slate-900">{formatRp(npfTotal)}</strong> ({pbyTotal > 0 ? ((npfTotal / pbyTotal) * 100).toFixed(2) : '0.00'}%)
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {PBY_PRODUCTS.map((prod) => (
                <div key={prod.key}>
                  <label className="block text-xs font-medium text-slate-600 mb-1">{prod.label}</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={form.npf[prod.key]}
                    onChange={(e) => handleCreditFieldChange('npf', prod.key, e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-md text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Action Footer */}
        <div className="p-5 sm:p-6 bg-slate-50/70 rounded-b-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="min-h-[40px] px-4 py-2 border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs sm:text-sm font-medium rounded-lg inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>Hapus Semua Data Lama</span>
          </button>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Semua & Buka Summary'}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </form>

      {/* Inline Confirmation Modal for Deleting All Old Data */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h4 className="text-base font-bold text-slate-900">Hapus Seluruh Data Laporan?</h4>
            <p className="text-sm text-slate-600">
              Semua data DPK, Pembiayaan, Kol. 2, dan NPF dari PDF sebelumnya akan dikosongkan. Tindakan ini tidak bisa dibatalkan.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                disabled={resetting}
                className="min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleResetOldDatabase}
                disabled={resetting}
                className="min-h-[40px] px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg disabled:opacity-60"
              >
                {resetting ? 'Menghapus...' : 'Ya, Hapus Semua'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UnifiedInput;
