import axios from 'axios';

const envApiUrl = process.env.REACT_APP_API_URL;
const isLocalhostUrl = envApiUrl && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(envApiUrl);
const API_BASE_URL = envApiUrl && !isLocalhostUrl ? envApiUrl : '';

let inMemoryToken = null;
let inMemoryUser = null;

// Create axios instance dengan config dinamis
const api = axios.create({
    baseURL: API_BASE_URL,
    withCredentials: true,
    headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    },
    timeout: process.env.NODE_ENV === 'production' ? 15000 : 10000,
});

// LOG untuk debugging (hanya di development)
if (process.env.NODE_ENV === 'development') {
    console.log('🌐 API Base URL:', API_BASE_URL);
    console.log('🚀 Environment:', process.env.NODE_ENV);
    console.log('📡 API Key:', process.env.REACT_APP_API_URL ? 'Set' : 'Not set');
}

// Request interceptor untuk menambahkan token
api.interceptors.request.use(
    (config) => {
        if (inMemoryToken) {
            config.headers.Authorization = `Bearer ${inMemoryToken}`;
        }
        
        // Log request di development
        if (process.env.NODE_ENV === 'development') {
            console.log(`➡️ ${config.method.toUpperCase()} ${config.baseURL}${config.url}`);
        }
        
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Response interceptor untuk handle error
api.interceptors.response.use(
    (response) => {
        // Log response di development
        if (process.env.NODE_ENV === 'development') {
            console.log(`⬅️ ${response.status} ${response.config.url}`, response.data);
        }
        return response;
    },
    (error) => {
        // Log error di development
        if (process.env.NODE_ENV === 'development') {
            console.error('❌ API Error:', error.response?.status, error.config?.url, error.message);
        }
        
        // Jika token expired, bersihkan state sesi di memori dan beri tahu router
        if (error.response && error.response.status === 401) {
            inMemoryToken = null;
            inMemoryUser = null;
            const requestUrl = error.config?.url || '';
            const isAuthProbe = ['/api/login', '/api/verify-token', '/api/auth/setup-admin', '/api/auth/setup-status']
                .some(path => requestUrl.includes(path));
            if (!isAuthProbe && typeof window !== 'undefined') {
                window.dispatchEvent(new Event('auth:unauthorized'));
            }
        }
        return Promise.reject(error);
    }
);

const getDeviceType = () => {
    const ua = navigator.userAgent;
    if (/mobile/i.test(ua)) return 'Mobile';
    if (/tablet/i.test(ua)) return 'Tablet';
    return 'Desktop';
};

const authService = {
    // ============ AUTHENTICATION ============

    async getSetupStatus() {
        try {
            const response = await api.get('/api/auth/setup-status');
            return response.data;
        } catch (error) {
            console.error('Setup status error:', error);
            return {
                success: false,
                needsSetup: false
            };
        }
    },

    async setupAdmin(payload) {
        try {
            const response = await api.post('/api/auth/setup-admin', payload);
            const data = response.data;
            if (data.success) {
                inMemoryToken = data.accessToken || null;
                inMemoryUser = data.user || null;
            }
            return data;
        } catch (error) {
            console.error('Setup admin error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Gagal mengatur akun admin'
            };
        }
    },
    
    // Login
    async login(username, password) {
        try {
            const response = await api.post('/api/login', { username, password });
            const data = response.data;
            
            if (data.success) {
                inMemoryToken = data.accessToken || null;
                inMemoryUser = data.user || null;
            }
            
            return data;
        } catch (error) {
            console.error('Login error:', error);
            return {
                success: false,
                needsSetup: Boolean(error.response?.data?.needsSetup),
                error: error.response?.data?.error || 'Login failed'
            };
        }
    },
    
    // Logout - BEST SOLUTION (Balance UX & Data Integrity)
    async logout() {
        try {
            const user = this.getCurrentUser();
            
            // 1. LOG ACTIVITY DI BACKGROUND (jangan tunggu)
            this.logActivity('logout', { username: user?.username })
                .catch(err => console.warn('Background activity log failed:', err));
            
            // 2. KIRIM LOGOUT REQUEST DENGAN TIMEOUT (max 2 detik)
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 2000);
            
            try {
                await api.post('/api/logout', {}, { signal: controller.signal });
            } catch (apiError) {
                if (apiError.name === 'AbortError') {
                    console.log('Logout API timeout, proceeding anyway');
                } else {
                    console.warn('Logout API error:', apiError);
                }
            } finally {
                clearTimeout(timeoutId);
            }
            
            // 3. HAPUS DATA SESI DI MEMORI
            inMemoryToken = null;
            inMemoryUser = null;
            
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('auth:unauthorized'));
            }
            
            return { 
                success: true, 
                message: 'Logged out successfully' 
            };
            
        } catch (error) {
            console.error('Unexpected logout error:', error);
            
            inMemoryToken = null;
            inMemoryUser = null;
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('auth:unauthorized'));
            }
            
            return { 
                success: true, 
                message: 'Logged out successfully' 
            };
        }
    },
    
    // Verify token
    async verifyToken() {
        try {
            const response = await api.get('/api/verify-token');
            if (response.data?.success && response.data?.user) {
                inMemoryUser = response.data.user;
            }
            return response.data;
        } catch (error) {
            inMemoryToken = null;
            inMemoryUser = null;
            console.error('Token verification error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Token verification failed'
            };
        }
    },
    
    // Get profile
    async getProfile() {
        try {
            const response = await api.get('/api/profile');
            return response.data;
        } catch (error) {
            console.error('Get profile error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get profile'
            };
        }
    },
    
    // Check if user is authenticated
    isAuthenticated() {
        return Boolean(inMemoryToken || inMemoryUser);
    },
    
    // Get current user from memory
    getCurrentUser() {
        return inMemoryUser;
    },
    
    // ============ NEW FUNCTIONS ============
    
    // Fetch fresh user data from server (FIX: untuk dapat data lengkap)
    async fetchUserProfile() {
        try {
            const response = await api.get('/api/users/me');
            const data = response.data;
            
            if (data.success && data.user) {
                inMemoryUser = data.user;
                return data.user;
            }
            return null;
        } catch (error) {
            console.error('Fetch user profile error:', error);
            return null;
        }
    },
    
    // Check auth status dengan fetch data terbaru
    async checkAuthStatus() {
        try {
            const verifyResponse = await this.verifyToken();
            if (verifyResponse?.success) {
                // Fetch data user terbaru dari server
                const freshUser = await this.fetchUserProfile();
                return { 
                    authenticated: true, 
                    user: freshUser || this.getCurrentUser()
                };
            }
            inMemoryToken = null;
            inMemoryUser = null;
            return { authenticated: false, user: null };
        } catch (error) {
            inMemoryToken = null;
            inMemoryUser = null;
            return { authenticated: false, user: null };
        }
    },
    
 // Log activity - FIXED VERSION
async logActivity(action, userData = {}, details = {}) {
    try {
        const user = this.getCurrentUser();
        
        // Log ke console untuk debugging
        console.log(`📝 Activity: ${action}`, {
            username: user?.username || userData.username,
            details: details
        });
        
        // Karena backend sudah handle logging di setiap endpoint,
        // kita tidak perlu kirim request tambahan
        return { 
            success: true, 
            message: 'Activity logged locally' 
        };
        
    } catch (error) {
        console.error('Failed to log activity:', error);
        return { 
            success: false, 
            error: 'Activity log failed' 
        };
    }
},
    // Get all activity logs
    async getActivityLogs(params = {}) {
        try {
            const response = await api.get('/api/activity-logs', { params });
            return response.data;
        } catch (error) {
            console.error('Get activity logs error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get activity logs'
            };
        }
    },

    // Get user's own activity logs
    async getMyActivityLogs(params = {}) {
        try {
            const response = await api.get('/api/activity-logs/my', { params });
            return response.data;
        } catch (error) {
            console.error('Get my activity logs error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get activity logs'
            };
        }
    },
    
    // Get activity log statistics
    async getActivityStats(params = {}) {
        try {
            const response = await api.get('/api/activity-logs/stats', { params });
            return response.data;
        } catch (error) {
            console.error('Get activity stats error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get activity statistics'
            };
        }
    },
    
    // ============ USER PROFILE ENDPOINTS ============
    
    // Update user profile (full_name dan username) - DIPERBAIKI
    async updateProfile(data) {
        try {
            const response = await api.patch('/api/users/profile', data);
            const responseData = response.data;
            
            if (responseData.success) {
                if (responseData.accessToken) {
                    inMemoryToken = responseData.accessToken;
                }
                // Fetch data terbaru dari server untuk pastikan data lengkap
                if (responseData.user) {
                    inMemoryUser = responseData.user;
                } else {
                    // Jika server tidak return user data, fetch ulang
                    const freshUser = await this.fetchUserProfile();
                    if (freshUser) {
                        inMemoryUser = freshUser;
                        responseData.user = freshUser;
                    }
                }
            }
            
            return responseData;
        } catch (error) {
            console.error('Update profile error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to update profile'
            };
        }
    },
    
    // Change password - DIPERBAIKI
    async changePassword(data) {
        try {
            const response = await api.patch('/api/users/password', data);
            const responseData = response.data;
            
            if (responseData.success) {
                // Log activity setelah ganti password
                await this.logActivity('password_change', {})
                    .catch(err => console.warn('Activity log failed:', err));
            }
            
            return responseData;
        } catch (error) {
            console.error('Change password error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to change password'
            };
        }
    },
    
    // Get user details (sudah ada di fetchUserProfile)
    async getUserDetails() {
        try {
            const response = await api.get('/api/users/me');
            return response.data;
        } catch (error) {
            console.error('Get user details error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get user details'
            };
        }
    },
    
    // ============ DPK DATA ENDPOINTS ============
    
    // Get all DPK data
    async getDPKData() {
        try {
            const response = await api.get('/api/dpk');
            return response.data;
        } catch (error) {
            console.error('Get DPK data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get DPK data'
            };
        }
    },
    
    // Get specific period DPK data
    async getDPKPeriodData(period) {
        try {
            const response = await api.get(`/api/dpk/${encodeURIComponent(period)}`);
            return response.data;
        } catch (error) {
            console.error('Get DPK period data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get period data'
            };
        }
    },
    
    // Save/update DPK data
    async saveDPKData(data) {
        try {
            const response = await api.post('/api/dpk', data);
            return response.data;
        } catch (error) {
            console.error('Save DPK data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to save DPK data'
            };
        }
    },
    
    // Delete DPK data
    async deleteDPKData(period) {
        try {
            const response = await api.delete(`/api/dpk/${encodeURIComponent(period)}`);
            return response.data;
        } catch (error) {
            console.error('Delete DPK data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to delete DPK data'
            };
        }
    },
    
    // ============ TABUNGAN DATA ENDPOINTS ============

    // Get all Tabungan data
    async getTabunganData() {
        try {
            const response = await api.get('/api/tabungan');
            return response.data;
        } catch (error) {
            console.error('Get Tabungan data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get Tabungan data'
            };
        }
    },

    // Get specific period Tabungan data
    async getTabunganPeriodData(period) {
        try {
            const response = await api.get(`/api/tabungan/${encodeURIComponent(period)}`);
            return response.data;
        } catch (error) {
            console.error('Get Tabungan period data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get period data'
            };
        }
    },

    // Save/update Tabungan data
    async saveTabunganData(data) {
        try {
            const response = await api.post('/api/tabungan', data);
            return response.data;
        } catch (error) {
            console.error('Save Tabungan data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to save Tabungan data'
            };
        }
    },

    // Delete Tabungan data
    async deleteTabunganData(period) {
        try {
            const response = await api.delete(`/api/tabungan/${encodeURIComponent(period)}`);
            return response.data;
        } catch (error) {
            console.error('Delete Tabungan data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to delete Tabungan data'
            };
        }
    },

    // ============ PBY DATA ENDPOINTS ============
    
    // Get all PBY data
    async getPBYData() {
        try {
            const response = await api.get('/api/pby');
            return response.data;
        } catch (error) {
            console.error('Get PBY data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get PBY data'
            };
        }
    },
    
    // Get specific period PBY data
    async getPBYPeriodData(period) {
        try {
            const response = await api.get(`/api/pby/${encodeURIComponent(period)}`);
            return response.data;
        } catch (error) {
            console.error('Get PBY period data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get PBY period data'
            };
        }
    },
    
    // Save/update PBY data
    async savePBYData(data) {
        try {
            const response = await api.post('/api/pby', data);
            return response.data;
        } catch (error) {
            console.error('Save PBY data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to save PBY data'
            };
        }
    },
    
    // Delete PBY data
    async deletePBYData(period) {
        try {
            const response = await api.delete(`/api/pby/${encodeURIComponent(period)}`);
            return response.data;
        } catch (error) {
            console.error('Delete PBY data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to delete PBY data'
            };
        }
    },
    
    // ============ KOL2 DATA ENDPOINTS ============
    
    // Get all Kol2 data
    async getKol2Data() {
        try {
            const response = await api.get('/api/kol2');
            return response.data;
        } catch (error) {
            console.error('Get Kol2 data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get Kol2 data'
            };
        }
    },
    
    // Get specific period Kol2 data
    async getKol2PeriodData(period) {
        try {
            const response = await api.get(`/api/kol2/${encodeURIComponent(period)}`);
            return response.data;
        } catch (error) {
            console.error('Get Kol2 period data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get Kol2 period data'
            };
        }
    },
    
    // Save/update Kol2 data
    async saveKol2Data(data) {
        try {
            const response = await api.post('/api/kol2', data);
            return response.data;
        } catch (error) {
            console.error('Save Kol2 data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to save Kol2 data'
            };
        }
    },
    
    // Delete Kol2 data
    async deleteKol2Data(period) {
        try {
            const response = await api.delete(`/api/kol2/${encodeURIComponent(period)}`);
            return response.data;
        } catch (error) {
            console.error('Delete Kol2 data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to delete Kol2 data'
            };
        }
    },

    // ============ NPF DATA ENDPOINTS ============
    
    // Get all NPF data
    async getNPFData() {
        try {
            const response = await api.get('/api/npf');
            return response.data;
        } catch (error) {
            console.error('Get NPF data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get NPF data'
            };
        }
    },
    
    // Get specific period NPF data
    async getNPFPeriodData(period) {
        try {
            const response = await api.get(`/api/npf/${encodeURIComponent(period)}`);
            return response.data;
        } catch (error) {
            console.error('Get NPF period data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get NPF period data'
            };
        }
    },
    
    // Save/update NPF data
    async saveNPFData(data) {
        try {
            const response = await api.post('/api/npf', data);
            return response.data;
        } catch (error) {
            console.error('Save NPF data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to save NPF data'
            };
        }
    },
    
    // Delete NPF data
    async deleteNPFData(period) {
        try {
            const response = await api.delete(`/api/npf/${encodeURIComponent(period)}`);
            return response.data;
        } catch (error) {
            console.error('Delete NPF data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to delete NPF data'
            };
        }
    },
    
    // ============ DASHBOARD ============
    
    // Get dashboard data
    async getDashboardData() {
        try {
            const response = await api.get('/api/dashboard');
            return response.data;
        } catch (error) {
            console.error('Get dashboard data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get dashboard data'
            };
        }
    },
    
    // ============ OTHER ENDPOINTS ============
    
    // Get branch data
    async getBranchData() {
        try {
            const response = await api.get('/api/branch-data');
            return response.data;
        } catch (error) {
            console.error('Get branch data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get branch data'
            };
        }
    },
    
    // Get my branch info
    async getMyBranch() {
        try {
            const response = await api.get('/api/my-branch');
            return response.data;
        } catch (error) {
            console.error('Get my branch error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Failed to get branch info'
            };
        }
    },
    
    // ============ HELPER FUNCTIONS ============
    
    // Save user data
    saveUserData(user, token) {
        inMemoryUser = user || null;
        inMemoryToken = token || null;
    },
    
    // Get auth headers (untuk fetch API jika perlu)
    getAuthHeaders() {
        const headers = {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest'
        };
        if (inMemoryToken) {
            headers['Authorization'] = `Bearer ${inMemoryToken}`;
        }
        return headers;
    },
    
    // ============ FUNGSI UNTUK PROFILE PAGE ============
    
    // Get recent activity logs with limit (UNTUK PROFILE PAGE)
    async getRecentActivityLogs(limit = 20, page = 1) {
        try {
            const params = {
                limit,
                page,
                sortBy: 'created_at',
                sortOrder: 'desc'
            };
            
            const response = await this.getActivityLogs(params);
            
            if (response.success) {
                return {
                    success: true,
                    data: response.data || [],
                    pagination: response.pagination || {}
                };
            }
            
            return response;
            
        } catch (error) {
            console.error('Get recent activity logs error:', error);
            return {
                success: false,
                error: 'Failed to get recent activity logs'
            };
        }
    },
    
    // Get today's activity summary
    async getTodayActivitySummary() {
        try {
            const response = await this.getActivityStats({
                period: 'today',
                groupBy: 'user'
            });
            
            return response;
            
        } catch (error) {
            console.error('Get today activity summary error:', error);
            return {
                success: false,
                error: 'Failed to get today activity summary'
            };
        }
    },

    // ============ IMPORT PDF, BATCH SAVE & RESET DATA ============

    async parsePdfReport(fileBase64, fileName) {
        try {
            const response = await api.post('/api/import-pdf/parse', {
                fileBase64,
                fileName
            });
            return response.data;
        } catch (error) {
            console.error('Parse PDF error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Gagal membaca file PDF'
            };
        }
    },

    async batchSaveData(payload) {
        try {
            const response = await api.post('/api/data/batch-save', payload);
            return response.data;
        } catch (error) {
            console.error('Batch save error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Gagal menyimpan seluruh segmen data'
            };
        }
    },

    async resetAllData() {
        try {
            const response = await api.delete('/api/data/reset');
            return response.data;
        } catch (error) {
            console.error('Reset all data error:', error);
            return {
                success: false,
                error: error.response?.data?.error || 'Gagal menghapus data lama'
            };
        }
    }
};

export default authService;