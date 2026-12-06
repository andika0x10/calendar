import { useState } from "react";
import { Form, useFetcher } from "react-router";
import { env } from "cloudflare:workers";
import { Download, Upload, Send, Bell, Trash2 } from "lucide-react";
import type { Route } from "./+types/settings";
import { ensureOwnerBootstrap, getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";
import { broadcastDomainChange } from "~/lib/server/sync.server";

export function meta() {
  return [{ title: "Pengaturan — Personal Calendar" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);
  const envMap = env as unknown as Record<string, string | undefined>;
  const { settings, calendars } = await ensureOwnerBootstrap(prisma, envMap);

  let pendingAlarmCount = 0;
  try {
    const stub = env.USER_CALENDAR_DO.getByName("owner");
    const pending = await stub.getPendingReminders();
    pendingAlarmCount = pending.length;
  } catch {
    pendingAlarmCount = 0;
  }

  return {
    settings,
    calendars,
    resendConfigured: Boolean(envMap.RESEND_API_KEY),
    pendingAlarmCount,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);
  const formData = await request.formData();

  await prisma.ownerSettings.upsert({
    where: { id: "owner" },
    create: {
      id: "owner",
      name: String(formData.get("name") || "Personal"),
      email: String(formData.get("email") || "").trim(),
      timezone: String(formData.get("timezone") || "Asia/Jakarta"),
      weekStartsOn: Number(formData.get("weekStartsOn") ?? 1),
      use24Hour: formData.get("use24Hour") === "true",
      defaultReminderMins: Number(formData.get("defaultReminderMins") ?? 10),
      dailyDigestEnabled: formData.get("dailyDigestEnabled") === "true",
    },
    update: {
      name: String(formData.get("name") || "Personal"),
      email: String(formData.get("email") || "").trim(),
      timezone: String(formData.get("timezone") || "Asia/Jakarta"),
      weekStartsOn: Number(formData.get("weekStartsOn") ?? 1),
      use24Hour: formData.get("use24Hour") === "true",
      defaultReminderMins: Number(formData.get("defaultReminderMins") ?? 10),
      dailyDigestEnabled: formData.get("dailyDigestEnabled") === "true",
    },
  });

  await broadcastDomainChange(env, "SETTINGS_UPDATED");
  return { saved: true };
}

export default function SettingsPage({
  loaderData,
  actionData,
}: Route.ComponentProps) {
  const { settings, calendars, resendConfigured, pendingAlarmCount } = loaderData;
  const emailFetcher = useFetcher();
  const icsFetcher = useFetcher();
  const calFetcher = useFetcher();
  const [notifStatus, setNotifStatus] = useState<string>("");

  function requestBrowserNotification() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifStatus("Browser ini tidak mendukung Web Notification.");
      return;
    }
    Notification.requestPermission().then((perm) => {
      setNotifStatus(
        perm === "granted"
          ? "Notifikasi browser aktif."
          : "Izin notifikasi ditolak.",
      );
    });
  }

  return (
    <div className="max-w-2xl mx-auto px-6 md:px-10 py-12 md:py-16 bg-white space-y-16">
      {/* General & Email Preferences */}
      <section>
        <h2 className="font-display text-xl font-semibold tracking-tight text-[#09090B]">
          Preferensi & Pengingat Email
        </h2>
        <p className="text-xs text-[#71717A] mt-1">
          Pengingat presisi dijalankan oleh Cloudflare Durable Objects Alarm & dikirim via Resend Free Tier.
        </p>

        <Form method="post" className="mt-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs text-[#71717A] mb-2">
                Nama pemilik
              </label>
              <input
                type="text"
                name="name"
                defaultValue={settings.name}
                className="w-full py-2 text-sm border-b border-[#E4E4E7] focus:outline-none focus:border-[#09090B]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#71717A] mb-2">
                Email penerima pengingat (Resend)
              </label>
              <input
                type="email"
                name="email"
                defaultValue={settings.email}
                placeholder="anda@gmail.com"
                className="w-full py-2 text-sm border-b border-[#E4E4E7] focus:outline-none focus:border-[#09090B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <label className="block text-xs text-[#71717A] mb-2">
                Zona waktu
              </label>
              <select
                name="timezone"
                defaultValue={settings.timezone}
                className="w-full py-2 text-sm border-b border-[#E4E4E7] bg-white focus:outline-none focus:border-[#09090B]"
              >
                <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
                <option value="Asia/Makassar">Asia/Makassar (WITA)</option>
                <option value="Asia/Jayapura">Asia/Jayapura (WIT)</option>
                <option value="Asia/Singapore">Asia/Singapore</option>
                <option value="UTC">UTC</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#71717A] mb-2">
                Awal minggu
              </label>
              <select
                name="weekStartsOn"
                defaultValue={String(settings.weekStartsOn)}
                className="w-full py-2 text-sm border-b border-[#E4E4E7] bg-white focus:outline-none focus:border-[#09090B]"
              >
                <option value="1">Senin</option>
                <option value="0">Minggu</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#71717A] mb-2">
                Format waktu
              </label>
              <select
                name="use24Hour"
                defaultValue={String(settings.use24Hour)}
                className="w-full py-2 text-sm border-b border-[#E4E4E7] bg-white focus:outline-none focus:border-[#09090B]"
              >
                <option value="true">24 jam (14:00)</option>
                <option value="false">12 jam (2:00 PM)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs text-[#71717A] mb-2">
                Pengingat bawaan
              </label>
              <select
                name="defaultReminderMins"
                defaultValue={String(settings.defaultReminderMins)}
                className="w-full py-2 text-sm border-b border-[#E4E4E7] bg-white focus:outline-none focus:border-[#09090B]"
              >
                <option value="5">5 menit sebelum</option>
                <option value="10">10 menit sebelum</option>
                <option value="30">30 menit sebelum</option>
                <option value="60">1 jam sebelum</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#71717A] mb-2">
                Ringkasan pagi (Cron 05:00 WIB)
              </label>
              <select
                name="dailyDigestEnabled"
                defaultValue={String(settings.dailyDigestEnabled)}
                className="w-full py-2 text-sm border-b border-[#E4E4E7] bg-white focus:outline-none focus:border-[#09090B]"
              >
                <option value="true">Aktif</option>
                <option value="false">Nonaktif</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-4 pt-2">
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium bg-[#09090B] text-white hover:bg-[#27272A] transition-colors"
            >
              Simpan preferensi
            </button>
            {actionData?.saved && (
              <span className="text-xs text-[#047857]">Tersimpan.</span>
            )}
          </div>
        </Form>
      </section>

      {/* Live Infrastructure Status: Durable Objects + Resend */}
      <section className="pt-10 border-t border-[#F1F1F4]">
        <h2 className="font-display text-xl font-semibold tracking-tight text-[#09090B]">
          Notifikasi & Status Edge
        </h2>

        <div className="mt-6 space-y-4 text-sm text-[#52525B]">
          <div className="flex items-center justify-between py-2 border-b border-[#F1F1F4]">
            <span>Antrean Alarm Durable Object</span>
            <span className="tabular font-medium text-[#09090B]">
              {pendingAlarmCount} terjadwal
            </span>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[#F1F1F4]">
            <span>Resend Free Tier API</span>
            <span className={resendConfigured ? "text-[#047857] font-medium" : "text-[#A1A1AA]"}>
              {resendConfigured ? "Terhubung" : "Belum disetel (RESEND_API_KEY)"}
            </span>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={requestBrowserNotification}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-[#E4E4E7] text-[#09090B] hover:border-[#09090B] transition-colors"
          >
            <Bell className="w-3.5 h-3.5" strokeWidth={1.5} />
            Aktifkan notifikasi browser
          </button>

          <emailFetcher.Form method="post" action="/api/test-email">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-[#E4E4E7] text-[#09090B] hover:border-[#09090B] transition-colors"
            >
              <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
              {emailFetcher.state !== "idle"
                ? "Mengirim..."
                : "Kirim email uji coba"}
            </button>
          </emailFetcher.Form>
        </div>

        {notifStatus && (
          <p className="text-xs text-[#52525B] mt-3">{notifStatus}</p>
        )}
        {emailFetcher.data && (
          <p className="text-xs mt-3 text-[#52525B]">
            {(emailFetcher.data as { message?: string }).message}
          </p>
        )}
      </section>

      {/* Sub-Calendars Management */}
      <section className="pt-10 border-t border-[#F1F1F4]">
        <h2 className="font-display text-xl font-semibold tracking-tight text-[#09090B]">
          Daftar Kalender
        </h2>
        <ul className="mt-6 divide-y divide-[#F1F1F4]">
          {calendars.map((cal) => (
            <li
              key={cal.id}
              className="py-3 flex items-center justify-between text-sm"
            >
              <div className="flex items-center gap-3">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: cal.color }}
                />
                <span className="font-medium text-[#09090B]">{cal.name}</span>
                {cal.isDefault && (
                  <span className="text-[11px] text-[#A1A1AA]">Utama</span>
                )}
              </div>
              {!cal.isDefault && (
                <button
                  type="button"
                  onClick={() =>
                    calFetcher.submit(
                      { intent: "delete", id: cal.id },
                      { method: "post", action: "/api/calendars" },
                    )
                  }
                  className="text-[#A1A1AA] hover:text-[#E11D48]"
                  aria-label="Hapus kalender"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* Import / Export .ics (Google Calendar compatibility) */}
      <section className="pt-10 border-t border-[#F1F1F4]">
        <h2 className="font-display text-xl font-semibold tracking-tight text-[#09090B]">
          Portabilitas Data (.ics)
        </h2>
        <p className="text-xs text-[#71717A] mt-1">
          Ekspor jadwal Anda atau impor file `.ics` langsung dari Google Calendar / Apple Calendar.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <a
            href="/api/ics/export"
            download="personal-calendar.ics"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-[#E4E4E7] text-[#09090B] hover:border-[#09090B] transition-colors"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
            Unduh .ics
          </a>

          <icsFetcher.Form
            method="post"
            action="/api/ics/import"
            encType="multipart/form-data"
            className="inline-flex items-center gap-3"
          >
            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-[#E4E4E7] text-[#09090B] hover:border-[#09090B] cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Impor file .ics</span>
              <input
                type="file"
                name="file"
                accept=".ics,text/calendar"
                className="hidden"
                onChange={(e) => {
                  if (e.currentTarget.files?.length) {
                    icsFetcher.submit(e.currentTarget.form!);
                  }
                }}
              />
            </label>
          </icsFetcher.Form>
        </div>

        {icsFetcher.data && (
          <p className="text-xs text-[#047857] mt-3">
            {(icsFetcher.data as { message?: string }).message}
          </p>
        )}
      </section>
    </div>
  );
}
