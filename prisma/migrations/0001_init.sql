-- CreateTable
CREATE TABLE IF NOT EXISTS "OwnerSettings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'owner',
    "name" TEXT NOT NULL DEFAULT 'Personal',
    "email" TEXT NOT NULL DEFAULT '',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Jakarta',
    "weekStartsOn" INTEGER NOT NULL DEFAULT 1,
    "use24Hour" BOOLEAN NOT NULL DEFAULT true,
    "defaultReminderMins" INTEGER NOT NULL DEFAULT 10,
    "dailyDigestEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Calendar" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#09090B',
    "isVisible" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Event" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "calendarId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "meetingUrl" TEXT,
    "startAt" DATETIME NOT NULL,
    "endAt" DATETIME NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Jakarta',
    "isAllDay" BOOLEAN NOT NULL DEFAULT false,
    "rrule" TEXT,
    "recurrenceEnd" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Event_calendarId_fkey" FOREIGN KEY ("calendarId") REFERENCES "Calendar" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "EventException" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "originalStartAt" DATETIME NOT NULL,
    "isCancelled" BOOLEAN NOT NULL DEFAULT false,
    "overrideTitle" TEXT,
    "overrideStartAt" DATETIME,
    "overrideEndAt" DATETIME,
    CONSTRAINT "EventException_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Reminder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "minutesBefore" INTEGER NOT NULL DEFAULT 10,
    "channel" TEXT NOT NULL DEFAULT 'both',
    "lastFiredAt" DATETIME,
    CONSTRAINT "Reminder_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Task" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "dueAt" DATETIME,
    "scheduledSlot" DATETIME,
    "durationMins" INTEGER NOT NULL DEFAULT 30,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Event_calendarId_startAt_endAt_idx" ON "Event"("calendarId", "startAt", "endAt");
CREATE INDEX IF NOT EXISTS "Event_startAt_endAt_idx" ON "Event"("startAt", "endAt");
CREATE INDEX IF NOT EXISTS "EventException_eventId_originalStartAt_idx" ON "EventException"("eventId", "originalStartAt");
CREATE INDEX IF NOT EXISTS "Reminder_eventId_idx" ON "Reminder"("eventId");
CREATE INDEX IF NOT EXISTS "Task_isCompleted_dueAt_idx" ON "Task"("isCompleted", "dueAt");
