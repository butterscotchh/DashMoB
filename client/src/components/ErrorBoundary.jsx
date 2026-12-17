import React from 'react';
import { AlertTriangle, RefreshCw, LogOut } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      isPermissionError: false,
    };
  }

  static getDerivedStateFromError(error) {
    const raw = error?.message || '';
    let parsedMessage = 'Terjadi kesalahan aplikasi yang tidak terduga.';
    let isPermissionError = false;

    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.error) {
        if (String(parsed.error).toLowerCase().includes('permission')) {
          isPermissionError = true;
          parsedMessage = 'Akses ke data ditolak oleh aturan keamanan Firestore. Pastikan Anda masuk dengan akun Google terverifikasi.';
        } else {
          parsedMessage = parsed.error;
        }
      }
    } catch (_) {
      if (raw.toLowerCase().includes('permission')) {
        isPermissionError = true;
        parsedMessage = 'Akses ke data ditolak oleh aturan keamanan Firestore.';
      } else if (raw) {
        parsedMessage = raw;
      }
    }

    return {
      hasError: true,
      errorMessage: parsedMessage,
      isPermissionError,
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Application ErrorBoundary caught error:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (_) {
      // ignore
    }
    window.location.href = '/login';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-6 text-center">
            <div className="w-12 h-12 rounded-full bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">
              {this.state.isPermissionError ? 'Akses Terbatas' : 'Terjadi Gangguan Sistem'}
            </h1>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              {this.state.errorMessage}
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={this.handleReload}
                className="h-10 px-4 rounded-lg text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 inline-flex items-center gap-2 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Muat Ulang</span>
              </button>
              <button
                type="button"
                onClick={this.handleSignOut}
                className="h-10 px-4 rounded-lg text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 inline-flex items-center gap-2 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
