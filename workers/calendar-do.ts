import { DurableObject } from "cloudflare:workers";
import { buildReminderEmail, sendResendEmail } from "./resend";

export interface ScheduledEmailReminder {
  id: string;
  entryId: string;
  title: string;
  dateLabel: string;
  fireAtMs: number;
  minutesBefore: number;
  ownerEmail: string;
  timezone: string;
}

interface StoredReminderRow {
  id: string;
  entry_id: string;
  title: string;
  date_label: string;
  fire_at_ms: number;
  minutes_before: number;
  owner_email: string;
  timezone: string;
  [key: string]: SqlStorageValue;
}

/**
 * Pure server-side exact-minute Email Reminder Scheduler.
 * No WebSockets, no browser push, no in-app toasts.
 */
export class UserCalendarDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS email_reminders (
          id TEXT PRIMARY KEY,
          entry_id TEXT NOT NULL,
          title TEXT NOT NULL,
          date_label TEXT NOT NULL,
          fire_at_ms INTEGER NOT NULL,
          minutes_before INTEGER NOT NULL DEFAULT 15,
          owner_email TEXT NOT NULL,
          timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta'
        );
        CREATE INDEX IF NOT EXISTS idx_email_reminders_fire
          ON email_reminders(fire_at_ms);
        CREATE INDEX IF NOT EXISTS idx_email_reminders_entry
          ON email_reminders(entry_id);
      `);
    });
  }

  async scheduleEmailReminders(reminders: ScheduledEmailReminder[]): Promise<void> {
    const now = Date.now();
    for (const r of reminders) {
      if (r.fireAtMs < now - 60_000) continue;
      this.ctx.storage.sql.exec(
        `INSERT INTO email_reminders
          (id, entry_id, title, date_label, fire_at_ms, minutes_before, owner_email, timezone)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          date_label = excluded.date_label,
          fire_at_ms = excluded.fire_at_ms,
          minutes_before = excluded.minutes_before,
          owner_email = excluded.owner_email,
          timezone = excluded.timezone`,
        r.id,
        r.entryId,
        r.title,
        r.dateLabel,
        Math.round(r.fireAtMs),
        r.minutesBefore,
        r.ownerEmail,
        r.timezone,
      );
    }

    await this.syncNextAlarm();
  }

  async removeEntryReminders(entryId: string): Promise<void> {
    this.ctx.storage.sql.exec(
      "DELETE FROM email_reminders WHERE entry_id = ?",
      entryId,
    );
    await this.syncNextAlarm();
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    const dueRows = this.ctx.storage.sql
      .exec<StoredReminderRow>(
        "SELECT * FROM email_reminders WHERE fire_at_ms <= ? ORDER BY fire_at_ms ASC",
        now + 5_000,
      )
      .toArray();

    const envMap = this.env as unknown as Record<string, string | undefined>;
    const apiKey = envMap.RESEND_API_KEY;
    const fromEmail = envMap.RESEND_FROM_EMAIL;

    for (const row of dueRows) {
      const toEmail = row.owner_email || envMap.OWNER_EMAIL;
      if (apiKey && toEmail) {
        const email = buildReminderEmail({
          title: row.title,
          dateLabel: row.date_label,
          minutesBefore: Number(row.minutes_before),
        });
        await sendResendEmail({
          apiKey,
          from: fromEmail,
          to: toEmail,
          ...email,
        });
      }

      this.ctx.storage.sql.exec(
        "DELETE FROM email_reminders WHERE id = ?",
        row.id,
      );
    }

    await this.syncNextAlarm();
  }

  private async syncNextAlarm(): Promise<void> {
    const rows = this.ctx.storage.sql
      .exec<{ fire_at_ms: number }>(
        "SELECT fire_at_ms FROM email_reminders ORDER BY fire_at_ms ASC LIMIT 1",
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
