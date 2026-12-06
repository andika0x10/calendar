import { data } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/api.tasks";
import { ensureOwnerBootstrap, getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";
import {
  broadcastDomainChange,
  syncEventToDurableObject,
} from "~/lib/server/sync.server";

export async function action({ request }: Route.ActionArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);
  const { calendars, settings } = await ensureOwnerBootstrap(prisma);

  const formData = await request.formData();
  const intent = String(formData.get("intent") || "");

  if (intent === "create") {
    const title = String(formData.get("title") || "").trim();
    const durationMins = Math.max(15, Number(formData.get("durationMins") || 30));
    if (!title) return data({ ok: false }, { status: 400 });

    const created = await prisma.task.create({
      data: { title, durationMins },
    });
    await broadcastDomainChange(env, "TASKS_UPDATED", created.id);
    return data({ ok: true, id: created.id });
  }

  if (intent === "toggle") {
    const id = String(formData.get("id") || "");
    const isCompleted = formData.get("isCompleted") === "true";
    if (!id) return data({ ok: false }, { status: 400 });

    await prisma.task.update({
      where: { id },
      data: { isCompleted },
    });
    await broadcastDomainChange(env, "TASKS_UPDATED", id);
    return data({ ok: true });
  }

  if (intent === "delete") {
    const id = String(formData.get("id") || "");
    if (!id) return data({ ok: false }, { status: 400 });

    await prisma.task.delete({ where: { id } });
    await broadcastDomainChange(env, "TASKS_UPDATED", id);
    return data({ ok: true });
  }

  if (intent === "schedule_to_calendar") {
    const id = String(formData.get("id") || "");
    const startAt = new Date(String(formData.get("startAt")));
    const task = await prisma.task.findUnique({ where: { id } });
    if (!task) return data({ ok: false }, { status: 404 });

    const endAt = new Date(startAt.getTime() + task.durationMins * 60_000);
    const defaultCalId =
      calendars.find((c) => c.isDefault)?.id || calendars[0].id;

    const event = await prisma.event.create({
      data: {
        calendarId: defaultCalId,
        title: task.title,
        description: task.notes,
        startAt,
        endAt,
        isAllDay: false,
      },
    });

    await prisma.reminder.create({
      data: {
        eventId: event.id,
        minutesBefore: settings.defaultReminderMins,
        channel: "both",
      },
    });

    await prisma.task.update({
      where: { id: task.id },
      data: { scheduledSlot: startAt },
    });

    await syncEventToDurableObject(env, prisma, event.id);
    await broadcastDomainChange(env, "TASKS_UPDATED", task.id);
    return data({ ok: true, eventId: event.id });
  }

  return data({ ok: false }, { status: 400 });
}
