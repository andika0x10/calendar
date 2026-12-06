export interface ResendEmailPayload {
  apiKey?: string;
  from?: string;
  to?: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendResendEmail(
  payload: ResendEmailPayload,
): Promise<{ sent: boolean; id?: string; reason?: string }> {
  if (!payload.apiKey || !payload.to) {
    return {
      sent: false,
      reason: "RESEND_API_KEY or OWNER_EMAIL is not configured",
    };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${payload.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: payload.from || "Calendar <onboarding@resend.dev>",
      to: [payload.to],
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Resend API error", response.status, errorText);
    return { sent: false, reason: `Resend HTTP ${response.status}` };
  }

  const data = (await response.json()) as { id?: string };
  return { sent: true, id: data.id };
}

export function buildReminderEmail(params: {
  title: string;
  startLabel: string;
  minutesBefore: number;
}) {
  const lead =
    params.minutesBefore <= 0
      ? "Dimulai sekarang"
      : `Dimulai dalam ${params.minutesBefore} menit`;

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:40px 24px;background:#FFFFFF;color:#09090B;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
    <div style="max-width:520px;margin:0 auto;">
      <p style="margin:0 0 8px;font-size:13px;color:#E11D48;font-weight:600;">${escapeHtml(lead)}</p>
      <h1 style="margin:0 0 12px;font-size:28px;line-height:1.2;letter-spacing:-0.03em;font-weight:600;color:#09090B;">
        ${escapeHtml(params.title)}
      </h1>
      <p style="margin:0;font-size:15px;color:#52525B;font-variant-numeric:tabular-nums;">
        ${escapeHtml(params.startLabel)}
      </p>
      <hr style="border:none;border-top:1px solid #F1F1F4;margin:32px 0 16px;" />
      <p style="margin:0;font-size:12px;color:#A1A1AA;">Personal Calendar &middot; Pengingat otomatis</p>
    </div>
  </body>
</html>`;

  const text = `${lead}\n${params.title}\n${params.startLabel}`;

  return {
    subject: `Pengingat: ${params.title} (${lead})`,
    html,
    text,
  };
}

export function buildDailyDigestEmail(params: {
  dateLabel: string;
  events: Array<{ title: string; timeLabel: string }>;
  tasks: Array<{ title: string }>;
}) {
  const eventItems =
    params.events.length === 0
      ? `<p style="margin:0;color:#71717A;font-size:15px;">Tidak ada jadwal hari ini. Kanvas Anda sepenuhnya kosong.</p>`
      : params.events
          .map(
            (ev) => `
        <div style="padding:14px 0;border-bottom:1px solid #F1F1F4;">
          <div style="font-size:13px;color:#71717A;font-variant-numeric:tabular-nums;margin-bottom:4px;">${escapeHtml(ev.timeLabel)}</div>
          <div style="font-size:16px;font-weight:600;color:#09090B;">${escapeHtml(ev.title)}</div>
        </div>`,
          )
          .join("");

  const taskItems =
    params.tasks.length === 0
      ? ""
      : `<div style="margin-top:28px;">
          <p style="margin:0 0 10px;font-size:13px;font-weight:600;color:#52525B;">Tugas aktif (${params.tasks.length})</p>
          ${params.tasks
            .map(
              (t) =>
                `<p style="margin:6px 0;font-size:14px;color:#09090B;">&bull; ${escapeHtml(t.title)}</p>`,
            )
            .join("")}
        </div>`;

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:40px 24px;background:#FFFFFF;color:#09090B;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
    <div style="max-width:540px;margin:0 auto;">
      <p style="margin:0 0 6px;font-size:13px;color:#71717A;">Agenda Hari Ini</p>
      <h1 style="margin:0 0 28px;font-size:32px;line-height:1.15;letter-spacing:-0.03em;font-weight:600;color:#09090B;">
        ${escapeHtml(params.dateLabel)}
      </h1>
      ${eventItems}
      ${taskItems}
      <hr style="border:none;border-top:1px solid #F1F1F4;margin:32px 0 16px;" />
      <p style="margin:0;font-size:12px;color:#A1A1AA;">Personal Calendar &middot; Ringkasan pagi otomatis</p>
    </div>
  </body>
</html>`;

  const text = [
    `Agenda Hari Ini — ${params.dateLabel}`,
    "",
    params.events.length === 0
      ? "Tidak ada jadwal hari ini."
      : params.events.map((e) => `- ${e.timeLabel} | ${e.title}`).join("\n"),
    params.tasks.length > 0
      ? `\nTugas aktif:\n${params.tasks.map((t) => `* ${t.title}`).join("\n")}`
      : "",
  ].join("\n");

  return {
    subject: `Agenda ${params.dateLabel} (${params.events.length} jadwal)`,
    html,
    text,
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
