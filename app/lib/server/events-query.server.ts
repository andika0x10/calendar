import type { AppPrismaClient } from "./db.server";
import { expandEventsInRange, type SerializedEvent } from "../calendar-engine";

export async function loadSerializedEventsInRange(
  prisma: AppPrismaClient,
  rangeStart: Date,
  rangeEnd: Date,
): Promise<SerializedEvent[]> {
  const rawEvents = await prisma.event.findMany({
    where: {
      calendar: { isVisible: true },
      OR: [
        { rrule: { not: null } },
        {
          startAt: { lte: rangeEnd },
          endAt: { gte: rangeStart },
        },
      ],
    },
    include: {
      calendar: true,
      exceptions: true,
      reminders: true,
    },
  });

  const expanded = expandEventsInRange(rawEvents, rangeStart, rangeEnd);
  return expanded.map((ev) => ({
    instanceId: ev.instanceId,
    eventId: ev.eventId,
    calendarId: ev.calendarId,
    calendarName: ev.calendarName,
    calendarColor: ev.calendarColor,
    title: ev.title,
    description: ev.description,
    startAt: ev.startAt.toISOString(),
    endAt: ev.endAt.toISOString(),
    originalStartAt: ev.originalStartAt.toISOString(),
    isAllDay: ev.isAllDay,
    isRecurring: ev.isRecurring,
    rrule: ev.rrule,
    reminders: ev.reminders,
  }));
}
