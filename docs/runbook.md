# Operational Runbook — PULSE Festival 2027

## Local Startup

1. Start Postgres & Redis: `docker compose up -d`
2. Apply migrations & seed: `pnpm db:migrate && pnpm db:seed`
3. Start dev servers: `pnpm dev` (`http://localhost:3000` & `http://localhost:4000`)

## Incident Playbooks

- **Redis Unavailable**: API automatically degrades to PostgreSQL `SELECT ... FOR UPDATE SKIP LOCKED` and surfaces a "Mode Terbatas" banner on `/admin`. Restore Redis container (`docker compose up -d redis`); connection auto-recovers.
- **`PAYMENT_AFTER_EXPIRY`**: Midtrans settlement arrived after a booking's 10-minute hold expired. The webhook processor marks `Payment.needsReview = true` without issuing duplicate tickets. Query `SELECT * FROM "Payment" WHERE "needsReview" = true` to process manual refund/re-issue.
- **QR Signing Key Rotation**: Set `QR_SIGNING_SECRET_PREVIOUS` to the retiring secret and `QR_SIGNING_SECRET` to the new secret. Scanner verifies against both during transition.
