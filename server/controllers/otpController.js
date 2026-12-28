import jwt from "jsonwebtoken";
import Otp from "../models/Otp.js";
import { sendOtpEmail } from "../services/emailService.js";

const BLOCK_MINUTES = 30;
const MAX_ATTEMPTS = 3;

export const sendOtp = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Email is required" });
    const normalized = email.toLowerCase();

    const existing = await Otp.findOne({ email: normalized });

    // If currently blocked → 429 with remaining minutes
    if (existing?.blockedUntil && existing.blockedUntil > new Date()) {
      const remaining = Math.ceil((existing.blockedUntil - new Date()) / 60000);
      return res
        .status(429)
        .json({ message: `Blocked. Try again in ${remaining} minute(s).` });
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const otpExpiry = new Date(
      Date.now() + (Number(process.env.OTP_EXPIRES_MIN) || 10) * 60 * 1000,
    );

    // Upsert — preserve attempts + blockedUntil across sends (block state survives resend)
    await Otp.findOneAndUpdate(
      { email: normalized },
      {
        code,
        purpose: "email-verify",
        expiresAt: otpExpiry,
        verified: false,
        attempts: existing?.attempts || 0,
        blockedUntil: existing?.blockedUntil || null,
      },
      { upsert: true, new: true },
    );

    await sendOtpEmail(normalized, code);
    res.json({ message: "OTP sent" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const verifyOtp = async (req, res) => {
  try {
    const { email, code } = req.body;
    if (!email || !code)
      return res.status(400).json({ message: "email and code are required" });
    const normalized = email.toLowerCase();

    const otp = await Otp.findOne({ email: normalized });
    if (!otp)
      return res
        .status(400)
        .json({ message: "OTP not found. Request a new one." });

    // Still blocked?
    if (otp.blockedUntil && otp.blockedUntil > new Date()) {
      const remaining = Math.ceil((otp.blockedUntil - new Date()) / 60000);
      return res
        .status(429)
        .json({
          message: `Too many wrong attempts. Blocked for ${remaining} minute(s).`,
        });
    }

    // Wrong code OR expired → count as a failed attempt
    if (otp.code !== String(code) || otp.expiresAt < new Date()) {
      otp.attempts += 1;

      if (otp.attempts >= MAX_ATTEMPTS) {
        otp.blockedUntil = new Date(Date.now() + BLOCK_MINUTES * 60 * 1000);
        otp.attempts = 0;
        // Keep doc alive until block ends (TTL would otherwise delete before block finishes)
        otp.expiresAt = new Date(otp.blockedUntil.getTime() + 60 * 1000);
        await otp.save();
        return res
          .status(429)
          .json({
            message: "Too many wrong attempts. Blocked for 30 minutes.",
          });
      }

      await otp.save();
      const left = MAX_ATTEMPTS - otp.attempts;
      return res
        .status(400)
        .json({ message: `Invalid code. ${left} attempts left.` });
    }

    // Success — clean up OTP doc (fresh state next time)
    await Otp.deleteOne({ _id: otp._id });

    const verificationToken = jwt.sign(
      { email: normalized, purpose: "email-verify" },
      process.env.JWT_SECRET,
      { expiresIn: "30m" },
    );

    res.json({ message: "Email verified", verificationToken });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Middleware: reads x-verification-token header, sets req.verifiedEmail
export const requireVerifiedEmail = (req, res, next) => {
  const token = req.headers["x-verification-token"];
  if (!token)
    return res.status(401).json({ message: "Verification token required" });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.purpose !== "email-verify") {
      return res.status(401).json({ message: "Invalid token purpose" });
    }
    req.verifiedEmail = decoded.email;
    next();
  } catch {
    return res
      .status(401)
      .json({ message: "Invalid or expired verification token" });
  }
};
