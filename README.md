# PULSE CINEMA — Studio 3D Pemesanan Tiket Bioskop

> Full-stack interactive 3D cinema studio seat booking platform for Surabaya & Jakarta — combining a realistic Three.js / React Three Fiber 3D auditorium (`FOV 60°` first-person seat view, 2.39:1 cinema screen, instanced Reguler / Sweetbox / Premiere / Wheelchair seating) with a concurrency-safe real-time ticket booking engine.

**Author / Owner:** **Nur Hidayat Surya Pamungkas**  
**License:** [MIT License](./LICENSE)

---

## Key Features

### Interactive Cinema Front End (`apps/web`)

- **PULSE Cinema Home & Showtime Catalog (`/`)**: City selector (**Surabaya** & **Jakarta** across 4 cinema branches and 8 studios), movie grid with LSF age rating badges (`SU`, `13+`, `17+`, `21+`), date & studio filter pills, live remaining-seat showtime buttons, and 3D Studio feature highlights.
- **3-Mode Studio Seat Selector (`/showtimes/[showtimeId]/seats`)**:
  - **3D Studio (`Studio 3D` + `Pandangan Kursi` POV)**: Lazy-loaded **React Three Fiber v9 + Three.js + Drei v10** tiered cinema hall with sloped stadium floor, cinema 2.39:1 screen with live looped preview video (`pulse-cinema-preview.mp4`), procedural PBR textures, `InstancedMesh` sculpted seats (Reguler, Sweetbox couple seats, Premiere electric recliners, Wheelchair accessible spots + companion seats), `Terang` / `Mode Nonton` lighting presets, automatic FPS quality scaling (`high` / `medium` / `low` + `prefers-reduced-motion`), and smooth **First-Person POV (`FOV 60°`)** with distance & viewing-angle metrics (`Jarak`, `Sudut`, `Dekat Layar` / `Sudut Ekstrem` badges).
  - **2D Kursi (`Denah 2D`)**: High-contrast accessible 2D auditorium seat grid with full arrow-key spatial navigation, color-blind-safe glyphs, orphan-seat warning toggle, sweetbox pair auto-selection, and "Rekomendasi Kursi" smart picker.
  - **Kategori**: Clear zone pricing breakdown by city & day type (`Senin–Kamis`, `Jumat`, `Sabtu/Minggu/Libur`).
  - **Mobile Bottom Sheet**: Touch-friendly collapsible seat summary & action bar verified down to `360px` width.
  - **Legacy Compatibility Redirects**: `/cinema` → `/` and `/cinema/showtimes/[showtimeId]/seats` → `/showtimes/[showtimeId]/seats`.
- **Checkout & Hold Timer (`/checkout/[bookingId]`)**: Server-synchronized animated SVG `stroke-dashoffset` 10-minute hold ring, LSF age-confirmation guard (`17+` / `21+`), idempotent payment initiation (`Idempotency-Key`), and Midtrans Snap Sandbox integration.
- **Digital QR Tickets (`/account/tickets`)**: 3D flip cinema pass with holographic foil shimmer, high-contrast scannable QR code on the clean back face, high-brightness fullscreen studio gate scan mode, and automatic QR deactivation once checked in.
- **Admin Dashboard, Showtime Manager & Studio QR Scanner (`/admin/*`)**: Role-guarded analytics dashboard (`/admin`), filterable Surabaya/Jakarta showtime occupancy list (`/admin/showtimes`), filterable order ledger (`/admin/orders`), and mobile-ready QR camera scanner (`/admin/scanner`, `html5-qrcode`) wired directly to cinema showtimes with atomic green/yellow/red check-in feedback.

### Concurrency-Safe Back End (`apps/api`)

- **3-Layer Anti Double-Booking Engine**:
  1. Atomic all-or-nothing **Redis Lua scripts** (`HOLD_SEATS_LUA` / compare-and-delete `RELEASE_SEATS_LUA`).
  2. **PostgreSQL transactions + partial unique index** (`booking_seat_one_active ON "BookingSeat" ("eventSeatId") WHERE "isActive" = true`) with automatic `FOR UPDATE SKIP LOCKED` fallback if Redis degrades.
  3. **BullMQ delayed expiry worker** + resilient 60-second sweeper.
- **Cinema Pricing & Integrity Guard**: Server-side price lookup by `(city, category, dayType)` with Indonesian holiday calendar, Sweetbox pair validation, wheelchair companion validation, and `ageConfirmed` validation for `17+` / `21+` films.
- **Real-Time Socket.IO (`/realtime`)**: Room-scoped `event:{eventId}` broadcasts (`seat:held`, `seat:released`, `seat:sold`, `quota:updated`, `seats:snapshot`), horizontal `@socket.io/redis-adapter`, client-side 75ms render batching, and 5s polling fallback.
- **Security & Payments**: Argon2id password hashing + common-password checks, JWT access tokens + rotating `httpOnly` refresh cookies with reuse detection, Redis rate limiting, Zod validation at every boundary, SHA-512 Midtrans webhook signature verification (`timingSafeEqual`) + `PAYMENT_AFTER_EXPIRY` incident protection, and HMAC-SHA256 signed QR tokens with dual-secret rotation + atomic SQL check-in.

---

## Tech Stack

| Layer             | Technologies                                                                                                                                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Front End**     | Next.js 15 (App Router, TS Strict), Tailwind CSS v4 + CSS Variables, Motion (`motion/react`), React Three Fiber v9 + Three.js + Drei v10, Zustand, React Hook Form + Zod, Socket.IO Client, `html5-qrcode` |
| **Back End**      | NestJS 11 (TS Strict), Prisma ORM, PostgreSQL 16, Redis 7 (`ioredis`), BullMQ, Socket.IO + Redis Adapter, Argon2id, JWT, Pino, Midtrans Snap Sandbox                                                       |
| **Monorepo & CI** | `pnpm` Workspaces, Turborepo, ESLint, Prettier, Vitest, Husky + lint-staged, Docker Compose, GitHub Actions                                                                                                |

---

## Monorepo Structure

```text
pulse-festival-2027/
├── apps/
│   ├── web/                # Next.js App Router frontend (PULSE Cinema catalog, 3D/2D Studio, checkout, QR tickets, admin)
│   └── api/                # NestJS API, Prisma schema/migrations/seed, Redis Lua locks, BullMQ, Socket.IO
├── packages/
│   ├── shared/             # Shared Zod schemas, Cinema layout/pricing/view-angle domain logic, DTO types, socket constants, Rupiah & WIB utilities
│   └── config/             # Shared TypeScript presets
├── docs/
│   ├── architecture.md     # System overview & data flow diagram
│   ├── adr/                # Architecture Decision Records (double-booking prevention)
│   └── runbook.md          # Local startup & incident playbooks
├── ASSETS.md               # Original media & procedural 3D asset provenance and budgets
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
git clone https://github.com/suryapamungkas/pulse-festival-2027.git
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

### 3. Migrate & Seed Database (4 Cinemas, 8 Studios, 32 Showtimes, 4,360 Seats)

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

## Production Deployment (Vercel + Railway / Render)

Because this monorepo contains a persistent NestJS + Socket.IO + BullMQ backend (`apps/api`) alongside a Next.js App Router frontend (`apps/web`), deploy them as two connected services:

### 1. Front End on Vercel (`apps/web`)

1. Import the GitHub repository on Vercel and select **Root Directory: `apps/web`** (`apps/web/vercel.json` builds `@pulse/shared` before `@pulse/web` automatically).
2. **Instant Showcase Mode:** Even before the backend API is deployed, `apps/web` safely degrades to an interactive read-only **Showcase Mode** (Cinema Catalog, 3D Studio + First-Person POV, 2D Seat Grid, Category Pricing) instead of throwing SSR errors.
3. **Connect Live Backend:** Once `apps/api` is live, set these Environment Variables on Vercel and redeploy:
   - `APP_URL=https://pulse-festival-2027.vercel.app`
   - `API_URL=https://<your-api-domain>`
   - `NEXT_PUBLIC_API_URL=https://<your-api-domain>`
   - `NEXT_PUBLIC_SOCKET_URL=https://<your-api-domain>`
   - `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY=<your-midtrans-sandbox-client-key>`

### 2. Back End on Railway or Render (`apps/api`)

- **Railway:** Create a project from this GitHub repo (uses [`railway.json`](./railway.json) + [`apps/api/Dockerfile`](./apps/api/Dockerfile)), add **PostgreSQL** and **Redis** services, link `DATABASE_URL` and `REDIS_URL`, set `NODE_ENV=production`, `APP_URL`, `API_URL`, `RUN_SEED_ON_BOOT=true`, plus 32+ character secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_SIGNING_SECRET`) and Midtrans Sandbox keys.
- **Render Blueprint:** Connect this repo as a **Blueprint** using [`render.yaml`](./render.yaml) — provisions PostgreSQL, Redis, and the Docker API service with `/api/v1/health` healthchecks automatically.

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

| Role                                       | Email                | Password          |
| ------------------------------------------ | -------------------- | ----------------- |
| `ADMIN`                                    | `admin@pulse2027.id` | `PulseAdmin2027!` |
| `STAFF` (Studio QR Scanner)                | `staff@pulse2027.id` | `PulseStaff2027!` |
| `USER` (2 seeded cinema tickets `E7`/`E8`) | `user@pulse2027.id`  | `PulseUser2027!`  |

---

## Documentation

- [System Architecture](./docs/architecture.md)
- [ADR-0001: Layered Atomic Double-Booking Prevention](./docs/adr/0001-double-booking-prevention.md)
- [Operational Runbook](./docs/runbook.md)
- [Media & 3D Assets (`ASSETS.md`)](./ASSETS.md)

---

## Author & Owner

**Nur Hidayat Surya Pamungkas**

## License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details.
