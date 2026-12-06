import { getPrisma } from "../app/lib/server/db.server";
import { expandEventsInRange } from "../app/lib/calendar-engine";
import { buildDailyDigestEmail, sendResendEmail } from "./resend";
import type { ScheduledReminderInput } from "./calendar-do";

export async function handleScheduled(
  controller: ScheduledController,
  env: Env,
): Promise<void> {
  const prisma = getPrisma(env.DB);
  const envMap = env as unknown as Record<string, string | undefined>;
  const settings = await prisma.ownerSettings.findUnique({
    where: { id: "owner" },
  });

  const timezone = settings?.timezone || envMap.APP_TIMEZONE || "Asia/Jakarta";
  const ownerEmail = settings?.email || envMap.OWNER_EMAIL || "";

  // 1. Always hydrate upcoming 48h reminders (including RRULE occurrences) into Durable Object
  const now = new Date();
  const windowEnd = new Date(now.getTime() + 48 * 60 * 60 * 1000);

  const rawEvents = await prisma.event.findMany({
    where: {
      OR: [
        { rrule: { not: null } },
        {
          startAt: { lte: windowEnd },
          endAt: { gte: now },
        },
      ],
    },
    include: {
      calendar: true,
      exceptions: true,
      reminders: true,
    },
  });

  const occurrences = expandEventsInRange(rawEvents, now, windowEnd);
  const remindersToSchedule: ScheduledReminderInput[] = [];

  for (const occ of occurrences) {
    const sourceEvent = rawEvents.find((e) => e.id === occ.eventId);
    if (!sourceEvent) continue;
    for (const rem of sourceEvent.reminders) {
      const fireAtMs = occ.startAt.getTime() - rem.minutesBefore * 60_000;
      if (fireAtMs >= now.getTime() - 30_000 && fireAtMs <= windowEnd.getTime()) {
        remindersToSchedule.push({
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

  if (remindersToSchedule.length > 0) {
    const stub = env.USER_CALENDAR_DO.getByName("owner");
    await stub.scheduleReminders(remindersToSchedule);
  }

  // 2. Daily Morning Digest (0 22 * * * UTC = 05:00 WIB) + expired session cleanup
  if (controller.cron === "0 22 * * *") {
    await prisma.session.deleteMany({
      where: { expiresAt: { lt: now } },
    });

    if (settings?.dailyDigestEnabled !== false && envMap.RESEND_API_KEY && ownerEmail) {
      const dayStart = new Date(now.getTime());
      const dayEnd = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const todayEvents = expandEventsInRange(rawEvents, dayStart, dayEnd);
      const activeTasks = await prisma.task.findMany({
        where: { isCompleted: false },
        orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
        take: 10,
      });

      const dateLabel = new Intl.DateTimeFormat("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: timezone,
      }).format(dayStart);

      const digest = buildDailyDigestEmail({
        dateLabel,
        events: todayEvents.map((ev) => ({
          title: ev.title,
          timeLabel: ev.isAllDay
            ? "Seharian"
            : `${new Intl.DateTimeFormat("id-ID", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
                timeZone: timezone,
              }).format(ev.startAt)} – ${new Intl.DateTimeFormat("id-ID", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
                timeZone: timezone,
              }).format(ev.endAt)}`,
        })),
        tasks: activeTasks.map((t) => ({ title: t.title })),
      });

      await sendResendEmail({
        apiKey: envMap.RESEND_API_KEY,
        from: envMap.RESEND_FROM_EMAIL,
        to: ownerEmail,
        ...digest,
      });
    }
  }
}
