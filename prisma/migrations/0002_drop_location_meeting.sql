-- Drop unused corporate event fields from Event
ALTER TABLE "Event" DROP COLUMN "location";
ALTER TABLE "Event" DROP COLUMN "meetingUrl";
