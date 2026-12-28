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
    issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.model('Pass', passSchema);