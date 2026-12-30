import "dotenv/config";
import { BookingStatus, PaymentStatus, PrismaClient, Role, SeatStatus } from "@prisma/client";
import * as argon2 from "argon2";
import { seedCinemaData } from "./seed-cinema";

const prisma = new PrismaClient();

async function main() {
  const [adminHash, staffHash, userHash] = await Promise.all([
    argon2.hash("PulseAdmin2027!", { type: argon2.argon2id }),
    argon2.hash("PulseStaff2027!", { type: argon2.argon2id }),
    argon2.hash("PulseUser2027!", { type: argon2.argon2id }),
  ]);

  const admin = await prisma.user.upsert({
    where: { email: "admin@pulse2027.id" },
    update: { name: "Raka Mahendra (Admin)", role: Role.ADMIN },
    create: {
      name: "Raka Mahendra (Admin)",
      email: "admin@pulse2027.id",
      passwordHash: adminHash,
      role: Role.ADMIN,
    },
  });

  const staff = await prisma.user.upsert({
    where: { email: "staff@pulse2027.id" },
    update: { name: "Sinta Dewi (Staff Gate)", role: Role.STAFF },
    create: {
      name: "Sinta Dewi (Staff Gate)",
      email: "staff@pulse2027.id",
      passwordHash: staffHash,
      role: Role.STAFF,
    },
  });

  const demoUser = await prisma.user.upsert({
    where: { email: "user@pulse2027.id" },
    update: { name: "Dimas Pratama", role: Role.USER },
    create: {
      name: "Dimas Pratama",
      email: "user@pulse2027.id",
      passwordHash: userHash,
      role: Role.USER,
    },
  });

  // Seed 100% PULSE Cinema catalog: 4 locations, 8 studios, 4 movies, 32 showtimes, pricing & holidays
  const cinemaSummary = await seedCinemaData(prisma);

  // Create 1 realistic PAID cinema booking + 2 QR tickets for demoUser (idempotent)
  const sampleShowtime = await prisma.showtime.findUnique({
    where: { id: "st_pulse-cinema-surabaya-pusat_thu-reg-1" },
  });

  if (sampleShowtime) {
    const existingPaid = await prisma.booking.count({
      where: {
        userId: demoUser.id,
        eventId: sampleShowtime.eventId,
        status: BookingStatus.PAID,
      },
    });

    if (existingPaid === 0) {
      const sampleSeats = await prisma.eventSeat.findMany({
        where: {
          section: { eventId: sampleShowtime.eventId },
          studioSeatKey: { in: ["E7", "E8"] },
        },
        include: { section: true },
        orderBy: { number: "asc" },
      });

      if (sampleSeats.length === 2) {
        const total = sampleSeats.reduce((sum, s) => sum + s.section.price, 0);
        await prisma.$transaction(async (tx) => {
          const booking = await tx.booking.create({
            data: {
              userId: demoUser.id,
              eventId: sampleShowtime.eventId,
              status: BookingStatus.PAID,
              total,
              expiresAt: new Date(Date.now() + 600_000),
            },
          });

          for (const seat of sampleSeats) {
            await tx.eventSeat.update({
              where: { id: seat.id },
              data: { status: SeatStatus.SOLD },
            });
            const bookingSeat = await tx.bookingSeat.create({
              data: {
                bookingId: booking.id,
                eventSeatId: seat.id,
                priceAtBook: seat.section.price,
                isActive: true,
              },
            });
            await tx.ticket.create({
              data: {
                bookingSeatId: bookingSeat.id,
              },
            });
          }

          await tx.payment.create({
            data: {
              bookingId: booking.id,
              midtransOrderId: `PULSE-CINEMA-SEED-${booking.id}`,
              status: PaymentStatus.SETTLEMENT,
              grossAmount: total,
              paidAt: new Date(),
              rawPayload: { seeded: true, transaction_status: "settlement" },
            },
          });
        });
      }
    }
  }

  console.log(
    JSON.stringify({
      seeded: true,
      platform: "PULSE Cinema 3D",
      users: { admin: admin.email, staff: staff.email, user: demoUser.email },
      cinema: cinemaSummary,
    }),
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
