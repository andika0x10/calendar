import { Form, Link, data, redirect } from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/signup";
import { getPrisma } from "~/lib/server/db.server";
import {
  createUserSessionCookie,
  getAuthenticatedUser,
  hashPassword,
} from "~/lib/server/auth.server";

export function meta() {
  return [{ title: "Sign up — Calendar" }];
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
  const envMap = env as unknown as Record<string, string | undefined>;
  const formData = await request.formData();

  const fullName = String(formData.get("fullName") || "").trim();
  const username = String(formData.get("username") || "").trim().toLowerCase();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  const confirmPassword = String(formData.get("confirmPassword") || "");

  if (!fullName || !username || !email || !password || !confirmPassword) {
    return data({ error: "All fields are required." }, { status: 400 });
  }

  if (!/^[a-z0-9_.-]{3,30}$/.test(username)) {
    return data(
      { error: "Username must be 3–30 characters (letters, numbers, _, ., -)." },
      { status: 400 },
    );
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return data({ error: "Enter a valid email address." }, { status: 400 });
  }

  if (password.length < 8) {
    return data({ error: "Password must be at least 8 characters." }, { status: 400 });
  }

  if (password !== confirmPassword) {
    return data({ error: "Passwords do not match." }, { status: 400 });
  }

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ username }, { email }],
    },
  });

  if (existing) {
    const field = existing.username === username ? "Username" : "Email";
    return data({ error: `${field} is already taken.` }, { status: 409 });
  }

  const passwordHash = await hashPassword(password);
  const created = await prisma.user.create({
    data: {
      fullName,
      username,
      email,
      passwordHash,
      timezone: envMap.APP_TIMEZONE || "Asia/Jakarta",
      defaultReminderMins: 15,
      dailyDigestEnabled: true,
    },
  });

  const cookie = await createUserSessionCookie(prisma, created.id, request);
  return redirect("/week", {
    headers: { "Set-Cookie": cookie },
  });
}

export default function Signup({ actionData }: Route.ComponentProps) {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-6 py-12">
      <div className="relative w-full max-w-sm border border-[#E6E6E6] p-8 sm:p-10 bg-white">
        <span className="figma-handle -top-[3.5px] -left-[3.5px]" />
        <span className="figma-handle -top-[3.5px] -right-[3.5px]" />
        <span className="figma-handle -bottom-[3.5px] -left-[3.5px]" />
        <span className="figma-handle -bottom-[3.5px] -right-[3.5px]" />

        <h1 className="text-4xl font-semibold tracking-[-0.04em] leading-none text-black">
          Sign up
        </h1>

        <Form method="post" className="mt-8 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="fullName"
              className="block font-mono text-[11px] text-[#666666]"
            >
              Full name
            </label>
            <input
              id="fullName"
              type="text"
              name="fullName"
              autoFocus
              required
              autoComplete="name"
              className="w-full py-2.5 px-3 text-sm text-black border border-[#E6E6E6] focus:border-black focus:outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="username"
              className="block font-mono text-[11px] text-[#666666]"
            >
              Username
            </label>
            <input
              id="username"
              type="text"
              name="username"
              required
              autoComplete="username"
              className="w-full py-2.5 px-3 text-sm text-black border border-[#E6E6E6] focus:border-black focus:outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="email"
              className="block font-mono text-[11px] text-[#666666]"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              name="email"
              required
              autoComplete="email"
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
              minLength={8}
              autoComplete="new-password"
              className="w-full py-2.5 px-3 text-sm text-black border border-[#E6E6E6] focus:border-black focus:outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="confirmPassword"
              className="block font-mono text-[11px] text-[#666666]"
            >
              Confirm password
            </label>
            <input
              id="confirmPassword"
              type="password"
              name="confirmPassword"
              required
              minLength={8}
              autoComplete="new-password"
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
            Create account
          </button>
        </Form>

        <p className="mt-7 text-xs text-[#666666]">
          Already have an account?{" "}
          <Link
            to="/login"
            className="text-black font-medium underline underline-offset-4 hover:text-[#444444]"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
