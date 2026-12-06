export type RecurrenceKind = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

export const ENTRY_COLORS = [
  { name: "Blue", hex: "#0D99FF" },
  { name: "Black", hex: "#111111" },
  { name: "Purple", hex: "#9747FF" },
  { name: "Green", hex: "#14AE5C" },
  { name: "Orange", hex: "#F24E1E" },
  { name: "Amber", hex: "#D97706" },
  { name: "Pink", hex: "#E11D74" },
  { name: "Cyan", hex: "#0891B2" },
] as const;

export const DEFAULT_ENTRY_COLOR = ENTRY_COLORS[0].hex;

export interface EntryRecord {
  id: string;
  title: string;
  notes: string | null;
  date: string; // "YYYY-MM-DD"
  endDate: string | null; // Optional inclusive end date "YYYY-MM-DD"
  startMinutes: number | null; // 0..1439 or null for all-day
  durationMinutes: number | null;
  color: string;
  isDone: boolean;
  recurrence: string | null;
  recurrenceEnd: string | null;
  completedDates: string; // JSON string array
  remindMinutesBefore: number | null;
}

export interface EntryOccurrence {
  occurrenceId: string;
  entryId: string;
  title: string;
  notes: string | null;
  date: string; // Start date "YYYY-MM-DD"
  endDate: string; // Inclusive end date "YYYY-MM-DD" (equals date if single-day)
  originDate: string;
  startMinutes: number | null;
  durationMinutes: number | null;
  color: string;
  isDone: boolean;
  recurrence: RecurrenceKind | null;
  recurrenceEnd: string | null;
  remindMinutesBefore: number | null;
}

export function diffDaysKeys(startKey: string, endKey: string): number {
  const a = parseDateKey(startKey);
  const b = parseDateKey(endKey);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export interface PackedSpan<T> {
  item: T;
  start: number;
  end: number;
  lane: number;
}

export function packHorizontalSpans<T>(
  spans: Array<{ item: T; start: number; end: number }>,
): { placed: PackedSpan<T>[]; laneCount: number } {
  const sorted = [...spans].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return (b.end - b.start) - (a.end - a.start);
  });

  const laneEnds: number[] = [];
  const placed: PackedSpan<T>[] = [];

  for (const span of sorted) {
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= span.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(span.end);
    } else {
      laneEnds[lane] = span.end;
    }
    placed.push({ ...span, lane });
  }

  return { placed, laneCount: Math.max(1, laneEnds.length) };
}

export const DAY_NAMES_FULL = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export const DAY_NAMES_SHORT = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
] as const;

export const MONTH_NAMES_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const MONTH_NAMES_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export const HOURS_24 = Array.from({ length: 24 }, (_, i) => i);

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getTodayKey(timezone?: string): string {
  if (!timezone) {
    return formatDateKey(new Date());
  }
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback to local date
  }
  return formatDateKey(new Date());
}

export function parseDateKey(key: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key.trim());
  if (!match) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
}

export function isValidDateKey(key: string | null | undefined): key is string {
  return Boolean(key && /^\d{4}-\d{2}-\d{2}$/.test(key));
}

export function addDaysToKey(key: string, days: number): string {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + days);
  return formatDateKey(d);
}

export function addMonthsToKey(key: string, months: number): string {
  const d = parseDateKey(key);
  const next = new Date(d.getFullYear(), d.getMonth() + months, 1, 12, 0, 0);
  return formatDateKey(next);
}

export function addYearsToKey(key: string, years: number): string {
  const d = parseDateKey(key);
  const next = new Date(d.getFullYear() + years, 0, 1, 12, 0, 0);
  return formatDateKey(next);
}

/** Returns Monday (0) .. Sunday (6) */
export function getMondayWeekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function startOfWeekKey(key: string): string {
  const d = parseDateKey(key);
  const offset = getMondayWeekdayIndex(d);
  d.setDate(d.getDate() - offset);
  return formatDateKey(d);
}

export function getISOWeekNumber(date: Date): number {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function formatMinutes(mins: number): string {
  const clamped = ((mins % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function formatTimeSpan(
  startMinutes: number | null,
  durationMinutes: number | null,
): string {
  if (startMinutes === null) return "All day";
  const startStr = formatMinutes(startMinutes);
  if (!durationMinutes || durationMinutes <= 0) return startStr;
  return `${startStr}–${formatMinutes(startMinutes + durationMinutes)}`;
}

export function formatShortDate(key: string): string {
  const d = parseDateKey(key);
  return `${MONTH_NAMES_SHORT[d.getMonth()]} ${pad2(d.getDate())}`;
}

export function formatLongDate(key: string): string {
  const d = parseDateKey(key);
  const weekday = DAY_NAMES_FULL[getMondayWeekdayIndex(d)];
  return `${weekday}, ${MONTH_NAMES_FULL[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/* -------------------------------------------------------------------------- */
/*  Matrix Builders: Consistent Y (macro) x X (micro)                         */
/* -------------------------------------------------------------------------- */

export interface WeekDayRow {
  dateKey: string;
  weekdayIndex: number;
  dayFull: string;
  dayShort: string;
  dayNumber: number;
  monthShort: string;
  isToday: boolean;
  isWeekend: boolean;
}

export interface WeekMatrix {
  weekStartKey: string;
  weekEndKey: string;
  isoWeek: number;
  rangeLabel: string;
  monthYearLabel: string;
  days: WeekDayRow[];
  hours: number[];
}

export function buildWeekMatrix(anchorKey: string, todayKey: string): WeekMatrix {
  const weekStartKey = startOfWeekKey(anchorKey);
  const weekEndKey = addDaysToKey(weekStartKey, 6);
  const startD = parseDateKey(weekStartKey);
  const endD = parseDateKey(weekEndKey);

  const days: WeekDayRow[] = Array.from({ length: 7 }, (_, i) => {
    const key = addDaysToKey(weekStartKey, i);
    const d = parseDateKey(key);
    return {
      dateKey: key,
      weekdayIndex: i,
      dayFull: DAY_NAMES_FULL[i],
      dayShort: DAY_NAMES_SHORT[i],
      dayNumber: d.getDate(),
      monthShort: MONTH_NAMES_SHORT[d.getMonth()],
      isToday: key === todayKey,
      isWeekend: i >= 5,
    };
  });

  const sameMonth = startD.getMonth() === endD.getMonth();
  const sameYear = startD.getFullYear() === endD.getFullYear();

  const rangeLabel = sameMonth
    ? `${MONTH_NAMES_SHORT[startD.getMonth()]} ${startD.getDate()}–${endD.getDate()}, ${endD.getFullYear()}`
    : sameYear
      ? `${MONTH_NAMES_SHORT[startD.getMonth()]} ${startD.getDate()} – ${MONTH_NAMES_SHORT[endD.getMonth()]} ${endD.getDate()}, ${endD.getFullYear()}`
      : `${MONTH_NAMES_SHORT[startD.getMonth()]} ${startD.getDate()}, ${startD.getFullYear()} – ${MONTH_NAMES_SHORT[endD.getMonth()]} ${endD.getDate()}, ${endD.getFullYear()}`;

  const monthYearLabel = sameMonth
    ? `${MONTH_NAMES_FULL[startD.getMonth()]} ${startD.getFullYear()}`
    : `${MONTH_NAMES_SHORT[startD.getMonth()]} / ${MONTH_NAMES_SHORT[endD.getMonth()]} ${endD.getFullYear()}`;

  return {
    weekStartKey,
    weekEndKey,
    isoWeek: getISOWeekNumber(startD),
    rangeLabel,
    monthYearLabel,
    days,
    hours: HOURS_24,
  };
}

export interface MonthDayCell {
  dateKey: string;
  dayNumber: number;
  monthShort: string;
  inMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

export interface MonthWeekRow {
  weekIndex: number; // 1..6 within this month
  isoWeek: number;
  weekStartKey: string;
  weekEndKey: string;
  rangeShort: string;
  isCurrentWeek: boolean;
  days: MonthDayCell[];
}

export interface MonthMatrix {
  year: number;
  monthIndex: number; // 0..11
  monthFull: string;
  title: string;
  rangeStartKey: string;
  rangeEndKey: string;
  weeks: MonthWeekRow[];
}

export function buildMonthMatrix(anchorKey: string, todayKey: string): MonthMatrix {
  const anchor = parseDateKey(anchorKey);
  const year = anchor.getFullYear();
  const monthIndex = anchor.getMonth();
  const firstOfMonth = new Date(year, monthIndex, 1, 12, 0, 0);
  const lastOfMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0);

  const gridStartKey = startOfWeekKey(formatDateKey(firstOfMonth));
  const lastKey = formatDateKey(lastOfMonth);

  const weeks: MonthWeekRow[] = [];
  let cursor = gridStartKey;
  let weekIndex = 1;

  while (cursor <= lastKey || weeks.length === 0) {
    const weekStartKey = cursor;
    const weekEndKey = addDaysToKey(cursor, 6);
    const days: MonthDayCell[] = [];
    let isCurrentWeek = false;

    for (let i = 0; i < 7; i++) {
      const key = addDaysToKey(cursor, i);
      const d = parseDateKey(key);
      if (key === todayKey) isCurrentWeek = true;
      days.push({
        dateKey: key,
        dayNumber: d.getDate(),
        monthShort: MONTH_NAMES_SHORT[d.getMonth()],
        inMonth: d.getMonth() === monthIndex,
        isToday: key === todayKey,
        isWeekend: i >= 5,
      });
    }

    const sD = parseDateKey(weekStartKey);
    const eD = parseDateKey(weekEndKey);
    const rangeShort =
      sD.getMonth() === eD.getMonth()
        ? `${MONTH_NAMES_SHORT[sD.getMonth()]} ${sD.getDate()}–${eD.getDate()}`
        : `${MONTH_NAMES_SHORT[sD.getMonth()]} ${sD.getDate()}–${MONTH_NAMES_SHORT[eD.getMonth()]} ${eD.getDate()}`;

    weeks.push({
      weekIndex,
      isoWeek: getISOWeekNumber(sD),
      weekStartKey,
      weekEndKey,
      rangeShort,
      isCurrentWeek,
      days,
    });

    cursor = addDaysToKey(cursor, 7);
    weekIndex++;
    if (weekIndex > 6) break;
  }

  return {
    year,
    monthIndex,
    monthFull: MONTH_NAMES_FULL[monthIndex],
    title: `${MONTH_NAMES_FULL[monthIndex]} ${year}`,
    rangeStartKey: weeks[0].weekStartKey,
    rangeEndKey: weeks[weeks.length - 1].weekEndKey,
    weeks,
  };
}

export interface YearWeekCell {
  weekIndex: number; // 1..6
  weekStartKey: string; // Actual Monday of that week (for zooming to /week)
  inMonthStartKey: string; // First day of this week inside this month
  inMonthEndKey: string; // Last day of this week inside this month
  label: string; // e.g. "Jan 5–11"
  isCurrentWeek: boolean;
}

export interface YearMonthRow {
  monthIndex: number;
  monthFull: string;
  monthShort: string;
  firstDateKey: string;
  isCurrentMonth: boolean;
  weeks: (YearWeekCell | null)[];
}

export interface YearMatrix {
  year: number;
  maxWeeks: number; // 5 or 6
  rangeStartKey: string;
  rangeEndKey: string;
  months: YearMonthRow[];
}

export function buildYearMatrix(year: number, todayKey: string): YearMatrix {
  const todayD = parseDateKey(todayKey);
  const rawMonths: { monthIndex: number; cells: YearWeekCell[] }[] = [];
  let maxWeeks = 5;

  for (let m = 0; m < 12; m++) {
    const firstKey = `${year}-${pad2(m + 1)}-01`;
    const lastDay = new Date(year, m + 1, 0).getDate();
    const lastKey = `${year}-${pad2(m + 1)}-${pad2(lastDay)}`;

    const cells: YearWeekCell[] = [];
    let cursor = startOfWeekKey(firstKey);
    let idx = 1;

    while (cursor <= lastKey) {
      const weekEndKey = addDaysToKey(cursor, 6);
      const inMonthStartKey = cursor < firstKey ? firstKey : cursor;
      const inMonthEndKey = weekEndKey > lastKey ? lastKey : weekEndKey;

      const sNum = Number(inMonthStartKey.slice(8, 10));
      const eNum = Number(inMonthEndKey.slice(8, 10));
      const label =
        sNum === eNum
          ? `${MONTH_NAMES_SHORT[m]} ${sNum}`
          : `${MONTH_NAMES_SHORT[m]} ${sNum}–${eNum}`;

      cells.push({
        weekIndex: idx,
        weekStartKey: cursor,
        inMonthStartKey,
        inMonthEndKey,
        label,
        isCurrentWeek: todayKey >= inMonthStartKey && todayKey <= inMonthEndKey,
      });

      cursor = addDaysToKey(cursor, 7);
      idx++;
      if (idx > 6) break;
    }

    if (cells.length > maxWeeks) maxWeeks = cells.length;
    rawMonths.push({ monthIndex: m, cells });
  }

  const months: YearMonthRow[] = rawMonths.map(({ monthIndex, cells }) => {
    const padded: (YearWeekCell | null)[] = Array.from({ length: maxWeeks }, (_, i) => cells[i] ?? null);
    return {
      monthIndex,
      monthFull: MONTH_NAMES_FULL[monthIndex],
      monthShort: MONTH_NAMES_SHORT[monthIndex],
      firstDateKey: `${year}-${pad2(monthIndex + 1)}-01`,
      isCurrentMonth: todayD.getFullYear() === year && todayD.getMonth() === monthIndex,
      weeks: padded,
    };
  });

  return {
    year,
    maxWeeks,
    rangeStartKey: `${year}-01-01`,
    rangeEndKey: `${year}-12-31`,
    months,
  };
}

/* -------------------------------------------------------------------------- */
/*  Recurrence Expansion                                                      */
/* -------------------------------------------------------------------------- */

export function parseCompletedDates(raw: string | null | undefined): Set<string> {
  if (!raw) return new Set();
  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      return new Set(arr.filter((x): x is string => typeof x === "string"));
    }
  } catch {
    // ignore malformed json
  }
  return new Set();
}

export function expandEntriesInRange(
  entries: EntryRecord[],
  rangeStartKey: string,
  rangeEndKey: string,
): EntryOccurrence[] {
  const result: EntryOccurrence[] = [];

  for (const entry of entries) {
    const rec = (entry.recurrence as RecurrenceKind | null) || null;
    const entryColor = entry.color || DEFAULT_ENTRY_COLOR;
    const spanDays =
      entry.endDate && entry.endDate >= entry.date
        ? Math.max(0, diffDaysKeys(entry.date, entry.endDate))
        : 0;

    if (!rec) {
      const effectiveEntryEnd = spanDays > 0 ? addDaysToKey(entry.date, spanDays) : entry.date;
      if (entry.date <= rangeEndKey && effectiveEntryEnd >= rangeStartKey) {
        result.push({
          occurrenceId: `${entry.id}:${entry.date}`,
          entryId: entry.id,
          title: entry.title,
          notes: entry.notes,
          date: entry.date,
          endDate: effectiveEntryEnd,
          originDate: entry.date,
          startMinutes: entry.startMinutes,
          durationMinutes: entry.durationMinutes,
          color: entryColor,
          isDone: entry.isDone,
          recurrence: null,
          recurrenceEnd: entry.recurrenceEnd,
          remindMinutesBefore: entry.remindMinutesBefore,
        });
      }
      continue;
    }

    const effectiveEnd =
      entry.recurrenceEnd && entry.recurrenceEnd < rangeEndKey
        ? entry.recurrenceEnd
        : rangeEndKey;

    if (entry.date > effectiveEnd) continue;

    const completedSet = parseCompletedDates(entry.completedDates);
    const origin = parseDateKey(entry.date);
    const rangeStartD = parseDateKey(rangeStartKey);
    const effectiveEndD = parseDateKey(effectiveEnd);

    const pushDate = (dateKey: string) => {
      const occEnd = spanDays > 0 ? addDaysToKey(dateKey, spanDays) : dateKey;
      if (occEnd < rangeStartKey || dateKey > effectiveEnd) return;
      result.push({
        occurrenceId: `${entry.id}:${dateKey}`,
        entryId: entry.id,
        title: entry.title,
        notes: entry.notes,
        date: dateKey,
        endDate: occEnd,
        originDate: entry.date,
        startMinutes: entry.startMinutes,
        durationMinutes: entry.durationMinutes,
        color: entryColor,
        isDone: completedSet.has(dateKey),
        recurrence: rec,
        recurrenceEnd: entry.recurrenceEnd,
        remindMinutesBefore: entry.remindMinutesBefore,
      });
    };

    if (rec === "DAILY") {
      let cur = entry.date > rangeStartKey ? entry.date : rangeStartKey;
      let guard = 0;
      while (cur <= effectiveEnd && guard < 400) {
        pushDate(cur);
        cur = addDaysToKey(cur, 1);
        guard++;
      }
    } else if (rec === "WEEKLY") {
      const originWeekday = getMondayWeekdayIndex(origin);
      let curD = new Date(Math.max(origin.getTime(), rangeStartD.getTime()));
      const diff = (originWeekday - getMondayWeekdayIndex(curD) + 7) % 7;
      curD.setDate(curD.getDate() + diff);
      let cur = formatDateKey(curD);
      let guard = 0;
      while (cur <= effectiveEnd && guard < 120) {
        if (cur >= entry.date) pushDate(cur);
        cur = addDaysToKey(cur, 7);
        guard++;
      }
    } else if (rec === "MONTHLY") {
      const targetDay = origin.getDate();
      const startYear = Math.max(origin.getFullYear(), rangeStartD.getFullYear());
      const startMonth =
        startYear === origin.getFullYear()
          ? Math.max(origin.getMonth(), rangeStartD.getMonth())
          : rangeStartD.getMonth();
      let y = startYear;
      let m = startMonth;
      let guard = 0;
      while (guard < 36) {
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        const day = Math.min(targetDay, daysInMonth);
        const key = `${y}-${pad2(m + 1)}-${pad2(day)}`;
        if (key > effectiveEnd) break;
        if (key >= entry.date) pushDate(key);
        m++;
        if (m > 11) {
          m = 0;
          y++;
        }
        guard++;
      }
    } else if (rec === "YEARLY") {
      const targetMonth = origin.getMonth();
      const targetDay = origin.getDate();
      const startYear = Math.max(origin.getFullYear(), rangeStartD.getFullYear());
      const endYear = effectiveEndD.getFullYear();
      for (let y = startYear; y <= endYear; y++) {
        const daysInMonth = new Date(y, targetMonth + 1, 0).getDate();
        const day = Math.min(targetDay, daysInMonth);
        const key = `${y}-${pad2(targetMonth + 1)}-${pad2(day)}`;
        if (key >= entry.date && key <= effectiveEnd) {
          pushDate(key);
        }
      }
    }
  }

  result.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.startMinutes === null && b.startMinutes !== null) return -1;
    if (a.startMinutes !== null && b.startMinutes === null) return 1;
    if (a.startMinutes !== null && b.startMinutes !== null && a.startMinutes !== b.startMinutes) {
      return a.startMinutes - b.startMinutes;
    }
    return a.title.localeCompare(b.title);
  });

  return result;
}

/* -------------------------------------------------------------------------- */
/*  Smart Single-Line Natural Input Parser                                    */
/* -------------------------------------------------------------------------- */

export interface ParsedQuickInput {
  title: string;
  date?: string;
  startMinutes?: number | null;
  durationMinutes?: number | null;
}

function parseClockToken(raw: string): number | null {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/i.exec(raw.trim());
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const meridiem = m[3]?.toLowerCase();

  if (min > 59) return null;
  if (meridiem) {
    if (h < 1 || h > 12) return null;
    if (meridiem === "pm" && h !== 12) h += 12;
    if (meridiem === "am" && h === 12) h = 0;
  } else if (h > 23) {
    return null;
  }
  return h * 60 + min;
}

export function parseQuickInput(rawInput: string, baseDateKey: string): ParsedQuickInput {
  let working = rawInput.trim();
  let date: string | undefined;
  let startMinutes: number | null | undefined;
  let durationMinutes: number | null | undefined;

  // 1. Optional explicit YYYY-MM-DD anywhere
  const isoMatch = /\b(\d{4}-\d{2}-\d{2})\b/.exec(working);
  if (isoMatch) {
    date = isoMatch[1];
    working = working.replace(isoMatch[0], " ").trim();
  }

  // 2. Relative day prefix (today, tomorrow, tmr, mon..sun)
  if (!date) {
    const dayPrefix = /^(today|tomorrow|tmr|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/i.exec(
      working,
    );
    if (dayPrefix) {
      const token = dayPrefix[1].toLowerCase();
      if (token === "today") {
        date = baseDateKey;
      } else if (token === "tomorrow" || token === "tmr") {
        date = addDaysToKey(baseDateKey, 1);
      } else {
        const dayMap: Record<string, number> = {
          mon: 0,
          tue: 1,
          wed: 2,
          thu: 3,
          fri: 4,
          sat: 5,
          sun: 6,
        };
        const targetIdx = dayMap[token.slice(0, 3)];
        if (targetIdx !== undefined) {
          const baseD = parseDateKey(baseDateKey);
          const currentIdx = getMondayWeekdayIndex(baseD);
          const delta = (targetIdx - currentIdx + 7) % 7;
          date = addDaysToKey(baseDateKey, delta);
        }
      }
      working = working.slice(dayPrefix[0].length).trim();
    }
  }

  // 3. Optional time range (e.g. "14:00-15:30", "9am-11am", "14-16")
  const rangeMatch =
    /(?:^|\s)(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\s*[-–]\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)(?=\s|$)/i.exec(
      working,
    );
  if (rangeMatch) {
    const s = parseClockToken(rangeMatch[1]);
    const e = parseClockToken(rangeMatch[2]);
    if (s !== null && e !== null) {
      startMinutes = s;
      durationMinutes = e > s ? e - s : 60;
      working = (
        working.slice(0, rangeMatch.index) +
        " " +
        working.slice(rangeMatch.index + rangeMatch[0].length)
      ).trim();
    }
  }

  // 4. Optional single time (e.g. "14:00", "9:30am", "2pm", "@15:00")
  if (startMinutes === undefined) {
    const singleMatch =
      /(?:^|\s)@?(\d{1,2}(?:[:.]\d{2})\s*(?:am|pm)?|\d{1,2}\s*(?:am|pm))(?=\s|$)/i.exec(
        working,
      );
    if (singleMatch) {
      const s = parseClockToken(singleMatch[1]);
      if (s !== null) {
        startMinutes = s;
        durationMinutes = 60;
        working = (
          working.slice(0, singleMatch.index) +
          " " +
          working.slice(singleMatch.index + singleMatch[0].length)
        ).trim();
      }
    }
  }

  const cleanedTitle = working.replace(/\s+/g, " ").trim();
  return {
    title: cleanedTitle || rawInput.trim(),
    date,
    startMinutes,
    durationMinutes,
  };
}

/* -------------------------------------------------------------------------- */
/*  Timezone-Safe Reminder Epoch Calculator (for Resend Email Alarms)         */
/* -------------------------------------------------------------------------- */

/**
 * Converts a local (dateKey "YYYY-MM-DD", minutes 0..1439) in an IANA timezone
 * into a UTC epoch timestamp in milliseconds.
 */
export function localDateTimeToUtcMs(
  dateKey: string,
  minutes: number,
  timezone: string,
): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  const h = Math.floor(minutes / 60);
  const min = minutes % 60;

  // Initial guess treating local components as UTC
  const utcGuess = Date.UTC(y, m - 1, d, h, min, 0);

  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    const parts = fmt.formatToParts(new Date(utcGuess));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
    const tzAsUtc = Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour") === 24 ? 0 : get("hour"),
      get("minute"),
      get("second"),
    );
    const offsetMs = tzAsUtc - utcGuess;
    return utcGuess - offsetMs;
  } catch {
    return utcGuess;
  }
}
