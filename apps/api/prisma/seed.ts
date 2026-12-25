import "dotenv/config";
import { PrismaClient, Role, BookingStatus, PaymentStatus, SeatStatus } from "@prisma/client";
import * as argon2 from "argon2";
import { seedCinemaData } from "./seed-cinema";

const prisma = new PrismaClient();

function buildGridSeats(
  sectionId: string,
  rowLabels: string[],
  seatsPerRow: number,
  xStart: number,
  xEnd: number,
  yStart: number,
  yEnd: number,
) {
  const seats: Array<{
    sectionId: string;
    row: string;
    number: number;
    x: number;
    y: number;
  }> = [];

  const rowCount = rowLabels.length;
  const xStep = seatsPerRow > 1 ? (xEnd - xStart) / (seatsPerRow - 1) : 0;
  const yStep = rowCount > 1 ? (yEnd - yStart) / (rowCount - 1) : 0;

  for (let r = 0; r < rowCount; r++) {
    const row = rowLabels[r]!;
    const y = Number((yStart + r * yStep).toFixed(2));
    for (let s = 1; s <= seatsPerRow; s++) {
      const x = Number((xStart + (s - 1) * xStep).toFixed(2));
      seats.push({
        sectionId,
        row,
        number: s,
        x,
        y,
      });
    }
  }
  return seats;
}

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
    update: { name: "Nadia Putri (Staff Gate)", role: Role.STAFF },
    create: {
      name: "Nadia Putri (Staff Gate)",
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

  const mainEvent = await prisma.event.upsert({
    where: { slug: "pulse-festival-2027" },
    update: {
      title: "PULSE FESTIVAL 2027",
      venue: "JIExpo Kemayoran, Jakarta",
      startAt: new Date("2027-08-14T10:00:00.000Z"),
      endAt: new Date("2027-08-16T17:00:00.000Z"),
      description:
        "Tiga malam frekuensi elektronik brutalist terbesar di Asia Tenggara. Enam puluh jam instalasi audio-visual 360 derajat, panggung monolit neon, dan barisan produser elektronik avant-garde dunia.",
      bannerUrl: "/images/event-banner.jpg",
      published: true,
    },
    create: {
      slug: "pulse-festival-2027",
      title: "PULSE FESTIVAL 2027",
      venue: "JIExpo Kemayoran, Jakarta",
      startAt: new Date("2027-08-14T10:00:00.000Z"),
      endAt: new Date("2027-08-16T17:00:00.000Z"),
      description:
        "Tiga malam frekuensi elektronik brutalist terbesar di Asia Tenggara. Enam puluh jam instalasi audio-visual 360 derajat, panggung monolit neon, dan barisan produser elektronik avant-garde dunia.",
      bannerUrl: "/images/event-banner.jpg",
      published: true,
    },
  });

  const existingMainSections = await prisma.section.count({
    where: { eventId: mainEvent.id },
  });

  if (existingMainSections === 0) {
    const vipSection = await prisma.section.create({
      data: {
        eventId: mainEvent.id,
        name: "VIP MONOLITH",
        price: 2500000,
        color: "#C6FF3D",
      },
    });
    const pitASection = await prisma.section.create({
      data: {
        eventId: mainEvent.id,
        name: "FESTIVAL PIT A",
        price: 1450000,
        color: "#7C3AED",
      },
    });
    const pitBSection = await prisma.section.create({
      data: {
        eventId: mainEvent.id,
        name: "FESTIVAL PIT B",
        price: 1450000,
        color: "#FF2E93",
      },
    });
    const tribunSection = await prisma.section.create({
      data: {
        eventId: mainEvent.id,
        name: "TRIBUN NEON",
        price: 750000,
        color: "#38BDF8",
      },
    });

    const vipSeats = buildGridSeats(
      vipSection.id,
      ["A", "B", "C", "D", "E", "F", "G", "H"],
      30,
      280,
      920,
      175,
      305,
    );
    const pitASeats = buildGridSeats(
      pitASection.id,
      ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O"],
      40,
      70,
      575,
      355,
      625,
    );
    const pitBSeats = buildGridSeats(
      pitBSection.id,
      ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O"],
      40,
      625,
      1130,
      355,
      625,
    );
    const tribunSeats = buildGridSeats(
      tribunSection.id,
      ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"],
      50,
      90,
      1110,
      675,
      905,
    );

    await prisma.eventSeat.createMany({
      data: [...vipSeats, ...pitASeats, ...pitBSeats, ...tribunSeats],
      skipDuplicates: true,
    });
  }

  // Seed Artists (idempotent reset per event)
  const existingArtists = await prisma.artist.count({ where: { eventId: mainEvent.id } });
  if (existingArtists === 0) {
    await prisma.artist.createMany({
      data: [
        {
          eventId: mainEvent.id,
          name: "KIRA VEX",
          genre: "Acid Techno / Modular Live",
          stage: "MAIN MONOLITH",
          day: 1,
          timeSlot: "23:00 – 01:00 WIB",
          imageUrl: "/images/artist-kira-vex.jpg",
          accentColor: "#C6FF3D",
          bio: "Arsitek modular analog asal Berlin dengan set live 142 BPM tanpa laptop yang mengguncang lantai beton.",
          order: 1,
        },
        {
          eventId: mainEvent.id,
          name: "SORA & THE VOID",
          genre: "Hyper-Synth / Ambient Bass",
          stage: "VOID CHAMBER",
          day: 1,
          timeSlot: "21:30 – 23:00 WIB",
          imageUrl: "/images/artist-sora-void.jpg",
          accentColor: "#7C3AED",
          bio: "Duo audio-visual Tokyo yang memadukan tembok laser spasial dengan frekuensi sub-bass sinematik.",
          order: 2,
        },
        {
          eventId: mainEvent.id,
          name: "NUSA SIGNAL",
          genre: "Nusantara Electronica / Live Perc",
          stage: "MAIN MONOLITH",
          day: 2,
          timeSlot: "22:00 – 23:45 WIB",
          imageUrl: "/images/artist-nusa-signal.jpg",
          accentColor: "#C6FF3D",
          bio: "Kolektif elektronik Jakarta yang mengawinkan ritme perkusi metalik gamelan dengan sintesis modular futuristik.",
          order: 3,
        },
        {
          eventId: mainEvent.id,
          name: "OBSIDIAN 808",
          genre: "Dark Drum & Bass / Neurofunk",
          stage: "HYPER DOME",
          day: 2,
          timeSlot: "00:00 – 02:00 WIB",
          imageUrl: "/images/artist-obsidian-808.jpg",
          accentColor: "#FF2E93",
          bio: "Produser breakbeat berkecepatan tinggi dengan distorsi 808 agresif dan sinkronisasi strobo laser presisi milidetik.",
          order: 4,
        },
        {
          eventId: mainEvent.id,
          name: "VELVET STATIC",
          genre: "Cyber-Pop / Electronic Shoegaze",
          stage: "VOID CHAMBER",
          day: 3,
          timeSlot: "20:30 – 22:00 WIB",
          imageUrl: "/images/artist-velvet-static.jpg",
          accentColor: "#FF2E93",
          bio: "Vokal atmosferik berlapis distorsi analog dan tekstur synth melankolis yang membalut seluruh arena malam.",
          order: 5,
        },
        {
          eventId: mainEvent.id,
          name: "MONO.CHROME",
          genre: "Minimal Techno / A/V Architecture",
          stage: "MAIN MONOLITH",
          day: 3,
          timeSlot: "23:30 – 02:30 WIB",
          imageUrl: "/images/artist-monochrome.jpg",
          accentColor: "#C6FF3D",
          bio: "Penutup festival dengan proyeksi arsitektural monokrom 40 meter dan hipnosis techno minimal yang presisi.",
          order: 6,
        },
      ],
    });
  }

  // Seed Schedule Slots
  const existingSchedules = await prisma.scheduleSlot.count({ where: { eventId: mainEvent.id } });
  if (existingSchedules === 0) {
    await prisma.scheduleSlot.createMany({
      data: [
        {
          eventId: mainEvent.id,
          day: 1,
          dateLabel: "Jumat, 14 Agu 2027",
          startTime: "18:00",
          endTime: "19:30",
          stage: "HYPER DOME",
          artistName: "KOTA FREKUENSI",
          genre: "Deep Dub / Opening Ritual",
          highlight: false,
        },
        {
          eventId: mainEvent.id,
          day: 1,
          dateLabel: "Jumat, 14 Agu 2027",
          startTime: "21:30",
          endTime: "23:00",
          stage: "VOID CHAMBER",
          artistName: "SORA & THE VOID",
          genre: "Hyper-Synth / Ambient Bass",
          highlight: true,
        },
        {
          eventId: mainEvent.id,
          day: 1,
          dateLabel: "Jumat, 14 Agu 2027",
          startTime: "23:00",
          endTime: "01:00",
          stage: "MAIN MONOLITH",
          artistName: "KIRA VEX",
          genre: "Acid Techno / Modular Live",
          highlight: true,
        },
        {
          eventId: mainEvent.id,
          day: 2,
          dateLabel: "Sabtu, 15 Agu 2027",
          startTime: "19:00",
          endTime: "20:45",
          stage: "VOID CHAMBER",
          artistName: "ALGORITMA 99",
          genre: "Electro / IDM Live",
          highlight: false,
        },
        {
          eventId: mainEvent.id,
          day: 2,
          dateLabel: "Sabtu, 15 Agu 2027",
          startTime: "22:00",
          endTime: "23:45",
          stage: "MAIN MONOLITH",
          artistName: "NUSA SIGNAL",
          genre: "Nusantara Electronica",
          highlight: true,
        },
        {
          eventId: mainEvent.id,
          day: 2,
          dateLabel: "Sabtu, 15 Agu 2027",
          startTime: "00:00",
          endTime: "02:00",
          stage: "HYPER DOME",
          artistName: "OBSIDIAN 808",
          genre: "Dark Drum & Bass",
          highlight: true,
        },
        {
          eventId: mainEvent.id,
          day: 3,
          dateLabel: "Minggu, 16 Agu 2027",
          startTime: "18:30",
          endTime: "20:00",
          stage: "HYPER DOME",
          artistName: "SENJA MODULAR",
          genre: "Melodic Breakbeat",
          highlight: false,
        },
        {
          eventId: mainEvent.id,
          day: 3,
          dateLabel: "Minggu, 16 Agu 2027",
          startTime: "20:30",
          endTime: "22:00",
          stage: "VOID CHAMBER",
          artistName: "VELVET STATIC",
          genre: "Cyber-Pop / Shoegaze",
          highlight: true,
        },
        {
          eventId: mainEvent.id,
          day: 3,
          dateLabel: "Minggu, 16 Agu 2027",
          startTime: "23:30",
          endTime: "02:30",
          stage: "MAIN MONOLITH",
          artistName: "MONO.CHROME",
          genre: "Minimal Techno / A/V Finale",
          highlight: true,
        },
      ],
    });
  }

  // Seed FAQs
  const existingFaqs = await prisma.faqItem.count({ where: { eventId: mainEvent.id } });
  if (existingFaqs === 0) {
    await prisma.faqItem.createMany({
      data: [
        {
          eventId: mainEvent.id,
          question: "Berapa lama kursi saya dikunci saat proses checkout?",
          answer:
            "Setiap kursi yang Anda pilih dikunci secara atomik di server selama 10 menit (600 detik). Timer tersinkronisasi langsung dengan waktu server. Jika pembayaran belum selesai saat timer habis, kursi otomatis dilepas kembali untuk pengunjung lain.",
          order: 1,
        },
        {
          eventId: mainEvent.id,
          question: "Berapa maksimal kursi yang bisa dibeli dalam satu pemesanan?",
          answer:
            "Setiap akun dapat memesan maksimal 6 kursi per transaksi agar distribusi tiket tetap adil dan bebas calo. Anda bebas memilih kombinasi section yang berbeda selama total kursi tidak melebihi batas.",
          order: 2,
        },
        {
          eventId: mainEvent.id,
          question: "Bagaimana sistem keamanan tiket QR saat check-in di JIExpo?",
          answer:
            "Setiap tiket memiliki token QR bertanda tangan kriptografi HMAC-SHA256 tanpa menyimpan data pribadi di dalam QR. Pemindaian di gerbang bersifat atomik sehingga satu tiket hanya dapat dipakai tepat satu kali.",
          order: 3,
        },
        {
          eventId: mainEvent.id,
          question: "Metode pembayaran apa saja yang tersedia?",
          answer:
            "Pembayaran diproses melalui Midtrans Snap Sandbox yang mendukung Virtual Account, QRIS, e-wallet, dan kartu kredit/debit uji coba. Status tiket akan berubah otomatis ke LUNAS segera setelah webhook terverifikasi.",
          order: 4,
        },
        {
          eventId: mainEvent.id,
          question: "Apakah tiket dapat di-refund atau dipindahtangankan?",
          answer:
            "Sesuai kebijakan PULSE Festival 2027, tiket yang telah terbit tidak mendukung refund otomatis maupun resale antar-pengguna. Pastikan jadwal dan kategori section Anda sudah sesuai sebelum menyelesaikan pembayaran.",
          order: 5,
        },
        {
          eventId: mainEvent.id,
          question: "Apakah area venue ramah aksesibilitas dan pengguna kursi roda?",
          answer:
            "Ya. JIExpo Kemayoran menyediakan jalur landai khusus, dek pandang aksesibel di area Tribun Neon dan VIP Monolith, serta jalur masuk prioritas di Gerbang Utara bagi penonton disabilitas.",
          order: 6,
        },
      ],
    });
  }

  // Secondary event so catalog has multiple published events
  const afterhoursEvent = await prisma.event.upsert({
    where: { slug: "pulse-afterhours-2027" },
    update: {
      title: "PULSE AFTERHOURS: NEON WAREHOUSE",
      venue: "Gudang Sarinah Ekosistem, Jakarta",
      startAt: new Date("2027-08-17T16:00:00.000Z"),
      endAt: new Date("2027-08-17T22:00:00.000Z"),
      description:
        "Sesi penutup intim berkapasitas terbatas dengan tata suara quadraphonic dan set back-to-back rahasia dari headliner PULSE Festival 2027.",
      bannerUrl: "/images/venue-stage.jpg",
      published: true,
    },
    create: {
      slug: "pulse-afterhours-2027",
      title: "PULSE AFTERHOURS: NEON WAREHOUSE",
      venue: "Gudang Sarinah Ekosistem, Jakarta",
      startAt: new Date("2027-08-17T16:00:00.000Z"),
      endAt: new Date("2027-08-17T22:00:00.000Z"),
      description:
        "Sesi penutup intim berkapasitas terbatas dengan tata suara quadraphonic dan set back-to-back rahasia dari headliner PULSE Festival 2027.",
      bannerUrl: "/images/venue-stage.jpg",
      published: true,
    },
  });

  const existingAfterhoursSections = await prisma.section.count({
    where: { eventId: afterhoursEvent.id },
  });
  if (existingAfterhoursSections === 0) {
    const floorSection = await prisma.section.create({
      data: {
        eventId: afterhoursEvent.id,
        name: "WAREHOUSE FLOOR",
        price: 650000,
        color: "#C6FF3D",
      },
    });
    const balconySection = await prisma.section.create({
      data: {
        eventId: afterhoursEvent.id,
        name: "BOOTH DECK",
        price: 1200000,
        color: "#FF2E93",
      },
    });
    const floorSeats = buildGridSeats(
      floorSection.id,
      ["A", "B", "C", "D", "E", "F", "G", "H"],
      25,
      180,
      1020,
      240,
      540,
    );
    const balconySeats = buildGridSeats(
      balconySection.id,
      ["A", "B", "C", "D", "E", "F"],
      20,
      240,
      960,
      620,
      820,
    );
    await prisma.eventSeat.createMany({
      data: [...floorSeats, ...balconySeats],
      skipDuplicates: true,
    });
  }

  // Create 1 realistic PAID booking + 2 QR tickets for demoUser (idempotent)
  const existingUserBookings = await prisma.booking.count({
    where: { userId: demoUser.id, eventId: mainEvent.id, status: BookingStatus.PAID },
  });

  if (existingUserBookings === 0) {
    const vipSection = await prisma.section.findFirst({
      where: { eventId: mainEvent.id, name: "VIP MONOLITH" },
    });
    if (vipSection) {
      const sampleSeats = await prisma.eventSeat.findMany({
        where: { sectionId: vipSection.id, status: SeatStatus.AVAILABLE },
        orderBy: [{ row: "asc" }, { number: "asc" }],
        take: 2,
      });

      if (sampleSeats.length === 2) {
        const total = vipSection.price * sampleSeats.length;
        await prisma.$transaction(async (tx) => {
          const booking = await tx.booking.create({
            data: {
              userId: demoUser.id,
              eventId: mainEvent.id,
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
                priceAtBook: vipSection.price,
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
              midtransOrderId: `PULSE-SEED-${booking.id}`,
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

  const totalSeats = await prisma.eventSeat.count({
    where: { section: { eventId: mainEvent.id } },
  });

  const cinemaSummary = await seedCinemaData(prisma);

  console.log(
    JSON.stringify({
      seeded: true,
      users: { admin: admin.email, staff: staff.email, user: demoUser.email },
      mainEvent: mainEvent.slug,
      mainEventSeats: totalSeats,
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
