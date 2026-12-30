import { z } from "zod";
import { COMMON_PASSWORDS, MAX_SEATS_PER_BOOKING } from "./constants";

export const passwordSchema = z
  .string()
  .min(8, "Kata sandi minimal 8 karakter.")
  .max(128, "Kata sandi maksimal 128 karakter.")
  .refine(
    (val) => !COMMON_PASSWORDS.has(val.toLowerCase()),
    "Kata sandi terlalu umum. Gunakan kombinasi yang lebih kuat.",
  );

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80, "Nama maksimal 80 karakter."),
  email: z.string().trim().email("Masukkan alamat email yang valid.").toLowerCase(),
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().email("Masukkan alamat email yang valid.").toLowerCase(),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

export const createBookingSchema = z
  .object({
    eventId: z.string().min(1, "ID event wajib diisi."),
    seatIds: z
      .array(z.string().min(1))
      .min(1, "Pilih minimal 1 kursi.")
      .max(MAX_SEATS_PER_BOOKING, `Maksimal ${MAX_SEATS_PER_BOOKING} kursi per pemesanan.`)
      .refine((ids) => new Set(ids).size === ids.length, "Daftar kursi mengandung duplikat."),
    ageConfirmed: z.boolean().optional(),
    /** Optional client total verified strictly against server tariff (AC-12). */
    expectedTotal: z.number().int().nonnegative().optional(),
  })
  .strict();

export const cinemaCatalogQuerySchema = z.object({
  city: z.enum(["surabaya", "jakarta"]).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.")
    .optional(),
});

export const createEventSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3, "Slug minimal 3 karakter.")
    .max(80)
    .regex(/^[a-z0-9-]+$/, "Slug hanya boleh huruf kecil, angka, dan tanda hubung."),
  title: z.string().trim().min(3, "Judul event minimal 3 karakter.").max(120),
  venue: z.string().trim().min(3, "Venue wajib diisi.").max(160),
  startAt: z.string().datetime({ message: "Format tanggal mulai harus ISO UTC." }),
  endAt: z.string().datetime({ message: "Format tanggal selesai harus ISO UTC." }),
  description: z.string().trim().min(10, "Deskripsi minimal 10 karakter.").max(2000),
  bannerUrl: z.string().trim().optional().nullable(),
  published: z.boolean().optional().default(false),
});

export const updateEventSchema = createEventSchema.partial();

export const createSectionSchema = z.object({
  name: z.string().trim().min(2, "Nama section minimal 2 karakter.").max(60),
  price: z
    .number()
    .int("Harga harus bilangan bulat Rupiah.")
    .min(10000, "Harga minimal Rp 10.000."),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Warna harus format hex 6 digit."),
  rows: z.number().int().min(1).max(40).optional(),
  seatsPerRow: z.number().int().min(1).max(60).optional(),
  offsetX: z.number().optional(),
  offsetY: z.number().optional(),
});

export const updateSectionSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  price: z.number().int().min(10000).optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
});

export const checkInSchema = z.object({
  token: z.string().trim().min(10, "Token QR tidak valid."),
  eventId: z.string().trim().min(1, "ID event scanner wajib dipilih."),
});

export const midtransWebhookSchema = z.object({
  order_id: z.string().min(1),
  status_code: z.string().min(1),
  gross_amount: z.string().min(1),
  signature_key: z.string().min(1),
  transaction_status: z.string().min(1),
  fraud_status: z.string().optional(),
  payment_type: z.string().optional(),
  transaction_id: z.string().optional(),
  transaction_time: z.string().optional(),
});

export const cursorQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  status: z.string().optional(),
  eventId: z.string().optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type CreateSectionInput = z.infer<typeof createSectionSchema>;
export type UpdateSectionInput = z.infer<typeof updateSectionSchema>;
export type CheckInInput = z.infer<typeof checkInSchema>;
export type MidtransWebhookInput = z.infer<typeof midtransWebhookSchema>;
