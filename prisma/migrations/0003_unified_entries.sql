-- Clean-slate overhaul: unified Entry model, email-only settings

DROP TABLE IF EXISTS "Reminder";
DROP TABLE IF EXISTS "EventException";
DROP TABLE IF EXISTS "Event";
DROP TABLE IF EXISTS "Calendar";
DROP TABLE IF EXISTS "Task";
DROP TABLE IF EXISTS "OwnerSettings";
DROP TABLE IF EXISTS "Entry";

CREATE TABLE "OwnerSettings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'owner',
    "email" TEXT NOT NULL DEFAULT '',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Jakarta',
    "defaultReminderMins" INTEGER,
    "dailyDigestEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Entry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "date" TEXT NOT NULL,
    "startMinutes" INTEGER,
    "durationMinutes" INTEGER,
    "isDone" BOOLEAN NOT NULL DEFAULT false,
    "recurrence" TEXT,
    "recurrenceEnd" TEXT,
    "completedDates" TEXT NOT NULL DEFAULT '[]',
    "remindMinutesBefore" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "Entry_date_idx" ON "Entry"("date");
CREATE INDEX "Entry_recurrence_idx" ON "Entry"("recurrence");
