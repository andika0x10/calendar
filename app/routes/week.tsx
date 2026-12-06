import { useOutletContext } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/week";
import { ensureOwnerBootstrap, getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";
import { loadSerializedEventsInRange } from "~/lib/server/events-query.server";
import {
  endOfDay,
  getWeekDays,
  hydrateEvents,
  parseDateKey,
  startOfDay,
} from "~/lib/calendar-engine";
import { TimeGrid } from "~/components/time-grid";
import type { CalendarShellContext } from "./calendar-layout";

export function meta() {
  return [{ title: "Minggu — Personal Calendar" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);
  const { settings } = await ensureOwnerBootstrap(prisma);

  const url = new URL(request.url);
  const anchor = parseDateKey(url.searchParams.get("date"));
  const days = getWeekDays(anchor, settings.weekStartsOn);
  const rangeStart = startOfDay(days[0]);
  const rangeEnd = endOfDay(days[6]);

  const events = await loadSerializedEventsInRange(prisma, rangeStart, rangeEnd);
  return { events };
}

export default function WeekView({ loaderData }: Route.ComponentProps) {
  const ctx = useOutletContext<CalendarShellContext>();
  const days = getWeekDays(ctx.anchorDate, ctx.settings.weekStartsOn);
  const events = hydrateEvents(loaderData.events);

  return (
    <TimeGrid
      days={days}
      events={events}
      use24Hour={ctx.settings.use24Hour}
      onCreateRange={(start, end, isAllDay) =>
        ctx.openCreateModal(start, end, isAllDay)
      }
      onSelectEvent={(ev) => ctx.openEditModal(ev)}
    />
  );
}
