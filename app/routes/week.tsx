import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router";
import { env } from "cloudflare:workers";
import { Check } from "lucide-react";
import type { Route } from "./+types/week";
import { getPrisma } from "~/lib/server/db.server";
import { requireUser } from "~/lib/server/auth.server";
import { queryOccurrencesInRange } from "~/lib/server/entries.server";
import {
  buildWeekMatrix,
  formatMinutes,
  getTodayKey,
  HOURS_24,
  isValidDateKey,
  packHorizontalSpans,
  pad2,
  type EntryOccurrence,
} from "~/lib/time-matrix";
import type { CanvasShellContext } from "./calendar-layout";

const DAY_COL_PX = 132;
const HOUR_COL_PX = 96;
const LANE_HEIGHT_PX = 32;

export function meta() {
  return [{ title: "Week — Calendar" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  const user = await requireUser(request, prisma);

  const url = new URL(request.url);
  const todayKey = getTodayKey(user.timezone);
  const rawDate = url.searchParams.get("date");
  const anchorKey = isValidDateKey(rawDate) ? rawDate : todayKey;

  const matrix = buildWeekMatrix(anchorKey, todayKey);
  const entries = await queryOccurrencesInRange(
    prisma,
    user.id,
    matrix.weekStartKey,
    matrix.weekEndKey,
  );

  return {
    matrix,
    entries,
  };
}

export default function WeekView({ loaderData }: Route.ComponentProps) {
  const { matrix, entries } = loaderData;
  const { openCreateFrame, openEditFrame, toggleEntryDone } =
    useOutletContext<CanvasShellContext>();

  const scrollRef = useRef<HTMLDivElement>(null);
  const [nowMinutes, setNowMinutes] = useState<number | null>(null);

  useEffect(() => {
    const updateNow = () => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    };
    updateNow();
    const timer = window.setInterval(updateNow, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollLeft = 7 * HOUR_COL_PX;
  }, []);

  const entriesByDate = useMemo(() => {
    const map = new Map<string, EntryOccurrence[]>();
    for (const day of matrix.days) {
      map.set(day.dateKey, []);
    }
    for (const entry of entries) {
      for (const day of matrix.days) {
        if (day.dateKey < entry.date || day.dateKey > entry.endDate) continue;
        map.get(day.dateKey)?.push(entry);
      }
    }
    return map;
  }, [entries, matrix.days]);

  const hasTodayInWeek = matrix.days.some((d) => d.isToday);
  const playheadLeftPx =
    nowMinutes !== null ? (nowMinutes / 60) * HOUR_COL_PX : null;

  return (
    <div className="relative border border-[#E6E6E6] bg-white">
      <span
        aria-hidden="true"
        className="pointer-events-none select-none font-mono text-[10px] text-[#BDBDBD] absolute -top-3.5 -left-2"
      >
        +
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none select-none font-mono text-[10px] text-[#BDBDBD] absolute -top-3.5 -right-2"
      >
        +
      </span>

      <div ref={scrollRef} className="overflow-x-auto">
        <div
          className="relative"
          style={{ minWidth: `${DAY_COL_PX + 24 * HOUR_COL_PX}px` }}
        >
          {/* X-Axis Ruler Header: Day | 00:00 .. 23:00 */}
          <div className="flex border-b border-[#E6E6E6] bg-white sticky top-0 z-20">
            <div
              style={{ width: `${DAY_COL_PX}px` }}
              className="sticky left-0 z-30 shrink-0 bg-white border-r border-[#E6E6E6] px-4 py-3 flex items-center"
            >
              <span className="font-mono text-[11px] text-[#666666]">Day</span>
            </div>

            <div
              className="relative flex shrink-0"
              style={{ width: `${24 * HOUR_COL_PX}px` }}
            >
              {HOURS_24.map((hour) => (
                <div
                  key={hour}
                  style={{ width: `${HOUR_COL_PX}px` }}
                  className="shrink-0 border-r border-[#F2F2F2] last:border-r-0 px-2.5 py-3 font-mono text-[11px] text-[#666666] tabular"
                >
                  {pad2(hour)}:00
                </div>
              ))}

              {hasTodayInWeek && playheadLeftPx !== null && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 -translate-x-1/2 w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[5px] border-t-[#F24E1E] z-20"
                  style={{ left: `${playheadLeftPx}px` }}
                />
              )}
            </div>
          </div>

          {/* Y-Axis Day Rows */}
          {matrix.days.map((day) => {
            const dayEntries = entriesByDate.get(day.dateKey) ?? [];

            const { placed, laneCount } = packHorizontalSpans(
              dayEntries.map((entry) => {
                const isAllDay = entry.startMinutes === null;
                const start = isAllDay ? 0 : entry.startMinutes!;
                const dur = isAllDay
                  ? 1440
                  : Math.max(15, entry.durationMinutes ?? 60);
                const end = Math.min(1440, start + dur);
                return { item: entry, start, end };
              }),
            );

            const rowMinHeight = Math.max(88, laneCount * LANE_HEIGHT_PX + 20);

            return (
              <div
                key={day.dateKey}
                className="flex border-b border-[#E6E6E6] last:border-b-0"
                style={{ minHeight: `${rowMinHeight}px` }}
              >
                {/* Sticky Y-Axis Day Label */}
                <div
                  onClick={() => openCreateFrame(day.dateKey, null)}
                  style={{ width: `${DAY_COL_PX}px` }}
                  className="sticky left-0 z-20 shrink-0 bg-white border-r border-[#E6E6E6] px-4 py-3.5 flex flex-col justify-between cursor-pointer hover:bg-[#F7F7F7] transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[15px] font-semibold tracking-[-0.02em] ${
                          day.isToday
                            ? "text-black"
                            : day.isWeekend
                              ? "text-[#666666]"
                              : "text-black"
                        }`}
                      >
                        {day.dayFull}
                      </span>
                      {day.isToday && (
                        <span
                          className="w-2 h-2 rounded-full bg-[#F24E1E] shrink-0"
                          aria-label="Today"
                        />
                      )}
                    </div>
                    <div
                      className={`mt-1 font-mono text-xs tabular ${
                        day.isToday ? "text-[#F24E1E] font-medium" : "text-[#666666]"
                      }`}
                    >
                      {day.monthShort} {pad2(day.dayNumber)}
                    </div>
                  </div>
                </div>

                {/* X-Axis 24-Hour Timeline Track */}
                <div
                  className="relative flex shrink-0"
                  style={{ width: `${24 * HOUR_COL_PX}px` }}
                >
                  {HOURS_24.map((hour) => (
                    <button
                      key={hour}
                      type="button"
                      onClick={() => openCreateFrame(day.dateKey, hour * 60)}
                      style={{ width: `${HOUR_COL_PX}px` }}
                      className="h-full shrink-0 border-r border-[#F3F3F3] last:border-r-0 hover:bg-[#FAFAFA] transition-colors cursor-pointer text-left"
                      aria-label={`Add entry on ${day.dayFull} at ${pad2(hour)}:00`}
                    />
                  ))}

                  {hasTodayInWeek && playheadLeftPx !== null && (
                    <div
                      className={`pointer-events-none absolute top-0 bottom-0 z-10 ${
                        day.isToday
                          ? "w-[1.5px] bg-[#F24E1E]"
                          : "w-px bg-[#F24E1E]/15"
                      }`}
                      style={{ left: `${playheadLeftPx}px` }}
                    >
                      {day.isToday && (
                        <span className="absolute -top-[3px] -left-[2.25px] w-1.5 h-1.5 rounded-full bg-[#F24E1E]" />
                      )}
                    </div>
                  )}

                  {/* Solid Colored Horizontal Timeline Bars (All-day = 00:00–23:59) */}
                  {placed.map(({ item: entry, start, end, lane }) => {
                    const isAllDay = start === 0 && end === 1440;
                    const leftPx = (start / 60) * HOUR_COL_PX;
                    const widthPx = Math.max(
                      HOUR_COL_PX * 0.75,
                      ((end - start) / 60) * HOUR_COL_PX,
                    );

                    return (
                      <div
                        key={entry.occurrenceId}
                        style={{
                          left: `${leftPx + 3}px`,
                          width: `${widthPx - 6}px`,
                          top: `${10 + lane * LANE_HEIGHT_PX}px`,
                          backgroundColor: entry.isDone ? "#EFEFF1" : entry.color,
                        }}
                        className="absolute z-10 h-[26px] px-2.5 rounded-md flex items-center transition-opacity hover:opacity-90"
                      >
                        <div
                          className={`flex items-center gap-1.5 min-w-0 ${
                            isAllDay ? "sticky left-[142px] max-w-[320px]" : "w-full"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleEntryDone(entry);
                            }}
                            className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              entry.isDone
                                ? "bg-[#BDBDBD] border-[#BDBDBD] text-white"
                                : "border-white/65 hover:border-white"
                            }`}
                            aria-label={entry.isDone ? "Mark active" : "Mark done"}
                          >
                            {entry.isDone && <Check className="w-2.5 h-2.5" strokeWidth={2.5} />}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditFrame(entry);
                            }}
                            className="flex-1 min-w-0 flex items-baseline gap-1.5 text-left cursor-pointer"
                            title={
                              isAllDay
                                ? `00:00 – 23:59 · ${entry.title}`
                                : `${formatMinutes(start)} – ${formatMinutes(end)} · ${entry.title}`
                            }
                          >
                            {!isAllDay && (
                              <span
                                className={`font-mono text-[10px] shrink-0 tabular ${
                                  entry.isDone ? "text-[#999999]" : "text-white/80"
                                }`}
                              >
                                {formatMinutes(start)}
                              </span>
                            )}
                            <span
                              className={`text-[11px] leading-none truncate ${
                                entry.isDone
                                  ? "text-[#8E8E93] line-through font-normal"
                                  : "text-white font-medium"
                              }`}
                            >
                              {entry.title}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
