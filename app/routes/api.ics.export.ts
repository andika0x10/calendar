import { env } from "cloudflare:workers";
import type { Route } from "./+types/api.ics.export";
import { getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";
import { generateIcs } from "~/lib/ics";

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);

  const events = await prisma.event.findMany({
    orderBy: { startAt: "asc" },
  });

  const ics = generateIcs(
    events.map((ev) => ({
      id: ev.id,
      title: ev.title,
      description: ev.description,
      startAt: ev.startAt,
      endAt: ev.endAt,
      isAllDay: ev.isAllDay,
      rrule: ev.rrule,
    })),
  );

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="personal-calendar.ics"',
    },
  });
}
