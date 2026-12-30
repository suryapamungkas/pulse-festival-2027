# ASSETS.md — PULSE Festival 2027 & PULSE Cinema

Dokumentasi asal, lisensi, dan ukuran seluruh aset media, tekstur, dan model 3D yang digunakan di repositori ini (sesuai Aturan 7 & Bagian 10 PRD Studio 3D Pemesanan Tiket Bioskop).

Seluruh aset di bawah ini adalah **karya orisinal buatan sendiri / prosedural** di bawah lisensi proyek **MIT License** (Hak Cipta © 2026 Nur Hidayat Surya Pamungkas), tanpa nama, logo, atau materi berhak cipta dari jaringan bioskop atau studio film nyata.

---

## 1. Aset 3D & Video Studio Bioskop (PULSE Cinema)

| Aset                                                                            | Lokasi                                                 | Jenis                                                                                                            | Ukuran                    | Asal & Lisensi                                                                                   | Catatan Performa                                                                                                                                                     |
| ------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loop Layar Bioskop 2.39:1                                                       | `apps/web/public/videos/pulse-cinema-preview.mp4`      | Video MP4 (H.264 Main L3.1, `yuv420p`, `faststart`, muted, 960×402, 24 fps, 6,33 dtk)                            | **540.302 B (0,52 MB)**   | Orisinal buatan sendiri (komposisi `ffmpeg` dari karya visual orisinal PULSE Festival) — **MIT** | Diputar hanya pada kualitas Tinggi & Sedang; dijeda saat tab tersembunyi / di luar viewport / `prefers-reduced-motion`; nonaktif di kualitas Rendah (diganti poster) |
| Model Kursi 3D (Reguler, Sweetbox, Premiere, Kursi Roda) + Siluet Penonton      | `apps/web/src/components/cinema/cinema-seat-models.ts` | Geometri prosedural `THREE.BufferGeometry` (2 tingkat LOD: `high` & `low`)                                       | **0 B unduhan eksternal** | Orisinal buatan sendiri (prosedural Three.js) — **MIT**                                          | Di-render lewat `InstancedMesh` per kategori; anggaran segitiga terverifikasi unit test: **1.000–1.500** (`high`) & **300–500** (`low`)                              |
| Peta Normal PBR & Marka Studio (Karpet, Kain, Kulit, Akustik, EXIT, Kursi Roda) | `apps/web/src/components/cinema/cinema-textures.ts`    | Tekstur prosedural `THREE.CanvasTexture` deterministik (128×128 normal maps, 256×96 EXIT, 256×256 aksesibilitas) | **0 B unduhan eksternal** | Orisinal buatan sendiri (prosedural Canvas 2D) — **MIT**                                         | Dibuang (`dispose()`) saat unmount; zero network round-trip                                                                                                          |
| Slate Poster Cadangan Layar                                                     | `apps/web/src/components/cinema/ScreenVideo.tsx`       | Tekstur prosedural `THREE.CanvasTexture` (960×402)                                                               | **0 B unduhan eksternal** | Orisinal buatan sendiri — **MIT**                                                                | Ditampilkan instan sebelum poster film selesai dimuat atau saat offline                                                                                              |

**Total aset jaringan awal 3D Cinema:** **0,52 MB** (jauh di bawah anggaran PRD: maksimal 3 MB untuk HP kelas menengah dan 5 MB untuk laptop).

---

## 2. Aset Visual Publik (Konser & Poster Film PULSE Cinema)

| Aset                        | Lokasi                                            | Ukuran    | Asal & Lisensi                                          | Digunakan Untuk                                            |
| --------------------------- | ------------------------------------------------- | --------- | ------------------------------------------------------- | ---------------------------------------------------------- |
| Banner Utama                | `apps/web/public/images/event-banner.jpg`         | 877.791 B | Orisinal dihasilkan untuk PULSE Festival 2027 — **MIT** | Hero Konser & poster film _Gema Surabaya 2049_             |
| Panggung & Venue            | `apps/web/public/images/venue-stage.jpg`          | 909.637 B | Orisinal dihasilkan untuk PULSE Festival 2027 — **MIT** | Detail Konser & poster film _Bayang Malam di Kota Tua_     |
| Potret Artist Kira Vex      | `apps/web/public/images/artist-kira-vex.jpg`      | 766.678 B | Orisinal dihasilkan untuk PULSE Festival 2027 — **MIT** | Lineup Konser & poster film _Langkah Kecil Menuju Bintang_ |
| Potret Artist Monochrome    | `apps/web/public/images/artist-monochrome.jpg`    | 775.341 B | Orisinal dihasilkan untuk PULSE Festival 2027 — **MIT** | Lineup Konser & poster film _Batas Terakhir_               |
| Potret Artist Nusa Signal   | `apps/web/public/images/artist-nusa-signal.jpg`   | 776.130 B | Orisinal dihasilkan untuk PULSE Festival 2027 — **MIT** | Lineup Konser PULSE Festival 2027                          |
| Potret Artist Obsidian 808  | `apps/web/public/images/artist-obsidian-808.jpg`  | 802.763 B | Orisinal dihasilkan untuk PULSE Festival 2027 — **MIT** | Lineup Konser PULSE Festival 2027                          |
| Potret Artist Sora Void     | `apps/web/public/images/artist-sora-void.jpg`     | 815.982 B | Orisinal dihasilkan untuk PULSE Festival 2027 — **MIT** | Lineup Konser PULSE Festival 2027                          |
| Potret Artist Velvet Static | `apps/web/public/images/artist-velvet-static.jpg` | 821.723 B | Orisinal dihasilkan untuk PULSE Festival 2027 — **MIT** | Lineup Konser PULSE Festival 2027                          |
