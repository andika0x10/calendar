import { useOutletContext } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/schedule";
import { ensureOwnerBootstrap, getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";
import { loadSerializedEventsInRange } from "~/lib/server/events-query.server";
import {
  addDays,
  endOfDay,
  formatDateKey,
  formatTime,
  hydrateEvents,
  isSameDay,
  parseDateKey,
  startOfDay,
  type ExpandedEvent,
} from "~/lib/calendar-engine";
import type { CalendarShellContext } from "./calendar-layout";

export function meta() {
  return [{ title: "Agenda — Personal Calendar" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);
  await ensureOwnerBootstrap(prisma);

  const url = new URL(request.url);
  const anchor = parseDateKey(url.searchParams.get("date"));
  const rangeStart = startOfDay(anchor);
  const rangeEnd = endOfDay(addDays(anchor, 45));

  const events = await loadSerializedEventsInRange(prisma, rangeStart, rangeEnd);
  return { events };
}

export default function ScheduleView({ loaderData }: Route.ComponentProps) {
  const ctx = useOutletContext<CalendarShellContext>();
  const events = hydrateEvents(loaderData.events);
  const today = new Date();

  // Group events by date key
  const grouped = new Map<string, { date: Date; items: ExpandedEvent[] }>();
  for (const ev of events) {
    const key = formatDateKey(ev.startAt);
    const existing = grouped.get(key);
    if (existing) {
      existing.items.push(ev);
    } else {
      grouped.set(key, { date: startOfDay(ev.startAt), items: [ev] });
    }
  }

  const entries = Array.from(grouped.entries());

  return (
    <div className="max-w-3xl mx-auto px-6 md:px-10 py-12 md:py-16 bg-white">
      {entries.length === 0 ? (
        <div className="py-20">
          <p className="font-display text-2xl font-semibold tracking-tight text-[#09090B]">
            Kanvas Anda kosong untuk 45 hari ke depan.
          </p>
          <p className="text-sm text-[#71717A] mt-3">
            Tekan tombol <kbd className="px-1.5 py-0.5 border border-[#E4E4E7] text-xs text-[#09090B]">C</kbd> atau klik{" "}
            <button
              type="button"
              onClick={() => ctx.openCreateModal()}
              className="text-[#09090B] underline underline-offset-4"
            >
              Baru
            </button>{" "}
            untuk menambahkan jadwal pertama Anda.
          </p>
        </div>
      ) : (
        <div className="space-y-12">
          {entries.map(([key, group]) => {
            const isToday = isSameDay(group.date, today);
            const weekday = new Intl.DateTimeFormat("id-ID", {
              weekday: "long",
            }).format(group.date);
            const monthShort = new Intl.DateTimeFormat("id-ID", {
              month: "short",
            }).format(group.date);

            return (
              <section
                key={key}
                className="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-4 md:gap-10 items-start"
              >
                <div className="md:sticky md:top-28">
                  <div className="flex items-baseline gap-2.5">
                    <span
                      className={`font-display text-3xl font-semibold tracking-tight tabular ${
                        isToday ? "text-[#E11D48]" : "text-[#09090B]"
                      }`}
                    >
                      {String(group.date.getDate()).padStart(2, "0")}
                    </span>
                    <span className="text-xs font-medium text-[#71717A] uppercase">
                      {monthShort}
                    </span>
                  </div>
                  <div className="text-xs text-[#A1A1AA] mt-1 capitalize">
                    {isToday ? `Hari ini, ${weekday}` : weekday}
                  </div>
                </div>

                <div className="divide-y divide-[#F1F1F4] border-t border-[#F1F1F4] md:border-t-0">
                  {group.items.map((ev) => (
                    <button
                      key={ev.instanceId}
                      type="button"
                      onClick={() => ctx.openEditModal(ev)}
                      className="w-full text-left py-4 first:pt-1 flex items-start justify-between gap-6 hover:bg-[#FAFAFA] px-3 -mx-3 transition-colors group"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full mt-2 shrink-0"
                          style={{ backgroundColor: ev.calendarColor }}
                        />
                        <div className="min-w-0">
                          <div className="font-display text-lg font-medium tracking-tight text-[#09090B] group-hover:underline underline-offset-4">
                            {ev.title}
                          </div>
                          {ev.description && (
                            <div className="text-xs text-[#71717A] mt-1 truncate">
                              {ev.description}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="text-xs text-[#52525B] tabular shrink-0 pt-1">
                        {ev.isAllDay
                          ? "Seharian"
                          : `${formatTime(ev.startAt, ctx.settings.use24Hour)} – ${formatTime(ev.endAt, ctx.settings.use24Hour)}`}
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
