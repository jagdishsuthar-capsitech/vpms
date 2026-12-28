import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';

import Appointment from '../models/Appointment.js';
import Visitor from '../models/Visitor.js';
import Pass from '../models/Pass.js';
import User from '../models/User.js';
import { sendAppointmentEmail } from '../services/emailService.js';

const ALLOWED_REVERT_FIELDS = [
  'name', 'phone', 'company', 'idProof', 'document', 'purpose', 'scheduledAt', 'location',
];

/* helpers */
function validateRequirements(appt, body, files) {
  const errors = [];
  for (const req of appt.revertRequirements || []) {
    switch (req.field) {
      case 'name':
        if (!body.fullName) errors.push(`Name update required — ${req.message || 'provide new full name'}`);
        break;
      case 'phone':
        if (!body.phone) errors.push(`Phone update required — ${req.message || 'provide new phone'}`);
        break;
      case 'company':
        if (!body.company) errors.push(`Company update required — ${req.message || 'provide company'}`);
        break;
      case 'idProof':
        if (!body.idProofType && !body.idProofNumber) errors.push(`ID proof update required — ${req.message || 'provide new ID'}`);
        break;
      case 'document':
        if (!files?.idProofDocument?.[0]) errors.push(`Document upload required — ${req.message || 'upload new document'}`);
        break;
      case 'purpose':
        if (!body.purpose) errors.push(`Purpose update required — ${req.message || 'provide purpose'}`);
        break;
      case 'scheduledAt':
        if (!body.scheduledAt) errors.push(`Scheduled time update required — ${req.message || 'provide new time'}`);
        break;
      case 'location':
        if (!body.location) errors.push(`Location update required — ${req.message || 'provide location'}`);
        break;
    }
  }
  return errors;
}

/* PUBLIC: pre-register */
export const preRegister = async (req, res) => {
  try {
    const verifiedEmail = req.verifiedEmail;
    if (!verifiedEmail) return res.status(401).json({ message: 'Verification required' });

    const body = { ...req.body };
    const email = (body.email || '').toLowerCase();
    if (email !== verifiedEmail) {
      return res.status(400).json({ message: 'Email must match the verified email' });
    }

    // "other" document validation — text + file both required
    if (body.idProofType === 'other') {
      if (!body.idProofOther) {
        return res
          .status(400)
          .json({ message: 'idProofOther (which document) is required when idProofType is "other"' });
      }
      if (!req.files?.idProofDocument?.[0]) {
        return res
          .status(400)
          .json({ message: 'idProofDocument upload is required when idProofType is "other"' });
      }
    }

    const host = await User.findById(body.host);
    if (!host) return res.status(400).json({ message: 'Invalid host' });

    const visitorData = {
      fullName: body.fullName,
      email,
      phone: body.phone,
      company: body.company,
      idProofType: body.idProofType,
      idProofNumber: body.idProofNumber,
      idProofOther: body.idProofOther,
      emailVerified: true,
    };
    if (req.files?.photo?.[0]) visitorData.photoUrl = `/uploads/visitors/${req.files.photo[0].filename}`;
    if (req.files?.idProofDocument?.[0]) visitorData.idProofDocumentUrl = `/uploads/visitors/${req.files.idProofDocument[0].filename}`;

    let visitor = await Visitor.findOne({ email });
    if (visitor) {
      Object.assign(visitor, visitorData);
      await visitor.save();
    } else {
      visitor = await Visitor.create(visitorData);
    }

    const appointment = await Appointment.create({
      visitor: visitor._id,
      host: host._id,
      purpose: body.purpose,
      location: body.location,
      scheduledAt: new Date(body.scheduledAt),
      status: 'pending',
      notes: body.notes,
    });

    res.status(201).json({ appointment, visitor });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

/* EMPLOYEE/ADMIN: create (auto-approved) */
export const createAppointment = async (req, res) => {
  try {
    const { visitor, host, purpose, location, scheduledAt, notes } = req.body;
    if (!visitor || !host) {
      return res.status(400).json({ message: 'visitor and host are required' });
    }

    const appointment = await Appointment.create({
      visitor,
      host,
      purpose,
      location,
      scheduledAt: new Date(scheduledAt),
      status: 'approved',
      notes,
      qrToken: uuidv4(),
      approvedBy: req.user._id,
      approvedAt: new Date(),
    });

    res.status(201).json({ appointment });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

/* LIST / GET */
export const listAppointments = async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.host) filter.host = req.query.host;

    if (req.query.date) {
      const d = new Date(req.query.date);
      const start = new Date(d); start.setHours(0, 0, 0, 0);
      const end = new Date(d); end.setHours(23, 59, 59, 999);
      filter.scheduledAt = { $gte: start, $lte: end };
    }

    if (req.query.q) {
      filter.$or = [
        { purpose: { $regex: req.query.q, $options: 'i' } },
        { location: { $regex: req.query.q, $options: 'i' } },
      ];
    }

    const appointments = await Appointment.find(filter)
      .populate('visitor', 'fullName email phone company')
      .populate('host', 'name email')
      .sort({ createdAt: -1 });

    res.json({ appointments });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const getAppointment = async (req, res) => {
  try {
    const appointment = await Appointment.findById(req.params.id)
      .populate('visitor')
      .populate('host', 'name email');
    if (!appointment) return res.status(404).json({ message: 'Appointment not found' });
    res.json({ appointment });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

/* APPROVE */
export const approveAppointment = async (req, res) => {
  try {
    const appt = await Appointment.findById(req.params.id)
      .populate('visitor')
      .populate('host');
    if (!appt) return res.status(404).json({ message: 'Appointment not found' });

    appt.status = 'approved';
    appt.qrToken = appt.qrToken || uuidv4();
    appt.approvedBy = req.user._id;
    appt.approvedAt = new Date();
    await appt.save();

    try {
      await sendAppointmentEmail(appt.visitor.email, {
        visitorName: appt.visitor.fullName,
        status: 'approved',
        scheduledAt: appt.scheduledAt,
        hostName: appt.host?.name,
      });
    } catch (e) { console.error('Email failed:', e.message); }

    res.json({ appointment: appt });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

/* REJECT (final, plain note) */
export const rejectAppointment = async (req, res) => {
  try {
    const appt = await Appointment.findById(req.params.id)
      .populate('visitor')
      .populate('host');
    if (!appt) return res.status(404).json({ message: 'Appointment not found' });

    const note = (req.body.note || '').trim() || 'No reason provided';

    appt.status = 'rejected';
    appt.rejectionNote = note;
    appt.rejectedBy = req.user._id;
    appt.rejectedAt = new Date();
    await appt.save();

    try {
      await sendAppointmentEmail(appt.visitor.email, {
        visitorName: appt.visitor.fullName,
        status: 'rejected',
        scheduledAt: appt.scheduledAt,
        hostName: appt.host?.name,
        note,
      });
    } catch (e) { console.error('Email failed:', e.message); }

    res.json({ appointment: appt });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

/* REVERT (resubmit token + requirements) */
export const revertAppointment = async (req, res) => {
  try {
    const appt = await Appointment.findById(req.params.id)
      .populate('visitor')
      .populate('host');
    if (!appt) return res.status(404).json({ message: 'Appointment not found' });

    const reason = (req.body.reason || '').trim() || 'No reason provided';

    // Filter requirements to allowed fields
    const requirements = Array.isArray(req.body.requirements)
      ? req.body.requirements
          .filter((r) => r && ALLOWED_REVERT_FIELDS.includes(r.field))
          .map((r) => ({ field: r.field, message: (r.message || '').trim() }))
      : [];

    appt.status = 'reverted';
    appt.revertReason = reason;
    appt.revertRequirements = requirements;
    appt.revertedBy = req.user._id;
    appt.revertedAt = new Date();
    await appt.save();

    const resubmitToken = jwt.sign(
      {
        appointmentId: appt._id.toString(),
        email: appt.visitor.email,
        purpose: 'resubmit',
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    const base = process.env.CLIENT_URL || 'http://localhost:5173';
    const resubmitUrl = `${base}/resubmit?token=${resubmitToken}`;

    try {
      await sendAppointmentEmail(appt.visitor.email, {
        visitorName: appt.visitor.fullName,
        status: 'reverted',
        scheduledAt: appt.scheduledAt,
        hostName: appt.host?.name,
        revertReason: reason,
        revertRequirements: requirements,
        resubmitUrl,
      });
    } catch (e) { console.error('Email failed:', e.message); }

    res.json({ appointment: appt, resubmitToken });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

/* RESUBMIT (public, x-resubmit-token) */
export const resubmitAppointment = async (req, res) => {
  try {
    const token = req.headers['x-resubmit-token'];
    if (!token) return res.status(401).json({ message: 'Resubmit token required' });

    let decoded;
    try { decoded = jwt.verify(token, process.env.JWT_SECRET); }
    catch { return res.status(401).json({ message: 'Invalid or expired resubmit token' }); }

    if (decoded.purpose !== 'resubmit') {
      return res.status(401).json({ message: 'Invalid token purpose' });
    }

    const appt = await Appointment.findById(decoded.appointmentId);
    if (!appt) return res.status(404).json({ message: 'Appointment not found' });
    if (appt.status !== 'reverted') {
      return res.status(400).json({ message: 'Only reverted appointments can be resubmitted' });
    }

    const visitor = await Visitor.findById(appt.visitor);
    if (!visitor) return res.status(404).json({ message: 'Visitor not found' });

    const body = { ...req.body };

    // Enforce all revert requirements
    const errors = validateRequirements(appt, body, req.files || {});
    if (errors.length) return res.status(400).json({ message: errors.join('; ') });

    // Apply visitor updates
    if (body.fullName) visitor.fullName = body.fullName;
    if (body.phone) visitor.phone = body.phone;
    if (body.company !== undefined) visitor.company = body.company;
    if (body.idProofType) visitor.idProofType = body.idProofType;
    if (body.idProofNumber) visitor.idProofNumber = body.idProofNumber;
    if (body.idProofOther !== undefined) visitor.idProofOther = body.idProofOther;
    if (req.files?.photo?.[0]) visitor.photoUrl = `/uploads/visitors/${req.files.photo[0].filename}`;
    if (req.files?.idProofDocument?.[0]) visitor.idProofDocumentUrl = `/uploads/visitors/${req.files.idProofDocument[0].filename}`;

    // Validate "other" proof after updates
    if (visitor.idProofType === 'other') {
      if (!visitor.idProofOther) {
        return res
          .status(400)
          .json({ message: 'idProofOther (which document) is required when idProofType is "other"' });
      }
      if (!visitor.idProofDocumentUrl) {
        return res
          .status(400)
          .json({ message: 'idProofDocument upload is required when idProofType is "other"' });
      }
    }
    await visitor.save();

    if (body.purpose) appt.purpose = body.purpose;
    if (body.scheduledAt) appt.scheduledAt = new Date(body.scheduledAt);
    if (body.location !== undefined) appt.location = body.location;
    appt.status = 'pending';
    await appt.save();

    // Notify host
    try {
      const host = await User.findById(appt.host);
      if (host?.email) {
        await sendAppointmentEmail(host.email, {
          visitorName: visitor.fullName,
          status: 'pending',
          scheduledAt: appt.scheduledAt,
          hostName: host.name,
        });
      }
    } catch (e) { console.error('Email failed:', e.message); }

    res.json({ appointment: appt, visitor });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

/* RESCHEDULE — sync active pass window */
export const rescheduleAppointment = async (req, res) => {
  try {
    const { scheduledAt } = req.body;
    if (!scheduledAt) return res.status(400).json({ message: 'scheduledAt is required' });

    const appt = await Appointment.findById(req.params.id)
      .populate('visitor')
      .populate('host');
    if (!appt) return res.status(404).json({ message: 'Appointment not found' });

    const oldTime = appt.scheduledAt;
    const newTime = new Date(scheduledAt);
    if (isNaN(newTime.getTime())) {
      return res.status(400).json({ message: 'Invalid scheduledAt' });
    }

    appt.scheduledAt = newTime;
    appt.rescheduleHistory = appt.rescheduleHistory || [];
    appt.rescheduleHistory.push({
      oldTime,
      newTime,
      changedBy: req.user._id,
      changedAt: new Date(),
    });
    await appt.save();

    // Only ACTIVE passes get their window moved — used/revoked/expired are untouched.
    const pass = await Pass.findOne({ appointment: appt._id, status: 'active' });
    let passUpdated = false;

    if (pass) {
      const duration = pass.validUntil.getTime() - pass.validFrom.getTime();
      pass.validFrom = new Date(newTime.getTime() - 30 * 60 * 1000); // 30 min before
      pass.validUntil = new Date(pass.validFrom.getTime() + duration); // preserve original length
      await pass.save();
      passUpdated = true;
    }

    if (passUpdated) {
      try {
        const base = process.env.CLIENT_URL || 'http://localhost:5173';
        await sendAppointmentEmail(appt.visitor.email, {
          visitorName: appt.visitor.fullName,
          status: 'approved',
          scheduledAt: newTime,
          hostName: appt.host?.name,
          passUrl: `${base}/pass/${pass.passCode}`,
        });
      } catch (e) { console.error('Email failed:', e.message); }
    }

    res.json({
      appointment: appt,
      passUpdated,
      ...(passUpdated ? { pass } : {}),
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};