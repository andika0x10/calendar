import { Link, useOutletContext } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/year";
import { ensureOwnerBootstrap, getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";
import { loadSerializedEventsInRange } from "~/lib/server/events-query.server";
import {
  formatDateKey,
  getMonthGrid,
  isSameDay,
  parseDateKey,
} from "~/lib/calendar-engine";
import type { CalendarShellContext } from "./calendar-layout";

export function meta() {
  return [{ title: "Tahun — Personal Calendar" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);
  await ensureOwnerBootstrap(prisma);

  const url = new URL(request.url);
  const anchor = parseDateKey(url.searchParams.get("date"));
  const year = anchor.getFullYear();

  const events = await loadSerializedEventsInRange(
    prisma,
    new Date(year, 0, 1, 0, 0, 0),
    new Date(year, 11, 31, 23, 59, 59),
  );

  // Return lightweight date-count map for the year
  const counts: Record<string, number> = {};
  for (const ev of events) {
    const key = formatDateKey(new Date(ev.startAt));
    counts[key] = (counts[key] || 0) + 1;
  }

  return { year, counts };
}

const SHORT_MON = ["S", "S", "R", "K", "J", "S", "M"];
const SHORT_SUN = ["M", "S", "S", "R", "K", "J", "S"];

export default function YearView({ loaderData }: Route.ComponentProps) {
  const ctx = useOutletContext<CalendarShellContext>();
  const { year, counts } = loaderData;
  const today = new Date();
  const labels = ctx.settings.weekStartsOn === 1 ? SHORT_MON : SHORT_SUN;

  return (
    <div className="px-6 md:px-12 py-10 md:py-14 bg-white">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-12 gap-y-14">
        {Array.from({ length: 12 }, (_, monthIdx) => {
          const monthDate = new Date(year, monthIdx, 1);
          const monthName = new Intl.DateTimeFormat("id-ID", {
            month: "long",
          }).format(monthDate);
          const days = getMonthGrid(monthDate, ctx.settings.weekStartsOn);

          return (
            <section key={monthIdx}>
              <Link
                to={`/month?date=${formatDateKey(monthDate)}`}
                className="font-display text-lg font-semibold tracking-tight text-[#09090B] capitalize hover:underline underline-offset-4"
              >
                {monthName}
              </Link>

              <div className="grid grid-cols-7 text-center mt-4 mb-2">
                {labels.map((l, i) => (
                  <span key={i} className="text-[10px] text-[#A1A1AA]">
                    {l}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-1.5 text-center tabular">
                {days.map((day) => {
                  const inMonth = day.getMonth() === monthIdx;
                  const key = formatDateKey(day);
                  const isToday = isSameDay(day, today);
                  const hasEvents = Boolean(counts[key]);

                  if (!inMonth) {
                    return <span key={key} className="h-7" />;
                  }

                  return (
                    <Link
                      key={key}
                      to={`/day?date=${key}`}
                      className={`relative mx-auto w-7 h-7 flex flex-col items-center justify-center rounded-full text-xs transition-colors ${
                        isToday
                          ? "bg-[#E11D48] text-white font-semibold"
                          : hasEvents
                            ? "text-[#09090B] font-semibold hover:bg-[#FAFAFA]"
                            : "text-[#52525B] hover:bg-[#FAFAFA]"
                      }`}
                    >
                      <span>{day.getDate()}</span>
                      {hasEvents && !isToday && (
                        <span className="w-1 h-1 rounded-full bg-[#09090B] absolute bottom-0.5" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
