import { BASE_URL, DB_IS_LOCAL_FILE, GOOGLE_API_KEY, IS_HTTPS, SESSION_FIXED } from "../config.js";
import type { DbTable, Merchant, Tag, TagRow } from "../repo.js";
import { formatClaim } from "../tokens.js";
import { copyScript, esc, flash, layout, shell, type NavItem } from "./layout.js";

const NAV: NavItem[] = [
  { href: "/admin", label: "Ringkasan", key: "home" },
  { href: "/admin/tags", label: "Kartu & QR", key: "tags" },
  { href: "/admin/merchants", label: "Merchant", key: "merchants" },
  { href: "/admin/db", label: "Database", key: "db" },
];

const page = (active: string, title: string, body: string, scripts = ""): string =>
  shell({ title: `Admin - ${title}`, brand: "Admin", nav: NAV, active, body, scripts, logoutAction: "/admin/logout" });

export const nfcUrl = (token: string): string => `${BASE_URL}/${token}`;
export const reviewQrUrl = (token: string): string => `${BASE_URL}/${token}?r=1`;

export function adminLoginPage(error?: string): string {
  return layout(
    "Login admin",
    `<div class="card"><h1>Login admin</h1>
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ""}
<form method="post" action="/admin/login">
<label for="p">Password admin</label><input id="p" name="password" type="password" autocomplete="current-password" required>
<div class="actions"><button type="submit">Masuk</button></div></form></div>`,
    { narrow: true },
  );
}

export function homePage(c: {
  tags: number;
  claimed: number;
  merchants: number;
  scans24: number;
  scans7: number;
}): string {
  const warnings: string[] = [];
  if (IS_HTTPS && DB_IS_LOCAL_FILE)
    warnings.push("Database masih berupa file lokal. Di hosting gratis, data hilang saat server restart. Pakai Turso.");
  if (IS_HTTPS && !SESSION_FIXED) warnings.push("SESSION_SECRET belum diatur, semua orang akan logout tiap server restart.");
  if (!GOOGLE_API_KEY) warnings.push("GOOGLE_PLACES_API_KEY belum diatur: grafik rating hanya bisa memakai data contoh.");
  const body = `<h1>Ringkasan</h1>
<div class="grid">
<div class="card stat"><span class="muted">Kartu</span><b>${c.tags}</b><span class="muted">${c.claimed} terklaim, ${c.tags - c.claimed} belum</span></div>
<div class="card stat"><span class="muted">Merchant</span><b>${c.merchants}</b></div>
<div class="card stat"><span class="muted">Scan 24 jam</span><b>${c.scans24}</b></div>
<div class="card stat"><span class="muted">Scan 7 hari</span><b>${c.scans7}</b></div>
</div>
<div class="card"><h2>Pengaturan server</h2>
<p>URL dasar (isi chip dan QR): <code>${esc(BASE_URL)}</code></p>
<p>Database: ${DB_IS_LOCAL_FILE ? "file lokal" : "remote (Turso)"} · Google API key: ${GOOGLE_API_KEY ? "terpasang" : "belum"}</p>
${warnings.map((w) => `<p class="warn">⚠ ${esc(w)}</p>`).join("")}
<p class="muted">URL dasar yang tertulis di chip dan QR tidak bisa diubah setelah dicetak. Pastikan sudah final.</p></div>
<div class="card"><h2>Cara kerja kartu</h2>
<p>Chip NFC dan QR berisi alamat yang <strong>sama</strong>: <code>/&lt;token&gt;</code> (halaman merchant, ada tombol ulasan Google). Kartu yang belum diklaim menampilkan form klaim.</p>
<p>Dashboard merchant: <code>/&lt;token&gt;/admin</code>. Untuk stiker yang langsung membuka form ulasan Google, pakai QR khusus <code>/&lt;token&gt;?r=1</code>.</p></div>`;
  return page("home", "Ringkasan", body);
}

export function tagsPage(o: {
  rows: TagRow[];
  total: number;
  page: number;
  size: number;
  q: string;
  status: string;
  merchants: Merchant[];
  qs: URLSearchParams;
}): string {
  const pages = Math.max(1, Math.ceil(o.total / o.size));
  const link = (p: number) => {
    const u = new URLSearchParams();
    if (o.q) u.set("q", o.q);
    if (o.status) u.set("status", o.status);
    u.set("page", String(p));
    return `/admin/tags?${u.toString()}`;
  };
  const rows = o.rows
    .map(
      (t) => `<tr><td><a href="/admin/tags/${esc(t.token)}"><code>${esc(t.token)}</code></a></td>
<td>${t.merchant_id ? `<span class="badge on">Terklaim</span>` : `<span class="badge">Belum</span>`}</td>
<td>${esc(t.business_name || t.username || "-")}</td>
<td><code>${esc(formatClaim(t.claim_code))}</code></td>
<td><a href="/admin/qr/${esc(t.token)}.svg" target="_blank" rel="noopener"><img src="/admin/qr/${esc(t.token)}.svg" width="56" height="56" alt="QR ${esc(t.token)}" loading="lazy"></a></td></tr>`,
    )
    .join("");
  const body = `<h1>Kartu &amp; QR</h1>${flash(o.qs)}
<div class="card"><form method="post" action="/admin/tags/generate" class="row">
<div><label for="count">Buat token baru</label><input id="count" name="count" type="number" min="1" max="500" value="5"></div>
<div style="flex:0"><button type="submit">Buat</button></div>
<div style="flex:0"><a class="btn secondary" href="/admin/export.csv">Unduh CSV</a></div></form>
<p class="muted">CSV berisi token, URL chip NFC, URL QR, dan kode klaim untuk cetak massal.</p></div>
<div class="card"><form method="get" action="/admin/tags" class="row">
<div><label for="q">Cari (token, UID, merchant)</label><input id="q" name="q" value="${esc(o.q)}"></div>
<div><label for="st">Status</label><select id="st" name="status">
<option value="">Semua</option><option value="claimed"${o.status === "claimed" ? " selected" : ""}>Terklaim</option><option value="unclaimed"${o.status === "unclaimed" ? " selected" : ""}>Belum diklaim</option></select></div>
<div style="flex:0"><button type="submit">Filter</button></div></form></div>
<div class="card scroll"><table><thead><tr><th>Token</th><th>Status</th><th>Merchant</th><th>Kode klaim</th><th>QR</th></tr></thead>
<tbody>${rows || '<tr><td colspan="5">Tidak ada data.</td></tr>'}</tbody></table>
<div class="pager"><span class="muted">${o.total} kartu · halaman ${o.page}/${pages}</span>
${o.page > 1 ? `<a class="btn secondary small" href="${esc(link(o.page - 1))}">Sebelumnya</a>` : ""}
${o.page < pages ? `<a class="btn secondary small" href="${esc(link(o.page + 1))}">Berikutnya</a>` : ""}</div></div>`;
  return page("tags", "Kartu", body);
}

export function tagDetailPage(t: Tag, merchants: Merchant[], q: URLSearchParams): string {
  const opts =
    `<option value="">- belum diklaim -</option>` +
    merchants
      .map(
        (m) =>
          `<option value="${m.id}"${t.merchant_id === m.id ? " selected" : ""}>${esc(m.business_name || m.username)} (${esc(m.username)})</option>`,
      )
      .join("");
  const nfc = nfcUrl(t.token);
  const qr = reviewQrUrl(t.token);
  const body = `<h1>Kartu <code>${esc(t.token)}</code></h1>${flash(q)}
<div class="grid">
<div class="card"><h2>URL chip NFC dan QR (sama)</h2><p><code>${esc(nfc)}</code></p>
<p><button class="secondary small" type="button" data-copy="${esc(nfc)}">Salin</button> <a class="btn secondary small" href="${esc("/" + t.token)}" target="_blank" rel="noopener">Buka</a></p>
<p class="muted">Dashboard merchant: <a href="${esc("/" + t.token + "/admin")}" target="_blank" rel="noopener"><code>${esc(nfc + "/admin")}</code></a></p></div>
<div class="card"><h2>QR untuk dicetak</h2><p class="muted">Isi QR: <code>${esc(nfc)}</code> (sama dengan chip)</p>
<img src="/admin/qr/${esc(t.token)}.svg" width="180" height="180" alt="QR ${esc(t.token)}">
<p><a href="/admin/qr/${esc(t.token)}.png" download="qr-${esc(t.token)}.png">PNG</a> · <a href="/admin/qr/${esc(t.token)}.svg" download="qr-${esc(t.token)}.svg">SVG</a></p>
<p class="muted">Opsional, QR khusus ulasan: <code>${esc(qr)}</code><br><a href="/admin/qr/${esc(t.token)}.png?type=review" download="qr-ulasan-${esc(t.token)}.png">PNG langsung ke ulasan</a></p></div>
</div>
<form method="post" action="/admin/tags/${esc(t.token)}/update" class="card"><h2>Data kartu</h2>
<p>Kode klaim: <code>${esc(formatClaim(t.claim_code))}</code> · Dibuat: ${esc(t.created_at.slice(0, 10))}${t.claimed_at ? ` · Diklaim: ${esc(t.claimed_at.slice(0, 10))}` : ""}</p>
<label for="m">Merchant</label><select id="m" name="merchant_id">${opts}</select>
<label for="uid">UID chip (opsional)</label><input id="uid" name="uid" value="${esc(t.uid)}" maxlength="40" autocomplete="off">
<div class="actions"><button type="submit">Simpan</button></div></form>
<div class="card"><h2>Tindakan lain</h2><div class="actions">
<form method="post" action="/admin/tags/${esc(t.token)}/regen" class="inline"><button class="secondary" type="submit">Buat kode klaim baru</button></form>
<form method="post" action="/admin/tags/${esc(t.token)}/delete" class="inline" onsubmit="return confirm('Hapus kartu ini? QR dan chip yang sudah dicetak akan menjadi 404.')"><button class="danger" type="submit">Hapus kartu</button></form>
</div></div>
<p><a href="/admin/tags">← Kembali ke daftar</a></p>`;
  return page("tags", `Kartu ${t.token}`, body, copyScript);
}

export function merchantsPage(
  list: (Merchant & { tag_count: number })[],
  q: URLSearchParams,
  created?: { username: string; password: string },
): string {
  const rows = list
    .map(
      (m) => `<tr><td><a href="/admin/merchants/${m.id}">${esc(m.username)}</a></td><td>${esc(m.business_name || "-")}</td>
<td>${m.active ? '<span class="badge on">Aktif</span>' : '<span class="badge">Nonaktif</span>'}</td><td>${m.tag_count}</td>
<td>${m.google_place_id ? "ya" : "-"}</td></tr>`,
    )
    .join("");
  const cred = created ? credentialBox(created.username, created.password) : "";
  const body = `<h1>Merchant</h1>${flash(q)}${cred}
<form method="post" action="/admin/merchants/create" class="card"><h2>Buat akun merchant</h2>
<div class="row">
<div><label for="un">Username</label><input id="un" name="username" required maxlength="40" autocapitalize="none" autocomplete="off" pattern="[A-Za-z0-9._-]{3,40}"></div>
<div><label for="bn">Nama usaha</label><input id="bn" name="business_name" maxlength="120"></div>
<div><label for="pw">Password (kosongkan = acak)</label><input id="pw" name="password" minlength="8" autocomplete="off"></div>
</div>
<div class="actions"><button type="submit">Buat akun</button></div></form>
<div class="card scroll"><table><thead><tr><th>Username</th><th>Nama usaha</th><th>Status</th><th>Kartu</th><th>Place ID</th></tr></thead>
<tbody>${rows || '<tr><td colspan="5">Belum ada merchant.</td></tr>'}</tbody></table></div>`;
  return page("merchants", "Merchant", body, copyScript);
}

function credentialBox(username: string, password: string): string {
  return `<div class="card" style="border-color:var(--ok)"><h2 class="ok">Akun siap diberikan</h2>
<p>Username: <code>${esc(username)}</code></p><p>Password: <code>${esc(password)}</code></p>
<p class="warn">Catat sekarang. Password tidak ditampilkan lagi (hanya disimpan dalam bentuk hash).</p>
<p><button class="secondary small" type="button" data-copy="${esc(`Username: ${username}\nPassword: ${password}`)}">Salin</button></p></div>`;
}

export function merchantDetailPage(
  m: Merchant,
  tags: Tag[],
  q: URLSearchParams,
  created?: { username: string; password: string },
): string {
  const tagRows = tags
    .map((t) => `<tr><td><a href="/admin/tags/${esc(t.token)}"><code>${esc(t.token)}</code></a></td><td><code>${esc(nfcUrl(t.token))}</code></td></tr>`)
    .join("");
  const body = `<h1>${esc(m.business_name || m.username)}</h1>${flash(q)}${created ? credentialBox(created.username, created.password) : ""}
<form method="post" action="/admin/merchants/${m.id}/update" class="card"><h2>Data akun</h2>
<p>Username: <strong>${esc(m.username)}</strong> · <a href="/admin/merchants">← daftar</a></p>
<label for="bn">Nama usaha</label><input id="bn" name="business_name" value="${esc(m.business_name)}" maxlength="120">
<label for="pid">Place ID Google</label><input id="pid" name="google_place_id" value="${esc(m.google_place_id)}" maxlength="200" autocomplete="off">
<label for="ru">Tautan ulasan manual (opsional)</label><input id="ru" name="review_url" value="${esc(m.review_url)}" maxlength="500" autocomplete="off">
<label><input type="checkbox" name="active" value="1"${m.active ? " checked" : ""}> Akun aktif (halaman publik dan login berfungsi)</label>
<div class="actions"><button type="submit">Simpan</button></div></form>
<div class="card"><h2>Password</h2>
<form method="post" action="/admin/merchants/${m.id}/password" class="row">
<div><label for="np">Password baru (kosongkan = acak)</label><input id="np" name="password" minlength="8" autocomplete="off"></div>
<div style="flex:0"><button type="submit">Reset password</button></div></form></div>
<div class="card"><h2>Data rating Google</h2><div class="actions">
<form method="post" action="/admin/merchants/${m.id}/refresh" class="inline"><button class="secondary" type="submit">Ambil data Google sekarang</button></form>
<form method="post" action="/admin/merchants/${m.id}/demo" class="inline"><button class="secondary" type="submit">Buat data contoh 30 hari</button></form></div>
<p class="muted">Data contoh ditandai jelas di dashboard dan diganti otomatis oleh data Google asli.</p></div>
<div class="card scroll"><h2>Kartu terhubung (${tags.length})</h2>
<table><thead><tr><th>Token</th><th>URL chip NFC</th></tr></thead><tbody>${tagRows || '<tr><td colspan="2">Belum ada. Hubungkan lewat halaman detail kartu.</td></tr>'}</tbody></table></div>
<div class="card"><h2>Zona berbahaya</h2>
<form method="post" action="/admin/merchants/${m.id}/delete" onsubmit="return confirm('Hapus merchant beserta menu dan statistiknya? Kartu akan menjadi belum terklaim.')"><button class="danger" type="submit">Hapus merchant</button></form></div>`;
  return page("merchants", m.username, body, copyScript);
}

export function dbPage(counts: { name: DbTable; n: number }[], q: URLSearchParams): string {
  const rows = counts
    .map(
      (c) => `<tr><td><a href="/admin/db/${c.name}">${c.name}</a></td><td>${c.n}</td><td><a href="/admin/db/${c.name}.csv">CSV</a></td></tr>`,
    )
    .join("");
  const body = `<h1>Database</h1>${flash(q)}
<div class="card scroll"><table><thead><tr><th>Tabel</th><th>Baris</th><th>Unduh</th></tr></thead><tbody>${rows}</tbody></table>
<p><a class="btn" href="/admin/backup.json" download="backup.json">Unduh backup lengkap (JSON)</a></p>
<p class="muted">Hash password tidak ikut ditampilkan maupun diekspor. Perubahan data dilakukan lewat halaman Kartu dan Merchant.</p></div>`;
  return page("db", "Database", body);
}

export function dbTablePage(name: DbTable, rows: Record<string, unknown>[], total: number, pageNo: number, size: number): string {
  const cols = rows[0] ? Object.keys(rows[0]) : [];
  const pages = Math.max(1, Math.ceil(total / size));
  const body = `<h1>Tabel ${esc(name)}</h1>
<div class="card scroll"><table><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
<tbody>${
    rows.map((r) => `<tr>${cols.map((c) => `<td>${esc(String(r[c] ?? "").slice(0, 120))}</td>`).join("")}</tr>`).join("") ||
    "<tr><td>Kosong.</td></tr>"
  }</tbody></table>
<div class="pager"><span class="muted">${total} baris · halaman ${pageNo}/${pages}</span>
${pageNo > 1 ? `<a class="btn secondary small" href="/admin/db/${name}?page=${pageNo - 1}">Sebelumnya</a>` : ""}
${pageNo < pages ? `<a class="btn secondary small" href="/admin/db/${name}?page=${pageNo + 1}">Berikutnya</a>` : ""}</div></div>
<p><a href="/admin/db">← Kembali</a></p>`;
  return page("db", name, body);
}
