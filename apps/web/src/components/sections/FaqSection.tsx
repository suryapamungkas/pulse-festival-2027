"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import type { FaqItemDto } from "@pulse/shared";

interface FaqSectionProps {
  faqs: FaqItemDto[];
}

// Accessible custom FAQ accordion per AGENTS.md 7.1 + modern-web-guidance `accordion`:
// - Each question keeps heading semantics (`<h3><button aria-expanded>`)
// - Non-exclusive so users can compare answers freely without viewport jump
// - Smooth expand/collapse animated strictly via `grid-template-rows` (zero `height` animation)
// - Native arrow-key page scrolling is NOT hijacked
export function FaqSection({ faqs }: FaqSectionProps) {
  const [openIds, setOpenIds] = React.useState<Set<string>>(() =>
    faqs[0] ? new Set([faqs[0].id]) : new Set(),
  );

  const toggleItem = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="defer-section border-b border-border bg-bg px-4 py-20 sm:px-6 sm:py-28 lg:px-8"
    >
      <div className="mx-auto max-w-4xl">
        <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-lime">
          06 // PERTANYAAN UMUM
        </p>
        <h2
          id="faq-heading"
          className="mt-2 font-display text-[clamp(2.5rem,6vw,4.75rem)] uppercase leading-[0.92] text-fg"
        >
          FAQ & PANDUAN TIKET
        </h2>

        <div className="mt-10 divide-y divide-border border-y border-border">
          {faqs.map((faq) => {
            const isOpen = openIds.has(faq.id);
            const panelId = `faq-panel-${faq.id}`;
            return (
              <div key={faq.id} className="bg-bg">
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleItem(faq.id)}
                    className="flex min-h-14 w-full cursor-pointer items-center gap-4 py-5 text-left transition-colors hover:text-accent-lime"
                  >
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-5 w-5 shrink-0 text-accent-lime transition-transform duration-300 ${
                        isOpen ? "rotate-0" : "-rotate-90"
                      }`}
                    />
                    <span className="text-base font-semibold text-fg sm:text-lg">
                      {faq.question}
                    </span>
                  </button>
                </h3>
                <div id={panelId} data-open={isOpen ? "true" : "false"} className="accordion-panel">
                  <div className="accordion-panel-inner">
                    <p className="pb-6 pl-9 pr-4 text-sm leading-relaxed text-fg-muted sm:text-base">
                      {faq.answer}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
