import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { promisify } from "node:util";
import { IS_HTTPS, SESSION_SECRET } from "./config.js";
import { safeEqual } from "./tokens.js";

const scryptAsync = promisify(scrypt) as unknown as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(pw, salt, 32);
  return `s1$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [v, saltHex, keyHex] = stored.split("$");
  if (v !== "s1" || !saltHex || !keyHex) return false;
  const key = await scryptAsync(pw, Buffer.from(saltHex, "hex"), 32);
  const expected = Buffer.from(keyHex, "hex");
  return key.length === expected.length && timingSafeEqual(key, expected);
}

// ---------- sesi (cookie bertanda tangan) ----------
export interface Session {
  role: "admin" | "merchant";
  id: number;
}
const COOKIE = "sid";
const sign = (s: string): string => createHmac("sha256", SESSION_SECRET).update(s).digest("base64url");

function setCookie(res: ServerResponse, value: string, maxAgeSec: number): void {
  res.setHeader(
    "Set-Cookie",
    `${COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}${IS_HTTPS ? "; Secure" : ""}`,
  );
}

export function startSession(res: ServerResponse, s: Session, days = 7): void {
  const payload = `${s.role}.${s.id}.${Date.now() + days * 864e5}`;
  setCookie(res, `${payload}.${sign(payload)}`, days * 86400);
}

export function endSession(res: ServerResponse): void {
  setCookie(res, "", 0);
}

export function getSession(req: IncomingMessage): Session | null {
  const raw = (req.headers.cookie ?? "")
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(COOKIE + "="));
  if (!raw) return null;
  const v = raw.slice(COOKIE.length + 1);
  const i = v.lastIndexOf(".");
  if (i < 0) return null;
  const payload = v.slice(0, i);
  if (!safeEqual(v.slice(i + 1), sign(payload))) return null;
  const [role, id, exp] = payload.split(".");
  if ((role !== "admin" && role !== "merchant") || Number(exp) < Date.now()) return null;
  return { role, id: Number(id) };
}

// ---------- perlindungan CSRF sederhana & IP ----------
export function sameOrigin(req: IncomingMessage): boolean {
  const o = req.headers.origin;
  if (!o) return true;
  try {
    return new URL(o).host === req.headers.host;
  } catch {
    return false;
  }
}

export function clientIp(req: IncomingMessage): string {
  if (IS_HTTPS) {
    const xff = req.headers["x-forwarded-for"];
    const first = (Array.isArray(xff) ? xff[0] : xff)?.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.socket.remoteAddress ?? "?";
}

// ---------- pembatas percobaan ----------
export class RateLimiter {
  private m = new Map<string, { n: number; first: number }>();
  constructor(
    private max: number,
    private windowMs: number,
  ) {}
  blocked(key: string): boolean {
    const a = this.m.get(key);
    if (!a) return false;
    if (Date.now() - a.first > this.windowMs) {
      this.m.delete(key);
      return false;
    }
    return a.n >= this.max;
  }
  fail(key: string): void {
    const a = this.m.get(key);
    if (!a || Date.now() - a.first > this.windowMs) {
      if (this.m.size > 5000) this.m.clear();
      this.m.set(key, { n: 1, first: Date.now() });
    } else a.n++;
  }
  reset(key: string): void {
    this.m.delete(key);
  }
}

export const loginLimiter = new RateLimiter(5, 10 * 60 * 1000);
