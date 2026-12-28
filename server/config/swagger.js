const swaggerSpec = {
  openapi: "3.0.3",
  info: {
    title: "Visitor Pass Management System API",
    version: "1.2.0",
    description:
      "VPMS backend by **Aryan Tayade**.\n\n### Security hardening\n" +
      "- Global rate limit 300 req / 15 min / IP (`/api/health` excluded)\n" +
      "- OTP: 5 sends / 15 min, 10 verifies / 15 min per IP + per-email 3-try block (30 min)\n" +
      "- Custom MongoDB injection sanitizer\n" +
      "- JWT + role-based access (admin / security / employee)\n",
  },
  servers: [{ url: "http://localhost:5000" }],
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
      Visitor: {
        type: "object",
        properties: {
          _id: { type: "string" },
          fullName: { type: "string" },
          email: { type: "string" },
          phone: { type: "string" },
          company: { type: "string" },
          photoUrl: { type: "string" },
          idProofType: {
            type: "string",
            enum: ["aadhar", "pan", "passport", "driving", "other"],
          },
          idProofNumber: { type: "string" },
          idProofOther: {
            type: "string",
            description: 'Which document — required when idProofType="other"',
          },
          idProofDocumentUrl: {
            type: "string",
            description:
              'Uploaded document path — required when idProofType="other"',
          },
          emailVerified: { type: "boolean" },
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
          scheduledAt: { type: "string", format: "date-time" },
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
          qrToken: { type: "string" },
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
                    "company",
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
        },
      },
      Pass: {
        type: "object",
        properties: {
          _id: { type: "string" },
          appointment: { type: "string" },
          visitor: { type: "string" },
          passCode: { type: "string" },
          qrToken: { type: "string" },
          qrDataUrl: { type: "string" },
          pdfUrl: { type: "string" },
          validFrom: { type: "string", format: "date-time" },
          validUntil: { type: "string", format: "date-time" },
          status: {
            type: "string",
            enum: ["active", "used", "expired", "revoked"],
          },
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
    },
    responses: {
      Unauthorized: { description: "Unauthorized" },
      Forbidden: { description: "Forbidden" },
      NotFound: { description: "Not found" },
      BadRequest: { description: "Bad request" },
      TooManyRequests: { description: "Too many requests" },
    },
  },
  paths: {
    "/api/health": {
      get: {
        summary: "Health check",
        tags: ["System"],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/auth/register": {
      post: {
        summary: "Register user",
        tags: ["Auth"],
        responses: { 201: { description: "Created" } },
      },
    },
    "/api/auth/login": {
      post: {
        summary: "Login → { user, token }",
        tags: ["Auth"],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/auth/me": {
      get: {
        summary: "Current user",
        tags: ["Auth"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/auth/hosts": {
      get: {
        summary: "Public employee hosts",
        tags: ["Auth"],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/otp/send": {
      post: {
        summary: "Send OTP (5 / 15 min / IP)",
        tags: ["OTP"],
        description:
          "Blocked emails get **429** with remaining minutes. Per-email 3-try / 30-min block stored on the Otp doc.",
        responses: {
          200: { description: "Sent" },
          429: { $ref: "#/components/responses/TooManyRequests" },
        },
      },
    },
    "/api/otp/verify": {
      post: {
        summary: "Verify OTP → returns verificationToken (30m)",
        tags: ["OTP"],
        description:
          '3 wrong attempts → 429 "Too many wrong attempts. Blocked for 30 minutes."',
        responses: {
          200: { description: "OK" },
          400: { $ref: "#/components/responses/BadRequest" },
          429: { $ref: "#/components/responses/TooManyRequests" },
        },
      },
    },
    "/api/visitors": {
      post: {
        summary: "Create visitor (multipart: photo + idProofDocument)",
        tags: ["Visitors"],
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: "Created" } },
      },
      get: {
        summary: "List / search visitors",
        tags: ["Visitors"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/visitors/{id}": {
      get: {
        summary: "Get visitor",
        tags: ["Visitors"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/appointments/pre-register": {
      post: {
        summary: "Public pre-register (x-verification-token, multipart)",
        tags: ["Appointments"],
        security: [{ verificationToken: [] }],
        description:
          'Email in form must match verified email. Uploads: `photo`, `idProofDocument` (required when idProofType="other").',
        responses: { 201: { description: "Created" } },
      },
    },
    "/api/appointments": {
      post: {
        summary: "Create appointment (auto-approved)",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: "Created" } },
      },
      get: {
        summary: "List appointments",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/appointments/{id}": {
      get: {
        summary: "Get appointment",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/appointments/{id}/approve": {
      patch: {
        summary: "Approve",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/appointments/{id}/reject": {
      patch: {
        summary: "Reject with note (final)",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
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
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/appointments/{id}/revert": {
      patch: {
        summary: "Revert → resubmitToken + requirements",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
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
                            "company",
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
        responses: { 200: { description: "{ appointment, resubmitToken }" } },
      },
    },
    "/api/appointments/{id}/resubmit": {
      put: {
        summary: "Resubmit reverted appointment (public, x-resubmit-token)",
        tags: ["Appointments"],
        security: [{ resubmitToken: [] }],
        description:
          'Only allowed when status === "reverted". Validates every revertRequirement is addressed.',
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/appointments/{id}/reschedule": {
      patch: {
        summary: "Reschedule → syncs active pass window",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        description:
          "If an `active` pass exists: recalculates `validFrom = newTime − 30min`, `validUntil = validFrom + originalDuration`. The pass validity window **is** the check-in/out window.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  scheduledAt: { type: "string", format: "date-time" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "{ appointment, passUpdated, pass? }" },
        },
      },
    },
    "/api/passes/issue": {
      post: {
        summary: "Issue pass (admin/security)",
        tags: ["Passes"],
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: "Created" } },
      },
    },
    "/api/passes/{code}": {
      get: {
        summary: "Get pass (public)",
        tags: ["Passes"],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/passes/{code}/pdf": {
      get: {
        summary: "Download PDF (public)",
        tags: ["Passes"],
        responses: { 200: { description: "PDF" } },
      },
    },
    "/api/passes/{id}/revoke": {
      patch: {
        summary: "Revoke pass",
        tags: ["Passes"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/checklogs/scan": {
      post: {
        summary: "Scan QR (security ONLY — admin 403)",
        tags: ["CheckLogs"],
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "{ action, pass, visitor, log }" },
          403: { $ref: "#/components/responses/Forbidden" },
        },
      },
    },
    "/api/checklogs": {
      get: {
        summary: "List logs (admin + security)",
        tags: ["CheckLogs"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/reports/summary": {
      get: {
        summary: "Summary + 7-day trend",
        tags: ["Reports"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/reports/export": {
      get: {
        summary: "Export CSV",
        description:
          "**Precedence:** `from/to` > `(year+month)` > `year` > `month` > `day`. Only the highest-precedence filter that matches is applied. `type=logs|appointments`.",
        tags: ["Reports"],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "type",
            in: "query",
            schema: { type: "string", enum: ["logs", "appointments"] },
          },
          { name: "day", in: "query", schema: { type: "string" } },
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
        responses: { 200: { description: "CSV" } },
      },
    },
  },
};

export default swaggerSpec;
