import { Form, data, useFetcher } from "react-router";
import { env } from "cloudflare:workers";
import { LogOut, Mail } from "lucide-react";
import type { Route } from "./+types/settings";
import { getPrisma } from "~/lib/server/db.server";
import { requireUser } from "~/lib/server/auth.server";

export function meta() {
  return [{ title: "Settings — Calendar" }];
}

const TIMEZONES = [
  "Asia/Jakarta",
  "Asia/Singapore",
  "Asia/Makassar",
  "Asia/Jayapura",
  "Asia/Tokyo",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
];

const DEFAULT_REMINDER_OPTIONS = [
  { label: "Off by default", value: "none" },
  { label: "At start time", value: "0" },
  { label: "15 minutes before", value: "15" },
  { label: "1 hour before", value: "60" },
  { label: "1 day before", value: "1440" },
];

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  const user = await requireUser(request, prisma);
  const envMap = env as unknown as Record<string, string | undefined>;

  return {
    user,
    resendConfigured: Boolean(envMap.RESEND_API_KEY),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const prisma = getPrisma(env.DB);
  const user = await requireUser(request, prisma);
  const formData = await request.formData();

  const fullName = String(formData.get("fullName") || "").trim();
  const username = String(formData.get("username") || "").trim().toLowerCase();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const timezone = String(formData.get("timezone") || "Asia/Jakarta").trim();
  const reminderRaw = String(formData.get("defaultReminderMins") || "none").trim();
  const defaultReminderMins =
    reminderRaw === "none" || reminderRaw === ""
      ? null
      : Number.isFinite(Number(reminderRaw))
        ? Math.round(Number(reminderRaw))
        : 15;
  const dailyDigestEnabled = formData.get("dailyDigestEnabled") === "on";

  if (!fullName || !username || !email) {
    return data({ saved: false, error: "Full name, username, and email are required." }, { status: 400 });
  }

  if (!/^[a-z0-9_.-]{3,30}$/.test(username)) {
    return data(
      { saved: false, error: "Username must be 3–30 characters (letters, numbers, _, ., -)." },
      { status: 400 },
    );
  }

  const conflict = await prisma.user.findFirst({
    where: {
      id: { not: user.id },
      OR: [{ username }, { email }],
    },
  });

  if (conflict) {
    const field = conflict.username === username ? "Username" : "Email";
    return data({ saved: false, error: `${field} is already taken.` }, { status: 409 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      fullName,
      username,
      email,
      timezone,
      defaultReminderMins,
      dailyDigestEnabled,
    },
  });

  return data({ saved: true, error: null });
}

export default function SettingsPage({
  loaderData,
  actionData,
}: Route.ComponentProps) {
  const { user, resendConfigured } = loaderData;
  const testEmailFetcher = useFetcher<{ ok: boolean; message: string }>();

  return (
    <div className="max-w-2xl">
      <div className="relative border border-[#E6E6E6] bg-white p-7 sm:p-10">
        <span className="figma-handle -top-[3.5px] -left-[3.5px]" />
        <span className="figma-handle -top-[3.5px] -right-[3.5px]" />
        <span className="figma-handle -bottom-[3.5px] -left-[3.5px]" />
        <span className="figma-handle -bottom-[3.5px] -right-[3.5px]" />

        <Form method="post" className="space-y-8">
          {/* Account Section */}
          <section className="space-y-4">
            <h2 className="text-lg font-semibold tracking-[-0.02em] text-black">
              Account
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="fullName"
                  className="block font-mono text-[11px] text-[#666666]"
                >
                  Full name
                </label>
                <input
                  id="fullName"
                  name="fullName"
                  type="text"
                  required
                  defaultValue={user.fullName}
                  className="w-full py-2.5 px-3.5 text-sm text-black border border-[#E6E6E6] focus:border-black focus:outline-none transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="username"
                  className="block font-mono text-[11px] text-[#666666]"
                >
                  Username
                </label>
                <input
                  id="username"
                  name="username"
                  type="text"
                  required
                  defaultValue={user.username}
                  className="w-full py-2.5 px-3.5 text-sm text-black border border-[#E6E6E6] focus:border-black focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block font-mono text-[11px] text-[#666666]"
              >
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                defaultValue={user.email}
                className="w-full py-2.5 px-3.5 text-sm text-black border border-[#E6E6E6] focus:border-black focus:outline-none transition-colors"
              />
            </div>
          </section>

          {/* Email Notifications Section */}
          <section className="pt-6 border-t border-[#E6E6E6] space-y-4">
            <div>
              <h2 className="text-lg font-semibold tracking-[-0.02em] text-black">
                Email notifications
              </h2>
              <p className="mt-1 text-sm font-light text-[#666666]">
                Reminders and daily overviews are delivered strictly by email.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="defaultReminderMins"
                  className="block font-mono text-[11px] text-[#666666]"
                >
                  Default email reminder
                </label>
                <select
                  id="defaultReminderMins"
                  name="defaultReminderMins"
                  defaultValue={
                    user.defaultReminderMins === null
                      ? "none"
                      : String(user.defaultReminderMins)
                  }
                  className="w-full py-2.5 px-3.5 text-sm text-black bg-white border border-[#E6E6E6] focus:border-black focus:outline-none transition-colors"
                >
                  {DEFAULT_REMINDER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="timezone"
                  className="block font-mono text-[11px] text-[#666666]"
                >
                  Timezone
                </label>
                <select
                  id="timezone"
                  name="timezone"
                  defaultValue={user.timezone}
                  className="w-full py-2.5 px-3.5 text-sm text-black bg-white border border-[#E6E6E6] focus:border-black focus:outline-none transition-colors"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-start gap-3 pt-2 cursor-pointer">
              <input
                type="checkbox"
                name="dailyDigestEnabled"
                defaultChecked={user.dailyDigestEnabled}
                className="mt-1 w-4 h-4 accent-black"
              />
              <span>
                <span className="block text-sm font-medium text-black">
                  Send morning overview email
                </span>
                <span className="block text-xs font-light text-[#666666] mt-0.5">
                  Receive a daily summary of today&apos;s entries at 05:00 WIB.
                </span>
              </span>
            </label>
          </section>

          {actionData?.error && (
            <p className="text-xs text-[#F24E1E]">{actionData.error}</p>
          )}

          {/* Actions */}
          <div className="pt-6 border-t border-[#E6E6E6] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="px-6 py-2.5 rounded-full text-xs font-medium bg-black text-white hover:bg-[#222222] transition-colors cursor-pointer"
              >
                Save changes
              </button>

              {actionData?.saved && (
                <span className="font-mono text-xs text-[#666666]">Saved</span>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                testEmailFetcher.submit(
                  {},
                  { method: "post", action: "/api/test-email" },
                )
              }
              disabled={testEmailFetcher.state !== "idle"}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium border border-[#E6E6E6] text-black hover:border-black transition-colors cursor-pointer disabled:opacity-40"
            >
              <Mail className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>
                {testEmailFetcher.state !== "idle"
                  ? "Sending..."
                  : "Send test email"}
              </span>
            </button>
          </div>
        </Form>

        {testEmailFetcher.data && (
          <p
            className={`mt-5 text-xs font-mono ${
              testEmailFetcher.data.ok ? "text-black" : "text-[#F24E1E]"
            }`}
          >
            {testEmailFetcher.data.message}
          </p>
        )}

        {!resendConfigured && (
          <p className="mt-5 text-xs font-light text-[#666666]">
            Resend status: <span className="font-mono text-black">RESEND_API_KEY</span>{" "}
            not detected in environment yet.
          </p>
        )}
      </div>

      {/* Sign Out */}
      <form method="post" action="/logout" className="mt-6">
        <button
          type="submit"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-medium border border-[#E6E6E6] text-[#666666] hover:border-[#F24E1E] hover:text-[#F24E1E] transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Sign out</span>
        </button>
      </form>
    </div>
  );
}
