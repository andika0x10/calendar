import { rrulestr } from "rrule";

export interface CalendarMeta {
  id: string;
  name: string;
  color: string;
  isVisible: boolean;
  isDefault: boolean;
}

export interface EventExceptionLike {
  id: string;
  eventId: string;
  originalStartAt: Date | string;
  isCancelled: boolean;
  overrideTitle: string | null;
  overrideStartAt: Date | string | null;
  overrideEndAt: Date | string | null;
}

export interface ReminderLike {
  id: string;
  minutesBefore: number;
  channel: string;
}

export interface RawEventLike {
  id: string;
  calendarId: string;
  title: string;
  description: string | null;
  startAt: Date | string;
  endAt: Date | string;
  timezone: string;
  isAllDay: boolean;
  rrule: string | null;
  recurrenceEnd: Date | string | null;
  calendar?: CalendarMeta;
  exceptions?: EventExceptionLike[];
  reminders?: ReminderLike[];
}

export interface ExpandedEvent {
  instanceId: string;
  eventId: string;
  calendarId: string;
  calendarName: string;
  calendarColor: string;
  title: string;
  description: string | null;
  startAt: Date;
  endAt: Date;
  originalStartAt: Date;
  isAllDay: boolean;
  isRecurring: boolean;
  rrule: string | null;
  reminders: ReminderLike[];
}

export interface SerializedEvent {
  instanceId: string;
  eventId: string;
  calendarId: string;
  calendarName: string;
  calendarColor: string;
  title: string;
  description: string | null;
  startAt: string;
  endAt: string;
  originalStartAt: string;
  isAllDay: boolean;
  isRecurring: boolean;
  rrule: string | null;
  reminders: ReminderLike[];
}

export function hydrateEvents(events: SerializedEvent[]): ExpandedEvent[] {
  return events.map((ev) => ({
    ...ev,
    startAt: new Date(ev.startAt),
    endAt: new Date(ev.endAt),
    originalStartAt: new Date(ev.originalStartAt),
  }));
}

export interface PositionedEvent extends ExpandedEvent {
  topPercent: number;
  heightPercent: number;
  column: number;
  totalColumns: number;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

export function expandEventsInRange(
  events: RawEventLike[],
  rangeStart: Date,
  rangeEnd: Date,
): ExpandedEvent[] {
  const result: ExpandedEvent[] = [];

  for (const ev of events) {
    if (ev.calendar && !ev.calendar.isVisible) continue;

    const start = toDate(ev.startAt);
    const end = toDate(ev.endAt);
    const durationMs = Math.max(15 * 60_000, end.getTime() - start.getTime());
    const calendarName = ev.calendar?.name ?? "Pribadi";
    const calendarColor = ev.calendar?.color ?? "#09090B";
    const reminders = ev.reminders ?? [];

    if (!ev.rrule) {
      if (end >= rangeStart && start <= rangeEnd) {
        result.push({
          instanceId: ev.id,
          eventId: ev.id,
          calendarId: ev.calendarId,
          calendarName,
          calendarColor,
          title: ev.title,
          description: ev.description,
          startAt: start,
          endAt: end,
          originalStartAt: start,
          isAllDay: ev.isAllDay,
          isRecurring: false,
          rrule: null,
          reminders,
        });
      }
      continue;
    }

    try {
      const rule = rrulestr(ev.rrule, { dtstart: start });
      const searchStart = new Date(rangeStart.getTime() - durationMs);
      const searchEnd = ev.recurrenceEnd
        ? new Date(Math.min(rangeEnd.getTime(), toDate(ev.recurrenceEnd).getTime()))
        : rangeEnd;

      const dates = rule.between(searchStart, searchEnd, true);
      const exceptions = ev.exceptions ?? [];

      for (const occStart of dates) {
        const matchedEx = exceptions.find(
          (ex) => Math.abs(toDate(ex.originalStartAt).getTime() - occStart.getTime()) < 60_000,
        );
        if (matchedEx?.isCancelled) continue;

        const actualStart = matchedEx?.overrideStartAt
          ? toDate(matchedEx.overrideStartAt)
          : occStart;
        const actualEnd = matchedEx?.overrideEndAt
          ? toDate(matchedEx.overrideEndAt)
          : new Date(actualStart.getTime() + durationMs);

        if (actualEnd < rangeStart || actualStart > rangeEnd) continue;

        result.push({
          instanceId: `${ev.id}::${occStart.toISOString()}`,
          eventId: ev.id,
          calendarId: ev.calendarId,
          calendarName,
          calendarColor,
          title: matchedEx?.overrideTitle || ev.title,
          description: ev.description,
          startAt: actualStart,
          endAt: actualEnd,
          originalStartAt: occStart,
          isAllDay: ev.isAllDay,
          isRecurring: true,
          rrule: ev.rrule,
          reminders,
        });
      }
    } catch {
      // Fallback to single occurrence if RRULE is malformed
      if (end >= rangeStart && start <= rangeEnd) {
        result.push({
          instanceId: ev.id,
          eventId: ev.id,
          calendarId: ev.calendarId,
          calendarName,
          calendarColor,
          title: ev.title,
          description: ev.description,
          startAt: start,
          endAt: end,
          originalStartAt: start,
          isAllDay: ev.isAllDay,
          isRecurring: false,
          rrule: ev.rrule,
          reminders,
        });
      }
    }
  }

  result.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  return result;
}

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key: string | null | undefined): Date {
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

export function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

export function getStartOfWeek(date: Date, weekStartsOn = 1): Date {
  const d = startOfDay(date);
  const day = d.getDay();
  const diff = (day - weekStartsOn + 7) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

export function getWeekDays(anchor: Date, weekStartsOn = 1): Date[] {
  const start = getStartOfWeek(anchor, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function getMonthGrid(anchor: Date, weekStartsOn = 1): Date[] {
  const firstOfMonth = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const gridStart = getStartOfWeek(firstOfMonth, weekStartsOn);
  return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
}

export function getISOWeekNumber(date: Date): number {
  const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function formatTime(date: Date, use24Hour = true): string {
  const h = date.getHours();
  const m = String(date.getMinutes()).padStart(2, "0");
  if (use24Hour) {
    return `${String(h).padStart(2, "0")}:${m}`;
  }
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${m} ${suffix}`;
}

export function formatHourLabel(hour: number, use24Hour = true): string {
  if (use24Hour) {
    return `${String(hour).padStart(2, "0")}:00`;
  }
  if (hour === 0) return "12 AM";
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return "12 PM";
  return `${hour - 12} PM`;
}

export function formatMonthYear(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(date);
}

export function formatDayHeader(date: Date): { weekday: string; dayNum: string } {
  const weekday = new Intl.DateTimeFormat("id-ID", { weekday: "short" }).format(date);
  const dayNum = String(date.getDate()).padStart(2, "0");
  return { weekday, dayNum };
}

export function layoutDayEvents(dayEvents: ExpandedEvent[], dayDate: Date): PositionedEvent[] {
  const dayStartMs = startOfDay(dayDate).getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  const timed = dayEvents
    .filter((e) => !e.isAllDay)
    .map((e) => {
      const clampedStart = Math.max(dayStartMs, e.startAt.getTime());
      const clampedEnd = Math.min(dayStartMs + dayMs, Math.max(clampedStart + 15 * 60_000, e.endAt.getTime()));
      return {
        event: e,
        startMs: clampedStart,
        endMs: clampedEnd,
      };
    })
    .sort((a, b) => a.startMs - b.startMs || b.endMs - a.endMs);

  const positioned: PositionedEvent[] = [];
  let cluster: typeof timed = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const columns: Array<typeof timed> = [];
    const colAssignments = new Map<string, number>();

    for (const item of cluster) {
      let placed = false;
      for (let c = 0; c < columns.length; c++) {
        const lastInCol = columns[c][columns[c].length - 1];
        if (lastInCol.endMs <= item.startMs) {
          columns[c].push(item);
          colAssignments.set(item.event.instanceId, c);
          placed = true;
          break;
        }
      }
      if (!placed) {
        columns.push([item]);
        colAssignments.set(item.event.instanceId, columns.length - 1);
      }
    }

    const totalColumns = columns.length;
    for (const item of cluster) {
      const topPercent = ((item.startMs - dayStartMs) / dayMs) * 100;
      const heightPercent = Math.max(2.1, ((item.endMs - item.startMs) / dayMs) * 100);
      positioned.push({
        ...item.event,
        topPercent,
        heightPercent,
        column: colAssignments.get(item.event.instanceId) ?? 0,
        totalColumns,
      });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const item of timed) {
    if (cluster.length === 0 || item.startMs < clusterEnd) {
      cluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.endMs);
    } else {
      flushCluster();
      cluster.push(item);
      clusterEnd = item.endMs;
    }
  }
  flushCluster();

  return positioned;
}

export interface QuickAddResult {
  title: string;
  startAt: Date;
  endAt: Date;
  isAllDay: boolean;
}

const WEEKDAY_MAP: Record<string, number> = {
  minggu: 0,
  ahad: 0,
  sunday: 0,
  sun: 0,
  senin: 1,
  monday: 1,
  mon: 1,
  selasa: 2,
  tuesday: 2,
  tue: 2,
  rabu: 3,
  wednesday: 3,
  wed: 3,
  kamis: 4,
  thursday: 4,
  thu: 4,
  jumat: 5,
  friday: 5,
  fri: 5,
  sabtu: 6,
  saturday: 6,
  sat: 6,
};

export function parseQuickAdd(input: string, refDate = new Date()): QuickAddResult | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let text = trimmed;
  let targetDate = startOfDay(refDate);

  // Check "besok" / "tomorrow" / "lusa" / "hari ini" / "today"
  if (/\b(besok|tomorrow)\b/i.test(text)) {
    targetDate = addDays(targetDate, 1);
    text = text.replace(/\b(besok|tomorrow)\b/i, "").trim();
  } else if (/\blusa\b/i.test(text)) {
    targetDate = addDays(targetDate, 2);
    text = text.replace(/\blusa\b/i, "").trim();
  } else if (/\b(hari ini|today)\b/i.test(text)) {
    text = text.replace(/\b(hari ini|today)\b/i, "").trim();
  } else {
    // Check weekday names
    const weekdayRegex = new RegExp(
      `\\b(${Object.keys(WEEKDAY_MAP).join("|")})\\b`,
      "i",
    );
    const wdMatch = text.match(weekdayRegex);
    if (wdMatch) {
      const targetDay = WEEKDAY_MAP[wdMatch[1].toLowerCase()];
      const currentDay = targetDate.getDay();
      let delta = (targetDay - currentDay + 7) % 7;
      if (delta === 0) delta = 7;
      targetDate = addDays(targetDate, delta);
      text = text.replace(weekdayRegex, "").trim();
    }
  }

  // Check time range like "09:00 - 10:30" or "14.00-15.30"
  const rangeMatch = text.match(
    /\b(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})\b/,
  );
  if (rangeMatch) {
    const sh = Math.min(23, Number(rangeMatch[1]));
    const sm = Math.min(59, Number(rangeMatch[2]));
    const eh = Math.min(23, Number(rangeMatch[3]));
    const em = Math.min(59, Number(rangeMatch[4]));
    const startAt = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), sh, sm);
    let endAt = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), eh, em);
    if (endAt <= startAt) {
      endAt = new Date(startAt.getTime() + 60 * 60_000);
    }
    const title = text.replace(rangeMatch[0], "").replace(/\s{2,}/g, " ").trim() || "Jadwal Baru";
    return { title, startAt, endAt, isAllDay: false };
  }

  // Check single time like "09:30" or "jam 15:00"
  const singleMatch = text.match(/\b(?:jam\s+)?(\d{1,2})[:.](\d{2})\b/i);
  if (singleMatch) {
    const sh = Math.min(23, Number(singleMatch[1]));
    const sm = Math.min(59, Number(singleMatch[2]));
    const startAt = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), sh, sm);
    const endAt = new Date(startAt.getTime() + 60 * 60_000);
    const title = text.replace(singleMatch[0], "").replace(/\s{2,}/g, " ").trim() || "Jadwal Baru";
    return { title, startAt, endAt, isAllDay: false };
  }

  // Default: next full hour or 09:00
  const defaultHour = isSameDay(targetDate, refDate)
    ? Math.min(22, refDate.getHours() + 1)
    : 9;
  const startAt = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), defaultHour, 0);
  const endAt = new Date(startAt.getTime() + 60 * 60_000);
  return {
    title: text || trimmed,
    startAt,
    endAt,
    isAllDay: false,
  };
}
