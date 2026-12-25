# AUDIT.md — Fase 0: Audit Repositori untuk Studio 3D Pemesanan Tiket Bioskop (PULSE Cinema)

**Tanggal Audit:** 24 Desember 2026  
**Acuan:** `PRD Studio 3D Pemesanan Tiket Bioskop.md` (Versi 1.0, 22 Desember 2026)  
**Cakupan Fase 0:** Audit penuh tanpa mengubah kode aplikasi, skema database, ataupun dependensi.

---

## 1. Ringkasan Eksekutif & Verifikasi Kondisi Saat Ini (Bagian 2 PRD)

Aplikasi saat ini adalah monorepo full-stack **PULSE Festival 2027** (mode konser) yang berjalan di **Next.js 15 (React 19) + React Three Fiber v9 + Drei v10 + NestJS 11 + Prisma (PostgreSQL 16) + Redis 7 + BullMQ + Socket.IO + Midtrans Snap Sandbox**.

Seluruh fitur dan masalah yang disebutkan di Bagian 2 PRD telah diverifikasi langsung pada kode sumber dan render live di `http://localhost:3001/events/pulse-festival-2027/seats`:

| Temuan PRD Bagian 2                                                           | Status Verifikasi | Bukti Kode & Observasi Live                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tampilan Zona, 2D Kursi (2.040 kursi), dan 3D Arena                           | **Terverifikasi** | `SeatMapExperience.tsx` memuat 3 mode (`sections` → `SeatMapZonesSvg`, `seats` → `SeatMapCanvas`, `3d` → lazy `SeatMap3D`). Event utama `pulse-festival-2027` memiliki 2.040 kursi (4 zona: VIP 240, Pit A 600, Pit B 600, Tribun 600).                                                                                           |
| Preset kamera Arena 360°, Dari Panggung, POV Kursi, Reset                     | **Terverifikasi** | `SeatMap3D.tsx` & `CameraRig3D.tsx` dengan `OrbitControls`, lerp posisi/target, dan dukungan `prefers-reduced-motion`.                                                                                                                                                                                                            |
| Maksimal 6 kursi, panel ringkasan, status real-time, validasi harga di server | **Terverifikasi** | `MAX_SEATS_PER_BOOKING = 6` di `@pulse/shared`, `SeatSelectionSidebar.tsx`, Socket.IO `/realtime` (`LIVE REAL-TIME`), dan kalkulasi total murni di `BookingsService.createBooking()` (klien hanya mengirim `{ eventId, seatIds }`).                                                                                               |
| **Masalah 1:** Tepi objek bergerigi                                           | **Terverifikasi** | `SeatMap3D.tsx` memakai `gl={{ antialias: !lowTier }}` & `dpr={lowTier ? [1, 1] : [1, Math.min(maxDpr, 1.75)]}` tanpa post-processing MSAA. Pada browser audit (`1440×900`), backing buffer `<canvas>` berukuran `790×448` (DPR efektif `≈ 1`). Di `useDeviceCapability.ts`, perangkat dengan `cores <= 4                         |     | mem <= 4` langsung mematikan antialiasing total. |
| **Masalah 2:** Kursi berupa kotak berwarna datar                              | **Terverifikasi** | `InstancedSeats3D.tsx` memakai dua primitif `<boxGeometry>` datar (`[0.42, 0.16, 0.42]` dudukan + `[0.42, 0.44, 0.1]` sandaran = **24 segitiga/kursi**), tanpa sandaran tangan, tempat gelas, lekukan ergonomis, atau tekstur kain/kulit.                                                                                         |
| **Masalah 3:** Panggung & neon minim pendar serta kedalaman                   | **Terverifikasi** | `ArenaStage3D.tsx` memakai `<meshBasicMaterial>` polos tanpa `@react-three/postprocessing` (`Bloom`, `Vignette`, `ACES`), tanpa `RectAreaLight`, dan tanpa `ContactShadows` / baked lightmap.                                                                                                                                     |
| **Masalah 4:** Zona yang tidak dipilih nyaris hitam                           | **Terverifikasi** | `InstancedSeats3D.tsx` mengatur kursi non-aktif ke `palette.elevated` (`#14141c`, luminansi `< 1%`) sehingga saat filter `VIP MONOLITH` aktif, kursi `PIT A/B` dan `TRIBUN` hampir gelap total.                                                                                                                                   |
| **Masalah 5:** Penanda kursi terpilih sewarna dengan zona VIP                 | **Terverifikasi** | `InstancedSeats3D.tsx` memakai `palette.lime` (`#C6FF3D`) untuk highlight & suar neon kursi terpilih — identik dengan warna zona `VIP MONOLITH` (`#C6FF3D`).                                                                                                                                                                      |
| **Masalah 6:** Kanvas 3D terpotong di bawah layar ≤ 1080p                     | **Terverifikasi** | `#pulse-arena-3d-canvas` memakai `h-[56dvh] min-h-[420px]`. Pada viewport `1440×900`, posisi kanvas dimulai di `y = 350.4px` sampai `854.4px` sehingga legenda bawah (`~65px`) terpotong di bawah fold (`> 900px`). Pada mobile `360×800`, panel ringkasan bertumpuk jauh di bawah kanvas (`y = 1315.7px`), bukan _bottom sheet_. |
| **Masalah 7:** Label teknis `R3F WEBGL` tampil ke pengguna                    | **Terverifikasi** | `SeatMap3D.tsx` baris 378 menampilkan secara eksplisit: `2.040 KURSI 3D · R3F WEBGL`.                                                                                                                                                                                                                                             |

---

## 2. Struktur Monorepo & Peta Komponen

```text
pulse-festival-2027/
├── packages/
│   ├── config/                        # tsconfig preset (base, nextjs, nestjs)
│   └── shared/src/
│       ├── constants.ts               # API_PREFIX, MAX_SEATS_PER_BOOKING=6, DEFAULT_HOLD_TTL_SECONDS=600, enums
│       ├── schemas.ts                 # Zod schemas (auth, createBooking, admin CRUD, checkin, webhook)
│       ├── socket-events.ts           # REALTIME_NAMESPACE="/realtime", event names & payload types
│       ├── types.ts                   # DTOs (EventDetail, SeatMapItem, EventSeatsSnapshot, BookingDetail, TicketItem)
│       └── utils.ts                   # formatRupiah, formatWib*, calculateSeatsTotal, booking state transitions
├── apps/
│   ├── web/src/
│   │   ├── app/
│   │   │   ├── (public)/page.tsx                        # Landing page konser (SSR + Showcase fallback)
│   │   │   ├── (public)/events/[slug]/page.tsx          # Detail event konser
│   │   │   ├── (checkout)/events/[slug]/seats/page.tsx  # Halaman Denah Kursi konser (SSR snapshot)
│   │   │   ├── (checkout)/checkout/[bookingId]/page.tsx # Checkout, hold timer SVG, Midtrans Snap / Sandbox
│   │   │   ├── (account)/account/tickets/page.tsx       # E-tiket 3D flip + QR fullscreen
│   │   │   ├── (auth)/login & register                  # Autentikasi akun
│   │   │   └── admin/*                                  # Dashboard, CRUD event/section, orders, QR scanner
│   │   ├── components/seatmap/
│   │   │   ├── SeatMapExperience.tsx    # Orkestrator 3 mode (Zona | 2D Kursi | 3D Arena), socket, checkout
│   │   │   ├── SeatMapZonesSvg.tsx      # Level 1 SVG zona arena
│   │   │   ├── SeatMapCanvas.tsx        # Level 2 HTML5 Canvas 2D (pan/zoom 1×–8×, keyboard panah+Spasi/Enter)
│   │   │   ├── SeatSelectionSidebar.tsx # Ringkasan kursi terpilih, tombol POV 3D, CTA checkout
│   │   │   ├── SeatMap3D.tsx            # Lazy-loaded R3F Canvas, toolbar kamera, HUD inspektor, WebGL fallback
│   │   │   ├── ArenaStage3D.tsx         # Panggung konser, shader LED GLSL, laser cone, riser zona
│   │   │   ├── InstancedSeats3D.tsx     # 2× InstancedMesh (cushion + backrest) + beacon kursi terpilih
│   │   │   ├── CameraRig3D.tsx          # OrbitControls + transisi lerp + mode POV
│   │   │   └── seat-3d-layout.ts        # Pemetaan koordinat 2D -> 3D, elevasi, pose kamera, estimasi jarak
│   │   ├── hooks/
│   │   │   ├── useSeatSocket.ts         # Singleton Socket.IO per tab, batch 75ms, polling fallback 5 dtk
│   │   │   ├── useDeviceCapability.ts   # Deteksi WebGL, cores/RAM, 2s rAF FPS probe (<40fps -> lowTier)
│   │   │   └── useReducedMotion.ts      # prefers-reduced-motion listener
│   │   ├── stores/
│   │   │   ├── seatmap-store.ts         # Zustand state: seatsById, seatOrder, selectedSeatIds, activeSectionId
│   │   │   ├── auth-store.ts            # Zustand sesi auth (accessToken in-memory, refresh via httpOnly cookie)
│   │   │   └── toast-store.ts           # Notifikasi toast
│   │   └── lib/
│   │       ├── api-client.ts            # Fetch wrapper, auto-refresh 401, ApiClientError
│   │       ├── public-data.ts           # SSR loader dengan timeout & degradasi aman ke Showcase Mode
│   │       └── showcase-fallback.ts     # Data fallback offline (2 event konser)
│   └── api/src/
│       ├── infra/                       # env.ts (Zod), prisma.service.ts, redis.service.ts (Lua), midtrans.service.ts, ticket-crypto.ts, logger.ts
│       ├── common/                      # JwtAuthGuard, RolesGuard, RateLimitGuard, ZodValidationPipe, ApiExceptionFilter
│       └── modules/
│           ├── auth/                    # Argon2id + JWT access + rotating httpOnly refresh cookie
│           ├── events/                  # GET /health, /server-time, /events, /events/:slug, /events/:id/seats
│           ├── bookings/                # POST /bookings, GET /bookings/:id, DELETE /bookings/:id + BookingExpiryService (BullMQ + sweeper)
│           ├── payments/                # POST /bookings/:id/pay, POST /payments/midtrans/webhook (SHA-512), sandbox simulator
│           ├── tickets/                 # GET /me/tickets, GET /tickets/:id/qr (HMAC-SHA256)
│           ├── realtime/                # Socket.IO /realtime gateway + @socket.io/redis-adapter
│           └── admin/                   # CRUD event/section, sales aggregate, orders cursor pagination, atomic QR check-in
```

---

## 3. Alur Data Kursi (End-to-End)

1. **Basis Data (`apps/api/prisma/schema.prisma`):**
   - `Event` → `Section (name, price: Int, color)` → `EventSeat (row, number, x, y, status: AVAILABLE | SOLD | BLOCKED)`.
   - `Booking (userId, eventId, status, total, expiresAt)` → `BookingSeat (bookingId, eventSeatId, priceAtBook, isActive)` → `Ticket (bookingSeatId, checkedInAt, checkedInBy)`.
   - `Payment (bookingId, midtransOrderId, idempotencyKey, status, grossAmount, rawPayload, needsReview, paidAt)`.
2. **Muat Awal SSR (`apps/web/src/app/(checkout)/events/[slug]/seats/page.tsx`):**
   - Memanggil `fetchEventSeatsData(slug)` → `GET /api/v1/events/:slug` lalu `GET /api/v1/events/:id/seats`.
   - `EventsService.getEventSeats()` menjalankan 1 pass paralel: query `Section`, query `EventSeat`, dan `getHeldSeatIds()` (gabungan Redis SCAN `seat:{eventId}:*` + DB `BookingSeat` aktif `PENDING` belum kedaluwarsa).
   - Mengembalikan `EventSeatsSnapshot` (tanpa informasi pemilik hold) ke `SeatMapExperience`, yang langsung menghidrasi `useSeatMapStore`.
3. **Sinkronisasi Klien & Pemilihan Kursi:**
   - `SeatMapZonesSvg` (L1), `SeatMapCanvas` (L2), `SeatMap3D` (3D), dan `SeatSelectionSidebar` seluruhnya membaca & menulis ke **satu sumber state** (`useSeatMapStore`).
   - Status "Dipilih" murni berada di memori klien (`selectedSeatIds`) sampai pengguna menekan **Lanjut ke Checkout**.
4. **Penguncian Kursi (`POST /api/v1/bookings`):**
   - Klien mengirim `{ eventId, seatIds }` (tanpa nominal harga).
   - Server memvalidasi kepemilikan kursi di event, status `AVAILABLE`, batas `MAX_SEATS_PER_BOOKING`, menghitung total murni dari `Section.price`, mengunci kursi secara atomik, menjadwalkan kedaluwarsa 600 detik, dan menyiarkan `seat:held` + `quota:updated`.
   - Klien diarahkan ke `/checkout/[bookingId]`.
5. **Pembayaran & Tiket (`PaymentsService` & `TicketsService`):**
   - `POST /api/v1/bookings/:id/pay` memakai `Idempotency-Key` dan membuat transaksi Midtrans Snap.
   - Webhook `POST /api/v1/payments/midtrans/webhook` memverifikasi SHA-512 (`timingSafeEqual`), mencocokkan `gross_amount`, mengunci baris `Booking` dengan `SELECT ... FOR UPDATE`, menandai `Booking=PAID` + `EventSeat=SOLD`, menerbitkan `Ticket` secara batch idempoten (`createMany` + `skipDuplicates`), melepas kunci Redis, dan menyiarkan `seat:sold` + `quota:updated`.
   - Edge case `PAYMENT_AFTER_EXPIRY` ditangani aman dengan flag `needsReview = true` tanpa mengambil kursi yang sudah dilepas.

---

## 4. Mekanisme Real-Time, Penguncian Kursi & Keamanan Harga

| Lapisan                                                 | Implementasi Saat Ini                                                                                                                                                                                                                                                                                        | Status & Catatan Audit                                                                                                                                                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Lapis 1: Redis Lua Atomik**                           | `HOLD_SEATS_LUA` (`EXISTS` semua kunci → `SET EX 600`) & `RELEASE_SEATS_LUA` (compare-and-delete oleh `bookingId`) di `redis.service.ts`.                                                                                                                                                                    | **Aman & teruji konkurensi** (500 hold paralel → 0 double-booking). _Catatan:_ Lua berhenti di konflik **pertama** (`{0, KEYS[i]}`), sehingga hanya mengembalikan 1 `conflictSeatId` bila >1 kursi bentrok serentak. |
| **Lapis 2: PostgreSQL Partial Unique Index + Fallback** | Index SQL `booking_seat_one_active ON "BookingSeat" ("eventSeatId") WHERE "isActive" = true` + transaksi `FOR UPDATE SKIP LOCKED` saat Redis degraded.                                                                                                                                                       | **Sangat solid.** Kompensasi `finally` melepas kunci Redis jika transaksi DB gagal.                                                                                                                                  |
| **Lapis 3: Kedaluwarsa Hold**                           | BullMQ queue `booking-expiry` (delay = `HOLD_TTL_SECONDS * 1000` = 10 menit) + sweeper cadangan tiap 60 detik (`expiresAt < now - 30s`). `GET /bookings/:id` juga proaktif mengecek `expiresAt <= now`.                                                                                                      | **Solid.** Durasi hold saat ini sudah **10 menit** (`600` detik), selaras dengan PRD Bagian 5 #6.                                                                                                                    |
| **Real-Time Broadcast**                                 | Socket.IO namespace `/realtime` + `@socket.io/redis-adapter`, room `event:{eventId}`. Event: `seats:snapshot` (saat join/reconnect), `seat:held`, `seat:released`, `seat:sold`, `quota:updated`. Klien `useSeatSocket.ts` mem-batch pembaruan tiap 75ms dan otomatis fallback polling 5 detik jika terputus. | **Solid.** Latensi lokal `< 200ms` (memenuhi AC-04 `< 2 detik`).                                                                                                                                                     |
| **Rate Limiting**                                       | `RateLimitGuard` berbasis Redis (fallback in-memory): `POST /bookings` dibatasi **20 req/menit per user/IP**; `/auth/*` **10 req/menit**; `/admin/checkin` **120 req/menit**; default **100 req/menit**.                                                                                                     | **Memenuhi Bagian 11 PRD.**                                                                                                                                                                                          |
| **Integritas Harga**                                    | `createBookingSchema` tidak menerima field harga sama sekali; `BookingsService` selalu menjumlahkan `seat.section.price` di server dan menyimpannya ke `BookingSeat.priceAtBook` & `Booking.total`.                                                                                                          | **Memenuhi AC-12 PRD.**                                                                                                                                                                                              |

---

## 5. Audit Versi Dependensi

| Paket                         | Workspace      | Versi Deklarasi            | Versi Terpasang (`node_modules`) | Catatan Kompatibilitas PRD                                                                                                      |
| ----------------------------- | -------------- | -------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `next`                        | `apps/web`     | `^15.2.4`                  | `15.5.29`                        | App Router, TS strict                                                                                                           |
| `react` / `react-dom`         | `apps/web`     | `^19.0.0`                  | `19.3.1`                         | Masuk jalur **React 19** (PRD Bag. 10)                                                                                          |
| `three`                       | `apps/web`     | `^0.187.0`                 | `0.187.0`                        | **Penting:** `postprocessing@6.39.6` mensyaratkan `three >=0.168.0 <0.188.0`. Pertahankan di `0.187.x`.                         |
| `@react-three/fiber`          | `apps/web`     | `^9.8.2`                   | `9.8.2`                          | Sesuai PRD (R3F v9 untuk React 19)                                                                                              |
| `@react-three/drei`           | `apps/web`     | `^10.7.9`                  | `10.7.9`                         | Sesuai PRD (Drei v10; menyediakan `PerformanceMonitor`, `ContactShadows`, `OrbitControls`)                                      |
| `@react-three/postprocessing` | `apps/web`     | _Belum terpasang_          | `NOT_INSTALLED`                  | Tersedia `3.2.2` di npm (`peerDeps: react ^19, @react-three/fiber >=9.7.0, postprocessing ^6.36.0`) — **siap pasang di Fase 3** |
| `postprocessing`              | `apps/web`     | _Belum terpasang_          | `NOT_INSTALLED`                  | Tersedia `6.39.6` di npm (`peerDeps: three >=0.168.0 <0.188.0`) — **siap pasang di Fase 3**                                     |
| `socket.io-client`            | `apps/web`     | `^4.8.1`                   | `4.8.4`                          | Selaras dengan `socket.io` backend `4.8.4`                                                                                      |
| `zustand`                     | `apps/web`     | `^5.0.3`                   | `5.1.0`                          | State management ringan                                                                                                         |
| `motion` / `gsap` / `lenis`   | `apps/web`     | `^12.6` / `^3.12` / `^1.2` | `12.43.0` / `3.15.1` / `1.3.29`  | `gsap` & `lenis` sudah lazy-loaded                                                                                              |
| `tailwindcss`                 | `apps/web`     | `^4.0.17`                  | `4.3.5`                          | CSS Variables di `tokens.css` & `globals.css`                                                                                   |
| `@nestjs/core` / `common`     | `apps/api`     | `^11.0.12`                 | `11.2.12`                        | NestJS 11                                                                                                                       |
| `@prisma/client` / `prisma`   | `apps/api`     | `^6.5.0`                   | `6.19.3`                         | PostgreSQL 16                                                                                                                   |
| `ioredis` / `bullmq`          | `apps/api`     | `^5.6.0` / `^5.45.2`       | `5.11.1` / `5.81.6`              | Redis 7                                                                                                                         |
| `zod`                         | shared/api/web | `^3.24.2`                  | `3.25.76`                        | Validasi batas API & form                                                                                                       |
| `typescript` / `vitest`       | semua          | `^5.8.2` / `^3.0.9`        | `5.9.3` / `3.2.7`                | 21/21 unit test lulus saat ini                                                                                                  |

---

## 6. Performa & Baseline Saat Ini

### A. Ukuran Bundle Produksi (`next build`)

| Route                  | Route JS  | First Load JS | Catatan                                                 |
| ---------------------- | --------- | ------------- | ------------------------------------------------------- |
| `/`                    | `13.1 kB` | `189 kB`      | `< 200 kB`                                              |
| `/events/[slug]`       | `6.3 kB`  | `192 kB`      | `< 200 kB`                                              |
| `/events/[slug]/seats` | `11.8 kB` | `198 kB`      | `SeatMap3D` di-lazy-load (`next/dynamic`, `ssr: false`) |
| Shared JS              | —         | `103 kB`      | Next.js + React 19 runtime                              |

### B. Metrik Adegan 3D Saat Ini (`SeatMap3D` — 2.040 Kursi Konser)

| Metrik                              | Baseline Konser Saat Ini                                                                                                                 | Target Bioskop PRD (Laptop / HP)                                       | Catatan                                                                                                                                                                                |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Jumlah kursi 3D                     | 2.040 kursi                                                                                                                              | 192 (Reguler) / 40 (Premiere)                                          | Jumlah kursi bioskop ~10× lebih sedikit → ruang geometri per kursi jauh lebih lega                                                                                                     |
| Segitiga per kursi                  | **24 segitiga** (2 kotak polos)                                                                                                          | 1.000–1.500 / 300–500                                                  | Perlu model kursi ergonomis (sandaran tangan, tempat gelas, sofa sweetbox, recliner)                                                                                                   |
| Total segitiga per frame            | **~49.282 segitiga**                                                                                                                     | ≤ 600.000 / ≤ 250.000                                                  | Dengan 192 kursi × 1.200 tri ≈ 230k tri (laptop) & × 400 tri ≈ 77k tri (HP) — sangat aman di bawah anggaran                                                                            |
| Draw call                           | **31–43 draw call** (2 untuk 2.040 kursi + ~29 arena + 0–12 beacon)                                                                      | ≤ 100 / ≤ 60                                                           | Sangat aman dengan `InstancedMesh` per kategori (3–4 kategori = 3–8 draw call)                                                                                                         |
| Lampu real-time                     | **5 lampu** (`1 ambient + 1 dir + 3 point`)                                                                                              | **Maks 4** (`1 hemi + 1 RectAreaLight + 2 wall`)                       | Wajib dipangkas & pakai `RectAreaLightUniformsLib.init()` pada studio bioskop                                                                                                          |
| Frameloop                           | `always` (hanya jeda saat offscreen/tab hidden)                                                                                          | `demand` saat idle/tab hidden + hentikan video                         | Perlu dioptimalkan di adegan bioskop                                                                                                                                                   |
| Aset 3D awal (GLB/tekstur/video)    | `0 KB` (semua prosedural)                                                                                                                | ≤ 5 MB / ≤ 3 MB                                                        | Wajib jaga ukuran aset prosedural/GLB + video layar tetap ringan & terdokumentasi di `ASSETS.md`                                                                                       |
| Viewport & Layout Live (`1440×900`) | `#pulse-arena-3d-canvas` `791×448–801×504px` (`y: 350..854px`), legenda bawah terpotong; `0` error konsol, `0` error jaringan (`33` req) | Tinggi kanvas `clamp(420px, 70vh, 720px)`, mobile `360px` bottom sheet | Pada `360×800`, tidak ada overflow horizontal (`0` elemen meluap), namun panel ringkasan masih bertumpuk di bawah (`y = 1315px`), belum berupa bottom sheet                            |
| FPS rAF live                        | _Tidak dapat diukur lewat `page.evaluate` di sandbox browser bawaan_                                                                     | ≥ 55 FPS (laptop) / ≥ 30 FPS (HP)                                      | Saat Fase 2–5, perlu instrumentasi overlay/telemetry FPS opt-in (mis. query `?perf=1` atau unit/HUD metrik internal dev) agar bukti angka FPS dapat direkam secara otomatis dan akurat |

---

## 7. Bagian PRD yang Bertentangan atau Memerlukan Penyesuaian dengan Kode Saat Ini

Sesuai Aturan 3 & 8 PRD, seluruh perbedaan antara PRD dan kode saat ini dilaporkan di bawah ini sebelum menulis kode:

### C-01. Model Data Konser (`Event/Section/EventSeat`) vs Domain Bioskop (`City/Cinema/Movie/Showtime/StudioLayout`)

- **Kondisi kode:** `Booking`, `BookingSeat`, `Ticket`, `Payment`, `RealtimeGateway`, dan `RedisService` semuanya terikat ke `Event.id` dan `EventSeat.sectionId` (`Section.price` statis).
- **Kebutuhan PRD (Bag. 4 & 10):** Membutuhkan pemilihan `Kota → Bioskop → Film (rating LSF) → Tanggal → Jam Tayang (Showtime)` dan denah studio berbasis konfigurasi (`StudioLayout` dengan dimensi layar, jarak baris, undakan, kategori `regular/sweetbox/premiere/wheelchair`, dan `pairId`), serta harga dinamis per `(kota, kategori, tipe hari + hari libur)`.
- **Solusi yang diusulkan (tanpa mengubah alur pembayaran & tanpa merusak konser):**
  - Tambahkan tabel bioskop baru (`Cinema`, `Studio`, `Movie`, `Showtime`, `Holiday`, `CinemaPricingRule`) serta kolom opsional non-breaking di model yang ada (`Event.type: CONCERT | CINEMA`, `EventSeat.category`, `EventSeat.pairId`, `EventSeat.studioSeatKey`).
  - Setiap `Showtime` memetakan 1-ke-1 ke sebuah `Event` internal (`type = CINEMA`), sehingga `Booking`, `BookingSeat`, `Payment`, `Ticket`, Midtrans webhook, HMAC-SHA256 QR, dan Socket.IO `/realtime` bekerja **otomatis tanpa menduplikasi atau mengubah logika pembayaran**.
  - `BookingsService` hanya memperluas sumber harga: untuk `CINEMA`, harga dihitung di server dari `CinemaPricingRule(city, category, dayType(showtime.startAt, holidays))` (mengabaikan total dari klien, AC-12).

### C-02. Harga Sweetbox "Per Pasang" vs Batas Maksimal 6 Kursi (Bagian 4 vs FR-11)

- **Kondisi kode:** `BookingSeat.priceAtBook` dan `calculateSeatsTotal` menjumlahkan harga per kursi individual; `createBookingSchema` membatasi `seatIds.length <= 6`.
- **Konflik PRD:** Tabel Bagian 4 menulis harga Sweetbox **per pasang** (contoh Surabaya Senin–Kamis `Rp 80.000 / pasang`), sementara FR-11 & AC-07 menyatakan Sweetbox dipilih & dibatalkan berpasangan dan **dihitung 2 kursi** terhadap batas 6 kursi.
- **Penyesuaian yang diusulkan:** 1 pasang Sweetbox direpresentasikan sebagai 2 `EventSeat` dengan `pairId` identik (mis. `L1-L2`). Masing-masing kursi menyimpan `priceAtBook = hargaPasang / 2` (mis. `40.000` × 2 = `80.000`, seluruh harga contoh di Bagian 4 genap habis dibagi 2!). Selain itu, server memvalidasi bahwa bila 1 kursi pasangan dikirim di `seatIds`, pasangannya wajib ikut disertakan (mencegah pemesanan setengah sofa via API langsung).

### C-03. Penanganan Konflik Penguncian Kursi & Saran Pengganti (Bagian 5 #7 vs `HOLD_SEATS_LUA`)

- **Kondisi kode:** `HOLD_SEATS_LUA` di `apps/api/src/infra/redis.service.ts` langsung `return {0, KEYS[i]}` pada kursi bentrok pertama. Jika pengguna memilih 3 kursi dan 2 kursi bentrok sekaligus, server hanya melaporkan 1 `conflictSeatId` pertama. Selain itu, UI saat ini hanya melepas kursi bentrok + toast umum, belum menyarankan kursi pengganti terdekat.
- **Catatan Aturan 3 PRD:** Karena mengubah skrip Lua menyentuh mekanisme penguncian kursi, perubahan `HOLD_SEATS_LUA` agar mengumpulkan seluruh kursi bentrok (`conflicts[]`) **hanya akan dilakukan bila Anda menyetujui** (alternatif tanpa ubah Lua: tetap gunakan skrip Lua saat ini untuk 1 kursi konflik pertama, lalu lengkapi detail pesan `"Kursi C8 baru saja diambil. Pilih kursi pengganti."` dan rekomendasi pengganti terdekat di klien/response).

### C-04. Enum `SeatStatus` (`BLOCKED` vs `disabled`, `HELD` vs `locked`) & Kategori `wheelchair`

- **Kondisi kode:** Prisma `SeatStatus` = `AVAILABLE | SOLD | BLOCKED`, dan 2D/3D saat ini menggabungkan `BLOCKED` dengan `SOLD`.
- **Kebutuhan PRD (Bag. 8 & 10):** Membedakan `sold` (abu-abu gelap + siluet penonton / silang) dari `disabled` (semi-transparan / garis), serta `wheelchair` (ruang biru + simbol kursi roda, mengikuti harga Reguler).
- **Penyesuaian yang diusulkan:** Petakan `BLOCKED` di DB menjadi status `disabled` di lapisan bioskop (terpisah secara visual dari `SOLD`), dan petakan `HELD` di API menjadi `locked` di UI/DTO bioskop — tanpa merusak enum konser yang sudah ada.

### C-05. Autentikasi Sebelum Checkout (Bagian 5 PRD vs `JwtAuthGuard`)

- **Kondisi kode:** `POST /api/v1/bookings` mensyaratkan akun login (`JwtAuthGuard`). Pengguna tamu yang menekan _Lanjut ke Checkout_ diarahkan ke `/login?redirect=...`.
- **Implikasi pada alur bioskop:** Jika pengguna belum login lalu pindah ke `/login`, kita perlu menyimpan sementara `selectedSeatIds` + `ageConfirmed` di `sessionStorage` (hanya ID kursi non-sensitif, **bukan** token auth) agar setelah login mereka langsung kembali ke denah/checkout tanpa kehilangan kursi pilihan.

### C-06. Bug Script `dev` pada `apps/api/package.json`

- **Temuan audit:** `"dev": "tsx watch src/main.ts"` gagal saat runtime NestJS karena `tsx` (esbuild) tidak memancarkan `emitDecoratorMetadata` (`BookingsService.expiryService` menjadi `undefined`). Saat ini backend berjalan stabil lewat `pnpm --filter @pulse/api build && pnpm --filter @pulse/api start`. Disarankan mengganti script `dev` menjadi `nest start --watch` pada Fase 1 agar pengembangan & pengujian lokal lancar.

### C-07. Ketentuan Warna & Styling (`AGENTS.md` vs Material 3D Bioskop)

- **Kondisi repo:** `AGENTS.md` 5.2 melarang warna hex mentah di JSX React UI dan mewajibkan CSS variables (`tokens.css`). Untuk material Three.js (`#7f1d1d` kain marun, cokelat kulit recliner, biru ruang kursi roda, dll.), seluruh konstanta warna UI akan ditaruh di `tokens.css` dan konstanta material 3D di file konfigurasi material terpisah (`cinema-materials.ts`), sehingga 0 hex mentah di komponen JSX.

---

## 8. Risiko Teknis & Mitigasi

| Risiko                                                          | Dampak        | Mitigasi Terencana                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Mode konser rusak saat menambah bioskop**                     | Tinggi        | Pisahkan rute (`/cinema` & `/cinema/showtimes/[id]/seats`) serta modul 3D/2D bioskop di folder terpisah (`components/cinema/*`), sementara seluruh kode konser (`events/*`, `components/seatmap/*`) tetap utuh + dijalankan tes regresi di tiap fase.                                                                                                                                       |
| **Penguncian/pembayaran terganggu**                             | Tinggi        | Gunakan jembatan 1-to-1 `Showtime ↔ Event` agar mesin lock Redis Lua + partial unique index + BullMQ + Midtrans webhook + QR HMAC-SHA256 tetap memakai jalur tunggal yang sudah lulus uji 500 hold paralel.                                                                                                                                                                                 |
| **Performa 3D & post-processing berat di HP kelas menengah**    | Sedang–Tinggi | Lazy-load seluruh modul 3D; pakai `<PerformanceMonitor>` 3 tingkat (`Tinggi`: DPR ≤ 2, multisampling 4, Bloom+Vignette+video; `Sedang`: DPR ≤ 1,5, tanpa multisampling; `Rendah`: matikan post-processing & video); pakai `frameloop="demand"` saat idle/tab hidden; jaga geometri kursi prosedural/GLB di 300–500 tri (LOD/low) & 1.000–1.500 tri (high) via `InstancedMesh` per kategori. |
| **Video layar memblokir autoplay atau membengkakkan aset awal** | Sedang        | Generate/gunakan klip pendek ringan (`< 1 MB`, `muted`, `loop`, `playsInline`, `preload="metadata"`) atau canvas/video prosedural berlisensi CC0/buatan sendiri dengan poster statis fallback, dicatat di `ASSETS.md`, dan jeda otomatis saat tab tersembunyi atau kualitas Rendah.                                                                                                         |
| **Konflik versi `three` dengan `postprocessing`**               | Sedang        | Kunci `three` pada `0.187.0` saat memasang `@react-three/postprocessing@^3.2.2` dan `postprocessing@^6.39.6` di Fase 3 agar peer dependency `three < 0.188.0` terpenuhi.                                                                                                                                                                                                                    |
| **Pengukuran FPS tidak terbaca di browser headless**            | Rendah–Sedang | Sediakan indikator/telemetry performa non-invasif (aktif hanya di mode debug/query `?perf=1`) yang menampilkan FPS real-time, jumlah draw call (`gl.info.render.calls`), segitiga (`gl.info.render.triangles`), dan tier kualitas agar mudah diverifikasi di screenshot dan tes perangkat.                                                                                                  |

---

## 9. Daftar Pertanyaan Konfirmasi Pemilik (Sebelum Masuk Fase 1)

Mohon konfirmasi untuk poin dari **Bagian 16 PRD** serta **2 keputusan arsitektur** dari hasil audit berikut (bila belum dijawab, saya akan mengikuti asumsi default):

1. **Posisi Bioskop terhadap Konser (Bag. 16):** Bioskop **berdampingan** dengan mode konser (rute baru `/cinema`, navigasi utama menambah tautan **Bioskop / PULSE Cinema**), mode konser tetap utuh? _(Asumsi: Berdampingan)_
2. **Durasi Kunci Kursi (Bag. 16):** Tetap mengikuti sistem saat ini yaitu **10 menit (600 detik)**? _(Asumsi: 10 menit)_
3. **Denah Studio (Bag. 16):** Memakai 2 denah contoh dari Bagian 4 (**Reguler 192 kursi + 8 pasang Sweetbox baris belakang + 2 ruang kursi roda**, dan **Premiere 40 kursi recliner**)? _(Asumsi: Ya, denah contoh Bagian 4)_
4. **Biaya Layanan (Bag. 16):** **Rp 0** secara default dengan dukungan konfigurasi `serviceFee` bernilai `0`? _(Asumsi: Ya, Rp 0 terkonfigurasi)_
5. **Konflik Kunci Kursi Multi-Kursi (Temuan C-03 & Aturan 3 PRD):** Bolehkah `HOLD_SEATS_LUA` di `apps/api/src/infra/redis.service.ts` ditingkatkan agar mengembalikan _seluruh_ `conflictSeatIds[]` sekaligus (bukan berhenti di kursi bentrok pertama), atau tetap biarkan skrip Lua tanpa perubahan? _(Asumsi: Biarkan Lua utuh kecuali Anda setujui peningkatan `conflictSeatIds[]`)_
6. **Perbaikan Script `dev` API (Temuan C-06):** Bolehkah memperbaiki `"dev"` di `apps/api/package.json` dari `tsx watch` menjadi `nest start --watch` pada Fase 1? _(Asumsi: Ya)_
