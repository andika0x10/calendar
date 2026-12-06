import { redirect } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/logout";
import { getPrisma } from "~/lib/server/db.server";
import { destroyOwnerSessionCookie } from "~/lib/server/auth.server";

export async function action({ request }: Route.ActionArgs) {
  const prisma = getPrisma(env.DB);
  const cookie = await destroyOwnerSessionCookie(prisma, request);
  return redirect("/login", {
    headers: { "Set-Cookie": cookie },
  });
}

export function loader() {
  return redirect("/week");
}
