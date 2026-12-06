-- Add multi-day span (endDate) and color coding to Entry

ALTER TABLE "Entry" ADD COLUMN "endDate" TEXT;
ALTER TABLE "Entry" ADD COLUMN "color" TEXT NOT NULL DEFAULT '#0D99FF';
