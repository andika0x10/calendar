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
      reason: "RESEND_API_KEY or destination email is not configured.",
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
  dateLabel: string;
  minutesBefore: number;
}) {
  const lead =
    params.minutesBefore <= 0
      ? "Starting now"
      : params.minutesBefore >= 1440
        ? `In ${Math.round(params.minutesBefore / 1440)} day`
        : params.minutesBefore >= 60 && params.minutesBefore % 60 === 0
          ? `In ${params.minutesBefore / 60} hour${params.minutesBefore === 60 ? "" : "s"}`
          : `In ${params.minutesBefore} minutes`;

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:48px 24px;background:#FFFFFF;color:#000000;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
    <div style="max-width:520px;margin:0 auto;border:1px solid #E6E6E6;padding:36px;">
      <p style="margin:0 0 12px;font-size:12px;color:#F24E1E;font-weight:600;letter-spacing:0.01em;">${escapeHtml(lead)}</p>
      <h1 style="margin:0 0 12px;font-size:30px;line-height:1.1;letter-spacing:-0.03em;font-weight:600;color:#000000;">
        ${escapeHtml(params.title)}
      </h1>
      <p style="margin:0;font-size:14px;color:#666666;font-variant-numeric:tabular-nums;">
        ${escapeHtml(params.dateLabel)}
      </p>
      <hr style="border:none;border-top:1px solid #E6E6E6;margin:32px 0 16px;" />
      <p style="margin:0;font-size:12px;color:#888888;">Personal Calendar &mdash; Email reminder</p>
    </div>
  </body>
</html>`;

  const text = `${lead}\n${params.title}\n${params.dateLabel}`;

  return {
    subject: `Reminder: ${params.title} (${lead})`,
    html,
    text,
  };
}

export function buildDailyDigestEmail(params: {
  dateLabel: string;
  entries: Array<{ title: string; timeLabel: string; isDone: boolean }>;
}) {
  const rows =
    params.entries.length === 0
      ? `<p style="margin:0;color:#666666;font-size:15px;font-weight:400;">Your canvas is completely open today.</p>`
      : params.entries
          .map(
            (entry) => `
        <div style="padding:14px 0;border-bottom:1px solid #E6E6E6;">
          <div style="font-size:12px;color:#666666;font-variant-numeric:tabular-nums;margin-bottom:4px;">${escapeHtml(entry.timeLabel)}</div>
          <div style="font-size:16px;font-weight:500;color:${entry.isDone ? "#999999" : "#000000"};${entry.isDone ? "text-decoration:line-through;" : ""}">${escapeHtml(entry.title)}</div>
        </div>`,
          )
          .join("");

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:48px 24px;background:#FFFFFF;color:#000000;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
    <div style="max-width:540px;margin:0 auto;border:1px solid #E6E6E6;padding:36px;">
      <p style="margin:0 0 8px;font-size:12px;color:#666666;">Daily overview</p>
      <h1 style="margin:0 0 28px;font-size:32px;line-height:1.1;letter-spacing:-0.03em;font-weight:600;color:#000000;">
        ${escapeHtml(params.dateLabel)}
      </h1>
      ${rows}
      <hr style="border:none;border-top:1px solid #E6E6E6;margin:32px 0 16px;" />
      <p style="margin:0;font-size:12px;color:#888888;">Personal Calendar &mdash; Morning digest</p>
    </div>
  </body>
</html>`;

  const text = [
    `Daily overview — ${params.dateLabel}`,
    "",
    params.entries.length === 0
      ? "Your canvas is completely open today."
      : params.entries.map((e) => `- ${e.timeLabel} | ${e.title}`).join("\n"),
  ].join("\n");

  return {
    subject: `${params.dateLabel} (${params.entries.length} ${params.entries.length === 1 ? "entry" : "entries"})`,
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
