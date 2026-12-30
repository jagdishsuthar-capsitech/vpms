import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";

import Appointment from "../models/Appointment.js";
import Visitor from "../models/Visitor.js";
import Pass from "../models/Pass.js";
import User from "../models/User.js";
import { sendAppointmentEmail } from "../services/emailService.js";
import { withHostLock } from "../utils/hostLock.js";
import { parseDate } from "../utils/parseDate.js";
import { escapeRegex } from "../utils/escapeRegex.js";

const ALLOWED_REVERT_FIELDS = [
  "name",
  "phone",
  "employment",
  "idProof",
  "document",
  "purpose",
  "scheduledAt",
  "location",
];

// Check if new slot [start, end+buffer) overlaps existing pending/approved for same host
async function findConflict(
  hostId,
  scheduledAt,
  slotDurationMin,
  bufferMin = 5,
  excludeId = null,
) {
  const start = new Date(scheduledAt);
  const end = new Date(start.getTime() + slotDurationMin * 60000);
  const buf = bufferMin * 60000;

  const query = {
    host: hostId,
    status: { $in: ["pending", "approved"] },
    $or: [
      {
        // Docs with slotEnd computed
        slotEnd: { $exists: true },
        $and: [
          { scheduledAt: { $lt: new Date(end.getTime() + buf) } },
          { slotEnd: { $gt: new Date(start.getTime() - buf) } },
        ],
      },
      {
        // Legacy docs without slotEnd — approximate by scheduledAt
        slotEnd: { $exists: false },
        scheduledAt: {
          $gte: new Date(start.getTime() - buf),
          $lte: new Date(end.getTime() + buf),
        },
      },
    ],
  };
  if (excludeId) query._id = { $ne: excludeId };
  return Appointment.findOne(query);
}

function validateRequirements(appt, body, files) {
  const errors = [];
  for (const req of appt.revertRequirements || []) {
    switch (req.field) {
      case "name":
        if (!body.fullName)
          errors.push(
            `Name update required — ${req.message || "provide new full name"}`,
          );
        break;
      case "phone":
        if (!body.phone)
          errors.push(
            `Phone update required — ${req.message || "provide new phone"}`,
          );
        break;
      case "employment":
        if (!body.employmentInfo)
          errors.push(
            `Employment info update required — ${req.message || "provide fresher/student/last company"}`,
          );
        break;
      case "idProof":
        if (!body.idProofType && !body.idProofNumber)
          errors.push(
            `ID proof update required — ${req.message || "provide new ID"}`,
          );
        break;
      case "document":
        if (!files?.idProofDocument?.[0])
          errors.push(
            `Document upload required — ${req.message || "upload new document"}`,
          );
        break;
      case "purpose":
        if (!body.purpose)
          errors.push(
            `Purpose update required — ${req.message || "provide purpose"}`,
          );
        break;
      case "scheduledAt":
        if (!body.scheduledAt)
          errors.push(
            `Scheduled time update required — ${req.message || "provide new time"}`,
          );
        break;
      case "location":
        if (!body.location)
          errors.push(
            `Location update required — ${req.message || "provide location"}`,
          );
        break;
    }
  }
  return errors;
}

async function revokeActivePasses(appointmentId) {
  await Pass.updateMany(
    { appointment: appointmentId, status: "active" },
    { $set: { status: "revoked" } },
  );
}

// PUBLIC pre-register
export const preRegister = async (req, res) => {
  try {
    const verifiedEmail = req.verifiedEmail;
    if (!verifiedEmail)
      return res.status(401).json({ message: "Verification required" });

    const body = { ...req.body };
    const email = (body.email || "").toLowerCase();
    if (email !== verifiedEmail) {
      return res
        .status(400)
        .json({ message: "Email must match the verified email" });
    }

    if (body.idProofType === "other") {
      if (!body.idProofOther) {
        return res
          .status(400)
          .json({
            message:
              'idProofOther (which document) is required when idProofType is "other"',
          });
      }
      if (!req.files?.idProofDocument?.[0]) {
        return res
          .status(400)
          .json({
            message:
              'idProofDocument upload is required when idProofType is "other"',
          });
      }
    }

    const host = await User.findOne({
      _id: body.host,
      role: "employee",
      isActive: true,
    });
    if (!host) return res.status(400).json({ message: "Invalid active employee host" });

    const scheduledAt = parseDate(body.scheduledAt);
    if (!scheduledAt)
      return res.status(400).json({ message: "Valid scheduledAt is required" });
    if (scheduledAt <= new Date()) {
      return res
        .status(400)
        .json({ message: "scheduledAt must be in the future" });
    }

    const slotDurationMin = Number(body.slotDurationMin) || 15;
    const bufferMin = Number(body.bufferMin) || 5;

    // Mutex per host — serializes concurrent bookings
    const result = await withHostLock(host._id, async () => {
      const conflict = await findConflict(
        host._id,
        scheduledAt,
        slotDurationMin,
        bufferMin,
      );
      if (conflict) {
        return {
          error: `Slot conflict: host is booked at ${conflict.scheduledAt.toISOString()}`,
        };
      }

      const visitorData = {
        fullName: body.fullName,
        email,
        phone: body.phone,
        employmentInfo: body.employmentInfo,
        idProofType: body.idProofType,
        idProofNumber: body.idProofNumber,
        idProofOther: body.idProofOther,
        emailVerified: true,
      };
      if (req.files?.photo?.[0])
        visitorData.photoUrl = `/uploads/visitors/${req.files.photo[0].filename}`;
      if (req.files?.idProofDocument?.[0])
        visitorData.idProofDocumentUrl = `/uploads/visitors/${req.files.idProofDocument[0].filename}`;

      let visitor = await Visitor.findOne({ email });
      if (visitor) {
        Object.assign(visitor, visitorData);
        await visitor.save();
      } else visitor = await Visitor.create(visitorData);

      const appointment = await Appointment.create({
        visitor: visitor._id,
        host: host._id,
        purpose: body.purpose,
        location: body.location,
        appointmentType: body.appointmentType || "meeting",
        scheduledAt,
        slotDurationMin,
        bufferMin,
        status: "pending",
        notes: body.notes,
      });

      return { appointment, visitor };
    });

    if (result.error) return res.status(409).json({ message: result.error });
    res.status(201).json(result);
  } catch (err) {
    res.status(err.status || 400).json({ message: err.message });
  }
};

// EMPLOYEE/ADMIN create
export const createAppointment = async (req, res) => {
  try {
    const {
      visitor: visitorId,
      host: hostId,
      purpose,
      location,
      scheduledAt,
      notes,
    } = req.body;
    if (!visitorId || !hostId) {
      return res.status(400).json({ message: "visitor and host are required" });
    }

    const visitor = await Visitor.findById(visitorId);
    if (!visitor) return res.status(400).json({ message: "Visitor not found" });
    const host = await User.findOne({
      _id: hostId,
      role: "employee",
      isActive: true,
    });
    if (!host) return res.status(400).json({ message: "Active employee host not found" });

    const scheduled = parseDate(scheduledAt);
    if (!scheduled)
      return res.status(400).json({ message: "Valid scheduledAt is required" });
    if (scheduled <= new Date()) {
      return res
        .status(400)
        .json({ message: "scheduledAt must be in the future" });
    }

    const slotDurationMin = Number(req.body.slotDurationMin) || 15;
    const bufferMin = Number(req.body.bufferMin) || 5;

    const result = await withHostLock(host._id, async () => {
      const conflict = await findConflict(
        host._id,
        scheduled,
        slotDurationMin,
        bufferMin,
      );
      if (conflict) {
        return {
          error: `Slot conflict: host is booked at ${conflict.scheduledAt.toISOString()}`,
        };
      }

      const appointment = await Appointment.create({
        visitor: visitor._id,
        host: host._id,
        purpose,
        location,
        appointmentType: req.body.appointmentType || "meeting",
        scheduledAt: scheduled,
        slotDurationMin,
        bufferMin,
        status: "approved",
        notes,
        approvedBy: req.user._id,
        approvedAt: new Date(),
      });
      return { appointment };
    });

    if (result.error) return res.status(409).json({ message: result.error });
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// LIST / GET
export const listAppointments = async (req, res) => {
  try {
    const filter = {};

    // ★ Visitors see only their own appointments (by email)
    if (req.user.role === "visitor") {
      const visitor = await Visitor.findOne({
        email: req.user.email.toLowerCase(),
      });
      if (!visitor) {
        return res.json({
          appointments: [],
          pagination: { page: 1, limit: 20, total: 0, pages: 0 },
        });
      }
      filter.visitor = visitor._id;
    }

    if (req.query.status) filter.status = req.query.status;
    if (req.query.host) filter.host = req.query.host;

    if (req.query.date) {
      const d = parseDate(req.query.date);
      if (!d) return res.status(400).json({ message: "Invalid date" });
      const start = new Date(d);
      start.setHours(0, 0, 0, 0);
      const end = new Date(d);
      end.setHours(23, 59, 59, 999);
      filter.scheduledAt = { $gte: start, $lte: end };
    }

    if (req.query.q) {
      const q = escapeRegex(req.query.q);
      filter.$or = [
        { purpose: { $regex: q, $options: "i" } },
        { location: { $regex: q, $options: "i" } },
      ];
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const [appointments, total] = await Promise.all([
      Appointment.find(filter)
        .populate("visitor", "fullName email phone employmentInfo")
        .populate("host", "name")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Appointment.countDocuments(filter),
    ]);

    res.json({
      appointments,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const getAppointment = async (req, res) => {
  try {
    const appointment = await Appointment.findById(req.params.id)
      .populate("visitor")
      .populate("host", "name");
    if (!appointment)
      return res.status(404).json({ message: "Appointment not found" });

    // Visitor can only see their own
    if (
      req.user.role === "visitor" &&
      appointment.visitor.email !== req.user.email.toLowerCase()
    ) {
      return res.status(403).json({ message: "Access denied" });
    }
    res.json({ appointment });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// APPROVE
export const approveAppointment = async (req, res) => {
  try {
    const appt = await Appointment.findById(req.params.id)
      .populate("visitor")
      .populate("host");
    if (!appt)
      return res.status(404).json({ message: "Appointment not found" });
    if (!["pending", "reverted"].includes(appt.status)) {
      return res.status(409).json({
        message: "Only pending or reverted appointments can be approved",
      });
    }

    appt.status = "approved";
    appt.approvedBy = req.user._id;
    appt.approvedAt = new Date();
    await appt.save();

    try {
      await sendAppointmentEmail(appt.visitor.email, {
        visitorName: appt.visitor.fullName,
        status: "approved",
        scheduledAt: appt.scheduledAt,
        hostName: appt.host?.name,
      });
    } catch (e) {
      console.error("Email failed:", e.message);
    }

    res.json({ appointment: appt });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// REJECT
export const rejectAppointment = async (req, res) => {
  try {
    const appt = await Appointment.findById(req.params.id)
      .populate("visitor")
      .populate("host");
    if (!appt)
      return res.status(404).json({ message: "Appointment not found" });
    if (["completed", "cancelled", "rejected"].includes(appt.status)) {
      return res.status(409).json({
        message: "This appointment cannot be rejected",
      });
    }

    const note = (req.body.note || "").trim() || "No reason provided";

    appt.status = "rejected";
    appt.rejectionNote = note;
    appt.rejectedBy = req.user._id;
    appt.rejectedAt = new Date();
    await appt.save();

    await revokeActivePasses(appt._id);

    try {
      await sendAppointmentEmail(appt.visitor.email, {
        visitorName: appt.visitor.fullName,
        status: "rejected",
        scheduledAt: appt.scheduledAt,
        hostName: appt.host?.name,
        note,
      });
    } catch (e) {
      console.error("Email failed:", e.message);
    }

    res.json({ appointment: appt });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// REVERT
export const revertAppointment = async (req, res) => {
  try {
    const appt = await Appointment.findById(req.params.id)
      .populate("visitor")
      .populate("host");
    if (!appt)
      return res.status(404).json({ message: "Appointment not found" });
    if (!["pending", "approved"].includes(appt.status)) {
      return res.status(409).json({
        message: "Only pending or approved appointments can be reverted",
      });
    }

    const reason = (req.body.reason || "").trim() || "No reason provided";

    const requirements = Array.isArray(req.body.requirements)
      ? req.body.requirements
          .filter((r) => r && ALLOWED_REVERT_FIELDS.includes(r.field))
          .map((r) => ({ field: r.field, message: (r.message || "").trim() }))
      : [];

    appt.status = "reverted";
    appt.revertReason = reason;
    appt.revertRequirements = requirements;
    appt.revertedBy = req.user._id;
    appt.revertedAt = new Date();
    await appt.save();

    await revokeActivePasses(appt._id);

    const resubmitToken = jwt.sign(
      {
        appointmentId: appt._id.toString(),
        email: appt.visitor.email,
        purpose: "resubmit",
      },
      process.env.JWT_SECRET,
      { expiresIn: "7d" },
    );

    const base = process.env.CLIENT_URL || "http://localhost:5173";
    const resubmitUrl = `${base}/resubmit?token=${resubmitToken}`;

    try {
      await sendAppointmentEmail(appt.visitor.email, {
        visitorName: appt.visitor.fullName,
        status: "reverted",
        scheduledAt: appt.scheduledAt,
        hostName: appt.host?.name,
        revertReason: reason,
        revertRequirements: requirements,
        resubmitUrl,
      });
    } catch (e) {
      console.error("Email failed:", e.message);
    }

    res.json({ appointment: appt, resubmitToken });
  } catch (err) {
    res.status(err.status || 400).json({ message: err.message });
  }
};

// RESUBMIT
export const resubmitAppointment = async (req, res) => {
  try {
    const token = req.headers["x-resubmit-token"];
    if (!token)
      return res.status(401).json({ message: "Resubmit token required" });

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return res
        .status(401)
        .json({ message: "Invalid or expired resubmit token" });
    }

    if (decoded.purpose !== "resubmit") {
      return res.status(401).json({ message: "Invalid token purpose" });
    }
    if (req.params.id !== decoded.appointmentId) {
      return res
        .status(400)
        .json({ message: "Token does not match appointment ID" });
    }

    const appt = await Appointment.findById(decoded.appointmentId);
    if (!appt)
      return res.status(404).json({ message: "Appointment not found" });
    if (appt.status !== "reverted") {
      return res
        .status(400)
        .json({ message: "Only reverted appointments can be resubmitted" });
    }

    const visitor = await Visitor.findById(appt.visitor);
    if (!visitor) return res.status(404).json({ message: "Visitor not found" });

    const body = { ...req.body };
    const errors = validateRequirements(appt, body, req.files || {});
    if (errors.length)
      return res.status(400).json({ message: errors.join("; ") });

    const effectiveTime = body.scheduledAt
      ? parseDate(body.scheduledAt)
      : appt.scheduledAt;
    if (body.scheduledAt && !effectiveTime)
      return res.status(400).json({ message: "Invalid scheduledAt" });
    if (!effectiveTime || effectiveTime <= new Date()) {
      return res
        .status(400)
        .json({ message: "scheduledAt must be in the future" });
    }

    if (body.fullName) visitor.fullName = body.fullName;
    if (body.phone) visitor.phone = body.phone;
    if (body.employmentInfo !== undefined)
      visitor.employmentInfo = body.employmentInfo;
    if (body.idProofType) visitor.idProofType = body.idProofType;
    if (body.idProofNumber) visitor.idProofNumber = body.idProofNumber;
    if (body.idProofOther !== undefined)
      visitor.idProofOther = body.idProofOther;
    if (req.files?.photo?.[0])
      visitor.photoUrl = `/uploads/visitors/${req.files.photo[0].filename}`;
    if (req.files?.idProofDocument?.[0])
      visitor.idProofDocumentUrl = `/uploads/visitors/${req.files.idProofDocument[0].filename}`;

    if (visitor.idProofType === "other") {
      if (!visitor.idProofOther) {
        return res
          .status(400)
          .json({
            message:
              'idProofOther (which document) is required when idProofType is "other"',
          });
      }
      if (!visitor.idProofDocumentUrl) {
        return res
          .status(400)
          .json({
            message:
              'idProofDocument upload is required when idProofType is "other"',
          });
      }
    }
    await withHostLock(appt.host, async () => {
      const conflict = await findConflict(
        appt.host,
        effectiveTime,
        appt.slotDurationMin || 15,
        appt.bufferMin || 5,
        appt._id,
      );
      if (conflict) {
        const error = new Error(
          `Slot conflict: host is booked at ${conflict.scheduledAt.toISOString()}`,
        );
        error.status = 409;
        throw error;
      }

      await visitor.save();
      if (body.purpose) appt.purpose = body.purpose;
      if (body.scheduledAt) appt.scheduledAt = effectiveTime;
      if (body.location !== undefined) appt.location = body.location;
      appt.status = "pending";
      await appt.save();
    });

    try {
      const host = await User.findById(appt.host);
      if (host?.email) {
        await sendAppointmentEmail(host.email, {
          visitorName: visitor.fullName,
          status: "pending",
          scheduledAt: appt.scheduledAt,
          hostName: host.name,
        });
      }
    } catch (e) {
      console.error("Email failed:", e.message);
    }

    res.json({ appointment: appt, visitor });
  } catch (err) {
    res.status(err.status || 400).json({ message: err.message });
  }
};

// RESCHEDULE
export const rescheduleAppointment = async (req, res) => {
  try {
    const { scheduledAt } = req.body;
    if (!scheduledAt)
      return res.status(400).json({ message: "scheduledAt is required" });

    const appt = await Appointment.findById(req.params.id)
      .populate("visitor")
      .populate("host");
    if (!appt)
      return res.status(404).json({ message: "Appointment not found" });

    const newTime = parseDate(scheduledAt);
    if (!newTime)
      return res.status(400).json({ message: "Invalid scheduledAt" });
    if (newTime <= new Date()) {
      return res
        .status(400)
        .json({ message: "scheduledAt must be in the future" });
    }

    // Mutex per host
    const result = await withHostLock(appt.host._id, async () => {
      const conflict = await findConflict(
        appt.host._id,
        newTime,
        appt.slotDurationMin || 15,
        appt.bufferMin || 5,
        appt._id,
      );
      if (conflict) {
        return {
          error: `Slot conflict: host is booked at ${conflict.scheduledAt.toISOString()}`,
        };
      }

      const oldTime = appt.scheduledAt;
      appt.scheduledAt = newTime;
      appt.slotEnd = new Date(
        newTime.getTime() + (appt.slotDurationMin || 15) * 60000,
      );
      appt.rescheduleHistory = appt.rescheduleHistory || [];
      appt.rescheduleHistory.push({
        oldTime,
        newTime,
        changedBy: req.user._id,
        changedAt: new Date(),
      });
      await appt.save();

      const pass = await Pass.findOne({
        appointment: appt._id,
        status: "active",
      });
      let passUpdated = false;
      if (pass) {
        const graceBefore = Number(process.env.PASS_GRACE_BEFORE_MIN) || 15;
        const graceAfter = Number(process.env.PASS_GRACE_AFTER_MIN) || 30;
        pass.validFrom = new Date(newTime.getTime() - graceBefore * 60000);
        pass.validUntil = new Date(appt.slotEnd.getTime() + graceAfter * 60000);
        await pass.save();
        passUpdated = true;
      }
      return {
        appointment: appt,
        passUpdated,
        ...(passUpdated ? { pass } : {}),
      };
    });

    if (result.error) return res.status(409).json({ message: result.error });

    if (result.passUpdated) {
      try {
        const base = process.env.CLIENT_URL || "http://localhost:5173";
        await sendAppointmentEmail(appt.visitor.email, {
          visitorName: appt.visitor.fullName,
          status: "approved",
          scheduledAt: newTime,
          hostName: appt.host?.name,
          passUrl: `${base}/pass/${result.pass.passCode}`,
        });
      } catch (e) {
        console.error("Email failed:", e.message);
      }
    }

    res.json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};
