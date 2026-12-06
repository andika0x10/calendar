import { data } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/api.test-email";
import { ensureOwnerBootstrap, getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";
import { buildReminderEmail, sendResendEmail } from "../../workers/resend";

export async function action({ request }: Route.ActionArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);
  const envMap = env as unknown as Record<string, string | undefined>;
  const { settings } = await ensureOwnerBootstrap(prisma, envMap);

  const to = settings.email || envMap.OWNER_EMAIL;
  const apiKey = envMap.RESEND_API_KEY;

  if (!apiKey) {
    return data({
      ok: false,
      message:
        "RESEND_API_KEY belum disetel. Tambahkan di file .dev.vars (lokal) atau via `wrangler secret put RESEND_API_KEY` (produksi).",
    });
  }

  if (!to) {
    return data({
      ok: false,
      message: "Isi alamat email penerima di kolom atas dan simpan terlebih dahulu.",
    });
  }

  const startLabel = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: settings.timezone,
  }).format(new Date());

  const email = buildReminderEmail({
    title: "Uji Coba Pengingat Kalender Pribadi",
    startLabel,
    minutesBefore: 10,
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
      message: `Gagal mengirim email: ${result.reason}`,
    });
  }

  return data({
    ok: true,
    message: `Email uji coba berhasil dikirim ke ${to} (ID: ${result.id}).`,
  });
}
