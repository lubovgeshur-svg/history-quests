import { useCallback, useEffect, useRef, useState } from 'react';
import { getHonestyInfo } from '../lib/elevation';

const DEBOUNCE_MS = 1500;
const TOAST_TEXT = 'Залишайся на сторінці, щоб зберегти бонус чесності ×1.2';

/**
 * Хук «Антисписування 2.1»:
 * - відстежує перемикання вкладок (visibilitychange, debounce 1500ms);
 * - при першому поверненні показує спокійний toast;
 * - надає актуальний snapshot без застарілих замикань.
 */
export function useAntiCheat(active, resetKey = 0) {
  const [tabSwitches, setTabSwitches] = useState(0);
  const [toastMessage, setToastMessage] = useState('');

  const tabSwitchesRef = useRef(0);
  const lastHiddenAtRef = useRef(0);
  const pendingReturnToastRef = useRef(false);
  const shownFirstToastRef = useRef(false);
  const toastTimerRef = useRef(null);

  const clearToastTimer = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearToastTimer();
    setToastMessage('');
  }, [clearToastTimer]);

  const reset = useCallback(() => {
    tabSwitchesRef.current = 0;
    lastHiddenAtRef.current = 0;
    pendingReturnToastRef.current = false;
    shownFirstToastRef.current = false;
    setTabSwitches(0);
    clearToastTimer();
    setToastMessage('');
  }, [clearToastTimer]);

  useEffect(() => {
    reset();
  }, [resetKey, reset]);

  useEffect(() => {
    if (!active) return undefined;

    function onVisibilityChange() {
      const now = Date.now();
      if (document.hidden) {
        if (now - lastHiddenAtRef.current >= DEBOUNCE_MS) {
          lastHiddenAtRef.current = now;
          tabSwitchesRef.current += 1;
          setTabSwitches(tabSwitchesRef.current);
          if (!shownFirstToastRef.current) {
            pendingReturnToastRef.current = true;
          }
        }
      } else if (pendingReturnToastRef.current && !shownFirstToastRef.current) {
        shownFirstToastRef.current = true;
        pendingReturnToastRef.current = false;
        setToastMessage(TOAST_TEXT);
        clearToastTimer();
        toastTimerRef.current = setTimeout(() => {
          setToastMessage('');
          toastTimerRef.current = null;
        }, 6000);
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [active, clearToastTimer]);

  useEffect(() => {
    return () => clearToastTimer();
  }, [clearToastTimer]);

  const getSnapshot = useCallback(() => {
    const count = tabSwitchesRef.current;
    const honestyInfo = getHonestyInfo(count);
    return {
      tabSwitches: count,
      honestyInfo,
      multiplier: honestyInfo.multiplier,
    };
  }, []);

  const honestyInfo = getHonestyInfo(tabSwitches);

  return {
    tabSwitches,
    honestyInfo,
    multiplier: honestyInfo.multiplier,
    toastMessage,
    dismissToast,
    getSnapshot,
    reset,
  };
}
