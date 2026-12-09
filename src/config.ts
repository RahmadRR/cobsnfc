import { randomBytes } from "node:crypto";

export const PORT = Number(process.env.PORT ?? 3000);
export const BASE_URL = (
  process.env.BASE_URL ??
  process.env.RENDER_EXTERNAL_URL ??
  `http://localhost:${PORT}`
).replace(/\/$/, "");
export const IS_HTTPS = BASE_URL.startsWith("https://");
export const OWN_HOST = new URL(BASE_URL).host;

// Di server publik (https) password admin WAJIB diatur lewat environment variable.
if (IS_HTTPS && !process.env.ADMIN_PASSWORD) {
  throw new Error("ADMIN_PASSWORD wajib diisi saat BASE_URL memakai https.");
}
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "admin";

export const SESSION_SECRET = process.env.SESSION_SECRET ?? randomBytes(32).toString("hex");
export const SESSION_FIXED = Boolean(process.env.SESSION_SECRET);

export const GOOGLE_API_KEY = process.env.GOOGLE_PLACES_API_KEY ?? "";

export const DB_URL = process.env.TURSO_DATABASE_URL ?? "file:data/app.db";
export const DB_TOKEN = process.env.TURSO_AUTH_TOKEN;
export const DB_IS_LOCAL_FILE = DB_URL.startsWith("file:");

// Zona waktu untuk grafik harian (WIB = 7)
export const TZ_HOURS = Number(process.env.TZ_OFFSET_HOURS ?? 7);
