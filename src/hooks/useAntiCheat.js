import { useCallback, useEffect, useRef, useState } from 'react';
import { getHonestyInfo } from '../lib/elevation';

const MIN_AWAY_MS = 1500;

/**
 * Тихий трекер «Антисписування 2.1»:
 * - рахує реальний час проходження (durationSec);
 * - фіксує виходи з вкладки лише якщо учень був відсутній >= 1.5 сек
 *   (відфільтровує випадкові шторки сповіщень на Android);
 * - НЕ блокує учня та НЕ показує агресивних банерів чи погроз.
 */
export function useAntiCheat(active, resetKey = 0) {
  const [tabSwitches, setTabSwitches] = useState(0);

  const tabSwitchesRef = useRef(0);
  const startedAtRef = useRef(Date.now());
  const hiddenSinceRef = useRef(null);

  const reset = useCallback(() => {
    tabSwitchesRef.current = 0;
    startedAtRef.current = Date.now();
    hiddenSinceRef.current = null;
    setTabSwitches(0);
  }, []);

  useEffect(() => {
    reset();
  }, [resetKey, reset]);

  useEffect(() => {
    if (!active) return undefined;

    startedAtRef.current = Date.now();
    hiddenSinceRef.current = null;

    function onVisibilityChange() {
      const now = Date.now();
      if (document.hidden) {
        if (hiddenSinceRef.current === null) {
          hiddenSinceRef.current = now;
        }
      } else if (hiddenSinceRef.current !== null) {
        const awayMs = now - hiddenSinceRef.current;
        hiddenSinceRef.current = null;
        if (awayMs >= MIN_AWAY_MS) {
          tabSwitchesRef.current += 1;
          setTabSwitches(tabSwitchesRef.current);
        }
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [active]);

  const getSnapshot = useCallback(() => {
    const now = Date.now();
    const extraAway = hiddenSinceRef.current !== null && now - hiddenSinceRef.current >= MIN_AWAY_MS ? 1 : 0;
    const count = tabSwitchesRef.current + extraAway;
    const durationSec = Math.max(1, Math.round((now - startedAtRef.current) / 1000));
    const honestyInfo = getHonestyInfo(count);
    return {
      tabSwitches: count,
      durationSec,
      honestyInfo,
      multiplier: honestyInfo.multiplier,
    };
  }, []);

  const dismissToast = useCallback(() => {}, []);
  const honestyInfo = getHonestyInfo(tabSwitches);

  return {
    tabSwitches,
    honestyInfo,
    multiplier: honestyInfo.multiplier,
    toastMessage: '',
    dismissToast,
    getSnapshot,
    reset,
  };
}
