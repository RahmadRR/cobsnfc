import { ADMIN_PASSWORD } from "../config.js";
import { endSession, hashPassword, loginLimiter, startSession } from "../auth.js";
import { send, redirect, withMsg, type Ctx } from "../http.js";
import { sendQr } from "../qr.js";
import {
  DB_TABLES,
  allTags,
  assignTag,
  createMerchant,
  createTags,
  deleteMerchant,
  deleteTag,
  getMerchant,
  getMerchantByUsername,
  getTag,
  isDbTable,
  listMerchants,
  listTags,
  overviewCounts,
  regenClaim,
  setActive,
  setPasswordHash,
  setUid,
  tableAll,
  tableCount,
  tableRows,
  tagsOfMerchant,
  updateMerchant,
} from "../repo.js";
import { refreshMerchant, seedDemo } from "../google.js";
import { clip, formatClaim, normalizePlaceId, optionalUrl, randomPassword, safeEqual } from "../tokens.js";
import { adminLoginPage, dbPage, dbTablePage, homePage, merchantDetailPage, merchantsPage, nfcUrl, reviewQrUrl, tagDetailPage, tagsPage } from "../views/admin.js";
import { messagePage } from "../views/layout.js";

const csv = (v: string): string => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export async function handleAdmin(c: Ctx): Promise<boolean> {
  const { path, method, res, url } = c;

  // ----- login -----
  if (path === "/admin/login") {
    if (method === "GET") return send(res, 200, adminLoginPage()), true;
    if (method === "POST") {
      const key = `admin|${c.ip}`;
      if (loginLimiter.blocked(key)) return send(res, 429, messagePage("Terlalu banyak percobaan", "Coba lagi dalam 10 menit.")), true;
      const pw = (await c.form()).get("password") ?? "";
      if (!safeEqual(pw, ADMIN_PASSWORD)) {
        loginLimiter.fail(key);
        return send(res, 401, adminLoginPage("Password salah.")), true;
      }
      loginLimiter.reset(key);
      startSession(res, { role: "admin", id: 0 });
      return redirect(res, "/admin"), true;
    }
    return false;
  }

  if (path === "/admin/logout" && method === "POST") {
    endSession(res);
    redirect(res, "/admin/login");
    return true;
  }

  // ----- semua halaman lain wajib login admin -----
  if (c.session?.role !== "admin") {
    redirect(res, "/admin/login");
    return true;
  }

  if (method === "GET" && path === "/admin") {
    send(res, 200, homePage(await overviewCounts()));
    return true;
  }

  // ----- kartu -----
  if (method === "GET" && path === "/admin/tags") {
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 60);
    const status = url.searchParams.get("status") ?? "";
    const { rows, total } = await listTags({ q, status, page, size: 50 });
    send(res, 200, tagsPage({ rows, total, page, size: 50, q, status, merchants: [], qs: url.searchParams }));
    return true;
  }

  if (method === "POST" && path === "/admin/tags/generate") {
    const n = Math.min(500, Math.max(1, Math.floor(Number((await c.form()).get("count"))) || 1));
    await createTags(n);
    redirect(res, withMsg("/admin/tags", "ok", `${n} token baru dibuat.`));
    return true;
  }

  if (method === "GET" && path === "/admin/export.csv") {
    const lines = ["token,url_chip_dan_qr,url_qr_langsung_ulasan,kode_klaim,status,merchant"];
    for (const t of await allTags()) {
      lines.push(
        [t.token, nfcUrl(t.token), reviewQrUrl(t.token), formatClaim(t.claim_code), t.merchant_id ? "terklaim" : "belum", t.username ?? ""]
          .map(csv)
          .join(","),
      );
    }
    res.writeHead(200, { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="kartu.csv"', "Cache-Control": "no-store" });
    res.end(lines.join("\r\n") + "\r\n");
    return true;
  }

  let m = /^\/admin\/qr\/([A-Za-z0-9]{8})\.(svg|png)$/.exec(path);
  if (method === "GET" && m) {
    if (!(await getTag(m[1]!))) return notFoundAdmin(c);
    await sendQr(res, m[1]!, m[2] as "svg" | "png", url.searchParams.get("type") ?? "page");
    return true;
  }

  m = /^\/admin\/tags\/([A-Za-z0-9]{8})(?:\/(update|regen|delete))?$/.exec(path);
  if (m) {
    const token = m[1]!;
    const action = m[2];
    const tag = await getTag(token);
    if (!tag) return notFoundAdmin(c);
    if (method === "GET" && !action) {
      send(res, 200, tagDetailPage(tag, await listMerchants(), url.searchParams));
      return true;
    }
    if (method === "POST" && action === "update") {
      const f = await c.form();
      const mid = Number(f.get("merchant_id")) || null;
      if (mid !== null && !(await getMerchant(mid))) {
        redirect(res, withMsg(`/admin/tags/${token}`, "err", "Merchant tidak ditemukan."));
        return true;
      }
      if (mid !== tag.merchant_id) await assignTag(token, mid);
      await setUid(token, clip(f.get("uid"), 40));
      redirect(res, withMsg(`/admin/tags/${token}`, "ok", "Tersimpan."));
      return true;
    }
    if (method === "POST" && action === "regen") {
      await regenClaim(token);
      redirect(res, withMsg(`/admin/tags/${token}`, "ok", "Kode klaim baru dibuat."));
      return true;
    }
    if (method === "POST" && action === "delete") {
      await deleteTag(token);
      redirect(res, withMsg("/admin/tags", "ok", `Kartu ${token} dihapus.`));
      return true;
    }
  }

  // ----- merchant -----
  if (method === "GET" && path === "/admin/merchants") {
    send(res, 200, merchantsPage(await listMerchants(), url.searchParams));
    return true;
  }

  if (method === "POST" && path === "/admin/merchants/create") {
    const f = await c.form();
    const username = clip(f.get("username"), 40);
    if (!/^[A-Za-z0-9._-]{3,40}$/.test(username)) {
      redirect(res, withMsg("/admin/merchants", "err", "Username 3-40 karakter: huruf, angka, titik, strip, garis bawah."));
      return true;
    }
    if (await getMerchantByUsername(username)) {
      redirect(res, withMsg("/admin/merchants", "err", "Username sudah dipakai."));
      return true;
    }
    const given = (f.get("password") ?? "").trim();
    if (given && given.length < 8) {
      redirect(res, withMsg("/admin/merchants", "err", "Password minimal 8 karakter."));
      return true;
    }
    const password = given || randomPassword();
    await createMerchant(username, await hashPassword(password), clip(f.get("business_name"), 120));
    send(res, 200, merchantsPage(await listMerchants(), new URLSearchParams(), { username, password }));
    return true;
  }

  m = /^\/admin\/merchants\/(\d+)(?:\/(update|password|refresh|demo|delete))?$/.exec(path);
  if (m) {
    const id = Number(m[1]);
    const action = m[2];
    const merchant = await getMerchant(id);
    if (!merchant) return notFoundAdmin(c);
    const back = `/admin/merchants/${id}`;

    if (method === "GET" && !action) {
      send(res, 200, merchantDetailPage(merchant, await tagsOfMerchant(id), url.searchParams));
      return true;
    }
    if (method !== "POST") return false;

    if (action === "update") {
      const f = await c.form();
      const placeId = normalizePlaceId(clip(f.get("google_place_id"), 200));
      const review = optionalUrl(clip(f.get("review_url"), 500));
      if (placeId === null || review === null) {
        redirect(res, withMsg(back, "err", "Place ID atau tautan ulasan tidak valid."));
        return true;
      }
      await updateMerchant(id, { business_name: clip(f.get("business_name"), 120), google_place_id: placeId, review_url: review });
      await setActive(id, f.get("active") === "1");
      redirect(res, withMsg(back, "ok", "Tersimpan."));
      return true;
    }
    if (action === "password") {
      const given = ((await c.form()).get("password") ?? "").trim();
      if (given && given.length < 8) {
        redirect(res, withMsg(back, "err", "Password minimal 8 karakter."));
        return true;
      }
      const password = given || randomPassword();
      await setPasswordHash(id, await hashPassword(password));
      send(res, 200, merchantDetailPage(merchant, await tagsOfMerchant(id), new URLSearchParams(), { username: merchant.username, password }));
      return true;
    }
    if (action === "refresh") {
      const r = await refreshMerchant(merchant, 0);
      redirect(res, withMsg(back, r.ok ? "ok" : "err", r.message));
      return true;
    }
    if (action === "demo") {
      await seedDemo(id);
      redirect(res, withMsg(back, "ok", "Data contoh dibuat."));
      return true;
    }
    if (action === "delete") {
      await deleteMerchant(id);
      redirect(res, withMsg("/admin/merchants", "ok", "Merchant dihapus."));
      return true;
    }
  }

  // ----- database -----
  if (method === "GET" && path === "/admin/db") {
    const counts = [];
    for (const name of DB_TABLES) counts.push({ name, n: await tableCount(name) });
    send(res, 200, dbPage(counts, url.searchParams));
    return true;
  }

  if (method === "GET" && path === "/admin/backup.json") {
    const out: Record<string, unknown> = { exported_at: new Date().toISOString() };
    for (const t of DB_TABLES) out[t] = await tableAll(t);
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="backup.json"', "Cache-Control": "no-store" });
    res.end(JSON.stringify(out, null, 2));
    return true;
  }

  m = /^\/admin\/db\/([a-z_]+?)(\.csv)?$/.exec(path);
  if (method === "GET" && m && isDbTable(m[1]!)) {
    const name = m[1]!;
    if (m[2]) {
      const rows = (await tableAll(name)) as Record<string, unknown>[];
      const cols = rows[0] ? Object.keys(rows[0]) : [];
      const lines = [cols.join(",")];
      for (const r of rows) lines.push(cols.map((k) => csv(String(r[k] ?? ""))).join(","));
      res.writeHead(200, { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "no-store" });
      res.end(lines.join("\r\n") + "\r\n");
      return true;
    }
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const rows = (await tableRows(name, page, 50)) as Record<string, unknown>[];
    send(res, 200, dbTablePage(name, rows, await tableCount(name), page, 50));
    return true;
  }

  return false;
}

function notFoundAdmin(c: Ctx): boolean {
  send(c.res, 404, messagePage("Tidak ditemukan", "Data tidak ada.", "/admin", "Ke ringkasan"));
  return true;
}
