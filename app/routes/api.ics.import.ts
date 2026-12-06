import { data } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/api.ics.import";
import { ensureOwnerBootstrap, getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";
import { parseIcs } from "~/lib/ics";
import { broadcastDomainChange } from "~/lib/server/sync.server";

export async function action({ request }: Route.ActionArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);
  const { calendars } = await ensureOwnerBootstrap(prisma);

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return data({ ok: false, message: "File .ics tidak ditemukan." }, { status: 400 });
  }

  const text = await file.text();
  const parsed = parseIcs(text);

  if (parsed.length === 0) {
    return data({ ok: false, message: "Tidak ada jadwal valid di dalam file .ics." }, { status: 400 });
  }

  const defaultCalId =
    calendars.find((c) => c.isDefault)?.id || calendars[0].id;

  let imported = 0;
  for (const ev of parsed.slice(0, 500)) {
    await prisma.event.create({
      data: {
        calendarId: defaultCalId,
        title: ev.title,
        description: ev.description,
        startAt: ev.startAt,
        endAt: ev.endAt,
        isAllDay: ev.isAllDay,
        rrule: ev.rrule,
      },
    });
    imported++;
  }

  await broadcastDomainChange(env, "CALENDAR_UPDATED");
  return data({
    ok: true,
    imported,
    message: `Berhasil mengimpor ${imported} jadwal ke kalender Anda.`,
  });
}
