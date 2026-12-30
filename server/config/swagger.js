const swaggerSpec = {
  openapi: "3.0.3",
  info: {
    title: "Visitor Pass Management System API",
    version: "1.2.0",
    description:
      "VPMS backend by **Aryan Tayade**.\n\n### Security\n" +
      "- Global rate limit **1000** / 15 min / IP\n" +
      "- Per-IP auth limit (10 fails / 15 min) + per-email lock (5 fails → 15 min)\n" +
      "- OTP: 3 sends / 15 min, 5 verifies / 15 min + per-email 3-try → 30 min block\n" +
      "- Mongo injection sanitizer + helmet\n" +
      "- JWT: 15m access + 7d refresh (HttpOnly cookie, rotates on use)\n",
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
        summary: "Register",
        tags: ["Auth"],
        responses: { 201: { description: "Created" } },
      },
    },
    "/api/auth/login": {
      post: {
        summary: "Login → { user, token } + refresh cookie",
        tags: ["Auth"],
        responses: {
          200: { description: "OK" },
          429: { description: "Locked/Throttled" },
        },
      },
    },
    "/api/auth/refresh": {
      post: {
        summary: "Rotate refresh (cookie)",
        tags: ["Auth"],
        responses: { 200: { description: "{ user, token }" } },
      },
    },
    "/api/auth/logout": {
      post: {
        summary: "Logout (cookie)",
        tags: ["Auth"],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/auth/logout-all": {
      post: {
        summary: "Logout all devices",
        tags: ["Auth"],
        security: [{ bearerAuth: [] }],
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
        summary: "Employee hosts (public)",
        tags: ["Auth"],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/otp/send": {
      post: {
        summary: "Send OTP",
        tags: ["OTP"],
        responses: { 200: { description: "Sent" } },
      },
    },
    "/api/otp/verify": {
      post: {
        summary: "Verify OTP → verificationToken",
        tags: ["OTP"],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/visitors": {
      post: {
        summary: "Create visitor",
        tags: ["Visitors"],
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: "Created" } },
      },
      get: {
        summary: "List visitors (paginated)",
        tags: ["Visitors"],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "q", in: "query", schema: { type: "string" } },
          {
            name: "page",
            in: "query",
            schema: { type: "integer", default: 1 },
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", default: 20 },
          },
        ],
        responses: { 200: { description: "{ visitors, pagination }" } },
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
        summary: "Public pre-register (OTP-verified)",
        tags: ["Appointments"],
        security: [{ verificationToken: [] }],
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
        summary: "List appointments (paginated)",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "{ appointments, pagination }" } },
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
        summary: "Reject (auto-revokes pass)",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/appointments/{id}/revert": {
      patch: {
        summary: "Revert → resubmitToken (auto-revokes pass)",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/appointments/{id}/resubmit": {
      put: {
        summary: "Resubmit (public, x-resubmit-token)",
        tags: ["Appointments"],
        security: [{ resubmitToken: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/appointments/{id}/reschedule": {
      patch: {
        summary: "Reschedule (syncs active pass window)",
        tags: ["Appointments"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/passes/issue": {
      post: {
        summary: "Issue pass (slot-aligned validity)",
        tags: ["Passes"],
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: "Created" } },
      },
    },
    "/api/passes/{code}": {
      get: {
        summary: "Get pass (public, PII-trimmed)",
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
          200: { description: "OK" },
          403: { description: "Forbidden" },
        },
      },
    },
    "/api/checklogs": {
      get: {
        summary: "List logs (paginated)",
        tags: ["CheckLogs"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "{ logs, pagination }" } },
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
        summary:
          "CSV export (precedence: from/to > year+month > year > month > day)",
        tags: ["Reports"],
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "CSV" } },
      },
    },
  },
};

export default swaggerSpec;
