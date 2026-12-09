export const esc = (s: string | number | null | undefined): string =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const rupiah = (n: number): string => "Rp " + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

const css = `
:root{color-scheme:light dark;--bg:#f6f7f9;--card:#fff;--text:#16191f;--muted:#5d6675;--line:#dde1e8;--accent:#0b6bcb;--on-accent:#fff;--bad:#b42318;--ok:#0a7a45;--warn:#9a6700}
@media(prefers-color-scheme:dark){:root{--bg:#10141a;--card:#181e27;--text:#e8ecf2;--muted:#9aa5b5;--line:#2b3441;--accent:#5aa6f5;--on-accent:#06121f;--bad:#ff8a80;--ok:#5fd39a;--warn:#f0c15a}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
a{color:var(--accent)}
main{max-width:64rem;margin:0 auto;padding:1.25rem 1rem 3rem}
main.narrow{max-width:36rem}
h1{font-size:1.45rem;margin:.25rem 0 1rem}
h2{font-size:1.1rem;margin:0 0 .75rem}
p{margin:.5rem 0}
.top{background:var(--card);border-bottom:1px solid var(--line)}
.top .in{max-width:64rem;margin:0 auto;padding:.5rem 1rem;display:flex;gap:.75rem;align-items:center;flex-wrap:wrap}
.top strong{margin-right:.5rem}
.top nav{display:flex;gap:.25rem;flex-wrap:wrap;flex:1}
.top nav a{padding:.4rem .7rem;border-radius:8px;text-decoration:none;color:var(--text)}
.top nav a[aria-current=page]{background:var(--accent);color:var(--on-accent)}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:1.1rem;margin-bottom:1rem}
.grid{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(13rem,1fr));margin-bottom:1rem}
.grid .card{margin:0}
.stat b{display:block;font-size:1.8rem;line-height:1.2}
.muted{color:var(--muted);font-size:.92rem}
.error{color:var(--bad);font-weight:600}
.ok{color:var(--ok);font-weight:600}
.warn{color:var(--warn);font-weight:600}
label{display:block;font-weight:600;margin:.9rem 0 .25rem}
input,select,textarea{width:100%;padding:.6rem .7rem;font:inherit;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--text)}
input[type=checkbox]{width:auto}
textarea{min-height:5rem;resize:vertical}
input:focus-visible,select:focus-visible,textarea:focus-visible,button:focus-visible,a:focus-visible,summary:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.btn,button{display:inline-block;padding:.55rem 1rem;font:inherit;font-weight:600;border:1px solid var(--accent);border-radius:8px;background:var(--accent);color:var(--on-accent);cursor:pointer;text-decoration:none}
.btn.secondary,button.secondary{background:transparent;color:var(--accent)}
.btn.danger,button.danger{background:transparent;color:var(--bad);border-color:var(--bad)}
.btn.small,button.small{padding:.3rem .65rem;font-size:.88rem}
.actions{margin-top:1rem;display:flex;gap:.5rem;flex-wrap:wrap;align-items:center}
.row{display:flex;gap:.75rem;align-items:end;flex-wrap:wrap}
.row>div{flex:1;min-width:9rem}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:.92rem}
th,td{text-align:left;padding:.5rem;border-bottom:1px solid var(--line);vertical-align:middle}
code,.mono{font-family:ui-monospace,Consolas,monospace;font-size:.92em;word-break:break-all}
.badge{display:inline-block;padding:.1rem .55rem;border-radius:99px;font-size:.8rem;font-weight:600;border:1px solid var(--line)}
.badge.on{color:var(--ok);border-color:var(--ok)}
.pager{display:flex;gap:.5rem;align-items:center;margin-top:.75rem}
.chart{width:100%;height:auto}
.chart .grid{stroke:var(--line);stroke-width:1}
.chart .axis{fill:var(--muted);font-size:11px}
.chart .line{fill:none;stroke:var(--accent);stroke-width:2}
.chart circle{fill:var(--accent)}
.chart .b1{fill:var(--accent)}
.chart .b2{fill:var(--ok)}
.legend span{margin-right:1rem}
.dot{display:inline-block;width:.7rem;height:.7rem;border-radius:50%;margin-right:.3rem}
.stars{color:#e8a500;letter-spacing:.1em}
ul.plain{list-style:none;margin:0;padding:0}
ul.plain li{padding:.6rem 0;border-bottom:1px solid var(--line)}
form.inline{display:inline}
`;

export function layout(title: string, body: string, opts: { narrow?: boolean; head?: string } = {}): string {
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title><style>${css}</style>${opts.head ?? ""}</head>
<body><main${opts.narrow ? ' class="narrow"' : ""}>${body}</main></body></html>`;
}

export interface NavItem {
  href: string;
  label: string;
  key: string;
}

export function shell(opts: {
  title: string;
  brand: string;
  nav: NavItem[];
  active: string;
  body: string;
  head?: string;
  scripts?: string;
  logoutAction?: string;
}): string {
  const nav = opts.nav
    .map((n) => `<a href="${esc(n.href)}"${n.key === opts.active ? ' aria-current="page"' : ""}>${esc(n.label)}</a>`)
    .join("");
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(opts.title)}</title><style>${css}</style>${opts.head ?? ""}</head>
<body>
<header class="top"><div class="in"><strong>${esc(opts.brand)}</strong><nav>${nav}</nav>
<form method="post" action="${esc(opts.logoutAction ?? "/admin/logout")}" class="inline"><button class="secondary small" type="submit">Keluar</button></form></div></header>
<main>${opts.body}</main>${opts.scripts ?? ""}</body></html>`;
}

export function flash(q: URLSearchParams): string {
  const ok = q.get("ok");
  const err = q.get("err");
  return (
    (ok ? `<p class="ok" role="status">${esc(ok.slice(0, 300))}</p>` : "") +
    (err ? `<p class="error" role="alert">${esc(err.slice(0, 300))}</p>` : "")
  );
}

export const messagePage = (title: string, message: string, backHref?: string, backLabel = "Kembali"): string =>
  layout(
    title,
    `<div class="card"><h1>${esc(title)}</h1><p>${esc(message)}</p>${
      backHref ? `<p><a class="btn secondary" href="${esc(backHref)}">${esc(backLabel)}</a></p>` : ""
    }</div>`,
    { narrow: true },
  );

export const copyScript = `<script>document.addEventListener("click",function(e){var b=e.target.closest("[data-copy]");if(!b)return;var v=b.getAttribute("data-copy");(navigator.clipboard?navigator.clipboard.writeText(v):Promise.reject()).then(function(){b.textContent="Tersalin"},function(){window.prompt("Salin:",v)})})</script>`;
