import CheckLog from "../models/CheckLog.js";
import Appointment from "../models/Appointment.js";
import Pass from "../models/Pass.js";
import Visitor from "../models/Visitor.js";

function escapeCsv(v) {
  const s = String(v ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const summary = async (_req, res) => {
  try {
    const [
      totalVisitors,
      totalAppointments,
      totalPasses,
      totalLogs,
      pending,
      approved,
      rejected,
      activePasses,
    ] = await Promise.all([
      Visitor.countDocuments(),
      Appointment.countDocuments(),
      Pass.countDocuments(),
      CheckLog.countDocuments(),
      Appointment.countDocuments({ status: "pending" }),
      Appointment.countDocuments({ status: "approved" }),
      Appointment.countDocuments({ status: "rejected" }),
      Pass.countDocuments({ status: "active" }),
    ]);

    const trend = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const end = new Date(d);
      end.setHours(23, 59, 59, 999);
      const count = await Appointment.countDocuments({
        scheduledAt: { $gte: d, $lte: end },
      });
      trend.push({ date: d.toISOString().slice(0, 10), count });
    }

    res.json({
      summary: {
        totalVisitors,
        totalAppointments,
        totalPasses,
        totalLogs,
        pending,
        approved,
        rejected,
        activePasses,
      },
      trend,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Precedence: from/to > (year+month) > year > month > day
function buildDateFilter({ day, month, year, from, to }) {
  if (from || to) {
    const f = {};
    if (from) f.$gte = new Date(from);
    if (to) {
      const t = new Date(to);
      t.setHours(23, 59, 59, 999);
      f.$lte = t;
    }
    return f;
  }
  if (year && month) {
    const y = Number(year),
      m = Number(month);
    return { $gte: new Date(y, m - 1, 1), $lt: new Date(y, m, 1) };
  }
  if (year) {
    const y = Number(year);
    return { $gte: new Date(y, 0, 1), $lt: new Date(y + 1, 0, 1) };
  }
  if (month) {
    const y = new Date().getFullYear(),
      m = Number(month);
    return { $gte: new Date(y, m - 1, 1), $lt: new Date(y, m, 1) };
  }
  if (day) {
    if (String(day).includes("-")) {
      const d = new Date(day);
      const s = new Date(d);
      s.setHours(0, 0, 0, 0);
      const e = new Date(d);
      e.setHours(23, 59, 59, 999);
      return { $gte: s, $lte: e };
    }
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth(), Number(day));
    const s = new Date(d);
    s.setHours(0, 0, 0, 0);
    const e = new Date(d);
    e.setHours(23, 59, 59, 999);
    return { $gte: s, $lte: e };
  }
  return null;
}

export const exportCsv = async (req, res) => {
  try {
    const { type = "logs" } = req.query;
    const dateFilter = buildDateFilter(req.query);
    const MAX_ROWS = 10000; // ★ cap to prevent memory blowup

    let csv = "";

    if (type === "appointments") {
      const filter = dateFilter ? { scheduledAt: dateFilter } : {};
      const appts = await Appointment.find(filter)
        .populate("visitor", "fullName email")
        .populate("host", "name email")
        .limit(MAX_ROWS);

      csv +=
        "ID,Visitor,Visitor Email,Host,Type,Purpose,Location,Scheduled At,Slot End,Status,Rejection Note\n";
      for (const a of appts) {
        csv +=
          [
            a._id,
            a.visitor?.fullName || "",
            a.visitor?.email || "",
            a.host?.name || "",
            a.appointmentType || "",
            a.purpose || "",
            a.location || "",
            a.scheduledAt ? new Date(a.scheduledAt).toISOString() : "",
            a.slotEnd ? new Date(a.slotEnd).toISOString() : "",
            a.status,
            a.rejectionNote || "",
          ]
            .map(escapeCsv)
            .join(",") + "\n";
      }
    } else {
      const filter = dateFilter ? { timestamp: dateFilter } : {};
      const logs = await CheckLog.find(filter)
        .populate("visitor", "fullName email")
        .populate("pass", "passCode")
        .limit(MAX_ROWS);

      csv += "ID,Visitor,Pass Code,Action,Gate,Timestamp\n";
      for (const l of logs) {
        csv +=
          [
            l._id,
            l.visitor?.fullName || "",
            l.pass?.passCode || "",
            l.action,
            l.gate || "",
            l.timestamp ? new Date(l.timestamp).toISOString() : "",
          ]
            .map(escapeCsv)
            .join(",") + "\n";
      }
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${type}-${Date.now()}.csv"`,
    );
    res.send(csv);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
