import { TZ_HOURS } from "./config.js";
import { googleEnabled, refreshMerchant, type ReviewLite } from "./google.js";
import { getReviewCache, latestSnapshot, scanDaily, snapshotsSince, type Merchant } from "./repo.js";

export const PERIODS = ["24h", "7d", "30d", "90d", "all"] as const;

const DAYS: Record<string, number> = { "24h": 1, "7d": 7, "30d": 30, "90d": 90 };

export async function buildStats(m: Merchant, periodRaw: string) {
  const period = (PERIODS as readonly string[]).includes(periodRaw) ? periodRaw : "7d";
  // Ambil data Google bila sudah lebih dari 10 menit (menunggu paling lama 8 detik)
  const refreshInfo = await refreshMerchant(m, 10 * 60e3);

  const since = period === "all" ? null : new Date(Date.now() - DAYS[period]! * 864e5).toISOString();
  const series = (await snapshotsSince(m.id, since)).map((s) => ({
    t: s.taken_at,
    rating: s.rating,
    count: s.review_count,
  }));
  const latest = await latestSnapshot(m.id);

  const first = series[0];
  const last = series[series.length - 1];

  // grafik scan harian
  const scanDays = period === "24h" || period === "7d" ? 7 : period === "30d" ? 30 : 90;
  const scanSince = new Date(Date.now() - scanDays * 864e5).toISOString();
  const rows = await scanDaily(m.id, scanSince);
  const byDay = new Map<string, { visits: number; clicks: number }>();
  for (let i = scanDays - 1; i >= 0; i--) {
    const d = new Date(Date.now() + TZ_HOURS * 3600e3 - i * 864e5).toISOString().slice(0, 10);
    byDay.set(d, { visits: 0, clicks: 0 });
  }
  let visits = 0;
  let clicks = 0;
  for (const r of rows) {
    const e = byDay.get(r.d);
    if (!e) continue;
    if (r.kind === "review" || r.kind === "qr") {
      e.clicks += r.n;
      clicks += r.n;
    } else {
      e.visits += r.n;
      visits += r.n;
    }
  }

  const cache = await getReviewCache(m.id);
  let reviews: ReviewLite[] = [];
  if (cache) {
    try {
      reviews = JSON.parse(cache.data) as ReviewLite[];
    } catch {
      reviews = [];
    }
  }

  return {
    period,
    source: latest?.source ?? "none",
    googleEnabled,
    hasPlaceId: m.google_place_id !== "",
    refreshMessage: refreshInfo.ok ? "" : refreshInfo.message,
    current: latest ? { rating: latest.rating, count: latest.review_count, at: latest.taken_at } : null,
    deltaRating: first && last ? Math.round((last.rating - first.rating) * 100) / 100 : 0,
    deltaCount: first && last ? last.count - first.count : 0,
    series,
    reviews,
    scanDays,
    scans: { visits, clicks },
    daily: [...byDay.entries()].map(([d, v]) => ({ d, ...v })),
  };
}
