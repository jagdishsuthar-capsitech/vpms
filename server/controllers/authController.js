import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Otp from "../models/Otp.js";
import {
  generateAccessToken,
  generateRefreshToken,
} from "../utils/generateToken.js";
import {
  sendOtpEmail,
  sendPasswordResetEmail,
} from "../services/emailService.js";

const COOKIE_NAME = "refreshToken";
const COOKIE_PATH = "/api/auth";
const MAX_SESSIONS = 10;
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCK_MINUTES = 15;
const LOCKOUT_CAP_MINUTES = 120;
const PASSWORD_RESET_MIN = 10;
const PASSWORD_RESET_MAX_ATTEMPTS = 3;
const PASSWORD_RESET_LOCK_MINUTES = 30;

const DUMMY_HASH =
  "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");
const hashStr = (s) =>
  crypto.createHash("sha256").update(String(s)).digest("hex");

const parseDuration = (str, fallbackMs) => {
  const m = String(str).match(/^(\d+)([smhd])$/);
  if (!m) return fallbackMs;
  const unit = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[m[2]];
  return Number(m[1]) * unit;
};

const refreshTtlMs = () =>
  parseDuration(process.env.JWT_REFRESH_EXPIRES_IN || "7d", 7 * 86_400_000);
const refreshExpiresAt = () => new Date(Date.now() + refreshTtlMs());

const setRefreshCookie = (res, token) => {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    maxAge: refreshTtlMs(),
    path: COOKIE_PATH,
  });
};
const clearRefreshCookie = (res) =>
  res.clearCookie(COOKIE_NAME, { path: COOKIE_PATH });

const issueTokens = async (user, req, res) => {
  const accessToken = generateAccessToken(user._id);
  const refreshToken = generateRefreshToken(user._id);

  await User.updateOne({ _id: user._id }, [
    {
      $set: {
        refreshTokens: {
          $slice: [
            {
              $concatArrays: [
                {
                  $filter: {
                    input: { $ifNull: ["$refreshTokens", []] },
                    as: "t",
                    cond: { $gt: ["$$t.expiresAt", "$$NOW"] },
                  },
                },
                [
                  {
                    tokenHash: hashToken(refreshToken),
                    expiresAt: refreshExpiresAt(),
                    createdAt: new Date(),
                  },
                ],
              ],
            },
            -MAX_SESSIONS,
          ],
        },
      },
    },
  ]);

  setRefreshCookie(res, refreshToken);
  return accessToken;
};

const publicUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
});

/* ─────────────── REGISTER (public → visitor role only) ─────────────── */
export const register = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ message: "name, email and password are required" });
    }
    const normalized = email.toLowerCase();
    if (await User.findOne({ email: normalized })) {
      return res.status(400).json({ message: "Email already registered" });
    }

    const user = await User.create({
      name,
      email: normalized,
      password,
      role: "visitor",
      emailVerified: false,
    });

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(
      Date.now() + (Number(process.env.OTP_EXPIRES_MIN) || 10) * 60 * 1000,
    );
    await Otp.findOneAndUpdate(
      { email: normalized },
      {
        code,
        purpose: "email-verify",
        expiresAt,
        verified: false,
        attempts: 0,
        blockedUntil: null,
      },
      { upsert: true, new: true },
    );
    try {
      await sendOtpEmail(normalized, code);
    } catch (e) {
      console.error("OTP email failed:", e.message);
    }

    res.status(201).json({
      user: publicUser(user),
      needsVerification: true,
      message:
        "Registration successful. Check your email for the verification code.",
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

/* ─────────────── VERIFY EMAIL ─────────────── */
export const verifyEmail = async (req, res) => {
  try {
    const { email, code } = req.body;
    if (!email || !code)
      return res.status(400).json({ message: "email and code are required" });
    const normalized = email.toLowerCase();

    const user = await User.findOne({ email: normalized });
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.emailVerified) {
      return res
        .status(400)
        .json({ message: "Email already verified. Please log in." });
    }

    const otp = await Otp.findOne({ email: normalized });
    if (!otp)
      return res
        .status(400)
        .json({ message: "OTP not found. Request a new one." });

    if (otp.blockedUntil && otp.blockedUntil > new Date()) {
      const remaining = Math.ceil((otp.blockedUntil - new Date()) / 60000);
      return res
        .status(429)
        .json({ message: `Blocked. Try again in ${remaining} minute(s).` });
    }

    if (otp.code !== String(code) || otp.expiresAt < new Date()) {
      otp.attempts += 1;
      if (otp.attempts >= 3) {
        otp.blockedUntil = new Date(Date.now() + 30 * 60 * 1000);
        otp.attempts = 0;
        otp.expiresAt = new Date(otp.blockedUntil.getTime() + 60 * 1000);
        await otp.save();
        return res
          .status(429)
          .json({
            message: "Too many wrong attempts. Blocked for 30 minutes.",
          });
      }
      await otp.save();
      return res
        .status(400)
        .json({ message: `Invalid code. ${3 - otp.attempts} attempts left.` });
    }

    await Otp.deleteOne({ _id: otp._id });
    user.emailVerified = true;
    await user.save();

    const token = await issueTokens(user, req, res);
    res.json({
      user: publicUser(user),
      token,
      message: "Email verified. You are logged in.",
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

/* ─────────────── LOGIN ─────────────── */
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res
        .status(400)
        .json({ message: "email and password are required" });
    }
    const normalizedEmail = email.toLowerCase();

    const user = await User.findOne({ email: normalizedEmail }).select(
      "+password +failedLoginAttempts +lockUntil +lastFailedLogin +lockoutCount",
    );

    // Per-email lock check FIRST
    if (user?.lockUntil && user.lockUntil > new Date()) {
      const remainingMin = Math.ceil((user.lockUntil - new Date()) / 60000);
      return res.status(429).json({
        success: false,
        message: `Account locked. Try again in ${remainingMin} minute(s).`,
        lockUntil: user.lockUntil,
      });
    }

    // Timing-attack protection
    let passwordMatch = false;
    if (user) passwordMatch = await user.comparePassword(password);
    else await bcrypt.compare(password, DUMMY_HASH);

    if (!user || !passwordMatch) {
      if (user) {
        user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
        user.lastFailedLogin = new Date();

        if (user.failedLoginAttempts >= MAX_LOGIN_ATTEMPTS) {
          const count = (user.lockoutCount || 0) + 1;
          const lockMin = Math.min(
            LOGIN_LOCK_MINUTES * Math.pow(2, count - 1),
            LOCKOUT_CAP_MINUTES,
          );
          user.lockUntil = new Date(Date.now() + lockMin * 60 * 1000);
          user.failedLoginAttempts = 0;
          user.lockoutCount = count;
          await user.save();
          return res.status(429).json({
            success: false,
            message: `Too many failed attempts. Account locked for ${lockMin} minutes.`,
            lockUntil: user.lockUntil,
          });
        }
        await user.save();
        const left = MAX_LOGIN_ATTEMPTS - user.failedLoginAttempts;
        return res
          .status(401)
          .json({ message: `Invalid credentials. ${left} attempt(s) left.` });
      }
      return res.status(401).json({ message: "Invalid credentials." });
    }

    // ★ Fix #2 — unverified email returns 200 with flag (NOT 403),
    // so it does NOT consume the per-IP authLimiter quota.
    // Client checks `needsVerification` and routes to the verify-email screen.
    if (!user.emailVerified) {
      return res.status(200).json({
        needsVerification: true,
        email: user.email,
        message: "Please verify your email first.",
      });
    }

    // Reset counters on success
    if (user.failedLoginAttempts || user.lockUntil || user.lockoutCount) {
      user.failedLoginAttempts = 0;
      user.lockUntil = null;
      user.lockoutCount = 0;
      await user.save();
    }

    const token = await issueTokens(user, req, res);
    res.json({ user: publicUser(user), token });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

/* ─────────────── REFRESH ─────────────── */
export const refresh = async (req, res) => {
  try {
    const incoming = req.cookies?.[COOKIE_NAME];
    if (!incoming) return res.status(401).json({ message: "No refresh token" });

    let decoded;
    try {
      decoded = jwt.verify(incoming, process.env.JWT_REFRESH_SECRET);
    } catch {
      clearRefreshCookie(res);
      return res
        .status(401)
        .json({ message: "Invalid or expired refresh token" });
    }
    if (decoded.type !== "refresh") {
      clearRefreshCookie(res);
      return res.status(401).json({ message: "Invalid token type" });
    }

    const user = await User.findById(decoded.id).select("+refreshTokens");
    if (!user || user.isActive === false) {
      clearRefreshCookie(res);
      return res.status(401).json({ message: "User not found or inactive" });
    }

    const hash = hashToken(incoming);
    const stored = (user.refreshTokens || []).find((t) => t.tokenHash === hash);

    if (!stored) {
      clearRefreshCookie(res);
      return res.status(401).json({ message: "Refresh token not recognized" });
    }
    if (stored.expiresAt < new Date()) {
      await User.updateOne(
        { _id: user._id },
        { $pull: { refreshTokens: { tokenHash: hash } } },
      );
      clearRefreshCookie(res);
      return res.status(401).json({ message: "Refresh token expired" });
    }

    const result = await User.findOneAndUpdate(
      { _id: user._id, "refreshTokens.tokenHash": hash },
      { $pull: { refreshTokens: { tokenHash: hash } } },
      { new: true },
    );
    if (!result) {
      clearRefreshCookie(res);
      return res.status(401).json({ message: "Refresh token already used" });
    }

    const token = await issueTokens(user, req, res);
    res.json({ user: publicUser(user), token });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

/* ─────────────── LOGOUT ─────────────── */
export const logout = async (req, res) => {
  try {
    const incoming = req.cookies?.[COOKIE_NAME];
    if (incoming) {
      const decoded = jwt.decode(incoming);
      const hash = hashToken(incoming);
      if (decoded?.id) {
        await User.updateOne(
          { _id: decoded.id },
          { $pull: { refreshTokens: { tokenHash: hash } } },
        );
      }
    }
    clearRefreshCookie(res);
    res.json({ message: "Logged out" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const logoutAll = async (req, res) => {
  try {
    await User.updateOne(
      { _id: req.user._id },
      { $set: { refreshTokens: [] } },
    );
    clearRefreshCookie(res);
    res.json({ message: "Logged out from all devices" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

/* ─────────────── FORGOT PASSWORD (with per-email throttle) ─────────────── */
export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Email is required" });
    const normalized = email.toLowerCase();

    const user = await User.findOne({ email: normalized }).select(
      "+passwordResetAttempts +passwordResetBlockedUntil",
    );

    // ★ Fix #3 — non-existent email returns generic 200 (no enumeration)
    if (!user) {
      return res.json({
        message: "If the email exists, a reset code has been sent.",
      });
    }

    // Per-email lock check — prevents attacker rotating IPs from spamming one victim
    if (
      user.passwordResetBlockedUntil &&
      user.passwordResetBlockedUntil > new Date()
    ) {
      const remaining = Math.ceil(
        (user.passwordResetBlockedUntil - new Date()) / 60000,
      );
      return res.status(429).json({
        message: `Too many reset requests. Try again in ${remaining} minute(s).`,
      });
    }

    // Increment counter; lock on threshold
    user.passwordResetAttempts = (user.passwordResetAttempts || 0) + 1;

    if (user.passwordResetAttempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
      user.passwordResetBlockedUntil = new Date(
        Date.now() + PASSWORD_RESET_LOCK_MINUTES * 60 * 1000,
      );
      user.passwordResetAttempts = 0;
      await user.save();
      return res.status(429).json({
        message: `Too many reset requests. Blocked for ${PASSWORD_RESET_LOCK_MINUTES} minutes.`,
      });
    }

    // Generate + send code
    const code = String(crypto.randomInt(100000, 1000000));
    user.passwordResetCodeHash = hashStr(code);
    user.passwordResetExpires = new Date(
      Date.now() + PASSWORD_RESET_MIN * 60 * 1000,
    );
    await user.save();

    try {
      await sendPasswordResetEmail(normalized, code);
    } catch (e) {
      console.error("Reset email failed:", e.message);
    }

    res.json({ message: "If the email exists, a reset code has been sent." });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

/* ─────────────── RESET PASSWORD ─────────────── */
export const resetPassword = async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;
    if (!email || !code || !newPassword) {
      return res
        .status(400)
        .json({ message: "email, code and newPassword are required" });
    }
    if (String(newPassword).length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select(
      "+passwordResetCodeHash +passwordResetExpires +passwordResetAttempts +passwordResetBlockedUntil",
    );
    if (!user)
      return res.status(400).json({ message: "Invalid email or code" });

    if (!user.passwordResetCodeHash || !user.passwordResetExpires) {
      return res
        .status(400)
        .json({ message: "No reset request found. Request a new one." });
    }
    if (user.passwordResetExpires < new Date()) {
      return res.status(400).json({ message: "Reset code expired" });
    }
    if (
      user.passwordResetBlockedUntil &&
      user.passwordResetBlockedUntil > new Date()
    ) {
      const remaining = Math.ceil(
        (user.passwordResetBlockedUntil - new Date()) / 60000,
      );
      return res.status(429).json({
        message: `Too many wrong reset attempts. Try again in ${remaining} minute(s).`,
      });
    }
    if (user.passwordResetCodeHash !== hashStr(code)) {
      user.passwordResetAttempts = (user.passwordResetAttempts || 0) + 1;
      if (user.passwordResetAttempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
        user.passwordResetBlockedUntil = new Date(
          Date.now() + PASSWORD_RESET_LOCK_MINUTES * 60 * 1000,
        );
        user.passwordResetAttempts = 0;
        await user.save();
        return res.status(429).json({
          message: `Too many wrong reset attempts. Blocked for ${PASSWORD_RESET_LOCK_MINUTES} minutes.`,
        });
      }
      await user.save();
      return res.status(400).json({
        message: `Invalid code. ${PASSWORD_RESET_MAX_ATTEMPTS - user.passwordResetAttempts} attempt(s) left.`,
      });
    }

    user.password = newPassword;
    user.passwordResetCodeHash = undefined;
    user.passwordResetExpires = undefined;
    user.passwordResetAttempts = 0;
    user.passwordResetBlockedUntil = null;
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lockoutCount = 0;
    user.refreshTokens = [];
    await user.save();

    clearRefreshCookie(res);
    res.json({ message: "Password reset successful. Please log in." });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

/* ─────────────── CHANGE PASSWORD ─────────────── */
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res
        .status(400)
        .json({ message: "currentPassword and newPassword are required" });
    }
    if (String(newPassword).length < 6) {
      return res
        .status(400)
        .json({ message: "New password must be at least 6 characters" });
    }

    const user = await User.findById(req.user._id).select("+password");
    const match = await user.comparePassword(currentPassword);
    if (!match)
      return res.status(401).json({ message: "Current password is incorrect" });

    user.password = newPassword;
    user.refreshTokens = [];
    // ★ Fix #5 — clear any pending password reset state so the old reset code
    // cannot be used after a successful password change.
    user.passwordResetCodeHash = undefined;
    user.passwordResetExpires = undefined;
    user.passwordResetAttempts = 0;
    user.passwordResetBlockedUntil = null;
    await user.save();

    clearRefreshCookie(res);
    res.json({ message: "Password changed. Please log in again." });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const me = (req, res) => res.json({ user: publicUser(req.user) });

export const hosts = async (_req, res) => {
  try {
    const employees = await User.find({
      role: "employee",
      isActive: true,
    }).select("name");
    res.json({ hosts: employees });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
