# Visitor Pass Management System (VPMS)

Node.js / Express 5 / MongoDB backend for digital visitor registration, appointment approvals, QR visitor passes, check-in/out, email OTP verification and CSV reports.

## Requirements

- Node.js 20.19+ (Node 22 LTS recommended)
- MongoDB Community Server or MongoDB Atlas
- npm

## Setup

```bash
cd server
npm install
cp .env.example .env
```

Edit `.env` and set `MONGO_URI` and a long random `JWT_SECRET`. For Gmail, use a Google App Password in `EMAIL_PASS`. When `EMAIL_USER` is empty, OTP codes are printed in the backend terminal for local development.

```bash
npm run seed
npm run dev
```

API health: `http://localhost:5000/api/health`  
Swagger: `http://localhost:5000/swagger`

## Seed accounts

| Role     | Email             | Password    |
| -------- | ----------------- | ----------- |
| Admin    | admin@vpms.com    | admin123    |
| Security | security@vpms.com | security123 |
| Employee | jane@vpms.com     | employee123 |
| Employee | bob@vpms.com      | employee123 |

Change seeded passwords and secrets before any non-local deployment.

## Main API routes

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/auth/hosts`
- `POST /api/otp/send`, `POST /api/otp/verify`
- `POST /api/appointments/pre-register`, `POST /api/appointments`, `GET /api/appointments`
- `PATCH /api/appointments/:id/approve|reject|revert|reschedule`, `PUT /api/appointments/:id/resubmit`
- `POST /api/passes/issue`, `GET /api/passes/:code`, `GET /api/passes/:code/pdf`, `PATCH /api/passes/:id/revoke`
- `POST /api/checklogs/scan`, `GET /api/checklogs`
- `GET /api/reports/summary`, `GET /api/reports/export`

Protected requests use `Authorization: Bearer <JWT>`. Public pre-registration uses `x-verification-token`; reverted appointment resubmission uses `x-resubmit-token`. Visitor photo uploads use multipart field `photo`.

## Security / role notes

- Admin and security can issue/revoke passes and view logs; only security can scan.
- Admin and employees can create/approve/reject/revert/reschedule appointments.
- OTP verification token lifetime is 30 minutes; OTP lifetime defaults to 10 minutes. Three incorrect attempts block that email for 30 minutes.
- API rate limits and Mongo operator sanitization are enabled.
- Configure HTTPS, secure SMTP credentials, backups, and production secrets before deployment.

## Frontend

The `server` folder contains the backend requested in the supplied technical specification. A React frontend is a separate implementation and is not included in this backend package.
