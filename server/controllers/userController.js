import User from "../models/User.js";

export const listUsers = async (req, res) => {
  try {
    const filter = {};
    if (req.query.role) filter.role = req.query.role;
    const users = await User.find(filter).sort({ createdAt: -1 });
    res.json({ users });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Admin creates any role
export const createUser = async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ message: "name, email and password are required" });
    }
    if (await User.findOne({ email: email.toLowerCase() })) {
      return res.status(400).json({ message: "Email already registered" });
    }
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password,
      role: role || "employee",
      emailVerified: true, // admin vouched
    });
    res
      .status(201)
      .json({
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

export const changeRole = async (req, res) => {
  try {
    const { role } = req.body;
    if (!["visitor", "employee", "security", "admin"].includes(role)) {
      return res.status(400).json({ message: "Invalid role" });
    }
    // Prevent admin from demoting themselves if last admin
    if (req.params.id === String(req.user._id) && role !== "admin") {
      const admins = await User.countDocuments({
        role: "admin",
        isActive: true,
      });
      if (admins <= 1) {
        return res
          .status(400)
          .json({ message: "Cannot demote the last active admin" });
      }
    }
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true },
    );
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

export const changeEmail = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "email is required" });
    const normalized = email.toLowerCase();

    // Unique check
    const conflict = await User.findOne({
      email: normalized,
      _id: { $ne: req.params.id },
    });
    if (conflict)
      return res.status(400).json({ message: "Email already in use" });

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { email: normalized, emailVerified: true }, // admin vouched
      { new: true },
    );
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

export const toggleActive = async (req, res) => {
  try {
    const { isActive } = req.body;
    if (typeof isActive !== "boolean") {
      return res.status(400).json({ message: "isActive must be boolean" });
    }
    // Prevent admin from deactivating themselves if last admin
    if (req.params.id === String(req.user._id) && !isActive) {
      const admins = await User.countDocuments({
        role: "admin",
        isActive: true,
      });
      if (admins <= 1) {
        return res
          .status(400)
          .json({ message: "Cannot deactivate the last active admin" });
      }
    }
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive },
      { new: true },
    );
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
      },
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};
