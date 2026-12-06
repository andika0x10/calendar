import type { AppPrismaClient } from "./db.server";
import { expandEventsInRange } from "../calendar-engine";
import type { ScheduledReminderInput } from "../../../workers/calendar-do";

export async function syncEventToDurableObject(
  env: Env,
  prisma: AppPrismaClient,
  eventId: string,
): Promise<void> {
  try {
    const stub = env.USER_CALENDAR_DO.getByName("owner");
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: { calendar: true, exceptions: true, reminders: true },
    });

    await stub.removeEventReminders(eventId);

    if (event && event.reminders.length > 0) {
      const settings = await prisma.ownerSettings.findUnique({
        where: { id: "owner" },
      });
      const envMap = env as unknown as Record<string, string | undefined>;
      const ownerEmail = settings?.email || envMap.OWNER_EMAIL || "";
      const timezone = settings?.timezone || envMap.APP_TIMEZONE || "Asia/Jakarta";

      const now = new Date();
      const windowEnd = new Date(now.getTime() + 72 * 60 * 60 * 1000);
      const occurrences = expandEventsInRange([event], now, windowEnd);

      const batch: ScheduledReminderInput[] = [];
      for (const occ of occurrences) {
        for (const rem of event.reminders) {
          const fireAtMs = occ.startAt.getTime() - rem.minutesBefore * 60_000;
          if (fireAtMs >= now.getTime() - 30_000) {
            batch.push({
              id: `${occ.eventId}:${occ.startAt.toISOString()}:${rem.id}`,
              eventId: occ.eventId,
              title: occ.title,
              startAtIso: occ.startAt.toISOString(),
              fireAtMs,
              minutesBefore: rem.minutesBefore,
              channel: rem.channel,
              ownerEmail,
              timezone,
            });
          }
        }
      }

      if (batch.length > 0) {
        await stub.scheduleReminders(batch);
      }
    }

    await stub.broadcastChange({ type: "CALENDAR_UPDATED", entityId: eventId });
  } catch (err) {
    console.error("Failed to sync event to Durable Object:", err);
  }
}

export async function broadcastDomainChange(
  env: Env,
  type: "CALENDAR_UPDATED" | "TASKS_UPDATED" | "SETTINGS_UPDATED",
  entityId?: string,
): Promise<void> {
  try {
    const stub = env.USER_CALENDAR_DO.getByName("owner");
    await stub.broadcastChange({ type, entityId });
  } catch (err) {
    console.error("Failed to broadcast change to Durable Object:", err);
  }
}
