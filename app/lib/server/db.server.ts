import { PrismaD1 } from "@prisma/adapter-d1";
import { PrismaClient } from "../../generated/prisma/client";

export type AppPrismaClient = PrismaClient;

export function getPrisma(db: D1Database): PrismaClient {
  const adapter = new PrismaD1(db);
  return new PrismaClient({ adapter });
}

export async function ensureOwnerBootstrap(
  prisma: PrismaClient,
  env?: Partial<Record<string, string | undefined>>,
) {
  let settings = await prisma.ownerSettings.findUnique({
    where: { id: "owner" },
  });

  if (!settings) {
    settings = await prisma.ownerSettings.create({
      data: {
        id: "owner",
        name: "Personal",
        email: env?.OWNER_EMAIL || "",
        timezone: env?.APP_TIMEZONE || "Asia/Jakarta",
        weekStartsOn: 1,
        use24Hour: true,
        defaultReminderMins: 10,
        dailyDigestEnabled: true,
      },
    });
  }

  let calendars = await prisma.calendar.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  if (calendars.length === 0) {
    const defaults = [
      { name: "Pribadi", color: "#09090B", isDefault: true, sortOrder: 0 },
      { name: "Kerja", color: "#1D4ED8", isDefault: false, sortOrder: 1 },
      { name: "Rutin", color: "#047857", isDefault: false, sortOrder: 2 },
    ];
    for (const cal of defaults) {
      await prisma.calendar.create({ data: cal });
    }
    calendars = await prisma.calendar.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
  }

  return { settings, calendars };
}
