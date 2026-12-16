const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
require('dotenv').config();
const { createMockDb } = require('./mockDb');
const { parseDashboardPdfBuffer, toIsoDate } = require('./pdfParser');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
});

const JWT_SECRET = process.env.JWT_SECRET && process.env.JWT_SECRET.trim()
    ? process.env.JWT_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const isAllowedOrigin = (origin) => {
    if (!origin) return false;
    const allowedOrigins = [
        'http://localhost:3000',
        'http://localhost:5173',
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i,
        /^https:\/\/[a-z0-9-]+\.run\.app$/i
    ];
    if (process.env.APP_URL) {
        try {
            allowedOrigins.push(new URL(process.env.APP_URL).origin);
        } catch (_) {
            // ignore invalid APP_URL
        }
    }
    return allowedOrigins.some(allowed => {
        if (typeof allowed === 'string') {
            return origin === allowed;
        }
        if (allowed instanceof RegExp) {
            return allowed.test(origin);
        }
        return false;
    });
};

// Konfigurasi CORS untuk development dan production
const corsOptions = {
    origin: function (origin, callback) {
        // Izinkan request tanpa origin (same-origin, mobile apps, curl, dll)
        if (!origin) return callback(null, true);

        if (isAllowedOrigin(origin)) {
            callback(null, true);
        } else {
            callback(new Error('Not allowed by CORS'));
        }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
};

app.use(cors(corsOptions));
const jsonParserDefault = express.json({ limit: '1mb' });
const jsonParserPdf = express.json({ limit: '14mb' });
app.use((req, res, next) => {
    if (req.path === '/api/import-pdf/parse') {
        return jsonParserPdf(req, res, next);
    }
    return jsonParserDefault(req, res, next);
});

// Database connection pool (with in-memory mock fallback when DB is unavailable or placeholder)
const mockPool = createMockDb();
const isPlaceholderDb =
    !process.env.DB_HOST ||
    !process.env.DB_USER ||
    !process.env.DB_NAME ||
    process.env.DB_HOST === 'your_host' ||
    process.env.DB_USER === 'your_username' ||
    process.env.DB_NAME === 'your_database';

let realPool = null;
let useMockDb = isPlaceholderDb;

if (!isPlaceholderDb) {
    try {
        realPool = mysql.createPool({
            host: process.env.DB_HOST,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME,
            port: process.env.DB_PORT || 3306,
            waitForConnections: true,
            connectionLimit: 2,
            queueLimit: 0,
            connectTimeout: 3000
        });
    } catch (err) {
        console.warn('[AI Studio] MySQL pool init failed — using in-memory mock database:', err.message);
        useMockDb = true;
    }
} else {
    console.warn('[AI Studio] DB credentials not configured — using in-memory mock database');
}

const isConnectionError = (err) => {
    const connCodes = ['ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT', 'EHOSTUNREACH', 'PROTOCOL_CONNECTION_LOST', 'ER_ACCESS_DENIED_ERROR'];
    return err && (connCodes.includes(err.code) || /ECONNREFUSED|ENOTFOUND|ETIMEDOUT/i.test(err.message || ''));
};

const pool = {
    async execute(sql, params) {
        if (useMockDb || !realPool) return mockPool.execute(sql, params);
        try {
            return await realPool.execute(sql, params);
        } catch (err) {
            if (isConnectionError(err)) {
                console.warn('[AI Studio] MySQL connection failed — switching to in-memory mock database:', err.message);
                useMockDb = true;
                return mockPool.execute(sql, params);
            }
            throw err;
        }
    },
    async query(sql, params) {
        if (useMockDb || !realPool) return mockPool.query(sql, params);
        try {
            return await realPool.query(sql, params);
        } catch (err) {
            if (isConnectionError(err)) {
                console.warn('[AI Studio] MySQL connection failed — switching to in-memory mock database:', err.message);
                useMockDb = true;
                return mockPool.query(sql, params);
            }
            throw err;
        }
    }
};

// Hardcode branch info
const BRANCH_INFO = {
    id: 'KCP-TEMPO-001',
    name: 'KCP Jakarta Tempo Pavillion 2',
    area: 'AREA JAKARTA SAHARJO'
};

// UUID helper
const uuidv4 = () => crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now();

const STRICT_NUMBER_REGEX = /^-?\d+(\.\d+)?$/;
const parseStrictNumber = (val, fieldName, { required = false, min = 0 } = {}) => {
    if (val === undefined || val === null || val === '' || val === 'null') {
        if (required) {
            throw Object.assign(new Error(`${fieldName} wajib diisi`), { statusCode: 400 });
        }
        return null;
    }
    const str = typeof val === 'number' ? String(val) : String(val).trim();
    if (!STRICT_NUMBER_REGEX.test(str)) {
        throw Object.assign(new Error(`${fieldName} harus berupa angka valid`), { statusCode: 400 });
    }
    const num = Number(str);
    if (!Number.isFinite(num)) {
        throw Object.assign(new Error(`${fieldName} harus berupa angka valid`), { statusCode: 400 });
    }
    if (min !== null && num < min) {
        throw Object.assign(new Error(`${fieldName} tidak boleh kurang dari ${min}`), { statusCode: 400 });
    }
    return num;
};

const validatePeriodInput = (period) => {
    const clean = typeof period === 'string' ? period.trim() : '';
    if (!clean || !/^[A-Za-z0-9-]{3,32}$/.test(clean)) {
        throw Object.assign(new Error('Format period tidak valid'), { statusCode: 400 });
    }
    return clean;
};

const SQL_PERIOD_ORDER_BY = `COALESCE(
    date,
    STR_TO_DATE(period, '%d-%b-%Y'),
    CASE
      WHEN period = 'Dec-24' THEN '2024-12-31'
      WHEN period = 'Oct-25' THEN '2025-10-31'
      WHEN period = 'Nov-25' THEN '2025-11-30'
      WHEN period = '31-Dec' THEN '2025-12-31'
      ELSE '1970-01-01'
    END
  ) ASC`;

const AUTH_COOKIE_NAME = 'dashmob_token';

const parseCookies = (req) => {
    const header = req.headers.cookie;
    if (!header) return {};
    const cookies = {};
    for (const part of header.split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        const key = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        if (key) {
            try {
                cookies[key] = decodeURIComponent(val);
            } catch (_) {
                cookies[key] = val;
            }
        }
    }
    return cookies;
};

const isHttpsRequest = (req) => {
    const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    return Boolean(req.secure || xfProto === 'https');
};

const buildAuthCookieHeader = (req, value, maxAgeSeconds) => {
    const attrs = [
        `${AUTH_COOKIE_NAME}=${encodeURIComponent(value)}`,
        'HttpOnly',
        'Path=/',
        `Max-Age=${maxAgeSeconds}`
    ];
    if (isHttpsRequest(req)) {
        attrs.push('Secure', 'SameSite=None', 'Partitioned');
    } else {
        attrs.push('SameSite=Lax');
    }
    return attrs.join('; ');
};

const setAuthCookie = (req, res, token) => {
    res.setHeader('Set-Cookie', buildAuthCookieHeader(req, token, 86400));
};

const clearAuthCookie = (req, res) => {
    res.setHeader('Set-Cookie', buildAuthCookieHeader(req, '', 0));
};

// Simple in-memory rate limiter for login attempts
const loginAttempts = new Map();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;

const checkLoginRateLimit = (ip) => {
    const now = Date.now();
    const record = loginAttempts.get(ip);
    if (!record || now > record.resetAt) {
        return { blocked: false };
    }
    if (record.count >= LOGIN_MAX_ATTEMPTS) {
        return { blocked: true, retryAfterSec: Math.ceil((record.resetAt - now) / 1000) };
    }
    return { blocked: false };
};

const recordFailedLogin = (ip) => {
    const now = Date.now();
    const record = loginAttempts.get(ip);
    if (!record || now > record.resetAt) {
        loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    } else {
        record.count += 1;
    }
};

const clearLoginRateLimit = (ip) => {
    loginAttempts.delete(ip);
};

// Generate tokens
const generateAccessToken = (user) => {
    return jwt.sign(
        { 
            id: user.id, 
            username: user.username,
            name: user.full_name
        },
        JWT_SECRET,
        { expiresIn: '24h' }
    );
};

// Middleware untuk verify token
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
    const cookies = parseCookies(req);
    const cookieToken = cookies[AUTH_COOKIE_NAME] || null;
    const token = bearerToken || cookieToken;
    const authSource = bearerToken ? 'bearer' : (cookieToken ? 'cookie' : null);

    if (!token) {
        return res.status(401).json({ 
            success: false, 
            error: 'Access token required' 
        });
    }

    // CSRF protection for cookie-authenticated mutating requests
    if (authSource === 'cookie' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        const origin = req.headers['origin'];
        const host = req.get('host');
        let originValid = true;
        if (origin) {
            try {
                const originUrl = new URL(origin);
                originValid = originUrl.host === host || isAllowedOrigin(origin);
            } catch (_) {
                originValid = false;
            }
        }
        const hasXhrHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';
        if (!originValid || !hasXhrHeader) {
            return res.status(403).json({
                success: false,
                error: 'Invalid CSRF validation'
            });
        }
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(401).json({ 
                success: false, 
                error: 'Invalid or expired token' 
            });
        }
        req.user = user;
        next();
    });
};

// ============ ROUTES ============

// 1. API Root endpoint
app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: '🏦 Bank Branch Dashboard API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    branch: BRANCH_INFO,
    endpoints: {
      health: '/api/health',
      auth: '/api/login (POST)',
      dpk: '/api/dpk',
      pby: '/api/pby', 
      kol2: '/api/kol2',
      npf: '/api/npf',
      tabungan: '/api/tabungan',
      activity: '/api/activity-logs',
      profile: '/api/profile'
    }
  });
});

// 2. Test database connection
app.get("/api/test-db", authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT 1 AS status");
    res.json({ 
      success: true, 
      message: 'Database connected successfully',
      db: rows[0],
      branch: BRANCH_INFO
    });
  } catch (err) {
    console.error('Database connection error:', err);
    res.status(500).json({ 
      success: false, 
      error: 'Database connection failed'
    });
  }
});

// 3. Health check
app.get('/api/health', (req, res) => {
    res.json({ 
        success: true, 
        message: 'Server is running',
        branch: BRANCH_INFO,
        timestamp: new Date().toISOString()
    });
});

// 3b. Auth setup status (first-run admin claim when no ADMIN_PASSWORD is configured)
app.get('/api/auth/setup-status', (req, res) => {
    const needsSetup = useMockDb ? mockPool.isSetupRequired() : false;
    res.json({
        success: true,
        needsSetup
    });
});

// 3c. First-run admin setup
app.post('/api/auth/setup-admin', async (req, res) => {
    try {
        if (!useMockDb || !mockPool.isSetupRequired()) {
            return res.status(409).json({
                success: false,
                error: 'Akun admin sudah diaktifkan'
            });
        }

        const { username, full_name, password } = req.body || {};
        if (!username || !String(username).trim() || !password || String(password).length < 6) {
            return res.status(400).json({
                success: false,
                error: 'Username wajib diisi dan password minimal 6 karakter'
            });
        }

        const safeUser = mockPool.claimAdmin({ username, full_name, password });
        const accessToken = generateAccessToken(safeUser);
        setAuthCookie(req, res, accessToken);

        const userAgent = req.headers['user-agent'] || 'Unknown';
        await pool.execute(
            `INSERT INTO activity_logs (id, action, username, user_name, user_agent, device_type, status)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                uuidv4(),
                'setup_admin',
                safeUser.username,
                safeUser.full_name,
                userAgent,
                userAgent.includes('Mobile') ? 'Mobile' : 'Desktop',
                'success'
            ]
        );

        res.json({
            success: true,
            message: 'Admin account configured successfully',
            accessToken,
            user: {
                id: safeUser.id,
                username: safeUser.username,
                full_name: safeUser.full_name,
                branch: BRANCH_INFO
            }
        });
    } catch (error) {
        console.error('Admin setup error:', error);
        res.status(400).json({
            success: false,
            error: error.message || 'Gagal mengatur akun admin'
        });
    }
});

// 4. LOGIN
app.post('/api/login', async (req, res) => {
    try {
        const clientIp = req.ip || 'unknown';
        const limitStatus = checkLoginRateLimit(clientIp);
        if (limitStatus.blocked) {
            return res.status(429).json({
                success: false,
                error: 'Terlalu banyak percobaan login. Silakan coba lagi nanti.'
            });
        }

        const { username, password } = req.body;
        
        if (!username || !password) {
            return res.status(400).json({ 
                success: false, 
                error: 'Username and password required' 
            });
        }
        
        const userAgent = req.headers['user-agent'] || 'Unknown';
        
        const [users] = await pool.execute(
            `SELECT id, username, password, full_name 
             FROM users 
             WHERE username = ? AND role = 'admin'`,
            [username]
        );
        
        if (users.length === 0) {
            recordFailedLogin(clientIp);
            await pool.execute(
                `INSERT INTO activity_logs (id, action, username, user_name, user_agent, device_type, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    uuidv4(),
                    'login',
                    username,
                    'Unknown',
                    userAgent,
                    userAgent.includes('Mobile') ? 'Mobile' : 'Desktop',
                    'failed'
                ]
            );
            
            return res.status(401).json({ 
                success: false, 
                error: 'Invalid credentials' 
            });
        }
        
        const user = users[0];

        if (!user.password) {
            return res.status(403).json({
                success: false,
                needsSetup: true,
                error: 'Akun admin belum diatur. Silakan buat password admin terlebih dahulu.'
            });
        }
        
        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            recordFailedLogin(clientIp);
            await pool.execute(
                `INSERT INTO activity_logs (id, action, username, user_name, user_agent, device_type, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    uuidv4(),
                    'login',
                    username,
                    user.full_name,
                    userAgent,
                    userAgent.includes('Mobile') ? 'Mobile' : 'Desktop',
                    'failed'
                ]
            );
            
            return res.status(401).json({ 
                success: false, 
                error: 'Invalid credentials' 
            });
        }

        clearLoginRateLimit(clientIp);
        const accessToken = generateAccessToken(user);
        setAuthCookie(req, res, accessToken);
        
        await pool.execute(
            'UPDATE users SET last_login = NOW() WHERE id = ?',
            [user.id]
        );
        
        await pool.execute(
            `INSERT INTO activity_logs (id, action, username, user_name, user_agent, device_type, status)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                uuidv4(),
                'login',
                user.username,
                user.full_name,
                userAgent,
                userAgent.includes('Mobile') ? 'Mobile' : 'Desktop',
                'success'
            ]
        );
        
        delete user.password;
        
        res.json({
            success: true,
            message: 'Login successful',
            accessToken,
            user: {
                ...user,
                branch: BRANCH_INFO
            }
        });
        
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Server error' 
        });
    }
});

// 5. VERIFY TOKEN
app.get('/api/verify-token', authenticateToken, (req, res) => {
    res.json({
        success: true,
        user: {
            ...req.user,
            branch: BRANCH_INFO
        },
        message: 'Token is valid'
    });
});

// 6. GET ALL ACTIVITY LOGS
app.get('/api/activity-logs', authenticateToken, async (req, res) => {
    try {
        const { 
            limit = 50, 
            page = 1, 
            action, 
            username,
            startDate,
            endDate,
            status,
            sortBy = 'created_at',
            sortOrder = 'desc'
        } = req.query;

        const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100);
        const safePage = Math.max(parseInt(page, 10) || 1, 1);
        
        let whereClause = 'WHERE 1=1';
        const params = [];
        
        if (action) {
            whereClause += ' AND action = ?';
            params.push(action);
        }
        
        if (username) {
            whereClause += ' AND username LIKE ?';
            params.push(`%${username}%`);
        }
        
        if (startDate) {
            whereClause += ' AND DATE(created_at) >= ?';
            params.push(startDate);
        }
        
        if (endDate) {
            whereClause += ' AND DATE(created_at) <= ?';
            params.push(endDate);
        }
        
        if (status) {
            whereClause += ' AND status = ?';
            params.push(status);
        }
        
        const validSortColumns = ['created_at', 'username', 'action', 'status'];
        const validSortOrders = ['asc', 'desc'];
        
        const sortColumn = validSortColumns.includes(sortBy) ? sortBy : 'created_at';
        const sortDirection = validSortOrders.includes(String(sortOrder).toLowerCase()) ? String(sortOrder).toUpperCase() : 'DESC';
        
        const offset = (safePage - 1) * safeLimit;
        
        const [countResult] = await pool.execute(
            `SELECT COUNT(*) as total FROM activity_logs ${whereClause}`,
            params
        );
        
        const total = countResult[0].total;
        
        const [logs] = await pool.execute(
            `SELECT * FROM activity_logs 
             ${whereClause}
             ORDER BY ${sortColumn} ${sortDirection}
             LIMIT ? OFFSET ?`,
            [...params, safeLimit, offset]
        );
        
        res.json({
            success: true,
            data: logs,
            pagination: {
                total,
                page: safePage,
                limit: safeLimit,
                pages: Math.ceil(total / safeLimit)
            }
        });
        
    } catch (error) {
        console.error('Get activity logs error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to get activity logs' 
        });
    }
});

// 7. GET MY ACTIVITY LOGS
app.get('/api/activity-logs/my', authenticateToken, async (req, res) => {
    try {
        const { limit = 20, page = 1 } = req.query;
        const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
        const safePage = Math.max(parseInt(page, 10) || 1, 1);
        const offset = (safePage - 1) * safeLimit;
        
        const [logs] = await pool.execute(
            `SELECT * FROM activity_logs 
             WHERE username = ?
             ORDER BY created_at DESC
             LIMIT ? OFFSET ?`,
            [req.user.username, safeLimit, offset]
        );
        
        res.json({
            success: true,
            data: logs
        });
        
    } catch (error) {
        console.error('Get my activity logs error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to get activity logs' 
        });
    }
});

// 8. GET ACTIVITY STATISTICS
app.get('/api/activity-logs/stats', authenticateToken, async (req, res) => {
    try {
        const { period = 'today', groupBy = 'action' } = req.query;
        
        let dateFilter = '';
        
        switch (period) {
            case 'today':
                dateFilter = 'DATE(created_at) = CURDATE()';
                break;
            case 'yesterday':
                dateFilter = 'DATE(created_at) = DATE_SUB(CURDATE(), INTERVAL 1 DAY)';
                break;
            case 'week':
                dateFilter = 'created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)';
                break;
            case 'month':
                dateFilter = 'created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)';
                break;
            default:
                dateFilter = '1=1';
        }
        
        let groupByClause = '';
        let selectColumns = '';
        
        switch (groupBy) {
            case 'action':
                groupByClause = 'GROUP BY action';
                selectColumns = 'action,';
                break;
            case 'user':
                groupByClause = 'GROUP BY username, user_name';
                selectColumns = 'username, user_name,';
                break;
            case 'status':
                groupByClause = 'GROUP BY status';
                selectColumns = 'status,';
                break;
            default:
                groupByClause = 'GROUP BY action';
                selectColumns = 'action,';
        }
        
        const [stats] = await pool.execute(
            `SELECT 
                ${selectColumns}
                COUNT(*) as count
             FROM activity_logs
             WHERE ${dateFilter}
             ${groupByClause}
             ORDER BY count DESC`
        );
        
        const [totalResult] = await pool.execute(
            `SELECT COUNT(*) as total FROM activity_logs WHERE ${dateFilter}`
        );
        
        const [usersResult] = await pool.execute(
            `SELECT COUNT(DISTINCT username) as unique_users FROM activity_logs WHERE ${dateFilter}`
        );
        
        res.json({
            success: true,
            stats,
            summary: {
                total: totalResult[0].total,
                unique_users: usersResult[0].unique_users,
                period
            }
        });
        
    } catch (error) {
        console.error('Get activity stats error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to get activity statistics' 
        });
    }
});

// 9. LOGOUT
app.post('/api/logout', authenticateToken, async (req, res) => {
    try {
        const userAgent = req.headers['user-agent'] || 'Unknown';
        
        await pool.execute(
            `INSERT INTO activity_logs (id, action, username, user_name, user_agent, device_type, status)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                uuidv4(),
                'logout',
                req.user.username,
                req.user.name,
                userAgent,
                userAgent.includes('Mobile') ? 'Mobile' : 'Desktop',
                'success'
            ]
        );
        
        clearAuthCookie(req, res);
        res.json({
            success: true,
            message: 'Logged out successfully'
        });
        
    } catch (error) {
        console.error('Logout error:', error);
        clearAuthCookie(req, res);
        res.status(500).json({ 
            success: false, 
            error: 'Server error' 
        });
    }
});

// 10. GET ALL DPK DATA
app.get('/api/dpk', authenticateToken, async (req, res) => {
    try {
        const [rows] = await pool.execute(
            `SELECT * FROM dpk_data 
             WHERE branch_id = ?
             ORDER BY ${SQL_PERIOD_ORDER_BY}`,
            [BRANCH_INFO.id]
        );
        
        res.json({
            success: true,
            data: rows
        });
        
    } catch (error) {
        console.error('Get DPK data error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Server error' 
        });
    }
});

// 11. GET SPECIFIC PERIOD DPK DATA
app.get('/api/dpk/:period', authenticateToken, async (req, res) => {
    try {
        const { period } = req.params;
        
        const [rows] = await pool.execute(
            `SELECT * FROM dpk_data 
             WHERE branch_id = ? AND period = ?`,
            [BRANCH_INFO.id, period]
        );
        
        if (rows.length === 0) {
            return res.status(404).json({ 
                success: false, 
                error: 'Data not found' 
            });
        }
        
        res.json({
            success: true,
            data: rows[0]
        });
        
    } catch (error) {
        console.error('Get DPK period error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Server error' 
        });
    }
});

// 12. CREATE/UPDATE DPK DATA
app.post('/api/dpk', authenticateToken, async (req, res) => {
    try {
        const {
            period,
            date,
            dpk,
            tabungan,
            giro,
            deposito,
            casa,
            casa_percentage,
            target_dpk,
            target_tabungan,
            target_giro,
            target_deposito,
            target_casa,
            tabungan_haji,
            tabungan_bisnis,
            tabungan_emas,
            notes
        } = req.body;
        
        // Validasi period & required fields
        const cleanPeriod = validatePeriodInput(period);
        const tabunganValue = parseStrictNumber(tabungan, 'tabungan', { required: true, min: 0 });
        const giroValue = parseStrictNumber(giro, 'giro', { required: true, min: 0 });
        const depositoValue = parseStrictNumber(deposito, 'deposito', { required: true, min: 0 });
        const hasDpk = dpk !== undefined && dpk !== null && dpk !== '' && dpk !== 'null';
        const dpkValue = hasDpk
            ? parseStrictNumber(dpk, 'dpk', { required: true, min: 0 })
            : (tabunganValue + giroValue + depositoValue);
        
        if (dpkValue <= 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'DPK harus berupa angka lebih dari 0' 
            });
        }
        
        // Hitung CASA dan % CASA jika tidak dikirim (tetap dukung nilai 0)
        const hasCasa = casa !== undefined && casa !== null && casa !== '' && casa !== 'null';
        const casaValue = hasCasa
            ? parseStrictNumber(casa, 'casa', { required: true, min: 0 })
            : (tabunganValue + giroValue);
        const hasCasaPct = casa_percentage !== undefined && casa_percentage !== null && casa_percentage !== '' && casa_percentage !== 'null';
        const casaPercentageValue = hasCasaPct
            ? parseStrictNumber(casa_percentage, 'casa_percentage', { required: true, min: 0 })
            : (dpkValue > 0 ? ((casaValue / dpkValue) * 100) : 0);
        
        // Parse target values (tetap simpan 0 jika dikirim 0, simpan null jika kosong)
        const targetDpkValue = parseStrictNumber(target_dpk, 'target_dpk', { required: false, min: null });
        const targetTabunganValue = parseStrictNumber(target_tabungan, 'target_tabungan', { required: false, min: null });
        const targetGiroValue = parseStrictNumber(target_giro, 'target_giro', { required: false, min: null });
        const targetDepositoValue = parseStrictNumber(target_deposito, 'target_deposito', { required: false, min: null });
        const targetCasaValue = parseStrictNumber(target_casa, 'target_casa', { required: false, min: null });
        
        // Parse tabungan khusus fields (0 tetap valid, kosong -> null)
        const tabunganHajiValue = parseStrictNumber(tabungan_haji, 'tabungan_haji', { required: false, min: 0 });
        const tabunganBisnisValue = parseStrictNumber(tabungan_bisnis, 'tabungan_bisnis', { required: false, min: 0 });
        const tabunganEmasValue = parseStrictNumber(tabungan_emas, 'tabungan_emas', { required: false, min: 0 });
        
        // Format date
        let formattedDate = null;
        if (date) {
            try {
                if (date.match(/^\d{4}-\d{2}-\d{2}$/)) {
                    formattedDate = date;
                } else if (date.match(/^\d{2}-\w{3}-\d{4}$/)) {
                    const parts = date.split('-');
                    const months = {
                        'Jan': '01', 'Feb': '02', 'Mar': '03', 'Apr': '04',
                        'May': '05', 'Jun': '06', 'Jul': '07', 'Aug': '08',
                        'Sep': '09', 'Oct': '10', 'Nov': '11', 'Dec': '12'
                    };
                    const day = parts[0];
                    const month = months[parts[1]];
                    const year = parts[2];
                    formattedDate = `${year}-${month}-${day}`;
                }
            } catch (err) {
                console.log(`Error parsing date ${date}:`, err.message);
            }
        }
        
        // Data untuk database
        const dpkData = {
            period: cleanPeriod,
            date: formattedDate,
            branch_id: BRANCH_INFO.id,
            branch_name: BRANCH_INFO.name,
            area: BRANCH_INFO.area,
            dpk: dpkValue,
            tabungan: tabunganValue,
            giro: giroValue,
            deposito: depositoValue,
            casa: casaValue,
            casa_percentage: parseFloat(casaPercentageValue.toFixed(2)),
            target_dpk: targetDpkValue,
            target_tabungan: targetTabunganValue,
            target_giro: targetGiroValue,
            target_deposito: targetDepositoValue,
            target_casa: targetCasaValue,
            tabungan_haji: tabunganHajiValue,
            tabungan_bisnis: tabunganBisnisValue,
            tabungan_emas: tabunganEmasValue,
            notes: notes || null,
            created_by: req.user.username || 'admin'
        };
        
        // Check if data already exists
        const [existing] = await pool.execute(
            'SELECT id FROM dpk_data WHERE period = ? AND branch_id = ?',
            [cleanPeriod, BRANCH_INFO.id]
        );
        
        let message;
        
        if (existing.length > 0) {
            // Update existing data
            const updateQuery = `
                UPDATE dpk_data SET 
                    date = ?,
                    branch_id = ?,
                    branch_name = ?,
                    area = ?,
                    dpk = ?, 
                    tabungan = ?, 
                    giro = ?, 
                    deposito = ?,
                    casa = ?, 
                    casa_percentage = ?,
                    target_dpk = ?, 
                    target_tabungan = ?, 
                    target_giro = ?,
                    target_deposito = ?, 
                    target_casa = ?, 
                    tabungan_haji = ?,
                    tabungan_bisnis = ?,
                    tabungan_emas = ?,
                    notes = ?,
                    updated_at = NOW(),
                    created_by = ?
                WHERE period = ? AND branch_id = ?
            `;
            
            const updateParams = [
                dpkData.date,
                dpkData.branch_id,
                dpkData.branch_name,
                dpkData.area,
                dpkData.dpk,
                dpkData.tabungan,
                dpkData.giro,
                dpkData.deposito,
                dpkData.casa,
                dpkData.casa_percentage,
                dpkData.target_dpk,
                dpkData.target_tabungan,
                dpkData.target_giro,
                dpkData.target_deposito,
                dpkData.target_casa,
                dpkData.tabungan_haji,
                dpkData.tabungan_bisnis,
                dpkData.tabungan_emas,
                dpkData.notes,
                dpkData.created_by,
                cleanPeriod,
                BRANCH_INFO.id
            ];
            
            await pool.execute(updateQuery, updateParams);
            message = 'Data updated successfully';
            
            await logDataActivity('update_dpk', req);
            
        } else {
            // INSERT NEW DATA
            const insertQuery = `
                INSERT INTO dpk_data (
                    period, 
                    date,
                    branch_id, 
                    branch_name, 
                    area,
                    dpk, 
                    tabungan, 
                    giro, 
                    deposito, 
                    casa, 
                    casa_percentage,
                    target_dpk, 
                    target_tabungan, 
                    target_giro, 
                    target_deposito, 
                    target_casa, 
                    tabungan_haji,
                    tabungan_bisnis,
                    tabungan_emas,
                    notes, 
                    created_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `;
            
            const insertParams = [
                dpkData.period,
                dpkData.date,
                dpkData.branch_id,
                dpkData.branch_name,
                dpkData.area,
                dpkData.dpk,
                dpkData.tabungan,
                dpkData.giro,
                dpkData.deposito,
                dpkData.casa,
                dpkData.casa_percentage,
                dpkData.target_dpk,
                dpkData.target_tabungan,
                dpkData.target_giro,
                dpkData.target_deposito,
                dpkData.target_casa,
                dpkData.tabungan_haji,
                dpkData.tabungan_bisnis,
                dpkData.tabungan_emas,
                dpkData.notes,
                dpkData.created_by
            ];
            
            await pool.execute(insertQuery, insertParams);
            message = 'Data created successfully';
            
            await logDataActivity('create_dpk', req);
        }
        
        res.json({
            success: true,
            message,
            data: dpkData
        });
        
    } catch (error) {
        console.error('Save DPK error:', error);
        const statusCode = error.statusCode || 500;
        res.status(statusCode).json({ 
            success: false, 
            error: statusCode === 400 ? error.message : 'Failed to save DPK data'
        });
    }
});

// 13. DELETE DPK DATA
app.delete('/api/dpk/:period', authenticateToken, async (req, res) => {
    try {
        const { period } = req.params;
        
        const [result] = await pool.execute(
            'DELETE FROM dpk_data WHERE branch_id = ? AND period = ?',
            [BRANCH_INFO.id, period]
        );
        
        if (result.affectedRows === 0) {
            return res.status(404).json({ 
                success: false, 
                error: 'Data not found' 
            });
        }
        
        await logDataActivity('delete_dpk', req);
        
        res.json({
            success: true,
            message: 'Data deleted successfully'
        });
        
    } catch (error) {
        console.error('Delete DPK error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Server error' 
        });
    }
});

// 14. GET DASHBOARD DATA
app.get('/api/dashboard', authenticateToken, async (req, res) => {
    try {
        const [dpkData] = await pool.execute(
            `SELECT period, dpk, tabungan, giro, deposito, casa, casa_percentage,
                    target_dpk, target_tabungan, target_giro, target_deposito, target_casa,
                    tabungan_haji, tabungan_bisnis, tabungan_emas
             FROM dpk_data 
             WHERE branch_id = ?
             ORDER BY period DESC`,
            [BRANCH_INFO.id]
        );
        
        res.json({
            success: true,
            branch: BRANCH_INFO,
            data: dpkData
        });
        
    } catch (error) {
        console.error('Dashboard error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Server error' 
        });
    }
});

// 15. GET ALL PBY DATA
app.get('/api/pby', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT * FROM pby_data 
       WHERE branch_id = ?
       ORDER BY ${SQL_PERIOD_ORDER_BY}`,
      [BRANCH_INFO.id]
    );
    
    res.json({
      success: true,
      data: rows
    });
    
  } catch (error) {
    console.error('Get PBY data error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to get PBY data' 
    });
  }
});

// 16. GET SPECIFIC PERIOD PBY DATA
app.get('/api/pby/:period', authenticateToken, async (req, res) => {
  try {
    const { period } = req.params;
    
    const [rows] = await pool.execute(
      `SELECT * FROM pby_data 
       WHERE branch_id = ? AND period = ?`,
      [BRANCH_INFO.id, period]
    );
    
    if (rows.length === 0) {
      return res.json({
        success: true,
        data: null,
        message: 'No PBY data found for this period'
      });
    }
    
    res.json({
      success: true,
      data: rows[0]
    });
    
  } catch (error) {
    console.error('Get PBY period error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Server error' 
    });
  }
});

// 17. CREATE/UPDATE PBY DATA
app.post('/api/pby', authenticateToken, async (req, res) => {
  try {
    const {
      period,
      date,
      griya,
      griya_cair,
      griya_runoff,
      oto,
      oto_cair,
      oto_runoff,
      mitraguna,
      mitraguna_cair,
      mitraguna_runoff,
      pensiun,
      pensiun_cair,
      pensiun_runoff,
      cicil_emas,
      cicil_emas_cair,
      cicil_emas_runoff,
      cfg,
      pwg,
      pby,
      target_griya,
      target_oto,
      target_mitraguna,
      target_pensiun,
      target_cicil_emas,
      target_cfg,
      target_pwg,
      target_pby,
      notes
    } = req.body;
    
    const cleanPeriod = validatePeriodInput(period);
    const parseFloatOrNull = (val, fieldName = 'target') => parseStrictNumber(val, fieldName, { required: false, min: null });
    const parseNonNegativeOrZero = (val, fieldName) => parseStrictNumber(val, fieldName, { required: false, min: 0 }) ?? 0;
    const parseFloatRequired = (val, fieldName) => parseStrictNumber(val, fieldName, { required: true, min: 0 });
    
    const griyaValue = parseFloatRequired(griya, 'griya');
    const otoValue = parseFloatRequired(oto, 'oto');
    const mitragunaValue = parseFloatRequired(mitraguna, 'mitraguna');
    const pensiunValue = parseFloatRequired(pensiun, 'pensiun');
    const cicilEmasValue = parseFloatRequired(cicil_emas, 'cicil_emas');
    
    const griyaCairValue = parseNonNegativeOrZero(griya_cair, 'griya_cair');
    const griyaRunoffValue = parseNonNegativeOrZero(griya_runoff, 'griya_runoff');
    const otoCairValue = parseNonNegativeOrZero(oto_cair, 'oto_cair');
    const otoRunoffValue = parseNonNegativeOrZero(oto_runoff, 'oto_runoff');
    const mitragunaCairValue = parseNonNegativeOrZero(mitraguna_cair, 'mitraguna_cair');
    const mitragunaRunoffValue = parseNonNegativeOrZero(mitraguna_runoff, 'mitraguna_runoff');
    const pensiunCairValue = parseNonNegativeOrZero(pensiun_cair, 'pensiun_cair');
    const pensiunRunoffValue = parseNonNegativeOrZero(pensiun_runoff, 'pensiun_runoff');
    const cicilEmasCairValue = parseNonNegativeOrZero(cicil_emas_cair, 'cicil_emas_cair');
    const cicilEmasRunoffValue = parseNonNegativeOrZero(cicil_emas_runoff, 'cicil_emas_runoff');
    
    const cfgValue = parseFloatRequired(cfg !== undefined ? cfg : (griyaValue + otoValue + mitragunaValue + pensiunValue), 'cfg');
    const pwgValue = parseFloatRequired(pwg !== undefined ? pwg : cicilEmasValue, 'pwg');
    const pbyValue = parseFloatRequired(pby !== undefined ? pby : (cfgValue + pwgValue), 'pby');
    
    const cfgCairValue = griyaCairValue + otoCairValue + mitragunaCairValue + pensiunCairValue;
    const cfgRunoffValue = griyaRunoffValue + otoRunoffValue + mitragunaRunoffValue + pensiunRunoffValue;
    const pwgCairValue = cicilEmasCairValue;
    const pwgRunoffValue = cicilEmasRunoffValue;
    const pbyCairValue = cfgCairValue + pwgCairValue;
    const pbyRunoffValue = cfgRunoffValue + pwgRunoffValue;
    
    const targetGriyaValue = parseFloatOrNull(target_griya, 'target_griya');
    const targetOtoValue = parseFloatOrNull(target_oto, 'target_oto');
    const targetMitragunaValue = parseFloatOrNull(target_mitraguna, 'target_mitraguna');
    const targetPensiunValue = parseFloatOrNull(target_pensiun, 'target_pensiun');
    const targetCicilEmasValue = parseFloatOrNull(target_cicil_emas, 'target_cicil_emas');
    const targetCFGValue = parseFloatOrNull(target_cfg, 'target_cfg');
    const targetPWGValue = parseFloatOrNull(target_pwg, 'target_pwg');
    const targetPBYValue = parseFloatOrNull(target_pby, 'target_pby');
    
    let formattedDate = null;
    if (date && date !== 'null') {
      try {
        if (date.match(/^\d{4}-\d{2}-\d{2}$/)) {
          formattedDate = date;
        } else if (date.match(/^\d{2}-\w{3}-\d{4}$/)) {
          const parts = date.split('-');
          const months = {
            'Jan': '01', 'Feb': '02', 'Mar': '03', 'Apr': '04',
            'May': '05', 'Jun': '06', 'Jul': '07', 'Aug': '08',
            'Sep': '09', 'Oct': '10', 'Nov': '11', 'Dec': '12'
          };
          const day = parts[0];
          const month = months[parts[1]];
          const year = parts[2];
          formattedDate = `${year}-${month}-${day}`;
        }
      } catch (err) {
        console.log(`Error parsing date:`, err.message);
      }
    }
    
    const [existing] = await pool.execute(
      'SELECT id FROM pby_data WHERE period = ? AND branch_id = ?',
      [cleanPeriod, BRANCH_INFO.id]
    );
    
    let message;
    
    if (existing.length > 0) {
      const updateQuery = `
        UPDATE pby_data SET 
          date = ?,
          griya = ?, griya_cair = ?, griya_runoff = ?,
          oto = ?, oto_cair = ?, oto_runoff = ?,
          mitraguna = ?, mitraguna_cair = ?, mitraguna_runoff = ?,
          pensiun = ?, pensiun_cair = ?, pensiun_runoff = ?,
          cicil_emas = ?, cicil_emas_cair = ?, cicil_emas_runoff = ?,
          cfg = ?, pwg = ?, pby = ?,
          cfg_cair = ?, cfg_runoff = ?,
          pwg_cair = ?, pwg_runoff = ?,
          pby_cair = ?, pby_runoff = ?,
          target_cfg = ?, target_pwg = ?, target_pby = ?,
          target_griya = ?, target_oto = ?, target_mitraguna = ?,
          target_pensiun = ?, target_cicil_emas = ?,
          notes = ?, updated_at = NOW(), created_by = ?
        WHERE period = ? AND branch_id = ?
      `;
      
      const updateParams = [
        formattedDate,
        griyaValue, griyaCairValue, griyaRunoffValue,
        otoValue, otoCairValue, otoRunoffValue,
        mitragunaValue, mitragunaCairValue, mitragunaRunoffValue,
        pensiunValue, pensiunCairValue, pensiunRunoffValue,
        cicilEmasValue, cicilEmasCairValue, cicilEmasRunoffValue,
        cfgValue, pwgValue, pbyValue,
        cfgCairValue, cfgRunoffValue,
        pwgCairValue, pwgRunoffValue,
        pbyCairValue, pbyRunoffValue,
        targetCFGValue, targetPWGValue, targetPBYValue,
        targetGriyaValue, targetOtoValue, targetMitragunaValue,
        targetPensiunValue, targetCicilEmasValue,
        notes && notes !== 'null' ? notes : null,
        req.user.username || 'admin',
        cleanPeriod, BRANCH_INFO.id
      ];
      
      await pool.execute(updateQuery, updateParams);
      message = 'Data PBY berhasil diupdate';
      
      await logDataActivity('update_pby', req);
      
    } else {
      const insertQuery = `
        INSERT INTO pby_data (
          period, date,
          branch_id, branch_name, area,
          griya, griya_cair, griya_runoff,
          oto, oto_cair, oto_runoff,
          mitraguna, mitraguna_cair, mitraguna_runoff,
          pensiun, pensiun_cair, pensiun_runoff,
          cicil_emas, cicil_emas_cair, cicil_emas_runoff,
          cfg, pwg, pby,
          cfg_cair, cfg_runoff,
          pwg_cair, pwg_runoff,
          pby_cair, pby_runoff,
          target_cfg, target_pwg, target_pby,
          target_griya, target_oto, target_mitraguna,
          target_pensiun, target_cicil_emas,
          notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      const insertParams = [
        cleanPeriod, formattedDate,
        BRANCH_INFO.id, BRANCH_INFO.name, BRANCH_INFO.area,
        griyaValue, griyaCairValue, griyaRunoffValue,
        otoValue, otoCairValue, otoRunoffValue,
        mitragunaValue, mitragunaCairValue, mitragunaRunoffValue,
        pensiunValue, pensiunCairValue, pensiunRunoffValue,
        cicilEmasValue, cicilEmasCairValue, cicilEmasRunoffValue,
        cfgValue, pwgValue, pbyValue,
        cfgCairValue, cfgRunoffValue,
        pwgCairValue, pwgRunoffValue,
        pbyCairValue, pbyRunoffValue,
        targetCFGValue, targetPWGValue, targetPBYValue,
        targetGriyaValue, targetOtoValue, targetMitragunaValue,
        targetPensiunValue, targetCicilEmasValue,
        notes && notes !== 'null' ? notes : null,
        req.user.username || 'admin'
      ];
      
      await pool.execute(insertQuery, insertParams);
      message = 'Data PBY berhasil disimpan';
      
      await logDataActivity('create_pby', req);
    }
    
    const [savedData] = await pool.execute(
      'SELECT * FROM pby_data WHERE period = ? AND branch_id = ?',
      [cleanPeriod, BRANCH_INFO.id]
    );
    
    res.json({
      success: true,
      message,
      data: savedData[0] || null
    });
    
  } catch (error) {
    console.error('Save PBY error:', error.message);
    
    let errorMessage = 'Gagal menyimpan data PBY';
    let statusCode = error.statusCode || 500;
    
    if (statusCode === 400 || error.message.includes('wajib diisi') || error.message.includes('harus berupa angka')) {
      statusCode = 400;
      errorMessage = error.message;
    } else if (error.code === 'ER_DUP_ENTRY') {
      statusCode = 409;
      errorMessage = 'Data untuk periode ini sudah ada';
    }
    
    res.status(statusCode).json({
      success: false,
      error: errorMessage
    });
  }
});

// 18. DELETE PBY DATA
app.delete('/api/pby/:period', authenticateToken, async (req, res) => {
  try {
    const { period } = req.params;
    
    const [result] = await pool.execute(
      'DELETE FROM pby_data WHERE branch_id = ? AND period = ?',
      [BRANCH_INFO.id, period]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ 
        success: false, 
        error: 'PBH data not found' 
      });
    }
    
    await logDataActivity('delete_pby', req);
    
    res.json({
      success: true,
      message: 'Data PBY deleted successfully'
    });
    
  } catch (error) {
    console.error('Delete PBY error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Server error' 
    });
  }
});

// 19. GET PROFILE
app.get('/api/profile', authenticateToken, async (req, res) => {
  try {
    const [users] = await pool.execute(
      'SELECT id, username, full_name, role, created_at, last_login FROM users WHERE id = ?',
      [req.user.id]
    );
    
    if (users.length === 0) {
      return res.status(404).json({ 
        success: false, 
        error: 'User not found' 
      });
    }
    
    const user = users[0];
    
    res.json({
      success: true,
      user: {
        ...user,
        branch: BRANCH_INFO
      }
    });
    
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Server error' 
    });
  }
});

// 20. UPDATE USER PROFILE
app.patch('/api/users/profile', authenticateToken, async (req, res) => {
  try {
    const cleanFullName = typeof req.body?.full_name === 'string' ? req.body.full_name.trim() : '';
    const cleanUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    
    if (!cleanFullName || !cleanUsername) {
      return res.status(400).json({
        success: false,
        error: 'full_name dan username wajib diisi'
      });
    }

    if (cleanFullName.length > 100) {
      return res.status(400).json({
        success: false,
        error: 'Nama lengkap maksimal 100 karakter'
      });
    }

    if (!/^[a-zA-Z0-9._-]{3,50}$/.test(cleanUsername)) {
      return res.status(400).json({
        success: false,
        error: 'Username harus 3-50 karakter (huruf, angka, titik, garis bawah, atau tanda hubung)'
      });
    }
    
    const [existingUsers] = await pool.execute(
      'SELECT id FROM users WHERE username = ? AND id != ?',
      [cleanUsername, req.user.id]
    );
    
    if (existingUsers.length > 0) {
      return res.status(409).json({
        success: false,
        error: 'Username sudah digunakan'
      });
    }
    
    await pool.execute(
      `UPDATE users SET 
        full_name = ?, 
        username = ?, 
        updated_at = NOW() 
       WHERE id = ?`,
      [cleanFullName, cleanUsername, req.user.id]
    );
    
    const [users] = await pool.execute(
      `SELECT 
        id, 
        employee_id, 
        username, 
        full_name, 
        email, 
        branch_code, 
        position, 
        role, 
        is_active, 
        last_login, 
        created_at 
       FROM users WHERE id = ?`,
      [req.user.id]
    );
    
    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }
    
    const updatedUser = users[0];
    const accessToken = generateAccessToken(updatedUser);
    setAuthCookie(req, res, accessToken);

    res.json({
      success: true,
      message: 'Profile updated successfully',
      accessToken,
      user: {
        ...updatedUser,
        branch: BRANCH_INFO
      }
    });
    
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update profile'
    });
  }
});

// 21. CHANGE PASSWORD
app.patch('/api/users/password', authenticateToken, async (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    
    if (!current_password || !new_password) {
      return res.status(400).json({
        success: false,
        error: 'current_password dan new_password wajib diisi'
      });
    }
    
    if (new_password.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'Password baru minimal 6 karakter'
      });
    }
    
    const [users] = await pool.execute(
      'SELECT id, password FROM users WHERE id = ?',
      [req.user.id]
    );
    
    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }
    
    const user = users[0];
    
    const validPassword = await bcrypt.compare(current_password, user.password);
    if (!validPassword) {
      return res.status(401).json({
        success: false,
        error: 'Password saat ini salah'
      });
    }
    
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(new_password, salt);
    
    await pool.execute(
      'UPDATE users SET password = ?, updated_at = NOW() WHERE id = ?',
      [hashedPassword, req.user.id]
    );
    
    const userAgent = req.headers['user-agent'] || 'Unknown';
    await pool.execute(
      `INSERT INTO activity_logs (id, action, username, user_name, user_agent, device_type, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        uuidv4(),
        'change_password',
        req.user.username,
        req.user.name,
        userAgent,
        userAgent.includes('Mobile') ? 'Mobile' : 'Desktop',
        'success'
      ]
    );
    
    res.json({
      success: true,
      message: 'Password changed successfully'
    });
    
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to change password'
    });
  }
});

// 22. GET USER DETAILS
app.get('/api/users/me', authenticateToken, async (req, res) => {
  try {
    const [users] = await pool.execute(
      `SELECT 
        id, 
        employee_id, 
        username, 
        full_name, 
        email, 
        branch_code, 
        position, 
        role, 
        is_active, 
        last_login, 
        created_at 
       FROM users WHERE id = ?`,
      [req.user.id]
    );
    
    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }
    
    const user = users[0];
    
    res.json({
      success: true,
      user: {
        ...user,
        branch: BRANCH_INFO
      }
    });
    
  } catch (error) {
    console.error('Get user details error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get user details'
    });
  }
});

// 23. GET MY BRANCH INFO
app.get('/api/my-branch', authenticateToken, (req, res) => {
  res.json({
    success: true,
    branch: BRANCH_INFO
  });
});

// 24. GET BRANCH DATA
app.get('/api/branch-data', authenticateToken, async (req, res) => {
  try {
    const [dpkData] = await pool.execute(
      'SELECT period, dpk, tabungan, giro, deposito, casa FROM dpk_data WHERE branch_id = ? ORDER BY period DESC LIMIT 12',
      [BRANCH_INFO.id]
    );
    
    const [pbyData] = await pool.execute(
      'SELECT period, pby, cfg, pwg FROM pby_data WHERE branch_id = ? ORDER BY period DESC LIMIT 12',
      [BRANCH_INFO.id]
    );
    
    res.json({
      success: true,
      branch: BRANCH_INFO,
      dpk_data: dpkData,
      pby_data: pbyData
    });
    
  } catch (error) {
    console.error('Get branch data error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Server error' 
    });
  }
});

// 25. GET ALL KOL2 DATA
app.get('/api/kol2', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT * FROM kol2_data 
       WHERE branch_id = ?
       ORDER BY ${SQL_PERIOD_ORDER_BY}`,
      [BRANCH_INFO.id]
    );
    
    res.json({
      success: true,
      data: rows
    });
    
  } catch (error) {
    console.error('Get KOL2 data error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to get KOL2 data' 
    });
  }
});

// 26. GET SPECIFIC PERIOD KOL2 DATA
app.get('/api/kol2/:period', authenticateToken, async (req, res) => {
  try {
    const { period } = req.params;
    
    const [rows] = await pool.execute(
      `SELECT * FROM kol2_data WHERE branch_id = ? AND period = ?`,
      [BRANCH_INFO.id, period]
    );
    
    if (rows.length === 0) {
      return res.json({
        success: true,
        data: null,
        message: 'No KOL2 data found for this period'
      });
    }
    
    res.json({
      success: true,
      data: rows[0]
    });
    
  } catch (error) {
    console.error('Get KOL2 period error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Server error' 
    });
  }
});

// 27. CREATE/UPDATE KOL2 DATA
app.post('/api/kol2', authenticateToken, async (req, res) => {
  try {
    const {
      period,
      date,
      griya,
      oto,
      mitraguna,
      pensiun,
      cicil_emas,
      cfg,
      pwg,
      kol2,
      notes
    } = req.body;

    const cleanPeriod = validatePeriodInput(period);
    const parseFloatOrZero = (val, fieldName) => parseStrictNumber(val, fieldName, { required: false, min: 0 }) ?? 0;
    
    const griyaValue = parseFloatOrZero(griya, 'griya');
    const otoValue = parseFloatOrZero(oto, 'oto');
    const mitragunaValue = parseFloatOrZero(mitraguna, 'mitraguna');
    const pensiunValue = parseFloatOrZero(pensiun, 'pensiun');
    const cicilEmasValue = parseFloatOrZero(cicil_emas, 'cicil_emas');
    
    const cfgValue = parseFloatOrZero(cfg !== undefined ? cfg : (griyaValue + otoValue + mitragunaValue + pensiunValue), 'cfg');
    const pwgValue = parseFloatOrZero(pwg !== undefined ? pwg : cicilEmasValue, 'pwg');
    const kol2Value = parseFloatOrZero(kol2 !== undefined ? kol2 : (cfgValue + pwgValue), 'kol2');
    
    let formattedDate = null;
    if (date && date !== 'null') {
      try {
        if (date.match(/^\d{4}-\d{2}-\d{2}$/)) {
          formattedDate = date;
        } else if (date.match(/^\d{2}-\w{3}-\d{4}$/)) {
          const parts = date.split('-');
          const months = {
            'Jan': '01', 'Feb': '02', 'Mar': '03', 'Apr': '04',
            'May': '05', 'Jun': '06', 'Jul': '07', 'Aug': '08',
            'Sep': '09', 'Oct': '10', 'Nov': '11', 'Dec': '12'
          };
          const day = parts[0];
          const month = months[parts[1]];
          const year = parts[2];
          formattedDate = `${year}-${month}-${day}`;
        }
      } catch (err) {
        console.log(`Error parsing date:`, err.message);
      }
    }
    
    const [existing] = await pool.execute(
      'SELECT id FROM kol2_data WHERE period = ? AND branch_id = ?',
      [cleanPeriod, BRANCH_INFO.id]
    );
    
    let message;
    let query;
    
    if (existing.length > 0) {
      query = `
        UPDATE kol2_data SET 
          date = ?,
          griya = ?, 
          oto = ?, 
          mitraguna = ?, 
          pensiun = ?, 
          cicil_emas = ?,
          cfg = ?, 
          pwg = ?, 
          kol2 = ?,
          notes = ?, 
          updated_at = CURRENT_TIMESTAMP,
          created_by = ?
        WHERE period = ? AND branch_id = ?
      `;
      
      const params = [
        formattedDate,
        griyaValue, 
        otoValue, 
        mitragunaValue, 
        pensiunValue, 
        cicilEmasValue,
        cfgValue, 
        pwgValue, 
        kol2Value,
        notes && notes !== 'null' ? notes : null,
        req.user.username || 'admin',
        cleanPeriod,
        BRANCH_INFO.id
      ];
      
      await pool.execute(query, params);
      message = 'Data KOL2 berhasil diupdate';
      
      await logDataActivity('update_kol2', req);
      
    } else {
      query = `
        INSERT INTO kol2_data (
          period, 
          date,
          branch_id, 
          branch_name, 
          area,
          griya, 
          oto, 
          mitraguna, 
          pensiun, 
          cicil_emas,
          cfg, 
          pwg, 
          kol2,
          notes, 
          created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      const params = [
        cleanPeriod, 
        formattedDate,
        BRANCH_INFO.id, 
        BRANCH_INFO.name, 
        BRANCH_INFO.area,
        griyaValue, 
        otoValue, 
        mitragunaValue, 
        pensiunValue, 
        cicilEmasValue,
        cfgValue, 
        pwgValue, 
        kol2Value,
        notes && notes !== 'null' ? notes : null,
        req.user.username || 'admin'
      ];
      
      await pool.execute(query, params);
      message = 'Data KOL2 berhasil disimpan';
      
      await logDataActivity('create_kol2', req);
    }
    
    const [savedData] = await pool.execute(
      'SELECT * FROM kol2_data WHERE period = ? AND branch_id = ?',
      [cleanPeriod, BRANCH_INFO.id]
    );
    
    res.json({
      success: true,
      message,
      data: savedData[0] || null
    });
    
  } catch (error) {
    console.error('Save KOL2 error:', error.message);
    
    let errorMessage = 'Gagal menyimpan data KOL2';
    let statusCode = error.statusCode || 500;
    
    if (statusCode === 400) {
      errorMessage = error.message;
    } else if (error.code === 'ER_DUP_ENTRY') {
      statusCode = 409;
      errorMessage = 'Data untuk periode ini sudah ada';
    }
    
    res.status(statusCode).json({
      success: false,
      error: errorMessage
    });
  }
});

// 28. DELETE KOL2 DATA
app.delete('/api/kol2/:period', authenticateToken, async (req, res) => {
  try {
    const { period } = req.params;
    
    const [result] = await pool.execute(
      'DELETE FROM kol2_data WHERE branch_id = ? AND period = ?',
      [BRANCH_INFO.id, period]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ 
        success: false, 
        error: 'KOL2 data not found' 
      });
    }
    
    await logDataActivity('delete_kol2', req);
    
    res.json({
      success: true,
      message: 'Data KOL2 deleted successfully'
    });
    
  } catch (error) {
    console.error('Delete KOL2 error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Server error' 
    });
  }
});

// 29. GET ALL NPF DATA
app.get('/api/npf', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT * FROM npf_data 
       WHERE branch_id = ?
       ORDER BY ${SQL_PERIOD_ORDER_BY}`,
      [BRANCH_INFO.id]
    );
    
    res.json({
      success: true,
      data: rows
    });
    
  } catch (error) {
    console.error('Get NPF data error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to get NPF data' 
    });
  }
});

// 30. GET SPECIFIC PERIOD NPF DATA
app.get('/api/npf/:period', authenticateToken, async (req, res) => {
  try {
    const { period } = req.params;
    
    const [rows] = await pool.execute(
      `SELECT * FROM npf_data WHERE branch_id = ? AND period = ?`,
      [BRANCH_INFO.id, period]
    );
    
    if (rows.length === 0) {
      return res.json({
        success: true,
        data: null,
        message: 'No NPF data found for this period'
      });
    }
    
    res.json({
      success: true,
      data: rows[0]
    });
    
  } catch (error) {
    console.error('Get NPF period error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Server error' 
    });
  }
});

// 31. CREATE/UPDATE NPF DATA
app.post('/api/npf', authenticateToken, async (req, res) => {
  try {
    const {
      period,
      date,
      griya,
      oto,
      mitraguna,
      pensiun,
      cicil_emas,
      cfg,
      pwg,
      npf,
      notes
    } = req.body;

    const cleanPeriod = validatePeriodInput(period);
    const parseFloatOrZero = (val, fieldName) => parseStrictNumber(val, fieldName, { required: false, min: 0 }) ?? 0;
    
    const griyaValue = parseFloatOrZero(griya, 'griya');
    const otoValue = parseFloatOrZero(oto, 'oto');
    const mitragunaValue = parseFloatOrZero(mitraguna, 'mitraguna');
    const pensiunValue = parseFloatOrZero(pensiun, 'pensiun');
    const cicilEmasValue = parseFloatOrZero(cicil_emas, 'cicil_emas');
    
    const cfgValue = parseFloatOrZero(cfg !== undefined ? cfg : (griyaValue + otoValue + mitragunaValue + pensiunValue), 'cfg');
    const pwgValue = parseFloatOrZero(pwg !== undefined ? pwg : cicilEmasValue, 'pwg');
    const npfValue = parseFloatOrZero(npf !== undefined ? npf : (cfgValue + pwgValue), 'npf');
    
    let formattedDate = null;
    if (date && date !== 'null') {
      try {
        if (date.match(/^\d{4}-\d{2}-\d{2}$/)) {
          formattedDate = date;
        } else if (date.match(/^\d{2}-\w{3}-\d{4}$/)) {
          const parts = date.split('-');
          const months = {
            'Jan': '01', 'Feb': '02', 'Mar': '03', 'Apr': '04',
            'May': '05', 'Jun': '06', 'Jul': '07', 'Aug': '08',
            'Sep': '09', 'Oct': '10', 'Nov': '11', 'Dec': '12'
          };
          const day = parts[0];
          const month = months[parts[1]];
          const year = parts[2];
          formattedDate = `${year}-${month}-${day}`;
        }
      } catch (err) {
        console.log(`Error parsing date:`, err.message);
      }
    }
    
    const [existing] = await pool.execute(
      'SELECT id FROM npf_data WHERE period = ? AND branch_id = ?',
      [cleanPeriod, BRANCH_INFO.id]
    );
    
    let message;
    let query;
    
    if (existing.length > 0) {
      query = `
        UPDATE npf_data SET 
          date = ?,
          griya = ?, 
          oto = ?, 
          mitraguna = ?, 
          pensiun = ?, 
          cicil_emas = ?,
          cfg = ?, 
          pwg = ?, 
          npf = ?,
          notes = ?, 
          updated_at = CURRENT_TIMESTAMP,
          created_by = ?
        WHERE period = ? AND branch_id = ?
      `;
      
      const params = [
        formattedDate,
        griyaValue, 
        otoValue, 
        mitragunaValue, 
        pensiunValue, 
        cicilEmasValue,
        cfgValue, 
        pwgValue, 
        npfValue,
        notes && notes !== 'null' ? notes : null,
        req.user.username || 'admin',
        cleanPeriod,
        BRANCH_INFO.id
      ];
      
      await pool.execute(query, params);
      message = 'Data NPF berhasil diupdate';
      
      await logDataActivity('update_npf', req);
      
    } else {
      query = `
        INSERT INTO npf_data (
          period, 
          date,
          branch_id, 
          branch_name, 
          area,
          griya, 
          oto, 
          mitraguna, 
          pensiun, 
          cicil_emas,
          cfg, 
          pwg, 
          npf,
          notes, 
          created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      const params = [
        cleanPeriod, 
        formattedDate,
        BRANCH_INFO.id, 
        BRANCH_INFO.name, 
        BRANCH_INFO.area,
        griyaValue, 
        otoValue, 
        mitragunaValue, 
        pensiunValue, 
        cicilEmasValue,
        cfgValue, 
        pwgValue, 
        npfValue,
        notes && notes !== 'null' ? notes : null,
        req.user.username || 'admin'
      ];
      
      await pool.execute(query, params);
      message = 'Data NPF berhasil disimpan';
      
      await logDataActivity('create_npf', req);
    }
    
    const [savedData] = await pool.execute(
      'SELECT * FROM npf_data WHERE period = ? AND branch_id = ?',
      [cleanPeriod, BRANCH_INFO.id]
    );
    
    res.json({
      success: true,
      message,
      data: savedData[0] || null
    });
    
  } catch (error) {
    console.error('Save NPF error:', error.message);
    
    let errorMessage = 'Gagal menyimpan data NPF';
    let statusCode = error.statusCode || 500;
    
    if (statusCode === 400) {
      errorMessage = error.message;
    } else if (error.code === 'ER_DUP_ENTRY') {
      statusCode = 409;
      errorMessage = 'Data untuk periode ini sudah ada';
    }
    
    res.status(statusCode).json({
      success: false,
      error: errorMessage
    });
  }
});

// 32. DELETE NPF DATA
app.delete('/api/npf/:period', authenticateToken, async (req, res) => {
  try {
    const { period } = req.params;
    
    const [result] = await pool.execute(
      'DELETE FROM npf_data WHERE branch_id = ? AND period = ?',
      [BRANCH_INFO.id, period]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ 
        success: false, 
        error: 'NPF data not found' 
      });
    }
    
    await logDataActivity('delete_npf', req);
    
    res.json({
      success: true,
      message: 'Data NPF deleted successfully'
    });
    
  } catch (error) {
    console.error('Delete NPF error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Server error' 
    });
  }
});

// 33. GET ALL TABUNGAN DATA
app.get('/api/tabungan', authenticateToken, async (req, res) => {
    try {
        const [rows] = await pool.execute(
            `SELECT * FROM tabungan_data 
             WHERE branch_id = ?
             ORDER BY ${SQL_PERIOD_ORDER_BY}`,
            [BRANCH_INFO.id]
        );
        
        res.json({
            success: true,
            data: rows
        });
        
    } catch (error) {
        console.error('Get Tabungan data error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to get Tabungan data' 
        });
    }
});

// 34. GET SPECIFIC PERIOD TABUNGAN DATA
app.get('/api/tabungan/:period', authenticateToken, async (req, res) => {
    try {
        const { period } = req.params;
        
        const [rows] = await pool.execute(
            `SELECT * FROM tabungan_data 
             WHERE branch_id = ? AND period = ?`,
            [BRANCH_INFO.id, period]
        );
        
        if (rows.length === 0) {
            return res.json({
                success: true,
                data: null,
                message: 'No Tabungan data found for this period'
            });
        }
        
        res.json({
            success: true,
            data: rows[0]
        });
        
    } catch (error) {
        console.error('Get Tabungan period error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Server error' 
        });
    }
});

// 35. CREATE/UPDATE TABUNGAN DATA
app.post('/api/tabungan', authenticateToken, async (req, res) => {
    try {
        const {
            period,
            date,
            tabungan_haji,
            tabungan_bisnis,
            tabungan_emas,
            notes
        } = req.body;
        
        const cleanPeriod = validatePeriodInput(period);
        const tabunganHajiValue = parseStrictNumber(tabungan_haji, 'Tabungan Haji', { required: true, min: 0 });
        const tabunganBisnisValue = parseStrictNumber(tabungan_bisnis, 'Tabungan Bisnis', { required: true, min: 0 });
        const tabunganEmasValue = parseStrictNumber(tabungan_emas, 'Tabungan Emas', { required: true, min: 0 });
        
        let formattedDate = null;
        if (date && date !== 'null') {
            try {
                if (date.match(/^\d{4}-\d{2}-\d{2}$/)) {
                    formattedDate = date;
                } else if (date.match(/^\d{2}-\w{3}-\d{4}$/)) {
                    const parts = date.split('-');
                    const months = {
                        'Jan': '01', 'Feb': '02', 'Mar': '03', 'Apr': '04',
                        'May': '05', 'Jun': '06', 'Jul': '07', 'Aug': '08',
                        'Sep': '09', 'Oct': '10', 'Nov': '11', 'Dec': '12'
                    };
                    const day = parts[0];
                    const month = months[parts[1]];
                    const year = parts[2];
                    formattedDate = `${year}-${month}-${day}`;
                }
            } catch (err) {
                console.log(`Error parsing date:`, err.message);
            }
        }
        
        const tabunganData = {
            period: cleanPeriod,
            date: formattedDate,
            branch_id: BRANCH_INFO.id,
            branch_name: BRANCH_INFO.name,
            area: BRANCH_INFO.area,
            tabungan_haji: tabunganHajiValue,
            tabungan_bisnis: tabunganBisnisValue,
            tabungan_emas: tabunganEmasValue,
            notes: notes || null,
            created_by: req.user.username || 'admin'
        };
        
        const [existing] = await pool.execute(
            'SELECT id FROM tabungan_data WHERE period = ? AND branch_id = ?',
            [cleanPeriod, BRANCH_INFO.id]
        );
        
        let message;
        
        if (existing.length > 0) {
            const updateQuery = `
                UPDATE tabungan_data SET 
                    date = ?,
                    tabungan_haji = ?, 
                    tabungan_bisnis = ?, 
                    tabungan_emas = ?,
                    notes = ?,
                    updated_at = NOW(),
                    created_by = ?
                WHERE period = ? AND branch_id = ?
            `;
            
            const updateParams = [
                tabunganData.date,
                tabunganData.tabungan_haji,
                tabunganData.tabungan_bisnis,
                tabunganData.tabungan_emas,
                tabunganData.notes,
                tabunganData.created_by,
                cleanPeriod,
                BRANCH_INFO.id
            ];
            
            await pool.execute(updateQuery, updateParams);
            message = 'Data Tabungan berhasil diupdate';
            
            await logDataActivity('update_tabungan', req);
            
        } else {
            const insertQuery = `
                INSERT INTO tabungan_data (
                    period, 
                    date,
                    branch_id, 
                    branch_name, 
                    area,
                    tabungan_haji, 
                    tabungan_bisnis, 
                    tabungan_emas, 
                    notes, 
                    created_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `;
            
            const insertParams = [
                tabunganData.period,
                tabunganData.date,
                tabunganData.branch_id,
                tabunganData.branch_name,
                tabunganData.area,
                tabunganData.tabungan_haji,
                tabunganData.tabungan_bisnis,
                tabunganData.tabungan_emas,
                tabunganData.notes,
                tabunganData.created_by
            ];
            
            await pool.execute(insertQuery, insertParams);
            message = 'Data Tabungan berhasil disimpan';
            
            await logDataActivity('create_tabungan', req);
        }
        
        const [savedData] = await pool.execute(
            'SELECT * FROM tabungan_data WHERE period = ? AND branch_id = ?',
            [cleanPeriod, BRANCH_INFO.id]
        );
        
        res.json({
            success: true,
            message,
            data: savedData[0] || null
        });
        
    } catch (error) {
        console.error('Save Tabungan error:', error);
        
        let errorMessage = 'Gagal menyimpan data Tabungan';
        let statusCode = error.statusCode || 500;
        
        if (statusCode === 400 || error.message.includes('harus berupa angka')) {
            statusCode = 400;
            errorMessage = error.message;
        } else if (error.code === 'ER_DUP_ENTRY') {
            statusCode = 409;
            errorMessage = 'Data untuk periode ini sudah ada';
        }
        
        res.status(statusCode).json({ 
            success: false, 
            error: errorMessage
        });
    }
});

// 36. DELETE TABUNGAN DATA
app.delete('/api/tabungan/:period', authenticateToken, async (req, res) => {
    try {
        const { period } = req.params;
        
        const [result] = await pool.execute(
            'DELETE FROM tabungan_data WHERE branch_id = ? AND period = ?',
            [BRANCH_INFO.id, period]
        );
        
        if (result.affectedRows === 0) {
            return res.status(404).json({ 
                success: false, 
                error: 'Data not found' 
            });
        }
        
        await logDataActivity('delete_tabungan', req);
        
        res.json({
            success: true,
            message: 'Data Tabungan berhasil dihapus'
        });
        
    } catch (error) {
        console.error('Delete Tabungan error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Server error' 
        });
    }
});

// 37. CREATE ACTIVITY LOG (POST)
app.post('/api/activity-logs', authenticateToken, async (req, res) => {
    try {
        const {
            action,
            user_agent,
            device_type,
            status = 'success',
            details
        } = req.body;

        const cleanAction = typeof action === 'string' ? action.trim() : '';
        if (!cleanAction || cleanAction.length > 100) {
            return res.status(400).json({ 
                success: false, 
                error: 'Action wajib diisi (maksimal 100 karakter)' 
            });
        }

        const safeStatus = String(status).toLowerCase();
        if (!['success', 'failed'].includes(safeStatus)) {
            return res.status(400).json({
                success: false,
                error: 'Status tidak valid'
            });
        }
        
        const userAgent = req.headers['user-agent'] || user_agent || 'Unknown';
        
        await pool.execute(
            `INSERT INTO activity_logs (id, action, username, user_name, user_agent, device_type, status, details)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                uuidv4(),
                cleanAction,
                req.user.username,
                req.user.name,
                userAgent,
                device_type || (userAgent.includes('Mobile') ? 'Mobile' : 'Desktop'),
                safeStatus,
                details ? JSON.stringify(details) : null
            ]
        );
        
        res.json({
            success: true,
            message: 'Activity logged successfully'
        });
        
    } catch (error) {
        console.error('Create activity log error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to create activity log' 
        });
    }
});

// ============ PDF IMPORT, RESET & BATCH SAVE ============

app.post('/api/import-pdf/parse', authenticateToken, async (req, res) => {
    try {
        const { fileBase64, fileName } = req.body || {};
        if (!fileBase64 || typeof fileBase64 !== 'string') {
            return res.status(400).json({
                success: false,
                error: 'File PDF tidak ditemukan dalam permintaan'
            });
        }

        const cleanBase64 = fileBase64.replace(/^data:application\/pdf;base64,/i, '').trim();
        const pdfBuffer = Buffer.from(cleanBase64, 'base64');
        if (!pdfBuffer.length || pdfBuffer.length > 10 * 1024 * 1024) {
            return res.status(400).json({
                success: false,
                error: 'Ukuran file PDF tidak valid (maksimal 10 MB)'
            });
        }

        const parsed = await parseDashboardPdfBuffer(pdfBuffer);
        await logDataActivity('parse_pdf', req);

        return res.json({
            success: true,
            fileName: typeof fileName === 'string' ? fileName.slice(0, 120) : 'report.pdf',
            data: parsed
        });
    } catch (error) {
        console.error('PDF parse error:', error.message);
        const statusCode = error.statusCode || 400;
        return res.status(statusCode).json({
            success: false,
            error: statusCode === 400 ? error.message : 'Gagal membaca file PDF'
        });
    }
});

app.delete('/api/data/reset', authenticateToken, async (req, res) => {
    try {
        const tables = ['dpk_data', 'tabungan_data', 'pby_data', 'kol2_data', 'npf_data'];
        for (const table of tables) {
            await pool.execute(`DELETE FROM ${table} WHERE branch_id = ?`, [BRANCH_INFO.id]);
        }
        await logDataActivity('reset_all_data', req);
        return res.json({
            success: true,
            message: 'Seluruh data laporan cabang berhasil dihapus'
        });
    } catch (error) {
        console.error('Reset all data error:', error);
        return res.status(500).json({
            success: false,
            error: 'Gagal menghapus data laporan'
        });
    }
});

app.post('/api/data/batch-save', authenticateToken, async (req, res) => {
    try {
        const {
            replaceAll = false,
            dpkRecords = [],
            pbyRecords = [],
            kol2Records = [],
            npfRecords = []
        } = req.body || {};

        if (![dpkRecords, pbyRecords, kol2Records, npfRecords].every(Array.isArray)) {
            return res.status(400).json({
                success: false,
                error: 'Format batch data tidak valid'
            });
        }
        if (
            dpkRecords.length > 24 ||
            pbyRecords.length > 24 ||
            kol2Records.length > 24 ||
            npfRecords.length > 24
        ) {
            return res.status(400).json({
                success: false,
                error: 'Jumlah periode melebihi batas maksimal dalam satu batch'
            });
        }

        const resolveIsoDate = (rawDate, periodStr) => {
            if (rawDate && typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
                return rawDate;
            }
            return toIsoDate(periodStr) || null;
        };

        // 1. Validate all records first before mutating database
        const validatedDpk = dpkRecords.map((item) => {
            const period = validatePeriodInput(item.period);
            const tabungan = parseStrictNumber(item.tabungan ?? 0, 'tabungan', { required: true, min: 0 });
            const giro = parseStrictNumber(item.giro ?? 0, 'giro', { required: true, min: 0 });
            const deposito = parseStrictNumber(item.deposito ?? 0, 'deposito', { required: true, min: 0 });
            const hasDpk = item.dpk !== undefined && item.dpk !== null && item.dpk !== '';
            const dpk = hasDpk ? parseStrictNumber(item.dpk, 'dpk', { required: true, min: 0 }) : (tabungan + giro + deposito);
            const hasCasa = item.casa !== undefined && item.casa !== null && item.casa !== '';
            const casa = hasCasa ? parseStrictNumber(item.casa, 'casa', { required: true, min: 0 }) : (tabungan + giro);
            const hasCasaPct = item.casa_percentage !== undefined && item.casa_percentage !== null && item.casa_percentage !== '';
            const casa_percentage = hasCasaPct
                ? parseStrictNumber(item.casa_percentage, 'casa_percentage', { required: true, min: 0 })
                : (dpk > 0 ? Math.round(((casa / dpk) * 100) * 100) / 100 : 0);

            return {
                period,
                date: resolveIsoDate(item.date, period),
                dpk,
                tabungan,
                giro,
                deposito,
                casa,
                casa_percentage,
                target_dpk: parseStrictNumber(item.target_dpk, 'target_dpk', { required: false, min: null }),
                target_tabungan: parseStrictNumber(item.target_tabungan, 'target_tabungan', { required: false, min: null }),
                target_giro: parseStrictNumber(item.target_giro, 'target_giro', { required: false, min: null }),
                target_deposito: parseStrictNumber(item.target_deposito, 'target_deposito', { required: false, min: null }),
                target_casa: parseStrictNumber(item.target_casa, 'target_casa', { required: false, min: null }),
                tabungan_haji: parseStrictNumber(item.tabungan_haji, 'tabungan_haji', { required: false, min: 0 }) ?? 0,
                tabungan_bisnis: parseStrictNumber(item.tabungan_bisnis, 'tabungan_bisnis', { required: false, min: 0 }) ?? 0,
                tabungan_emas: parseStrictNumber(item.tabungan_emas, 'tabungan_emas', { required: false, min: 0 }) ?? 0,
                notes: typeof item.notes === 'string' && item.notes.trim() ? item.notes.trim().slice(0, 250) : null,
            };
        });

        const validatedPby = pbyRecords.map((item) => {
            const period = validatePeriodInput(item.period);
            const numOrZero = (v, name) => parseStrictNumber(v, name, { required: false, min: 0 }) ?? 0;
            const griya = numOrZero(item.griya, 'griya');
            const oto = numOrZero(item.oto, 'oto');
            const mitraguna = numOrZero(item.mitraguna, 'mitraguna');
            const pensiun = numOrZero(item.pensiun, 'pensiun');
            const cicil_emas = numOrZero(item.cicil_emas, 'cicil_emas');
            const cfg = item.cfg !== undefined && item.cfg !== null && item.cfg !== ''
                ? parseStrictNumber(item.cfg, 'cfg', { required: true, min: 0 })
                : (griya + oto + mitraguna + pensiun);
            const pwg = item.pwg !== undefined && item.pwg !== null && item.pwg !== ''
                ? parseStrictNumber(item.pwg, 'pwg', { required: true, min: 0 })
                : cicil_emas;
            const pby = item.pby !== undefined && item.pby !== null && item.pby !== ''
                ? parseStrictNumber(item.pby, 'pby', { required: true, min: 0 })
                : (cfg + pwg);

            const griya_cair = numOrZero(item.griya_cair, 'griya_cair');
            const griya_runoff = numOrZero(item.griya_runoff, 'griya_runoff');
            const oto_cair = numOrZero(item.oto_cair, 'oto_cair');
            const oto_runoff = numOrZero(item.oto_runoff, 'oto_runoff');
            const mitraguna_cair = numOrZero(item.mitraguna_cair, 'mitraguna_cair');
            const mitraguna_runoff = numOrZero(item.mitraguna_runoff, 'mitraguna_runoff');
            const pensiun_cair = numOrZero(item.pensiun_cair, 'pensiun_cair');
            const pensiun_runoff = numOrZero(item.pensiun_runoff, 'pensiun_runoff');
            const cicil_emas_cair = numOrZero(item.cicil_emas_cair, 'cicil_emas_cair');
            const cicil_emas_runoff = numOrZero(item.cicil_emas_runoff, 'cicil_emas_runoff');

            const cfg_cair = item.cfg_cair !== undefined && item.cfg_cair !== null && item.cfg_cair !== ''
                ? parseStrictNumber(item.cfg_cair, 'cfg_cair', { required: true, min: 0 })
                : (griya_cair + oto_cair + mitraguna_cair + pensiun_cair);
            const cfg_runoff = item.cfg_runoff !== undefined && item.cfg_runoff !== null && item.cfg_runoff !== ''
                ? parseStrictNumber(item.cfg_runoff, 'cfg_runoff', { required: true, min: 0 })
                : (griya_runoff + oto_runoff + mitraguna_runoff + pensiun_runoff);
            const pwg_cair = item.pwg_cair !== undefined && item.pwg_cair !== null && item.pwg_cair !== ''
                ? parseStrictNumber(item.pwg_cair, 'pwg_cair', { required: true, min: 0 })
                : cicil_emas_cair;
            const pwg_runoff = item.pwg_runoff !== undefined && item.pwg_runoff !== null && item.pwg_runoff !== ''
                ? parseStrictNumber(item.pwg_runoff, 'pwg_runoff', { required: true, min: 0 })
                : cicil_emas_runoff;
            const pby_cair = item.pby_cair !== undefined && item.pby_cair !== null && item.pby_cair !== ''
                ? parseStrictNumber(item.pby_cair, 'pby_cair', { required: true, min: 0 })
                : (cfg_cair + pwg_cair);
            const pby_runoff = item.pby_runoff !== undefined && item.pby_runoff !== null && item.pby_runoff !== ''
                ? parseStrictNumber(item.pby_runoff, 'pby_runoff', { required: true, min: 0 })
                : (cfg_runoff + pwg_runoff);

            return {
                period,
                date: resolveIsoDate(item.date, period),
                griya, griya_cair, griya_runoff,
                oto, oto_cair, oto_runoff,
                mitraguna, mitraguna_cair, mitraguna_runoff,
                pensiun, pensiun_cair, pensiun_runoff,
                cicil_emas, cicil_emas_cair, cicil_emas_runoff,
                cfg, pwg, pby,
                cfg_cair, cfg_runoff,
                pwg_cair, pwg_runoff,
                pby_cair, pby_runoff,
                target_cfg: parseStrictNumber(item.target_cfg, 'target_cfg', { required: false, min: null }),
                target_pwg: parseStrictNumber(item.target_pwg, 'target_pwg', { required: false, min: null }),
                target_pby: parseStrictNumber(item.target_pby, 'target_pby', { required: false, min: null }),
                target_griya: parseStrictNumber(item.target_griya, 'target_griya', { required: false, min: null }),
                target_oto: parseStrictNumber(item.target_oto, 'target_oto', { required: false, min: null }),
                target_mitraguna: parseStrictNumber(item.target_mitraguna, 'target_mitraguna', { required: false, min: null }),
                target_pensiun: parseStrictNumber(item.target_pensiun, 'target_pensiun', { required: false, min: null }),
                target_cicil_emas: parseStrictNumber(item.target_cicil_emas, 'target_cicil_emas', { required: false, min: null }),
                notes: typeof item.notes === 'string' && item.notes.trim() ? item.notes.trim().slice(0, 250) : null,
            };
        });

        const validateCreditRisk = (item, totalField) => {
            const period = validatePeriodInput(item.period);
            const numOrZero = (v, name) => parseStrictNumber(v, name, { required: false, min: 0 }) ?? 0;
            const griya = numOrZero(item.griya, 'griya');
            const oto = numOrZero(item.oto, 'oto');
            const mitraguna = numOrZero(item.mitraguna, 'mitraguna');
            const pensiun = numOrZero(item.pensiun, 'pensiun');
            const cicil_emas = numOrZero(item.cicil_emas, 'cicil_emas');
            const cfg = item.cfg !== undefined && item.cfg !== null && item.cfg !== ''
                ? parseStrictNumber(item.cfg, 'cfg', { required: true, min: 0 })
                : (griya + oto + mitraguna + pensiun);
            const pwg = item.pwg !== undefined && item.pwg !== null && item.pwg !== ''
                ? parseStrictNumber(item.pwg, 'pwg', { required: true, min: 0 })
                : cicil_emas;
            const total = item[totalField] !== undefined && item[totalField] !== null && item[totalField] !== ''
                ? parseStrictNumber(item[totalField], totalField, { required: true, min: 0 })
                : (cfg + pwg);

            return {
                period,
                date: resolveIsoDate(item.date, period),
                griya, oto, mitraguna, pensiun, cicil_emas,
                cfg, pwg,
                [totalField]: total,
                notes: typeof item.notes === 'string' && item.notes.trim() ? item.notes.trim().slice(0, 250) : null,
            };
        };

        const validatedKol2 = kol2Records.map((item) => validateCreditRisk(item, 'kol2'));
        const validatedNpf = npfRecords.map((item) => validateCreditRisk(item, 'npf'));

        // 2. Clear previous data if replaceAll
        if (replaceAll) {
            const tables = ['dpk_data', 'tabungan_data', 'pby_data', 'kol2_data', 'npf_data'];
            for (const table of tables) {
                await pool.execute(`DELETE FROM ${table} WHERE branch_id = ?`, [BRANCH_INFO.id]);
            }
        }

        const actor = req.user.username || 'admin';

        // 3. Upsert DPK + Tabungan
        for (const r of validatedDpk) {
            const [existing] = await pool.execute('SELECT id FROM dpk_data WHERE period = ? AND branch_id = ?', [r.period, BRANCH_INFO.id]);
            if (existing.length > 0) {
                await pool.execute(
                    `UPDATE dpk_data SET date=?, dpk=?, tabungan=?, giro=?, deposito=?, casa=?, casa_percentage=?, target_dpk=?, target_tabungan=?, target_giro=?, target_deposito=?, target_casa=?, tabungan_haji=?, tabungan_bisnis=?, tabungan_emas=?, notes=?, updated_at=CURRENT_TIMESTAMP, created_by=? WHERE period=? AND branch_id=?`,
                    [r.date, r.dpk, r.tabungan, r.giro, r.deposito, r.casa, r.casa_percentage, r.target_dpk, r.target_tabungan, r.target_giro, r.target_deposito, r.target_casa, r.tabungan_haji, r.tabungan_bisnis, r.tabungan_emas, r.notes, actor, r.period, BRANCH_INFO.id]
                );
            } else {
                await pool.execute(
                    `INSERT INTO dpk_data (period, date, branch_id, branch_name, area, dpk, tabungan, giro, deposito, casa, casa_percentage, target_dpk, target_tabungan, target_giro, target_deposito, target_casa, tabungan_haji, tabungan_bisnis, tabungan_emas, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [r.period, r.date, BRANCH_INFO.id, BRANCH_INFO.name, BRANCH_INFO.area, r.dpk, r.tabungan, r.giro, r.deposito, r.casa, r.casa_percentage, r.target_dpk, r.target_tabungan, r.target_giro, r.target_deposito, r.target_casa, r.tabungan_haji, r.tabungan_bisnis, r.tabungan_emas, r.notes, actor]
                );
            }

            const [existingTab] = await pool.execute('SELECT id FROM tabungan_data WHERE period = ? AND branch_id = ?', [r.period, BRANCH_INFO.id]);
            if (existingTab.length > 0) {
                await pool.execute(
                    `UPDATE tabungan_data SET date=?, tabungan_haji=?, tabungan_bisnis=?, tabungan_emas=?, notes=?, updated_at=CURRENT_TIMESTAMP, created_by=? WHERE period=? AND branch_id=?`,
                    [r.date, r.tabungan_haji, r.tabungan_bisnis, r.tabungan_emas, r.notes, actor, r.period, BRANCH_INFO.id]
                );
            } else {
                await pool.execute(
                    `INSERT INTO tabungan_data (period, date, branch_id, branch_name, area, tabungan_haji, tabungan_bisnis, tabungan_emas, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [r.period, r.date, BRANCH_INFO.id, BRANCH_INFO.name, BRANCH_INFO.area, r.tabungan_haji, r.tabungan_bisnis, r.tabungan_emas, r.notes, actor]
                );
            }
        }

        // 4. Upsert PBY
        for (const r of validatedPby) {
            const [existing] = await pool.execute('SELECT id FROM pby_data WHERE period = ? AND branch_id = ?', [r.period, BRANCH_INFO.id]);
            if (existing.length > 0) {
                await pool.execute(
                    `UPDATE pby_data SET date=?, griya=?, griya_cair=?, griya_runoff=?, oto=?, oto_cair=?, oto_runoff=?, mitraguna=?, mitraguna_cair=?, mitraguna_runoff=?, pensiun=?, pensiun_cair=?, pensiun_runoff=?, cicil_emas=?, cicil_emas_cair=?, cicil_emas_runoff=?, cfg=?, pwg=?, pby=?, cfg_cair=?, cfg_runoff=?, pwg_cair=?, pwg_runoff=?, pby_cair=?, pby_runoff=?, target_cfg=?, target_pwg=?, target_pby=?, target_griya=?, target_oto=?, target_mitraguna=?, target_pensiun=?, target_cicil_emas=?, notes=?, updated_at=CURRENT_TIMESTAMP, created_by=? WHERE period=? AND branch_id=?`,
                    [r.date, r.griya, r.griya_cair, r.griya_runoff, r.oto, r.oto_cair, r.oto_runoff, r.mitraguna, r.mitraguna_cair, r.mitraguna_runoff, r.pensiun, r.pensiun_cair, r.pensiun_runoff, r.cicil_emas, r.cicil_emas_cair, r.cicil_emas_runoff, r.cfg, r.pwg, r.pby, r.cfg_cair, r.cfg_runoff, r.pwg_cair, r.pwg_runoff, r.pby_cair, r.pby_runoff, r.target_cfg, r.target_pwg, r.target_pby, r.target_griya, r.target_oto, r.target_mitraguna, r.target_pensiun, r.target_cicil_emas, r.notes, actor, r.period, BRANCH_INFO.id]
                );
            } else {
                await pool.execute(
                    `INSERT INTO pby_data (period, date, branch_id, branch_name, area, griya, griya_cair, griya_runoff, oto, oto_cair, oto_runoff, mitraguna, mitraguna_cair, mitraguna_runoff, pensiun, pensiun_cair, pensiun_runoff, cicil_emas, cicil_emas_cair, cicil_emas_runoff, cfg, pwg, pby, cfg_cair, cfg_runoff, pwg_cair, pwg_runoff, pby_cair, pby_runoff, target_cfg, target_pwg, target_pby, target_griya, target_oto, target_mitraguna, target_pensiun, target_cicil_emas, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [r.period, r.date, BRANCH_INFO.id, BRANCH_INFO.name, BRANCH_INFO.area, r.griya, r.griya_cair, r.griya_runoff, r.oto, r.oto_cair, r.oto_runoff, r.mitraguna, r.mitraguna_cair, r.mitraguna_runoff, r.pensiun, r.pensiun_cair, r.pensiun_runoff, r.cicil_emas, r.cicil_emas_cair, r.cicil_emas_runoff, r.cfg, r.pwg, r.pby, r.cfg_cair, r.cfg_runoff, r.pwg_cair, r.pwg_runoff, r.pby_cair, r.pby_runoff, r.target_cfg, r.target_pwg, r.target_pby, r.target_griya, r.target_oto, r.target_mitraguna, r.target_pensiun, r.target_cicil_emas, r.notes, actor]
                );
            }
        }

        // 5. Upsert KOL2
        for (const r of validatedKol2) {
            const [existing] = await pool.execute('SELECT id FROM kol2_data WHERE period = ? AND branch_id = ?', [r.period, BRANCH_INFO.id]);
            if (existing.length > 0) {
                await pool.execute(
                    `UPDATE kol2_data SET date=?, griya=?, oto=?, mitraguna=?, pensiun=?, cicil_emas=?, cfg=?, pwg=?, kol2=?, notes=?, updated_at=CURRENT_TIMESTAMP, created_by=? WHERE period=? AND branch_id=?`,
                    [r.date, r.griya, r.oto, r.mitraguna, r.pensiun, r.cicil_emas, r.cfg, r.pwg, r.kol2, r.notes, actor, r.period, BRANCH_INFO.id]
                );
            } else {
                await pool.execute(
                    `INSERT INTO kol2_data (period, date, branch_id, branch_name, area, griya, oto, mitraguna, pensiun, cicil_emas, cfg, pwg, kol2, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [r.period, r.date, BRANCH_INFO.id, BRANCH_INFO.name, BRANCH_INFO.area, r.griya, r.oto, r.mitraguna, r.pensiun, r.cicil_emas, r.cfg, r.pwg, r.kol2, r.notes, actor]
                );
            }
        }

        // 6. Upsert NPF
        for (const r of validatedNpf) {
            const [existing] = await pool.execute('SELECT id FROM npf_data WHERE period = ? AND branch_id = ?', [r.period, BRANCH_INFO.id]);
            if (existing.length > 0) {
                await pool.execute(
                    `UPDATE npf_data SET date=?, griya=?, oto=?, mitraguna=?, pensiun=?, cicil_emas=?, cfg=?, pwg=?, npf=?, notes=?, updated_at=CURRENT_TIMESTAMP, created_by=? WHERE period=? AND branch_id=?`,
                    [r.date, r.griya, r.oto, r.mitraguna, r.pensiun, r.cicil_emas, r.cfg, r.pwg, r.npf, r.notes, actor, r.period, BRANCH_INFO.id]
                );
            } else {
                await pool.execute(
                    `INSERT INTO npf_data (period, date, branch_id, branch_name, area, griya, oto, mitraguna, pensiun, cicil_emas, cfg, pwg, npf, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [r.period, r.date, BRANCH_INFO.id, BRANCH_INFO.name, BRANCH_INFO.area, r.griya, r.oto, r.mitraguna, r.pensiun, r.cicil_emas, r.cfg, r.pwg, r.npf, r.notes, actor]
                );
            }
        }

        await logDataActivity('batch_import_data', req);
        return res.json({
            success: true,
            message: replaceAll ? 'Data lama diganti dan seluruh segmen berhasil disimpan' : 'Seluruh segmen berhasil disimpan',
            counts: {
                dpk: validatedDpk.length,
                pby: validatedPby.length,
                kol2: validatedKol2.length,
                npf: validatedNpf.length
            }
        });
    } catch (error) {
        console.error('Batch save error:', error.message);
        const statusCode = error.statusCode || 500;
        return res.status(statusCode).json({
            success: false,
            error: statusCode === 400 ? error.message : 'Gagal menyimpan batch data'
        });
    }
});

// ============ HELPER FUNCTIONS ============

// Helper function untuk log activity
async function logDataActivity(action, req) {
    try {
        const userAgent = req.headers['user-agent'] || 'Unknown';
        
        const actionDescriptions = {
            'create_dpk': 'Create DPK Data',
            'update_dpk': 'Update DPK Data',
            'delete_dpk': 'Delete DPK Data',
            'create_pby': 'Create PBY Data',
            'update_pby': 'Update PBY Data',
            'delete_pby': 'Delete PBY Data',
            'create_kol2': 'Create KOL2 Data',
            'update_kol2': 'Update KOL2 Data',
            'delete_kol2': 'Delete KOL2 Data',
            'create_npf': 'Create NPF Data',
            'update_npf': 'Update NPF Data',
            'delete_npf': 'Delete NPF Data',
            'create_tabungan': 'Create Tabungan Data',
            'update_tabungan': 'Update Tabungan Data',
            'delete_tabungan': 'Delete Tabungan Data',
            'parse_pdf': 'Parse PDF Laporan',
            'batch_import_data': 'Batch Save / Import PDF Laporan',
            'reset_all_data': 'Reset Seluruh Data Cabang'
        };
        
        await pool.execute(
            `INSERT INTO activity_logs (id, action, username, user_name, user_agent, device_type, status, details)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                uuidv4(),
                action,
                req.user.username,
                req.user.name,
                userAgent,
                userAgent.includes('Mobile') ? 'Mobile' : 'Desktop',
                'success',
                JSON.stringify({
                    description: actionDescriptions[action] || action,
                    timestamp: new Date().toISOString()
                })
            ]
        );
    } catch (error) {
        console.error('Error logging data activity:', error);
    }
}

// ============ STATIC FRONTEND & SPA FALLBACK ============
const clientBuildPath = path.join(__dirname, '../client/build');
app.use(express.static(clientBuildPath, {
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        }
    }
}));
app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
        return next();
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.sendFile(path.join(clientBuildPath, 'index.html'));
});

app.use((err, req, res, next) => {
    if (err && err.message === 'Not allowed by CORS') {
        return res.status(403).json({
            success: false,
            error: 'Origin tidak diizinkan'
        });
    }
    if (err && err.type === 'entity.parse.failed') {
        return res.status(400).json({
            success: false,
            error: 'Format JSON tidak valid'
        });
    }
    console.error('Unhandled server error:', err);
    return res.status(500).json({
        success: false,
        error: 'Terjadi kesalahan pada server'
    });
});

// ============ VERCEL COMPATIBILITY ============

// Ekspor app untuk Vercel
module.exports = app;

// Jika tidak di Vercel, start server sendiri
if (require.main === module) {
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`✅ Server running on http://0.0.0.0:${PORT}`);
        console.log(`🏢 Branch: ${BRANCH_INFO.name}`);
        console.log(`📍 Area: ${BRANCH_INFO.area}`);
        console.log(`🔐 Single Admin Mode`);
        console.log(`📊 Activity Logging: ENABLED`);
    });
}