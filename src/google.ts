import type { InStatement } from "@libsql/client";
import { GOOGLE_API_KEY } from "./config.js";
import { batch } from "./db.js";
import {
  deleteSnapshots,
  insertSnapshot,
  latestSnapshot,
  listMerchantsWithPlace,
  saveReviewCache,
  type Merchant,
} from "./repo.js";

export interface ReviewLite {
  author: string;
  rating: number;
  when: string;
  text: string;
}

export const googleEnabled = GOOGLE_API_KEY !== "";
const lastFetch = new Map<number, number>();

interface PlaceResponse {
  rating?: number;
  userRatingCount?: number;
  reviews?: {
    rating?: number;
    relativePublishTimeDescription?: string;
    text?: { text?: string };
    originalText?: { text?: string };
    authorAttribution?: { displayName?: string };
  }[];
}

// Mengambil rating & jumlah ulasan lewat Places API (New). Maksimal 5 ulasan terbaru dikirim Google.
export async function refreshMerchant(m: Merchant, minGapMs: number): Promise<{ ok: boolean; message: string }> {
  if (!googleEnabled) return { ok: false, message: "GOOGLE_PLACES_API_KEY belum diatur di server." };
  if (!m.google_place_id) return { ok: false, message: "Place ID Google belum diisi." };
  if (Date.now() - (lastFetch.get(m.id) ?? 0) < minGapMs) return { ok: true, message: "Data masih baru." };
  lastFetch.set(m.id, Date.now());

  try {
    const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(m.google_place_id)}`, {
      headers: { "X-Goog-Api-Key": GOOGLE_API_KEY, "X-Goog-FieldMask": "rating,userRatingCount,reviews" },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`Google membalas HTTP ${r.status}`);
    const d = (await r.json()) as PlaceResponse;
    if (typeof d.rating !== "number") return { ok: false, message: "Tempat ini belum punya rating di Google." };

    const rating = d.rating;
    const count = d.userRatingCount ?? 0;
    const last = await latestSnapshot(m.id);
    if (last?.source === "demo") await deleteSnapshots(m.id, "demo");
    const changed = !last || last.source !== "google" || last.rating !== rating || last.review_count !== count;
    const stale = !last || Date.now() - Date.parse(last.taken_at) > 3600e3;
    if (changed || stale) await insertSnapshot(m.id, rating, count, "google");

    const reviews: ReviewLite[] = (d.reviews ?? []).map((v) => ({
      author: v.authorAttribution?.displayName ?? "Pengguna Google",
      rating: v.rating ?? 0,
      when: v.relativePublishTimeDescription ?? "",
      text: v.text?.text ?? v.originalText?.text ?? "",
    }));
    await saveReviewCache(m.id, JSON.stringify(reviews));
    return { ok: true, message: "Data Google diperbarui." };
  } catch (e) {
    return { ok: false, message: `Gagal mengambil data Google: ${e instanceof Error ? e.message : String(e)}` };
  }
}

// Data contoh 30 hari (untuk mencoba dashboard tanpa API key). Ditandai source = "demo".
export async function seedDemo(mid: number): Promise<void> {
  await deleteSnapshots(mid, "demo");
  let rating = 4.2;
  let count = 80;
  const now = Date.now();
  const stmts: InStatement[] = [];
  for (let i = 30 * 4; i >= 0; i--) {
    rating = Math.min(5, Math.max(3.6, rating + (Math.random() - 0.45) * 0.05));
    if (Math.random() < 0.6) count += Math.floor(Math.random() * 3);
    stmts.push({
      sql: "INSERT INTO rating_snapshots (merchant_id, taken_at, rating, review_count, source) VALUES (?,?,?,?,'demo')",
      args: [mid, new Date(now - i * 6 * 3600e3).toISOString(), Math.round(rating * 100) / 100, count],
    });
  }
  await batch(stmts);
  const sample: ReviewLite[] = [
    { author: "Pelanggan contoh", rating: 5, when: "2 hari lalu", text: "Tempatnya nyaman dan pelayanannya cepat." },
    { author: "Pelanggan contoh", rating: 4, when: "seminggu lalu", text: "Menu enak, harga wajar." },
    { author: "Pelanggan contoh", rating: 5, when: "2 minggu lalu", text: "Pasti balik lagi." },
  ];
  await saveReviewCache(mid, JSON.stringify(sample));
}

export function startScheduler(): void {
  if (!googleEnabled) return;
  const tick = async () => {
    for (const m of await listMerchantsWithPlace()) await refreshMerchant(m, 25 * 60e3);
  };
  setInterval(() => void tick().catch((e) => console.error("scheduler:", e)), 30 * 60e3);
}
