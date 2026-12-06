import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Link,
  Outlet,
  useFetcher,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router";
import { env } from "cloudflare:workers";
import {
  ChevronLeft,
  ChevronRight,
  CornerDownLeft,
  Plus,
  Settings,
} from "lucide-react";
import type { Route } from "./+types/calendar-layout";
import { getPrisma } from "~/lib/server/db.server";
import { requireUser, type AuthenticatedUser } from "~/lib/server/auth.server";
import {
  addDaysToKey,
  addMonthsToKey,
  addYearsToKey,
  buildMonthMatrix,
  buildWeekMatrix,
  DEFAULT_ENTRY_COLOR,
  ENTRY_COLORS,
  formatMinutes,
  formatShortDate,
  getTodayKey,
  isValidDateKey,
  parseDateKey,
  parseQuickInput,
  type EntryOccurrence,
} from "~/lib/time-matrix";
import {
  EntryFramePopover,
  type EntryEditorDraft,
} from "~/components/entry-frame-popover";

export interface CanvasShellContext {
  anchorKey: string;
  todayKey: string;
  user: AuthenticatedUser;
  openCreateFrame: (date: string, startMinutes?: number | null) => void;
  openEditFrame: (entry: EntryOccurrence) => void;
  toggleEntryDone: (entry: EntryOccurrence) => void;
}

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  const user = await requireUser(request, prisma);
  const todayKey = getTodayKey(user.timezone);

  return {
    todayKey,
    user,
  };
}

const VIEW_TABS = [
  { key: "week", label: "Week", path: "/week" },
  { key: "month", label: "Month", path: "/month" },
  { key: "year", label: "Year", path: "/year" },
] as const;

export default function CalendarLayout({ loaderData }: Route.ComponentProps) {
  const { todayKey, user } = loaderData;
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const quickFetcher = useFetcher();
  const toggleFetcher = useFetcher();
  const quickInputRef = useRef<HTMLInputElement>(null);

  const [quickText, setQuickText] = useState("");
  const [quickColor, setQuickColor] = useState<string>(DEFAULT_ENTRY_COLOR);
  const [editorDraft, setEditorDraft] = useState<EntryEditorDraft | null>(null);

  const rawDateParam = searchParams.get("date");
  const anchorKey = isValidDateKey(rawDateParam) ? rawDateParam : todayKey;
  const activePath = location.pathname;
  const isSettings = activePath.startsWith("/settings");

  const openCreateFrame = useCallback(
    (date: string, startMinutes: number | null = null) => {
      setEditorDraft({
        mode: "create",
        date,
        startMinutes,
        durationMinutes: startMinutes !== null ? 60 : null,
      });
    },
    [],
  );

  const openEditFrame = useCallback((entry: EntryOccurrence) => {
    setEditorDraft({
      mode: "edit",
      date: entry.originDate,
      startMinutes: entry.startMinutes,
      durationMinutes: entry.durationMinutes,
      entry,
    });
  }, []);

  const toggleEntryDone = useCallback(
    (entry: EntryOccurrence) => {
      toggleFetcher.submit(
        {
          intent: "toggle-done",
          id: entry.entryId,
          occurrenceDate: entry.date,
        },
        { method: "post", action: "/api/entries" },
      );
    },
    [toggleFetcher],
  );

  const stepPeriod = useCallback(
    (direction: -1 | 1) => {
      let nextKey = anchorKey;
      if (activePath.startsWith("/week")) {
        nextKey = addDaysToKey(anchorKey, direction * 7);
      } else if (activePath.startsWith("/month")) {
        nextKey = addMonthsToKey(anchorKey, direction);
      } else if (activePath.startsWith("/year")) {
        nextKey = addYearsToKey(anchorKey, direction);
      }
      setSearchParams({ date: nextKey });
    },
    [activePath, anchorKey, setSearchParams],
  );

  const goToday = useCallback(() => {
    setSearchParams({ date: todayKey });
  }, [setSearchParams, todayKey]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (editorDraft) return;

      const key = e.key.toLowerCase();
      if (key === "w") {
        navigate(`/week?date=${anchorKey}`);
      } else if (key === "m") {
        navigate(`/month?date=${anchorKey}`);
      } else if (key === "y") {
        navigate(`/year?date=${anchorKey}`);
      } else if (key === "t" && !isSettings) {
        e.preventDefault();
        goToday();
      } else if (key === "/" || key === "n") {
        e.preventDefault();
        quickInputRef.current?.focus();
      } else if (key === "arrowleft" && !isSettings) {
        stepPeriod(-1);
      } else if (key === "arrowright" && !isSettings) {
        stepPeriod(1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [anchorKey, editorDraft, goToday, isSettings, navigate, stepPeriod]);

  // Live preview of natural quick-entry parsing
  const parsedPreview = useMemo(() => {
    if (!quickText.trim()) return null;
    const parsed = parseQuickInput(quickText, anchorKey);
    const targetDate = parsed.date || anchorKey;
    const timeLabel =
      parsed.startMinutes !== undefined && parsed.startMinutes !== null
        ? formatMinutes(parsed.startMinutes)
        : "All day";
    return `${formatShortDate(targetDate)} · ${timeLabel}`;
  }, [quickText, anchorKey]);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickText.trim();
    if (!trimmed) return;

    quickFetcher.submit(
      {
        intent: "create",
        title: trimmed,
        date: anchorKey,
        color: quickColor,
        parseNatural: "true",
      },
      { method: "post", action: "/api/entries" },
    );
    setQuickText("");
  };

  // Header typography title
  const heroTitle = useMemo(() => {
    if (isSettings) return "Settings";
    if (activePath.startsWith("/year")) {
      return String(parseDateKey(anchorKey).getFullYear());
    }
    if (activePath.startsWith("/month")) {
      return buildMonthMatrix(anchorKey, todayKey).title;
    }
    return buildWeekMatrix(anchorKey, todayKey).rangeLabel;
  }, [activePath, anchorKey, isSettings, todayKey]);

  const outletContext: CanvasShellContext = {
    anchorKey,
    todayKey,
    user,
    openCreateFrame,
    openEditFrame,
    toggleEntryDone,
  };

  return (
    <div className="min-h-[100dvh] bg-white text-black flex flex-col">
      {/* Top Canvas Header — No Sidebar, Pure Whitespace & Typography */}
      <header className="w-full px-5 sm:px-8 lg:px-12 pt-6 sm:pt-8 pb-5 bg-white">
        <div className="flex flex-wrap items-end justify-between gap-4">
          {/* Oversized Tight-Tracked Figma-Style Display Heading */}
          <div className="min-w-0">
            <h1 className="text-[clamp(1.9rem,3.6vw,3.15rem)] font-semibold tracking-[-0.04em] leading-[1.02] text-black">
              {heroTitle}
            </h1>
          </div>

          {/* Pill & Circle Tool-Palette Controls */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {!isSettings && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => stepPeriod(-1)}
                  className="w-9 h-9 rounded-full border border-[#E6E6E6] flex items-center justify-center text-black hover:border-black transition-colors cursor-pointer"
                  aria-label="Previous period"
                >
                  <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={goToday}
                  className="h-9 px-4 rounded-full border border-[#E6E6E6] text-xs font-medium text-black hover:border-black transition-colors cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => stepPeriod(1)}
                  className="w-9 h-9 rounded-full border border-[#E6E6E6] flex items-center justify-center text-black hover:border-black transition-colors cursor-pointer"
                  aria-label="Next period"
                >
                  <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            )}

            {/* Pill View Switcher */}
            <nav
              aria-label="Calendar views"
              className="inline-flex items-center p-1 rounded-full border border-[#E6E6E6] bg-white"
            >
              {VIEW_TABS.map((tab) => {
                const active = activePath.startsWith(tab.path);
                return (
                  <Link
                    key={tab.key}
                    to={`${tab.path}?date=${anchorKey}`}
                    className={`px-4 py-1.5 rounded-full text-xs font-medium transition-colors ${
                      active
                        ? "bg-black text-white"
                        : "text-[#666666] hover:text-black"
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </nav>

            {/* Circle Settings Button */}
            <Link
              to={isSettings ? `/week?date=${anchorKey}` : "/settings"}
              className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
                isSettings
                  ? "bg-black text-white border-black"
                  : "border-[#E6E6E6] text-black hover:border-black"
              }`}
              aria-label="Settings"
              title="Settings"
            >
              <Settings className="w-4 h-4" strokeWidth={1.75} />
            </Link>
          </div>
        </div>

        {/* Single Unified Input Pill (Clean, zero placeholder, 1-click color dots) */}
        {!isSettings && (
          <form onSubmit={handleQuickSubmit} className="mt-6">
            <div className="flex items-center gap-3 px-4 sm:px-5 py-2.5 rounded-full border border-[#E6E6E6] focus-within:border-black transition-colors bg-white">
              <Plus className="w-4 h-4 text-[#666666] shrink-0" strokeWidth={1.75} />
              <input
                ref={quickInputRef}
                type="text"
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                aria-label="New entry"
                className="w-full text-sm font-normal text-black bg-transparent border-0 focus:outline-none"
              />
              <div className="hidden md:flex items-center gap-1.5 shrink-0" role="radiogroup" aria-label="Color">
                {ENTRY_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setQuickColor(c.hex)}
                    title={c.name}
                    aria-label={c.name}
                    aria-checked={quickColor === c.hex}
                    role="radio"
                    className={`w-3.5 h-3.5 rounded-full transition-transform cursor-pointer ${
                      quickColor === c.hex ? "scale-125 ring-2 ring-offset-2 ring-black" : "opacity-65 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
              {parsedPreview && (
                <span className="hidden sm:inline-block shrink-0 font-mono text-[11px] text-[#666666] px-2.5 py-1 rounded-full bg-[#F7F7F7] tabular">
                  {parsedPreview}
                </span>
              )}
              <button
                type="submit"
                disabled={!quickText.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium bg-black text-white hover:bg-[#222222] disabled:opacity-25 disabled:cursor-default transition-all shrink-0 cursor-pointer"
              >
                <span>Add</span>
                <CornerDownLeft className="w-3 h-3" strokeWidth={2} />
              </button>
            </div>
          </form>
        )}
      </header>

      {/* Main Matrix Canvas */}
      <main className="flex-1 w-full px-5 sm:px-8 lg:px-12 pb-12">
        <Outlet context={outletContext} />
      </main>

      <EntryFramePopover
        draft={editorDraft}
        defaultReminderMins={user.defaultReminderMins}
        onClose={() => setEditorDraft(null)}
      />
    </div>
  );
}
