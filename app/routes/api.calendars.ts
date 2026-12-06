import { data } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/api.calendars";
import { getPrisma } from "~/lib/server/db.server";
import { requireOwnerSession } from "~/lib/server/auth.server";
import { broadcastDomainChange } from "~/lib/server/sync.server";

const PALETTE = ["#09090B", "#1D4ED8", "#047857", "#9333EA", "#B45309", "#BE123C"];

export async function action({ request }: Route.ActionArgs) {
  const prisma = getPrisma(env.DB);
  await requireOwnerSession(request, env, prisma);

  const formData = await request.formData();
  const intent = String(formData.get("intent") || "");

  if (intent === "create") {
    const name = String(formData.get("name") || "").trim();
    if (!name) return data({ ok: false }, { status: 400 });

    const count = await prisma.calendar.count();
    const color =
      String(formData.get("color") || "").trim() ||
      PALETTE[count % PALETTE.length];

    const created = await prisma.calendar.create({
      data: { name, color, sortOrder: count },
    });
    await broadcastDomainChange(env, "CALENDAR_UPDATED", created.id);
    return data({ ok: true, id: created.id });
  }

  if (intent === "toggle") {
    const id = String(formData.get("id") || "");
    const isVisible = formData.get("isVisible") === "true";
    if (!id) return data({ ok: false }, { status: 400 });

    await prisma.calendar.update({
      where: { id },
      data: { isVisible },
    });
    await broadcastDomainChange(env, "CALENDAR_UPDATED", id);
    return data({ ok: true });
  }

  if (intent === "delete") {
    const id = String(formData.get("id") || "");
    const target = await prisma.calendar.findUnique({ where: { id } });
    if (!target || target.isDefault) {
      return data({ ok: false }, { status: 400 });
    }

    await prisma.calendar.delete({ where: { id } });
    await broadcastDomainChange(env, "CALENDAR_UPDATED", id);
    return data({ ok: true });
  }

  return data({ ok: false }, { status: 400 });
}
