import type { MenuItem, Merchant } from "../repo.js";
import { esc, layout, rupiah, copyScript } from "./layout.js";

export function claimPage(token: string, error?: string): string {
  return layout(
    "Aktifkan kartu",
    `<div class="card"><h1>Kartu belum diaktifkan</h1>
<p class="muted">Kartu ini belum terhubung ke merchant. Pemilik: masukkan kode klaim pada kartu dan akun merchant dari admin.</p>
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ""}
<form method="post" action="/klaim/${esc(token)}">
<label for="kode">Kode klaim</label>
<input id="kode" name="kode" autocomplete="off" autocapitalize="characters" required placeholder="ABC-DEF">
<label for="u">Username merchant</label>
<input id="u" name="username" autocomplete="username" autocapitalize="none" required>
<label for="p">Password</label>
<input id="p" name="password" type="password" autocomplete="current-password" required>
<div class="actions"><button type="submit">Aktifkan kartu</button></div>
</form></div>`,
    { narrow: true },
  );
}

export function claimSuccessPage(token: string, businessName: string): string {
  return layout(
    "Kartu aktif",
    `<div class="card"><h1 class="ok">Kartu aktif</h1>
<p>Kartu sekarang terhubung ke <strong>${esc(businessName)}</strong>.</p>
<div class="actions"><a class="btn" href="/${esc(token)}/admin">Buka dashboard</a></div></div>`,
    { narrow: true },
  );
}

interface Social {
  label: string;
  icon: string;
  href: string;
}

function socials(m: Merchant): Social[] {
  const h = (v: string, base: string) => (/^https?:\/\//i.test(v) ? v : base + encodeURIComponent(v));
  const out: Social[] = [];
  if (m.instagram) out.push({ label: "Instagram", icon: "📷", href: h(m.instagram, "https://instagram.com/") });
  if (m.tiktok) out.push({ label: "TikTok", icon: "🎵", href: h(m.tiktok, "https://tiktok.com/@") });
  if (m.facebook) out.push({ label: "Facebook", icon: "👍", href: h(m.facebook, "https://facebook.com/") });
  if (m.whatsapp) out.push({ label: "WhatsApp", icon: "💬", href: `https://wa.me/${m.whatsapp}` });
  if (m.website) out.push({ label: "Website", icon: "🌐", href: m.website });
  return out;
}

const baseVars = `:root{color-scheme:light dark;--bg:#f6f7f9;--card:#fff;--text:#16191f;--muted:#5d6675;--line:#dde1e8;--accent:#0b6bcb;--on-accent:#fff}
@media(prefers-color-scheme:dark){:root{--bg:#10141a;--card:#181e27;--text:#e8ecf2;--muted:#9aa5b5;--line:#2b3441;--accent:#5aa6f5;--on-accent:#06121f}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
a{color:var(--accent)}main{max-width:36rem;margin:0 auto;padding:1rem 1rem 3rem}h2{font-size:1.1rem;margin:0 0 .6rem}p{margin:.4rem 0}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:1rem;margin-bottom:1rem}
.muted{color:var(--muted);font-size:.92rem}.mono{font-family:ui-monospace,Consolas,monospace;word-break:break-all}
button{padding:.4rem .8rem;font:inherit;font-weight:600;border:1px solid var(--accent);border-radius:8px;background:transparent;color:var(--accent);cursor:pointer}
a:focus-visible,button:focus-visible,summary:focus-visible{outline:3px solid var(--accent);outline-offset:2px}`;

const pubCss = `<style>${baseVars}
.hero{text-align:center;padding:1.25rem 0 .5rem}
.hero h1{font-size:1.7rem;margin:0}
.promo{border-left:4px solid var(--accent);white-space:pre-line}
.pill{display:flex;align-items:center;gap:.6rem;padding:.75rem 1rem;border:1px solid var(--line);border-radius:12px;background:var(--card);text-decoration:none;color:var(--text);font-weight:600}
.pills{display:grid;gap:.6rem;margin-bottom:1rem}
.menu-item{display:flex;justify-content:space-between;gap:1rem;padding:.6rem 0;border-bottom:1px solid var(--line)}
.menu-item:last-child{border-bottom:0}
.sold{opacity:.55;text-decoration:line-through}
.owner{background:var(--accent);color:var(--on-accent);padding:.5rem 1rem;text-align:center}
.owner a{color:inherit;font-weight:700}
details summary{cursor:pointer;font-weight:600}
.pre{white-space:pre-line}
</style>`;

export function merchantPage(
  m: Merchant,
  menu: MenuItem[],
  opts: { token: string; hasReview: boolean; isOwner: boolean },
): string {
  const groups = new Map<string, MenuItem[]>();
  for (const it of menu) {
    const k = it.category || "Menu";
    groups.set(k, [...(groups.get(k) ?? []), it]);
  }
  const menuHtml = [...groups.entries()]
    .map(
      ([cat, items]) => `<div class="card"><h2>🍽️ ${esc(cat)}</h2>${items
        .map(
          (it) => `<div class="menu-item"><div class="${it.available ? "" : "sold"}"><strong>${esc(it.name)}</strong>${
            it.description ? `<div class="muted">${esc(it.description)}</div>` : ""
          }</div><div>${it.available ? esc(rupiah(it.price)) : "Habis"}</div></div>`,
        )
        .join("")}</div>`,
    )
    .join("");

  const wifi = m.wifi_name || m.wifi_password
    ? `<div class="card"><h2>📶 WiFi</h2>
<p>Jaringan: <strong>${esc(m.wifi_name || "-")}</strong></p>
${
  m.wifi_password
    ? `<details><summary>Tampilkan password</summary><p class="mono">${esc(m.wifi_password)}</p>
<button class="secondary small" type="button" data-copy="${esc(m.wifi_password)}">Salin password</button></details>`
    : ""
}</div>`
    : "";

  const links = socials(m)
    .map((s) => `<a class="pill" href="${esc(s.href)}" target="_blank" rel="noopener noreferrer">${s.icon} ${esc(s.label)}</a>`)
    .join("");
  const review = opts.hasReview
    ? `<a class="pill" href="/${esc(opts.token)}?r=1">⭐ Beri ulasan di Google</a>`
    : "";

  const info =
    m.address || m.hours
      ? `<div class="card">${m.address ? `<p>📍 <span class="pre">${esc(m.address)}</span></p>` : ""}${
          m.hours ? `<p>🕒 <span class="pre">${esc(m.hours)}</span></p>` : ""
        }</div>`
      : "";

  const title = m.business_name || "Halaman merchant";
  const banner = opts.isOwner
    ? `<div class="owner">Anda login sebagai pemilik. <a href="/${esc(opts.token)}/admin">Buka dashboard</a></div>`
    : "";
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>${pubCss}</head><body>${banner}
<main class="narrow">
<div class="hero"><h1>${esc(title)}</h1>${m.description ? `<p class="muted pre">${esc(m.description)}</p>` : ""}</div>
${m.promo_text ? `<div class="card promo"><h2>🎉 Promo</h2><p>${esc(m.promo_text)}</p></div>` : ""}
<div class="pills">${review}${links}</div>
${wifi}${menuHtml}${info}
<p class="muted" style="text-align:center"><a href="/${esc(opts.token)}/admin">Kelola halaman ini</a></p>
</main>${copyScript}</body></html>`;
}

