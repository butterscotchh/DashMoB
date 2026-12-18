import axios from 'axios';
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  deleteUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  query,
  where,
  limit,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, firebaseConfig, OperationType, handleFirestoreError } from '../firebase';
import { sortByPeriodAsc, parsePeriodDate } from '../utils/periodUtils';

const envApiUrl = process.env.REACT_APP_API_URL;
const isLocalhostUrl = envApiUrl && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(envApiUrl);
const API_BASE_URL = envApiUrl && !isLocalhostUrl ? envApiUrl : '';

const BRANCH_INFO = {
  id: 'KCP-TEMPO-001',
  name: 'KCP Jakarta Tempo Pavillion 2',
  area: 'AREA JAKARTA SAHARJO',
};

const BOOTSTRAP_ADMIN_EMAIL = 'abthalakbar@gmail.com';
const RESERVED_ADMIN_EMAIL = 'admin.tempo2@bsi-tempo2.local';
const RESERVED_ADMIN_USERNAME = 'admin.tempo2';
const USERNAME_DOMAIN = 'bsi-tempo2.local';

const KPI_COLLECTIONS = new Set(['dpk_data', 'tabungan_data', 'pby_data', 'kol2_data', 'npf_data']);

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
  timeout: 25000,
});

api.interceptors.request.use(async (config) => {
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      config.headers.Authorization = `Bearer ${token}`;
    } catch (_) {
      // let request proceed without token so backend responds 401 cleanly
    }
  }
  return config;
});

let inMemoryUser = null;
let inMemoryIsAdmin = false;
let authReadyResolved = false;
let authReadyPromise = null;

const waitForAuthReady = () => {
  if (authReadyResolved) {
    return Promise.resolve(auth.currentUser);
  }
  if (!authReadyPromise) {
    authReadyPromise = new Promise((resolve) => {
      const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
        authReadyResolved = true;
        unsubscribe();
        resolve(firebaseUser);
      });
    });
  }
  return authReadyPromise;
};

onAuthStateChanged(auth, (firebaseUser) => {
  authReadyResolved = true;
  if (!firebaseUser) {
    inMemoryUser = null;
    inMemoryIsAdmin = false;
  }
});

const getSecondaryProvisionerAuth = () => {
  const secondaryApp = getApps().some((a) => a.name === 'provisioner')
    ? getApp('provisioner')
    : initializeApp(firebaseConfig, 'provisioner');
  return getAuth(secondaryApp);
};

const getDeviceType = () => {
  if (typeof navigator === 'undefined') return 'Desktop';
  const ua = navigator.userAgent || '';
  if (/mobile/i.test(ua)) return 'Mobile';
  if (/tablet/i.test(ua)) return 'Tablet';
  return 'Desktop';
};

const buildSafeUsername = (email, uid = '') => {
  const localPart = String(email || '').split('@')[0] || '';
  const sanitized = localPart
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '');
  if (sanitized.length >= 2) {
    return sanitized.slice(0, 60);
  }
  return `staff_${String(uid || 'user').slice(0, 12)}`.slice(0, 60);
};

const resolveAuthIdentity = (usernameOrEmail) => {
  const raw = String(usernameOrEmail || '').trim().toLowerCase();
  if (!raw) {
    throw new Error('Username wajib diisi.');
  }
  if (raw.includes('@')) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
      throw new Error('Format email atau username tidak valid.');
    }
    return {
      email: raw.slice(0, 160),
      username: buildSafeUsername(raw),
    };
  }
  if (!/^[a-z0-9_.-]{3,60}$/.test(raw)) {
    throw new Error(
      'Username minimal 3 karakter dan hanya boleh huruf, angka, titik (.), garis bawah (_), atau tanda hubung (-).'
    );
  }
  return {
    email: `${raw}@${USERNAME_DOMAIN}`,
    username: raw,
  };
};

const mapFirebaseAuthError = (error) => {
  const code = error?.code || '';
  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      message:
        'Metode login Email/Password belum diaktifkan di Firebase Console. Aktifkan Email/Password di Firebase Console > Authentication > Sign-in method.',
    };
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return { code, message: 'Username atau password salah.' };
  }
  if (code === 'auth/email-already-in-use') {
    return { code, message: 'Username sudah terdaftar. Silakan gunakan username lain.' };
  }
  if (code === 'auth/weak-password') {
    return { code, message: 'Password minimal 6 karakter.' };
  }
  if (code === 'auth/invalid-email') {
    return { code, message: 'Format username tidak valid.' };
  }
  if (code === 'auth/too-many-requests') {
    return {
      code,
      message: 'Terlalu banyak percobaan login. Silakan tunggu beberapa menit lalu coba lagi.',
    };
  }
  if (code === 'auth/user-disabled') {
    return { code, message: 'Akun Anda telah dinonaktifkan.' };
  }
  if (code === 'auth/requires-recent-login') {
    return {
      code,
      message: 'Demi keamanan, silakan logout lalu login kembali sebelum mengubah password.',
    };
  }
  return {
    code,
    message: error?.message || 'Terjadi kesalahan autentikasi. Silakan coba lagi.',
  };
};

const validatePeriod = (period) => {
  const clean = typeof period === 'string' ? period.trim() : '';
  if (!clean || !/^[A-Za-z0-9-]{1,32}$/.test(clean)) {
    throw new Error('Format period tidak valid');
  }
  return clean;
};

const pad2 = (n) => String(n).padStart(2, '0');

const resolveIsoDate = (rawDate, periodStr) => {
  if (rawDate && typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())) {
    return rawDate.trim();
  }
  const parsed = parsePeriodDate(periodStr);
  if (parsed && parsed.getTime() > 0) {
    return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
  }
  return '1970-01-01';
};

const toNumOrZero = (val) => {
  if (val === undefined || val === null || val === '' || val === 'null') return 0;
  const num = Number(val);
  return Number.isFinite(num) ? num : 0;
};

const toNullableNum = (val) => {
  if (val === undefined || val === null || val === '' || val === 'null') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
};

const normalizeNotes = (notes) => {
  if (notes === undefined || notes === null || notes === 'null') return '';
  return String(notes).trim().slice(0, 500);
};

const makeBranchDocId = (period) => {
  const clean = `${BRANCH_INFO.id}__${period}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  return clean.slice(0, 128);
};

const getActorName = () => {
  const raw = inMemoryUser?.username || inMemoryUser?.full_name || auth.currentUser?.email || 'staff';
  return String(raw).trim().slice(0, 120) || 'staff';
};

const requireAuthUser = async () => {
  const firebaseUser = auth.currentUser || (await waitForAuthReady());
  return firebaseUser || null;
};

const checkIsRulesAdmin = async (firebaseUser) => {
  if (!firebaseUser) return false;
  const emailLower = firebaseUser.email?.toLowerCase() || '';
  if (
    emailLower === RESERVED_ADMIN_EMAIL ||
    (emailLower === BOOTSTRAP_ADMIN_EMAIL && firebaseUser.emailVerified === true)
  ) {
    inMemoryIsAdmin = true;
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
    inMemoryIsAdmin = adminSnap.exists();
    return inMemoryIsAdmin;
  } catch (_) {
    inMemoryIsAdmin = false;
    return false;
  }
};

const ensureUserProfile = async (firebaseUser) => {
  if (!firebaseUser) return null;
  const userRef = doc(db, 'users', firebaseUser.uid);
  const isAdmin = await checkIsRulesAdmin(firebaseUser);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
  }

  if (snap && snap.exists()) {
    const data = snap.data();
    if (data.is_active === false) {
      await signOut(auth).catch(() => {});
      inMemoryUser = null;
      inMemoryIsAdmin = false;
      throw new Error('Akun Anda telah dinonaktifkan oleh Admin.');
    }
    const role = isAdmin ? 'admin' : 'staff';
    if (isAdmin && data.role !== 'admin') {
      await updateDoc(userRef, {
        role: 'admin',
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    const userObj = {
      id: firebaseUser.uid,
      ...data,
      uid: firebaseUser.uid,
      role,
      branch: BRANCH_INFO,
    };
    inMemoryUser = userObj;
    return userObj;
  }

  const email = String(firebaseUser.email || '').trim().slice(0, 160);
  const fullName = String(firebaseUser.displayName || email.split('@')[0] || 'Petugas BSI')
    .trim()
    .slice(0, 120);
  const username = buildSafeUsername(email, firebaseUser.uid);
  const role = isAdmin ? 'admin' : 'staff';

  const newUserDoc = {
    uid: firebaseUser.uid,
    email,
    full_name: fullName,
    username,
    employee_id: `BSI-${firebaseUser.uid.slice(0, 6).toUpperCase()}`,
    branch_code: BRANCH_INFO.id,
    position: isAdmin ? 'Admin Cabang' : 'Staff Cabang',
    role,
    is_active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(userRef, newUserDoc);
    if (isAdmin) {
      await setDoc(doc(db, 'admins', firebaseUser.uid), {
        uid: firebaseUser.uid,
        email,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${firebaseUser.uid}`);
  }

  const createdUser = {
    id: firebaseUser.uid,
    ...newUserDoc,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    branch: BRANCH_INFO,
  };
  inMemoryUser = createdUser;
  return createdUser;
};

const queryCollectionRecords = async (collectionName, firebaseUser) => {
  const colRef = collection(db, collectionName);
  let q;
  if (KPI_COLLECTIONS.has(collectionName)) {
    q = query(colRef, where('branch_id', '==', BRANCH_INFO.id), limit(100));
  } else if (collectionName === 'activity_logs') {
    const isAdmin = inMemoryIsAdmin || (await checkIsRulesAdmin(firebaseUser));
    q = isAdmin
      ? query(colRef, limit(100))
      : query(colRef, where('ownerId', '==', firebaseUser.uid), limit(100));
  } else {
    q = query(colRef, limit(100));
  }

  try {
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ _docId: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
    return [];
  }
};

const findDocByPeriod = async (collectionName, period) => {
  const cleanPeriod = validatePeriod(period);
  const canonicalId = makeBranchDocId(cleanPeriod);
  const canonicalRef = doc(db, collectionName, canonicalId);

  try {
    const canonicalSnap = await getDoc(canonicalRef);
    if (canonicalSnap.exists()) {
      return { id: canonicalSnap.id, ref: canonicalRef, data: canonicalSnap.data() };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${collectionName}/${canonicalId}`);
  }

  const colRef = collection(db, collectionName);
  const q = query(
    colRef,
    where('branch_id', '==', BRANCH_INFO.id),
    where('period', '==', cleanPeriod),
    limit(1)
  );

  try {
    const snap = await getDocs(q);
    if (!snap.empty) {
      const first = snap.docs[0];
      return { id: first.id, ref: first.ref, data: first.data() };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }

  return null;
};

const buildDpkPayload = (item, uid, createdBy, isUpdate = false) => {
  const period = validatePeriod(item.period);
  const date = resolveIsoDate(item.date, period);
  const tabungan = toNumOrZero(item.tabungan);
  const giro = toNumOrZero(item.giro);
  const deposito = toNumOrZero(item.deposito);
  const casa = item.casa !== undefined && item.casa !== null && item.casa !== ''
    ? toNumOrZero(item.casa)
    : tabungan + giro;
  const dpk = item.dpk !== undefined && item.dpk !== null && item.dpk !== ''
    ? toNumOrZero(item.dpk)
    : casa + deposito;
  const casa_percentage = item.casa_percentage !== undefined && item.casa_percentage !== null && item.casa_percentage !== ''
    ? toNumOrZero(item.casa_percentage)
    : dpk > 0
      ? Math.round(((casa / dpk) * 100) * 100) / 100
      : 0;

  const mutable = {
    period,
    date,
    branch_id: BRANCH_INFO.id,
    branch_name: BRANCH_INFO.name,
    area: BRANCH_INFO.area,
    dpk,
    tabungan,
    giro,
    deposito,
    casa,
    casa_percentage,
    target_dpk: toNullableNum(item.target_dpk),
    target_tabungan: toNullableNum(item.target_tabungan),
    target_giro: toNullableNum(item.target_giro),
    target_deposito: toNullableNum(item.target_deposito),
    target_casa: toNullableNum(item.target_casa),
    tabungan_haji: toNumOrZero(item.tabungan_haji),
    tabungan_bisnis: toNumOrZero(item.tabungan_bisnis),
    tabungan_emas: toNumOrZero(item.tabungan_emas),
    notes: normalizeNotes(item.notes),
    created_by: createdBy,
    updatedAt: serverTimestamp(),
  };

  if (isUpdate) return mutable;
  return {
    ownerId: uid,
    ...mutable,
    createdAt: serverTimestamp(),
  };
};

const buildTabunganPayload = (item, uid, createdBy, isUpdate = false) => {
  const period = validatePeriod(item.period);
  const date = resolveIsoDate(item.date, period);
  const tabungan_haji = toNumOrZero(item.tabungan_haji);
  const tabungan_bisnis = toNumOrZero(item.tabungan_bisnis);
  const tabungan_emas = toNumOrZero(item.tabungan_emas);
  const tabungan_total = tabungan_haji + tabungan_bisnis + tabungan_emas;

  const mutable = {
    period,
    date,
    branch_id: BRANCH_INFO.id,
    branch_name: BRANCH_INFO.name,
    area: BRANCH_INFO.area,
    tabungan_haji,
    tabungan_bisnis,
    tabungan_emas,
    tabungan_total,
    notes: normalizeNotes(item.notes),
    created_by: createdBy,
    updatedAt: serverTimestamp(),
  };

  if (isUpdate) return mutable;
  return {
    ownerId: uid,
    ...mutable,
    createdAt: serverTimestamp(),
  };
};

const buildPbyPayload = (item, uid, createdBy, isUpdate = false) => {
  const period = validatePeriod(item.period);
  const date = resolveIsoDate(item.date, period);

  const sme = toNumOrZero(item.sme);
  const mikro = toNumOrZero(item.mikro);
  const griya = toNumOrZero(item.griya);
  const oto = toNumOrZero(item.oto);
  const mitraguna = toNumOrZero(item.mitraguna);
  const pensiun = toNumOrZero(item.pensiun);
  const gadai_emas = toNumOrZero(item.gadai_emas);
  const cicil_emas = toNumOrZero(item.cicil_emas);

  const cfg = item.cfg !== undefined && item.cfg !== null && item.cfg !== ''
    ? toNumOrZero(item.cfg)
    : griya + oto + mitraguna + pensiun;
  const pwg = item.pwg !== undefined && item.pwg !== null && item.pwg !== ''
    ? toNumOrZero(item.pwg)
    : gadai_emas + cicil_emas;
  const pby = item.pby !== undefined && item.pby !== null && item.pby !== ''
    ? toNumOrZero(item.pby)
    : sme + mikro + cfg + pwg;

  const cair_sme = toNumOrZero(item.cair_sme ?? item.sme_cair);
  const cair_mikro = toNumOrZero(item.cair_mikro ?? item.mikro_cair);
  const cair_griya = toNumOrZero(item.cair_griya ?? item.griya_cair);
  const cair_oto = toNumOrZero(item.cair_oto ?? item.oto_cair);
  const cair_mitraguna = toNumOrZero(item.cair_mitraguna ?? item.mitraguna_cair);
  const cair_pensiun = toNumOrZero(item.cair_pensiun ?? item.pensiun_cair);
  const cair_gadai_emas = toNumOrZero(item.cair_gadai_emas ?? item.gadai_emas_cair);
  const cair_cicil_emas = toNumOrZero(item.cair_cicil_emas ?? item.cicil_emas_cair);
  const cair_cfg = (item.cair_cfg ?? item.cfg_cair) !== undefined
    ? toNumOrZero(item.cair_cfg ?? item.cfg_cair)
    : cair_griya + cair_oto + cair_mitraguna + cair_pensiun;
  const cair_pwg = (item.cair_pwg ?? item.pwg_cair) !== undefined
    ? toNumOrZero(item.cair_pwg ?? item.pwg_cair)
    : cair_gadai_emas + cair_cicil_emas;
  const cair_pby = (item.cair_pby ?? item.pby_cair) !== undefined
    ? toNumOrZero(item.cair_pby ?? item.pby_cair)
    : cair_sme + cair_mikro + cair_cfg + cair_pwg;

  const runoff_sme = toNumOrZero(item.runoff_sme ?? item.sme_runoff);
  const runoff_mikro = toNumOrZero(item.runoff_mikro ?? item.mikro_runoff);
  const runoff_griya = toNumOrZero(item.runoff_griya ?? item.griya_runoff);
  const runoff_oto = toNumOrZero(item.runoff_oto ?? item.oto_runoff);
  const runoff_mitraguna = toNumOrZero(item.runoff_mitraguna ?? item.mitraguna_runoff);
  const runoff_pensiun = toNumOrZero(item.runoff_pensiun ?? item.pensiun_runoff);
  const runoff_gadai_emas = toNumOrZero(item.runoff_gadai_emas ?? item.gadai_emas_runoff);
  const runoff_cicil_emas = toNumOrZero(item.runoff_cicil_emas ?? item.cicil_emas_runoff);
  const runoff_cfg = (item.runoff_cfg ?? item.cfg_runoff) !== undefined
    ? toNumOrZero(item.runoff_cfg ?? item.cfg_runoff)
    : runoff_griya + runoff_oto + runoff_mitraguna + runoff_pensiun;
  const runoff_pwg = (item.runoff_pwg ?? item.pwg_runoff) !== undefined
    ? toNumOrZero(item.runoff_pwg ?? item.pwg_runoff)
    : runoff_gadai_emas + runoff_cicil_emas;
  const runoff_pby = (item.runoff_pby ?? item.pby_runoff) !== undefined
    ? toNumOrZero(item.runoff_pby ?? item.pby_runoff)
    : runoff_sme + runoff_mikro + runoff_cfg + runoff_pwg;

  const mutable = {
    period,
    date,
    branch_id: BRANCH_INFO.id,
    branch_name: BRANCH_INFO.name,
    area: BRANCH_INFO.area,
    pby,
    sme,
    mikro,
    cfg,
    griya,
    oto,
    mitraguna,
    pensiun,
    pwg,
    cicil_emas,
    gadai_emas,
    target_pby: toNullableNum(item.target_pby),
    target_sme: toNullableNum(item.target_sme),
    target_mikro: toNullableNum(item.target_mikro),
    target_cfg: toNullableNum(item.target_cfg),
    target_griya: toNullableNum(item.target_griya),
    target_oto: toNullableNum(item.target_oto),
    target_mitraguna: toNullableNum(item.target_mitraguna),
    target_pensiun: toNullableNum(item.target_pensiun),
    target_pwg: toNullableNum(item.target_pwg),
    target_cicil_emas: toNullableNum(item.target_cicil_emas),
    target_gadai_emas: toNullableNum(item.target_gadai_emas),
    cair_pby,
    cair_sme,
    cair_mikro,
    cair_cfg,
    cair_griya,
    cair_oto,
    cair_mitraguna,
    cair_pensiun,
    cair_pwg,
    cair_cicil_emas,
    cair_gadai_emas,
    runoff_pby,
    runoff_sme,
    runoff_mikro,
    runoff_cfg,
    runoff_griya,
    runoff_oto,
    runoff_mitraguna,
    runoff_pensiun,
    runoff_pwg,
    runoff_cicil_emas,
    runoff_gadai_emas,
    notes: normalizeNotes(item.notes),
    created_by: createdBy,
    updatedAt: serverTimestamp(),
  };

  if (isUpdate) return mutable;
  return {
    ownerId: uid,
    ...mutable,
    createdAt: serverTimestamp(),
  };
};

const mapPbyRecordForClient = (item) => {
  if (!item) return item;
  return {
    ...item,
    pby_cair: item.pby_cair ?? item.cair_pby ?? 0,
    sme_cair: item.sme_cair ?? item.cair_sme ?? 0,
    mikro_cair: item.mikro_cair ?? item.cair_mikro ?? 0,
    cfg_cair: item.cfg_cair ?? item.cair_cfg ?? 0,
    griya_cair: item.griya_cair ?? item.cair_griya ?? 0,
    oto_cair: item.oto_cair ?? item.cair_oto ?? 0,
    mitraguna_cair: item.mitraguna_cair ?? item.cair_mitraguna ?? 0,
    pensiun_cair: item.pensiun_cair ?? item.cair_pensiun ?? 0,
    pwg_cair: item.pwg_cair ?? item.cair_pwg ?? 0,
    cicil_emas_cair: item.cicil_emas_cair ?? item.cair_cicil_emas ?? 0,
    gadai_emas_cair: item.gadai_emas_cair ?? item.cair_gadai_emas ?? 0,
    pby_runoff: item.pby_runoff ?? item.runoff_pby ?? 0,
    sme_runoff: item.sme_runoff ?? item.runoff_sme ?? 0,
    mikro_runoff: item.mikro_runoff ?? item.runoff_mikro ?? 0,
    cfg_runoff: item.cfg_runoff ?? item.runoff_cfg ?? 0,
    griya_runoff: item.griya_runoff ?? item.runoff_griya ?? 0,
    oto_runoff: item.oto_runoff ?? item.runoff_oto ?? 0,
    mitraguna_runoff: item.mitraguna_runoff ?? item.runoff_mitraguna ?? 0,
    pensiun_runoff: item.pensiun_runoff ?? item.runoff_pensiun ?? 0,
    pwg_runoff: item.pwg_runoff ?? item.runoff_pwg ?? 0,
    cicil_emas_runoff: item.cicil_emas_runoff ?? item.runoff_cicil_emas ?? 0,
    gadai_emas_runoff: item.gadai_emas_runoff ?? item.runoff_gadai_emas ?? 0,
  };
};

const buildCreditRiskPayload = (item, uid, createdBy, totalKey, isUpdate = false) => {
  const period = validatePeriod(item.period);
  const date = resolveIsoDate(item.date, period);
  const sme = toNumOrZero(item.sme);
  const mikro = toNumOrZero(item.mikro);
  const griya = toNumOrZero(item.griya);
  const oto = toNumOrZero(item.oto);
  const mitraguna = toNumOrZero(item.mitraguna);
  const pensiun = toNumOrZero(item.pensiun);
  const gadai_emas = toNumOrZero(item.gadai_emas);
  const cicil_emas = toNumOrZero(item.cicil_emas);

  const cfg = item.cfg !== undefined && item.cfg !== null && item.cfg !== ''
    ? toNumOrZero(item.cfg)
    : griya + oto + mitraguna + pensiun;
  const pwg = item.pwg !== undefined && item.pwg !== null && item.pwg !== ''
    ? toNumOrZero(item.pwg)
    : gadai_emas + cicil_emas;
  const total = item[totalKey] !== undefined && item[totalKey] !== null && item[totalKey] !== ''
    ? toNumOrZero(item[totalKey])
    : sme + mikro + cfg + pwg;

  const mutable = {
    period,
    date,
    branch_id: BRANCH_INFO.id,
    branch_name: BRANCH_INFO.name,
    area: BRANCH_INFO.area,
    [totalKey]: total,
    sme,
    mikro,
    cfg,
    griya,
    oto,
    mitraguna,
    pensiun,
    pwg,
    cicil_emas,
    gadai_emas,
    notes: normalizeNotes(item.notes),
    created_by: createdBy,
    updatedAt: serverTimestamp(),
  };

  if (isUpdate) return mutable;
  return {
    ownerId: uid,
    ...mutable,
    createdAt: serverTimestamp(),
  };
};

const ACTION_DESCRIPTIONS = {
  login: 'Login ke sistem',
  logout: 'Logout dari dashboard',
  register_staff: 'Registrasi akun Staff baru',
  create_user: 'Menambahkan akun pengguna baru',
  update_user_role: 'Memperbarui role / status akun pengguna',
  change_password: 'Mengubah password akun',
  update_profile: 'Memperbarui profil pengguna',
  create_dpk: 'Menyimpan data DPK baru',
  update_dpk: 'Memperbarui data DPK',
  delete_dpk: 'Menghapus data DPK',
  create_pby: 'Menyimpan data PBY baru',
  update_pby: 'Memperbarui data PBY',
  delete_pby: 'Menghapus data PBY',
  create_kol2: 'Menyimpan data Kol. 2 baru',
  update_kol2: 'Memperbarui data Kol. 2',
  delete_kol2: 'Menghapus data Kol. 2',
  create_npf: 'Menyimpan data NPF baru',
  update_npf: 'Memperbarui data NPF',
  delete_npf: 'Menghapus data NPF',
  create_tabungan: 'Menyimpan data Tabungan baru',
  update_tabungan: 'Memperbarui data Tabungan',
  delete_tabungan: 'Menghapus data Tabungan',
  parse_pdf: 'Membaca laporan PDF RO',
  batch_import_data: 'Menyimpan seluruh segmen / Import PDF',
  reset_all_data: 'Menghapus seluruh data laporan cabang',
};

const authService = {
  // ============ AUTHENTICATION (USERNAME + PASSWORD & 2-ROLE RBAC) ============

  async login(usernameOrEmail, password) {
    try {
      const { email } = resolveAuthIdentity(usernameOrEmail);
      if (!password) {
        return { success: false, error: 'Password wajib diisi.' };
      }

      const credential = await signInWithEmailAndPassword(auth, email, password);
      const userProfile = await ensureUserProfile(credential.user);

      await this.logActivity('login', {
        username: userProfile.username,
        user_name: userProfile.full_name,
        role: userProfile.role,
        description: ACTION_DESCRIPTIONS.login,
      });

      return {
        success: true,
        user: userProfile,
      };
    } catch (error) {
      console.error('Login error:', error);
      const mapped = mapFirebaseAuthError(error);
      return {
        success: false,
        code: mapped.code,
        error: mapped.message,
      };
    }
  },

  async registerStaff({ full_name, username, position, password }) {
    try {
      const cleanName = String(full_name || '').trim().slice(0, 120);
      const cleanPosition = String(position || 'Staff Cabang').trim().slice(0, 80) || 'Staff Cabang';
      if (!cleanName) {
        return { success: false, error: 'Nama lengkap wajib diisi.' };
      }
      if (!password || String(password).length < 6) {
        return { success: false, error: 'Password minimal 6 karakter.' };
      }

      const { email, username: cleanUsername } = resolveAuthIdentity(username);
      if (cleanUsername === RESERVED_ADMIN_USERNAME || email === RESERVED_ADMIN_EMAIL) {
        return { success: false, error: 'Username ini dicadangkan khusus untuk Admin cabang.' };
      }
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      const firebaseUser = credential.user;

      const userPayload = {
        uid: firebaseUser.uid,
        email,
        full_name: cleanName,
        username: cleanUsername,
        employee_id: `BSI-${firebaseUser.uid.slice(0, 6).toUpperCase()}`,
        branch_code: BRANCH_INFO.id,
        position: cleanPosition,
        role: 'staff',
        is_active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'users', firebaseUser.uid), userPayload);
      } catch (fsError) {
        await deleteUser(firebaseUser).catch(() => {});
        handleFirestoreError(fsError, OperationType.CREATE, `users/${firebaseUser.uid}`);
      }

      inMemoryIsAdmin = false;
      const createdUser = {
        id: firebaseUser.uid,
        ...userPayload,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        branch: BRANCH_INFO,
      };
      inMemoryUser = createdUser;

      await this.logActivity('login', {
        username: cleanUsername,
        user_name: cleanName,
        role: 'staff',
        description: 'Registrasi akun Staff & Login pertama',
      });

      return {
        success: true,
        user: createdUser,
      };
    } catch (error) {
      console.error('Register staff error:', error);
      const mapped = mapFirebaseAuthError(error);
      return {
        success: false,
        code: mapped.code,
        error: mapped.message,
      };
    }
  },

  async createUserByAdmin({ full_name, username, position, role = 'staff', password }) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) {
      return { success: false, error: 'Sesi login telah berakhir.' };
    }
    const callerIsAdmin = inMemoryIsAdmin || (await checkIsRulesAdmin(firebaseUser));
    if (!callerIsAdmin) {
      return { success: false, error: 'Hanya Admin yang dapat menambahkan akun baru.' };
    }

    const cleanName = String(full_name || '').trim().slice(0, 120);
    const cleanRole = role === 'admin' ? 'admin' : 'staff';
    const cleanPosition =
      String(position || (cleanRole === 'admin' ? 'Admin Cabang' : 'Staff Cabang'))
        .trim()
        .slice(0, 80) || 'Staff Cabang';

    if (!cleanName) {
      return { success: false, error: 'Nama lengkap wajib diisi.' };
    }
    if (!password || String(password).length < 6) {
      return { success: false, error: 'Password minimal 6 karakter.' };
    }

    let secondaryAuth;
    try {
      const { email, username: cleanUsername } = resolveAuthIdentity(username);
      secondaryAuth = getSecondaryProvisionerAuth();
      const newCred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
      const newUid = newCred.user.uid;

      const newUserDoc = {
        uid: newUid,
        email,
        full_name: cleanName,
        username: cleanUsername,
        employee_id: `${cleanRole === 'admin' ? 'ADM' : 'BSI'}-${newUid.slice(0, 6).toUpperCase()}`,
        branch_code: BRANCH_INFO.id,
        position: cleanPosition,
        role: cleanRole,
        is_active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const batch = writeBatch(db);
      batch.set(doc(db, 'users', newUid), newUserDoc);
      if (cleanRole === 'admin') {
        batch.set(doc(db, 'admins', newUid), {
          uid: newUid,
          email,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();

      await this.logActivity('create_user', {
        description: `Menambahkan akun ${cleanRole.toUpperCase()} @${cleanUsername} (${cleanName})`,
      });

      return {
        success: true,
        user: { id: newUid, ...newUserDoc },
      };
    } catch (error) {
      console.error('Create user by admin error:', error);
      const mapped = mapFirebaseAuthError(error);
      return {
        success: false,
        code: mapped.code,
        error: mapped.message,
      };
    } finally {
      if (secondaryAuth) {
        await signOut(secondaryAuth).catch(() => {});
      }
    }
  },

  async getAllUsers() {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) {
      return { success: false, error: 'Not authenticated', data: [] };
    }
    const callerIsAdmin = inMemoryIsAdmin || (await checkIsRulesAdmin(firebaseUser));
    if (!callerIsAdmin) {
      return { success: false, forbidden: true, error: 'Hanya Admin yang dapat mengakses daftar akun.', data: [] };
    }

    try {
      const snap = await getDocs(query(collection(db, 'users'), limit(100)));
      const users = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
          return String(a.full_name || '').localeCompare(String(b.full_name || ''), 'id-ID');
        });
      return { success: true, data: users };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'users');
      return { success: false, error: 'Gagal memuat daftar pengguna', data: [] };
    }
  },

  async updateUserByAdmin(targetUid, updates = {}) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) {
      return { success: false, error: 'Sesi login telah berakhir.' };
    }
    const callerIsAdmin = inMemoryIsAdmin || (await checkIsRulesAdmin(firebaseUser));
    if (!callerIsAdmin) {
      return { success: false, error: 'Hanya Admin yang dapat mengubah role atau status akun.' };
    }

    const nextRole = updates.role === 'admin' ? 'admin' : 'staff';
    const nextActive = typeof updates.is_active === 'boolean' ? updates.is_active : true;
    if (targetUid === firebaseUser.uid && (nextRole !== 'admin' || nextActive === false)) {
      return {
        success: false,
        error: 'Anda tidak dapat menurunkan role atau menonaktifkan akun Anda sendiri.',
      };
    }

    const targetRef = doc(db, 'users', targetUid);
    try {
      const snap = await getDoc(targetRef);
      if (!snap.exists()) {
        return { success: false, error: 'Data pengguna tidak ditemukan.' };
      }
      const prev = snap.data();
      const nextPosition = String(updates.position || prev.position || 'Staff Cabang').trim().slice(0, 80);

      await updateDoc(targetRef, {
        role: nextRole,
        is_active: nextActive,
        position: nextPosition,
        updatedAt: serverTimestamp(),
      });

      const adminRef = doc(db, 'admins', targetUid);
      if (nextRole === 'admin') {
        await setDoc(adminRef, {
          uid: targetUid,
          email: prev.email,
          createdAt: serverTimestamp(),
        });
      } else {
        await deleteDoc(adminRef).catch(() => {});
      }

      await this.logActivity('update_user_role', {
        description: `Mengubah @${prev.username} menjadi ${nextRole.toUpperCase()} (${nextActive ? 'Aktif' : 'Nonaktif'})`,
      });

      return { success: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
      return { success: false, error: 'Gagal memperbarui pengguna.' };
    }
  },

  async changePassword({ current_password, new_password }) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) {
      return { success: false, error: 'Sesi login telah berakhir.' };
    }
    if (!current_password) {
      return { success: false, error: 'Password saat ini wajib diisi.' };
    }
    if (!new_password || String(new_password).length < 6) {
      return { success: false, error: 'Password baru minimal 6 karakter.' };
    }

    try {
      const credential = EmailAuthProvider.credential(firebaseUser.email, current_password);
      await reauthenticateWithCredential(firebaseUser, credential);
      await updatePassword(firebaseUser, new_password);
      await this.logActivity('change_password', {
        description: ACTION_DESCRIPTIONS.change_password,
      });
      return { success: true, message: 'Password berhasil diperbarui.' };
    } catch (error) {
      console.error('Change password error:', error);
      const mapped = mapFirebaseAuthError(error);
      return { success: false, error: mapped.message };
    }
  },

  async logout() {
    try {
      const currentUser = this.getCurrentUser();
      if (auth.currentUser) {
        await this.logActivity('logout', {
          username: currentUser?.username,
          user_name: currentUser?.full_name,
          role: currentUser?.role,
          description: ACTION_DESCRIPTIONS.logout,
        }).catch(() => {});
      }

      await signOut(auth);
      inMemoryUser = null;
      inMemoryIsAdmin = false;

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('auth:unauthorized'));
      }

      return {
        success: true,
        message: 'Logged out successfully',
      };
    } catch (error) {
      console.error('Logout error:', error);
      inMemoryUser = null;
      inMemoryIsAdmin = false;
      return {
        success: true,
        message: 'Logged out successfully',
      };
    }
  },

  async verifyToken() {
    try {
      const firebaseUser = await requireAuthUser();
      if (!firebaseUser) {
        return { success: false, error: 'Not authenticated' };
      }
      const profile = await ensureUserProfile(firebaseUser);
      return {
        success: true,
        user: profile,
      };
    } catch (error) {
      console.error('Verify Firebase session error:', error);
      return {
        success: false,
        error: error.message || 'Session verification failed',
      };
    }
  },

  isAuthenticated() {
    return Boolean(auth.currentUser || inMemoryUser);
  },

  getCurrentUser() {
    return inMemoryUser;
  },

  async fetchUserProfile() {
    try {
      const firebaseUser = await requireAuthUser();
      if (!firebaseUser) return null;
      return await ensureUserProfile(firebaseUser);
    } catch (error) {
      console.error('Fetch user profile error:', error);
      return null;
    }
  },

  async checkAuthStatus() {
    try {
      const verifyResponse = await this.verifyToken();
      if (verifyResponse?.success) {
        return {
          authenticated: true,
          user: verifyResponse.user || this.getCurrentUser(),
        };
      }
      return { authenticated: false, user: null };
    } catch (_) {
      return { authenticated: false, user: null };
    }
  },

  // ============ USER PROFILE ============

  async updateProfile(data) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) {
      return { success: false, error: 'Sesi login telah berakhir' };
    }

    const full_name = String(data?.full_name || '').trim().slice(0, 120);
    const username = String(data?.username || '').trim().toLowerCase().slice(0, 60);
    const position = String(data?.position || inMemoryUser?.position || 'Staff Cabang')
      .trim()
      .slice(0, 80);

    if (!full_name) {
      return { success: false, error: 'Nama lengkap wajib diisi' };
    }
    if (!username || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
      return {
        success: false,
        error: 'Username hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung',
      };
    }

    const userRef = doc(db, 'users', firebaseUser.uid);
    try {
      await updateDoc(userRef, {
        full_name,
        username,
        position,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${firebaseUser.uid}`);
    }

    const freshUser = await ensureUserProfile(firebaseUser);
    await this.logActivity('update_profile', {
      username: freshUser?.username,
      user_name: freshUser?.full_name,
      role: freshUser?.role,
      description: ACTION_DESCRIPTIONS.update_profile,
    }).catch(() => {});

    return {
      success: true,
      user: freshUser,
    };
  },

  // ============ ACTIVITY & LOGIN LOGS (ADMIN ONLY FOR ALL USERS) ============

  async logActivity(action, userData = {}, details = {}) {
    try {
      const firebaseUser = auth.currentUser;
      if (!firebaseUser) {
        return { success: false, error: 'Not authenticated' };
      }

      const cleanAction = String(action || 'activity').trim().slice(0, 40) || 'activity';
      const username = String(
        userData.username || inMemoryUser?.username || buildSafeUsername(firebaseUser.email, firebaseUser.uid)
      )
        .trim()
        .slice(0, 60);
      const userName = String(
        userData.user_name || inMemoryUser?.full_name || firebaseUser.displayName || username
      )
        .trim()
        .slice(0, 120);
      const role =
        userData.role === 'admin' || inMemoryIsAdmin || inMemoryUser?.role === 'admin'
          ? 'admin'
          : 'staff';
      const rawDesc =
        userData.description ||
        details?.description ||
        ACTION_DESCRIPTIONS[cleanAction] ||
        cleanAction;
      const description = String(rawDesc).trim().slice(0, 250);
      const status = userData.status === 'failed' ? 'failed' : 'success';

      await addDoc(collection(db, 'activity_logs'), {
        ownerId: firebaseUser.uid,
        action: cleanAction,
        username,
        user_name: userName,
        role,
        device_type: getDeviceType(),
        status,
        description,
        createdAt: serverTimestamp(),
      });

      return { success: true };
    } catch (error) {
      console.warn('Activity log write skipped:', error?.message || error);
      return { success: false, error: error?.message || 'Activity log failed' };
    }
  },

  async getActivityLogs(params = {}) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) {
      return { success: false, error: 'Not authenticated', data: [] };
    }

    const callerIsAdmin = inMemoryIsAdmin || (await checkIsRulesAdmin(firebaseUser));
    if (!callerIsAdmin) {
      return {
        success: false,
        forbidden: true,
        error: 'Riwayat login seluruh user hanya dapat diakses oleh Admin.',
        data: [],
      };
    }

    const limitNum = Math.min(Math.max(parseInt(params.limit, 10) || 100, 1), 100);
    const records = await queryCollectionRecords('activity_logs', firebaseUser);

    const formatted = records
      .map((item) => {
        const createdIso = item.createdAt?.toDate
          ? item.createdAt.toDate().toISOString()
          : item.createdAt || new Date().toISOString();
        return {
          id: item._docId,
          ...item,
          role: item.role === 'admin' ? 'admin' : 'staff',
          created_at: createdIso,
        };
      })
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, limitNum);

    return {
      success: true,
      data: formatted,
      pagination: {
        total: formatted.length,
        page: 1,
        limit: limitNum,
        pages: 1,
      },
    };
  },

  async getRecentActivityLogs(limitCount = 50, page = 1) {
    return this.getActivityLogs({ limit: limitCount, page });
  },

  // ============ DPK DATA ============

  async getDPKData() {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const rows = await queryCollectionRecords('dpk_data', firebaseUser);
    return {
      success: true,
      data: sortByPeriodAsc(rows),
    };
  },

  async getDPKPeriodData(period) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const found = await findDocByPeriod('dpk_data', period);
    if (!found) {
      return { success: false, error: 'Data not found' };
    }
    return {
      success: true,
      data: found.data,
    };
  },

  async saveDPKData(data) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const cleanPeriod = validatePeriod(data?.period);
    const createdBy = getActorName();
    const existing = await findDocByPeriod('dpk_data', cleanPeriod);

    let saved;
    if (existing) {
      const payload = buildDpkPayload(data, existing.data.ownerId, createdBy, true);
      try {
        await updateDoc(existing.ref, payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `dpk_data/${existing.id}`);
      }
      saved = { ...existing.data, ...payload };
      await this.logActivity('update_dpk');
    } else {
      const docId = makeBranchDocId(cleanPeriod);
      const docRef = doc(db, 'dpk_data', docId);
      const payload = buildDpkPayload(data, firebaseUser.uid, createdBy, false);
      try {
        await setDoc(docRef, payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `dpk_data/${docId}`);
      }
      saved = payload;
      await this.logActivity('create_dpk');
    }

    const existingTab = await findDocByPeriod('tabungan_data', cleanPeriod);
    if (existingTab) {
      const tabPayload = buildTabunganPayload(data, existingTab.data.ownerId, createdBy, true);
      try {
        await updateDoc(existingTab.ref, tabPayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `tabungan_data/${existingTab.id}`);
      }
    } else {
      const tabId = makeBranchDocId(cleanPeriod);
      const tabPayload = buildTabunganPayload(data, firebaseUser.uid, createdBy, false);
      try {
        await setDoc(doc(db, 'tabungan_data', tabId), tabPayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `tabungan_data/${tabId}`);
      }
    }

    return {
      success: true,
      message: existing ? 'Data updated successfully' : 'Data created successfully',
      data: saved,
    };
  },

  async deleteDPKData(period) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const existing = await findDocByPeriod('dpk_data', period);
    if (!existing) {
      return { success: false, error: 'Data not found' };
    }
    try {
      await deleteDoc(existing.ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `dpk_data/${existing.id}`);
    }
    await this.logActivity('delete_dpk');
    return {
      success: true,
      message: 'Data deleted successfully',
    };
  },

  // ============ TABUNGAN DATA ============

  async getTabunganData() {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const rows = await queryCollectionRecords('tabungan_data', firebaseUser);
    return {
      success: true,
      data: sortByPeriodAsc(rows),
    };
  },

  async getTabunganPeriodData(period) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const found = await findDocByPeriod('tabungan_data', period);
    if (!found) {
      return { success: false, error: 'Data not found' };
    }
    return { success: true, data: found.data };
  },

  async saveTabunganData(data) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const cleanPeriod = validatePeriod(data?.period);
    const createdBy = getActorName();
    const existing = await findDocByPeriod('tabungan_data', cleanPeriod);

    if (existing) {
      const payload = buildTabunganPayload(data, existing.data.ownerId, createdBy, true);
      try {
        await updateDoc(existing.ref, payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `tabungan_data/${existing.id}`);
      }
      await this.logActivity('update_tabungan');
      return { success: true, message: 'Data Tabungan berhasil disimpan', data: { ...existing.data, ...payload } };
    }

    const docId = makeBranchDocId(cleanPeriod);
    const payload = buildTabunganPayload(data, firebaseUser.uid, createdBy, false);
    try {
      await setDoc(doc(db, 'tabungan_data', docId), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `tabungan_data/${docId}`);
    }
    await this.logActivity('create_tabungan');
    return { success: true, message: 'Data Tabungan berhasil disimpan', data: payload };
  },

  async deleteTabunganData(period) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const existing = await findDocByPeriod('tabungan_data', period);
    if (!existing) {
      return { success: false, error: 'Data not found' };
    }
    try {
      await deleteDoc(existing.ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `tabungan_data/${existing.id}`);
    }
    await this.logActivity('delete_tabungan');
    return { success: true, message: 'Data Tabungan berhasil dihapus' };
  },

  // ============ PBY DATA ============

  async getPBYData() {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const rows = await queryCollectionRecords('pby_data', firebaseUser);
    return {
      success: true,
      data: sortByPeriodAsc(rows.map(mapPbyRecordForClient)),
    };
  },

  async getPBYPeriodData(period) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const found = await findDocByPeriod('pby_data', period);
    if (!found) {
      return { success: true, data: null, message: 'No PBY data found for this period' };
    }
    return {
      success: true,
      data: mapPbyRecordForClient(found.data),
    };
  },

  async savePBYData(data) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const cleanPeriod = validatePeriod(data?.period);
    const createdBy = getActorName();
    const existing = await findDocByPeriod('pby_data', cleanPeriod);

    if (existing) {
      const payload = buildPbyPayload(data, existing.data.ownerId, createdBy, true);
      try {
        await updateDoc(existing.ref, payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `pby_data/${existing.id}`);
      }
      await this.logActivity('update_pby');
      return {
        success: true,
        message: 'Data PBY berhasil diperbarui',
        data: mapPbyRecordForClient({ ...existing.data, ...payload }),
      };
    }

    const docId = makeBranchDocId(cleanPeriod);
    const payload = buildPbyPayload(data, firebaseUser.uid, createdBy, false);
    try {
      await setDoc(doc(db, 'pby_data', docId), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `pby_data/${docId}`);
    }
    await this.logActivity('create_pby');
    return {
      success: true,
      message: 'Data PBY berhasil disimpan',
      data: mapPbyRecordForClient(payload),
    };
  },

  async deletePBYData(period) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const existing = await findDocByPeriod('pby_data', period);
    if (!existing) {
      return { success: false, error: 'Data not found' };
    }
    try {
      await deleteDoc(existing.ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `pby_data/${existing.id}`);
    }
    await this.logActivity('delete_pby');
    return { success: true, message: 'Data PBY berhasil dihapus' };
  },

  // ============ KOL2 DATA ============

  async getKol2Data() {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const rows = await queryCollectionRecords('kol2_data', firebaseUser);
    return {
      success: true,
      data: sortByPeriodAsc(rows),
    };
  },

  async getKol2PeriodData(period) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const found = await findDocByPeriod('kol2_data', period);
    if (!found) {
      return { success: true, data: null, message: 'No Kol2 data found for this period' };
    }
    return { success: true, data: found.data };
  },

  async saveKol2Data(data) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const cleanPeriod = validatePeriod(data?.period);
    const createdBy = getActorName();
    const existing = await findDocByPeriod('kol2_data', cleanPeriod);

    if (existing) {
      const payload = buildCreditRiskPayload(data, existing.data.ownerId, createdBy, 'kol2', true);
      try {
        await updateDoc(existing.ref, payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `kol2_data/${existing.id}`);
      }
      await this.logActivity('update_kol2');
      return { success: true, message: 'Data Kol. 2 berhasil diperbarui', data: { ...existing.data, ...payload } };
    }

    const docId = makeBranchDocId(cleanPeriod);
    const payload = buildCreditRiskPayload(data, firebaseUser.uid, createdBy, 'kol2', false);
    try {
      await setDoc(doc(db, 'kol2_data', docId), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `kol2_data/${docId}`);
    }
    await this.logActivity('create_kol2');
    return { success: true, message: 'Data Kol. 2 berhasil disimpan', data: payload };
  },

  async deleteKol2Data(period) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const existing = await findDocByPeriod('kol2_data', period);
    if (!existing) {
      return { success: false, error: 'Data not found' };
    }
    try {
      await deleteDoc(existing.ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `kol2_data/${existing.id}`);
    }
    await this.logActivity('delete_kol2');
    return { success: true, message: 'Data Kol. 2 berhasil dihapus' };
  },

  // ============ NPF DATA ============

  async getNPFData() {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const rows = await queryCollectionRecords('npf_data', firebaseUser);
    return {
      success: true,
      data: sortByPeriodAsc(rows),
    };
  },

  async getNPFPeriodData(period) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const found = await findDocByPeriod('npf_data', period);
    if (!found) {
      return { success: true, data: null, message: 'No NPF data found for this period' };
    }
    return { success: true, data: found.data };
  },

  async saveNPFData(data) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const cleanPeriod = validatePeriod(data?.period);
    const createdBy = getActorName();
    const existing = await findDocByPeriod('npf_data', cleanPeriod);

    if (existing) {
      const payload = buildCreditRiskPayload(data, existing.data.ownerId, createdBy, 'npf', true);
      try {
        await updateDoc(existing.ref, payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `npf_data/${existing.id}`);
      }
      await this.logActivity('update_npf');
      return { success: true, message: 'Data NPF berhasil diperbarui', data: { ...existing.data, ...payload } };
    }

    const docId = makeBranchDocId(cleanPeriod);
    const payload = buildCreditRiskPayload(data, firebaseUser.uid, createdBy, 'npf', false);
    try {
      await setDoc(doc(db, 'npf_data', docId), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `npf_data/${docId}`);
    }
    await this.logActivity('create_npf');
    return { success: true, message: 'Data NPF berhasil disimpan', data: payload };
  },

  async deleteNPFData(period) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) return { success: false, error: 'Not authenticated' };
    const existing = await findDocByPeriod('npf_data', period);
    if (!existing) {
      return { success: false, error: 'Data not found' };
    }
    try {
      await deleteDoc(existing.ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `npf_data/${existing.id}`);
    }
    await this.logActivity('delete_npf');
    return { success: true, message: 'Data NPF berhasil dihapus' };
  },

  // ============ DASHBOARD & BRANCH INFO ============

  async getDashboardData() {
    const dpkRes = await this.getDPKData();
    return {
      success: true,
      branch: BRANCH_INFO,
      data: {
        branch_info: BRANCH_INFO,
        dpk: dpkRes.data || [],
      },
    };
  },

  async getBranchData() {
    return { success: true, data: BRANCH_INFO };
  },

  async getMyBranch() {
    return { success: true, data: BRANCH_INFO };
  },

  // ============ IMPORT PDF, BATCH SAVE & RESET DATA ============

  async parsePdfReport(fileInput, fileName) {
    try {
      const firebaseUser = await requireAuthUser();
      if (!firebaseUser) {
        return { success: false, error: 'Silakan login terlebih dahulu' };
      }

      const { parseDashboardPdfBytes, base64ToUint8Array } = await import('../utils/pdfParser');

      let bytes;
      if (fileInput instanceof Uint8Array) {
        bytes = fileInput;
      } else if (fileInput instanceof ArrayBuffer) {
        bytes = new Uint8Array(fileInput);
      } else if (fileInput && typeof fileInput.arrayBuffer === 'function') {
        bytes = new Uint8Array(await fileInput.arrayBuffer());
      } else if (typeof fileInput === 'string') {
        bytes = base64ToUint8Array(fileInput);
      } else {
        return { success: false, error: 'File PDF tidak ditemukan' };
      }

      if (!bytes.length || bytes.length > 10 * 1024 * 1024) {
        return { success: false, error: 'Ukuran file PDF tidak valid (maksimal 10 MB)' };
      }

      const parsed = await parseDashboardPdfBytes(bytes);
      await this.logActivity('parse_pdf').catch(() => {});

      return {
        success: true,
        fileName: typeof fileName === 'string' ? fileName.slice(0, 120) : 'report.pdf',
        data: parsed,
      };
    } catch (error) {
      console.error('Parse PDF error:', error);
      return {
        success: false,
        error: error?.message || 'Gagal membaca file PDF',
      };
    }
  },

  async resetAllData() {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) {
      return { success: false, error: 'Not authenticated' };
    }

    const collections = ['dpk_data', 'tabungan_data', 'pby_data', 'kol2_data', 'npf_data'];
    const refsToDelete = [];

    for (const colName of collections) {
      const rows = await queryCollectionRecords(colName, firebaseUser);
      for (const row of rows) {
        refsToDelete.push(doc(db, colName, row._docId));
      }
    }

    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of refsToDelete.slice(i, i + 400)) {
        batch.delete(ref);
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, 'batch_reset');
      }
    }

    await this.logActivity('reset_all_data');
    return {
      success: true,
      message: 'Seluruh data laporan cabang berhasil dihapus',
    };
  },

  async batchSaveData(payload) {
    const firebaseUser = await requireAuthUser();
    if (!firebaseUser) {
      return { success: false, error: 'Not authenticated' };
    }

    const {
      replaceAll = false,
      dpkRecords = [],
      pbyRecords = [],
      kol2Records = [],
      npfRecords = [],
    } = payload || {};

    if (![dpkRecords, pbyRecords, kol2Records, npfRecords].every(Array.isArray)) {
      return { success: false, error: 'Format batch data tidak valid' };
    }

    const uid = firebaseUser.uid;
    const createdBy = getActorName();

    if (replaceAll) {
      const collections = ['dpk_data', 'tabungan_data', 'pby_data', 'kol2_data', 'npf_data'];
      const refsToDelete = [];
      for (const colName of collections) {
        const rows = await queryCollectionRecords(colName, firebaseUser);
        for (const row of rows) {
          refsToDelete.push(doc(db, colName, row._docId));
        }
      }
      for (let i = 0; i < refsToDelete.length; i += 400) {
        const delBatch = writeBatch(db);
        for (const ref of refsToDelete.slice(i, i + 400)) {
          delBatch.delete(ref);
        }
        try {
          await delBatch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, 'batch_replace_delete');
        }
      }
    }

    const existingPeriodMaps = {
      dpk_data: new Map(),
      tabungan_data: new Map(),
      pby_data: new Map(),
      kol2_data: new Map(),
      npf_data: new Map(),
    };

    if (!replaceAll) {
      for (const colName of Object.keys(existingPeriodMaps)) {
        const rows = await queryCollectionRecords(colName, firebaseUser);
        for (const row of rows) {
          existingPeriodMaps[colName].set(row.period, {
            ref: doc(db, colName, row._docId),
            ownerId: row.ownerId,
          });
        }
      }
    }

    const operations = [];

    for (const item of dpkRecords) {
      const period = validatePeriod(item.period);
      const exDpk = existingPeriodMaps.dpk_data.get(period);
      if (exDpk) {
        operations.push({
          type: 'update',
          ref: exDpk.ref,
          data: buildDpkPayload(item, exDpk.ownerId, createdBy, true),
        });
      } else {
        operations.push({
          type: 'set',
          ref: doc(db, 'dpk_data', makeBranchDocId(period)),
          data: buildDpkPayload(item, uid, createdBy, false),
        });
      }

      const exTab = existingPeriodMaps.tabungan_data.get(period);
      if (exTab) {
        operations.push({
          type: 'update',
          ref: exTab.ref,
          data: buildTabunganPayload(item, exTab.ownerId, createdBy, true),
        });
      } else {
        operations.push({
          type: 'set',
          ref: doc(db, 'tabungan_data', makeBranchDocId(period)),
          data: buildTabunganPayload(item, uid, createdBy, false),
        });
      }
    }

    for (const item of pbyRecords) {
      const period = validatePeriod(item.period);
      const ex = existingPeriodMaps.pby_data.get(period);
      if (ex) {
        operations.push({
          type: 'update',
          ref: ex.ref,
          data: buildPbyPayload(item, ex.ownerId, createdBy, true),
        });
      } else {
        operations.push({
          type: 'set',
          ref: doc(db, 'pby_data', makeBranchDocId(period)),
          data: buildPbyPayload(item, uid, createdBy, false),
        });
      }
    }

    for (const item of kol2Records) {
      const period = validatePeriod(item.period);
      const ex = existingPeriodMaps.kol2_data.get(period);
      if (ex) {
        operations.push({
          type: 'update',
          ref: ex.ref,
          data: buildCreditRiskPayload(item, ex.ownerId, createdBy, 'kol2', true),
        });
      } else {
        operations.push({
          type: 'set',
          ref: doc(db, 'kol2_data', makeBranchDocId(period)),
          data: buildCreditRiskPayload(item, uid, createdBy, 'kol2', false),
        });
      }
    }

    for (const item of npfRecords) {
      const period = validatePeriod(item.period);
      const ex = existingPeriodMaps.npf_data.get(period);
      if (ex) {
        operations.push({
          type: 'update',
          ref: ex.ref,
          data: buildCreditRiskPayload(item, ex.ownerId, createdBy, 'npf', true),
        });
      } else {
        operations.push({
          type: 'set',
          ref: doc(db, 'npf_data', makeBranchDocId(period)),
          data: buildCreditRiskPayload(item, uid, createdBy, 'npf', false),
        });
      }
    }

    for (let i = 0; i < operations.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of operations.slice(i, i + 400)) {
        if (op.type === 'update') {
          batch.update(op.ref, op.data);
        } else {
          batch.set(op.ref, op.data);
        }
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'batch_save');
      }
    }

    await this.logActivity('batch_import_data');
    return {
      success: true,
      message: replaceAll
        ? 'Data lama diganti dan seluruh segmen berhasil disimpan'
        : 'Seluruh segmen berhasil disimpan',
      counts: {
        dpk: dpkRecords.length,
        pby: pbyRecords.length,
        kol2: kol2Records.length,
        npf: npfRecords.length,
      },
    };
  },
};

export default authService;