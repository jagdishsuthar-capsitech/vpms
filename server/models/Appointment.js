import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema(
  {
    visitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Visitor', required: true },
    host: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    purpose: { type: String, required: true },
    location: { type: String },
    scheduledAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'reverted', 'completed', 'cancelled'],
      default: 'pending',
    },
    qrToken: { type: String, unique: true, sparse: true },
    notes: { type: String },

    rejectionNote: { type: String },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rejectedAt: { type: Date },

    revertReason: { type: String },
    // Structured requirements: what the visitor must update to resubmit
    revertRequirements: [
      {
        field: {
          type: String,
          enum: ['name', 'phone', 'company', 'idProof', 'document', 'purpose', 'scheduledAt', 'location'],
        },
        message: { type: String },
      },
    ],
    revertedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    revertedAt: { type: Date },

    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },

    rescheduleHistory: [
      {
        oldTime: { type: Date },
        newTime: { type: Date },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        changedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model('Appointment', appointmentSchema);