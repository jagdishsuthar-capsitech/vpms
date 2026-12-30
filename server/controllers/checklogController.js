import CheckLog from '../models/CheckLog.js';
import Pass from '../models/Pass.js';
import { parseDate } from '../utils/parseDate.js';

export const scanQr = async (req, res) => {
  try {
    const { qrToken, gate } = req.body;
    if (!qrToken) return res.status(400).json({ message: 'qrToken is required' });

    const pass = await Pass.findOne({ qrToken }).populate('visitor').populate('appointment');
    if (!pass) return res.status(404).json({ message: 'Invalid pass' });
    if (pass.status === 'revoked') return res.status(400).json({ message: 'Pass revoked' });
    if (pass.status === 'expired') return res.status(400).json({ message: 'Pass expired' });
    if (pass.status === 'used') return res.status(400).json({ message: 'Pass already used' });

    const now = new Date();
    if (now < pass.validFrom) return res.status(400).json({ message: 'Pass is not yet valid' });
    if (now > pass.validUntil) {
      await Pass.updateOne({ _id: pass._id }, { $set: { status: 'expired' } });
      return res.status(400).json({ message: 'Pass expired' });
    }

    // ★ ATOMIC CLAIM: try check-in first (needs isCheckedIn:false)
    let updated = await Pass.findOneAndUpdate(
      { _id: pass._id, isCheckedIn: false, status: 'active' },
      { $set: { isCheckedIn: true } },
      { new: true }
    );

    let action;
    if (updated) {
      action = 'check-in';
    } else {
      // Already checked in — do check-out (also makes pass used)
      updated = await Pass.findOneAndUpdate(
        { _id: pass._id, isCheckedIn: true, status: 'active' },
        { $set: { isCheckedIn: false, status: 'used' } },
        { new: true }
      );
      if (!updated) {
        // Concurrent scan race — either revoked/expired between read and claim
        return res.status(409).json({ message: 'Concurrent scan conflict. Please retry.' });
      }
      action = 'check-out';
    }

    const log = await CheckLog.create({
      pass: pass._id, visitor: pass.visitor._id,
      action, gate, scannedBy: req.user._id, timestamp: now,
    });

    res.json({ action, pass: updated, visitor: pass.visitor, log });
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
      if (req.query.from) {
        const d = parseDate(req.query.from);
        if (!d) return res.status(400).json({ message: 'Invalid from date' });
        filter.timestamp.$gte = d;
      }
      if (req.query.to) {
        const d = parseDate(req.query.to);
        if (!d) return res.status(400).json({ message: 'Invalid to date' });
        d.setHours(23, 59, 59, 999);
        filter.timestamp.$lte = d;
      }
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      CheckLog.find(filter)
        .populate('visitor', 'fullName email')
        .populate('pass', 'passCode')
        .populate('scannedBy', 'name')
        .sort({ timestamp: -1 })
        .skip(skip).limit(limit),
      CheckLog.countDocuments(filter),
    ]);

    res.json({ logs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};