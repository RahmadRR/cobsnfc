import type { InStatement, InValue } from "@libsql/client";
import { TZ_HOURS } from "./config.js";
import { all, batch, get, run } from "./db.js";
import { newClaimCode, newToken } from "./tokens.js";

export const nowIso = (): string => new Date().toISOString();

export interface Merchant {
  id: number;
  username: string;
  password_hash: string;
  active: number;
  business_name: string;
  description: string;
  address: string;
  hours: string;
  wifi_name: string;
  wifi_password: string;
  whatsapp: string;
  instagram: string;
  tiktok: string;
  facebook: string;
  website: string;
  promo_text: string;
  google_place_id: string;
  review_url: string;
  created_at: string;
}
export interface Tag {
  token: string;
  claim_code: string;
  uid: string;
  merchant_id: number | null;
  created_at: string;
  claimed_at: string | null;
}
export interface TagRow extends Tag {
  username: string | null;
  business_name: string | null;
}
export interface MenuItem {
  id: number;
  merchant_id: number;
  category: string;
  name: string;
  price: number;
  description: string;
  available: number;
}
export interface Snapshot {
  taken_at: string;
  rating: number;
  review_count: number;
  source: string;
}

const count = async (sql: string, args: InValue[] = []): Promise<number> =>
  Number((await get<{ n: number }>(sql, args))?.n ?? 0);

// ---------- tags ----------
export const getTag = (token: string) => get<Tag>("SELECT * FROM tags WHERE token=?", [token]);

export async function listTags(o: { q: string; status: string; page: number; size: number }) {
  const where: string[] = [];
  const args: InValue[] = [];
  if (o.status === "claimed") where.push("t.merchant_id IS NOT NULL");
  if (o.status === "unclaimed") where.push("t.merchant_id IS NULL");
  if (o.q) {
    where.push("(t.token LIKE ? OR t.uid LIKE ? OR m.username LIKE ? OR m.business_name LIKE ?)");
    const like = `%${o.q}%`;
    args.push(like, like, like, like);
  }
  const base = `FROM tags t LEFT JOIN merchants m ON m.id=t.merchant_id ${where.length ? "WHERE " + where.join(" AND ") : ""}`;
  const total = await count(`SELECT COUNT(*) AS n ${base}`, args);
  const rows = await all<TagRow>(
    `SELECT t.*, m.username, m.business_name ${base} ORDER BY t.created_at DESC, t.rowid DESC LIMIT ? OFFSET ?`,
    [...args, o.size, (o.page - 1) * o.size],
  );
  return { rows, total };
}

export async function createTags(n: number): Promise<void> {
  const stmts: InStatement[] = [];
  const seen = new Set<string>();
  const now = nowIso();
  while (stmts.length < n) {
    const token = newToken();
    if (seen.has(token)) continue;
    seen.add(token);
    stmts.push({
      sql: "INSERT OR IGNORE INTO tags (token, claim_code, created_at) VALUES (?,?,?)",
      args: [token, newClaimCode(), now],
    });
  }
  await batch(stmts);
}

export const allTags = () =>
  all<TagRow>(
    "SELECT t.*, m.username, m.business_name FROM tags t LEFT JOIN merchants m ON m.id=t.merchant_id ORDER BY t.created_at, t.rowid",
  );

export const tagsOfMerchant = (mid: number) =>
  all<Tag>("SELECT * FROM tags WHERE merchant_id=? ORDER BY created_at, rowid", [mid]);

export async function assignTag(token: string, mid: number | null): Promise<void> {
  await run("UPDATE tags SET merchant_id=?, claimed_at=? WHERE token=?", [mid, mid === null ? null : nowIso(), token]);
}

// Hanya berhasil jika tag belum diklaim (atomik)
export async function claimTag(token: string, mid: number): Promise<boolean> {
  const r = await run("UPDATE tags SET merchant_id=?, claimed_at=? WHERE token=? AND merchant_id IS NULL", [
    mid,
    nowIso(),
    token,
  ]);
  return r.changes > 0;
}

export const setUid = (token: string, uid: string) => run("UPDATE tags SET uid=? WHERE token=?", [uid, token]);
export const regenClaim = (token: string) =>
  run("UPDATE tags SET claim_code=? WHERE token=?", [newClaimCode(), token]);
export const deleteTag = (token: string) => run("DELETE FROM tags WHERE token=?", [token]);

// ---------- merchants ----------
export const PROFILE_FIELDS = [
  "business_name",
  "description",
  "address",
  "hours",
  "wifi_name",
  "wifi_password",
  "whatsapp",
  "instagram",
  "tiktok",
  "facebook",
  "website",
  "promo_text",
  "google_place_id",
  "review_url",
] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];

export const getMerchant = (id: number) => get<Merchant>("SELECT * FROM merchants WHERE id=?", [id]);
export const getMerchantByUsername = (u: string) =>
  get<Merchant>("SELECT * FROM merchants WHERE username=? COLLATE NOCASE", [u]);
export const listMerchants = () =>
  all<Merchant & { tag_count: number }>(
    "SELECT m.*, (SELECT COUNT(*) FROM tags t WHERE t.merchant_id=m.id) AS tag_count FROM merchants m ORDER BY m.id DESC",
  );
export const listMerchantsWithPlace = () =>
  all<Merchant>("SELECT * FROM merchants WHERE active=1 AND google_place_id<>''");

export async function createMerchant(username: string, passwordHash: string, businessName: string): Promise<number> {
  const r = await run(
    "INSERT INTO merchants (username, password_hash, business_name, created_at) VALUES (?,?,?,?)",
    [username, passwordHash, businessName, nowIso()],
  );
  return r.id;
}

export async function updateMerchant(id: number, patch: Partial<Record<ProfileField, string>>): Promise<void> {
  const keys = (Object.keys(patch) as ProfileField[]).filter((k) => PROFILE_FIELDS.includes(k));
  if (!keys.length) return;
  await run(`UPDATE merchants SET ${keys.map((k) => `${k}=?`).join(", ")} WHERE id=?`, [
    ...keys.map((k) => patch[k] ?? ""),
    id,
  ]);
}

export const setPasswordHash = (id: number, h: string) => run("UPDATE merchants SET password_hash=? WHERE id=?", [h, id]);
export const setActive = (id: number, active: boolean) =>
  run("UPDATE merchants SET active=? WHERE id=?", [active ? 1 : 0, id]);

export async function deleteMerchant(id: number): Promise<void> {
  await batch([
    { sql: "DELETE FROM menu_items WHERE merchant_id=?", args: [id] },
    { sql: "DELETE FROM rating_snapshots WHERE merchant_id=?", args: [id] },
    { sql: "DELETE FROM review_cache WHERE merchant_id=?", args: [id] },
    { sql: "DELETE FROM scans WHERE merchant_id=?", args: [id] },
    { sql: "UPDATE tags SET merchant_id=NULL, claimed_at=NULL WHERE merchant_id=?", args: [id] },
    { sql: "DELETE FROM merchants WHERE id=?", args: [id] },
  ]);
}

// ---------- menu ----------
export const listMenu = (mid: number) =>
  all<MenuItem>("SELECT * FROM menu_items WHERE merchant_id=? ORDER BY category, id", [mid]);

export const addMenu = (mid: number, m: { category: string; name: string; price: number; description: string }) =>
  run("INSERT INTO menu_items (merchant_id, category, name, price, description) VALUES (?,?,?,?,?)", [
    mid,
    m.category,
    m.name,
    m.price,
    m.description,
  ]);

export const updateMenu = (
  id: number,
  mid: number,
  m: { category: string; name: string; price: number; description: string; available: boolean },
) =>
  run("UPDATE menu_items SET category=?, name=?, price=?, description=?, available=? WHERE id=? AND merchant_id=?", [
    m.category,
    m.name,
    m.price,
    m.description,
    m.available ? 1 : 0,
    id,
    mid,
  ]);

export const deleteMenu = (id: number, mid: number) =>
  run("DELETE FROM menu_items WHERE id=? AND merchant_id=?", [id, mid]);

// ---------- scan ----------
export const logScan = (token: string, mid: number | null, kind: "page" | "review") =>
  run("INSERT INTO scans (token, merchant_id, kind, at) VALUES (?,?,?,?)", [token, mid, kind, nowIso()]);

export async function scanDaily(mid: number, sinceIso: string) {
  return all<{ d: string; kind: string; n: number }>(
    "SELECT date(at, ?) AS d, kind, COUNT(*) AS n FROM scans WHERE merchant_id=? AND at>=? GROUP BY d, kind ORDER BY d",
    [`${TZ_HOURS >= 0 ? "+" : ""}${TZ_HOURS} hours`, mid, sinceIso],
  );
}

// ---------- rating ----------
export const insertSnapshot = (mid: number, rating: number, reviewCount: number, source: string) =>
  run("INSERT INTO rating_snapshots (merchant_id, taken_at, rating, review_count, source) VALUES (?,?,?,?,?)", [
    mid,
    nowIso(),
    rating,
    reviewCount,
    source,
  ]);

export const latestSnapshot = (mid: number) =>
  get<Snapshot>(
    "SELECT taken_at, rating, review_count, source FROM rating_snapshots WHERE merchant_id=? ORDER BY taken_at DESC LIMIT 1",
    [mid],
  );

export const snapshotsSince = (mid: number, since: string | null) =>
  all<Snapshot>(
    `SELECT taken_at, rating, review_count, source FROM rating_snapshots WHERE merchant_id=? ${since ? "AND taken_at>=?" : ""} ORDER BY taken_at`,
    since ? [mid, since] : [mid],
  );

export const deleteSnapshots = (mid: number, source?: string) =>
  source
    ? run("DELETE FROM rating_snapshots WHERE merchant_id=? AND source=?", [mid, source])
    : run("DELETE FROM rating_snapshots WHERE merchant_id=?", [mid]);

export const saveReviewCache = (mid: number, data: string) =>
  run("INSERT OR REPLACE INTO review_cache (merchant_id, fetched_at, data) VALUES (?,?,?)", [mid, nowIso(), data]);

export const getReviewCache = (mid: number) =>
  get<{ fetched_at: string; data: string }>("SELECT fetched_at, data FROM review_cache WHERE merchant_id=?", [mid]);

// ---------- admin ----------
export async function overviewCounts() {
  const since24 = new Date(Date.now() - 864e5).toISOString();
  const since7 = new Date(Date.now() - 7 * 864e5).toISOString();
  return {
    tags: await count("SELECT COUNT(*) AS n FROM tags"),
    claimed: await count("SELECT COUNT(*) AS n FROM tags WHERE merchant_id IS NOT NULL"),
    merchants: await count("SELECT COUNT(*) AS n FROM merchants"),
    scans24: await count("SELECT COUNT(*) AS n FROM scans WHERE at>=?", [since24]),
    scans7: await count("SELECT COUNT(*) AS n FROM scans WHERE at>=?", [since7]),
  };
}

export const DB_TABLES = ["merchants", "tags", "menu_items", "rating_snapshots", "review_cache", "scans"] as const;
export type DbTable = (typeof DB_TABLES)[number];
export const isDbTable = (s: string): s is DbTable => (DB_TABLES as readonly string[]).includes(s);

export async function tableCount(t: DbTable): Promise<number> {
  return count(`SELECT COUNT(*) AS n FROM ${t}`);
}

// Hash password tidak pernah ditampilkan atau diekspor.
export async function tableRows(t: DbTable, page: number, size: number) {
  const rows = await all(`SELECT * FROM ${t} ORDER BY rowid DESC LIMIT ? OFFSET ?`, [size, (page - 1) * size]);
  for (const r of rows) delete (r as Record<string, unknown>)["password_hash"];
  return rows;
}

export async function tableAll(t: DbTable) {
  const rows = await all(`SELECT * FROM ${t} ORDER BY rowid`);
  for (const r of rows) delete (r as Record<string, unknown>)["password_hash"];
  return rows;
}
