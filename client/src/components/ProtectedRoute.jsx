import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import authService from '../services/auth';

const ProtectedRoute = ({ children }) => {
    const [isAuthenticated, setIsAuthenticated] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        const checkAuth = async () => {
            try {
                const res = await authService.verifyToken();
                if (active) {
                    setIsAuthenticated(Boolean(res?.success));
                }
            } catch (error) {
                console.error('Auth check failed:', error);
                if (active) {
                    setIsAuthenticated(false);
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        };

        checkAuth();
        return () => {
            active = false;
        };
    }, []);

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-10 w-10 border-2 border-slate-200 border-t-teal-700 mx-auto"></div>
                    <p className="mt-3 text-sm text-slate-600">Memverifikasi sesi...</p>
                </div>
            </div>
        );
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    return children;
};

export default ProtectedRoute;