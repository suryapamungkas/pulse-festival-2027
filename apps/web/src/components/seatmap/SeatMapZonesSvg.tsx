"use client";

import { formatRupiah, type SectionSummary } from "@pulse/shared";

interface SeatMapZonesSvgProps {
  sections: SectionSummary[];
  onSelectSection: (sectionId: string) => void;
}

const SECTION_BOXES = [
  { x: 240, y: 126, w: 520, h: 120 },
  { x: 70, y: 274, w: 410, h: 190 },
  { x: 520, y: 274, w: 410, h: 190 },
  { x: 110, y: 494, w: 780, h: 150 },
] as const;

const FALLBACK_BOX = { x: 110, y: 494, w: 780, h: 150 } as const;

// Level 1 interactive SVG arena polygon map -> click to zoom into Level 2 (AGENTS.md 7.3)
export function SeatMapZonesSvg({ sections, onSelectSection }: SeatMapZonesSvgProps) {
  return (
    <div className="border border-border bg-bg-elevated p-5">
      <p className="font-mono text-xs uppercase tracking-widest text-fg-muted">
        TINGKAT 1 · PILIH ZONA UNTUK ZOOM KE KURSI INDIVIDUAL
      </p>

      <div className="mt-4 overflow-hidden border border-border bg-bg p-4">
        <svg
          viewBox="0 0 1000 680"
          role="img"
          aria-label="Denah zona arena PULSE Festival 2027"
          className="mx-auto h-auto w-full max-w-3xl"
        >
          <rect
            x="220"
            y="24"
            width="560"
            height="72"
            fill="var(--bg-elevated)"
            stroke="var(--accent-lime)"
            strokeWidth="2.5"
          />
          <text
            x="500"
            y="66"
            textAnchor="middle"
            fill="var(--accent-lime)"
            fontSize="20"
            fontWeight="700"
            fontFamily="monospace"
          >
            MAIN MONOLITH STAGE
          </text>

          {sections.map((sec, idx) => {
            const box = SECTION_BOXES[idx] ?? FALLBACK_BOX;
            return (
              <g
                key={sec.id}
                role="button"
                tabIndex={0}
                aria-label={`Buka zona ${sec.name}, harga ${formatRupiah(sec.price)}, tersisa ${sec.availableSeats} kursi`}
                onClick={() => onSelectSection(sec.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectSection(sec.id);
                  }
                }}
                className="cursor-pointer transition-opacity hover:opacity-90 focus-visible:outline-none"
              >
                <rect
                  x={box.x}
                  y={box.y}
                  width={box.w}
                  height={box.h}
                  fill="var(--surface)"
                  stroke={sec.color}
                  strokeWidth="2.5"
                />
                <text
                  x={box.x + box.w / 2}
                  y={box.y + box.h / 2 - 14}
                  textAnchor="middle"
                  fill="var(--fg)"
                  fontSize="22"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {sec.name}
                </text>
                <text
                  x={box.x + box.w / 2}
                  y={box.y + box.h / 2 + 12}
                  textAnchor="middle"
                  fill={sec.color}
                  fontSize="16"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {formatRupiah(sec.price)}
                </text>
                <text
                  x={box.x + box.w / 2}
                  y={box.y + box.h / 2 + 36}
                  textAnchor="middle"
                  fill="var(--fg-muted)"
                  fontSize="13"
                  fontFamily="monospace"
                >
                  {sec.availableSeats} / {sec.totalSeats} KURSI TERSEDIA →
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
