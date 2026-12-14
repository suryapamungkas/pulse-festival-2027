"use client";

import { motion } from "motion/react";
import { Cpu, Layers, ShieldCheck, Zap } from "lucide-react";
import { duration, ease, spring } from "@/lib/motion-tokens";

const PILLARS = [
  {
    icon: Zap,
    metric: "142 BPM",
    title: "TATA SUARA QUADRAPHONIC",
    body: "Array subwoofer beton kustom yang dikalibrasi khusus untuk ruang akustik terbuka dan kubah industrial JIExpo.",
  },
  {
    icon: Layers,
    metric: "40M LED",
    title: "ARSITEKTUR MONOLIT",
    body: "Tiga panggung brutalist masif dengan proyeksi laser real-time yang bereaksi terhadap sinyal modular artis.",
  },
  {
    icon: Cpu,
    metric: "< 500MS",
    title: "DENAH KURSI LIVE",
    body: "Setiap kursi terpantau langsung lewat Socket.IO dan penguncian atomik Redis Lua tanpa risiko double-booking.",
  },
  {
    icon: ShieldCheck,
    metric: "1× SCAN",
    title: "TIKET QR KRIPTOGRAFI",
    body: "Tanda tangan HMAC-SHA256 bebas data pribadi dengan verifikasi gerbang atomik anti-duplikasi.",
  },
];

const MARQUEE_ITEMS = [
  "NEON-BRUTALIST ARCHITECTURE",
  "JIEXPO KEMAYORAN JAKARTA",
  "14–16 AGUSTUS 2027",
  "3 PANGGUNG · 60 JAM",
  "ZERO DOUBLE-BOOKING ENGINE",
  "REAL-TIME SEAT MAP 60FPS",
];

export function AboutSection() {
  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="defer-section relative overflow-hidden border-b border-border bg-bg py-20 sm:py-28"
    >
      {/* Kinetic marquee strip */}
      <div
        aria-hidden="true"
        className="mb-16 overflow-hidden border-y border-border bg-accent-lime py-2.5 text-fg-on-accent"
      >
        <div className="pulse-marquee-track font-mono text-xs font-bold uppercase tracking-[0.25em]">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <span key={idx} className="mx-8 inline-flex items-center gap-4">
              <span>{item}</span>
              <span className="inline-block h-1.5 w-1.5 bg-fg-on-accent" />
            </span>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-pink">
              01 // MANIFESTO PULSE
            </p>
            <h2
              id="about-heading"
              className="mt-3 font-display text-[clamp(2.5rem,6vw,5.25rem)] uppercase leading-[0.94] text-fg"
            >
              ENERGI MALAM YANG DIRANCANG DENGAN PRESISI ARSITEKTURAL
            </h2>
          </div>

          <div className="lg:col-span-5">
            <p className="text-base leading-relaxed text-fg-muted">
              PULSE Festival 2027 mempertemukan kultur klub bawah tanah, sintesis modular analog,
              dan rekayasa sistem tiket modern. Tidak ada antrean kacau, tidak ada kursi ganda—hanya
              frekuensi murni dari detik pertama Anda memilih tempat duduk hingga gerbang dibuka.
            </p>
          </div>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <motion.article
                key={pillar.title}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{
                  duration: duration.base,
                  ease: ease.outExpo,
                  delay: idx * 0.06,
                }}
                whileHover={{ y: -4 }}
                className="group flex flex-col justify-between border border-border bg-bg-elevated p-6 transition-colors hover:border-accent-lime"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <motion.span
                      transition={spring.snappy}
                      className="inline-flex h-10 w-10 items-center justify-center border border-border bg-surface text-accent-lime group-hover:border-accent-lime"
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </motion.span>
                    <span className="font-mono text-xs font-bold tracking-widest text-accent-lime">
                      {pillar.metric}
                    </span>
                  </div>
                  <h3 className="mt-6 font-display text-2xl uppercase tracking-wide text-fg">
                    {pillar.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-fg-muted">{pillar.body}</p>
                </div>
                <div className="mt-6 h-px w-full bg-border transition-colors group-hover:bg-accent-lime/50" />
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
