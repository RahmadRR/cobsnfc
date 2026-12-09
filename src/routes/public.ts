import { loginLimiter, verifyPassword } from "../auth.js";
import { redirect, send, type Ctx } from "../http.js";
import {
  claimTag,
  getMerchant,
  getMerchantByUsername,
  getTag,
  listMenu,
  logScan,
  type Merchant,
} from "../repo.js";
import { TOKEN_RE, normalizeClaim, safeEqual } from "../tokens.js";
import { messagePage } from "../views/layout.js";
import { claimPage, claimSuccessPage, merchantPage } from "../views/public.js";

export function reviewUrlFor(m: Merchant): string | null {
  if (m.review_url) return m.review_url;
  if (m.google_place_id) return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(m.google_place_id)}`;
  return null;
}

const notFound = (c: Ctx): boolean => {
  send(c.res, 404, messagePage("Tidak ditemukan", "Alamat ini tidak terdaftar."));
  return true;
};

export async function handlePublic(c: Ctx): Promise<boolean> {
  const { path, method, res } = c;

  if (path === "/favicon.ico") {
    res.writeHead(204);
    res.end();
    return true;
  }

  if (method === "GET" && path === "/") {
    send(res, 200, messagePage("Layanan kartu NFC", "Tap kartu NFC atau pindai QR untuk membuka halaman merchant."));
    return true;
  }

  // ----- NFC dan QR memakai alamat yang sama: /<token> -----
  // /<token>      -> halaman merchant
  // /<token>?r=1  -> langsung ke form ulasan Google (tombol ulasan dan QR khusus ulasan)
  if (method === "GET" && TOKEN_RE.test(path.slice(1))) {
    const tag = await getTag(path.slice(1));
    if (!tag) return notFound(c);
    if (tag.merchant_id === null) {
      send(res, 200, claimPage(tag.token));
      return true;
    }
    const m = await getMerchant(tag.merchant_id);
    if (!m || m.active !== 1) {
      send(res, 200, messagePage("Halaman tidak tersedia", "Merchant ini sedang tidak aktif."));
      return true;
    }

    if (c.url.searchParams.get("r") === "1") {
      const target = reviewUrlFor(m);
      if (!target) {
        send(res, 200, messagePage("Tautan ulasan belum diatur", "Merchant belum mengisi tautan ulasan Google.", `/${tag.token}`, "Lihat halaman merchant"));
        return true;
      }
      if (!c.head) await logScan(tag.token, m.id, "review");
      redirect(res, target);
      return true;
    }

    if (!c.head) await logScan(tag.token, m.id, "page");
    const menu = await listMenu(m.id);
    send(
      res,
      200,
      merchantPage(m, menu, {
        token: tag.token,
        hasReview: reviewUrlFor(m) !== null,
        isOwner: c.session?.role === "merchant" && c.session.id === m.id,
      }),
    );
    return true;
  }

  // ----- klaim kartu -----
  const k = /^\/klaim\/([A-Za-z0-9]{8})$/.exec(path);
  if (method === "POST" && k) {
    const token = k[1]!;
    const tag = await getTag(token);
    if (!tag) return notFound(c);
    if (tag.merchant_id !== null) {
      send(res, 200, messagePage("Kartu sudah diklaim", "Kartu ini sudah terhubung ke merchant."));
      return true;
    }
    const key = `claim|${token}|${c.ip}`;
    if (loginLimiter.blocked(key)) {
      send(res, 429, messagePage("Terlalu banyak percobaan", "Coba lagi dalam 10 menit."));
      return true;
    }
    const f = await c.form();
    const m = await getMerchantByUsername((f.get("username") ?? "").trim());
    const codeOk = safeEqual(normalizeClaim(f.get("kode") ?? ""), tag.claim_code);
    const passOk = m && m.active === 1 ? await verifyPassword(f.get("password") ?? "", m.password_hash) : false;
    if (!codeOk || !m || !passOk) {
      loginLimiter.fail(key);
      send(res, 403, claimPage(token, "Kode klaim, username, atau password salah."));
      return true;
    }
    loginLimiter.reset(key);
    if (!(await claimTag(token, m.id))) {
      send(res, 200, messagePage("Kartu sudah diklaim", "Kartu ini sudah terhubung ke merchant."));
      return true;
    }
    send(res, 200, claimSuccessPage(token, m.business_name || m.username));
    return true;
  }

  return false;
}
