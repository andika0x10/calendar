import { Link, useOutletContext } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/month";
import { ensureOwnerBootstrap, getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";
import { loadSerializedEventsInRange } from "~/lib/server/events-query.server";
import {
  endOfDay,
  formatDateKey,
  formatTime,
  getMonthGrid,
  hydrateEvents,
  isSameDay,
  parseDateKey,
  startOfDay,
} from "~/lib/calendar-engine";
import type { CalendarShellContext } from "./calendar-layout";

export function meta() {
  return [{ title: "Bulan — Personal Calendar" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);
  const { settings } = await ensureOwnerBootstrap(prisma);

  const url = new URL(request.url);
  const anchor = parseDateKey(url.searchParams.get("date"));
  const days = getMonthGrid(anchor, settings.weekStartsOn);

  const events = await loadSerializedEventsInRange(
    prisma,
    startOfDay(days[0]),
    endOfDay(days[days.length - 1]),
  );

  return { events };
}

const WEEKDAYS_MON = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
const WEEKDAYS_SUN = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export default function MonthView({ loaderData }: Route.ComponentProps) {
  const ctx = useOutletContext<CalendarShellContext>();
  const days = getMonthGrid(ctx.anchorDate, ctx.settings.weekStartsOn);
  const events = hydrateEvents(loaderData.events);
  const today = new Date();
  const labels = ctx.settings.weekStartsOn === 1 ? WEEKDAYS_MON : WEEKDAYS_SUN;

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Weekday labels */}
      <div className="grid grid-cols-7 border-b border-[#EAEAEF] px-2 sm:px-4 md:px-6 py-2.5 sm:py-3 shrink-0">
        {labels.map((label) => (
          <div
            key={label}
            className="text-[11px] sm:text-xs font-medium text-[#71717A] px-1 sm:px-2"
          >
            <span className="sm:hidden">{label.slice(0, 3)}</span>
            <span className="hidden sm:inline">{label}</span>
          </div>
        ))}
      </div>

      {/* 6-row Swiss Architectural Month Grid */}
      <div className="flex-1 grid grid-cols-7 grid-rows-6 px-2 sm:px-4 md:px-6 pb-4">
        {days.map((day) => {
          const inMonth = day.getMonth() === ctx.anchorDate.getMonth();
          const isToday = isSameDay(day, today);
          const dateKey = formatDateKey(day);
          const dStart = startOfDay(day).getTime();
          const dEnd = endOfDay(day).getTime();
          const dayEvents = events.filter(
            (ev) =>
              ev.startAt.getTime() <= dEnd && ev.endAt.getTime() >= dStart,
          );

          return (
            <div
              key={dateKey}
              onClick={() => {
                const start = new Date(
                  day.getFullYear(),
                  day.getMonth(),
                  day.getDate(),
                  9,
                  0,
                );
                const end = new Date(start.getTime() + 60 * 60_000);
                ctx.openCreateModal(start, end, false);
              }}
              className="group min-h-20 sm:min-h-28 p-1.5 sm:p-2.5 border-b border-r border-[#F1F1F4] nth-[7n]:border-r-0 hover:bg-[#FAFAFA] transition-colors cursor-pointer flex flex-col"
            >
              <div className="flex items-center justify-between mb-2">
                <Link
                  to={`/day?date=${dateKey}`}
                  onClick={(e) => e.stopPropagation()}
                  className={`inline-flex items-center justify-center font-display text-base font-semibold tabular leading-none transition-colors ${
                    isToday
                      ? "w-7 h-7 rounded-full bg-[#09090B] text-white"
                      : inMonth
                        ? "h-7 px-1 text-[#09090B] hover:text-[#52525B]"
                        : "h-7 px-1 text-[#D4D4D8]"
                  }`}
                >
                  {String(day.getDate()).padStart(2, "0")}
                </Link>
                <span className="hidden sm:inline text-[11px] text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity">
                  + Tambah
                </span>
              </div>

              <div className="space-y-1 flex-1 overflow-hidden">
                {dayEvents.slice(0, 3).map((ev) => (
                  <button
                    key={ev.instanceId}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      ctx.openEditModal(ev);
                    }}
                    className="w-full text-left flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs bg-[#FAFAFA] hover:bg-[#EAEAEF] transition-colors truncate cursor-pointer"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: ev.calendarColor }}
                    />
                    {!ev.isAllDay && (
                      <span className="text-[11px] text-[#71717A] tabular shrink-0">
                        {formatTime(ev.startAt, ctx.settings.use24Hour)}
                      </span>
                    )}
                    <span className="text-[#09090B] font-medium truncate">
                      {ev.title}
                    </span>
                  </button>
                ))}
                {dayEvents.length > 3 && (
                  <div className="text-[11px] text-[#71717A] px-1.5 tabular">
                    +{dayEvents.length - 3} lainnya
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
