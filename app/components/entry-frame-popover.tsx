import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { Check, Mail, Repeat, Trash2, X } from "lucide-react";
import {
  DEFAULT_ENTRY_COLOR,
  ENTRY_COLORS,
  formatMinutes,
  formatShortDate,
  type EntryOccurrence,
  type RecurrenceKind,
} from "~/lib/time-matrix";

export interface EntryEditorDraft {
  mode: "create" | "edit";
  date: string; // "YYYY-MM-DD"
  startMinutes: number | null;
  durationMinutes: number | null;
  entry?: EntryOccurrence;
}

interface EntryFramePopoverProps {
  draft: EntryEditorDraft | null;
  defaultReminderMins: number | null;
  onClose: () => void;
}

function parseTimeStrToMinutes(str: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(str.trim());
  if (!m) return 0;
  return Math.min(1439, Math.max(0, Number(m[1]) * 60 + Number(m[2])));
}

const REMINDER_OPTIONS = [
  { label: "No email", value: "none" },
  { label: "At start", value: "0" },
  { label: "15m before", value: "15" },
  { label: "1h before", value: "60" },
  { label: "1 day before", value: "1440" },
];

const RECURRENCE_OPTIONS: Array<{ label: string; value: "" | RecurrenceKind }> = [
  { label: "Does not repeat", value: "" },
  { label: "Daily", value: "DAILY" },
  { label: "Weekly", value: "WEEKLY" },
  { label: "Monthly", value: "MONTHLY" },
  { label: "Yearly", value: "YEARLY" },
];

export function EntryFramePopover({
  draft,
  defaultReminderMins,
  onClose,
}: EntryFramePopoverProps) {
  const fetcher = useFetcher();
  const titleRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [hasTime, setHasTime] = useState(false);
  const [timeStr, setTimeStr] = useState("09:00");
  const [endTimeStr, setEndTimeStr] = useState("10:00");
  const [color, setColor] = useState<string>(DEFAULT_ENTRY_COLOR);
  const [recurrence, setRecurrence] = useState<"" | RecurrenceKind>("");
  const [reminder, setReminder] = useState<string>("none");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!draft) return;
    if (draft.mode === "edit" && draft.entry) {
      setTitle(draft.entry.title);
      setDate(draft.entry.originDate);
      setEndDate(
        draft.entry.endDate > draft.entry.date ? draft.entry.endDate : "",
      );
      const timed = draft.entry.startMinutes !== null;
      setHasTime(timed);
      const sMins = timed ? draft.entry.startMinutes! : 9 * 60;
      const eMins = Math.min(1439, sMins + (draft.entry.durationMinutes ?? 60));
      setTimeStr(formatMinutes(sMins));
      setEndTimeStr(formatMinutes(eMins));
      setColor(draft.entry.color || DEFAULT_ENTRY_COLOR);
      setRecurrence(draft.entry.recurrence ?? "");
      setReminder(
        draft.entry.remindMinutesBefore === null
          ? "none"
          : String(draft.entry.remindMinutesBefore),
      );
      setNotes(draft.entry.notes ?? "");
    } else {
      setTitle("");
      setDate(draft.date);
      setEndDate("");
      const timed = draft.startMinutes !== null;
      setHasTime(timed);
      const sMins = timed ? draft.startMinutes! : 9 * 60;
      const eMins = Math.min(1439, sMins + (draft.durationMinutes ?? 60));
      setTimeStr(formatMinutes(sMins));
      setEndTimeStr(formatMinutes(eMins));
      setColor(DEFAULT_ENTRY_COLOR);
      setRecurrence("");
      setReminder(
        defaultReminderMins === null ? "none" : String(defaultReminderMins),
      );
      setNotes("");
    }
    const id = window.setTimeout(() => titleRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [draft, defaultReminderMins]);

  useEffect(() => {
    if (!draft) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [draft, onClose]);

  if (!draft) return null;

  const isEdit = draft.mode === "edit" && Boolean(draft.entry);
  const coordLabel = `${formatShortDate(date || draft.date)}${
    endDate && endDate > (date || draft.date) ? ` – ${formatShortDate(endDate)}` : ""
  } · ${hasTime ? `${timeStr}–${endTimeStr}` : "All day"}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const startMins = parseTimeStrToMinutes(timeStr);
    const endMins = parseTimeStrToMinutes(endTimeStr);
    const computedDuration = endMins > startMins ? endMins - startMins : 60;

    const payload: Record<string, string> = {
      intent: isEdit ? "update" : "create",
      title: title.trim(),
      date,
      endDate,
      startMinutes: hasTime ? timeStr : "",
      durationMinutes: hasTime ? String(computedDuration) : "",
      color,
      recurrence,
      remindMinutesBefore: reminder,
      notes: notes.trim(),
      parseNatural: isEdit ? "false" : "true",
    };

    if (isEdit && draft.entry) {
      payload.id = draft.entry.entryId;
    }

    fetcher.submit(payload, { method: "post", action: "/api/entries" });
    onClose();
  };

  const handleToggleDone = () => {
    if (!draft.entry) return;
    fetcher.submit(
      {
        intent: "toggle-done",
        id: draft.entry.entryId,
        occurrenceDate: draft.entry.date,
      },
      { method: "post", action: "/api/entries" },
    );
    onClose();
  };

  const handleDelete = () => {
    if (!draft.entry) return;
    fetcher.submit(
      {
        intent: "delete",
        id: draft.entry.entryId,
      },
      { method: "post", action: "/api/entries" },
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/15 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Figma Selection Bounding Box with 4 corner handles */}
      <div className="relative w-full max-w-lg bg-white border border-black p-6 sm:p-7">
        <span className="figma-handle -top-[3.5px] -left-[3.5px]" />
        <span className="figma-handle -top-[3.5px] -right-[3.5px]" />
        <span className="figma-handle -bottom-[3.5px] -left-[3.5px]" />
        <span className="figma-handle -bottom-[3.5px] -right-[3.5px]" />

        {/* Floating coordinate badge above top-left corner */}
        <div className="absolute -top-6 left-0 flex items-center gap-2">
          <span
            className="font-mono text-[11px] text-white px-2 py-0.5 tabular"
            style={{ backgroundColor: color }}
          >
            {coordLabel}
          </span>
          {isEdit && draft.entry?.isDone && (
            <span className="font-mono text-[11px] bg-white border border-[#E6E6E6] text-[#666666] px-2 py-0.5">
              Completed
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Title Row (no placeholder) */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0 space-y-1">
              <label
                htmlFor="entry-title"
                className="block font-mono text-[11px] text-[#666666]"
              >
                Title
              </label>
              <input
                id="entry-title"
                ref={titleRef}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full text-2xl font-semibold tracking-[-0.03em] text-black bg-transparent border-0 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full border border-[#E6E6E6] flex items-center justify-center text-[#666666] hover:border-black hover:text-black transition-colors shrink-0 cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>

          {/* Color Picker */}
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[11px] text-[#666666] mr-1">Color</span>
            <div className="flex items-center gap-2" role="radiogroup" aria-label="Entry color">
              {ENTRY_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setColor(c.hex)}
                  title={c.name}
                  aria-label={c.name}
                  aria-checked={color === c.hex}
                  role="radio"
                  className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                    color === c.hex ? "scale-115 ring-2 ring-offset-2 ring-black" : "opacity-70 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          {/* Date Range + Time Controls */}
          <div className="pt-4 border-t border-[#E6E6E6] flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                aria-label="Start date"
                className="font-mono text-xs px-3 py-1.5 rounded-full border border-[#E6E6E6] text-black bg-white hover:border-black transition-colors tabular"
              />
              <span className="font-mono text-xs text-[#A3A3A3]">to</span>
              <input
                type="date"
                value={endDate}
                min={date}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="End date"
                className="font-mono text-xs px-3 py-1.5 rounded-full border border-[#E6E6E6] text-black bg-white hover:border-black transition-colors tabular"
              />
            </div>

            <button
              type="button"
              onClick={() => setHasTime((v) => !v)}
              className={`font-mono text-xs px-3 py-1.5 rounded-full border transition-colors cursor-pointer ${
                !hasTime
                  ? "bg-black text-white border-black"
                  : "bg-white text-[#666666] border-[#E6E6E6] hover:border-black hover:text-black"
              }`}
            >
              All day
            </button>

            {hasTime && (
              <div className="flex items-center gap-1.5">
                <input
                  type="time"
                  value={timeStr}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setTimeStr(nextStart);
                    const s = parseTimeStrToMinutes(nextStart);
                    const en = parseTimeStrToMinutes(endTimeStr);
                    if (en <= s) {
                      setEndTimeStr(formatMinutes(Math.min(1439, s + 60)));
                    }
                  }}
                  aria-label="Start time"
                  className="font-mono text-xs px-3 py-1.5 rounded-full border border-black text-black bg-white tabular"
                />
                <span className="font-mono text-xs text-[#A3A3A3]">to</span>
                <input
                  type="time"
                  value={endTimeStr}
                  min={timeStr}
                  onChange={(e) => setEndTimeStr(e.target.value)}
                  aria-label="End time"
                  className="font-mono text-xs px-3 py-1.5 rounded-full border border-black text-black bg-white tabular"
                />
              </div>
            )}
          </div>

          {/* Email Reminder + Repeat */}
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E6E6E6] hover:border-black transition-colors text-xs text-[#666666]">
              <Mail className="w-3.5 h-3.5 text-black" strokeWidth={1.6} />
              <select
                value={reminder}
                onChange={(e) => setReminder(e.target.value)}
                aria-label="Email reminder"
                className="bg-transparent text-black text-xs focus:outline-none cursor-pointer"
              >
                {REMINDER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E6E6E6] hover:border-black transition-colors text-xs text-[#666666]">
              <Repeat className="w-3.5 h-3.5 text-black" strokeWidth={1.6} />
              <select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as "" | RecurrenceKind)}
                aria-label="Repeat"
                className="bg-transparent text-black text-xs focus:outline-none cursor-pointer"
              >
                {RECURRENCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Optional notes (labeled, zero placeholder) */}
          <div className="space-y-1.5">
            <label
              htmlFor="entry-notes"
              className="block font-mono text-[11px] text-[#666666]"
            >
              Notes
            </label>
            <textarea
              id="entry-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full text-sm font-light text-black border border-[#E6E6E6] p-3 focus:border-black focus:outline-none resize-none transition-colors"
            />
          </div>

          {/* Footer pill actions */}
          <div className="pt-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {isEdit && draft.entry && (
                <>
                  <button
                    type="button"
                    onClick={handleToggleDone}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#E6E6E6] text-xs font-medium text-black hover:border-black transition-colors cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>{draft.entry.isDone ? "Mark active" : "Mark done"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="w-8 h-8 rounded-full border border-[#E6E6E6] flex items-center justify-center text-[#666666] hover:border-[#F24E1E] hover:text-[#F24E1E] transition-colors cursor-pointer"
                    aria-label="Delete entry"
                    title="Delete entry"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full text-xs font-medium text-[#666666] hover:text-black transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full text-xs font-medium bg-black text-white hover:bg-[#222222] transition-colors cursor-pointer"
              >
                {isEdit ? "Save changes" : "Add entry"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
