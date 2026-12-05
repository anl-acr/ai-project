import React from 'react';
import { reportFrontendError } from '../utils/errorReporter';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    console.error("ErrorBoundary caught an error", error, errorInfo);
    reportFrontendError({
      errorType: error?.name || 'ReactRenderError',
      message: error?.message || String(error || 'React component crash'),
      stackTrace: [error?.stack || '', errorInfo?.componentStack || ''].filter(Boolean).join('\n\n--- Component Stack ---\n'),
      severity: 'critical',
      context: { boundary: 'RootErrorBoundary' },
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-6 font-sans">
          <div className="max-w-xl w-full rounded-2xl border border-rose-500/30 bg-slate-900/95 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-rose-400">Uygulama Çalışma Zamanı Hatası</h2>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors"
              >
                Sayfayı Yenile
              </button>
            </div>
            <p className="text-sm text-slate-300">
              {this.state.error && this.state.error.toString()}
            </p>
            <p className="text-xs text-slate-400">
              Bu hata otomatik olarak Merkezi Hata Yönetim Merkezi&apos;ne kaydedildi.
            </p>
            {this.state.errorInfo?.componentStack && (
              <pre className="max-h-56 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] text-rose-200/80 border border-slate-800 whitespace-pre-wrap">
                {this.state.errorInfo.componentStack}
              </pre>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
