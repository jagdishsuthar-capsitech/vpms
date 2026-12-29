import { rateLimit } from 'express-rate-limit';

const reject = (message) => (_req, res) =>
  res.status(429).json({ success: false, message });

const base = { standardHeaders: true, legacyHeaders: false };

// General API — 1000 / 15 min / IP (health excluded)
export const apiLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  max: 1000,
  handler: reject('Too many requests. Please try again later.'),
});

// Login / register brute-force protection
export const authLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  max: 10,
  handler: reject('Too many auth attempts. Please try again later.'),
});

// Refresh rotation
export const refreshLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  max: 60,
  handler: reject('Too many refresh requests. Please try again later.'),
});

// OTP send — 3 / 15 min / IP
export const otpSendLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  max: 3,
  handler: reject('Too many OTP requests. Please try again later.'),
});

// OTP verify — 5 / 15 min / IP (per-email 3-try/30-min block on Otp doc)
export const otpVerifyLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  max: 5,
  handler: reject('Too many OTP verification attempts.'),
});