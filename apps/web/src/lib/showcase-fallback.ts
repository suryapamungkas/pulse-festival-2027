import {
  SEAT_STATUS,
  type EventDetail,
  type EventSeatsSnapshot,
  type EventSummary,
  type SeatMapItem,
  type SectionSummary,
} from "@pulse/shared";

function generateGridSeats(
  section: SectionSummary,
  rowLabels: string[],
  seatsPerRow: number,
  xStart: number,
  xEnd: number,
  yStart: number,
  yEnd: number,
  soldCount = 0,
): SeatMapItem[] {
  const out: SeatMapItem[] = [];
  const rowCount = rowLabels.length;
  const xStep = seatsPerRow > 1 ? (xEnd - xStart) / (seatsPerRow - 1) : 0;
  const yStep = rowCount > 1 ? (yEnd - yStart) / (rowCount - 1) : 0;

  let idx = 0;
  for (let r = 0; r < rowCount; r++) {
    const row = rowLabels[r]!;
    const y = Number((yStart + r * yStep).toFixed(2));
    for (let s = 1; s <= seatsPerRow; s++) {
      const x = Number((xStart + (s - 1) * xStep).toFixed(2));
      out.push({
        id: `showcase-${section.id}-${row}-${s}`,
        sectionId: section.id,
        sectionName: section.name,
        sectionColor: section.color,
        price: section.price,
        row,
        number: s,
        x,
        y,
        status: idx < soldCount ? SEAT_STATUS.SOLD : SEAT_STATUS.AVAILABLE,
      });
      idx += 1;
    }
  }
  return out;
}

const MAIN_SECTIONS: SectionSummary[] = [
  {
    id: "showcase-vip-monolith",
    eventId: "showcase-pulse-2027",
    name: "VIP MONOLITH",
    price: 2500000,
    color: "#C6FF3D",
    totalSeats: 240,
    availableSeats: 238,
    heldSeats: 0,
    soldSeats: 2,
  },
  {
    id: "showcase-pit-a",
    eventId: "showcase-pulse-2027",
    name: "FESTIVAL PIT A",
    price: 1450000,
    color: "#7C3AED",
    totalSeats: 600,
    availableSeats: 600,
    heldSeats: 0,
    soldSeats: 0,
  },
  {
    id: "showcase-pit-b",
    eventId: "showcase-pulse-2027",
    name: "FESTIVAL PIT B",
    price: 1450000,
    color: "#FF2E93",
    totalSeats: 600,
    availableSeats: 600,
    heldSeats: 0,
    soldSeats: 0,
  },
  {
    id: "showcase-tribun-neon",
    eventId: "showcase-pulse-2027",
    name: "TRIBUN NEON",
    price: 750000,
    color: "#38BDF8",
    totalSeats: 600,
    availableSeats: 600,
    heldSeats: 0,
    soldSeats: 0,
  },
];

const AFTERHOURS_SECTIONS: SectionSummary[] = [
  {
    id: "showcase-booth-deck",
    eventId: "showcase-afterhours-2027",
    name: "BOOTH DECK",
    price: 1200000,
    color: "#FF2E93",
    totalSeats: 120,
    availableSeats: 120,
    heldSeats: 0,
    soldSeats: 0,
  },
  {
    id: "showcase-warehouse-floor",
    eventId: "showcase-afterhours-2027",
    name: "WAREHOUSE FLOOR",
    price: 650000,
    color: "#C6FF3D",
    totalSeats: 200,
    availableSeats: 200,
    heldSeats: 0,
    soldSeats: 0,
  },
];

const MAIN_EVENT_DETAIL: EventDetail = {
  id: "showcase-pulse-2027",
  slug: "pulse-festival-2027",
  title: "PULSE FESTIVAL 2027",
  venue: "JIExpo Kemayoran, Jakarta",
  startAt: "2027-08-14T10:00:00.000Z",
  endAt: "2027-08-16T17:00:00.000Z",
  description:
    "Tiga malam frekuensi elektronik brutalist terbesar di Asia Tenggara. Enam puluh jam instalasi audio-visual 360 derajat, panggung monolit neon, dan barisan produser elektronik avant-garde dunia.",
  bannerUrl: "/images/event-banner.jpg",
  published: true,
  minPrice: 750000,
  maxPrice: 2500000,
  totalSeats: 2040,
  remainingSeats: 2038,
  sections: MAIN_SECTIONS,
  artists: [
    {
      id: "artist-1",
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
      id: "artist-2",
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
      id: "artist-3",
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
      id: "artist-4",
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
      id: "artist-5",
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
      id: "artist-6",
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
  schedules: [
    {
      id: "sched-1",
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
      id: "sched-2",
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
      id: "sched-3",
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
      id: "sched-4",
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
      id: "sched-5",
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
      id: "sched-6",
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
      id: "sched-7",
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
      id: "sched-8",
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
      id: "sched-9",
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
  faqs: [
    {
      id: "faq-1",
      question: "Berapa lama kursi saya dikunci saat proses checkout?",
      answer:
        "Setiap kursi yang Anda pilih dikunci secara atomik di server selama 10 menit (600 detik). Timer tersinkronisasi langsung dengan waktu server. Jika pembayaran belum selesai saat timer habis, kursi otomatis dilepas kembali untuk pengunjung lain.",
      order: 1,
    },
    {
      id: "faq-2",
      question: "Berapa maksimal kursi yang bisa dibeli dalam satu pemesanan?",
      answer:
        "Setiap akun dapat memesan maksimal 6 kursi per transaksi agar distribusi tiket tetap adil dan bebas calo. Anda bebas memilih kombinasi section yang berbeda selama total kursi tidak melebihi batas.",
      order: 2,
    },
    {
      id: "faq-3",
      question: "Bagaimana sistem keamanan tiket QR saat check-in di JIExpo?",
      answer:
        "Setiap tiket memiliki token QR bertanda tangan kriptografi HMAC-SHA256 tanpa menyimpan data pribadi di dalam QR. Pemindaian di gerbang bersifat atomik sehingga satu tiket hanya dapat dipakai tepat satu kali.",
      order: 3,
    },
    {
      id: "faq-4",
      question: "Metode pembayaran apa saja yang tersedia?",
      answer:
        "Pembayaran diproses melalui Midtrans Snap Sandbox yang mendukung Virtual Account, QRIS, e-wallet, dan kartu kredit/debit uji coba. Status tiket akan berubah otomatis ke LUNAS segera setelah webhook terverifikasi.",
      order: 4,
    },
    {
      id: "faq-5",
      question: "Apakah tiket dapat di-refund atau dipindahtangankan?",
      answer:
        "Sesuai kebijakan PULSE Festival 2027, tiket yang telah terbit tidak mendukung refund otomatis maupun resale antar-pengguna. Pastikan jadwal dan kategori section Anda sudah sesuai sebelum menyelesaikan pembayaran.",
      order: 5,
    },
    {
      id: "faq-6",
      question: "Apakah area venue ramah aksesibilitas dan pengguna kursi roda?",
      answer:
        "Ya. JIExpo Kemayoran menyediakan jalur landai khusus, dek pandang aksesibel di area Tribun Neon dan VIP Monolith, serta jalur masuk prioritas di Gerbang Utara bagi penonton disabilitas.",
      order: 6,
    },
  ],
};

const AFTERHOURS_EVENT_DETAIL: EventDetail = {
  id: "showcase-afterhours-2027",
  slug: "pulse-afterhours-2027",
  title: "PULSE AFTERHOURS: NEON WAREHOUSE",
  venue: "Gudang Sarinah Ekosistem, Jakarta",
  startAt: "2027-08-17T16:00:00.000Z",
  endAt: "2027-08-17T22:00:00.000Z",
  description:
    "Sesi penutup intim berkapasitas terbatas dengan tata suara quadraphonic dan set back-to-back rahasia dari headliner PULSE Festival 2027.",
  bannerUrl: "/images/venue-stage.jpg",
  published: true,
  minPrice: 650000,
  maxPrice: 1200000,
  totalSeats: 320,
  remainingSeats: 320,
  sections: AFTERHOURS_SECTIONS,
  artists: [],
  schedules: [],
  faqs: [],
};

const SHOWCASE_EVENTS: Record<string, EventDetail> = {
  "pulse-festival-2027": MAIN_EVENT_DETAIL,
  "pulse-afterhours-2027": AFTERHOURS_EVENT_DETAIL,
};

export function getShowcaseEventList(): EventSummary[] {
  return [MAIN_EVENT_DETAIL, AFTERHOURS_EVENT_DETAIL];
}

export function getShowcaseEventBySlug(slug: string): EventDetail | null {
  return SHOWCASE_EVENTS[slug] ?? null;
}

export function getShowcaseSeatsSnapshot(slug: string): EventSeatsSnapshot | null {
  const event = SHOWCASE_EVENTS[slug];
  if (!event) return null;

  let seats: SeatMapItem[];
  if (slug === "pulse-festival-2027") {
    const [vip, pitA, pitB, tribun] = MAIN_SECTIONS;
    seats = [
      ...generateGridSeats(
        vip!,
        ["A", "B", "C", "D", "E", "F", "G", "H"],
        30,
        280,
        920,
        175,
        305,
        2,
      ),
      ...generateGridSeats(
        pitA!,
        ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O"],
        40,
        70,
        575,
        355,
        625,
      ),
      ...generateGridSeats(
        pitB!,
        ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O"],
        40,
        625,
        1130,
        355,
        625,
      ),
      ...generateGridSeats(
        tribun!,
        ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"],
        50,
        90,
        1110,
        675,
        905,
      ),
    ];
  } else {
    const [booth, floor] = AFTERHOURS_SECTIONS;
    seats = [
      ...generateGridSeats(
        floor!,
        ["A", "B", "C", "D", "E", "F", "G", "H"],
        25,
        180,
        1020,
        240,
        540,
      ),
      ...generateGridSeats(booth!, ["A", "B", "C", "D", "E", "F"], 20, 240, 960, 620, 820),
    ];
  }

  return {
    eventId: event.id,
    eventSlug: event.slug,
    eventTitle: event.title,
    venue: event.venue,
    sections: event.sections,
    seats,
    serverTime: new Date().toISOString(),
  };
}
