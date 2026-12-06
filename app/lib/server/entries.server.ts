import type { AppPrismaClient } from "./db.server";
import {
  addDaysToKey,
  expandEntriesInRange,
  formatLongDate,
  formatMinutes,
  getTodayKey,
  localDateTimeToUtcMs,
  type EntryOccurrence,
  type EntryRecord,
} from "../time-matrix";
import type { ScheduledEmailReminder } from "../../../workers/calendar-do";

export async function queryOccurrencesInRange(
  prisma: AppPrismaClient,
  userId: string,
  rangeStartKey: string,
  rangeEndKey: string,
): Promise<EntryOccurrence[]> {
  const rows = await prisma.entry.findMany({
    where: {
      userId,
      OR: [
        { recurrence: { not: null } },
        {
          date: { lte: rangeEndKey },
          endDate: { gte: rangeStartKey },
        },
        {
          date: {
            gte: rangeStartKey,
            lte: rangeEndKey,
          },
        },
      ],
    },
    orderBy: [{ date: "asc" }, { startMinutes: "asc" }, { createdAt: "asc" }],
  });

  return expandEntriesInRange(rows as EntryRecord[], rangeStartKey, rangeEndKey);
}

export async function syncEntryEmailReminders(
  env: Env,
  userId: string,
  entry: EntryRecord,
  userEmail: string,
  timezone: string,
): Promise<void> {
  const stub = env.USER_CALENDAR_DO.getByName(userId);
  await stub.removeEntryReminders(entry.id);

  if (entry.remindMinutesBefore === null || entry.remindMinutesBefore === undefined) {
    return;
  }
  if (!userEmail) return;

  const todayKey = getTodayKey(timezone);
  const windowEndKey = addDaysToKey(todayKey, 3);
  const occurrences = expandEntriesInRange([entry], todayKey, windowEndKey);

  const nowMs = Date.now();
  const maxMs = nowMs + 72 * 60 * 60 * 1000;
  const toSchedule: ScheduledEmailReminder[] = [];

  for (const occ of occurrences) {
    if (occ.isDone) continue;
    const anchorMinutes = occ.startMinutes ?? 7 * 60;
    const startUtcMs = localDateTimeToUtcMs(occ.date, anchorMinutes, timezone);
    const fireAtMs = startUtcMs - entry.remindMinutesBefore * 60_000;

    if (fireAtMs >= nowMs - 30_000 && fireAtMs <= maxMs) {
      const timePart =
        occ.startMinutes === null ? "All day" : formatMinutes(occ.startMinutes);
      toSchedule.push({
        id: `${occ.entryId}:${occ.date}`,
        entryId: occ.entryId,
        title: occ.title,
        dateLabel: `${formatLongDate(occ.date)} · ${timePart}`,
        fireAtMs,
        minutesBefore: entry.remindMinutesBefore,
        ownerEmail: userEmail,
        timezone,
      });
    }
  }

  if (toSchedule.length > 0) {
    await stub.scheduleEmailReminders(toSchedule);
  }
}

export async function removeEntryEmailReminders(
  env: Env,
  userId: string,
  entryId: string,
): Promise<void> {
  const stub = env.USER_CALENDAR_DO.getByName(userId);
  await stub.removeEntryReminders(entryId);
}
