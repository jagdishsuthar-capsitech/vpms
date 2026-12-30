import { rateLimit } from "express-rate-limit";

const reject = (message) => (_req, res) =>
  res.status(429).json({ success: false, message });

const base = { standardHeaders: true, legacyHeaders: false };

export const apiLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  max: 1000,
  handler: reject("Too many requests. Please try again later."),
});

export const authLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true, // only failures count
  handler: reject("Too many auth attempts. Please try again later."),
});

export const refreshLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  max: 60,
  handler: reject("Too many refresh requests. Please try again later."),
});

export const otpSendLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  max: 3,
  handler: reject("Too many OTP requests. Please try again later."),
});

export const otpVerifyLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  max: 5,
  handler: reject("Too many OTP verification attempts."),
});
