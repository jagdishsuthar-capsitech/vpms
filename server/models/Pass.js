import mongoose from 'mongoose';

const passSchema = new mongoose.Schema(
  {
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true },
    visitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Visitor', required: true },
    passCode: { type: String, required: true, unique: true },
    qrToken: { type: String, required: true, unique: true },
    qrDataUrl: { type: String },
    pdfUrl: { type: String },
    validFrom: { type: Date, required: true },
    validUntil: { type: Date, required: true },
    status: { type: String, enum: ['active', 'used', 'expired', 'revoked'], default: 'active' },
    isCheckedIn: { type: Boolean, default: false },
    issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

passSchema.index({ status: 1, validUntil: 1 });  // fast expire-cron query

export default mongoose.model('Pass', passSchema);