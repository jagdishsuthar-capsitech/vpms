import mongoose from 'mongoose';

const otpSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, index: true },
    code: { type: String, required: true },
    purpose: { type: String, default: 'email-verify' },
    expiresAt: { type: Date, required: true, index: { expires: 0 } }, // TTL index
    verified: { type: Boolean, default: false },
    attempts: { type: Number, default: 0 }, // wrong-try counter (resets after 3)
    blockedUntil: { type: Date, default: null }, // 30-min block end
  },
  { timestamps: true }
);

export default mongoose.model('Otp', otpSchema);