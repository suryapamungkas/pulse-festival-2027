import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AppProviders } from "@/components/motion/AppProviders";
import { Navbar } from "@/components/ui/Navbar";
import "@/styles/globals.css";

const anton = localFont({
  src: "./fonts/anton-400.woff2",
  weight: "400",
  variable: "--font-anton",
  display: "swap",
});

const spaceGrotesk = localFont({
  src: "./fonts/space-grotesk-var.woff2",
  weight: "400 700",
  variable: "--font-space-grotesk",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono-var.woff2",
  weight: "400 700",
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const resolvedAppUrl =
  process.env.APP_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(resolvedAppUrl),
  authors: [{ name: "Nur Hidayat Surya Pamungkas" }],
  creator: "Nur Hidayat Surya Pamungkas",
  title: {
    default: "PULSE FESTIVAL 2027 — Neon-Brutalist Electronic Music Festival",
    template: "%s | PULSE FESTIVAL 2027",
  },
  description:
    "Tiga malam frekuensi elektronik brutalist di JIExpo Kemayoran, Jakarta. Pilih kursi real-time, checkout aman Midtrans, dan tiket QR bertanda tangan kriptografi.",
  openGraph: {
    title: "PULSE FESTIVAL 2027 — Jakarta",
    description:
      "14–16 Agustus 2027 · JIExpo Kemayoran, Jakarta. Panggung monolit neon dan pengalaman booking kursi real-time 60fps.",
    images: [{ url: "/images/event-banner.jpg", width: 1280, height: 720 }],
    locale: "id_ID",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0A0A0F",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="id"
      className={`${anton.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-bg font-sans text-fg antialiased">
        <AppProviders>
          <div className="pulse-grain" aria-hidden="true" />
          <Navbar />
          <main id="main-content" tabIndex={-1} className="min-h-dvh pt-16 outline-none">
            {children}
          </main>
        </AppProviders>
      </body>
    </html>
  );
}
