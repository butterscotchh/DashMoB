const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const { initializeApp, getApps, getApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { parseDashboardPdfBuffer } = require('./pdfParser');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const BRANCH_INFO = {
  id: 'KCP-TEMPO-001',
  name: 'KCP Jakarta Tempo Pavillion 2',
  area: 'AREA JAKARTA SAHARJO',
};

// Load provisioned Firebase config for ID token verification (no IAM required)
let firebaseConfig = {};
const firebaseConfigCandidates = [
  path.join(__dirname, 'firebase/firebase-applet-config.json'),
  path.join(__dirname, '../firebase-applet-config.json'),
];
const firebaseConfigPath = firebaseConfigCandidates.find((p) => fs.existsSync(p));
if (firebaseConfigPath) {
  try {
    firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));
  } catch (err) {
    console.warn('[Firebase] Failed to parse firebase-applet-config.json:', err.message);
  }
}

const isFirebaseConfigured = Boolean(
  firebaseConfig.projectId &&
  firebaseConfig.projectId !== 'YOUR_PROJECT_ID' &&
  !String(firebaseConfig.projectId).startsWith('placeholder')
);

let firebaseAuth = null;
if (isFirebaseConfigured) {
  try {
    const adminApp = getApps().length
      ? getApp()
      : initializeApp({ projectId: firebaseConfig.projectId });
    firebaseAuth = getAuth(adminApp);
    console.log(`[Firebase] Admin token verifier initialized for project: ${firebaseConfig.projectId}`);
  } catch (err) {
    console.error('[Firebase] Failed to initialize Admin Auth:', err.message);
  }
} else {
  console.warn('[Firebase] firebase-applet-config.json missing valid projectId');
}

const isAllowedOrigin = (origin) => {
  if (!origin) return false;
  const allowedOrigins = [
    'http://localhost:3000',
    'http://localhost:5173',
    /^https:\/\/[a-z0-9-]+\.run\.app$/i,
    /^https:\/\/[a-z0-9-]+\.web\.app$/i,
    /^https:\/\/[a-z0-9-]+\.firebaseapp\.com$/i,
    /^https:\/\/[a-z0-9-]+\.vercel\.app$/i,
  ];
  if (process.env.APP_URL) {
    try {
      allowedOrigins.push(new URL(process.env.APP_URL).origin);
    } catch (_) {
      // ignore invalid APP_URL
    }
  }
  return allowedOrigins.some((allowed) => {
    if (typeof allowed === 'string') return origin === allowed;
    if (allowed instanceof RegExp) return allowed.test(origin);
    return false;
  });
};

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || isAllowedOrigin(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  })
);

const jsonParserDefault = express.json({ limit: '1mb' });
const jsonParserPdf = express.json({ limit: '14mb' });
app.use((req, res, next) => {
  if (req.path === '/api/import-pdf/parse') {
    return jsonParserPdf(req, res, next);
  }
  return jsonParserDefault(req, res, next);
});

// Middleware: Verify Firebase ID Token from Authorization: Bearer <token>
const authenticateToken = async (req, res, next) => {
  if (!firebaseAuth) {
    return res.status(503).json({
      success: false,
      error: 'Firebase authentication belum terkonfigurasi di server',
    });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Access token required',
    });
  }

  try {
    const decoded = await firebaseAuth.verifyIdToken(token);
    const email = decoded.email || '';
    req.user = {
      id: decoded.uid,
      uid: decoded.uid,
      email,
      email_verified: Boolean(decoded.email_verified),
      name: decoded.name || email.split('@')[0] || 'Petugas BSI',
      username: email ? email.split('@')[0] : decoded.uid,
    };
    return next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: 'Invalid or expired Firebase ID token',
    });
  }
};

// ============ API ROUTES ============

app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: 'Bank Branch Dashboard API (Firebase Edition)',
    version: '2.0.0',
    timestamp: new Date().toISOString(),
    branch: BRANCH_INFO,
    firebase: {
      configured: Boolean(firebaseAuth),
      projectId: firebaseConfig.projectId || null,
      firestoreDatabaseId: firebaseConfig.firestoreDatabaseId || null,
    },
    endpoints: {
      health: '/api/health',
      verifyToken: '/api/verify-token',
      parsePdf: '/api/import-pdf/parse',
    },
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'Server is running',
    storage: 'firebase-firestore',
    firebase: {
      configured: Boolean(firebaseAuth),
      projectId: firebaseConfig.projectId || null,
      firestoreDatabaseId: firebaseConfig.firestoreDatabaseId || null,
    },
    branch: BRANCH_INFO,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/verify-token', authenticateToken, (req, res) => {
  res.json({
    success: true,
    user: {
      ...req.user,
      branch: BRANCH_INFO,
    },
    message: 'Firebase ID token is valid',
  });
});

app.post('/api/import-pdf/parse', authenticateToken, async (req, res) => {
  try {
    const { fileBase64, fileName } = req.body || {};
    if (!fileBase64 || typeof fileBase64 !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'File PDF tidak ditemukan dalam permintaan',
      });
    }

    const cleanBase64 = fileBase64.replace(/^data:application\/pdf;base64,/i, '').trim();
    const pdfBuffer = Buffer.from(cleanBase64, 'base64');
    if (!pdfBuffer.length || pdfBuffer.length > 10 * 1024 * 1024) {
      return res.status(400).json({
        success: false,
        error: 'Ukuran file PDF tidak valid (maksimal 10 MB)',
      });
    }

    const parsed = await parseDashboardPdfBuffer(pdfBuffer);
    return res.json({
      success: true,
      fileName: typeof fileName === 'string' ? fileName.slice(0, 120) : 'report.pdf',
      data: parsed,
    });
  } catch (error) {
    console.error('PDF parse error:', error.message);
    const statusCode = error.statusCode || 400;
    return res.status(statusCode).json({
      success: false,
      error: statusCode === 400 ? error.message : 'Gagal membaca file PDF',
    });
  }
});

app.use('/api/*', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint tidak tersedia. Data cabang & autentikasi kini dikelola langsung melalui Firebase.',
  });
});

// ============ STATIC FRONTEND & SPA FALLBACK ============

const clientBuildPath = path.join(__dirname, '../client/build');
app.use(
  express.static(clientBuildPath, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
    },
  })
);

app.get('*', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(path.join(clientBuildPath, 'index.html'));
});

app.use((err, req, res, next) => {
  if (err && err.message === 'Not allowed by CORS') {
    return res.status(403).json({
      success: false,
      error: 'Origin tidak diizinkan',
    });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: 'Format JSON tidak valid',
    });
  }
  console.error('Unhandled server error:', err);
  return res.status(500).json({
    success: false,
    error: 'Terjadi kesalahan pada server',
  });
});

module.exports = app;

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
    console.log(`Branch: ${BRANCH_INFO.name}`);
    console.log(`Firebase Project: ${firebaseConfig.projectId || 'not configured'}`);
  });
}