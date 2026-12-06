import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import {
  formatDateKey,
  formatMonthYear,
  getMonthGrid,
  isSameDay,
} from "~/lib/calendar-engine";

interface MiniCalendarProps {
  selectedDate: Date;
  weekStartsOn: number;
  onSelectDate: (dateKey: string) => void;
}

const WEEKDAY_LABELS_MON = ["S", "S", "R", "K", "J", "S", "M"];
const WEEKDAY_LABELS_SUN = ["M", "S", "S", "R", "K", "J", "S"];

export function MiniCalendar({
  selectedDate,
  weekStartsOn,
  onSelectDate,
}: MiniCalendarProps) {
  const [viewMonth, setViewMonth] = useState(
    () => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1),
  );
  const today = new Date();
  const days = getMonthGrid(viewMonth, weekStartsOn);
  const labels = weekStartsOn === 1 ? WEEKDAY_LABELS_MON : WEEKDAY_LABELS_SUN;

  return (
    <div className="select-none">
      <div className="flex items-center justify-between mb-4">
        <span className="font-display text-sm font-semibold tracking-tight text-[#09090B] capitalize">
          {formatMonthYear(viewMonth)}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              setViewMonth(
                new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1),
              )
            }
            className="p-1 text-[#71717A] hover:text-[#09090B] transition-colors"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() =>
              setViewMonth(
                new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1),
              )
            }
            className="p-1 text-[#71717A] hover:text-[#09090B] transition-colors"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center mb-1.5">
        {labels.map((label, i) => (
          <span
            key={i}
            className="text-[11px] font-medium text-[#A1A1AA] py-0.5"
          >
            {label}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center tabular">
        {days.map((day) => {
          const inMonth = day.getMonth() === viewMonth.getMonth();
          const isToday = isSameDay(day, today);
          const isSelected = isSameDay(day, selectedDate);
          const key = formatDateKey(day);

          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectDate(key)}
              className={`relative mx-auto w-7 h-7 flex items-center justify-center rounded-full text-xs transition-colors ${
                isSelected
                  ? "bg-[#09090B] text-white font-semibold"
                  : isToday
                    ? "text-[#E11D48] font-semibold hover:bg-[#FAFAFA]"
                    : inMonth
                      ? "text-[#09090B] hover:bg-[#FAFAFA]"
                      : "text-[#D4D4D8] hover:text-[#71717A]"
              }`}
            >
              {day.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
