# Architecture — PULSE CINEMA

## Monorepo Overview

- **`apps/web`**: Next.js 15 App Router (TypeScript strict), Tailwind CSS v4 + CSS design tokens (`tokens.css`), Motion (`motion/react`), lazy-loaded React Three Fiber v9 (`@react-three/fiber` + `@react-three/drei` + `three`) 3D instanced cinema studio with procedural PBR textures & first-person `FOV 60°` seat POV, accessible 2D auditorium seat grid, Socket.IO client, TanStack Query, Zustand, React Hook Form + Zod, and `html5-qrcode` studio gate scanner.
- **`apps/api`**: NestJS 11 (TypeScript strict), Prisma ORM + PostgreSQL 16 (cinema catalog, studios, showtimes, dynamic city/day-type pricing, and partial unique index `booking_seat_one_active`), Redis 7 (atomic Lua seat locking + rate limiting + Socket.IO Redis adapter), BullMQ delayed expiry worker + 60s sweeper, Argon2id + JWT access/rotating httpOnly refresh cookies with reuse detection, Midtrans Snap Sandbox + SHA-512 webhook verifier, HMAC-SHA256 QR ticketing + atomic check-in.
- **`packages/shared`**: Single source of truth for Zod schemas, shared DTO types, Cinema studio layout templates, viewing-angle & recommendation algorithms, dynamic pricing rules, Socket.IO event constants (`SOCKET_EVENTS`), booking limits, error codes, Rupiah formatting, and UTC → WIB (`Asia/Jakarta`) date utilities.

## Critical Data Flows

```mermaid
flowchart LR
  Web[Next.js Web · PULSE Cinema 3D] -->|REST + Bearer| Api[NestJS API]
  Web <-->|Socket.IO /realtime| Api
  Api -->|Lua HOLD/RELEASE| Redis[(Redis 7)]
  Api -->|Prisma TX + Partial Unique Index| Pg[(PostgreSQL 16)]
  Api -->|Delayed Expire Job| BullMQ[BullMQ Worker]
  Api <-->|Snap + SHA-512 Webhook| Midtrans[Midtrans Sandbox]
```
