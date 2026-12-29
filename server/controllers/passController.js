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
    const { appointmentId, validHours = 8 } = req.body;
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

    const passCode = uuidv4().slice(0, 8).toUpperCase();
    const qrToken = uuidv4();

    const qrDataUrl = await makeQr({
      passCode,
      qrToken,
      visitor: appt.visitor.fullName,
      appointment: appt._id.toString(),
    });

    const now = new Date();
    const validFrom = now;
    const validUntil = new Date(
      now.getTime() + Number(validHours) * 60 * 60 * 1000,
    );

    const pass = await Pass.create({
      appointment: appt._id,
      visitor: appt.visitor._id,
      passCode,
      qrToken,
      qrDataUrl,
      validFrom,
      validUntil,
      status: "active",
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

export const getPassByCode = async (req, res) => {
  try {
    const pass = await Pass.findOne({ passCode: req.params.code.toUpperCase() })
      .populate("visitor")
      .populate("appointment");
    if (!pass) return res.status(404).json({ message: "Pass not found" });
    res.json({ pass });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const getPassPdf = async (req, res) => {
  try {
    const pass = await Pass.findOne({
      passCode: req.params.code.toUpperCase(),
    });
    if (!pass) return res.status(404).json({ message: "Pass not found" });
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