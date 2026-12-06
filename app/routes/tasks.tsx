import { useState } from "react";
import { useFetcher } from "react-router";
import { env } from "cloudflare:workers";
import { Check, CalendarPlus, Trash2, Plus } from "lucide-react";
import type { Route } from "./+types/tasks";
import { ensureOwnerBootstrap, getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";

export function meta() {
  return [{ title: "Tugas — Personal Calendar" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);
  await ensureOwnerBootstrap(prisma);

  const tasks = await prisma.task.findMany({
    orderBy: [{ isCompleted: "asc" }, { dueAt: "asc" }, { createdAt: "desc" }],
  });

  return {
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      notes: t.notes,
      dueAt: t.dueAt ? t.dueAt.toISOString() : null,
      durationMins: t.durationMins,
      isCompleted: t.isCompleted,
    })),
  };
}

export default function TasksPage({ loaderData }: Route.ComponentProps) {
  const fetcher = useFetcher();
  const [title, setTitle] = useState("");
  const [durationMins, setDurationMins] = useState("30");

  const activeTasks = loaderData.tasks.filter((t) => !t.isCompleted);
  const doneTasks = loaderData.tasks.filter((t) => t.isCompleted);

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    fetcher.submit(
      { intent: "create", title: title.trim(), durationMins },
      { method: "post", action: "/api/tasks" },
    );
    setTitle("");
  }

  return (
    <div className="max-w-2xl mx-auto px-6 md:px-10 py-12 md:py-16 bg-white">
      <form
        onSubmit={handleCreate}
        className="flex items-center gap-4 border-b border-[#E4E4E7] pb-4 focus-within:border-[#09090B] transition-colors"
      >
        <Plus className="w-4 h-4 text-[#A1A1AA] shrink-0" strokeWidth={1.5} />
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tulis tugas baru lalu tekan Enter..."
          className="w-full font-display text-lg text-[#09090B] placeholder:text-[#D4D4D8] focus:outline-none"
        />
        <select
          value={durationMins}
          onChange={(e) => setDurationMins(e.target.value)}
          className="text-xs text-[#52525B] bg-white border border-[#E4E4E7] px-2.5 py-1.5 tabular focus:outline-none focus:border-[#09090B]"
          title="Estimasi durasi"
        >
          <option value="15">15 mnt</option>
          <option value="30">30 mnt</option>
          <option value="60">60 mnt</option>
          <option value="90">90 mnt</option>
        </select>
      </form>

      <section className="mt-10">
        {activeTasks.length === 0 ? (
          <p className="text-sm text-[#A1A1AA] py-8">
            Belum ada tugas aktif. Anda juga bisa menyeret tugas ke grid waktu di halaman{" "}
            <a href="/day" className="text-[#09090B] underline underline-offset-4">
              Hari
            </a>{" "}
            untuk *time-blocking*.
          </p>
        ) : (
          <ul className="divide-y divide-[#F1F1F4]">
            {activeTasks.map((task) => (
              <li
                key={task.id}
                className="py-4 flex items-center justify-between gap-4 group"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() =>
                      fetcher.submit(
                        { intent: "toggle", id: task.id, isCompleted: "true" },
                        { method: "post", action: "/api/tasks" },
                      )
                    }
                    className="mt-0.5 w-4 h-4 rounded-full border border-[#D4D4D8] hover:border-[#09090B] flex items-center justify-center shrink-0 transition-colors"
                    aria-label="Tandai selesai"
                  >
                    <Check className="w-2.5 h-2.5 text-transparent group-hover:text-[#09090B]" />
                  </button>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#09090B]">
                      {task.title}
                    </div>
                    <div className="text-xs text-[#A1A1AA] tabular mt-0.5">
                      {task.durationMins} menit
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 opacity-80 group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => {
                      const nextHour = new Date();
                      nextHour.setMinutes(0, 0, 0);
                      nextHour.setHours(nextHour.getHours() + 1);
                      fetcher.submit(
                        {
                          intent: "schedule_to_calendar",
                          id: task.id,
                          startAt: nextHour.toISOString(),
                        },
                        { method: "post", action: "/api/tasks" },
                      );
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-[#52525B] hover:text-[#09090B]"
                    title="Jadwalkan ke slot jam berikutnya di kalender"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span className="hidden sm:inline">Jadwalkan</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      fetcher.submit(
                        { intent: "delete", id: task.id },
                        { method: "post", action: "/api/tasks" },
                      )
                    }
                    className="text-[#A1A1AA] hover:text-[#E11D48] transition-colors"
                    aria-label="Hapus tugas"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {doneTasks.length > 0 && (
        <section className="mt-14 pt-8 border-t border-[#F1F1F4]">
          <h2 className="text-xs font-medium text-[#A1A1AA] mb-4">
            Selesai ({doneTasks.length})
          </h2>
          <ul className="space-y-3">
            {doneTasks.map((task) => (
              <li
                key={task.id}
                className="flex items-center justify-between gap-4 text-sm text-[#A1A1AA]"
              >
                <button
                  type="button"
                  onClick={() =>
                    fetcher.submit(
                      { intent: "toggle", id: task.id, isCompleted: "false" },
                      { method: "post", action: "/api/tasks" },
                    )
                  }
                  className="inline-flex items-center gap-3 text-left line-through hover:text-[#52525B]"
                >
                  <span className="w-4 h-4 rounded-full bg-[#09090B] text-white flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5" strokeWidth={2} />
                  </span>
                  {task.title}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    fetcher.submit(
                      { intent: "delete", id: task.id },
                      { method: "post", action: "/api/tasks" },
                    )
                  }
                  className="text-[#D4D4D8] hover:text-[#E11D48]"
                  aria-label="Hapus"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
