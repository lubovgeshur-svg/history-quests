import { Component } from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

export default class LiveGameErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Невідома помилка інтерфейсу',
    };
  }

  componentDidCatch(error, info) {
    try {
      console.error('LiveGameErrorBoundary:', error, info);
    } catch {
      // Ігноруємо помилки консолі у WebView
    }
  }

  handleReload = () => {
    try {
      window.location.reload();
    } catch {
      this.setState({ hasError: false, errorMessage: '' });
    }
  };

  handleGoHome = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (typeof this.props.onGoHome === 'function') {
      this.props.onGoHome();
    } else {
      try {
        window.location.assign('/');
      } catch {
        // Ігноруємо
      }
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#F6F8F7] dark:bg-slate-900 text-[#0F172A] dark:text-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm p-6 sm:p-7 space-y-5 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertTriangle size={28} strokeWidth={1.75} />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-[#0F172A] dark:text-slate-50">
              Не вдалося відкрити живу гру
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Сталася несподівана помилка відображення. Спробуй оновити сторінку або повернутися на головну.
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-left">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
              Діагностика
            </div>
            <p className="font-mono text-xs text-rose-700 dark:text-rose-300 break-words">
              {this.state.errorMessage || 'Невідома помилка інтерфейсу'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold transition"
            >
              <RefreshCw size={16} strokeWidth={1.75} />
              <span>Оновити сторінку</span>
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-[#0F172A] dark:text-slate-50 text-sm font-semibold transition"
            >
              <Home size={16} strokeWidth={1.75} />
              <span>На головну</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
