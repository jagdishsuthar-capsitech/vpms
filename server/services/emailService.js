import nodemailer from "nodemailer";

const createTransport = () =>
  nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: Number(process.env.EMAIL_PORT) || 587,
    secure: false,
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });

const statusColors = {
  approved: "#16a34a",
  rejected: "#dc2626",
  pending: "#2563eb",
  reverted: "#d97706",
  completed: "#64748b",
};

export const sendOtpEmail = async (to, code) => {
  if (!process.env.EMAIL_USER) {
    console.log(`[DEV] OTP for ${to}: ${code}`);
    return;
  }
  const transport = createTransport();
  await transport.sendMail({
    from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
    to,
    subject: "Your VPMS Verification Code",
    html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto">
      <h2>Verify your email</h2>
      <p>Your one-time code is:</p>
      <p style="font-size:32px;font-weight:700;letter-spacing:8px">${code}</p>
      <p>This code expires in ${process.env.OTP_EXPIRES_MIN || 10} minutes.</p>
    </div>`,
  });
};

export const sendAppointmentEmail = async (to, opts) => {
  if (!process.env.EMAIL_USER) {
    console.log(`[DEV] Appointment email to ${to}:`, opts);
    return;
  }
  const {
    visitorName,
    status,
    scheduledAt,
    hostName,
    passUrl,
    note,
    revertReason,
    revertRequirements,
    resubmitUrl,
  } = opts;

  const color = statusColors[status] || "#2563eb";
  const when = scheduledAt ? new Date(scheduledAt).toLocaleString() : "";

  let html = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
      <div style="background:${color};color:#fff;padding:20px;border-radius:8px 8px 0 0">
        <h1 style="margin:0;font-size:22px">Appointment ${status.toUpperCase()}</h1>
      </div>
      <div style="padding:24px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px">
        <p>Hello <strong>${visitorName || "Visitor"}</strong>,</p>
        <p>Your appointment with <strong>${hostName || "your host"}</strong>
           scheduled at <strong>${when}</strong> is now
           <strong style="color:${color}">${status}</strong>.</p>`;

  if (status === "rejected" && note) {
    html += `<p style="margin-top:16px"><strong>Note : - </strong>${note}</p>`;
  }

  if (status === "reverted" && revertReason) {
    html += `<p style="margin-top:16px"><strong>Revert Reason : - </strong>${revertReason}</p>`;
    if (Array.isArray(revertRequirements) && revertRequirements.length) {
      html += `<p><strong>Required Updates:</strong></p><ul>`;
      for (const r of revertRequirements) {
        html += `<li><strong>${r.field}</strong> — ${r.message || "please update"}</li>`;
      }
      html += `</ul>`;
    }
    if (resubmitUrl) {
      html += `<p style="margin-top:20px"><a href="${resubmitUrl}" style="background:#d97706;color:#fff;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block">Resubmit Appointment</a></p>`;
    }
  }

  if (passUrl) {
    html += `<p style="margin-top:20px"><a href="${passUrl}" style="background:${color};color:#fff;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block">View Your Pass</a></p>`;
  }

  html += `</div></div>`;

  const transport = createTransport();
  await transport.sendMail({
    from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
    to,
    subject: `Appointment ${status} — VPMS`,
    html,
  });
};

export const sendPasswordResetEmail = async (to, code) => {
  if (!process.env.EMAIL_USER) {
    console.log(`[DEV] Password reset code for ${to}: ${code}`);
    return;
  }
  const transport = createTransport();
  await transport.sendMail({
    from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
    to,
    subject: "Reset your VPMS password",
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto">
        <h2>Reset your password</h2>
        <p>Use this code to reset your password:</p>
        <p style="font-size:32px;font-weight:700;letter-spacing:8px">${code}</p>
        <p>This code expires in 10 minutes. If you didn't request this, ignore this email.</p>
      </div>`,
  });
};
