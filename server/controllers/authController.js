import crypto from "crypto";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import {
  generateAccessToken,
  generateRefreshToken,
} from "../utils/generateToken.js";

const COOKIE_NAME = "refreshToken";
const COOKIE_PATH = "/api/auth";
const MAX_SESSIONS = 10;

const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

// Parse "7d" / "15m" / "1h" / "3600s" into ms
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

// Push new refresh hash — filters expired + caps at MAX_SESSIONS in ONE pipeline update.
// Works even though refreshTokens has select:false (pipeline reads real doc, not projection).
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

// REGISTER
export const register = async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ message: "name, email and password are required" });
    }
    if (await User.findOne({ email: email.toLowerCase() })) {
      return res.status(400).json({ message: "Email already registered" });
    }
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password,
      role,
    });
    const token = await issueTokens(user, req, res);
    res.status(201).json({ user: publicUser(user), token });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// LOGIN
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res
        .status(400)
        .json({ message: "email and password are required" });
    }
    const user = await User.findOne({ email: email.toLowerCase() }).select(
      "+password",
    );
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    const token = await issueTokens(user, req, res);
    res.json({ user: publicUser(user), token });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// REFRESH (HttpOnly cookie)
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

    // refreshTokens has select:false → explicit opt-in
    const user = await User.findById(decoded.id).select("+refreshTokens");
    if (!user) {
      clearRefreshCookie(res);
      return res.status(401).json({ message: "User not found" });
    }

    const hash = hashToken(incoming);
    const stored = (user.refreshTokens || []).find((t) => t.tokenHash === hash);

    // Reuse-detection: token not in user's list → already rotated or stolen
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

    // Atomic pull — only ONE concurrent refresh can consume this token
    const result = await User.findOneAndUpdate(
      { _id: user._id, "refreshTokens.tokenHash": hash },
      { $pull: { refreshTokens: { tokenHash: hash } } },
      { new: true },
    );
    if (!result) {
      clearRefreshCookie(res);
      return res.status(401).json({ message: "Refresh token already used" });
    }

    // Issue fresh pair (issueTokens pushes new hash + sets new cookie)
    const token = await issueTokens(user, req, res);
    res.json({ user: publicUser(user), token });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// LOGOUT (this device)
export const logout = async (req, res) => {
  try {
    const incoming = req.cookies?.[COOKIE_NAME];
    if (incoming) {
      // decode (no verify) just to get user id — forged tokens just no-op the pull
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

// LOGOUT ALL devices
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

export const me = (req, res) => res.json({ user: publicUser(req.user) });

export const hosts = async (_req, res) => {
  try {
    const employees = await User.find({ role: "employee" }).select(
      "name email",
    );
    res.json({ hosts: employees });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
