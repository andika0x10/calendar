import { DurableObject } from "cloudflare:workers";
import { buildReminderEmail, sendResendEmail } from "./resend";

export interface ScheduledReminderInput {
  id: string;
  eventId: string;
  title: string;
  startAtIso: string;
  fireAtMs: number;
  minutesBefore: number;
  channel: string;
  ownerEmail?: string | null;
  timezone?: string;
}

interface StoredReminderRow {
  id: string;
  event_id: string;
  title: string;
  start_at_iso: string;
  fire_at_ms: number;
  minutes_before: number;
  channel: string;
  owner_email: string | null;
  timezone: string;
  [key: string]: SqlStorageValue;
}

export class UserCalendarDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS scheduled_reminders (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          title TEXT NOT NULL,
          start_at_iso TEXT NOT NULL,
          fire_at_ms INTEGER NOT NULL,
          minutes_before INTEGER NOT NULL DEFAULT 10,
          channel TEXT NOT NULL DEFAULT 'both',
          owner_email TEXT,
          timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta'
        );
        CREATE INDEX IF NOT EXISTS idx_scheduled_reminders_fire
          ON scheduled_reminders(fire_at_ms);
        CREATE INDEX IF NOT EXISTS idx_scheduled_reminders_event
          ON scheduled_reminders(event_id);
      `);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get("Upgrade");
    if (upgradeHeader?.toLowerCase() === "websocket") {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response("UserCalendarDO active", { status: 200 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    try {
      const text =
        typeof message === "string"
          ? message
          : new TextDecoder().decode(message);
      const data = JSON.parse(text) as {
        type?: string;
        reminder?: ScheduledReminderInput;
        snoozeMinutes?: number;
      };

      if (data.type === "PING") {
        ws.send(JSON.stringify({ type: "PONG", ts: Date.now() }));
        return;
      }

      if (data.type === "SNOOZE" && data.reminder) {
        const mins = Math.max(1, Math.min(120, data.snoozeMinutes ?? 10));
        await this.scheduleReminders([
          {
            ...data.reminder,
            id: `${data.reminder.eventId}:snooze:${Date.now()}`,
            fireAtMs: Date.now() + mins * 60_000,
            minutesBefore: mins,
          },
        ]);
        ws.send(
          JSON.stringify({
            type: "SNOOZE_CONFIRMED",
            title: data.reminder.title,
            snoozeMinutes: mins,
          }),
        );
      }
    } catch (err) {
      console.error("DO webSocketMessage error:", err);
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      // already closed
    }
  }

  async scheduleReminders(reminders: ScheduledReminderInput[]): Promise<number> {
    const now = Date.now();
    for (const r of reminders) {
      if (r.fireAtMs < now - 60_000) continue;
      this.ctx.storage.sql.exec(
        `INSERT INTO scheduled_reminders
          (id, event_id, title, start_at_iso, fire_at_ms, minutes_before, channel, owner_email, timezone)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          start_at_iso = excluded.start_at_iso,
          fire_at_ms = excluded.fire_at_ms,
          minutes_before = excluded.minutes_before,
          channel = excluded.channel,
          owner_email = excluded.owner_email,
          timezone = excluded.timezone`,
        r.id,
        r.eventId,
        r.title,
        r.startAtIso,
        Math.round(r.fireAtMs),
        r.minutesBefore,
        r.channel,
        r.ownerEmail ?? null,
        r.timezone ?? "Asia/Jakarta",
      );
    }

    await this.syncNextAlarm();
    return this.getPendingCount();
  }

  async removeEventReminders(eventId: string): Promise<void> {
    this.ctx.storage.sql.exec(
      "DELETE FROM scheduled_reminders WHERE event_id = ?",
      eventId,
    );
    await this.syncNextAlarm();
  }

  async broadcastChange(payload: {
    type: "CALENDAR_UPDATED" | "TASKS_UPDATED" | "SETTINGS_UPDATED";
    entityId?: string;
  }): Promise<void> {
    const msg = JSON.stringify({ ...payload, ts: Date.now() });
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(msg);
      } catch {
        // ignore stale socket
      }
    }
  }

  async getPendingReminders(): Promise<ScheduledReminderInput[]> {
    const rows = this.ctx.storage.sql
      .exec<StoredReminderRow>(
        "SELECT * FROM scheduled_reminders ORDER BY fire_at_ms ASC LIMIT 25",
      )
      .toArray();

    return rows.map((r) => ({
      id: r.id,
      eventId: r.event_id,
      title: r.title,
      startAtIso: r.start_at_iso,
      fireAtMs: Number(r.fire_at_ms),
      minutesBefore: Number(r.minutes_before),
      channel: r.channel,
      ownerEmail: r.owner_email,
      timezone: r.timezone,
    }));
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    const dueRows = this.ctx.storage.sql
      .exec<StoredReminderRow>(
        "SELECT * FROM scheduled_reminders WHERE fire_at_ms <= ? ORDER BY fire_at_ms ASC",
        now + 5_000,
      )
      .toArray();

    for (const row of dueRows) {
      const startDate = new Date(row.start_at_iso);
      const startLabel = new Intl.DateTimeFormat("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: row.timezone || "Asia/Jakarta",
      }).format(startDate);

      // 1. Broadcast to all connected browser tabs (in-app toast + browser notification)
      const wsMessage = JSON.stringify({
        type: "REMINDER_DUE",
        reminder: {
          id: row.id,
          eventId: row.event_id,
          title: row.title,
          startAtIso: row.start_at_iso,
          startLabel,
          fireAtMs: Number(row.fire_at_ms),
          minutesBefore: Number(row.minutes_before),
        },
      });

      for (const ws of this.ctx.getWebSockets()) {
        try {
          ws.send(wsMessage);
        } catch {
          // ignore stale socket
        }
      }

      // 2. Send Email via Resend Free Tier if configured
      if (row.channel === "email" || row.channel === "both") {
        const toEmail = row.owner_email || (this.env as unknown as Record<string, string | undefined>).OWNER_EMAIL;
        const apiKey = (this.env as unknown as Record<string, string | undefined>).RESEND_API_KEY;
        const fromEmail = (this.env as unknown as Record<string, string | undefined>).RESEND_FROM_EMAIL;

        if (apiKey && toEmail) {
          const email = buildReminderEmail({
            title: row.title,
            startLabel,
            minutesBefore: Number(row.minutes_before),
          });
          await sendResendEmail({
            apiKey,
            from: fromEmail,
            to: toEmail,
            ...email,
          });
        }
      }

      // 3. Remove fired reminder
      this.ctx.storage.sql.exec(
        "DELETE FROM scheduled_reminders WHERE id = ?",
        row.id,
      );
    }

    await this.syncNextAlarm();
  }

  private getPendingCount(): number {
    const row = this.ctx.storage.sql
      .exec<{ count: number }>("SELECT COUNT(*) as count FROM scheduled_reminders")
      .one();
    return Number(row.count);
  }

  private async syncNextAlarm(): Promise<void> {
    const rows = this.ctx.storage.sql
      .exec<{ fire_at_ms: number }>(
        "SELECT fire_at_ms FROM scheduled_reminders ORDER BY fire_at_ms ASC LIMIT 1",
      )
      .toArray();

    if (rows.length === 0) {
      await this.ctx.storage.deleteAlarm();
      return;
    }

    const nextTime = Math.max(Date.now() + 1_000, Number(rows[0].fire_at_ms));
    await this.ctx.storage.setAlarm(nextTime);
  }
}
