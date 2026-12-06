import { Link, useOutletContext } from "react-router";
import { env } from "cloudflare:workers";
import { ArrowUpRight } from "lucide-react";
import type { Route } from "./+types/year";
import { getPrisma } from "~/lib/server/db.server";
import { requireUser } from "~/lib/server/auth.server";
import { queryOccurrencesInRange } from "~/lib/server/entries.server";
import {
  buildYearMatrix,
  diffDaysKeys,
  getTodayKey,
  isValidDateKey,
  packHorizontalSpans,
  pad2,
  parseDateKey,
  type EntryOccurrence,
} from "~/lib/time-matrix";
import type { CanvasShellContext } from "./calendar-layout";

const LANE_HEIGHT_PX = 26;

export function meta() {
  return [{ title: "Year — Calendar" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  const user = await requireUser(request, prisma);

  const url = new URL(request.url);
  const todayKey = getTodayKey(user.timezone);
  const rawDate = url.searchParams.get("date");
  const anchorKey = isValidDateKey(rawDate) ? rawDate : todayKey;
  const year = parseDateKey(anchorKey).getFullYear();

  const matrix = buildYearMatrix(year, todayKey);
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

export default function YearView({ loaderData }: Route.ComponentProps) {
  const { matrix, entries } = loaderData;
  const { openCreateFrame, openEditFrame } =
    useOutletContext<CanvasShellContext>();

  const weekColumns = Array.from({ length: matrix.maxWeeks }, (_, i) => i + 1);
  const totalSlots = matrix.maxWeeks * 7;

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
        <div className="min-w-[880px]">
          {/* X-Axis Header: Month | Week 1 .. Week 5/6 */}
          <div className="grid grid-cols-[136px_1fr] border-b border-[#E6E6E6] bg-white">
            <div className="border-r border-[#E6E6E6] px-4 py-3 font-mono text-[11px] text-[#666666]">
              Month
            </div>
            <div
              className="grid"
              style={{
                gridTemplateColumns: `repeat(${matrix.maxWeeks}, minmax(0, 1fr))`,
              }}
            >
              {weekColumns.map((w) => (
                <div
                  key={w}
                  className="border-r border-[#F2F2F2] last:border-r-0 px-3.5 py-3 font-mono text-[11px] text-[#666666]"
                >
                  Week {w}
                </div>
              ))}
            </div>
          </div>

          {/* Y-Axis 12 Month Rows with Sleek Colored Horizontal Gantt Bars */}
          {matrix.months.map((month) => {
            const firstWeek = month.weeks[0]!;
            const monthStartKey = month.firstDateKey;
            const daysInMonth = new Date(
              matrix.year,
              month.monthIndex + 1,
              0,
            ).getDate();
            const monthEndKey = `${matrix.year}-${pad2(month.monthIndex + 1)}-${pad2(daysInMonth)}`;

            // Compute exact horizontal day slots across this month's week grid
            const monthSpans: Array<{
              item: EntryOccurrence;
              start: number;
              end: number;
            }> = [];

            for (const entry of entries) {
              if (entry.endDate < monthStartKey || entry.date > monthEndKey) {
                continue;
              }
              const clampedStart =
                entry.date < monthStartKey ? monthStartKey : entry.date;
              const clampedEnd =
                entry.endDate > monthEndKey ? monthEndKey : entry.endDate;

              const startSlot = Math.max(
                0,
                diffDaysKeys(firstWeek.weekStartKey, clampedStart),
              );
              const endSlot = Math.min(
                totalSlots,
                diffDaysKeys(firstWeek.weekStartKey, clampedEnd) + 1,
              );
              if (endSlot > startSlot) {
                monthSpans.push({ item: entry, start: startSlot, end: endSlot });
              }
            }

            const { placed, laneCount } = packHorizontalSpans(monthSpans);
            const trackHeight = Math.max(68, laneCount * LANE_HEIGHT_PX + 18);

            return (
              <div
                key={month.monthIndex}
                className="grid grid-cols-[136px_1fr] border-b border-[#E6E6E6] last:border-b-0"
              >
                {/* Y-Axis Month Anchor */}
                <Link
                  to={`/month?date=${month.firstDateKey}`}
                  className="border-r border-[#E6E6E6] px-4 py-3.5 flex items-start justify-between hover:bg-[#F7F7F7] transition-colors group"
                  title={`Zoom into ${month.monthFull} ${matrix.year}`}
                >
                  <span
                    className={`text-[15px] font-semibold tracking-[-0.02em] ${
                      month.isCurrentMonth ? "text-[#F24E1E]" : "text-black"
                    }`}
                  >
                    {month.monthFull}
                  </span>
                  <ArrowUpRight
                    className="w-3.5 h-3.5 text-[#BDBDBD] group-hover:text-black transition-colors mt-0.5"
                    strokeWidth={1.75}
                  />
                </Link>

                {/* X-Axis Week Columns + Continuous Timeline Bars */}
                <div className="relative flex flex-col">
                  {/* Week Sub-Headers */}
                  <div
                    className="grid relative z-10"
                    style={{
                      gridTemplateColumns: `repeat(${matrix.maxWeeks}, minmax(0, 1fr))`,
                    }}
                  >
                    {month.weeks.map((cell, idx) =>
                      cell ? (
                        <div
                          key={`${month.monthIndex}-hdr-${cell.weekIndex}`}
                          className="border-r border-[#F3F3F3] last:border-r-0 px-3 pt-2 pb-1 flex items-center justify-between"
                        >
                          <Link
                            to={`/week?date=${cell.weekStartKey}`}
                            className={`inline-flex items-center gap-1.5 font-mono text-[10px] tabular hover:underline underline-offset-2 ${
                              cell.isCurrentWeek
                                ? "text-[#F24E1E] font-medium"
                                : "text-[#888888] hover:text-black"
                            }`}
                          >
                            <span>{cell.label}</span>
                            {cell.isCurrentWeek && (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#F24E1E]" />
                            )}
                          </Link>
                        </div>
                      ) : (
                        <div
                          key={`${month.monthIndex}-hdr-empty-${idx}`}
                          className="border-r border-[#F3F3F3] last:border-r-0 bg-[#FCFCFC]"
                        />
                      ),
                    )}
                  </div>

                  {/* Bar Track */}
                  <div
                    className="relative flex-1"
                    style={{ minHeight: `${trackHeight}px` }}
                  >
                    {/* Faint Vertical Week Grid Columns */}
                    <div
                      className="absolute inset-0 grid"
                      style={{
                        gridTemplateColumns: `repeat(${matrix.maxWeeks}, minmax(0, 1fr))`,
                      }}
                    >
                      {month.weeks.map((cell, idx) =>
                        cell ? (
                          <button
                            key={`${month.monthIndex}-bg-${cell.weekIndex}`}
                            type="button"
                            onClick={() => openCreateFrame(cell.inMonthStartKey, null)}
                            className="h-full border-r border-[#F3F3F3] last:border-r-0 hover:bg-[#FAFAFA] transition-colors cursor-pointer"
                            aria-label={`Add entry in ${cell.label}`}
                          />
                        ) : (
                          <div
                            key={`${month.monthIndex}-bg-empty-${idx}`}
                            className="h-full border-r border-[#F3F3F3] last:border-r-0 bg-[#FCFCFC]"
                          />
                        ),
                      )}
                    </div>

                    {/* Solid Colored Horizontal Bars with Text Inside */}
                    {placed.map(({ item: entry, start, end, lane }) => {
                      const leftPct = (start / totalSlots) * 100;
                      const widthPct = Math.max(
                        (1 / totalSlots) * 100,
                        ((end - start) / totalSlots) * 100,
                      );

                      return (
                        <button
                          key={entry.occurrenceId}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditFrame(entry);
                          }}
                          style={{
                            left: `calc(${leftPct}% + 2px)`,
                            width: `calc(${widthPct}% - 4px)`,
                            top: `${5 + lane * LANE_HEIGHT_PX}px`,
                            backgroundColor: entry.isDone ? "#EFEFF1" : entry.color,
                          }}
                          title={`${entry.title} (${entry.date}${entry.endDate > entry.date ? ` – ${entry.endDate}` : ""})`}
                          className="absolute z-10 h-[21px] px-1.5 rounded flex items-center text-left transition-opacity hover:opacity-90 cursor-pointer"
                        >
                          <span
                            className={`block text-[10px] leading-none truncate ${
                              entry.isDone
                                ? "text-[#8E8E93] line-through font-normal"
                                : "text-white font-medium"
                            }`}
                          >
                            {entry.title}
                          </span>
                        </button>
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
