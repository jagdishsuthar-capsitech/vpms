import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema(
  {
    visitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Visitor', required: true },
    host: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    purpose: { type: String, required: true },
    location: { type: String },
    appointmentType: {
      type: String,
      enum: ['interview', 'presentation', 'meeting', 'vendor', 'delivery', 'maintenance', 'other'],
      default: 'meeting',
    },

    // Slot timing
    scheduledAt: { type: Date, required: true },
    slotDurationMin: { type: Number, default: 15, min: 5, max: 480 },
    bufferMin: { type: Number, default: 5, min: 0, max: 60 },
    slotEnd: { type: Date },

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
    revertRequirements: [
      {
        field: { type: String, enum: ['name', 'phone', 'employment', 'idProof', 'document', 'purpose', 'scheduledAt', 'location'] },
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

// Auto-compute slotEnd before saving
appointmentSchema.pre('save', function () {
  if (this.scheduledAt && this.slotDurationMin) {
    this.slotEnd = new Date(this.scheduledAt.getTime() + this.slotDurationMin * 60000);
  }
});

// Fast conflict query
appointmentSchema.index({ host: 1, scheduledAt: 1 });
appointmentSchema.index({ host: 1, slotEnd: 1 });

export default mongoose.model('Appointment', appointmentSchema);