import crypto from 'node:crypto';

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_TRACKED_IPS = 2000;

/** @type {Map<string, number[]>} */
const failedAttemptsByIp = new Map();

function getClientIp(req) {
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0 && typeof forwarded[0] === 'string') {
    return forwarded[0].split(',')[0].trim();
  }
  const realIp = req?.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req?.socket?.remoteAddress || 'unknown';
}

function getRecentFailures(ip, now) {
  const cutoff = now - WINDOW_MS;
  const list = failedAttemptsByIp.get(ip);
  if (!list || list.length === 0) return [];
  const fresh = list.filter((ts) => ts > cutoff);
  if (fresh.length === 0) {
    failedAttemptsByIp.delete(ip);
  } else if (fresh.length !== list.length) {
    failedAttemptsByIp.set(ip, fresh);
  }
  return fresh;
}

function recordFailure(ip, now) {
  const cutoff = now - WINDOW_MS;
  if (failedAttemptsByIp.size > MAX_TRACKED_IPS) {
    for (const [key, timestamps] of failedAttemptsByIp.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) failedAttemptsByIp.delete(key);
      else failedAttemptsByIp.set(key, fresh);
    }
  }
  const recent = getRecentFailures(ip, now);
  recent.push(now);
  failedAttemptsByIp.set(ip, recent);
}

function parseRequestBody(req) {
  const raw = req?.body;
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function timingSafePinMatch(inputPin, expectedPin) {
  const inputBuf = Buffer.from(inputPin, 'utf8');
  const expectedBuf = Buffer.from(expectedPin, 'utf8');
  if (inputBuf.length === 0 || inputBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(inputBuf, expectedBuf);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'METHOD_NOT_ALLOWED' });
  }

  const rawExpected = process.env.TEACHER_PIN;
  const expectedPin = typeof rawExpected === 'string' ? rawExpected.trim() : '';
  if (!expectedPin) {
    return res.status(503).json({ ok: false, error: 'PIN_NOT_CONFIGURED' });
  }

  const ip = getClientIp(req);
  const now = Date.now();
  if (getRecentFailures(ip, now).length >= MAX_FAILED_ATTEMPTS) {
    return res.status(429).json({ ok: false, error: 'TOO_MANY_ATTEMPTS' });
  }

  const body = parseRequestBody(req);
  const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';

  if (timingSafePinMatch(pin, expectedPin)) {
    failedAttemptsByIp.delete(ip);
    return res.status(200).json({ ok: true });
  }

  recordFailure(ip, now);
  return res.status(401).json({ ok: false, error: 'INVALID_PIN' });
}
