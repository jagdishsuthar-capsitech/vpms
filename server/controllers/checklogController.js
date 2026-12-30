import CheckLog from "../models/CheckLog.js";
import Pass from "../models/Pass.js";

export const scanQr = async (req, res) => {
  try {
    const { qrToken, gate } = req.body;
    if (!qrToken)
      return res.status(400).json({ message: "qrToken is required" });

    const pass = await Pass.findOne({ qrToken })
      .populate("visitor")
      .populate("appointment");
    if (!pass) return res.status(404).json({ message: "Invalid pass" });
    if (pass.status === "revoked")
      return res.status(400).json({ message: "Pass revoked" });
    if (pass.status === "expired")
      return res.status(400).json({ message: "Pass expired" });
    if (pass.status === "used")
      return res.status(400).json({ message: "Pass already used" });

    const now = new Date();
    if (now < pass.validFrom)
      return res.status(400).json({ message: "Pass is not yet valid" });
    if (now > pass.validUntil) {
      pass.status = "expired";
      await pass.save();
      return res.status(400).json({ message: "Pass expired" });
    }

    const lastLog = await CheckLog.findOne({ pass: pass._id }).sort({
      timestamp: -1,
    });

    let action;
    if (lastLog?.action === "check-in") {
      action = "check-out";
      pass.status = "used";
      await pass.save();
    } else {
      action = "check-in";
    }

    const log = await CheckLog.create({
      pass: pass._id,
      visitor: pass.visitor._id,
      action,
      gate,
      scannedBy: req.user._id,
      timestamp: now,
    });

    res.json({ action, pass, visitor: pass.visitor, log });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

export const getCheckLogs = async (req, res) => {
  try {
    const filter = {};
    if (req.query.action) filter.action = req.query.action;
    if (req.query.gate) filter.gate = req.query.gate;
    if (req.query.visitor) filter.visitor = req.query.visitor;

    if (req.query.from || req.query.to) {
      filter.timestamp = {};
      if (req.query.from) filter.timestamp.$gte = new Date(req.query.from);
      if (req.query.to) {
        const t = new Date(req.query.to);
        t.setHours(23, 59, 59, 999);
        filter.timestamp.$lte = t;
      }
    }

    // Pagination
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      CheckLog.find(filter)
        .populate("visitor", "fullName email")
        .populate("pass", "passCode")
        .populate("scannedBy", "name email")
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit),
      CheckLog.countDocuments(filter),
    ]);

    res.json({
      logs,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
