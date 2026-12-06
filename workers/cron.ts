import { getPrisma } from "../app/lib/server/db.server";
import {
  addDaysToKey,
  expandEntriesInRange,
  formatLongDate,
  formatMinutes,
  formatTimeSpan,
  getTodayKey,
  localDateTimeToUtcMs,
  type EntryRecord,
} from "../app/lib/time-matrix";
import { buildDailyDigestEmail, sendResendEmail } from "./resend";
import type { ScheduledEmailReminder } from "./calendar-do";

export async function handleScheduled(
  controller: ScheduledController,
  env: Env,
): Promise<void> {
  const prisma = getPrisma(env.DB);
  const envMap = env as unknown as Record<string, string | undefined>;
  const isDigestCron = controller.cron === "0 22 * * *";

  if (isDigestCron) {
    await prisma.session.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
  }

  const users = await prisma.user.findMany();
  const nowMs = Date.now();
  const maxMs = nowMs + 72 * 60 * 60 * 1000;

  for (const user of users) {
    const timezone = user.timezone || envMap.APP_TIMEZONE || "Asia/Jakarta";
    const todayKey = getTodayKey(timezone);
    const windowEndKey = addDaysToKey(todayKey, 3);

    const rawEntries = await prisma.entry.findMany({
      where: {
        userId: user.id,
        OR: [
          { recurrence: { not: null } },
          {
            date: {
              gte: todayKey,
              lte: windowEndKey,
            },
          },
        ],
      },
    });

    const occurrences = expandEntriesInRange(
      rawEntries as EntryRecord[],
      todayKey,
      windowEndKey,
    );

    // 1. Hydrate upcoming 72h exact-minute email reminders into this user's Durable Object
    if (user.email) {
      const toSchedule: ScheduledEmailReminder[] = [];

      for (const occ of occurrences) {
        if (occ.isDone || occ.remindMinutesBefore === null) continue;
        const anchorMinutes = occ.startMinutes ?? 7 * 60;
        const startUtcMs = localDateTimeToUtcMs(occ.date, anchorMinutes, timezone);
        const fireAtMs = startUtcMs - occ.remindMinutesBefore * 60_000;

        if (fireAtMs >= nowMs - 30_000 && fireAtMs <= maxMs) {
          const timePart =
            occ.startMinutes === null ? "All day" : formatMinutes(occ.startMinutes);
          toSchedule.push({
            id: `${occ.entryId}:${occ.date}`,
            entryId: occ.entryId,
            title: occ.title,
            dateLabel: `${formatLongDate(occ.date)} · ${timePart}`,
            fireAtMs,
            minutesBefore: occ.remindMinutesBefore,
            ownerEmail: user.email,
            timezone,
          });
        }
      }

      if (toSchedule.length > 0) {
        const stub = env.USER_CALENDAR_DO.getByName(user.id);
        await stub.scheduleEmailReminders(toSchedule);
      }
    }

    // 2. Daily Morning Digest (0 22 * * * UTC = 05:00 WIB)
    if (
      isDigestCron &&
      user.dailyDigestEnabled &&
      envMap.RESEND_API_KEY &&
      user.email
    ) {
      const todayEntries = occurrences.filter((occ) => occ.date === todayKey);
      const digest = buildDailyDigestEmail({
        dateLabel: formatLongDate(todayKey),
        entries: todayEntries.map((entry) => ({
          title: entry.title,
          timeLabel: formatTimeSpan(entry.startMinutes, entry.durationMinutes),
          isDone: entry.isDone,
        })),
      });

      await sendResendEmail({
        apiKey: envMap.RESEND_API_KEY,
        from: envMap.RESEND_FROM_EMAIL,
        to: user.email,
        ...digest,
      });
    }
  }
}
