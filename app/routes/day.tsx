import { useState } from "react";
import { useFetcher, useOutletContext } from "react-router";
import { env } from "cloudflare:workers";
import { Check, Plus } from "lucide-react";
import type { Route } from "./+types/day";
import { ensureOwnerBootstrap, getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";
import { loadSerializedEventsInRange } from "~/lib/server/events-query.server";
import {
  endOfDay,
  hydrateEvents,
  parseDateKey,
  startOfDay,
} from "~/lib/calendar-engine";
import { TimeGrid } from "~/components/time-grid";
import type { CalendarShellContext } from "./calendar-layout";

export function meta() {
  return [{ title: "Hari — Personal Calendar" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);
  await ensureOwnerBootstrap(prisma);

  const url = new URL(request.url);
  const anchor = parseDateKey(url.searchParams.get("date"));
  const events = await loadSerializedEventsInRange(
    prisma,
    startOfDay(anchor),
    endOfDay(anchor),
  );

  const tasks = await prisma.task.findMany({
    where: { isCompleted: false },
    orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
    take: 12,
  });

  return {
    events,
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      durationMins: t.durationMins,
      isCompleted: t.isCompleted,
    })),
  };
}

export default function DayView({ loaderData }: Route.ComponentProps) {
  const ctx = useOutletContext<CalendarShellContext>();
  const taskFetcher = useFetcher();
  const [quickTask, setQuickTask] = useState("");
  const events = hydrateEvents(loaderData.events);

  return (
    <div className="h-full grid grid-cols-1 lg:grid-cols-[1fr_320px] bg-white">
      <TimeGrid
        days={[ctx.anchorDate]}
        events={events}
        use24Hour={ctx.settings.use24Hour}
        onCreateRange={(start, end, isAllDay) =>
          ctx.openCreateModal(start, end, isAllDay)
        }
        onSelectEvent={(ev) => ctx.openEditModal(ev)}
      />

      {/* Quiet Right Column: Today's Tasks (Drag onto the calendar grid to time-block!) */}
      <aside className="hidden lg:flex flex-col border-l border-[#EAEAEF] px-7 py-7 bg-white overflow-y-auto">
        <div className="flex items-baseline justify-between mb-6">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[#09090B]">
            Tugas hari ini
          </h2>
          <span className="text-xs text-[#A1A1AA] tabular">
            {loaderData.tasks.length}
          </span>
        </div>

        <p className="text-xs text-[#A1A1AA] leading-relaxed mb-6">
          Seret tugas ke slot jam di sebelah kiri untuk menjadikannya blok waktu.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!quickTask.trim()) return;
            taskFetcher.submit(
              { intent: "create", title: quickTask.trim() },
              { method: "post", action: "/api/tasks" },
            );
            setQuickTask("");
          }}
          className="flex items-center gap-2 border-b border-[#E4E4E7] pb-2 mb-6 focus-within:border-[#09090B] transition-colors"
        >
          <Plus className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.5} />
          <input
            type="text"
            value={quickTask}
            onChange={(e) => setQuickTask(e.target.value)}
            placeholder="Tambah tugas cepat..."
            className="w-full text-sm text-[#09090B] placeholder:text-[#D4D4D8] focus:outline-none"
          />
        </form>

        <ul className="space-y-3 overflow-y-auto flex-1">
          {loaderData.tasks.length === 0 ? (
            <li className="text-xs text-[#A1A1AA] py-4">
              Semua tugas selesai. Nikmati ruang kosong Anda.
            </li>
          ) : (
            loaderData.tasks.map((task) => (
              <li
                key={task.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(
                    "application/json",
                    JSON.stringify({
                      taskId: task.id,
                      title: task.title,
                      durationMs: task.durationMins * 60_000,
                    }),
                  );
                }}
                className="group flex items-start gap-3 py-1.5 cursor-grab active:cursor-grabbing"
              >
                <button
                  type="button"
                  onClick={() =>
                    taskFetcher.submit(
                      { intent: "toggle", id: task.id, isCompleted: "true" },
                      { method: "post", action: "/api/tasks" },
                    )
                  }
                  className="mt-0.5 w-4 h-4 rounded-full border border-[#D4D4D8] hover:border-[#09090B] flex items-center justify-center shrink-0 transition-colors"
                  aria-label="Selesaikan tugas"
                >
                  <Check className="w-2.5 h-2.5 text-transparent group-hover:text-[#09090B]" />
                </button>
                <div className="min-w-0">
                  <div className="text-sm text-[#09090B] leading-snug">
                    {task.title}
                  </div>
                  <div className="text-[11px] text-[#A1A1AA] tabular mt-0.5">
                    {task.durationMins} menit
                  </div>
                </div>
              </li>
            ))
          )}
        </ul>
      </aside>
    </div>
  );
}
