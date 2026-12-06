export interface IcsEventInput {
  id: string;
  title: string;
  description?: string | null;
  startAt: Date;
  endAt: Date;
  isAllDay?: boolean;
  rrule?: string | null;
}

function formatIcsDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function formatIcsDateOnly(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

function escapeIcsText(text: string): string {
  return text
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replaceAll("\r\n", "\\n")
    .replaceAll("\n", "\\n");
}

export function generateIcs(events: IcsEventInput[], calendarName = "Personal Calendar"): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Personal Calendar//Cloudflare Workers//ID",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  const stamp = formatIcsDateUtc(new Date());

  for (const ev of events) {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${ev.id}@personal-calendar`);
    lines.push(`DTSTAMP:${stamp}`);
    if (ev.isAllDay) {
      lines.push(`DTSTART;VALUE=DATE:${formatIcsDateOnly(ev.startAt)}`);
      lines.push(`DTEND;VALUE=DATE:${formatIcsDateOnly(ev.endAt)}`);
    } else {
      lines.push(`DTSTART:${formatIcsDateUtc(ev.startAt)}`);
      lines.push(`DTEND:${formatIcsDateUtc(ev.endAt)}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    if (ev.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    }
    if (ev.rrule) {
      const cleanedRule = ev.rrule.replace(/^RRULE:/i, "");
      lines.push(`RRULE:${cleanedRule}`);
    }
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export interface ParsedIcsEvent {
  title: string;
  description: string | null;
  startAt: Date;
  endAt: Date;
  isAllDay: boolean;
  rrule: string | null;
}

function parseIcsDate(rawValue: string): { date: Date; isAllDay: boolean } | null {
  const val = rawValue.trim();
  // YYYYMMDD (all-day)
  if (/^\d{8}$/.test(val)) {
    const y = Number(val.slice(0, 4));
    const m = Number(val.slice(4, 6)) - 1;
    const d = Number(val.slice(6, 8));
    return { date: new Date(y, m, d, 0, 0, 0), isAllDay: true };
  }
  // YYYYMMDDTHHMMSSZ or YYYYMMDDTHHMMSS
  const m = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (!m) return null;
  const [, yr, mo, dy, hh, mm, ss, z] = m;
  if (z === "Z") {
    return {
      date: new Date(Date.UTC(Number(yr), Number(mo) - 1, Number(dy), Number(hh), Number(mm), Number(ss))),
      isAllDay: false,
    };
  }
  return {
    date: new Date(Number(yr), Number(mo) - 1, Number(dy), Number(hh), Number(mm), Number(ss)),
    isAllDay: false,
  };
}

function unescapeIcsText(value: string): string {
  return value
    .replaceAll("\\n", "\n")
    .replaceAll("\\,", ",")
    .replaceAll("\\;", ";")
    .replaceAll("\\\\", "\\");
}

export function parseIcs(icsContent: string): ParsedIcsEvent[] {
  // Unfold RFC 5545 folded lines
  const unfolded = icsContent.replace(/\r?\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);

  const events: ParsedIcsEvent[] = [];
  let inEvent = false;
  let current: Partial<ParsedIcsEvent> = {};

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      inEvent = true;
      current = {};
      continue;
    }
    if (line === "END:VEVENT") {
      inEvent = false;
      if (current.title && current.startAt) {
        const endAt =
          current.endAt ??
          new Date(
            current.startAt.getTime() +
              (current.isAllDay ? 24 * 60 * 60_000 : 60 * 60_000),
          );
        events.push({
          title: current.title,
          description: current.description ?? null,
          startAt: current.startAt,
          endAt,
          isAllDay: current.isAllDay ?? false,
          rrule: current.rrule ?? null,
        });
      }
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;
    const rawKey = line.slice(0, colonIdx).toUpperCase();
    const key = rawKey.split(";")[0];
    const value = line.slice(colonIdx + 1);

    if (key === "SUMMARY") {
      current.title = unescapeIcsText(value);
    } else if (key === "DESCRIPTION") {
      current.description = unescapeIcsText(value);
    } else if (key === "DTSTART") {
      const parsed = parseIcsDate(value);
      if (parsed) {
        current.startAt = parsed.date;
        current.isAllDay = parsed.isAllDay;
      }
    } else if (key === "DTEND") {
      const parsed = parseIcsDate(value);
      if (parsed) {
        current.endAt = parsed.date;
      }
    } else if (key === "RRULE") {
      current.rrule = value.trim();
    }
  }

  return events;
}
