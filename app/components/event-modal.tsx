import { useEffect, useState } from "react";
import { useFetcher } from "react-router";
import { X, Trash2, Clock, Repeat, Bell, AlignLeft } from "lucide-react";
import type { CalendarMeta, ExpandedEvent } from "~/lib/calendar-engine";

export interface EventModalDraft {
  mode: "create" | "edit";
  event?: ExpandedEvent;
  startAt: Date;
  endAt: Date;
  isAllDay?: boolean;
  calendarId?: string;
}

interface EventModalProps {
  draft: EventModalDraft | null;
  calendars: CalendarMeta[];
  defaultReminderMins: number;
  onClose: () => void;
}

function toLocalDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toLocalTimeInput(date: Date): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

const RRULE_OPTIONS = [
  { label: "Tidak berulang", value: "" },
  { label: "Setiap hari", value: "FREQ=DAILY" },
  { label: "Hari kerja (Sen–Jum)", value: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" },
  { label: "Setiap minggu", value: "FREQ=WEEKLY" },
  { label: "Setiap bulan", value: "FREQ=MONTHLY" },
  { label: "Setiap tahun", value: "FREQ=YEARLY" },
];

const REMINDER_OPTIONS = [
  { label: "Tanpa pengingat", value: "-1" },
  { label: "Tepat waktu", value: "0" },
  { label: "5 menit sebelumnya", value: "5" },
  { label: "10 menit sebelumnya", value: "10" },
  { label: "30 menit sebelumnya", value: "30" },
  { label: "1 jam sebelumnya", value: "60" },
  { label: "1 hari sebelumnya", value: "1440" },
];

export function EventModal({
  draft,
  calendars,
  defaultReminderMins,
  onClose,
}: EventModalProps) {
  const fetcher = useFetcher();
  const defaultCalId =
    calendars.find((c) => c.isDefault)?.id || calendars[0]?.id || "";

  const [title, setTitle] = useState("");
  const [calendarId, setCalendarId] = useState(defaultCalId);
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("10:00");
  const [isAllDay, setIsAllDay] = useState(false);
  const [rrule, setRrule] = useState("");
  const [reminderMins, setReminderMins] = useState(String(defaultReminderMins));
  const [reminderChannel, setReminderChannel] = useState("both");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (!draft) return;
    if (draft.mode === "edit" && draft.event) {
      const ev = draft.event;
      setTitle(ev.title);
      setCalendarId(ev.calendarId);
      setStartDate(toLocalDateInput(ev.startAt));
      setStartTime(toLocalTimeInput(ev.startAt));
      setEndDate(toLocalDateInput(ev.endAt));
      setEndTime(toLocalTimeInput(ev.endAt));
      setIsAllDay(ev.isAllDay);
      setRrule(ev.rrule || "");
      const rem = ev.reminders[0];
      setReminderMins(rem ? String(rem.minutesBefore) : "-1");
      setReminderChannel(rem?.channel || "both");
      setDescription(ev.description || "");
    } else {
      setTitle("");
      setCalendarId(draft.calendarId || defaultCalId);
      setStartDate(toLocalDateInput(draft.startAt));
      setStartTime(toLocalTimeInput(draft.startAt));
      setEndDate(toLocalDateInput(draft.endAt));
      setEndTime(toLocalTimeInput(draft.endAt));
      setIsAllDay(Boolean(draft.isAllDay));
      setRrule("");
      setReminderMins(String(defaultReminderMins));
      setReminderChannel("both");
      setDescription("");
    }
  }, [draft, defaultCalId, defaultReminderMins]);

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && (fetcher.data as { ok?: boolean }).ok) {
      onClose();
    }
  }, [fetcher.state, fetcher.data, onClose]);

  useEffect(() => {
    if (!draft) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [draft, onClose]);

  if (!draft) return null;

  const isSubmitting = fetcher.state !== "idle";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;

    const startIso = isAllDay
      ? new Date(`${startDate}T00:00:00`).toISOString()
      : new Date(`${startDate}T${startTime}:00`).toISOString();
    let endObj = isAllDay
      ? new Date(`${endDate || startDate}T23:59:00`)
      : new Date(`${endDate || startDate}T${endTime}:00`);
    if (endObj.getTime() <= new Date(startIso).getTime()) {
      endObj = new Date(new Date(startIso).getTime() + 60 * 60_000);
    }

    const payload: Record<string, string> = {
      intent: draft!.mode === "edit" ? "update" : "create",
      title: title.trim(),
      calendarId,
      startAt: startIso,
      endAt: endObj.toISOString(),
      isAllDay: String(isAllDay),
      rrule,
      reminderMins,
      reminderChannel,
      description: description.trim(),
    };

    if (draft!.mode === "edit" && draft!.event) {
      payload.id = draft!.event.eventId;
    }

    fetcher.submit(payload, { method: "post", action: "/api/events" });
  }

  function handleDelete(scope: "all" | "single") {
    if (!draft?.event) return;
    fetcher.submit(
      {
        intent: scope === "single" ? "cancel_occurrence" : "delete",
        id: draft.event.eventId,
        originalStartAt: draft.event.originalStartAt.toISOString(),
      },
      { method: "post", action: "/api/events" },
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[1px] flex items-end sm:items-center justify-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-white rounded-t-2xl sm:rounded-2xl border border-[#E4E4E7] shadow-[0_24px_60px_rgba(9,9,11,0.14)] px-5 pt-3 pb-7 sm:p-8">
        <div className="w-10 h-1 rounded-full bg-[#E4E4E7] mx-auto mb-4 sm:hidden" />
        <div className="flex items-start justify-between gap-4 mb-6">
          <span className="text-xs font-medium text-[#71717A]">
            {draft.mode === "edit" ? "Ubah jadwal" : "Jadwal baru"}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-[#A1A1AA] hover:text-[#09090B] transition-colors"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <input
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tambahkan judul..."
              className="w-full font-display text-2xl font-semibold tracking-tight text-[#09090B] placeholder:text-[#D4D4D8] border-b border-[#F1F1F4] pb-3 focus:outline-none focus:border-[#09090B] transition-colors"
            />
          </div>

          {/* Calendar chips */}
          <div className="flex flex-wrap items-center gap-2">
            {calendars.map((cal) => {
              const active = cal.id === calendarId;
              return (
                <button
                  key={cal.id}
                  type="button"
                  onClick={() => setCalendarId(cal.id)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? "border-[#09090B] bg-[#09090B] text-white"
                      : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#A1A1AA]"
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{
                      backgroundColor: active ? "#FFFFFF" : cal.color,
                    }}
                  />
                  {cal.name}
                </button>
              );
            })}
          </div>

          {/* Date & Time */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-[#71717A]">
                <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Waktu</span>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[#52525B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAllDay}
                  onChange={(e) => setIsAllDay(e.target.checked)}
                  className="accent-[#09090B]"
                />
                Seharian
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular">
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (!endDate || endDate < e.target.value) {
                    setEndDate(e.target.value);
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-[#E4E4E7] bg-white text-[#09090B] focus:outline-none focus:border-[#09090B]"
              />
              {!isAllDay ? (
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm border border-[#E4E4E7] bg-white text-[#09090B] focus:outline-none focus:border-[#09090B]"
                  />
                  <span className="text-[#A1A1AA] text-xs">–</span>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm border border-[#E4E4E7] bg-white text-[#09090B] focus:outline-none focus:border-[#09090B]"
                  />
                </div>
              ) : (
                <input
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E4E4E7] bg-white text-[#09090B] focus:outline-none focus:border-[#09090B]"
                />
              )}
            </div>
          </div>

          {/* Recurrence & Reminder */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="flex items-center gap-1.5 text-xs text-[#71717A] mb-1.5">
                <Repeat className="w-3.5 h-3.5" strokeWidth={1.5} />
                Pengulangan
              </label>
              <select
                value={rrule}
                onChange={(e) => setRrule(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E4E4E7] bg-white text-[#09090B] focus:outline-none focus:border-[#09090B]"
              >
                {RRULE_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs text-[#71717A] mb-1.5">
                <Bell className="w-3.5 h-3.5" strokeWidth={1.5} />
                Pengingat
              </label>
              <div className="flex gap-2">
                <select
                  value={reminderMins}
                  onChange={(e) => setReminderMins(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm border border-[#E4E4E7] bg-white text-[#09090B] focus:outline-none focus:border-[#09090B]"
                >
                  {REMINDER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {reminderMins !== "-1" && (
                  <select
                    value={reminderChannel}
                    onChange={(e) => setReminderChannel(e.target.value)}
                    className="px-2 py-2 text-xs border border-[#E4E4E7] bg-white text-[#52525B] focus:outline-none focus:border-[#09090B]"
                    title="Saluran pengingat"
                  >
                    <option value="both">App + Email</option>
                    <option value="in_app">App saja</option>
                    <option value="email">Email saja</option>
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="flex items-center gap-1.5 text-xs text-[#71717A] mb-1.5">
              <AlignLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
              Catatan
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Catatan singkat (opsional)..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E4E4E7] bg-white text-[#09090B] placeholder:text-[#D4D4D8] focus:outline-none focus:border-[#09090B] resize-none"
            />
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-between pt-4 border-t border-[#F1F1F4]">
            <div className="flex items-center gap-3">
              {draft.mode === "edit" && draft.event && (
                <>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleDelete("all")}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E11D48] hover:underline disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    {draft.event.isRecurring ? "Hapus seri" : "Hapus"}
                  </button>
                  {draft.event.isRecurring && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleDelete("single")}
                      className="text-xs text-[#71717A] hover:text-[#09090B] underline underline-offset-4 disabled:opacity-50"
                    >
                      Hapus sesi ini saja
                    </button>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#52525B] hover:text-[#09090B]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !title.trim()}
                className="px-5 py-2 rounded-lg text-xs font-medium bg-[#09090B] text-white hover:bg-[#27272A] disabled:opacity-40 transition-colors cursor-pointer"
              >
                {isSubmitting ? "Menyimpan..." : "Simpan jadwal"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
