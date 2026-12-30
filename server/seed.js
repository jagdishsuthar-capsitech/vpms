import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "./config/db.js";
import User from "./models/User.js";
import Visitor from "./models/Visitor.js";
import Appointment from "./models/Appointment.js";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed a production database.");
  process.exit(1);
}
if (process.env.SEED_CONFIRM !== "DELETE_AND_RECREATE_SEED_DATA") {
  console.error(
    'Set SEED_CONFIRM="DELETE_AND_RECREATE_SEED_DATA" to run the destructive seed.',
  );
  process.exit(1);
}

const run = async () => {
  await connectDB();
  await Promise.all([
    User.deleteMany(),
    Visitor.deleteMany(),
    Appointment.deleteMany(),
  ]);

  // Staff accounts — all emailVerified:true (admin/seeder vouches)
  const users = await User.create([
    {
      name: "Admin",
      email: "admin@vpms.com",
      password: "admin123",
      role: "admin",
      emailVerified: true,
    },
    {
      name: "Security",
      email: "security@vpms.com",
      password: "security123",
      role: "security",
      emailVerified: true,
    },
    {
      name: "Jane Doe",
      email: "jane@vpms.com",
      password: "employee123",
      role: "employee",
      emailVerified: true,
    },
    {
      name: "Bob Smith",
      email: "bob@vpms.com",
      password: "employee123",
      role: "employee",
      emailVerified: true,
    },
  ]);
  const jane = users[2],
    bob = users[3];

  // One visitor user account (already verified) for testing the visitor role
  await User.create({
    name: "Priya Sharma",
    email: "priya@example.com",
    password: "visitor123",
    role: "visitor",
    emailVerified: true,
  });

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
      emailVerified: true,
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
  console.log("Staff credentials:");
  console.log("┌───────────────────────┬────────────────┬────────────┐");
  console.log("│ Email                 │ Password       │ Role       │");
  console.log("├───────────────────────┼────────────────┼────────────┤");
  console.log("│ admin@vpms.com        │ admin123       │ admin      │");
  console.log("│ security@vpms.com     │ security123    │ security   │");
  console.log("│ jane@vpms.com         │ employee123    │ employee   │");
  console.log("│ bob@vpms.com          │ employee123    │ employee   │");
  console.log("│ priya@example.com     │ visitor123     │ visitor    │");
  console.log("└───────────────────────┴────────────────┴────────────┘\n");

  await mongoose.disconnect();
  process.exit(0);
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
