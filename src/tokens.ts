import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { OWN_HOST } from "./config.js";

const TOKEN_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
// tanpa huruf/angka yang mirip (0/O, 1/I/L)
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export const TOKEN_LENGTH = 8;
export const TOKEN_RE = new RegExp(`^[A-Za-z0-9]{${TOKEN_LENGTH}}$`);

function pick(chars: string, n: number): string {
  let s = "";
  for (let i = 0; i < n; i++) s += chars[randomInt(chars.length)];
  return s;
}

export const newToken = (): string => pick(TOKEN_CHARS, TOKEN_LENGTH);
export const newClaimCode = (): string => pick(CODE_CHARS, 6);
export const randomPassword = (): string => pick(CODE_CHARS, 10);

export const normalizeClaim = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const formatClaim = (c: string): string => c.slice(0, 3) + "-" + c.slice(3);

// Perbandingan waktu-konstan (di-hash dulu agar panjang selalu sama)
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}

export const clip = (s: string | null | undefined, max: number): string => (s ?? "").trim().slice(0, max);

// Hanya http/https, dan tolak link ke domain sendiri (mencegah loop redirect).
export function normalizeTarget(raw: string): string | null {
  if (raw.length > 2048) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : "https://" + raw;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.host === OWN_HOST) return null;
  return u.toString();
}

// "" -> "", handle (@nama) -> "nama", URL -> URL; selain itu null (tidak valid)
export function normalizeHandle(raw: string): string | null {
  if (raw === "") return "";
  if (/^@?[A-Za-z0-9._]{1,60}$/.test(raw)) return raw.replace(/^@/, "");
  return normalizeTarget(raw);
}

export function normalizeWhatsapp(raw: string): string | null {
  const d = raw.replace(/\D/g, "");
  if (d === "") return "";
  const n = d.startsWith("0") ? "62" + d.slice(1) : d;
  return n.length >= 8 && n.length <= 15 ? n : null;
}

export function normalizePlaceId(raw: string): string | null {
  if (raw === "") return "";
  return /^[A-Za-z0-9_-]{10,200}$/.test(raw) ? raw : null;
}

export function optionalUrl(raw: string): string | null {
  return raw === "" ? "" : normalizeTarget(raw);
}
