import { endSession, loginLimiter, startSession, verifyPassword, hashPassword } from "../auth.js";
import { json, redirect, send, withMsg, type Ctx } from "../http.js";
import { refreshMerchant } from "../google.js";
import { sendQr } from "../qr.js";
import {
  addMenu,
  deleteMenu,
  getMerchant,
  getMerchantByUsername,
  getTag,
  listMenu,
  setPasswordHash,
  tagsOfMerchant,
  updateMenu,
  updateMerchant,
  type Merchant,
} from "../repo.js";
import { buildStats } from "../stats.js";
import { clip, normalizeHandle, normalizePlaceId, normalizeWhatsapp, optionalUrl } from "../tokens.js";
import { messagePage } from "../views/layout.js";
import { claimPage } from "../views/public.js";
import { accountPage, loginPage, menuPage, overviewPage, profilePage } from "../views/merchant.js";

// Dashboard merchant berada di /<token>/admin. `sub` = sisa path setelah /<token>/admin.
export async function handleMerchant(c: Ctx, token: string, sub: string): Promise<boolean> {
  const { method, res, url } = c;
  const base = `/${token}/admin`;

  const tag = await getTag(token);
  if (!tag) {
    send(res, 404, messagePage("Tidak ditemukan", "Alamat ini tidak terdaftar."));
    return true;
  }
  if (tag.merchant_id === null) {
    send(res, 200, claimPage(token));
    return true;
  }
  const m = await getMerchant(tag.merchant_id);
  if (!m || m.active !== 1) {
    send(res, 200, messagePage("Halaman tidak tersedia", "Merchant ini sedang tidak aktif."));
    return true;
  }

  // ----- login / logout -----
  if (sub === "/login" && method === "POST") {
    const f = await c.form();
    const key = `m|${token}|${c.ip}`;
    if (loginLimiter.blocked(key)) {
      send(res, 429, messagePage("Terlalu banyak percobaan", "Coba lagi dalam 10 menit.", `/${token}`, "Kembali"));
      return true;
    }
    const who = await getMerchantByUsername(clip(f.get("username"), 40));
    const passOk = who && who.active === 1 ? await verifyPassword(f.get("password") ?? "", who.password_hash) : false;
    if (!who || !passOk) {
      loginLimiter.fail(key);
      send(res, 401, loginPage(token, "Username atau password salah."));
      return true;
    }
    if (who.id !== m.id) {
      loginLimiter.fail(key);
      send(res, 403, loginPage(token, "Akun ini tidak terhubung ke kartu ini."));
      return true;
    }
    loginLimiter.reset(key);
    startSession(res, { role: "merchant", id: m.id });
    redirect(res, base);
    return true;
  }
  if (sub === "/logout" && method === "POST") {
    endSession(res);
    redirect(res, base);
    return true;
  }

  // ----- wajib login sebagai pemilik kartu ini -----
  if (c.session?.role !== "merchant" || c.session.id !== m.id) {
    if (sub.startsWith("/api/")) json(res, 401, { error: "login" });
    else {
      const other = c.session?.role === "merchant";
      send(res, method === "GET" ? 200 : 401, loginPage(token, other ? "Anda login dengan akun lain. Masuk dengan akun pemilik kartu ini." : undefined));
    }
    return true;
  }

  if (method === "GET" && sub === "") {
    send(res, 200, overviewPage(m, token, await tagsOfMerchant(m.id), url.searchParams));
    return true;
  }

  // ----- API statistik -----
  if (method === "GET" && sub === "/api/stats") {
    json(res, 200, await buildStats(m, url.searchParams.get("period") ?? "7d"));
    return true;
  }
  if (method === "POST" && sub === "/api/refresh") {
    json(res, 200, await refreshMerchant(m, 2 * 60e3));
    return true;
  }

  // ----- QR milik sendiri -----
  const qr = /^\/qr\/([A-Za-z0-9]{8})\.(svg|png)$/.exec(sub);
  if (method === "GET" && qr) {
    const owned = await getTag(qr[1]!);
    if (!owned || owned.merchant_id !== m.id) {
      send(res, 404, messagePage("Tidak ditemukan", "Kartu tidak ada."));
      return true;
    }
    await sendQr(res, owned.token, qr[2] as "svg" | "png", url.searchParams.get("type") ?? "page");
    return true;
  }

  // ----- profil -----
  if (sub === "/profil") {
    if (method === "GET") {
      send(res, 200, profilePage(m, token, url.searchParams));
      return true;
    }
    if (method === "POST") return saveProfile(c, m, base);
  }

  // ----- menu -----
  if (method === "GET" && sub === "/menu") {
    send(res, 200, menuPage(m, token, await listMenu(m.id), url.searchParams));
    return true;
  }
  if (method === "POST" && sub === "/menu/add") {
    const f = await c.form();
    const name = clip(f.get("name"), 120);
    if (!name) {
      redirect(res, withMsg(`${base}/menu`, "err", "Nama menu wajib diisi."));
      return true;
    }
    await addMenu(m.id, { name, category: clip(f.get("category"), 60), price: price(f.get("price")), description: clip(f.get("description"), 200) });
    redirect(res, withMsg(`${base}/menu`, "ok", "Menu ditambahkan."));
    return true;
  }
  const mi = /^\/menu\/(\d+)\/(update|delete)$/.exec(sub);
  if (method === "POST" && mi) {
    const id = Number(mi[1]);
    if (mi[2] === "delete") {
      await deleteMenu(id, m.id);
      redirect(res, withMsg(`${base}/menu`, "ok", "Menu dihapus."));
      return true;
    }
    const f = await c.form();
    const name = clip(f.get("name"), 120);
    if (!name) {
      redirect(res, withMsg(`${base}/menu`, "err", "Nama menu wajib diisi."));
      return true;
    }
    await updateMenu(id, m.id, {
      name,
      category: clip(f.get("category"), 60),
      price: price(f.get("price")),
      description: clip(f.get("description"), 200),
      available: f.get("available") === "1",
    });
    redirect(res, withMsg(`${base}/menu`, "ok", "Menu disimpan."));
    return true;
  }

  // ----- akun -----
  if (sub === "/akun") {
    if (method === "GET") {
      send(res, 200, accountPage(m, token, url.searchParams));
      return true;
    }
    if (method === "POST") {
      const f = await c.form();
      const next = f.get("new") ?? "";
      if (!(await verifyPassword(f.get("old") ?? "", m.password_hash))) {
        redirect(res, withMsg(`${base}/akun`, "err", "Password saat ini salah."));
        return true;
      }
      if (next.length < 8) {
        redirect(res, withMsg(`${base}/akun`, "err", "Password baru minimal 8 karakter."));
        return true;
      }
      await setPasswordHash(m.id, await hashPassword(next));
      redirect(res, withMsg(`${base}/akun`, "ok", "Password diganti."));
      return true;
    }
  }

  return false;
}

const price = (v: string | null): number => Math.min(1e9, Math.max(0, Math.floor(Number(v)) || 0));

async function saveProfile(c: Ctx, m: Merchant, base: string): Promise<boolean> {
  const f = await c.form();
  const back = `${base}/profil`;
  const instagram = normalizeHandle(clip(f.get("instagram"), 300));
  const tiktok = normalizeHandle(clip(f.get("tiktok"), 300));
  const facebook = normalizeHandle(clip(f.get("facebook"), 300));
  const whatsapp = normalizeWhatsapp(clip(f.get("whatsapp"), 40));
  const website = optionalUrl(clip(f.get("website"), 300));
  const placeId = normalizePlaceId(clip(f.get("google_place_id"), 200));
  const review = optionalUrl(clip(f.get("review_url"), 500));

  const bad = (label: string): boolean => {
    redirect(c.res, withMsg(back, "err", `${label} tidak valid. Periksa lagi isinya.`));
    return true;
  };
  if (instagram === null) return bad("Instagram");
  if (tiktok === null) return bad("TikTok");
  if (facebook === null) return bad("Facebook");
  if (whatsapp === null) return bad("Nomor WhatsApp");
  if (website === null) return bad("Website");
  if (placeId === null) return bad("Place ID");
  if (review === null) return bad("Tautan ulasan");

  await updateMerchant(m.id, {
    business_name: clip(f.get("business_name"), 120),
    description: clip(f.get("description"), 600),
    address: clip(f.get("address"), 300),
    hours: clip(f.get("hours"), 300),
    promo_text: clip(f.get("promo_text"), 500),
    wifi_name: clip(f.get("wifi_name"), 100),
    wifi_password: clip(f.get("wifi_password"), 100),
    instagram,
    tiktok,
    facebook,
    whatsapp,
    website,
    google_place_id: placeId,
    review_url: review,
  });
  redirect(c.res, withMsg(back, "ok", "Profil disimpan."));
  return true;
}
