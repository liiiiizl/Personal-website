import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { siteRoot } from "./db.mjs";

export const adminCookieName = "lzl_admin";

export async function loadAdminConfig() {
  const raw = await readFile(join(siteRoot, "config", "admin.json"), "utf8");
  const config = JSON.parse(raw);

  if (typeof config.password !== "string" || config.password.length < 8) {
    throw new Error("config/admin.json 的 password 至少需要 8 个字符");
  }
  if (typeof config.sessionSecret !== "string" || config.sessionSecret.length < 32) {
    throw new Error("config/admin.json 的 sessionSecret 至少需要 32 个字符");
  }

  return { sessionHours: 12, ...config };
}

export function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;

  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      cookies[name] = value;
    }
  }

  return cookies;
}

export function createSession(secret, hours) {
  const expiresAt = Date.now() + hours * 3600 * 1000;
  const payload = `v1.${expiresAt}`;
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return { token: `${payload}.${signature}`, maxAge: Math.floor(hours * 3600) };
}

export function verifySession(token, secret) {
  if (typeof token !== "string") return false;

  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;

  const expiresAt = Number(parts[1]);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;

  const expected = createHmac("sha256", secret).update(`v1.${parts[1]}`).digest("base64url");
  const given = Buffer.from(parts[2]);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length) return false;

  return timingSafeEqual(given, wanted);
}

export function passwordMatches(input, expected) {
  const given = createHash("sha256").update(String(input)).digest();
  const wanted = createHash("sha256").update(String(expected)).digest();
  return timingSafeEqual(given, wanted);
}

export function buildSessionCookie(token, maxAge, secure) {
  const parts = [
    `${adminCookieName}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAge}`
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function buildExpiredSessionCookie(secure) {
  const parts = [`${adminCookieName}=`, "Path=/", "HttpOnly", "SameSite=Strict", "Max-Age=0"];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}
