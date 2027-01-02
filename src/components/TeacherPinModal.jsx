import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, Lock, ShieldCheck, X } from 'lucide-react';
import { hasAuthenticatedTeacherSession, verifyTeacherPin } from '../lib/teacherPin';

export default function TeacherPinModal({
  open,
  isTeacherSession = false,
  skipSessionCheck = false,
  onVerified,
  onClose,
  title = 'Доступ учителя',
  description = 'Введіть код доступу вчителя для продовження.',
}) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkingSession, setCheckingSession] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setPin('');
      setError('');
      setBusy(false);
      setCheckingSession(false);
      return undefined;
    }

    if (isTeacherSession) {
      onVerified?.();
      return undefined;
    }

    if (skipSessionCheck) {
      return undefined;
    }

    let cancelled = false;
    setCheckingSession(true);
    hasAuthenticatedTeacherSession()
      .then((ok) => {
        if (cancelled) return;
        if (ok) onVerified?.();
      })
      .finally(() => {
        if (!cancelled) setCheckingSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, isTeacherSession, skipSessionCheck, onVerified]);

  useEffect(() => {
    if (!open || checkingSession) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, checkingSession, busy, onClose]);

  if (!open || isTeacherSession) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (busy || checkingSession) return;
    setError('');
    setBusy(true);
    const result = await verifyTeacherPin(pin);
    setBusy(false);
    if (result.ok) {
      setPin('');
      onVerified?.();
      return;
    }
    setPin('');
    setError(result.message);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  }

  return (
    <div
      className="fixed inset-0 z-[110] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="teacher-pin-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose?.();
      }}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-lg p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck size={18} strokeWidth={1.75} />
            </div>
            <h2
              id="teacher-pin-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-50 truncate"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Закрити"
            className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 flex items-center justify-center transition shrink-0"
          >
            <X size={17} strokeWidth={1.75} />
          </button>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{description}</p>

        {checkingSession ? (
          <div className="py-6 flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <Loader2 size={17} strokeWidth={1.75} className="animate-spin text-emerald-600 dark:text-emerald-400" />
            <span>Перевіряємо сесію вчителя…</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="relative">
              <Lock
                size={16}
                strokeWidth={1.75}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-400"
              />
              <input
                ref={inputRef}
                type="password"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                disabled={busy}
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Код доступу"
                aria-label="Код доступу вчителя"
                className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-sm rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder:text-slate-400 border border-slate-300 dark:border-slate-600 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60 transition"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/60 p-3 text-sm text-rose-700 dark:text-rose-200"
              >
                <AlertCircle size={16} strokeWidth={1.75} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !pin.trim()}
              className="w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition shadow-sm"
            >
              {busy ? (
                <>
                  <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
                  <span>Перевірка…</span>
                </>
              ) : (
                <span>Увійти</span>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
