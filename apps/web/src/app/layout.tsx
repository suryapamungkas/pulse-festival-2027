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
    default: "PULSE CINEMA — Studio 3D Pemesanan Tiket Bioskop",
    template: "%s | PULSE CINEMA",
  },
  description:
    "Platform pemesanan tiket bioskop Studio 3D interaktif di Surabaya dan Jakarta. Cek pandangan kursi FOV 60° langsung ke layar 2,39:1, kunci kursi real-time, checkout aman Midtrans, dan tiket QR kriptografi.",
  openGraph: {
    title: "PULSE CINEMA — Studio 3D Interaktif",
    description:
      "Surabaya & Jakarta · Pilih kursi di Studio 3D, cek pandangan langsung ke layar, dan pesan tiket bioskop real-time.",
    images: [{ url: "/images/poster-lentera-langit.jpg", width: 1280, height: 720 }],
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
