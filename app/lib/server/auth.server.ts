import { redirect } from "react-router";
import type { AppPrismaClient } from "./db.server";

const COOKIE_NAME = "cal_owner_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function parseCookies(cookieHeader: string | null): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

export function isPasswordAuthEnabled(env: Env): boolean {
  const password = (env as unknown as Record<string, string | undefined>).OWNER_PASSWORD;
  return Boolean(password && password.trim().length > 0);
}

export async function requireOwnerSession(
  request: Request,
  env: Env,
  prisma: AppPrismaClient,
): Promise<{ authenticated: boolean; passwordProtected: boolean }> {
  if (!isPasswordAuthEnabled(env)) {
    return { authenticated: true, passwordProtected: false };
  }

  const cookies = parseCookies(request.headers.get("Cookie"));
  const sessionId = cookies[COOKIE_NAME];
  if (!sessionId) {
    throw redirect("/login");
  }

  const session = await prisma.session.findUnique({
    where: { id: sessionId },
  });

  if (!session || session.expiresAt < new Date()) {
    if (session) {
      await prisma.session.delete({ where: { id: sessionId } }).catch(() => {});
    }
    throw redirect("/login");
  }

  return { authenticated: true, passwordProtected: true };
}

export async function verifyOwnerPassword(
  candidate: string,
  env: Env,
): Promise<boolean> {
  const expected = (env as unknown as Record<string, string | undefined>).OWNER_PASSWORD;
  if (!expected) return true;
  // Constant-time comparison
  const enc = new TextEncoder();
  const a = enc.encode(candidate);
  const b = enc.encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function createOwnerSessionCookie(
  prisma: AppPrismaClient,
  request: Request,
): Promise<string> {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: { id, expiresAt },
  });

  const isHttps = new URL(request.url).protocol === "https:";
  const secureFlag = isHttps ? "; Secure" : "";
  return `${COOKIE_NAME}=${encodeURIComponent(id)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secureFlag}`;
}

export async function destroyOwnerSessionCookie(
  prisma: AppPrismaClient,
  request: Request,
): Promise<string> {
  const cookies = parseCookies(request.headers.get("Cookie"));
  const sessionId = cookies[COOKIE_NAME];
  if (sessionId) {
    await prisma.session.delete({ where: { id: sessionId } }).catch(() => {});
  }
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
