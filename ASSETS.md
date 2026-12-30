# ASSETS.md — PULSE CINEMA

Dokumentasi asal, lisensi, dan ukuran seluruh aset media, tekstur, dan model 3D yang digunakan di repositori **PULSE CINEMA**.

Seluruh aset di bawah ini adalah **karya orisinal buatan sendiri / prosedural** di bawah lisensi proyek **MIT License** (Hak Cipta © 2026 Nur Hidayat Surya Pamungkas), tanpa nama, logo, atau materi berhak cipta dari jaringan bioskop atau studio film nyata.

---

## 1. Aset 3D & Video Studio Bioskop (PULSE CINEMA)

| Aset                                                                            | Lokasi                                                 | Jenis                                                                                                            | Ukuran                    | Asal & Lisensi                                                      | Catatan Performa                                                                                                                                                     |
| ------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loop Layar Bioskop 2.39:1                                                       | `apps/web/public/videos/pulse-cinema-preview.mp4`      | Video MP4 (H.264 Main L3.1, `yuv420p`, `faststart`, muted, 960×402, 24 fps, 6,33 dtk)                            | **540.302 B (0,52 MB)**   | Orisinal buatan sendiri (komposisi `ffmpeg` visual PULSE) — **MIT** | Diputar hanya pada kualitas Tinggi & Sedang; dijeda saat tab tersembunyi / di luar viewport / `prefers-reduced-motion`; nonaktif di kualitas Rendah (diganti poster) |
| Model Kursi 3D (Reguler, Sweetbox, Premiere, Kursi Roda) + Siluet Penonton      | `apps/web/src/components/cinema/cinema-seat-models.ts` | Geometri prosedural `THREE.BufferGeometry` (2 tingkat LOD: `high` & `low`)                                       | **0 B unduhan eksternal** | Orisinal buatan sendiri (prosedural Three.js) — **MIT**             | Di-render lewat `InstancedMesh` per kategori; anggaran segitiga terverifikasi unit test: **1.000–1.500** (`high`) & **300–500** (`low`)                              |
| Peta Normal PBR & Marka Studio (Karpet, Kain, Kulit, Akustik, EXIT, Kursi Roda) | `apps/web/src/components/cinema/cinema-textures.ts`    | Tekstur prosedural `THREE.CanvasTexture` deterministik (128×128 normal maps, 256×96 EXIT, 256×256 aksesibilitas) | **0 B unduhan eksternal** | Orisinal buatan sendiri (prosedural Canvas 2D) — **MIT**            | Dibuang (`dispose()`) saat unmount; zero network round-trip                                                                                                          |
| Slate Poster Cadangan Layar                                                     | `apps/web/src/components/cinema/ScreenVideo.tsx`       | Tekstur prosedural `THREE.CanvasTexture` (960×402)                                                               | **0 B unduhan eksternal** | Orisinal buatan sendiri — **MIT**                                   | Ditampilkan instan sebelum poster film selesai dimuat atau saat offline                                                                                              |

**Total aset jaringan awal 3D Studio:** **0,52 MB** (di bawah anggaran maksimal 3 MB untuk HP kelas menengah dan 5 MB untuk laptop).

---

## 2. Poster Film Publik (`apps/web/public/images/`)

| Poster Film              | Lokasi                                                   | Ukuran    | Asal & Lisensi                                | Digunakan Untuk                                                 |
| ------------------------ | -------------------------------------------------------- | --------- | --------------------------------------------- | --------------------------------------------------------------- |
| Lentera Langit Nusantara | `apps/web/public/images/poster-lentera-langit.jpg`       | 877.791 B | Orisinal buatan sendiri untuk PULSE — **MIT** | Poster film _Lentera Langit Nusantara_ (SU) & gambar Open Graph |
| Frekuensi Senja          | `apps/web/public/images/poster-frekuensi-senja.jpg`      | 909.637 B | Orisinal buatan sendiri untuk PULSE — **MIT** | Poster film _Frekuensi Senja_ (13+)                             |
| Nocturne: Garis Merah    | `apps/web/public/images/poster-nocturne-garis-merah.jpg` | 815.982 B | Orisinal buatan sendiri untuk PULSE — **MIT** | Poster film _Nocturne: Garis Merah_ (17+)                       |
| Monolit Tengah Malam     | `apps/web/public/images/poster-monolit-tengah-malam.jpg` | 766.678 B | Orisinal buatan sendiri untuk PULSE — **MIT** | Poster film _Monolit Tengah Malam_ (21+)                        |
