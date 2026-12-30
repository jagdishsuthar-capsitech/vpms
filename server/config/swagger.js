const swaggerSpec = {
  openapi: "3.0.3",
  info: {
    title: "Visitor Pass Management System API",
    version: "1.2.0",
    description:
      "VPMS backend by **Jagdish Suthar**.\n\n### Security\n" +
      "- Global rate limit **1000** / 15 min / IP (`/api/health` excluded)\n" +
      "- Per-IP auth limit (10 fails / 15 min) + per-email lock (5 fails → exponential backoff 15→30→60→120 min)\n" +
      "- OTP: 3 sends / 15 min, 5 verifies / 15 min + per-email 3-try → 30 min block\n" +
      "- Password reset: OTP email, 10 min TTL, generic response prevents enumeration\n" +
      "- Mongo injection sanitizer + helmet + CORS lockdown\n" +
      "- JWT: 15m access + 7d refresh (HttpOnly cookie, rotates on use, atomic pull)\n" +
      "- Slot booking per-host mutex prevents double-booking races\n" +
      "- Public pass lookup strips `qrToken` + `qrDataUrl`\n" +
      "- Auto-expire cron flips stale passes to `expired` every 5 min\n",
  },
  servers: [{ url: "http://localhost:5000" }],
  tags: [
    { name: "System" },
    { name: "Auth" },
    { name: "Users" },
    { name: "OTP" },
    { name: "Visitors" },
    { name: "Appointments" },
    { name: "Passes" },
    { name: "CheckLogs" },
    { name: "Reports" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      verificationToken: {
        type: "apiKey",
        in: "header",
        name: "x-verification-token",
      },
      resubmitToken: { type: "apiKey", in: "header", name: "x-resubmit-token" },
    },
    schemas: {
      User: {
        type: "object",
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          email: { type: "string" },
          role: {
            type: "string",
            enum: ["visitor", "employee", "security", "admin"],
          },
          emailVerified: { type: "boolean" },
          isActive: { type: "boolean" },
        },
      },
      Visitor: {
        type: "object",
        properties: {
          _id: { type: "string" },
          fullName: { type: "string" },
          email: { type: "string" },
          phone: { type: "string" },
          employmentInfo: {
            type: "string",
            description: '"Fresher", "Student", or last company name worked at',
          },
          photoUrl: { type: "string" },
          idProofType: {
            type: "string",
            enum: ["aadhar", "pan", "passport", "driving", "other"],
          },
          idProofNumber: { type: "string" },
          idProofOther: { type: "string" },
          idProofDocumentUrl: { type: "string" },
          emailVerified: { type: "boolean" },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      Appointment: {
        type: "object",
        properties: {
          _id: { type: "string" },
          visitor: { type: "string" },
          host: { type: "string" },
          purpose: { type: "string" },
          location: { type: "string" },
          appointmentType: {
            type: "string",
            enum: [
              "interview",
              "presentation",
              "meeting",
              "vendor",
              "delivery",
              "maintenance",
              "other",
            ],
          },
          scheduledAt: { type: "string", format: "date-time" },
          slotDurationMin: { type: "number", default: 15 },
          bufferMin: { type: "number", default: 5 },
          slotEnd: { type: "string", format: "date-time" },
          status: {
            type: "string",
            enum: [
              "pending",
              "approved",
              "rejected",
              "reverted",
              "completed",
              "cancelled",
            ],
          },
          notes: { type: "string" },
          rejectionNote: { type: "string" },
          rejectedBy: { type: "string" },
          rejectedAt: { type: "string", format: "date-time" },
          revertReason: { type: "string" },
          revertRequirements: {
            type: "array",
            items: {
              type: "object",
              properties: {
                field: {
                  type: "string",
                  enum: [
                    "name",
                    "phone",
                    "employment",
                    "idProof",
                    "document",
                    "purpose",
                    "scheduledAt",
                    "location",
                  ],
                },
                message: { type: "string" },
              },
            },
          },
          revertedBy: { type: "string" },
          revertedAt: { type: "string", format: "date-time" },
          approvedBy: { type: "string" },
          approvedAt: { type: "string", format: "date-time" },
          rescheduleHistory: {
            type: "array",
            items: {
              type: "object",
              properties: {
                oldTime: { type: "string", format: "date-time" },
                newTime: { type: "string", format: "date-time" },
                changedBy: { type: "string" },
                changedAt: { type: "string", format: "date-time" },
              },
            },
          },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      Pass: {
        type: "object",
        properties: {
          _id: { type: "string" },
          appointment: { type: "string" },
          visitor: { type: "string" },
          passCode: { type: "string" },
          qrToken: {
            type: "string",
            description:
              "Only present on admin/security responses — stripped from public lookups",
          },
          qrDataUrl: {
            type: "string",
            description:
              "Only present on admin/security responses — stripped from public lookups",
          },
          pdfUrl: { type: "string" },
          validFrom: { type: "string", format: "date-time" },
          validUntil: { type: "string", format: "date-time" },
          status: {
            type: "string",
            enum: ["active", "used", "expired", "revoked"],
          },
          isCheckedIn: { type: "boolean" },
          issuedBy: { type: "string" },
        },
      },
      CheckLog: {
        type: "object",
        properties: {
          _id: { type: "string" },
          pass: { type: "string" },
          visitor: { type: "string" },
          action: { type: "string", enum: ["check-in", "check-out"] },
          gate: { type: "string" },
          scannedBy: { type: "string" },
          timestamp: { type: "string", format: "date-time" },
        },
      },
      Pagination: {
        type: "object",
        properties: {
          page: { type: "integer" },
          limit: { type: "integer" },
          total: { type: "integer" },
          pages: { type: "integer" },
        },
      },
      ErrorResponse: {
        type: "object",
        properties: {
          message: { type: "string" },
          success: { type: "boolean" },
        },
      },
    },
    parameters: {
      PageParam: {
        name: "page",
        in: "query",
        schema: { type: "integer", default: 1 },
      },
      LimitParam: {
        name: "limit",
        in: "query",
        schema: { type: "integer", default: 20, maximum: 100 },
      },
      IdParam: {
        name: "id",
        in: "path",
        required: true,
        schema: { type: "string" },
      },
      CodeParam: {
        name: "code",
        in: "path",
        required: true,
        schema: { type: "string" },
      },
    },
    responses: {
      Unauthorized: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      Forbidden: {
        description: "Forbidden",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      NotFound: {
        description: "Not found",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      BadRequest: {
        description: "Bad request",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      Conflict: {
        description: "Conflict (duplicate / slot overlap)",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      TooManyRequests: {
        description: "Too many requests",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
    },
  },
  paths: {
    /* ──────────────── SYSTEM ──────────────── */
    "/api/health": {
      get: {
        summary: "Health check — NOT rate-limited",
        tags: ["System"],
        responses: {
          200: {
            description: "OK",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { status: { type: "string" } },
                },
              },
            },
          },
        },
      },
    },

    /* ──────────────── AUTH ──────────────── */
    "/api/auth/register": {
      post: {
        summary: "Public registration → creates a VISITOR user + sends OTP",
        description:
          "Role is forced to `visitor` (body `role` is ignored). Auto-sends OTP to the email. User must verify before login.",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name", "email", "password"],
                properties: {
                  name: { type: "string" },
                  email: { type: "string", format: "email" },
                  password: { type: "string", minLength: 6 },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: "Created → { user, needsVerification: true, message }",
          },
          400: { $ref: "#/components/responses/BadRequest" },
          429: { $ref: "#/components/responses/TooManyRequests" },
        },
      },
    },
    "/api/auth/verify-email": {
      post: {
        summary: "Verify email after public registration → auto-login",
        description:
          "Consumes the OTP sent during registration. On success, marks `emailVerified=true`, returns tokens, and sets the refresh cookie.",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "code"],
                properties: {
                  email: { type: "string" },
                  code: { type: "string", length: 6 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "{ user, token, message } — refresh cookie set" },
          400: { $ref: "#/components/responses/BadRequest" },
          429: { $ref: "#/components/responses/TooManyRequests" },
        },
      },
    },
    "/api/auth/login": {
      post: {
        summary: "Login → { user, token } + HttpOnly refresh cookie",
        description:
          "4-layer throttle: per-IP (10 fails/15m, successes not counted) + per-email lock (5 fails → exponential backoff 15→30→60→120 min). " +
          "Timing-attack protected (dummy bcrypt on unknown emails). Unverified emails get `403 needsVerification`.",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string" },
                  password: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "{ user, token } — refresh cookie set" },
          401: {
            description: "Invalid credentials — includes `X attempt(s) left`",
          },
          403: {
            description:
              "Email not verified — `{ message, needsVerification: true, email }`",
          },
          429: {
            description: "Locked or throttled — `{ message, lockUntil? }`",
          },
        },
      },
    },
    "/api/auth/refresh": {
      post: {
        summary: "Rotate refresh session (HttpOnly cookie)",
        description:
          'Reads `refreshToken` HttpOnly cookie automatically (browser sends via `credentials: "include"`). ' +
          "Atomic pull: only one concurrent refresh consumes the token. Old hash deleted → new access + refresh issued. " +
          "**No body needed.**",
        tags: ["Auth"],
        responses: {
          200: { description: "{ user, token } — new refresh cookie set" },
          401: { $ref: "#/components/responses/Unauthorized" },
        },
      },
    },
    "/api/auth/logout": {
      post: {
        summary: "Logout — revoke current refresh session",
        description:
          "Deletes the refresh hash from DB and clears the HttpOnly cookie. **No body needed.**",
        tags: ["Auth"],
        responses: { 200: { description: "Logged out" } },
      },
    },
    "/api/auth/logout-all": {
      post: {
        summary: "Logout all devices for this user",
        tags: ["Auth"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/auth/forgot-password": {
      post: {
        summary: "Request password reset code",
        description:
          "Always returns a generic message to prevent email enumeration. If the email exists, a 6-digit code is emailed (10 min TTL).",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email"],
                properties: { email: { type: "string" } },
              },
            },
          },
        },
        responses: {
          200: {
            description: "If the email exists, a reset code has been sent.",
          },
        },
      },
    },
    "/api/auth/reset-password": {
      post: {
        summary: "Reset password with email code",
        description:
          "Verifies the code, sets the new password, invalidates all refresh sessions. User must log in again.",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "code", "newPassword"],
                properties: {
                  email: { type: "string" },
                  code: { type: "string" },
                  newPassword: { type: "string", minLength: 6 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Password reset successful" },
          400: { $ref: "#/components/responses/BadRequest" },
        },
      },
    },
    "/api/auth/change-password": {
      post: {
        summary: "Change password (authenticated)",
        description:
          "Verifies current password, sets new one, invalidates all refresh sessions.",
        tags: ["Auth"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["currentPassword", "newPassword"],
                properties: {
                  currentPassword: { type: "string" },
                  newPassword: { type: "string", minLength: 6 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Password changed — re-login required" },
          401: { $ref: "#/components/responses/Unauthorized" },
        },
      },
    },
    "/api/auth/me": {
      get: {
        summary: "Current authenticated user",
        tags: ["Auth"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: "{ user }",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { user: { $ref: "#/components/schemas/User" } },
                },
              },
            },
          },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
        },
      },
    },
    "/api/auth/hosts": {
      get: {
        summary:
          "Public list of active employee hosts (name only — email NOT exposed)",
        tags: ["Auth"],
        responses: {
          200: {
            description: "Hosts",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    hosts: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          _id: { type: "string" },
                          name: { type: "string" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },

    /* ──────────────── USERS (admin only) ──────────────── */
    "/api/users": {
      get: {
        summary: "List all users (admin only)",
        tags: ["Users"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "role",
            in: "query",
            schema: {
              type: "string",
              enum: ["visitor", "employee", "security", "admin"],
            },
          },
        ],
        responses: {
          200: { description: "Users" },
          403: { $ref: "#/components/responses/Forbidden" },
        },
      },
      post: {
        summary: "Admin creates a user with any role (emailVerified:true)",
        description:
          "Admin vouches for the account — no OTP required. Use this to create staff accounts.",
        tags: ["Users"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name", "email", "password"],
                properties: {
                  name: { type: "string" },
                  email: { type: "string" },
                  password: { type: "string", minLength: 6 },
                  role: {
                    type: "string",
                    enum: ["visitor", "employee", "security", "admin"],
                    default: "employee",
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Created" },
          400: { $ref: "#/components/responses/BadRequest" },
          403: { $ref: "#/components/responses/Forbidden" },
        },
      },
    },
    "/api/users/{id}/role": {
      patch: {
        summary: "Admin changes a user's role",
        description: "Cannot demote the last active admin.",
        tags: ["Users"],
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["role"],
                properties: {
                  role: {
                    type: "string",
                    enum: ["visitor", "employee", "security", "admin"],
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Updated" },
          400: { $ref: "#/components/responses/BadRequest" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/api/users/{id}/email": {
      patch: {
        summary: "Admin changes a user's email (emailVerified stays true)",
        tags: ["Users"],
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email"],
                properties: { email: { type: "string" } },
              },
            },
          },
        },
        responses: {
          200: { description: "Updated" },
          400: { description: "Email already in use" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/api/users/{id}/active": {
      patch: {
        summary: "Admin toggles a user's active state",
        description:
          "Cannot deactivate the last active admin. Deactivated users get 403 on all protected routes.",
        tags: ["Users"],
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["isActive"],
                properties: { isActive: { type: "boolean" } },
              },
            },
          },
        },
        responses: {
          200: { description: "Updated" },
          400: { $ref: "#/components/responses/BadRequest" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },

    /* ──────────────── OTP ──────────────── */
    "/api/otp/send": {
      post: {
        summary: "Send OTP for email verification (3 / 15 min / IP)",
        description:
          "Per-email 30-min block is enforced if the email is currently blocked. Per-email attempts persist across resends.",
        tags: ["OTP"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email"],
                properties: { email: { type: "string" } },
              },
            },
          },
        },
        responses: {
          200: { description: "OTP sent" },
          429: { $ref: "#/components/responses/TooManyRequests" },
        },
      },
    },
    "/api/otp/verify": {
      post: {
        summary: "Verify OTP → returns verificationToken (30 min)",
        description:
          '3 wrong attempts → 429 "Too many wrong attempts. Blocked for 30 minutes." Successful verify deletes the OTP doc.',
        tags: ["OTP"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "code"],
                properties: {
                  email: { type: "string" },
                  code: { type: "string", length: 6 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "{ message, verificationToken }" },
          400: { description: "Invalid code — includes `X attempts left`" },
          429: { $ref: "#/components/responses/TooManyRequests" },
        },
      },
    },

    /* ──────────────── VISITORS ──────────────── */
    "/api/visitors": {
      post: {
        summary: "Create visitor (multipart)",
        description:
          "Accepts `photo` (image) and `idProofDocument` (image OR PDF). When `idProofType=other`, both `idProofOther` text and `idProofDocument` file are required.",
        tags: ["Visitors"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                properties: {
                  fullName: { type: "string" },
                  email: { type: "string" },
                  phone: { type: "string" },
                  employmentInfo: {
                    type: "string",
                    description: "Fresher | Student | company name",
                  },
                  idProofType: {
                    type: "string",
                    enum: ["aadhar", "pan", "passport", "driving", "other"],
                  },
                  idProofNumber: { type: "string" },
                  idProofOther: {
                    type: "string",
                    description: "Required when idProofType=other",
                  },
                  photo: { type: "string", format: "binary" },
                  idProofDocument: {
                    type: "string",
                    format: "binary",
                    description: "Required when idProofType=other",
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Created" },
          400: { $ref: "#/components/responses/BadRequest" },
        },
      },
      get: {
        summary: "List / search visitors (paginated)",
        tags: ["Visitors"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "q",
            in: "query",
            schema: { type: "string" },
            description:
              "Regex-escaped search on fullName, email, phone, employmentInfo",
          },
          { $ref: "#/components/parameters/PageParam" },
          { $ref: "#/components/parameters/LimitParam" },
        ],
        responses: {
          200: {
            description: "{ visitors, pagination }",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    visitors: {
                      type: "array",
                      items: { $ref: "#/components/schemas/Visitor" },
                    },
                    pagination: { $ref: "#/components/schemas/Pagination" },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/visitors/{id}": {
      get: {
        summary: "Get a visitor",
        tags: ["Visitors"],
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        responses: {
          200: { description: "Visitor" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },

    /* ──────────────── APPOINTMENTS ──────────────── */
    "/api/appointments/pre-register": {
      post: {
        summary: "Public pre-register (x-verification-token, multipart)",
        description:
          "Email in form must match verified email. `scheduledAt` must be in the future. Per-host mutex prevents double-booking. " +
          "Conflict buffer = `bufferMin` around `[scheduledAt, scheduledAt + slotDurationMin)`.",
        tags: ["Appointments"],
        security: [{ verificationToken: [] }],
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                properties: {
                  fullName: { type: "string" },
                  email: { type: "string" },
                  phone: { type: "string" },
                  employmentInfo: { type: "string" },
                  idProofType: { type: "string" },
                  idProofNumber: { type: "string" },
                  idProofOther: { type: "string" },
                  purpose: { type: "string" },
                  location: { type: "string" },
                  host: { type: "string", description: "Employee user _id" },
                  scheduledAt: { type: "string", format: "date-time" },
                  slotDurationMin: { type: "number", default: 15 },
                  bufferMin: { type: "number", default: 5 },
                  appointmentType: {
                    type: "string",
                    enum: [
                      "interview",
                      "presentation",
                      "meeting",
                      "vendor",
                      "delivery",
                      "maintenance",
                      "other",
                    ],
                  },
                  notes: { type: "string" },
                  photo: { type: "string", format: "binary" },
                  idProofDocument: { type: "string", format: "binary" },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "{ appointment, visitor }" },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          409: { $ref: "#/components/responses/Conflict" },
        },
      },
    },
    "/api/appointments": {
      post: {
        summary: "Create appointment (employee/admin) — auto-approved",
        description:
          "Validates visitor + host exist, `scheduledAt` in future, no slot conflict (with buffer).",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["visitor", "host", "purpose", "scheduledAt"],
                properties: {
                  visitor: { type: "string" },
                  host: { type: "string" },
                  purpose: { type: "string" },
                  location: { type: "string" },
                  scheduledAt: { type: "string", format: "date-time" },
                  slotDurationMin: { type: "number", default: 15 },
                  bufferMin: { type: "number", default: 5 },
                  appointmentType: { type: "string" },
                  notes: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Created" },
          400: { $ref: "#/components/responses/BadRequest" },
          409: { $ref: "#/components/responses/Conflict" },
        },
      },
      get: {
        summary: "List appointments (paginated) — visitors see only their own",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "status",
            in: "query",
            schema: {
              type: "string",
              enum: [
                "pending",
                "approved",
                "rejected",
                "reverted",
                "completed",
                "cancelled",
              ],
            },
          },
          {
            name: "date",
            in: "query",
            schema: { type: "string", format: "date" },
            description: "YYYY-MM-DD — filter by that day",
          },
          { name: "host", in: "query", schema: { type: "string" } },
          {
            name: "q",
            in: "query",
            schema: { type: "string" },
            description: "Regex-escaped search on purpose + location",
          },
          { $ref: "#/components/parameters/PageParam" },
          { $ref: "#/components/parameters/LimitParam" },
        ],
        responses: {
          200: {
            description: "{ appointments, pagination }",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    appointments: {
                      type: "array",
                      items: { $ref: "#/components/schemas/Appointment" },
                    },
                    pagination: { $ref: "#/components/schemas/Pagination" },
                  },
                },
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
        },
      },
    },
    "/api/appointments/{id}": {
      get: {
        summary: "Get an appointment (visitors only see their own)",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        responses: {
          200: { description: "Appointment" },
          403: { $ref: "#/components/responses/Forbidden" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/api/appointments/{id}/approve": {
      patch: {
        summary: "Approve appointment (employee/admin)",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        responses: {
          200: { description: "Approved" },
          400: { $ref: "#/components/responses/BadRequest" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/api/appointments/{id}/reject": {
      patch: {
        summary: "Reject with note (final decision, auto-revokes active pass)",
        description:
          'Stores `rejectionNote` (default "No reason provided"), sets `rejectedBy/At`. Any active pass for this appointment is revoked. Email sent with `Note : - ...` formatting.',
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { note: { type: "string" } },
              },
            },
          },
        },
        responses: {
          200: { description: "Rejected" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/api/appointments/{id}/revert": {
      patch: {
        summary:
          "Revert → resubmitToken + requirements (auto-revokes active pass)",
        description:
          "Marks status `reverted`, stores `revertReason` + `revertRequirements[]`, invalidates all active passes, " +
          'returns `resubmitToken` (JWT, 7-day, purpose="resubmit"), emails visitor with reason + resubmit link.',
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  reason: { type: "string" },
                  requirements: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        field: {
                          type: "string",
                          enum: [
                            "name",
                            "phone",
                            "employment",
                            "idProof",
                            "document",
                            "purpose",
                            "scheduledAt",
                            "location",
                          ],
                        },
                        message: { type: "string" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "{ appointment, resubmitToken }" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/api/appointments/{id}/resubmit": {
      put: {
        summary: "Resubmit reverted appointment (public, x-resubmit-token)",
        description:
          'Only allowed when status === "reverted". Token\'s `appointmentId` MUST match the URL `:id` (400 otherwise). ' +
          "Every `revertRequirements` field must be addressed. If `scheduledAt` changes: must be future + conflict-free. " +
          "Status returns to `pending`. Host gets email.",
        tags: ["Appointments"],
        security: [{ resubmitToken: [] }],
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        requestBody: {
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                properties: {
                  fullName: { type: "string" },
                  phone: { type: "string" },
                  employmentInfo: { type: "string" },
                  idProofType: { type: "string" },
                  idProofNumber: { type: "string" },
                  idProofOther: { type: "string" },
                  purpose: { type: "string" },
                  location: { type: "string" },
                  scheduledAt: { type: "string", format: "date-time" },
                  photo: { type: "string", format: "binary" },
                  idProofDocument: { type: "string", format: "binary" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "{ appointment, visitor } — back to pending" },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          404: { $ref: "#/components/responses/NotFound" },
          409: { $ref: "#/components/responses/Conflict" },
        },
      },
    },
    "/api/appointments/{id}/reschedule": {
      patch: {
        summary: "Reschedule → syncs active pass window",
        description:
          "Must be a future time. Runs conflict check (excluding self). If an `active` pass exists: recalculates " +
          "`validFrom = newTime − PASS_GRACE_BEFORE_MIN`, `validUntil = slotEnd + PASS_GRACE_AFTER_MIN`. " +
          "`used`/`revoked`/`expired` passes are untouched. Pushes a `rescheduleHistory` entry. Emails visitor if pass moved.",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["scheduledAt"],
                properties: {
                  scheduledAt: { type: "string", format: "date-time" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "{ appointment, passUpdated, pass? }" },
          400: { $ref: "#/components/responses/BadRequest" },
          404: { $ref: "#/components/responses/NotFound" },
          409: { $ref: "#/components/responses/Conflict" },
        },
      },
    },

    /* ──────────────── PASSES ──────────────── */
    "/api/passes/my": {
      get: {
        summary: "Visitor sees their own passes (secrets stripped)",
        description:
          "Only accessible by role=visitor. Returns passes matched by visitor email. `qrToken` and `qrDataUrl` are stripped.",
        tags: ["Passes"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: "Passes",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    passes: {
                      type: "array",
                      items: { $ref: "#/components/schemas/Pass" },
                    },
                  },
                },
              },
            },
          },
          403: { $ref: "#/components/responses/Forbidden" },
        },
      },
    },
    "/api/passes/issue": {
      post: {
        summary: "Issue pass (admin/security) — slot-aligned validity",
        description:
          "Appointment must be `approved` AND `scheduledAt` in the future. Duplicate prevention: rejects if an `active` pass with `validUntil > now` exists (409). " +
          "Validity window = `[slotStart − PASS_GRACE_BEFORE_MIN, slotEnd + PASS_GRACE_AFTER_MIN]` unless `validHours` overrides. " +
          "Generates `passCode` (UUID first 8 upper), `qrToken` (UUID), QR data URL, PDF badge, emails visitor.",
        tags: ["Passes"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["appointmentId"],
                properties: {
                  appointmentId: { type: "string" },
                  validHours: {
                    type: "number",
                    description: "Optional override — ignore slot window",
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "{ pass }" },
          400: { description: "Appointment not approved, or past appointment" },
          404: { $ref: "#/components/responses/NotFound" },
          409: {
            description: "Active pass already exists for this appointment",
          },
        },
      },
    },
    "/api/passes/{code}": {
      get: {
        summary: "Get pass (public — secrets stripped)",
        description:
          "Effective status computed on read: `active` + past `validUntil` → returned as `expired`. `qrToken` and `qrDataUrl` are NOT in the response.",
        tags: ["Passes"],
        parameters: [{ $ref: "#/components/parameters/CodeParam" }],
        responses: {
          200: {
            description: "Pass",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { pass: { $ref: "#/components/schemas/Pass" } },
                },
              },
            },
          },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/api/passes/{code}/pdf": {
      get: {
        summary: "Download PDF badge (public)",
        tags: ["Passes"],
        parameters: [{ $ref: "#/components/parameters/CodeParam" }],
        responses: {
          200: { description: "PDF file", content: { "application/pdf": {} } },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/api/passes/{id}/revoke": {
      patch: {
        summary: "Revoke a pass (admin/security)",
        tags: ["Passes"],
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: "#/components/parameters/IdParam" }],
        responses: {
          200: { description: "Revoked" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },

    /* ──────────────── CHECKLOGS ──────────────── */
    "/api/checklogs/scan": {
      post: {
        summary: "Scan QR (SECURITY ONLY — admin gets 403)",
        description:
          "Atomic claim: `findOneAndUpdate` toggles `isCheckedIn` on the pass — prevents concurrent scan races. " +
          "Validates status (active), validity window, expiry. No previous log OR last was check-out → `check-in`. " +
          "Last was check-in → `check-out` + `pass.status = used`.",
        tags: ["CheckLogs"],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["qrToken"],
                properties: {
                  qrToken: { type: "string" },
                  gate: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "{ action, pass, visitor, log }" },
          400: {
            description: "Invalid / expired / already used / not yet valid",
          },
          403: { $ref: "#/components/responses/Forbidden" },
          404: { description: "Invalid pass" },
          409: { description: "Concurrent scan conflict — retry" },
        },
      },
    },
    "/api/checklogs": {
      get: {
        summary: "List check logs (admin + security, paginated)",
        tags: ["CheckLogs"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "from",
            in: "query",
            schema: { type: "string", format: "date" },
          },
          {
            name: "to",
            in: "query",
            schema: { type: "string", format: "date" },
          },
          {
            name: "action",
            in: "query",
            schema: { type: "string", enum: ["check-in", "check-out"] },
          },
          {
            name: "visitor",
            in: "query",
            schema: { type: "string" },
            description: "Visitor _id",
          },
          { name: "gate", in: "query", schema: { type: "string" } },
          { $ref: "#/components/parameters/PageParam" },
          { $ref: "#/components/parameters/LimitParam" },
        ],
        responses: {
          200: {
            description: "{ logs, pagination }",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    logs: {
                      type: "array",
                      items: { $ref: "#/components/schemas/CheckLog" },
                    },
                    pagination: { $ref: "#/components/schemas/Pagination" },
                  },
                },
              },
            },
          },
          400: { description: "Invalid date" },
        },
      },
    },

    /* ──────────────── REPORTS ──────────────── */
    "/api/reports/summary": {
      get: {
        summary: "Summary + 7-day trend (admin/security)",
        description:
          "Active pass count uses `status=active AND validUntil > now` — expired-but-unflipped passes are not counted.",
        tags: ["Reports"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: "Summary",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    summary: {
                      type: "object",
                      properties: {
                        totalVisitors: { type: "integer" },
                        totalAppointments: { type: "integer" },
                        totalPasses: { type: "integer" },
                        totalLogs: { type: "integer" },
                        pending: { type: "integer" },
                        approved: { type: "integer" },
                        rejected: { type: "integer" },
                        activePasses: { type: "integer" },
                      },
                    },
                    trend: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          date: { type: "string" },
                          count: { type: "integer" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/reports/export": {
      get: {
        summary: "Export CSV (admin/security)",
        description:
          "**Filter precedence:** `from/to` > `(year+month)` > `year` > `month` > `day`. " +
          "Only the highest-precedence filter that matches is applied. " +
          "`day` accepts `YYYY-MM-DD` or a day-of-month number. " +
          "Invalid dates → 400. Max rows = 10000. CSV includes `Rejection Note` and `Appointment Type` columns.",
        tags: ["Reports"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "type",
            in: "query",
            schema: {
              type: "string",
              enum: ["logs", "appointments"],
              default: "logs",
            },
          },
          {
            name: "day",
            in: "query",
            schema: { type: "string" },
            description: "YYYY-MM-DD or day-of-month (1-31)",
          },
          {
            name: "month",
            in: "query",
            schema: { type: "integer", minimum: 1, maximum: 12 },
          },
          { name: "year", in: "query", schema: { type: "integer" } },
          {
            name: "from",
            in: "query",
            schema: { type: "string", format: "date" },
          },
          {
            name: "to",
            in: "query",
            schema: { type: "string", format: "date" },
          },
        ],
        responses: {
          200: { description: "CSV download", content: { "text/csv": {} } },
          400: { description: "Invalid date filter" },
        },
      },
    },
  },
};

export default swaggerSpec;
