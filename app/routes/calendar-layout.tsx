import { useCallback, useEffect, useState } from "react";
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
  PanelLeft,
  Menu,
  X,
  Plus,
  Search,
  Settings,
  CheckSquare,
  CalendarDays,
  CalendarRange,
  List,
  LogOut,
} from "lucide-react";
import type { Route } from "./+types/calendar-layout";
import { ensureOwnerBootstrap, getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";
import {
  addDays,
  formatDateKey,
  formatMonthYear,
  getISOWeekNumber,
  parseDateKey,
  type CalendarMeta,
} from "~/lib/calendar-engine";
import { MiniCalendar } from "~/components/mini-calendar";
import { EventModal, type EventModalDraft } from "~/components/event-modal";
import { CommandBar } from "~/components/command-bar";
import { LiveSyncAndReminders } from "~/components/reminder-toast";

export interface CalendarShellContext {
  anchorDate: Date;
  dateKey: string;
  calendars: CalendarMeta[];
  settings: {
    name: string;
    email: string;
    timezone: string;
    weekStartsOn: number;
    use24Hour: boolean;
    defaultReminderMins: number;
    dailyDigestEnabled: boolean;
  };
  openCreateModal: (startAt?: Date, endAt?: Date, isAllDay?: boolean) => void;
  openEditModal: (event: NonNullable<EventModalDraft["event"]>) => void;
}

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  const auth = await requireOwnerSession(request, env, prisma);
  const envMap = env as unknown as Record<string, string | undefined>;
  const { settings, calendars } = await ensureOwnerBootstrap(prisma, envMap);

  const openTaskCount = await prisma.task.count({
    where: { isCompleted: false },
  });

  return {
    settings: {
      name: settings.name,
      email: settings.email,
      timezone: settings.timezone,
      weekStartsOn: settings.weekStartsOn,
      use24Hour: settings.use24Hour,
      defaultReminderMins: settings.defaultReminderMins,
      dailyDigestEnabled: settings.dailyDigestEnabled,
    },
    calendars: calendars.map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      isVisible: c.isVisible,
      isDefault: c.isDefault,
    })),
    openTaskCount,
    passwordProtected: auth.passwordProtected,
  };
}

const VIEW_TABS = [
  { key: "day", label: "Hari", path: "/day" },
  { key: "week", label: "Minggu", path: "/week" },
  { key: "month", label: "Bulan", path: "/month" },
  { key: "schedule", label: "Agenda", path: "/schedule" },
  { key: "year", label: "Tahun", path: "/year" },
];

export default function CalendarLayout({ loaderData }: Route.ComponentProps) {
  const { settings, calendars, openTaskCount, passwordProtected } = loaderData;
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const calFetcher = useFetcher();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [modalDraft, setModalDraft] = useState<EventModalDraft | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [newCalName, setNewCalName] = useState("");
  const [addingCal, setAddingCal] = useState(false);

  const dateKey = searchParams.get("date") || formatDateKey(new Date());
  const anchorDate = parseDateKey(dateKey);

  const activePath = location.pathname;
  const isCalendarView = VIEW_TABS.some((t) => activePath.startsWith(t.path));
  const defaultCalendarId =
    calendars.find((c) => c.isDefault)?.id || calendars[0]?.id || "";

  // Close mobile drawer whenever route changes
  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [location.pathname, location.search]);

  const openCreateModal = useCallback(
    (startAt?: Date, endAt?: Date, isAllDay = false) => {
      const base = startAt
        ? new Date(startAt)
        : (() => {
            const now = new Date();
            return new Date(
              anchorDate.getFullYear(),
              anchorDate.getMonth(),
              anchorDate.getDate(),
              Math.min(22, now.getHours() + 1),
              0,
            );
          })();
      const end = endAt ? new Date(endAt) : new Date(base.getTime() + 60 * 60_000);
      setModalDraft({
        mode: "create",
        startAt: base,
        endAt: end,
        isAllDay,
        calendarId: defaultCalendarId,
      });
    },
    [anchorDate, defaultCalendarId],
  );

  const openEditModal = useCallback(
    (event: NonNullable<EventModalDraft["event"]>) => {
      setModalDraft({
        mode: "edit",
        event,
        startAt: event.startAt,
        endAt: event.endAt,
        isAllDay: event.isAllDay,
        calendarId: event.calendarId,
      });
    },
    [],
  );

  const stepPeriod = useCallback(
    (direction: -1 | 1) => {
      let next = new Date(anchorDate);
      if (activePath.startsWith("/day")) {
        next = addDays(anchorDate, direction);
      } else if (activePath.startsWith("/week")) {
        next = addDays(anchorDate, direction * 7);
      } else if (activePath.startsWith("/month")) {
        next = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + direction, 1);
      } else if (activePath.startsWith("/year")) {
        next = new Date(anchorDate.getFullYear() + direction, 0, 1);
      } else {
        next = addDays(anchorDate, direction * 7);
      }
      setSearchParams({ date: formatDateKey(next) });
    },
    [activePath, anchorDate, setSearchParams],
  );

  const goToday = useCallback(() => {
    setSearchParams({ date: formatDateKey(new Date()) });
  }, [setSearchParams]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }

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
      if (modalDraft || commandOpen) return;

      const key = e.key.toLowerCase();
      if (key === "t") {
        e.preventDefault();
        goToday();
      } else if (key === "c") {
        e.preventDefault();
        openCreateModal();
      } else if (key === "[") {
        e.preventDefault();
        setSidebarOpen((prev) => !prev);
      } else if (key === "d") {
        navigate(`/day?date=${dateKey}`);
      } else if (key === "w") {
        navigate(`/week?date=${dateKey}`);
      } else if (key === "m") {
        navigate(`/month?date=${dateKey}`);
      } else if (key === "a") {
        navigate(`/schedule?date=${dateKey}`);
      } else if (key === "y") {
        navigate(`/year?date=${dateKey}`);
      } else if (key === "/") {
        e.preventDefault();
        setCommandOpen(true);
      } else if (key === "arrowleft" || key === "k") {
        if (isCalendarView) stepPeriod(-1);
      } else if (key === "arrowright" || key === "j") {
        if (isCalendarView) stepPeriod(1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    commandOpen,
    dateKey,
    goToday,
    isCalendarView,
    modalDraft,
    navigate,
    openCreateModal,
    stepPeriod,
  ]);

  const headerTitle = activePath.startsWith("/tasks")
    ? "Tugas"
    : activePath.startsWith("/settings")
      ? "Pengaturan"
      : activePath.startsWith("/year")
        ? String(anchorDate.getFullYear())
        : formatMonthYear(anchorDate);

  const headerSub = activePath.startsWith("/tasks")
    ? `${openTaskCount} tugas aktif`
    : activePath.startsWith("/settings")
      ? "Preferensi, kalender, dan pengingat"
      : activePath.startsWith("/week")
        ? `Minggu ke-${getISOWeekNumber(anchorDate)}`
        : activePath.startsWith("/day")
          ? new Intl.DateTimeFormat("id-ID", {
              weekday: "long",
              day: "numeric",
            }).format(anchorDate)
          : "";

  const outletContext: CalendarShellContext = {
    anchorDate,
    dateKey,
    calendars,
    settings,
    openCreateModal,
    openEditModal,
  };

  const sidebarContent = (
    <>
      <div className="space-y-8">
        <button
          type="button"
          onClick={() => {
            setMobileDrawerOpen(false);
            openCreateModal();
          }}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#09090B] text-white text-sm font-medium hover:bg-[#27272A] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" strokeWidth={2} />
          <span>Buat jadwal</span>
        </button>

        {/* Mobile-only full view switcher inside drawer (Bulan & Tahun) */}
        <div className="md:hidden">
          <div className="text-xs font-medium text-[#71717A] mb-2.5">
            Tampilan kalender
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {VIEW_TABS.map((tab) => {
              const active = activePath.startsWith(tab.path);
              return (
                <Link
                  key={tab.key}
                  to={`${tab.path}?date=${dateKey}`}
                  className={`text-center py-2 rounded-lg text-xs font-medium border transition-colors ${
                    active
                      ? "bg-[#09090B] text-white border-[#09090B]"
                      : "bg-white text-[#52525B] border-[#E4E4E7]"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </div>
        </div>

        <MiniCalendar
          selectedDate={anchorDate}
          weekStartsOn={settings.weekStartsOn}
          onSelectDate={(key) => {
            setMobileDrawerOpen(false);
            if (isCalendarView) {
              setSearchParams({ date: key });
            } else {
              navigate(`/day?date=${key}`);
            }
          }}
        />

        {/* Sub-Calendars */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-[#71717A]">
              Kalender saya
            </span>
            <button
              type="button"
              onClick={() => setAddingCal((v) => !v)}
              className="p-1.5 rounded-md text-[#71717A] hover:text-[#09090B] hover:bg-[#F4F4F5] transition-colors"
              title="Tambah kalender baru"
              aria-label="Tambah kalender"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>

          {addingCal && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newCalName.trim()) return;
                calFetcher.submit(
                  {
                    intent: "create",
                    name: newCalName.trim(),
                  },
                  { method: "post", action: "/api/calendars" },
                );
                setNewCalName("");
                setAddingCal(false);
              }}
              className="mb-3 flex gap-1.5"
            >
              <input
                type="text"
                autoFocus
                value={newCalName}
                onChange={(e) => setNewCalName(e.target.value)}
                placeholder="Nama kalender..."
                className="w-full px-2.5 py-2 text-xs rounded-md border border-[#E4E4E7] focus:outline-none focus:border-[#09090B]"
              />
              <button
                type="submit"
                className="px-3 py-2 text-xs font-medium rounded-md bg-[#09090B] text-white"
              >
                Simpan
              </button>
            </form>
          )}

          <ul className="space-y-1">
            {calendars.map((cal) => (
              <li key={cal.id}>
                <button
                  type="button"
                  onClick={() =>
                    calFetcher.submit(
                      {
                        intent: "toggle",
                        id: cal.id,
                        isVisible: String(!cal.isVisible),
                      },
                      { method: "post", action: "/api/calendars" },
                    )
                  }
                  className="w-full flex items-center gap-2.5 px-2 py-2 -mx-2 rounded-md text-left text-sm hover:bg-[#FAFAFA] transition-colors cursor-pointer"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border-[1.5px] shrink-0 transition-all"
                    style={{
                      backgroundColor: cal.isVisible ? cal.color : "transparent",
                      borderColor: cal.color,
                    }}
                  />
                  <span
                    className={
                      cal.isVisible
                        ? "text-[#09090B] font-medium"
                        : "text-[#A1A1AA] line-through"
                    }
                  >
                    {cal.name}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Bottom Utility Navigation */}
      <div className="pt-5 mt-8 border-t border-[#F1F1F4] space-y-1">
        <Link
          to="/tasks"
          className={`flex items-center justify-between px-2.5 py-2.5 -mx-2.5 rounded-md text-sm transition-colors ${
            activePath.startsWith("/tasks")
              ? "bg-[#F4F4F5] text-[#09090B] font-semibold"
              : "text-[#52525B] hover:text-[#09090B] hover:bg-[#FAFAFA]"
          }`}
        >
          <span className="inline-flex items-center gap-2.5">
            <CheckSquare className="w-4 h-4" strokeWidth={1.6} />
            Tugas
          </span>
          {openTaskCount > 0 && (
            <span className="text-xs text-[#71717A] tabular font-medium">
              {openTaskCount}
            </span>
          )}
        </Link>

        <Link
          to="/settings"
          className={`flex items-center gap-2.5 px-2.5 py-2.5 -mx-2.5 rounded-md text-sm transition-colors ${
            activePath.startsWith("/settings")
              ? "bg-[#F4F4F5] text-[#09090B] font-semibold"
              : "text-[#52525B] hover:text-[#09090B] hover:bg-[#FAFAFA]"
          }`}
        >
          <Settings className="w-4 h-4" strokeWidth={1.6} />
          Pengaturan
        </Link>

        {passwordProtected && (
          <form method="post" action="/logout">
            <button
              type="submit"
              className="w-full flex items-center gap-2.5 px-2.5 py-2.5 -mx-2.5 rounded-md text-sm text-[#71717A] hover:text-[#E11D48] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.6} />
              Keluar
            </button>
          </form>
        )}
      </div>
    </>
  );

  return (
    <div className="h-[100dvh] bg-white text-[#09090B] flex overflow-hidden">
      {/* Desktop Left Navigation Rail */}
      {sidebarOpen && (
        <aside className="hidden md:flex w-64 shrink-0 bg-white border-r border-[#EAEAEF] px-6 py-6 flex-col justify-between overflow-y-auto">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-black/25 backdrop-blur-[1px] flex"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileDrawerOpen(false);
          }}
        >
          <aside className="w-[82vw] max-w-xs h-full bg-white px-6 py-5 flex flex-col justify-between overflow-y-auto shadow-2xl">
            <div>
              <div className="flex items-center justify-between mb-6">
                <span className="font-display text-lg font-semibold tracking-tight text-[#09090B]">
                  Menu
                </span>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="p-2 -mr-2 rounded-lg text-[#52525B] hover:bg-[#F4F4F5]"
                  aria-label="Tutup menu"
                >
                  <X className="w-5 h-5" strokeWidth={1.75} />
                </button>
              </div>
              {sidebarContent}
            </div>
          </aside>
        </div>
      )}

      {/* Right Main Column */}
      <div className="flex-1 flex flex-col min-w-0 bg-white">
        <header className="shrink-0 bg-white border-b border-[#EAEAEF] px-4 md:px-8 py-3.5 md:py-4 flex items-center justify-between gap-2 md:gap-4">
          {/* Left Group */}
          <div className="flex items-center gap-2.5 md:gap-6 min-w-0">
            {/* Mobile Hamburger */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden p-2 -ml-2 rounded-lg text-[#09090B] active:bg-[#F4F4F5]"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" strokeWidth={1.75} />
            </button>

            {/* Desktop Sidebar Toggle */}
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="hidden md:inline-flex p-2 -ml-2 rounded-lg text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5] transition-colors cursor-pointer"
              title="Tampilkan/sembunyikan panel samping ([)"
              aria-label="Toggle panel samping"
            >
              <PanelLeft className="w-4 h-4" strokeWidth={1.75} />
            </button>

            <div className="flex items-baseline gap-2.5 min-w-0">
              <h1 className="font-display text-xl sm:text-2xl md:text-[30px] leading-none font-semibold tracking-[-0.03em] text-[#09090B] capitalize truncate">
                {headerTitle}
              </h1>
              {headerSub && (
                <span className="hidden sm:inline text-xs text-[#71717A] tabular shrink-0">
                  {headerSub}
                </span>
              )}
            </div>

            {isCalendarView && (
              <div className="hidden sm:flex items-center gap-1.5 pl-1">
                <button
                  type="button"
                  onClick={goToday}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#09090B] border border-[#E4E4E7] hover:bg-[#FAFAFA] hover:border-[#D4D4D8] transition-colors cursor-pointer"
                >
                  Hari ini
                </button>
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => stepPeriod(-1)}
                    className="p-1.5 rounded-lg text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5] transition-colors cursor-pointer"
                    aria-label="Periode sebelumnya"
                  >
                    <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepPeriod(1)}
                    className="p-1.5 rounded-lg text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5] transition-colors cursor-pointer"
                    aria-label="Periode berikutnya"
                  >
                    <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Group */}
          <div className="flex items-center gap-1.5 md:gap-3 shrink-0">
            {/* Compact Mobile Date Stepper */}
            {isCalendarView && (
              <div className="flex sm:hidden items-center gap-0.5">
                <button
                  type="button"
                  onClick={goToday}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#09090B] border border-[#E4E4E7] active:bg-[#F4F4F5]"
                >
                  Hari ini
                </button>
                <button
                  type="button"
                  onClick={() => stepPeriod(-1)}
                  className="p-1.5 rounded-lg text-[#52525B] active:bg-[#F4F4F5]"
                  aria-label="Sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => stepPeriod(1)}
                  className="p-1.5 rounded-lg text-[#52525B] active:bg-[#F4F4F5]"
                  aria-label="Berikutnya"
                >
                  <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            )}

            {/* Desktop Segmented View Switcher */}
            <nav
              className="hidden md:inline-flex items-center bg-[#F4F4F5] p-1 rounded-lg"
              aria-label="Tampilan kalender"
            >
              {VIEW_TABS.map((tab) => {
                const active = activePath.startsWith(tab.path);
                return (
                  <Link
                    key={tab.key}
                    to={`${tab.path}?date=${dateKey}`}
                    className={`px-3 py-1 rounded-md text-xs transition-all ${
                      active
                        ? "bg-white text-[#09090B] font-semibold shadow-[0_1px_2px_rgba(9,9,11,0.06)]"
                        : "text-[#52525B] hover:text-[#09090B]"
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="inline-flex items-center gap-2 p-2 md:px-3 md:py-1.5 rounded-lg md:border md:border-[#E4E4E7] text-xs text-[#52525B] hover:text-[#09090B] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
              title="Cari atau buat jadwal cepat (Cmd/Ctrl + K)"
              aria-label="Cari cepat"
            >
              <Search className="w-4 h-4 md:w-3.5 md:h-3.5" strokeWidth={1.75} />
              <span className="hidden lg:inline">Cari cepat</span>
              <kbd className="hidden xl:inline text-[10px] text-[#A1A1AA]">⌘K</kbd>
            </button>

            {/* Desktop collapsed sidebar quick button */}
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#09090B] text-white hover:bg-[#27272A] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Buat</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto bg-white pb-16 md:pb-0">
          <Outlet context={outletContext} />
        </main>

        {/* Mobile Floating Action Button (One-Thumb Create) */}
        <button
          type="button"
          onClick={() => openCreateModal()}
          className="md:hidden fixed right-5 bottom-20 z-30 w-13 h-13 rounded-full bg-[#09090B] text-white shadow-[0_10px_28px_rgba(9,9,11,0.22)] flex items-center justify-center active:scale-95 transition-transform"
          aria-label="Buat jadwal baru"
        >
          <Plus className="w-6 h-6" strokeWidth={2} />
        </button>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-sm border-t border-[#EAEAEF] grid grid-cols-5 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
          aria-label="Navigasi bawah"
        >
          <Link
            to={`/day?date=${dateKey}`}
            className={`flex flex-col items-center gap-0.5 py-1 text-[11px] ${
              activePath.startsWith("/day")
                ? "text-[#09090B] font-semibold"
                : "text-[#71717A]"
            }`}
          >
            <CalendarDays className="w-4.5 h-4.5" strokeWidth={activePath.startsWith("/day") ? 2 : 1.5} />
            <span>Hari</span>
          </Link>

          <Link
            to={`/week?date=${dateKey}`}
            className={`flex flex-col items-center gap-0.5 py-1 text-[11px] ${
              activePath.startsWith("/week")
                ? "text-[#09090B] font-semibold"
                : "text-[#71717A]"
            }`}
          >
            <CalendarRange className="w-4.5 h-4.5" strokeWidth={activePath.startsWith("/week") ? 2 : 1.5} />
            <span>Minggu</span>
          </Link>

          <Link
            to={`/schedule?date=${dateKey}`}
            className={`flex flex-col items-center gap-0.5 py-1 text-[11px] ${
              activePath.startsWith("/schedule")
                ? "text-[#09090B] font-semibold"
                : "text-[#71717A]"
            }`}
          >
            <List className="w-4.5 h-4.5" strokeWidth={activePath.startsWith("/schedule") ? 2 : 1.5} />
            <span>Agenda</span>
          </Link>

          <Link
            to="/tasks"
            className={`relative flex flex-col items-center gap-0.5 py-1 text-[11px] ${
              activePath.startsWith("/tasks")
                ? "text-[#09090B] font-semibold"
                : "text-[#71717A]"
            }`}
          >
            <CheckSquare className="w-4.5 h-4.5" strokeWidth={activePath.startsWith("/tasks") ? 2 : 1.5} />
            <span>Tugas</span>
          </Link>

          <Link
            to="/settings"
            className={`flex flex-col items-center gap-0.5 py-1 text-[11px] ${
              activePath.startsWith("/settings")
                ? "text-[#09090B] font-semibold"
                : "text-[#71717A]"
            }`}
          >
            <Settings className="w-4.5 h-4.5" strokeWidth={activePath.startsWith("/settings") ? 2 : 1.5} />
            <span>Atur</span>
          </Link>
        </nav>
      </div>

      <EventModal
        draft={modalDraft}
        calendars={calendars}
        defaultReminderMins={settings.defaultReminderMins}
        onClose={() => setModalDraft(null)}
      />

      <CommandBar
        open={commandOpen}
        defaultCalendarId={defaultCalendarId}
        defaultReminderMins={settings.defaultReminderMins}
        onClose={() => setCommandOpen(false)}
      />

      <LiveSyncAndReminders />
    </div>
  );
}
