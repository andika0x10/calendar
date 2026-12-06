import { Form, data, redirect } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/login";
import { getPrisma } from "~/lib/server/db.server";
import {
  createOwnerSessionCookie,
  isPasswordAuthEnabled,
  verifyOwnerPassword,
} from "~/lib/server/auth.server";

export function meta() {
  return [{ title: "Masuk — Personal Calendar" }];
}

export function loader() {
  if (!isPasswordAuthEnabled(env)) {
    return redirect("/week");
  }
  return {};
}

export async function action({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const password = String(formData.get("password") || "");
  const valid = await verifyOwnerPassword(password, env);

  if (!valid) {
    return data({ error: "Kata sandi tidak sesuai." }, { status: 401 });
  }

  const prisma = getPrisma(env.DB);
  const cookie = await createOwnerSessionCookie(prisma, request);

  return redirect("/week", {
    headers: { "Set-Cookie": cookie },
  });
}

export default function Login({ actionData }: Route.ComponentProps) {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <p className="text-xs text-[#71717A]">Personal Calendar</p>
        <h1 className="font-display text-4xl font-semibold tracking-[-0.035em] text-[#09090B] mt-2">
          Masuk
        </h1>
        <p className="text-sm text-[#52525B] mt-3">
          Masukkan kata sandi pemilik untuk membuka kalender pribadi Anda.
        </p>

        <Form method="post" className="mt-10 space-y-5">
          <div>
            <input
              type="password"
              name="password"
              autoFocus
              required
              placeholder="Kata sandi"
              className="w-full py-3 text-base text-[#09090B] placeholder:text-[#D4D4D8] border-b border-[#E4E4E7] focus:outline-none focus:border-[#09090B] transition-colors"
            />
          </div>

          {actionData?.error && (
            <p className="text-xs text-[#E11D48]">{actionData.error}</p>
          )}

          <button
            type="submit"
            className="w-full py-3 text-sm font-medium bg-[#09090B] text-white hover:bg-[#27272A] transition-colors"
          >
            Buka kalender
          </button>
        </Form>
      </div>
    </div>
  );
}
