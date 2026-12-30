import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Please provide your full name'], trim: true },
    email: {
      type: String, required: [true, 'Please provide an email'],
      unique: true, lowercase: true, trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String, required: [true, 'Please provide a password'],
      minlength: [6, 'Password must be at least 6 characters long'],
      select: false,
    },
    role: {
      type: String,
      enum: ['visitor', 'employee', 'security', 'admin'],
      default: 'visitor',
    },

    // Public registrations start unverified
    emailVerified: { type: Boolean, default: false },

    // Admin can deactivate a user (checked in protect middleware)
    isActive: { type: Boolean, default: true },

    // Password reset OTP — inline on user doc (separate from login OTPs)
    passwordResetCodeHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },

    // Per-email login throttle
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, default: null, select: false },
    lastFailedLogin: { type: Date, default: null, select: false },
    // Exponential backoff: track how many times we've locked this account
    lockoutCount: { type: Number, default: 0, select: false },

    // Per-device refresh sessions
    refreshTokens: {
      type: [
        {
          tokenHash: { type: String, required: true },
          expiresAt: { type: Date, required: true },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      select: false,
      default: [],
    },
  },
  { timestamps: true }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

export default mongoose.model('User', userSchema);