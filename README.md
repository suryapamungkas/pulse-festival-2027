# PULSE Festival 2027

> Full-stack nocturnal neon-brutalist electronic music festival platform — combining 60fps WebGL/3D interactive experiences with a concurrency-safe real-time ticket booking engine.

**Author / Owner:** **Nur Hidayat Surya Pamungkas**  
**License:** [MIT License](./LICENSE)

---

## Key Features

### Immersive Front End (`apps/web`)

- **Neon-Brutalist Landing Page (`/`)**: Interactive OGL WebGL noise shader hero (`A01`) with automatic low-end/no-WebGL CSS fallback, staggered display title reveal (`A02`), server-time synced 3D flip countdown (`A03`), GSAP ScrollTrigger sticky horizontal lineup scroll (`A04`) + `clip-path` artist reveals (`A05`), interactive 3-day schedule tabs, venue showcase, 3D tilt ticket cards (`A06`), and accessible `grid-template-rows` FAQ accordion.
- **Live Event Detail (`/events/[slug]`)**: Dynamic SEO & Open Graph metadata per event, 3D tilt ticket category cards, and real-time seat quota updates via Socket.IO (`quota:updated`).
- **3-Mode Interactive Seat Map (`/events/[slug]/seats`)**:
  - **Level 1 (`Zona`)**: Interactive SVG arena zone overview.
  - **Level 2 (`2D Kursi`)**: HiDPI HTML5 Canvas rendering **2,040+ seats** smoothly at 60fps with 1×–8× zoom/pan (`A07`), single event delegation, spatial arrow-key navigation, screen reader announcements, color-blind-safe glyphs, and spring seat chips (`A08`).
  - **3D View (`3D Arena` + `POV Kursi`)**: Lazy-loaded **React Three Fiber v9 + Three.js + Drei v10** 3D tiered stadium rendering all 2,040 sculpted seats in 2 GPU draw calls (`InstancedMesh`), animated GLSL LED monolith stage, sloped stadium risers, direct 3D raycast seat selection, and smooth **First-Person POV ("Lihat dari Kursi Saya")** camera view facing the stage.
- **Checkout & Hold Timer (`/checkout/[bookingId]`)**: Server-synchronized animated SVG `stroke-dashoffset` 10-minute hold ring (`A10`), idempotent payment initiation (`Idempotency-Key`), and Midtrans Snap Sandbox integration.
- **Digital QR Tickets (`/account/tickets`)**: 3D flip pass with holographic foil shimmer (`A11`), high-contrast scannable QR code on the clean back face, high-brightness fullscreen gate scan mode, and automatic QR deactivation once checked in.
- **Admin Dashboard & Gate Scanner (`/admin/*`)**: Role-guarded analytics dashboard with animated counters & growing revenue bar charts (`A12`), CRUD for events/sections/seat grids, cursor-paginated filterable orders, and mobile-ready QR camera scanner (`html5-qrcode`) with atomic green/yellow/red check-in feedback.

### Concurrency-Safe Back End (`apps/api`)

- **3-Layer Anti Double-Booking Engine**:
  1. Atomic all-or-nothing **Redis Lua scripts** (`HOLD_SEATS_LUA` / compare-and-delete `RELEASE_SEATS_LUA`).
  2. **PostgreSQL transactions + partial unique index** (`booking_seat_one_active ON "BookingSeat" ("eventSeatId") WHERE "isActive" = true`) with automatic `FOR UPDATE SKIP LOCKED` fallback if Redis degrades.
  3. **BullMQ delayed expiry worker** + resilient 60-second sweeper.
- **Real-Time Socket.IO (`/realtime`)**: Room-scoped `event:{eventId}` broadcasts (`seat:held`, `seat:released`, `seat:sold`, `quota:updated`, `seats:snapshot`), horizontal `@socket.io/redis-adapter`, client-side 75ms render batching, and 5s polling fallback.
- **Security & Payments**: Argon2id password hashing + common-password checks, JWT access tokens + rotating `httpOnly` refresh cookies with reuse detection, Redis rate limiting, Zod validation at every boundary, SHA-512 Midtrans webhook signature verification (`timingSafeEqual`) + `PAYMENT_AFTER_EXPIRY` incident protection, and HMAC-SHA256 signed QR tokens with dual-secret rotation + atomic SQL check-in.

---

## Tech Stack

| Layer             | Technologies                                                                                                                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Front End**     | Next.js 15 (App Router, TS Strict), Tailwind CSS v4 + CSS Variables, Motion (`motion/react`), GSAP + ScrollTrigger, Lenis, OGL, React Three Fiber v9 + Three.js + Drei v10, Zustand, TanStack Query, React Hook Form + Zod, Socket.IO Client, `html5-qrcode` |
| **Back End**      | NestJS 11 (TS Strict), Prisma ORM, PostgreSQL 16, Redis 7 (`ioredis`), BullMQ, Socket.IO + Redis Adapter, Argon2id, JWT, Pino, Midtrans Snap Sandbox                                                                                                         |
| **Monorepo & CI** | `pnpm` Workspaces, Turborepo, ESLint, Prettier, Vitest, Husky + lint-staged, Docker Compose, GitHub Actions                                                                                                                                                  |

---

## Monorepo Structure

```text
pulse-festival-2027/
├── apps/
│   ├── web/                # Next.js App Router frontend (2D + 3D R3F seat map, landing, checkout, tickets, admin)
│   └── api/                # NestJS API, Prisma schema/migrations/seed, Redis Lua locks, BullMQ, Socket.IO
├── packages/
│   ├── shared/             # Shared Zod schemas, DTO types, socket event constants, Rupiah & WIB utilities
│   └── config/             # Shared TypeScript presets
├── docs/
│   ├── architecture.md     # System overview & data flow diagram
│   ├── adr/                # Architecture Decision Records (double-booking prevention)
│   └── runbook.md          # Local startup & incident playbooks
├── docker-compose.yml      # Local PostgreSQL 16 & Redis 7 with healthchecks
├── .github/workflows/ci.yml
├── LICENSE                 # MIT License
└── README.md
```

---

## Quick Start (Local Development)

### Prerequisites

- Node.js `>= 20` (tested on Node 22 / 24)
- `pnpm` (`corepack enable` or `corepack pnpm`)
- Docker Desktop (for PostgreSQL 16 & Redis 7)

### 1. Clone & Configure Environment

```bash
git clone <your-github-repo-url>
cd pulse-festival-2027

# Copy example environment files (never commit real secrets)
cp .env.example .env
cp .env.example apps/api/.env
cp .env.example apps/web/.env.local
```

> On Windows PowerShell, use `Copy-Item .env.example .env` (and for `apps/api/.env`, `apps/web/.env.local`). Update `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `QR_SIGNING_SECRET` to strings of at least 16–32 characters.

### 2. Start Infrastructure & Install Dependencies

```bash
docker compose up -d
pnpm install
```

### 3. Migrate & Seed Database (2,040 Seats)

```bash
pnpm --filter @pulse/api prisma:generate
pnpm db:migrate
pnpm db:seed
```

### 4. Run Web & API

```bash
pnpm dev
```

- **Web App:** `http://localhost:3000`
- **API & Socket.IO:** `http://localhost:4000/api/v1`

---

## Verification & Concurrency Tests

```bash
pnpm lint               # ESLint across all packages
pnpm typecheck          # TypeScript strict check across all packages
pnpm test               # Unit tests (@pulse/shared, @pulse/api, @pulse/web)
pnpm test:concurrency   # 5 mandatory concurrency scenarios (A–E, 500 parallel holds -> 0 double-bookings)
pnpm build              # Production builds for shared, API, and Next.js web
```

---

## Seeded Local Accounts (`apps/api/prisma/seed.ts`)

| Role                          | Email                | Password          |
| ----------------------------- | -------------------- | ----------------- |
| `ADMIN`                       | `admin@pulse2027.id` | `PulseAdmin2027!` |
| `STAFF` (Scanner)             | `staff@pulse2027.id` | `PulseStaff2027!` |
| `USER` (2 seeded VIP tickets) | `user@pulse2027.id`  | `PulseUser2027!`  |

---

## Documentation

- [System Architecture](./docs/architecture.md)
- [ADR-0001: Layered Atomic Double-Booking Prevention](./docs/adr/0001-double-booking-prevention.md)
- [Operational Runbook](./docs/runbook.md)

---

## Author & Owner

**Nur Hidayat Surya Pamungkas**

## License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details.
