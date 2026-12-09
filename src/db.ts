import { mkdirSync } from "node:fs";
import { createClient, type InStatement, type InValue } from "@libsql/client";
import { DB_TOKEN, DB_URL } from "./config.js";

if (DB_URL.startsWith("file:")) {
  const p = DB_URL.slice(5);
  mkdirSync(p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : ".", { recursive: true });
}

export const db = createClient({ url: DB_URL, authToken: DB_TOKEN });

export type Row = Record<string, unknown>;

// Ubah hasil query menjadi objek biasa (aman dipakai untuk JSON).
export async function all<T = Row>(sql: string, args: InValue[] = []): Promise<T[]> {
  const rs = await db.execute({ sql, args });
  return rs.rows.map((row) => {
    const o: Row = {};
    rs.columns.forEach((c, i) => {
      o[c] = (row as unknown as unknown[])[i];
    });
    return o as T;
  });
}

export async function get<T = Row>(sql: string, args: InValue[] = []): Promise<T | undefined> {
  return (await all<T>(sql, args))[0];
}

export async function run(sql: string, args: InValue[] = []): Promise<{ changes: number; id: number }> {
  const rs = await db.execute({ sql, args });
  return { changes: rs.rowsAffected, id: Number(rs.lastInsertRowid ?? 0) };
}

export async function batch(stmts: InStatement[]): Promise<void> {
  if (stmts.length) await db.batch(stmts, "write");
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS merchants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  business_name TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  hours TEXT NOT NULL DEFAULT '',
  wifi_name TEXT NOT NULL DEFAULT '',
  wifi_password TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '',
  instagram TEXT NOT NULL DEFAULT '',
  tiktok TEXT NOT NULL DEFAULT '',
  facebook TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  promo_text TEXT NOT NULL DEFAULT '',
  google_place_id TEXT NOT NULL DEFAULT '',
  review_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tags (
  token TEXT PRIMARY KEY,
  claim_code TEXT NOT NULL,
  uid TEXT NOT NULL DEFAULT '',
  merchant_id INTEGER,
  created_at TEXT NOT NULL,
  claimed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_tags_merchant ON tags(merchant_id);
CREATE TABLE IF NOT EXISTS menu_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  merchant_id INTEGER NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  price INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  available INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_menu_merchant ON menu_items(merchant_id);
CREATE TABLE IF NOT EXISTS rating_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  merchant_id INTEGER NOT NULL,
  taken_at TEXT NOT NULL,
  rating REAL NOT NULL,
  review_count INTEGER NOT NULL,
  source TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_snap ON rating_snapshots(merchant_id, taken_at);
CREATE TABLE IF NOT EXISTS review_cache (
  merchant_id INTEGER PRIMARY KEY,
  fetched_at TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS scans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL,
  merchant_id INTEGER,
  kind TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_scans ON scans(merchant_id, at);
`;

export async function initDb(): Promise<void> {
  await db.executeMultiple(SCHEMA);
}
