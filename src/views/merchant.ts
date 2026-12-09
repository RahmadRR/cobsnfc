import { BASE_URL } from "../config.js";
import type { MenuItem, Merchant, Tag } from "../repo.js";
import { chartScript } from "./chart.js";
import { copyScript, esc, flash, layout, shell } from "./layout.js";

// Semua halaman dashboard merchant berada di bawah /<token>/admin
const baseOf = (token: string): string => `/${token}/admin`;

function page(m: Merchant, token: string, active: string, body: string, scripts = ""): string {
  const b = baseOf(token);
  return shell({
    title: `Dashboard - ${m.business_name || m.username}`,
    brand: m.business_name || m.username,
    nav: [
      { href: b, label: "Ringkasan", key: "home" },
      { href: `${b}/profil`, label: "Profil & promosi", key: "profil" },
      { href: `${b}/menu`, label: "Menu", key: "menu" },
      { href: `${b}/akun`, label: "Akun", key: "akun" },
      { href: `/${token}`, label: "Lihat halaman publik", key: "publik" },
    ],
    active,
    body,
    scripts,
    logoutAction: `${b}/logout`,
  });
}

export function loginPage(token: string, error?: string): string {
  return layout(
    "Login merchant",
    `<div class="card"><h1>Login merchant</h1>
<p class="muted">Dashboard kartu <code>${esc(token)}</code></p>
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ""}
<form method="post" action="${baseOf(token)}/login">
<label for="u">Username</label><input id="u" name="username" autocomplete="username" autocapitalize="none" required>
<label for="p">Password</label><input id="p" name="password" type="password" autocomplete="current-password" required>
<div class="actions"><button type="submit">Masuk</button></div>
</form>
<p class="muted">Akun merchant dibuat oleh admin. <a href="/${esc(token)}">Kembali ke halaman publik</a></p></div>`,
    { narrow: true },
  );
}

export function overviewPage(m: Merchant, token: string, tags: Tag[], q: URLSearchParams): string {
  const b = baseOf(token);
  const periods = [
    ["24h", "24 jam"],
    ["7d", "7 hari"],
    ["30d", "30 hari"],
    ["90d", "90 hari"],
    ["all", "Semua"],
  ]
    .map(([k, l]) => `<button class="secondary small" type="button" data-p="${k}" aria-pressed="false">${l}</button>`)
    .join(" ");

  const tagRows = tags
    .map((t) => {
      const url = `${BASE_URL}/${t.token}`;
      return `<tr><td><code>${esc(t.token)}</code></td>
<td><code>${esc(url)}</code> <button class="secondary small" type="button" data-copy="${esc(url)}">Salin</button></td>
<td><a href="${b}/qr/${esc(t.token)}.svg" target="_blank" rel="noopener"><img src="${b}/qr/${esc(t.token)}.svg" width="64" height="64" alt="QR ${esc(t.token)}"></a></td>
<td><a href="${b}/qr/${esc(t.token)}.png" download="qr-${esc(t.token)}.png">PNG</a> · <a href="${b}/qr/${esc(t.token)}.svg" download="qr-${esc(t.token)}.svg">SVG</a><br>
<a href="${b}/qr/${esc(t.token)}.png?type=review" download="qr-ulasan-${esc(t.token)}.png">PNG langsung ke ulasan</a></td></tr>`;
    })
    .join("");

  const body = `<h1>Ringkasan</h1>${flash(q)}
<section id="stats-root" data-api="${b}/api/stats" data-refresh="${b}/api/refresh" data-period="7d">
<div class="actions" style="margin:0 0 1rem"><span class="muted">Periode:</span>${periods}
<button class="small" type="button" id="s-refresh">Ambil data Google sekarang</button></div>
<div class="grid">
<div class="card stat"><span class="muted">Rating Google</span><b id="s-rating">-</b><span class="stars" id="s-stars"></span></div>
<div class="card stat"><span class="muted">Jumlah ulasan</span><b id="s-count">-</b></div>
<div class="card stat"><span class="muted">Kunjungan halaman (tap NFC / scan QR)</span><b id="s-nfc">-</b><span class="muted" id="s-scandays"></span></div>
<div class="card stat"><span class="muted">Klik tombol ulasan Google</span><b id="s-qr">-</b></div>
</div>
<p class="muted" id="s-delta"></p>
<div class="card"><h2>Rating dari waktu ke waktu</h2><div id="c-rating"></div></div>
<div class="card"><h2>Jumlah ulasan</h2><div id="c-count"></div></div>
<div class="card"><h2>Kunjungan dan klik ulasan per hari</h2>
<p class="legend muted"><span><i class="dot" style="background:var(--accent)"></i>Kunjungan</span><span><i class="dot" style="background:var(--ok)"></i>Klik ulasan</span></p>
<div id="c-scans"></div></div>
<div class="card"><h2>Ulasan terbaru</h2><ul class="plain" id="s-reviews"></ul>
<p class="muted">Google hanya mengirim sampai 5 ulasan terbaru lewat Places API.</p></div>
<p class="muted" id="s-status" role="status"></p>
</section>
<div class="card"><h2>Kartu terhubung</h2>
<p class="muted">Chip NFC dan QR berisi alamat yang sama. Scan QR dan tap NFC sama-sama membuka halaman publik, dengan tombol ulasan Google di dalamnya.</p>
${
  tags.length
    ? `<div class="scroll"><table><thead><tr><th>Token</th><th>URL (chip dan QR)</th><th>QR</th><th>Unduh</th></tr></thead><tbody>${tagRows}</tbody></table></div>`
    : `<p>Belum ada kartu terhubung.</p>`
}</div>`;
  return page(m, token, "home", body, copyScript + chartScript);
}

const field = (id: string, label: string, value: string, hint = "", ph = ""): string =>
  `<label for="${id}">${esc(label)}</label><input id="${id}" name="${id}" value="${esc(value)}" placeholder="${esc(ph)}" maxlength="300" autocomplete="off">${
    hint ? `<span class="muted">${esc(hint)}</span>` : ""
  }`;

export function profilePage(m: Merchant, token: string, q: URLSearchParams): string {
  const body = `<h1>Profil &amp; promosi</h1>${flash(q)}
<form method="post" action="${baseOf(token)}/profil">
<div class="card"><h2>Tentang usaha</h2>
${field("business_name", "Nama usaha", m.business_name)}
<label for="description">Deskripsi singkat</label><textarea id="description" name="description" maxlength="600">${esc(m.description)}</textarea>
<label for="address">Alamat</label><textarea id="address" name="address" maxlength="300">${esc(m.address)}</textarea>
<label for="hours">Jam buka</label><textarea id="hours" name="hours" maxlength="300" placeholder="Senin-Jumat 08.00-21.00">${esc(m.hours)}</textarea></div>
<div class="card"><h2>Promosi akun media sosial</h2>
<label for="promo_text">Teks promo (tampil menonjol di halaman publik)</label>
<textarea id="promo_text" name="promo_text" maxlength="500" placeholder="Follow Instagram kami dan dapatkan diskon 10%!">${esc(m.promo_text)}</textarea>
${field("instagram", "Instagram", m.instagram, "Username atau tautan", "@namausaha")}
${field("tiktok", "TikTok", m.tiktok, "Username atau tautan", "@namausaha")}
${field("facebook", "Facebook", m.facebook, "Nama halaman atau tautan")}
${field("whatsapp", "WhatsApp", m.whatsapp, "Contoh: 0812xxxxxxx atau 62812xxxxxxx")}
${field("website", "Website", m.website, "", "https://")}</div>
<div class="card"><h2>WiFi pelanggan</h2>
${field("wifi_name", "Nama WiFi (SSID)", m.wifi_name)}
${field("wifi_password", "Password WiFi", m.wifi_password, "Password tampil di halaman publik setelah pelanggan menekan 'Tampilkan password'.")}</div>
<div class="card"><h2>Ulasan Google</h2>
${field("google_place_id", "Place ID Google", m.google_place_id, "Dipakai untuk tautan ulasan dan grafik rating. Cari lewat Google 'Place ID Finder'.", "ChIJ...")}
${field("review_url", "Tautan ulasan manual (opsional)", m.review_url, "Jika diisi, tombol ulasan memakai tautan ini dan bukan Place ID.", "https://g.page/r/.../review")}</div>
<div class="actions"><button type="submit">Simpan</button></div>
</form>`;
  return page(m, token, "profil", body);
}

export function menuPage(m: Merchant, token: string, items: MenuItem[], q: URLSearchParams): string {
  const b = baseOf(token);
  const rows = items
    .map(
      (it) => `<form method="post" class="card">
<div class="row">
<div><label for="n${it.id}">Nama</label><input id="n${it.id}" name="name" value="${esc(it.name)}" required maxlength="120"></div>
<div><label for="c${it.id}">Kategori</label><input id="c${it.id}" name="category" value="${esc(it.category)}" maxlength="60"></div>
<div><label for="p${it.id}">Harga (Rp)</label><input id="p${it.id}" name="price" type="number" min="0" step="1" value="${it.price}"></div>
</div>
<label for="d${it.id}">Deskripsi</label><input id="d${it.id}" name="description" value="${esc(it.description)}" maxlength="200">
<div class="actions"><label style="margin:0"><input type="checkbox" name="available" value="1"${it.available ? " checked" : ""}> Tersedia</label>
<button type="submit" formaction="${b}/menu/${it.id}/update">Simpan</button>
<button type="submit" class="danger" formaction="${b}/menu/${it.id}/delete" onclick="return confirm('Hapus menu ini?')">Hapus</button></div>
</form>`,
    )
    .join("");
  const body = `<h1>Menu</h1>${flash(q)}
<form method="post" action="${b}/menu/add" class="card"><h2>Tambah menu</h2>
<div class="row">
<div><label for="an">Nama</label><input id="an" name="name" required maxlength="120"></div>
<div><label for="ac">Kategori</label><input id="ac" name="category" maxlength="60" placeholder="Minuman"></div>
<div><label for="ap">Harga (Rp)</label><input id="ap" name="price" type="number" min="0" step="1" value="0"></div>
</div>
<label for="ad">Deskripsi (opsional)</label><input id="ad" name="description" maxlength="200">
<div class="actions"><button type="submit">Tambah</button></div></form>
${rows || '<p class="muted">Belum ada menu.</p>'}`;
  return page(m, token, "menu", body);
}

export function accountPage(m: Merchant, token: string, q: URLSearchParams): string {
  const body = `<h1>Akun</h1>${flash(q)}
<div class="card"><p>Username: <strong>${esc(m.username)}</strong></p>
<form method="post" action="${baseOf(token)}/akun">
<label for="old">Password saat ini</label><input id="old" name="old" type="password" autocomplete="current-password" required>
<label for="new">Password baru (minimal 8 karakter)</label><input id="new" name="new" type="password" autocomplete="new-password" minlength="8" required>
<div class="actions"><button type="submit">Ganti password</button></div></form></div>`;
  return page(m, token, "akun", body);
}
