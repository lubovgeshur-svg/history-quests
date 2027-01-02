import { supabase } from './supabase';

export const PIN_ERROR_MESSAGES = {
  INVALID_PIN: 'Невірний код доступу',
  TOO_MANY_ATTEMPTS: 'Забагато спроб. Спробуйте за 10 хвилин',
  PIN_NOT_CONFIGURED: 'Код учителя не налаштовано на сервері',
};

/**
 * Перевіряє код учителя виключно через серверну Vercel-функцію /api/verify-teacher-pin.
 * @param {string} pin
 * @returns {Promise<{ ok: true } | { ok: false, errorCode: string, message: string }>}
 */
export async function verifyTeacherPin(pin) {
  const cleanPin = String(pin ?? '').trim();
  if (!cleanPin) {
    return {
      ok: false,
      errorCode: 'INVALID_PIN',
      message: PIN_ERROR_MESSAGES.INVALID_PIN,
    };
  }

  try {
    const res = await fetch('/api/verify-teacher-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: cleanPin }),
    });

    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    if (res.ok && data?.ok === true) {
      return { ok: true };
    }

    let errorCode = typeof data?.error === 'string' ? data.error : '';
    if (!PIN_ERROR_MESSAGES[errorCode]) {
      if (res.status === 429) errorCode = 'TOO_MANY_ATTEMPTS';
      else if (res.status === 503) errorCode = 'PIN_NOT_CONFIGURED';
      else errorCode = 'INVALID_PIN';
    }

    return {
      ok: false,
      errorCode,
      message: PIN_ERROR_MESSAGES[errorCode],
    };
  } catch {
    return {
      ok: false,
      errorCode: 'NETWORK_ERROR',
      message: 'Не вдалося перевірити код. Перевірте з’єднання з інтернетом',
    };
  }
}

/**
 * Перевіряє, чи поточний користувач уже має валідну авторизовану сесію вчителя в Supabase Auth.
 * @returns {Promise<boolean>}
 */
export async function hasAuthenticatedTeacherSession() {
  try {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr || !sessionData?.session?.user?.id) return false;

    const { data: profileData, error: profileErr } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', sessionData.session.user.id)
      .maybeSingle();

    if (profileErr) return false;
    return profileData?.role === 'teacher';
  } catch {
    return false;
  }
}
