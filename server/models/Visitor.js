import mongoose from 'mongoose';

const visitorSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, index: true },
    phone: { type: String, required: true },

    // "Fresher" | "Student" | last company name worked at
    employmentInfo: { type: String, required: true },

    photoUrl: { type: String },
    idProofType: {
      type: String,
      enum: ['aadhar', 'pan', 'passport', 'driving', 'other'],
      required: true,
    },
    idProofNumber: { type: String, required: true },
    idProofOther: { type: String }, // text: which document
    idProofDocumentUrl: { type: String }, // file: uploaded doc (required when idProofType='other')
    emailVerified: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// pre('validate') with `this.invalidate()`
visitorSchema.pre('validate', function () {
  if (this.idProofType === 'other' && !this.idProofOther) {
    this.invalidate('idProofOther', 'idProofOther is required when idProofType is "other"');
  }
});

export default mongoose.model('Visitor', visitorSchema);