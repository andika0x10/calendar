import { data } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/api.events";
import { ensureOwnerBootstrap, getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";
import {
  broadcastDomainChange,
  syncEventToDurableObject,
} from "~/lib/server/sync.server";

export async function action({ request }: Route.ActionArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);
  const { calendars } = await ensureOwnerBootstrap(prisma);

  const formData = await request.formData();
  const intent = String(formData.get("intent") || "");

  if (intent === "create") {
    const title = String(formData.get("title") || "").trim();
    if (!title) return data({ ok: false, error: "Judul wajib diisi" }, { status: 400 });

    const calendarId =
      String(formData.get("calendarId") || "") ||
      calendars.find((c) => c.isDefault)?.id ||
      calendars[0].id;
    const startAt = new Date(String(formData.get("startAt")));
    const endAt = new Date(String(formData.get("endAt")));
    const isAllDay = formData.get("isAllDay") === "true";
    const rrule = String(formData.get("rrule") || "").trim() || null;
    const description = String(formData.get("description") || "").trim() || null;
    const reminderMins = Number(formData.get("reminderMins") ?? -1);
    const reminderChannel = String(formData.get("reminderChannel") || "both");

    const created = await prisma.event.create({
      data: {
        calendarId,
        title,
        startAt,
        endAt,
        isAllDay,
        rrule,
        description,
      },
    });

    if (reminderMins >= 0) {
      await prisma.reminder.create({
        data: {
          eventId: created.id,
          minutesBefore: reminderMins,
          channel: reminderChannel,
        },
      });
    }

    await syncEventToDurableObject(env, prisma, created.id);
    return data({ ok: true, id: created.id });
  }

  if (intent === "update") {
    const id = String(formData.get("id") || "");
    const title = String(formData.get("title") || "").trim();
    if (!id || !title) {
      return data({ ok: false, error: "Data tidak valid" }, { status: 400 });
    }

    const calendarId = String(formData.get("calendarId") || "");
    const startAt = new Date(String(formData.get("startAt")));
    const endAt = new Date(String(formData.get("endAt")));
    const isAllDay = formData.get("isAllDay") === "true";
    const rrule = String(formData.get("rrule") || "").trim() || null;
    const description = String(formData.get("description") || "").trim() || null;
    const reminderMins = Number(formData.get("reminderMins") ?? -1);
    const reminderChannel = String(formData.get("reminderChannel") || "both");

    await prisma.event.update({
      where: { id },
      data: {
        calendarId,
        title,
        startAt,
        endAt,
        isAllDay,
        rrule,
        description,
      },
    });

    await prisma.reminder.deleteMany({ where: { eventId: id } });
    if (reminderMins >= 0) {
      await prisma.reminder.create({
        data: {
          eventId: id,
          minutesBefore: reminderMins,
          channel: reminderChannel,
        },
      });
    }

    await syncEventToDurableObject(env, prisma, id);
    return data({ ok: true, id });
  }

  if (intent === "move") {
    const id = String(formData.get("id") || "");
    const startAt = new Date(String(formData.get("startAt")));
    const endAt = new Date(String(formData.get("endAt")));
    if (!id) return data({ ok: false }, { status: 400 });

    await prisma.event.update({
      where: { id },
      data: { startAt, endAt },
    });
    await syncEventToDurableObject(env, prisma, id);
    return data({ ok: true, id });
  }

  if (intent === "cancel_occurrence") {
    const id = String(formData.get("id") || "");
    const originalStartAt = new Date(String(formData.get("originalStartAt")));
    if (!id) return data({ ok: false }, { status: 400 });

    await prisma.eventException.create({
      data: {
        eventId: id,
        originalStartAt,
        isCancelled: true,
      },
    });
    await syncEventToDurableObject(env, prisma, id);
    return data({ ok: true, id });
  }

  if (intent === "delete") {
    const id = String(formData.get("id") || "");
    if (!id) return data({ ok: false }, { status: 400 });

    await prisma.event.delete({ where: { id } });
    try {
      const stub = env.USER_CALENDAR_DO.getByName("owner");
      await stub.removeEventReminders(id);
    } catch {
      // ignore if DO unavailable
    }
    await broadcastDomainChange(env, "CALENDAR_UPDATED", id);
    return data({ ok: true, id });
  }

  return data({ ok: false, error: "Intent tidak dikenal" }, { status: 400 });
}
