import { data } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/api.entries";
import { getPrisma } from "~/lib/server/db.server";
import { requireUser } from "~/lib/server/auth.server";
import {
  removeEntryEmailReminders,
  syncEntryEmailReminders,
} from "~/lib/server/entries.server";
import {
  DEFAULT_ENTRY_COLOR,
  getTodayKey,
  isValidDateKey,
  parseCompletedDates,
  parseQuickInput,
  type EntryRecord,
  type RecurrenceKind,
} from "~/lib/time-matrix";

function parseColor(raw: FormDataEntryValue | null): string {
  const str = String(raw || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(str) ? str : DEFAULT_ENTRY_COLOR;
}

const VALID_RECURRENCES = new Set<RecurrenceKind>([
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "YEARLY",
]);

function parseOptionalInt(raw: FormDataEntryValue | null): number | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str || str === "none" || str === "null") return null;
  const num = Number(str);
  return Number.isFinite(num) ? Math.round(num) : null;
}

function parseTimeToMinutes(raw: FormDataEntryValue | null): number | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;
  if (/^\d+$/.test(str)) {
    const n = Number(str);
    return n >= 0 && n < 1440 ? n : null;
  }
  const m = /^(\d{1,2}):(\d{2})$/.exec(str);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export async function action({ request }: Route.ActionArgs) {
  const prisma = getPrisma(env.DB);
  const user = await requireUser(request, prisma);

  const formData = await request.formData();
  const intent = String(formData.get("intent") || "create");

  if (intent === "create") {
    const rawTitle = String(formData.get("title") || "").trim();
    if (!rawTitle) {
      return data({ ok: false, error: "Title cannot be empty." }, { status: 400 });
    }

    const useParser = formData.get("parseNatural") === "true";
    const fallbackDate = isValidDateKey(String(formData.get("date") || ""))
      ? String(formData.get("date"))
      : getTodayKey(user.timezone);

    let title = rawTitle;
    let dateKey = fallbackDate;
    let startMinutes = parseTimeToMinutes(formData.get("startMinutes"));
    let durationMinutes = parseOptionalInt(formData.get("durationMinutes"));

    if (useParser) {
      const parsed = parseQuickInput(rawTitle, fallbackDate);
      title = parsed.title;
      if (parsed.date) dateKey = parsed.date;
      if (parsed.startMinutes !== undefined && startMinutes === null) {
        startMinutes = parsed.startMinutes;
      }
      if (parsed.durationMinutes !== undefined && durationMinutes === null) {
        durationMinutes = parsed.durationMinutes;
      }
    }

    if (startMinutes !== null && (!durationMinutes || durationMinutes <= 0)) {
      durationMinutes = 60;
    }
    if (startMinutes === null) {
      durationMinutes = null;
    }

    const notesRaw = String(formData.get("notes") || "").trim();
    const recRaw = String(formData.get("recurrence") || "").trim().toUpperCase();
    const recurrence = VALID_RECURRENCES.has(recRaw as RecurrenceKind)
      ? recRaw
      : null;

    const remindRaw = formData.get("remindMinutesBefore");
    const remindMinutesBefore =
      remindRaw === null
        ? user.defaultReminderMins
        : parseOptionalInt(remindRaw);

    const endDateRaw = String(formData.get("endDate") || "").trim();
    const endDate =
      isValidDateKey(endDateRaw) && endDateRaw > dateKey ? endDateRaw : null;
    const color = parseColor(formData.get("color"));

    const created = await prisma.entry.create({
      data: {
        userId: user.id,
        title,
        notes: notesRaw || null,
        date: dateKey,
        endDate,
        startMinutes,
        durationMinutes,
        color,
        isDone: false,
        recurrence,
        remindMinutesBefore,
      },
    });

    await syncEntryEmailReminders(
      env,
      user.id,
      created as EntryRecord,
      user.email,
      user.timezone,
    );

    return data({ ok: true, entry: created });
  }

  if (intent === "update") {
    const id = String(formData.get("id") || "").trim();
    if (!id) {
      return data({ ok: false, error: "Entry ID is required." }, { status: 400 });
    }

    const existing = await prisma.entry.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing) {
      return data({ ok: false, error: "Entry not found." }, { status: 404 });
    }

    const title = String(formData.get("title") || existing.title).trim();
    if (!title) {
      return data({ ok: false, error: "Title cannot be empty." }, { status: 400 });
    }

    const dateCandidate = String(formData.get("date") || existing.date);
    const dateKey = isValidDateKey(dateCandidate) ? dateCandidate : existing.date;

    const hasStartField = formData.has("startMinutes");
    const startMinutes = hasStartField
      ? parseTimeToMinutes(formData.get("startMinutes"))
      : existing.startMinutes;

    const hasDurationField = formData.has("durationMinutes");
    let durationMinutes = hasDurationField
      ? parseOptionalInt(formData.get("durationMinutes"))
      : existing.durationMinutes;

    if (startMinutes !== null && (!durationMinutes || durationMinutes <= 0)) {
      durationMinutes = 60;
    }
    if (startMinutes === null) {
      durationMinutes = null;
    }

    const notes = formData.has("notes")
      ? String(formData.get("notes") || "").trim() || null
      : existing.notes;

    const recRaw = formData.has("recurrence")
      ? String(formData.get("recurrence") || "").trim().toUpperCase()
      : existing.recurrence || "";
    const recurrence = VALID_RECURRENCES.has(recRaw as RecurrenceKind)
      ? recRaw
      : null;

    const remindMinutesBefore = formData.has("remindMinutesBefore")
      ? parseOptionalInt(formData.get("remindMinutesBefore"))
      : existing.remindMinutesBefore;

    const endDate = formData.has("endDate")
      ? (() => {
          const raw = String(formData.get("endDate") || "").trim();
          return isValidDateKey(raw) && raw > dateKey ? raw : null;
        })()
      : existing.endDate;

    const color = formData.has("color")
      ? parseColor(formData.get("color"))
      : existing.color;

    const updated = await prisma.entry.update({
      where: { id: existing.id },
      data: {
        title,
        notes,
        date: dateKey,
        endDate,
        startMinutes,
        durationMinutes,
        color,
        recurrence,
        remindMinutesBefore,
      },
    });

    await syncEntryEmailReminders(
      env,
      user.id,
      updated as EntryRecord,
      user.email,
      user.timezone,
    );

    return data({ ok: true, entry: updated });
  }

  if (intent === "toggle-done") {
    const id = String(formData.get("id") || "").trim();
    const occurrenceDate = String(formData.get("occurrenceDate") || "").trim();
    if (!id) {
      return data({ ok: false, error: "Entry ID is required." }, { status: 400 });
    }

    const existing = await prisma.entry.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing) {
      return data({ ok: false, error: "Entry not found." }, { status: 404 });
    }

    let updated;
    if (existing.recurrence && isValidDateKey(occurrenceDate)) {
      const set = parseCompletedDates(existing.completedDates);
      if (set.has(occurrenceDate)) {
        set.delete(occurrenceDate);
      } else {
        set.add(occurrenceDate);
      }
      updated = await prisma.entry.update({
        where: { id: existing.id },
        data: { completedDates: JSON.stringify(Array.from(set).sort()) },
      });
    } else {
      updated = await prisma.entry.update({
        where: { id: existing.id },
        data: { isDone: !existing.isDone },
      });
    }

    await syncEntryEmailReminders(
      env,
      user.id,
      updated as EntryRecord,
      user.email,
      user.timezone,
    );

    return data({ ok: true, entry: updated });
  }

  if (intent === "delete") {
    const id = String(formData.get("id") || "").trim();
    if (!id) {
      return data({ ok: false, error: "Entry ID is required." }, { status: 400 });
    }

    const existing = await prisma.entry.findFirst({
      where: { id, userId: user.id },
    });
    if (existing) {
      await prisma.entry.delete({ where: { id: existing.id } }).catch(() => {});
      await removeEntryEmailReminders(env, user.id, existing.id);
    }

    return data({ ok: true });
  }

  return data({ ok: false, error: "Unknown intent." }, { status: 400 });
}
