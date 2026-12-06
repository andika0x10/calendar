import { useEffect, useRef, useState } from "react";
import { Link, useFetcher } from "react-router";
import {
  formatDateKey,
  formatDayHeader,
  formatHourLabel,
  formatTime,
  isSameDay,
  layoutDayEvents,
  startOfDay,
  endOfDay,
  type ExpandedEvent,
} from "~/lib/calendar-engine";

interface TimeGridProps {
  days: Date[];
  events: ExpandedEvent[];
  use24Hour: boolean;
  onCreateRange: (startAt: Date, endAt: Date, isAllDay?: boolean) => void;
  onSelectEvent: (event: ExpandedEvent) => void;
}

const HOUR_HEIGHT = 64;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function TimeGrid({
  days,
  events,
  use24Hour,
  onCreateRange,
  onSelectEvent,
}: TimeGridProps) {
  const fetcher = useFetcher();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [hoveredSlot, setHoveredSlot] = useState<{
    dayIdx: number;
    hour: number;
  } | null>(null);

  const [dragCreate, setDragCreate] = useState<{
    dayIdx: number;
    startMin: number;
    currentMin: number;
  } | null>(null);

  const isMultiDay = days.length > 1;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 7.2 * HOUR_HEIGHT;
    }
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const allDayEventsByDay = days.map((day) => {
    const dStart = startOfDay(day).getTime();
    const dEnd = endOfDay(day).getTime();
    return events.filter(
      (ev) =>
        ev.isAllDay &&
        ev.startAt.getTime() <= dEnd &&
        ev.endAt.getTime() >= dStart,
    );
  });

  const hasAnyAllDay = allDayEventsByDay.some((list) => list.length > 0);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowTopPx = (nowMinutes / 60) * HOUR_HEIGHT;

  function snapTo15(mins: number): number {
    return Math.max(0, Math.min(24 * 60 - 15, Math.round(mins / 15) * 15));
  }

  function getMinutesFromClientY(clientY: number, colEl: HTMLElement): number {
    const rect = colEl.getBoundingClientRect();
    const offsetY = Math.max(0, Math.min(rect.height, clientY - rect.top));
    return snapTo15((offsetY / (24 * HOUR_HEIGHT)) * 24 * 60);
  }

  function openRange(day: Date, minStart: number, minEnd: number) {
    const clampedEnd = Math.min(24 * 60, Math.max(minStart + 60, minEnd));
    const startAt = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      Math.floor(minStart / 60),
      minStart % 60,
    );
    const endAt = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      Math.floor(clampedEnd / 60),
      clampedEnd % 60,
    );
    onCreateRange(startAt, endAt, false);
  }

  function finishDragCreate() {
    if (!dragCreate) return;
    const day = days[dragCreate.dayIdx];
    const minStart = Math.min(dragCreate.startMin, dragCreate.currentMin);
    const minEnd = Math.max(dragCreate.startMin, dragCreate.currentMin) + 15;
    setDragCreate(null);
    openRange(day, minStart, minEnd);
  }

  function handleDropOnDay(e: React.DragEvent, day: Date) {
    e.preventDefault();
    const raw = e.dataTransfer.getData("application/json");
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as {
        eventId?: string;
        taskId?: string;
        title?: string;
        durationMs?: number;
      };
      const colEl = e.currentTarget as HTMLElement;
      const startMin = getMinutesFromClientY(e.clientY, colEl);
      const newStart = new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate(),
        Math.floor(startMin / 60),
        startMin % 60,
      );

      if (parsed.eventId && parsed.durationMs) {
        const newEnd = new Date(newStart.getTime() + parsed.durationMs);
        fetcher.submit(
          {
            intent: "move",
            id: parsed.eventId,
            startAt: newStart.toISOString(),
            endAt: newEnd.toISOString(),
          },
          { method: "post", action: "/api/events" },
        );
      } else if (parsed.taskId) {
        fetcher.submit(
          {
            intent: "schedule_to_calendar",
            id: parsed.taskId,
            startAt: newStart.toISOString(),
          },
          { method: "post", action: "/api/tasks" },
        );
      }
    } catch {
      // ignore invalid drag payload
    }
  }

  return (
    <div
      ref={scrollRef}
      className="h-full overflow-auto bg-white select-none"
      onPointerUp={finishDragCreate}
      onPointerLeave={() => setHoveredSlot(null)}
    >
      <div className={isMultiDay ? "min-w-[680px] md:min-w-0" : "min-w-0"}>
        {/* Sticky Day Column Headers */}
        <div className="sticky top-0 z-30 bg-white border-b border-[#EAEAEF] flex pr-3 md:pr-6">
          {/* Corner spacer above sticky time axis */}
          <div className="sticky left-0 z-30 w-14 sm:w-16 shrink-0 bg-white" />

          <div className="flex-1">
            <div
              className="grid"
              style={{
                gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
              }}
            >
              {days.map((day) => {
                const { weekday, dayNum } = formatDayHeader(day);
                const today = isSameDay(day, now);
                const dateKey = formatDateKey(day);
                return (
                  <div
                    key={dateKey}
                    className="py-3 px-2.5 sm:px-3 border-l border-[#F4F4F5] first:border-l-0 flex flex-col items-start"
                  >
                    <span
                      className={`text-xs font-medium ${
                        today ? "text-[#E11D48]" : "text-[#71717A]"
                      }`}
                    >
                      {weekday}
                    </span>
                    <Link
                      to={`/day?date=${dateKey}`}
                      className={`mt-1 inline-flex items-center justify-center font-display text-lg sm:text-2xl font-semibold tracking-tight tabular transition-colors ${
                        today
                          ? "w-8 h-8 sm:w-9 sm:h-9 -ml-1 rounded-full bg-[#09090B] text-white"
                          : "h-8 sm:h-9 text-[#09090B] hover:text-[#52525B]"
                      }`}
                      title={`Buka tampilan hari ${dateKey}`}
                    >
                      {dayNum}
                    </Link>
                  </div>
                );
              })}
            </div>

            {/* All-Day Events Row */}
            {hasAnyAllDay && (
              <div
                className="grid pb-2.5 pt-1.5 border-t border-[#F4F4F5]"
                style={{
                  gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
                }}
              >
                {days.map((day, idx) => (
                  <div
                    key={formatDateKey(day)}
                    className="px-1.5 sm:px-2 border-l border-[#F4F4F5] first:border-l-0 space-y-1"
                  >
                    {allDayEventsByDay[idx].map((ev) => (
                      <button
                        key={ev.instanceId}
                        type="button"
                        onClick={() => onSelectEvent(ev)}
                        className="w-full text-left px-2 py-1 rounded-md text-xs font-medium text-[#09090B] bg-[#F4F4F5] hover:bg-[#EAEAEF] truncate border-l-[3px] transition-colors cursor-pointer"
                        style={{ borderLeftColor: ev.calendarColor }}
                      >
                        {ev.title}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 24-Hour Grid Body */}
        <div
          className="relative flex pr-3 md:pr-6"
          style={{ height: `${24 * HOUR_HEIGHT}px` }}
        >
          {/* Sticky Left Time Axis (stays visible during mobile horizontal swipe) */}
          <div className="sticky left-0 z-20 w-14 sm:w-16 shrink-0 relative bg-white">
            {HOURS.map((hour) => (
              <div
                key={hour}
                className="absolute right-2.5 sm:right-3 -translate-y-1/2 text-[10px] sm:text-[11px] font-medium text-[#A1A1AA] tabular"
                style={{ top: `${hour * HOUR_HEIGHT}px` }}
              >
                {hour === 0 ? "" : formatHourLabel(hour, use24Hour)}
              </div>
            ))}
          </div>

          {/* Day Columns */}
          <div
            className="flex-1 grid relative"
            style={{
              gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
            }}
          >
            {/* Horizontal hour hairlines */}
            <div className="pointer-events-none absolute inset-0">
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  className="absolute left-0 right-0 border-t border-[#F1F1F4]"
                  style={{ top: `${hour * HOUR_HEIGHT}px` }}
                />
              ))}
            </div>

            {days.map((day, dayIdx) => {
              const dStart = startOfDay(day).getTime();
              const dEnd = endOfDay(day).getTime();
              const dayEvents = events.filter(
                (ev) =>
                  !ev.isAllDay &&
                  ev.startAt.getTime() <= dEnd &&
                  ev.endAt.getTime() >= dStart,
              );
              const positioned = layoutDayEvents(dayEvents, day);
              const today = isSameDay(day, now);

              const showDrag = dragCreate && dragCreate.dayIdx === dayIdx;
              const dragStartMin = showDrag
                ? Math.min(dragCreate.startMin, dragCreate.currentMin)
                : 0;
              const dragEndMin = showDrag
                ? Math.max(
                    dragStartMin + 60,
                    Math.max(dragCreate.startMin, dragCreate.currentMin) + 15,
                  )
                : 0;

              const showHover =
                !dragCreate && hoveredSlot && hoveredSlot.dayIdx === dayIdx;

              return (
                <div
                  key={formatDateKey(day)}
                  className="relative border-l border-[#F4F4F5] first:border-l-0 cursor-crosshair"
                  onPointerDown={(e) => {
                    // Only initiate drag-to-create on mouse so touch scrolling on phones is never hijacked
                    if (e.pointerType !== "mouse" || e.button !== 0) return;
                    if ((e.target as HTMLElement).closest("[data-event-card]")) return;
                    const mins = getMinutesFromClientY(e.clientY, e.currentTarget);
                    setDragCreate({ dayIdx, startMin: mins, currentMin: mins });
                  }}
                  onPointerMove={(e) => {
                    if (e.pointerType !== "mouse") return;
                    if ((e.target as HTMLElement).closest("[data-event-card]")) {
                      setHoveredSlot(null);
                      return;
                    }
                    const mins = getMinutesFromClientY(e.clientY, e.currentTarget);
                    if (dragCreate && dragCreate.dayIdx === dayIdx) {
                      setDragCreate((prev) =>
                        prev ? { ...prev, currentMin: mins } : null,
                      );
                    } else {
                      setHoveredSlot({ dayIdx, hour: Math.floor(mins / 60) });
                    }
                  }}
                  onClick={(e) => {
                    // Clean single-tap creation on mobile touchscreens (mouse is handled by dragCreate)
                    if ((e.target as HTMLElement).closest("[data-event-card]")) return;
                    if (dragCreate) return;
                    // On desktop mouse, onPointerUp already handled it; check coarse pointer for touch
                    if (
                      typeof window !== "undefined" &&
                      window.matchMedia("(pointer: coarse)").matches
                    ) {
                      const mins = getMinutesFromClientY(e.clientY, e.currentTarget);
                      const hourStart = Math.floor(mins / 60) * 60;
                      openRange(day, hourStart, hourStart + 60);
                    }
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => handleDropOnDay(e, day)}
                >
                  {/* Hover Affordance (Desktop) */}
                  {showHover && (
                    <div
                      className="pointer-events-none absolute left-1 right-1 z-0 rounded-md bg-[#FAFAFA] border border-dashed border-[#E4E4E7] px-2.5 py-1 flex items-start justify-between"
                      style={{
                        top: `${hoveredSlot.hour * HOUR_HEIGHT + 1}px`,
                        height: `${HOUR_HEIGHT - 2}px`,
                      }}
                    >
                      <span className="text-[11px] font-medium text-[#A1A1AA] tabular">
                        + {formatHourLabel(hoveredSlot.hour, use24Hour)}
                      </span>
                    </div>
                  )}

                  {/* Live Current-Time Needle */}
                  {today && (
                    <div
                      className="pointer-events-none absolute left-0 right-0 z-15 flex items-center"
                      style={{ top: `${nowTopPx}px` }}
                    >
                      <span className="-ml-1 w-2 h-2 rounded-full bg-[#E11D48]" />
                      <div className="flex-1 h-[1.5px] bg-[#E11D48]" />
                    </div>
                  )}

                  {/* Drag-to-Create Preview */}
                  {showDrag && (
                    <div
                      className="pointer-events-none absolute left-1.5 right-1.5 z-15 rounded-md bg-[#09090B]/6 border border-[#09090B]/30 border-l-[3px] border-l-[#09090B] px-2.5 py-1.5"
                      style={{
                        top: `${(dragStartMin / 60) * HOUR_HEIGHT}px`,
                        height: `${((dragEndMin - dragStartMin) / 60) * HOUR_HEIGHT}px`,
                      }}
                    >
                      <span className="text-xs font-medium text-[#09090B] tabular">
                        {String(Math.floor(dragStartMin / 60)).padStart(2, "0")}:
                        {String(dragStartMin % 60).padStart(2, "0")} –{" "}
                        {String(Math.floor(dragEndMin / 60)).padStart(2, "0")}:
                        {String(dragEndMin % 60).padStart(2, "0")}
                      </span>
                    </div>
                  )}

                  {/* Positioned Timed Events */}
                  {positioned.map((ev) => {
                    const widthPct = 100 / ev.totalColumns;
                    const leftPct = ev.column * widthPct;
                    const durationMs = ev.endAt.getTime() - ev.startAt.getTime();
                    const isShort = durationMs <= 45 * 60_000;

                    return (
                      <div
                        key={ev.instanceId}
                        data-event-card
                        draggable={!ev.isRecurring}
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            "application/json",
                            JSON.stringify({
                              eventId: ev.eventId,
                              durationMs,
                            }),
                          );
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEvent(ev);
                        }}
                        className="absolute z-10 rounded-md px-2 sm:px-2.5 py-1.5 bg-[#FAFAFA] hover:bg-[#F4F4F5] active:bg-[#EAEAEF] border border-[#EAEAEF] border-l-[3px] cursor-pointer overflow-hidden transition-colors"
                        style={{
                          top: `${ev.topPercent}%`,
                          height: `${ev.heightPercent}%`,
                          left: `calc(${leftPct}% + 4px)`,
                          width: `calc(${widthPct}% - 8px)`,
                          borderLeftColor: ev.calendarColor,
                        }}
                      >
                        <div className="text-xs font-semibold text-[#09090B] leading-snug truncate">
                          {ev.title}
                        </div>
                        {!isShort && (
                          <div className="text-[11px] text-[#52525B] tabular mt-0.5 truncate">
                            {formatTime(ev.startAt, use24Hour)} –{" "}
                            {formatTime(ev.endAt, use24Hour)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
