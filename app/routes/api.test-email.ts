import { data } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/api.test-email";
import { getPrisma } from "~/lib/server/db.server";
import { requireUser } from "~/lib/server/auth.server";
import { buildReminderEmail, sendResendEmail } from "../../workers/resend";

export async function action({ request }: Route.ActionArgs) {
  const prisma = getPrisma(env.DB);
  const user = await requireUser(request, prisma);
  const envMap = env as unknown as Record<string, string | undefined>;

  const to = user.email;
  const apiKey = envMap.RESEND_API_KEY;

  if (!apiKey) {
    return data({
      ok: false,
      message:
        "RESEND_API_KEY is not configured. Add it to .dev.vars locally or run `wrangler secret put RESEND_API_KEY` for production.",
    });
  }

  if (!to) {
    return data({
      ok: false,
      message: "Enter an email address and save settings first.",
    });
  }

  const dateLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: user.timezone,
  }).format(new Date());

  const email = buildReminderEmail({
    title: "Test email reminder",
    dateLabel,
    minutesBefore: 15,
  });

  const result = await sendResendEmail({
    apiKey,
    from: envMap.RESEND_FROM_EMAIL,
    to,
    ...email,
  });

  if (!result.sent) {
    return data({
      ok: false,
      message: `Could not send email: ${result.reason}`,
    });
  }

  return data({
    ok: true,
    message: `Test email sent to ${to} (ID: ${result.id}).`,
  });
}
