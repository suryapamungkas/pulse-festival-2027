# Architecture — PULSE Festival 2027

## Monorepo Overview

- **`apps/web`**: Next.js App Router (TypeScript strict), Tailwind CSS v4 + CSS design tokens (`tokens.css`), Motion (`motion/react`), GSAP ScrollTrigger + Lenis (single-RAF synced), OGL WebGL shader hero, HiDPI Canvas 2,040-seat 2D seat map, lazy-loaded React Three Fiber (`@react-three/fiber` + `@react-three/drei` + `three`) 3D instanced 2,040-seat stadium & first-person seat POV, Socket.IO client, TanStack Query, Zustand, React Hook Form + Zod, `html5-qrcode`.
- **`apps/api`**: NestJS (TypeScript strict), Prisma ORM + PostgreSQL 16 (with partial unique index `booking_seat_one_active`), Redis 7 (atomic Lua seat locking + rate limiting + Socket.IO Redis adapter), BullMQ delayed expiry worker + 60s sweeper, Argon2id + JWT access/rotating httpOnly refresh cookies with reuse detection, Midtrans Snap Sandbox + SHA-512 webhook verifier, HMAC-SHA256 QR ticketing + atomic check-in.
- **`packages/shared`**: Single source of truth for Zod schemas, shared DTO types, Socket.IO event constants (`SOCKET_EVENTS`), booking limits, error codes, Rupiah formatting, and UTC → WIB (`Asia/Jakarta`) date utilities.

## Critical Data Flows

```mermaid
flowchart LR
  Web[Next.js Web] -->|REST + Bearer| Api[NestJS API]
  Web <-->|Socket.IO /realtime| Api
  Api -->|Lua HOLD/RELEASE| Redis[(Redis 7)]
  Api -->|Prisma TX + Partial Unique Index| Pg[(PostgreSQL 16)]
  Api -->|Delayed Expire Job| BullMQ[BullMQ Worker]
  Api <-->|Snap + SHA-512 Webhook| Midtrans[Midtrans Sandbox]
```
