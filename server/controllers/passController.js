import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { v4 as uuidv4 } from "uuid";

import Pass from "../models/Pass.js";
import Appointment from "../models/Appointment.js";
import { makeQr } from "../services/qrService.js";
import { createPassPdf } from "../services/pdfService.js";
import { sendAppointmentEmail } from "../services/emailService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const issuePass = async (req, res) => {
  try {
    const { appointmentId, validHours } = req.body;
    if (!appointmentId)
      return res.status(400).json({ message: "appointmentId is required" });

    const appt = await Appointment.findById(appointmentId)
      .populate("visitor")
      .populate("host");
    if (!appt)
      return res.status(404).json({ message: "Appointment not found" });
    if (appt.status !== "approved") {
      return res
        .status(400)
        .json({
          message: "Appointment must be approved before issuing a pass",
        });
    }

    // ★ Reject pass for past appointments
    if (appt.scheduledAt < new Date()) {
      return res
        .status(400)
        .json({ message: "Cannot issue pass for a past appointment" });
    }

    // ★ Duplicate prevention — only truly-active passes block (validUntil > now)
    const existingActive = await Pass.findOne({
      appointment: appt._id,
      status: "active",
      validUntil: { $gt: new Date() },
    });
    if (existingActive) {
      return res.status(409).json({
        message: `Active pass already exists (${existingActive.passCode}). Revoke it first.`,
      });
    }

    const passCode = uuidv4().slice(0, 8).toUpperCase();
    const qrToken = uuidv4();

    const qrDataUrl = await makeQr({
      passCode,
      qrToken,
      visitor: appt.visitor.fullName,
      appointment: appt._id.toString(),
    });

    const graceBefore = Number(process.env.PASS_GRACE_BEFORE_MIN) || 15;
    const graceAfter = Number(process.env.PASS_GRACE_AFTER_MIN) || 30;

    let validFrom, validUntil;
    if (validHours) {
      validFrom = new Date();
      validUntil = new Date(
        validFrom.getTime() + Number(validHours) * 60 * 60 * 1000,
      );
    } else {
      const slotStart = appt.scheduledAt;
      const slotEnd =
        appt.slotEnd ||
        new Date(slotStart.getTime() + (appt.slotDurationMin || 15) * 60000);
      validFrom = new Date(slotStart.getTime() - graceBefore * 60000);
      validUntil = new Date(slotEnd.getTime() + graceAfter * 60000);
    }

    const pass = await Pass.create({
      appointment: appt._id,
      visitor: appt.visitor._id,
      passCode,
      qrToken,
      qrDataUrl,
      validFrom,
      validUntil,
      status: "active",
      isCheckedIn: false,
      issuedBy: req.user._id,
    });

    try {
      pass.pdfUrl = await createPassPdf(
        pass,
        appt.visitor,
        appt.host,
        qrDataUrl,
      );
      await pass.save();
    } catch (e) {
      console.error("PDF failed:", e.message);
    }

    try {
      const base = process.env.CLIENT_URL || "http://localhost:5173";
      await sendAppointmentEmail(appt.visitor.email, {
        visitorName: appt.visitor.fullName,
        status: "approved",
        scheduledAt: appt.scheduledAt,
        hostName: appt.host?.name,
        passUrl: `${base}/pass/${passCode}`,
      });
    } catch (e) {
      console.error("Email failed:", e.message);
    }

    res.status(201).json({ pass });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// Public pass lookup — STRIPS qrToken & qrDataUrl (secrets)
export const getPassByCode = async (req, res) => {
  try {
    const pass = await Pass.findOne({ passCode: req.params.code.toUpperCase() })
      .populate("visitor", "fullName photoUrl email")
      .populate({
        path: "appointment",
        select: "purpose location scheduledAt slotEnd status appointmentType",
        populate: { path: "host", select: "name" },
      });
    if (!pass) return res.status(404).json({ message: "Pass not found" });
    if (
      req.user.role === "visitor" &&
      pass.visitor?.email !== req.user.email
    ) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const passObj = pass.toObject();
    // Effective status
    if (passObj.status === "active" && passObj.validUntil < new Date()) {
      passObj.status = "expired";
    }
    // ★ Strip secrets — the QR image and its token are only in the PDF
    delete passObj.qrToken;
    delete passObj.qrDataUrl;

    res.json({ pass: passObj });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const getPassPdf = async (req, res) => {
  try {
    const pass = await Pass.findOne({
      passCode: req.params.code.toUpperCase(),
    }).populate("visitor", "email");
    if (!pass) return res.status(404).json({ message: "Pass not found" });
    if (
      req.user.role === "visitor" &&
      pass.visitor?.email !== req.user.email
    ) {
      return res.status(403).json({ message: "Forbidden" });
    }
    if (!pass.pdfUrl)
      return res.status(404).json({ message: "PDF not available" });
    const filePath = path.join(__dirname, "..", pass.pdfUrl.replace(/^\//, ""));
    if (!fs.existsSync(filePath))
      return res.status(404).json({ message: "PDF file missing" });
    res.download(filePath);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const revokePass = async (req, res) => {
  try {
    const pass = await Pass.findById(req.params.id);
    if (!pass) return res.status(404).json({ message: "Pass not found" });
    pass.status = "revoked";
    await pass.save();
    res.json({ pass });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Visitor's own passes (requires visitor role)
export const myPasses = async (req, res) => {
  try {
    const Visitor = (await import("../models/Visitor.js")).default;
    const visitor = await Visitor.findOne({
      email: req.user.email.toLowerCase(),
    });
    if (!visitor) return res.json({ passes: [] });

    const passes = await Pass.find({ visitor: visitor._id })
      .populate({
        path: "appointment",
        select: "purpose location scheduledAt status",
      })
      .sort({ createdAt: -1 });

    // Strip secrets + compute effective status
    const trimmed = passes.map((p) => {
      const obj = p.toObject();
      if (obj.status === "active" && obj.validUntil < new Date())
        obj.status = "expired";
      delete obj.qrToken;
      delete obj.qrDataUrl;
      return obj;
    });

    res.json({ passes: trimmed });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
