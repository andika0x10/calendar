import { Link, useOutletContext } from "react-router";
import { env } from "cloudflare:workers";
import { ArrowUpRight, Check } from "lucide-react";
import type { Route } from "./+types/month";
import { getPrisma } from "~/lib/server/db.server";
import { requireUser } from "~/lib/server/auth.server";
import { queryOccurrencesInRange } from "~/lib/server/entries.server";
import {
  buildMonthMatrix,
  DAY_NAMES_SHORT,
  diffDaysKeys,
  formatMinutes,
  getTodayKey,
  isValidDateKey,
  packHorizontalSpans,
  pad2,
  type EntryOccurrence,
} from "~/lib/time-matrix";
import type { CanvasShellContext } from "./calendar-layout";

const LANE_HEIGHT_PX = 30;

export function meta() {
  return [{ title: "Month — Calendar" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  const user = await requireUser(request, prisma);

  const url = new URL(request.url);
  const todayKey = getTodayKey(user.timezone);
  const rawDate = url.searchParams.get("date");
  const anchorKey = isValidDateKey(rawDate) ? rawDate : todayKey;

  const matrix = buildMonthMatrix(anchorKey, todayKey);
  const entries = await queryOccurrencesInRange(
    prisma,
    user.id,
    matrix.rangeStartKey,
    matrix.rangeEndKey,
  );

  return {
    matrix,
    entries,
  };
}

export default function MonthView({ loaderData }: Route.ComponentProps) {
  const { matrix, entries } = loaderData;
  const { openCreateFrame, openEditFrame, toggleEntryDone } =
    useOutletContext<CanvasShellContext>();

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

      <div className="overflow-x-auto">
        <div className="min-w-[820px]">
          {/* X-Axis Header: Week | Mon .. Sun */}
          <div className="grid grid-cols-[104px_1fr] border-b border-[#E6E6E6] bg-white">
            <div className="border-r border-[#E6E6E6] px-4 py-3 font-mono text-[11px] text-[#666666]">
              Week
            </div>
            <div className="grid grid-cols-7">
              {DAY_NAMES_SHORT.map((dayName) => (
                <div
                  key={dayName}
                  className="border-r border-[#F2F2F2] last:border-r-0 px-3.5 py-3 font-mono text-[11px] text-[#666666]"
                >
                  {dayName}
                </div>
              ))}
            </div>
          </div>

          {/* Y-Axis Week Rows with Continuous Colored Horizontal Bars */}
          {matrix.weeks.map((week) => {
            const weekSpans: Array<{
              item: EntryOccurrence;
              start: number;
              end: number;
            }> = [];

            for (const entry of entries) {
              if (entry.endDate < week.weekStartKey || entry.date > week.weekEndKey) {
                continue;
              }
              const clampedStart =
                entry.date < week.weekStartKey ? week.weekStartKey : entry.date;
              const clampedEnd =
                entry.endDate > week.weekEndKey ? week.weekEndKey : entry.endDate;
              const startCol = Math.max(0, diffDaysKeys(week.weekStartKey, clampedStart));
              const endCol = Math.min(7, diffDaysKeys(week.weekStartKey, clampedEnd) + 1);
              if (endCol > startCol) {
                weekSpans.push({ item: entry, start: startCol, end: endCol });
              }
            }

            const { placed, laneCount } = packHorizontalSpans(weekSpans);
            const trackHeight = Math.max(92, laneCount * LANE_HEIGHT_PX + 20);

            return (
              <div
                key={week.weekStartKey}
                className="grid grid-cols-[104px_1fr] border-b border-[#E6E6E6] last:border-b-0"
              >
                {/* Y-Axis Week Anchor */}
                <Link
                  to={`/week?date=${week.weekStartKey}`}
                  className="border-r border-[#E6E6E6] px-4 py-3.5 flex flex-col justify-between hover:bg-[#F7F7F7] transition-colors group"
                  title={`Zoom into week ${week.rangeShort}`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-mono text-sm font-medium tabular ${
                          week.isCurrentWeek ? "text-[#F24E1E]" : "text-black"
                        }`}
                      >
                        W{week.weekIndex}
                      </span>
                      <ArrowUpRight
                        className="w-3.5 h-3.5 text-[#BDBDBD] group-hover:text-black transition-colors"
                        strokeWidth={1.75}
                      />
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#666666] tabular">
                      {week.rangeShort}
                    </div>
                  </div>
                  <div className="font-mono text-[10px] text-[#BDBDBD] tabular">
                    ISO {pad2(week.isoWeek)}
                  </div>
                </Link>

                {/* X-Axis 7-Day Timeline Track */}
                <div className="relative flex flex-col">
                  {/* Top Date Strip */}
                  <div className="grid grid-cols-7 relative z-10">
                    {week.days.map((day) => (
                      <button
                        key={day.dateKey}
                        type="button"
                        onClick={() => openCreateFrame(day.dateKey, null)}
                        className="border-r border-[#F3F3F3] last:border-r-0 px-3 pt-2.5 pb-1.5 flex items-center justify-between text-left hover:bg-[#FAFAFA] transition-colors cursor-pointer"
                      >
                        <span
                          className={`text-xs tabular ${
                            day.isToday
                              ? "font-semibold text-[#F24E1E]"
                              : day.inMonth
                                ? "font-medium text-black"
                                : "font-light text-[#CCCCCC]"
                          }`}
                        >
                          {day.dayNumber === 1 || !day.inMonth
                            ? `${day.monthShort} ${day.dayNumber}`
                            : pad2(day.dayNumber)}
                        </span>
                        {day.isToday && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[#F24E1E]"
                            aria-label="Today"
                          />
                        )}
                      </button>
                    ))}
                  </div>

                  {/* Bar Timeline Canvas */}
                  <div
                    className="relative flex-1"
                    style={{ minHeight: `${trackHeight}px` }}
                  >
                    {/* Faint Vertical Day Column Grid & Click Targets */}
                    <div className="absolute inset-0 grid grid-cols-7">
                      {week.days.map((day) => (
                        <button
                          key={day.dateKey}
                          type="button"
                          onClick={() => openCreateFrame(day.dateKey, null)}
                          className={`h-full border-r border-[#F3F3F3] last:border-r-0 hover:bg-[#FAFAFA] transition-colors cursor-pointer ${
                            !day.inMonth ? "bg-[#FCFCFC]" : "bg-transparent"
                          }`}
                          aria-label={`Add entry on ${day.dateKey}`}
                        />
                      ))}
                    </div>

                    {/* Solid Colored Horizontal Bars with Text Inside */}
                    {placed.map(({ item: entry, start, end, lane }) => {
                      const leftPct = (start / 7) * 100;
                      const widthPct = ((end - start) / 7) * 100;

                      return (
                        <div
                          key={entry.occurrenceId}
                          style={{
                            left: `calc(${leftPct}% + 5px)`,
                            width: `calc(${widthPct}% - 10px)`,
                            top: `${6 + lane * LANE_HEIGHT_PX}px`,
                            backgroundColor: entry.isDone ? "#EFEFF1" : entry.color,
                          }}
                          className="absolute z-10 h-[24px] px-2 rounded-md flex items-center gap-1.5 transition-opacity hover:opacity-90"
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
                            {entry.isDone && (
                              <Check className="w-2.5 h-2.5" strokeWidth={2.5} />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditFrame(entry);
                            }}
                            className="flex-1 min-w-0 text-left flex items-baseline gap-1 cursor-pointer"
                            title={entry.title}
                          >
                            {entry.startMinutes !== null && (
                              <span
                                className={`font-mono text-[10px] shrink-0 tabular ${
                                  entry.isDone ? "text-[#999999]" : "text-white/80"
                                }`}
                              >
                                {formatMinutes(entry.startMinutes)}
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
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
