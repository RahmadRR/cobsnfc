// Skrip klien untuk grafik dashboard merchant. Ditulis tanpa template literal / backslash
// supaya aman berada di dalam string TypeScript. Teks dari pengguna hanya dimasukkan
// lewat textContent, sedangkan SVG dibuat dari angka dan tanggal saja.
export const chartScript = `<script>
(function () {
  var root = document.getElementById("stats-root");
  if (!root) return;
  var period = root.getAttribute("data-period") || "7d";
  var $ = function (id) { return document.getElementById(id); };
  var timer = null;

  function fmt(iso, withTime) {
    var d = new Date(iso);
    return withTime
      ? d.toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
  }
  function ago(iso) {
    var m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (m < 1) return "baru saja";
    if (m < 60) return m + " menit lalu";
    if (m < 1440) return Math.round(m / 60) + " jam lalu";
    return Math.round(m / 1440) + " hari lalu";
  }
  function stars(r) {
    var n = Math.max(0, Math.min(5, Math.round(r)));
    return "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n);
  }
  function signed(n, digits) {
    var v = digits ? n.toFixed(digits) : String(n);
    return (n > 0 ? "+" : "") + v;
  }

  function lineChart(el, pts, key) {
    if (pts.length < 2) { el.textContent = "Belum cukup data untuk grafik pada periode ini."; return; }
    var W = 640, H = 240, L = 46, R = 14, T = 14, B = 30;
    var vals = pts.map(function (p) { return p[key]; });
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    if (min === max) { min -= 0.5; max += 0.5; }
    var pad = (max - min) * 0.15; min -= pad; max += pad;
    if (key === "rating") { min = Math.max(1, min); max = Math.min(5, max); }
    var t0 = Date.parse(pts[0].t), t1 = Date.parse(pts[pts.length - 1].t);
    if (t1 === t0) t1 = t0 + 1;
    function x(t) { return L + (Date.parse(t) - t0) / (t1 - t0) * (W - L - R); }
    function y(v) { return T + (1 - (v - min) / (max - min)) * (H - T - B); }
    var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Grafik">';
    for (var i = 0; i <= 4; i++) {
      var v = min + (max - min) * i / 4, yy = y(v);
      s += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/>';
      s += '<text class="axis" x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + (key === "rating" ? v.toFixed(2) : Math.round(v)) + '</text>';
    }
    var d = pts.map(function (p, i) { return (i ? "L" : "M") + x(p.t).toFixed(1) + " " + y(p[key]).toFixed(1); }).join(" ");
    s += '<path class="line" d="' + d + '"/>';
    if (pts.length <= 80) {
      pts.forEach(function (p) {
        s += '<circle cx="' + x(p.t).toFixed(1) + '" cy="' + y(p[key]).toFixed(1) + '" r="3"><title>' + fmt(p.t, true) + ": " + p[key] + '</title></circle>';
      });
    }
    s += '<text class="axis" x="' + L + '" y="' + (H - 8) + '">' + fmt(pts[0].t, true) + '</text>';
    s += '<text class="axis" x="' + (W - R) + '" y="' + (H - 8) + '" text-anchor="end">' + fmt(pts[pts.length - 1].t, true) + '</text></svg>';
    el.innerHTML = s;
  }

  function barChart(el, days) {
    var W = 640, H = 240, L = 36, R = 10, T = 14, B = 30;
    var max = 1;
    days.forEach(function (d) { max = Math.max(max, d.visits + d.clicks); });
    var bw = (W - L - R) / days.length, ph = H - T - B;
    var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Grafik scan per hari">';
    for (var i = 0; i <= 4; i++) {
      var yy = T + ph - ph * i / 4;
      s += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/>';
      s += '<text class="axis" x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + Math.round(max * i / 4) + '</text>';
    }
    days.forEach(function (d, i) {
      var h1 = d.visits / max * ph, h2 = d.clicks / max * ph, xx = L + i * bw + bw * 0.15, w = bw * 0.7;
      var tip = "<title>" + d.d + ": kunjungan " + d.visits + ", klik ulasan " + d.clicks + "</title>";
      s += '<rect class="b1" x="' + xx.toFixed(1) + '" y="' + (T + ph - h1).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h1.toFixed(1) + '">' + tip + '</rect>';
      s += '<rect class="b2" x="' + xx.toFixed(1) + '" y="' + (T + ph - h1 - h2).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h2.toFixed(1) + '">' + tip + '</rect>';
    });
    s += '<text class="axis" x="' + L + '" y="' + (H - 8) + '">' + days[0].d + '</text>';
    s += '<text class="axis" x="' + (W - R) + '" y="' + (H - 8) + '" text-anchor="end">' + days[days.length - 1].d + '</text></svg>';
    el.innerHTML = s;
  }

  function render(d) {
    var cur = d.current;
    $("s-rating").textContent = cur ? cur.rating.toFixed(1) : "-";
    $("s-stars").textContent = cur ? stars(cur.rating) : "";
    $("s-count").textContent = cur ? String(cur.count) : "-";
    $("s-delta").textContent = cur ? "Perubahan periode ini: rating " + signed(d.deltaRating, 2) + ", ulasan " + signed(d.deltaCount) : "";
    $("s-nfc").textContent = String(d.scans.visits);
    $("s-qr").textContent = String(d.scans.clicks);
    $("s-scandays").textContent = d.scanDays + " hari terakhir";
    lineChart($("c-rating"), d.series, "rating");
    lineChart($("c-count"), d.series, "count");
    barChart($("c-scans"), d.daily);

    var ul = $("s-reviews");
    ul.textContent = "";
    if (!d.reviews.length) {
      var e = document.createElement("li");
      e.className = "muted";
      e.textContent = "Belum ada ulasan yang tersimpan.";
      ul.appendChild(e);
    }
    d.reviews.forEach(function (r) {
      var li = document.createElement("li");
      var st = document.createElement("span");
      st.className = "stars";
      st.textContent = stars(r.rating);
      var who = document.createElement("strong");
      who.textContent = " " + r.author;
      var when = document.createElement("span");
      when.className = "muted";
      when.textContent = r.when ? " · " + r.when : "";
      var tx = document.createElement("p");
      tx.textContent = r.text;
      li.appendChild(st); li.appendChild(who); li.appendChild(when); li.appendChild(tx);
      ul.appendChild(li);
    });

    var st2 = "";
    if (d.source === "google") st2 = "Sumber: Google Places. Data terakhir " + ago(cur.at) + ".";
    else if (d.source === "demo") st2 = "Ini DATA CONTOH, bukan data Google asli. Isi Place ID di Profil dan aktifkan API key untuk data nyata.";
    else if (!d.hasPlaceId) st2 = "Belum ada data. Isi Place ID Google di halaman Profil, atau minta admin membuat data contoh.";
    else if (!d.googleEnabled) st2 = "Server belum memiliki GOOGLE_PLACES_API_KEY, jadi data Google belum bisa diambil.";
    else st2 = d.refreshMessage || "Menunggu data pertama dari Google.";
    if (d.hasPlaceId && d.refreshMessage && d.source !== "none") st2 += " " + d.refreshMessage;
    $("s-status").textContent = st2;

    var btns = root.querySelectorAll("[data-p]");
    for (var i = 0; i < btns.length; i++) btns[i].setAttribute("aria-pressed", btns[i].getAttribute("data-p") === d.period ? "true" : "false");
  }

  function load() {
    fetch(root.getAttribute("data-api") + "?period=" + encodeURIComponent(period), { credentials: "same-origin" })
      .then(function (r) {
        if (r.status === 401) { location.reload(); throw new Error("unauth"); }
        return r.json();
      })
      .then(render)
      .catch(function () { $("s-status").textContent = "Gagal memuat data. Mencoba lagi sebentar lagi."; });
  }

  root.addEventListener("click", function (e) {
    var b = e.target.closest("[data-p]");
    if (b) { period = b.getAttribute("data-p"); load(); return; }
    if (e.target.closest("#s-refresh")) {
      $("s-status").textContent = "Mengambil data terbaru...";
      fetch(root.getAttribute("data-refresh"), { method: "POST", credentials: "same-origin" })
        .then(function (r) { return r.json(); })
        .then(function (j) { load(); if (j && j.message) setTimeout(function () { $("s-status").textContent += " " + j.message; }, 400); })
        .catch(function () { load(); });
    }
  });

  load();
  timer = setInterval(load, 30000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });
})();
</script>`;
