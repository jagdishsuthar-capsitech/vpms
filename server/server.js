import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import path from "path";
import { fileURLToPath } from "url";
import swaggerUi from "swagger-ui-express";

import connectDB from "./config/db.js";
import swaggerSpec from "./config/swagger.js";
import sanitize from "./middleware/sanitize.js";
import errorHandler from "./middleware/error.js";
import { apiLimiter } from "./middleware/rateLimit.js";

import authRoutes from "./routes/authRoutes.js";
import otpRoutes from "./routes/otpRoutes.js";
import visitorRoutes from "./routes/visitorRoutes.js";
import appointmentRoutes from "./routes/appointmentRoutes.js";
import passRoutes from "./routes/passRoutes.js";
import checklogRoutes from "./routes/checklogRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";

if (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET) {
  console.error("FATAL: JWT_SECRET and JWT_REFRESH_SECRET must be set in .env");
  process.exit(1);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 5000;

if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);

// helmet — security headers (X-Frame-Options, CSP, etc.)
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

// credentials:true required for HttpOnly refresh cookie
app.use(cors({ origin: process.env.CLIENT_URL || true, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(sanitize);
app.use(morgan("dev"));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.get("/api/health", (_req, res) => res.json({ status: "ok" })); // BEFORE limiter
app.use("/api", apiLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/otp", otpRoutes);
app.use("/api/visitors", visitorRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/passes", passRoutes);
app.use("/api/checklogs", checklogRoutes);
app.use("/api/reports", reportRoutes);

app.use(
  "/swagger",
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    swaggerOptions: { persistAuthorization: true },
    customSiteTitle: "VPMS API Docs",
  }),
);

app.use((_req, res) => res.status(404).json({ message: "Route not found" }));
app.use(errorHandler);

connectDB().then(() => {
  app.listen(PORT, () => console.log(`Server on http://localhost:${PORT}`));
});
