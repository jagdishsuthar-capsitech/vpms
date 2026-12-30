import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "./config/db.js";
import User from "./models/User.js";
import Visitor from "./models/Visitor.js";
import Appointment from "./models/Appointment.js";

const run = async () => {
  await connectDB();
  await Promise.all([
    User.deleteMany(),
    Visitor.deleteMany(),
    Appointment.deleteMany(),
  ]);

  const users = await User.create([
    {
      name: "Admin",
      email: "admin@vpms.com",
      password: "admin123",
      role: "admin",
    },
    {
      name: "Security",
      email: "security@vpms.com",
      password: "security123",
      role: "security",
    },
    {
      name: "Jane Doe",
      email: "jane@vpms.com",
      password: "employee123",
      role: "employee",
    },
    {
      name: "Bob Smith",
      email: "bob@vpms.com",
      password: "employee123",
      role: "employee",
    },
  ]);
  const jane = users[2],
    bob = users[3];

  const visitors = await Visitor.create([
    {
      fullName: "Ravi Kumar",
      email: "ravi@example.com",
      phone: "9876543210",
      employmentInfo: "ACME Corp",
      idProofType: "aadhar",
      idProofNumber: "1234-5678-9012",
    },
    {
      fullName: "Priya Sharma",
      email: "priya@example.com",
      phone: "9876543211",
      employmentInfo: "Student",
      idProofType: "pan",
      idProofNumber: "ABCDE1234F",
    },
    {
      fullName: "Amit Patel",
      email: "amit@example.com",
      phone: "9876543212",
      employmentInfo: "Fresher",
      idProofType: "other",
      idProofOther: "Voter ID",
      idProofNumber: "VOTER123456",
      idProofDocumentUrl: "/uploads/visitors/seed-voter-id.jpg",
    },
  ]);

  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const later = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

  await Appointment.create([
    {
      visitor: visitors[0]._id,
      host: jane._id,
      purpose: "Vendor meeting",
      location: "Room 101",
      appointmentType: "meeting",
      scheduledAt: tomorrow,
      slotDurationMin: 30,
      status: "approved",
      qrToken: "seed-qr-1",
    },
    {
      visitor: visitors[1]._id,
      host: bob._id,
      purpose: "Frontend interview",
      location: "HR Office",
      appointmentType: "interview",
      scheduledAt: tomorrow,
      slotDurationMin: 15,
      status: "pending",
    },
    {
      visitor: visitors[2]._id,
      host: jane._id,
      purpose: "Delivery drop-off",
      location: "Reception",
      appointmentType: "delivery",
      scheduledAt: later,
      slotDurationMin: 15,
      status: "pending",
    },
  ]);

  console.log("\n=== SEED COMPLETE ===\n");
  console.log("┌───────────────────────┬────────────────┬────────────┐");
  console.log("│ Email                 │ Password       │ Role       │");
  console.log("├───────────────────────┼────────────────┼────────────┤");
  console.log("│ admin@vpms.com        │ admin123       │ admin      │");
  console.log("│ security@vpms.com     │ security123    │ security   │");
  console.log("│ jane@vpms.com         │ employee123    │ employee   │");
  console.log("│ bob@vpms.com          │ employee123    │ employee   │");
  console.log("└───────────────────────┴────────────────┴────────────┘\n");

  await mongoose.disconnect();
  process.exit(0);
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
