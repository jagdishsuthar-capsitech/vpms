import Visitor from "../models/Visitor.js";
import { escapeRegex } from "../utils/escapeRegex.js";

export const createVisitor = async (req, res) => {
  try {
    const data = { ...req.body };
    if (data.email) data.email = data.email.toLowerCase();

    const photo = req.files?.photo?.[0];
    const doc = req.files?.idProofDocument?.[0];
    if (photo) data.photoUrl = `/uploads/visitors/${photo.filename}`;
    if (doc) data.idProofDocumentUrl = `/uploads/visitors/${doc.filename}`;

    if (data.idProofType === "other") {
      if (!data.idProofOther) {
        return res
          .status(400)
          .json({
            message:
              'idProofOther (which document) is required when idProofType is "other"',
          });
      }
      if (!data.idProofDocumentUrl) {
        return res
          .status(400)
          .json({
            message:
              'idProofDocument upload is required when idProofType is "other"',
          });
      }
    }

    const visitor = await Visitor.create(data);
    res.status(201).json({ visitor });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

export const getVisitors = async (req, res) => {
  try {
    const q = req.query.q;
    const filter = q
      ? {
          $or: [
            { fullName: { $regex: escapeRegex(q), $options: "i" } },
            { email: { $regex: escapeRegex(q), $options: "i" } },
            { phone: { $regex: escapeRegex(q), $options: "i" } },
            { employmentInfo: { $regex: escapeRegex(q), $options: "i" } },
          ],
        }
      : {};

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const [visitors, total] = await Promise.all([
      Visitor.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Visitor.countDocuments(filter),
    ]);

    res.json({
      visitors,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const getVisitor = async (req, res) => {
  try {
    const visitor = await Visitor.findById(req.params.id);
    if (!visitor) return res.status(404).json({ message: "Visitor not found" });
    res.json({ visitor });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
