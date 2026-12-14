"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Clock, Flame, Radio } from "lucide-react";
import type { ScheduleSlotItem } from "@pulse/shared";
import { duration, ease, spring } from "@/lib/motion-tokens";

interface ScheduleSectionProps {
  schedules: ScheduleSlotItem[];
}

export function ScheduleSection({ schedules }: ScheduleSectionProps) {
  const days = React.useMemo(() => {
    const map = new Map<number, string>();
    for (const item of schedules) {
      if (!map.has(item.day)) map.set(item.day, item.dateLabel);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [schedules]);

  const stages = React.useMemo(() => {
    const set = new Set<string>();
    for (const item of schedules) set.add(item.stage);
    return ["SEMUA", ...Array.from(set)];
  }, [schedules]);

  const [selectedDay, setSelectedDay] = React.useState<number>(days[0]?.[0] ?? 1);
  const [selectedStage, setSelectedStage] = React.useState<string>("SEMUA");
  const tabIdPrefix = React.useId();

  const filtered = React.useMemo(
    () =>
      schedules.filter(
        (slot) =>
          slot.day === selectedDay && (selectedStage === "SEMUA" || slot.stage === selectedStage),
      ),
    [schedules, selectedDay, selectedStage],
  );

  return (
    <section
      id="jadwal"
      aria-labelledby="schedule-heading"
      className="defer-section border-b border-border bg-bg-elevated/40 px-4 py-20 sm:px-6 sm:py-28 lg:px-8"
    >
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-violet">
              03 // JADWAL PANGGUNG
            </p>
            <h2
              id="schedule-heading"
              className="mt-2 font-display text-[clamp(2.5rem,6vw,5rem)] uppercase leading-[0.92] text-fg"
            >
              RUNDOWN 3 MALAM
            </h2>
          </div>

          {/* Interactive day switcher with shared layoutId indicator */}
          <div
            role="tablist"
            aria-label="Pilih hari festival"
            className="inline-flex flex-wrap gap-1 border border-border bg-bg p-1"
          >
            {days.map(([day, dateLabel]) => {
              const isSelected = selectedDay === day;
              return (
                <button
                  key={day}
                  id={`${tabIdPrefix}-tab-${day}`}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  aria-controls={`${tabIdPrefix}-panel`}
                  onClick={() => setSelectedDay(day)}
                  className={`relative min-h-11 cursor-pointer px-4 py-2 text-left font-mono text-xs uppercase tracking-wider transition-colors ${
                    isSelected ? "text-fg-on-accent" : "text-fg-muted hover:text-fg"
                  }`}
                >
                  {isSelected ? (
                    <motion.span
                      layoutId={`${tabIdPrefix}-day-pill`}
                      transition={spring.snappy}
                      className="absolute inset-0 bg-accent-lime"
                    />
                  ) : null}
                  <span className="relative z-10 block font-bold">HARI 0{day}</span>
                  <span className="relative z-10 block text-[10px] opacity-80">{dateLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Stage filter pills */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {stages.map((stage) => {
            const active = selectedStage === stage;
            return (
              <button
                key={stage}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedStage(stage)}
                className={`min-h-9 cursor-pointer border px-3.5 font-mono text-[11px] uppercase tracking-widest transition-colors ${
                  active
                    ? "border-accent-pink bg-accent-pink/15 text-accent-pink"
                    : "border-border bg-bg text-fg-muted hover:border-fg/40 hover:text-fg"
                }`}
              >
                {stage}
              </button>
            );
          })}
        </div>

        {/* Animated schedule list */}
        <div
          id={`${tabIdPrefix}-panel`}
          role="tabpanel"
          aria-labelledby={`${tabIdPrefix}-tab-${selectedDay}`}
          className="mt-8 border-t border-border"
        >
          <AnimatePresence mode="wait">
            <motion.ul
              key={`${selectedDay}-${selectedStage}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: duration.fast, ease: ease.outExpo }}
              className="divide-y divide-border"
            >
              {filtered.map((slot) => (
                <li
                  key={slot.id}
                  className="group grid grid-cols-1 gap-4 py-5 transition-colors hover:bg-surface/40 sm:grid-cols-12 sm:items-center sm:px-4"
                >
                  <div className="flex items-center gap-2 font-mono text-sm font-bold text-accent-lime sm:col-span-3">
                    <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {slot.startTime} – {slot.endTime} WIB
                    </span>
                  </div>

                  <div className="sm:col-span-5">
                    <div className="flex items-center gap-2.5">
                      <h3 className="font-display text-3xl uppercase tracking-wide text-fg transition-transform group-hover:translate-x-1">
                        {slot.artistName}
                      </h3>
                      {slot.highlight ? (
                        <span className="inline-flex items-center gap-1 border border-accent-pink/50 bg-accent-pink/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-accent-pink">
                          <Flame className="h-3 w-3" aria-hidden="true" />
                          HEADLINER
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-sm text-fg-muted">{slot.genre}</p>
                  </div>

                  <div className="flex items-center justify-start sm:col-span-4 sm:justify-end">
                    <span className="inline-flex items-center gap-2 border border-border bg-bg px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-fg">
                      <Radio className="h-3.5 w-3.5 text-accent-violet" aria-hidden="true" />
                      {slot.stage}
                    </span>
                  </div>
                </li>
              ))}
            </motion.ul>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
