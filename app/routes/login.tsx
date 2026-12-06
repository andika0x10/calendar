import { Form, Link, data, redirect } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/login";
import { getPrisma } from "~/lib/server/db.server";
import {
  createUserSessionCookie,
  getAuthenticatedUser,
  verifyPassword,
} from "~/lib/server/auth.server";

export function meta() {
  return [{ title: "Sign in — Calendar" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const prisma = getPrisma(env.DB);
  const user = await getAuthenticatedUser(request, prisma);
  if (user) {
    return redirect("/week");
  }
  return {};
}

export async function action({ request }: Route.ActionArgs) {
  const prisma = getPrisma(env.DB);
  const formData = await request.formData();
  const identifier = String(formData.get("identifier") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");

  if (!identifier || !password) {
    return data({ error: "Enter your username or email and password." }, { status: 400 });
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ username: identifier }, { email: identifier }],
    },
  });

  if (!user) {
    return data({ error: "Invalid credentials." }, { status: 401 });
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return data({ error: "Invalid credentials." }, { status: 401 });
  }

  const cookie = await createUserSessionCookie(prisma, user.id, request);
  return redirect("/week", {
    headers: { "Set-Cookie": cookie },
  });
}

export default function Login({ actionData }: Route.ComponentProps) {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-6 py-12">
      <div className="relative w-full max-w-sm border border-[#E6E6E6] p-8 sm:p-10 bg-white">
        <span className="figma-handle -top-[3.5px] -left-[3.5px]" />
        <span className="figma-handle -top-[3.5px] -right-[3.5px]" />
        <span className="figma-handle -bottom-[3.5px] -left-[3.5px]" />
        <span className="figma-handle -bottom-[3.5px] -right-[3.5px]" />

        <h1 className="text-4xl font-semibold tracking-[-0.04em] leading-none text-black">
          Sign in
        </h1>

        <Form method="post" className="mt-8 space-y-5">
          <div className="space-y-1.5">
            <label
              htmlFor="identifier"
              className="block font-mono text-[11px] text-[#666666]"
            >
              Username or email
            </label>
            <input
              id="identifier"
              type="text"
              name="identifier"
              autoFocus
              required
              autoComplete="username"
              className="w-full py-2.5 px-3 text-sm text-black border border-[#E6E6E6] focus:border-black focus:outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="block font-mono text-[11px] text-[#666666]"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              name="password"
              required
              autoComplete="current-password"
              className="w-full py-2.5 px-3 text-sm text-black border border-[#E6E6E6] focus:border-black focus:outline-none transition-colors"
            />
          </div>

          {actionData?.error && (
            <p className="text-xs text-[#F24E1E]">{actionData.error}</p>
          )}

          <button
            type="submit"
            className="w-full py-3 px-6 rounded-full text-sm font-medium bg-black text-white hover:bg-[#222222] transition-colors cursor-pointer"
          >
            Sign in
          </button>
        </Form>

        <p className="mt-7 text-xs text-[#666666]">
          New here?{" "}
          <Link
            to="/signup"
            className="text-black font-medium underline underline-offset-4 hover:text-[#444444]"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
