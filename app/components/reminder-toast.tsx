import { useEffect, useRef, useState } from "react";
import { useRevalidator } from "react-router";
import { Bell, X } from "lucide-react";

interface LiveReminder {
  id: string;
  eventId: string;
  title: string;
  startAtIso: string;
  startLabel: string;
  fireAtMs: number;
  minutesBefore: number;
}

export function LiveSyncAndReminders() {
  const revalidator = useRevalidator();
  const wsRef = useRef<WebSocket | null>(null);
  const [activeReminder, setActiveReminder] = useState<LiveReminder | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as {
            type?: string;
            reminder?: LiveReminder;
          };

          if (
            data.type === "CALENDAR_UPDATED" ||
            data.type === "TASKS_UPDATED" ||
            data.type === "SETTINGS_UPDATED"
          ) {
            if (revalidator.state === "idle") {
              revalidator.revalidate();
            }
          } else if (data.type === "REMINDER_DUE" && data.reminder) {
            setActiveReminder(data.reminder);
            if ("Notification" in window && Notification.permission === "granted") {
              new Notification(data.reminder.title, {
                body: data.reminder.startLabel,
              });
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!closed) {
          reconnectTimer = setTimeout(connect, 5000);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [revalidator]);

  if (!activeReminder) return null;

  function handleSnooze() {
    if (wsRef.current?.readyState === WebSocket.OPEN && activeReminder) {
      wsRef.current.send(
        JSON.stringify({
          type: "SNOOZE",
          reminder: activeReminder,
          snoozeMinutes: 10,
        }),
      );
    }
    setActiveReminder(null);
  }

  return (
    <div className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-auto md:right-6 z-50 md:w-80 bg-white rounded-xl border border-[#09090B] shadow-[0_16px_40px_rgba(9,9,11,0.14)] p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[#E11D48]">
          <Bell className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Pengingat jadwal</span>
        </div>
        <button
          type="button"
          onClick={() => setActiveReminder(null)}
          className="text-[#A1A1AA] hover:text-[#09090B]"
          aria-label="Tutup pengingat"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </div>

      <h3 className="font-display text-lg font-semibold tracking-tight text-[#09090B] mt-2">
        {activeReminder.title}
      </h3>
      <p className="text-xs text-[#52525B] tabular mt-1">
        {activeReminder.startLabel}
      </p>

      <div className="flex items-center gap-3 mt-4 pt-3 border-t border-[#F1F1F4]">
        <button
          type="button"
          onClick={handleSnooze}
          className="text-xs font-medium text-[#09090B] underline underline-offset-4 hover:text-[#52525B]"
        >
          Tunda 10 menit
        </button>
      </div>
    </div>
  );
}
