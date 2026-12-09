import { createServer } from "node:http";
import { clientIp, getSession, sameOrigin } from "./auth.js";
import { BASE_URL, DB_IS_LOCAL_FILE, IS_HTTPS, PORT, SESSION_FIXED } from "./config.js";
import { initDb } from "./db.js";
import { startScheduler } from "./google.js";
import { readForm, send, type Ctx } from "./http.js";
import { handleAdmin } from "./routes/admin.js";
import { handleMerchant } from "./routes/merchant.js";
import { handlePublic } from "./routes/public.js";
import { messagePage } from "./views/layout.js";

await initDb();
startScheduler();

createServer((req, res) => {
  void (async () => {
    try {
      const url = new URL(req.url ?? "/", BASE_URL);
      const head = req.method === "HEAD";
      const method = head ? "GET" : (req.method ?? "GET");

      if (method !== "GET" && !sameOrigin(req)) {
        send(res, 403, messagePage("Ditolak", "Permintaan dari asal yang tidak dikenal."));
        return;
      }

      let formCache: Promise<URLSearchParams> | null = null;
      const ctx: Ctx = {
        req,
        res,
        url,
        path: url.pathname,
        method,
        head,
        ip: clientIp(req),
        session: getSession(req),
        form: () => (formCache ??= readForm(req)),
      };

      let handled = false;
      const dash = /^\/([A-Za-z0-9]{8})\/admin(\/.*)?$/.exec(ctx.path);
      if (ctx.path === "/admin" || ctx.path.startsWith("/admin/")) handled = await handleAdmin(ctx);
      else if (dash) handled = await handleMerchant(ctx, dash[1]!, (dash[2] ?? "").replace(/\/$/, ""));
      else handled = await handlePublic(ctx);

      if (!handled && !res.headersSent) send(res, 404, messagePage("Tidak ditemukan", "Alamat ini tidak terdaftar."));
    } catch (err) {
      console.error(err);
      if (!res.headersSent) send(res, 500, messagePage("Terjadi kesalahan", "Coba lagi sebentar lagi."));
      else res.end();
    }
  })();
}).listen(PORT, "0.0.0.0", () => {
  console.log(`Server jalan di ${BASE_URL}`);
  console.log(`Admin:    ${BASE_URL}/admin`);
  console.log(`Merchant: ${BASE_URL}/<token>/admin`);
  if (IS_HTTPS && DB_IS_LOCAL_FILE) console.warn("PERINGATAN: database file lokal akan hilang di hosting gratis. Pakai Turso.");
  if (!SESSION_FIXED) console.warn("Catatan: SESSION_SECRET belum diatur, sesi login hilang tiap restart.");
});
