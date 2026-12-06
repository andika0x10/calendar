import { useEffect, useState } from "react";
import { useFetcher, useNavigate } from "react-router";
import { Search, Plus, Calendar as CalIcon, CheckSquare, Settings, ArrowRight } from "lucide-react";
import { formatDateKey, formatTime, parseQuickAdd } from "~/lib/calendar-engine";

interface CommandBarProps {
  open: boolean;
  defaultCalendarId: string;
  defaultReminderMins: number;
  onClose: () => void;
}

const NAV_ITEMS = [
  { label: "Tampilan Minggu", shortcut: "W", to: "/week" },
  { label: "Tampilan Hari", shortcut: "D", to: "/day" },
  { label: "Tampilan Bulan", shortcut: "M", to: "/month" },
  { label: "Daftar Agenda", shortcut: "A", to: "/schedule" },
  { label: "Ikhtisar Tahun", shortcut: "Y", to: "/year" },
  { label: "Tugas & Time-Blocking", shortcut: "K", to: "/tasks" },
  { label: "Pengaturan & Ekspor .ics", shortcut: ",", to: "/settings" },
];

export function CommandBar({
  open,
  defaultCalendarId,
  defaultReminderMins,
  onClose,
}: CommandBarProps) {
  const [query, setQuery] = useState("");
  const fetcher = useFetcher();
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && (fetcher.data as { ok?: boolean }).ok) {
      onClose();
    }
  }, [fetcher.state, fetcher.data, onClose]);

  if (!open) return null;

  const parsed = query.trim().length > 1 ? parseQuickAdd(query) : null;
  const filteredNav = NAV_ITEMS.filter((item) =>
    item.label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  function submitQuickAdd() {
    if (!parsed || !defaultCalendarId) return;
    fetcher.submit(
      {
        intent: "create",
        title: parsed.title,
        calendarId: defaultCalendarId,
        startAt: parsed.startAt.toISOString(),
        endAt: parsed.endAt.toISOString(),
        isAllDay: String(parsed.isAllDay),
        rrule: "",
        reminderMins: String(defaultReminderMins),
        reminderChannel: "both",
      },
      { method: "post", action: "/api/events" },
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/15 backdrop-blur-[1px] flex items-start justify-center pt-[14vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_24px_60px_rgba(9,9,11,0.12)] overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[#F1F1F4]">
          <Search className="w-4 h-4 text-[#A1A1AA] shrink-0" strokeWidth={1.5} />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && parsed) {
                e.preventDefault();
                submitQuickAdd();
              }
            }}
            placeholder='Ketik cepat: "Lari pagi besok 06:00 - 07:00" atau cari halaman...'
            className="w-full text-sm text-[#09090B] placeholder:text-[#A1A1AA] focus:outline-none"
          />
          <kbd className="text-[11px] text-[#A1A1AA] border border-[#E4E4E7] px-1.5 py-0.5">
            ESC
          </kbd>
        </div>

        <div className="p-2 max-h-[60vh] overflow-y-auto">
          {parsed && (
            <button
              type="button"
              onClick={submitQuickAdd}
              className="w-full flex items-center justify-between gap-4 px-3.5 py-3 text-left hover:bg-[#FAFAFA] transition-colors border-b border-[#F1F1F4]"
            >
              <div className="flex items-start gap-3 min-w-0">
                <Plus className="w-4 h-4 text-[#09090B] mt-0.5 shrink-0" strokeWidth={1.75} />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#09090B] truncate">
                    Buat jadwal: {parsed.title}
                  </div>
                  <div className="text-xs text-[#71717A] tabular mt-0.5">
                    {formatDateKey(parsed.startAt)} &middot;{" "}
                    {formatTime(parsed.startAt)} – {formatTime(parsed.endAt)}
                  </div>
                </div>
              </div>
              <span className="text-xs text-[#52525B] inline-flex items-center gap-1 shrink-0">
                Enter <ArrowRight className="w-3 h-3" />
              </span>
            </button>
          )}

          <div className="py-1">
            {filteredNav.map((item) => (
              <button
                key={item.to}
                type="button"
                onClick={() => {
                  navigate(item.to);
                  onClose();
                }}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-sm text-[#52525B] hover:text-[#09090B] hover:bg-[#FAFAFA] transition-colors"
              >
                <span className="inline-flex items-center gap-2.5">
                  {item.to === "/tasks" ? (
                    <CheckSquare className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.5} />
                  ) : item.to === "/settings" ? (
                    <Settings className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.5} />
                  ) : (
                    <CalIcon className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.5} />
                  )}
                  {item.label}
                </span>
                <kbd className="text-[11px] text-[#A1A1AA] tabular">{item.shortcut}</kbd>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
