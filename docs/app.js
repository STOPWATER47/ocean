/* Ocean Bridge front-end demo.
   Runs on sample data in the browser. The detection review can also call the team's FastAPI server
   (POST /api/observations, then /api/observations/{id}/detect) when it is running. */
(function () {
  "use strict";
  const D = window.OCEAN_DATA;
  const CLS = D.CLASSES;
  const CLS_BY = Object.fromEntries(CLS.map(c => [c.id, c]));
  const STATUSES = [
    ["unobserved", "Not observed"],
    ["candidate", "Candidate"],
    ["verified", "Verified"],
    ["planned", "Planned"],
    ["collected", "Collected"]
  ];
  const ST_LABEL = Object.fromEntries(STATUSES);
  const PCOL = { P0: "var(--p0)", P1: "var(--p1)", P2: "var(--p2)", P3: "var(--p3)" };
  const SCOL = { unobserved: "var(--s-unobserved)", candidate: "var(--s-candidate)", verified: "var(--s-verified)", planned: "var(--s-planned)", collected: "var(--s-collected)" };
  const KEY = "ocean-bridge-v3";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const I18N = window.OCEAN_I18N || {}, PLACES = window.OCEAN_PLACES || {};
  const t = (k, v) => { let x = (S.lang && S.lang !== "en" && I18N[k] && I18N[k][S.lang]) || k; if (v) for (const n in v) x = x.split("{" + n + "}").join(v[n]); return x; };
  const LOC = () => ({ en: "en-GB", ko: "ko-KR", vi: "vi-VN" }[S.lang] || "en-GB");
  /* Heroicons v2 outline 24px (MIT, tailwindlabs/heroicons) */
  const HI = {"photo": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z\"/>", "folder": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M2.25 12.75V12A2.25 2.25 0 0 1 4.5 9.75h15A2.25 2.25 0 0 1 21.75 12v.75m-8.69-6.44-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44Z\"/>", "home": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"m2.25 12 8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25\"/>", "check": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"m4.5 12.75 6 6 9-13.5\"/>", "camera": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z\"/><path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM18.75 10.5h.008v.008h-.008V10.5Z\"/>", "arrow-path": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99\"/>", "truck": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 0 0-10.026 0 1.106 1.106 0 0 0-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12\"/>", "globe-asia-australia": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M12.75 3.03v.568c0 .334.148.65.405.864l1.068.89c.442.369.535 1.01.216 1.49l-.51.766a2.25 2.25 0 0 1-1.161.886l-.143.048a1.107 1.107 0 0 0-.57 1.664c.369.555.169 1.307-.427 1.605L9 13.125l.423 1.059a.956.956 0 0 1-1.652.928l-.679-.906a1.125 1.125 0 0 0-1.906.172L4.5 15.75l-.612.153M12.75 3.031a9 9 0 0 0-8.862 12.872M12.75 3.031a9 9 0 0 1 6.69 14.036m0 0-.177-.529A2.25 2.25 0 0 0 17.128 15H16.5l-.324-.324a1.453 1.453 0 0 0-2.328.377l-.036.073a1.586 1.586 0 0 1-.982.816l-.99.282c-.55.157-.894.702-.8 1.267l.073.438c.08.474.49.821.97.821.846 0 1.598.542 1.865 1.345l.215.643m5.276-3.67a9.012 9.012 0 0 1-5.276 3.67m0 0a9 9 0 0 1-10.275-4.835M15.75 9c0 .896-.393 1.7-1.016 2.25\"/>", "map-pin": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z\"/><path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z\"/>", "moon": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z\"/>", "user-plus": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M18 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0ZM3 19.235v-.11a6.375 6.375 0 0 1 12.75 0v.109A12.318 12.318 0 0 1 9.374 21c-2.331 0-4.512-.645-6.374-1.766Z\"/>", "user-minus": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M22 10.5h-6m-2.25-4.125a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0ZM4 19.235v-.11a6.375 6.375 0 0 1 12.75 0v.109A12.318 12.318 0 0 1 10.374 21c-2.331 0-4.512-.645-6.374-1.766Z\"/>", "arrow-up-tray": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5\"/>", "sun": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z\"/>", "viewfinder-circle": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M7.5 3.75H6A2.25 2.25 0 0 0 3.75 6v1.5M16.5 3.75H18A2.25 2.25 0 0 1 20.25 6v1.5m0 9V18A2.25 2.25 0 0 1 18 20.25h-1.5m-9 0H6A2.25 2.25 0 0 1 3.75 18v-1.5M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z\"/>", "paper-airplane": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M6 12 3.269 3.125A59.769 59.769 0 0 1 21.485 12 59.768 59.768 0 0 1 3.27 20.875L5.999 12Zm0 0h7.5\"/>", "map": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z\"/>", "user-group": "<path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M18 18.72a9.094 9.094 0 0 0 3.741-.479 3 3 0 0 0-4.682-2.72m.94 3.198.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0 1 12 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 0 1 6 18.719m12 0a5.971 5.971 0 0 0-.941-3.197m0 0A5.995 5.995 0 0 0 12 12.75a5.995 5.995 0 0 0-5.058 2.772m0 0a3 3 0 0 0-4.681 2.72 8.986 8.986 0 0 0 3.74.477m.94-3.197a5.971 5.971 0 0 0-.94 3.197M15 6.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 3a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Zm-13.5 0a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Z\"/>"};
  const ic = n => `<svg class="hicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">${HI[n]}</svg>`;
  window.OCEAN_ICON = ic;
  // only accept images the browser read itself (data:image/...) and keep them small enough for localStorage
  const MAX_PHOTO = 6 * 1024 * 1024;
  const safeImg = v => (typeof v === "string" && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v)) ? v : null;
  function readPhoto(f, done) {
    if (!f || !/^image\/(png|jpe?g|webp|gif)$/.test(f.type)) { toast(t("Choose a JPG, PNG, WebP or GIF image.")); return; }
    if (f.size > MAX_PHOTO) { toast(t("Image is too large (max 6 MB).")); return; }
    const rd = new FileReader(); rd.onload = () => { const v = safeImg(rd.result); if (v) done(v); }; rd.readAsDataURL(f);
  }
  // server address typed by staff: http(s) only, no credentials, no path tricks
  function apiBase(v) {
    try { const u = new URL(v); if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null; return u.origin; } catch (e) { return null; }
  }
  const num = (v, d) => (typeof v === "number" && isFinite(v)) ? v : d;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- state ---------- */
  function fresh() {
    const seg = {};
    Object.values(D.regions).forEach(r => r.segments.forEach(s => {
      seg[s.id] = { status: s.status, days: s.days, counts: s.counts ? s.counts.slice() : null };
    }));
    const events = {};
    Object.values(D.events).flat().forEach(e => events[e.id] = { joined: e.joined, me: false });
    return { region: "jeju", seg, tasks: [], proofs: [], events, api: "https://ocean-d5u2.onrender.com", taskNo: 1 };
  }
  let S = fresh();
  try { const saved = JSON.parse(localStorage.getItem(KEY) || "null"); if (saved && saved.seg) { S = Object.assign(fresh(), saved); if (S.api === "http://127.0.0.1:8000") S.api = "https://ocean-d5u2.onrender.com"; } } catch (e) { /* storage blocked: keep memory only */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };
  const UI = { selected: null, filter: "all", cls: "all", review: null, routePick: null, map: null, proof: { before: null, after: null } };

  const region = () => D.regions[S.region];
  const pname = s => (S.lang && S.lang !== "en" && PLACES[s.id] && PLACES[s.id][S.lang]) || s.name;
  const fixAcc = s => { s.access = s.surface === "water" ? "boat" : (s.access === "foot" ? "foot" : "road"); return s; };
  const segs = () => region().segments.map(s => fixAcc(Object.assign({}, s, S.seg[s.id], { name: pname(s) })));
  const segById = id => { for (const r of Object.values(D.regions)) { const s = r.segments.find(x => x.id === id); if (s) return fixAcc(Object.assign({}, s, S.seg[id], { name: pname(s) })); } return null; };
  const total = c => (c || []).reduce((a, b) => a + b, 0);
  function priority(s) {
    if (!s.counts || s.status === "unobserved" || s.status === "collected") return null;
    const score = s.counts.reduce((a, n, i) => a + n * CLS[i].hazard, 0) / 20 + s.days * 1.5; // counts are per segment survey, scaled to one priority unit per 20 hazard points
    return score >= 75 ? "P0" : score >= 50 ? "P1" : score >= 30 ? "P2" : "P3";
  }
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2600); }
  const chip = st => `<span class="chip" data-s="${st}" style="--c:${SCOL[st]}"><i></i>${t(ST_LABEL[st])}</span>`;
  const prioTag = p => p ? `<span class="prio" data-p="${p}">${p}</span>` : `<span class="prio none">n/a</span>`;

  /* ---------- pipeline strip ---------- */
  function renderPipe() {
    const all = segs();
    $("#pipe").innerHTML = STATUSES.map(([k, label]) =>
      `<li data-s="${k}" style="--c:${SCOL[k]}"><b>${all.filter(s => s.status === k).length}</b><small>${t(label)}</small></li>`).join("");
  }

  /* ---------- map helpers ---------- */
  function makeMap(el, opts) {
    if (UI.map) { UI.map.remove(); UI.map = null; }
    if (!window.L) { el.innerHTML = `<div class="map-off">${t("The map could not load. Check the internet connection; everything else on this screen still works.")}</div>`; return null; }
    const r = region();
    const m = L.map(el, { zoomControl: true, attributionControl: true }).setView(r.center, r.zoom);
    // Key-free basemaps: OpenStreetMap for the admin map, Esri gray canvas for the light/dark user maps.
    const kind = (opts && opts.tiles) || "light_all";
    const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/";
    const esriAttr = 'Tiles &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, &copy; OpenStreetMap contributors';
    const layer = /voyager/.test(kind)
      ? ["https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }]
      : [ESRI + (/dark/.test(kind) ? "World_Dark_Gray_Base" : "World_Light_Gray_Base") + "/MapServer/tile/{z}/{y}/{x}", { maxZoom: 16, attribution: esriAttr }];
    // coastline drawn from bundled data under the tiles, so the island shape shows even when tiles are blocked
    const land = (window.OCEAN_LAND || {})[S.region] || [];
    if (land.length && kind !== "none") {
      m.createPane("land"); m.getPane("land").style.zIndex = 150;
      L.polygon(land.map(r => [r.map(([lng, lat]) => [lat, lng])]), { pane: "land", stroke: true, color: "#5C7FA8", weight: 1, fillColor: "#3B4F6B", fillOpacity: 1, interactive: false, fillRule: "nonzero", noClip: true, smoothFactor: 0 }).addTo(m);
      m.getContainer().style.background = "#16263D";
    }
    if (kind !== "none") {
      const tl = L.tileLayer(layer[0], layer[1]).addTo(m);
      // tiles blocked (for example in a preview): zoom out so the bundled coastline reads well
      tl.once("tileerror", () => { if (!m._fellBack && document.body.contains(m.getContainer())) { m._fellBack = true; const z = Math.min(m.getZoom(), S.region === "danang" ? 11 : 10); m.setZoom(z, { animate: false }); } });
    }
    UI.map = m;
    if (opts && opts.fit) setTimeout(() => { if (document.body.contains(m.getContainer())) m.invalidateSize(); }, 50);
    return m;
  }
  function marker(m, s, selected, label) {
    const p = priority(s);
    const color = s.status === "unobserved" ? "#fff" : s.status === "collected" ? "var(--s-collected)" : p ? PCOL[p] : SCOL[s.status];
    const html = label != null
      ? `<div class="mk num">${label}</div>`
      : `<div class="mk ${s.status === "unobserved" ? "unobserved" : ""} ${selected ? "sel" : ""}" style="--c:${color}"></div>`;
    const size = label != null ? 24 : 18;
    return L.marker([s.lat, s.lng], { icon: L.divIcon({ className: "", html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] }), title: s.id + " " + s.name, keyboard: true }).addTo(m);
  }

  /* ---------- 1. priority map ---------- */
  function viewMap() {
    const all = segs();
    if (!UI.selected || !all.find(s => s.id === UI.selected)) {
      const ranked = all.filter(priority).sort((a, b) => "P0P1P2P3".indexOf(priority(a)) - "P0P1P2P3".indexOf(priority(b)) || b.days - a.days);
      UI.selected = (ranked[0] || all[0]).id;
    }
    const list = all.filter(s => UI.filter === "all" || s.status === UI.filter)
      .filter(s => UI.cls === "all" || (s.counts && s.counts[CLS.findIndex(c => c.id === UI.cls)] > 0))
      .sort((a, b) => { const pa = priority(a), pb = priority(b); return (pa ? "P0P1P2P3".indexOf(pa) : 9) - (pb ? "P0P1P2P3".indexOf(pb) : 9) || b.days - a.days; });
    $("#view").innerHTML = `
      <div class="head"><div><h1>${t("Priority map")}</h1><p>${esc(t('Priority comes from how much litter was seen on a segment and how long since the last collection. Segments nobody has checked yet stay "Not observed".'))}</p></div></div>
      <div class="map-wrap">
        <div class="mapbox" id="map"></div>
        <div>
          <div class="filters">
            <select id="fSt" aria-label="${t("Filter by status")}"><option value="all">${t("All statuses")}</option>${STATUSES.map(([k, l]) => `<option value="${k}" ${UI.filter === k ? "selected" : ""}>${t(l)}</option>`).join("")}</select>
            <select id="fCls" aria-label="${t("Filter by litter type")}"><option value="all">${t("All litter types")}</option>${CLS.map(c => `<option value="${esc(c.id)}" ${UI.cls === c.id ? "selected" : ""}>${esc(t(c.short))}</option>`).join("")}</select>
          </div>
          <div class="card detail" id="detail"></div>
          <h2 style="margin-top:14px">${t("{n} segments", { n: list.length })}</h2>
          <div class="seglist">${list.map(s => `<button class="seg" data-seg="${s.id}" aria-pressed="${s.id === UI.selected}">
              ${prioTag(priority(s))}<span><b>${esc(s.name)}</b><small>${t("{id} · {d} days since collection", { id: s.id, d: s.days })}</small></span>${chip(s.status)}</button>`).join("") || `<p class="muted">${t("No segment matches these filters.")}</p>`}</div>
        </div>
      </div>`;
    renderDetail();
    $("#fSt").onchange = e => { UI.filter = e.target.value; viewMap(); };
    $("#fCls").onchange = e => { UI.cls = e.target.value; viewMap(); };
    $$(".seg").forEach(b => b.onclick = () => { UI.selected = b.dataset.seg; viewMap(); });
    const m = makeMap($("#map"), { tiles: "dark_all" });
    if (m) {
      all.forEach(s => marker(m, s, s.id === UI.selected).on("click", () => { UI.selected = s.id; viewMap(); }));
      const sel = all.find(s => s.id === UI.selected);
      if (sel) m.setView([sel.lat, sel.lng], Math.max(region().zoom, m.getZoom()), { animate: false });
    }
  }
  function renderDetail() {
    const s = segById(UI.selected); if (!s) return;
    const p = priority(s), n = total(s.counts), max = Math.max(1, ...(s.counts || [1]));
    const next = {
      unobserved: `<button class="btn primary" data-act="survey">${t("Request drone survey")}</button>`,
      candidate: `<button class="btn primary" data-act="review">${t("Review detections")}</button>`,
      verified: `<button class="btn primary" data-act="route">${t("Plan collection")}</button>`,
      planned: `<button class="btn" data-act="route">${t("Open task")}</button>`,
      collected: `<button class="btn" data-act="survey">${t("Schedule next survey")}</button>`
    }[s.status];
    $("#detail").innerHTML = `
      <div class="row" style="justify-content:space-between"><h2>${esc(s.name)}</h2>${prioTag(p)}</div>
      <p class="meta">${s.id} · ${t(s.surface === "water" ? "Water surface" : "Shore")} · ${t("access by {a}", { a: t(s.access) })}</p>
      <dl class="kv"><dt>${t("Status")}</dt><dd>${chip(s.status)}</dd><dt>${t("Since collection")}</dt><dd class="num">${t("{d} days", { d: s.days })}</dd><dt>${t("Objects seen")}</dt><dd class="num">${s.counts ? t("{n} (detected, then reviewed)", { n }) : t("No observation yet")}</dd></dl>
      ${s.counts ? `<div class="bars">${CLS.map((c, i) => `<div class="bar"><span>${esc(t(c.short))}</span><span class="t"><i style="width:${s.counts[i] / max * 100}%;--c:${c.color}"></i></span><span class="num">${s.counts[i]}</span></div>`).join("")}</div>` : ""}
      <div class="row">${next}</div>`;
    const b = $("#detail [data-act]");
    if (b) b.onclick = () => {
      if (b.dataset.act === "survey") { S.seg[s.id].status = "candidate"; if (!S.seg[s.id].counts) S.seg[s.id].counts = [38, 21, 4, 12, 9]; save(); toast(t("Drone survey requested for {id}. Marked as a candidate.", { id: s.id })); render(); }
      else if (b.dataset.act === "review") { UI.review = null; UI.reviewSeg = s.id; location.hash = "#review"; }
      else { UI.routePick = null; location.hash = "#route"; }
    };
  }

  /* ---------- 2. detection review ---------- */
  function severityOf(dets, days) {
    const kept = dets.filter(d => d.state === "keep");
    const score = Math.min(100, Math.round(kept.reduce((a, d) => a + (CLS_BY[d.cls] || CLS_BY.Other).hazard * 1.6, 0) + days * 1.2));
    const level = score >= 75 ? "critical" : score >= 50 ? "high" : score >= 25 ? "medium" : "low";
    return { score, level, kept };
  }
  const RENDER_API = "https://ocean-d5u2.onrender.com";
  const apiNow = () => apiBase(S.api || "") || RENDER_API;
  const clsOf = x => { const n = String(x && (x.class || x.class_name) || ""); return CLS_BY[n] ? n : "Other"; };
  function toDets(list) {
    return (Array.isArray(list) ? list.slice(0, 300) : []).filter(x => x && Array.isArray(x.box) && x.box.length === 4).map((x, i) => ({
      id: "d" + (i + 1), srv: typeof x.detection_id === "string" ? x.detection_id.slice(0, 64) : null, cls: clsOf(x),
      conf: Math.min(1, Math.max(0, num(x.confidence, 0))), box: x.box.map(v => num(v, 0)), state: "keep" }));
  }
  // load the image first so boxes are placed on its real pixel size
  function imgSize(url) {
    return new Promise(ok => { const im = new Image(); im.onload = () => ok([im.naturalWidth || 1000, im.naturalHeight || 640]); im.onerror = () => ok(null); im.src = url; });
  }
  const segOrFallback = id => (segs().find(s => s.id === id) ? id : UI.reviewSeg);
  async function loadObs(id) {
    const base = apiNow();
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return;
    const tok = UI.loadTok = (UI.loadTok || 0) + 1;
    UI.revMsg = t("Loading…"); viewReview();
    try {
      const r = await fetch(base + "/api/observations/" + encodeURIComponent(id));
      if (!r.ok) throw new Error("HTTP " + r.status);
      const d = await r.json(), o = d.observation || {};
      const img = base + "/uploads/" + encodeURIComponent(id) + ".jpg", sz = await imgSize(img);
      if (tok !== UI.loadTok) return; // a newer request (another segment) replaced this one
      UI.reviewSeg = segOrFallback(o.segment_id);
      UI.review = { seg: UI.reviewSeg, obs: id, surface: o.surface_type === "water" ? "water" : "shore", image: sz ? img : null, size: sz || [1000, 640], dets: toDets(d.detections) };
      UI.revMsg = "";
    } catch (e) { UI.revMsg = t("Could not open this result ({e}).", { e: e.message }); }
    viewReview();
  }
  // show the newest photo of a segment: this session's uploads first, then results stored on the server
  function openSeg(id) {
    const it = UI.batch && [...UI.batch.items].reverse().find(x => x.status === "done" && x.seg === id);
    if (it) { UI.review = { key: it.key, seg: it.seg, obs: it.obs, image: it.image, size: it.size, dets: it.dets }; return viewReview(); }
    const o = (UI.obs || []).find(x => x.has_detection && x.segment_id === id);
    UI.review = null;
    if (o) return loadObs(o.observation_id);
    viewReview();
  }
  async function loadList() {
    const base = apiNow(), ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 70000);
    UI.srv = "checking";
    try {
      const r = await fetch(base + "/api/observations?limit=20", { signal: ctl.signal });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      UI.obs = (Array.isArray(j) ? j : []).filter(o => o && typeof o.observation_id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(o.observation_id));
      UI.srv = "ok";
    } catch (e) { UI.srv = "down"; UI.obs = []; }
    finally { clearTimeout(to); }
    if (location.hash === "#review") {
      if (!UI.review) return openSeg(UI.reviewSeg);
      viewReview();
    }
  }
  /* ---------- batch upload: many drone photos at once, segment picked from photo GPS ---------- */
  const IMG_OK = f => /^image\/(png|jpe?g|webp)$/.test(f.type || "") && f.size <= 20 * 1024 * 1024;
  const geoKm = (a, b) => { const r = x => x * Math.PI / 180, dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng);
    return 2 * 6371 * Math.asin(Math.sqrt(Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2)); };
  const SEG_KM = 3; // a photo further than this from every segment is not assigned automatically
  // read GPS latitude/longitude from a JPEG's EXIF block (drone photos carry it)
  async function exifGps(f) {
    if (!/jpe?g/.test(f.type || "")) return null;
    try {
      const v = new DataView(await f.slice(0, 256 * 1024).arrayBuffer());
      if (v.getUint16(0) !== 0xFFD8) return null;
      let o = 2;
      while (o + 4 < v.byteLength) {
        const mk = v.getUint16(o), len = v.getUint16(o + 2);
        if (mk === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) {
          const T = o + 10, le = v.getUint16(T) === 0x4949, u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le);
          const ifd = (p, want) => { const n = u16(T + p), out = {}; for (let i = 0; i < n; i++) { const e = T + p + 2 + i * 12, tag = u16(e); if (want.includes(tag)) out[tag] = e; } return out; };
          const g = ifd(u32(T + 4), [0x8825])[0x8825]; if (!g) return null;
          const gp = ifd(u32(g + 8), [1, 2, 3, 4]);
          const rat = e => { const p = T + u32(e + 8), q = i => u32(p + i * 8) / (u32(p + i * 8 + 4) || 1); return q(0) + q(1) / 60 + q(2) / 3600; };
          const ref = e => String.fromCharCode(v.getUint8(e + 8));
          if (!gp[2] || !gp[4]) return null;
          const lat = rat(gp[2]) * (gp[1] && ref(gp[1]) === "S" ? -1 : 1), lng = rat(gp[4]) * (gp[3] && ref(gp[3]) === "W" ? -1 : 1);
          return isFinite(lat) && isFinite(lng) && (lat || lng) ? { lat, lng } : null;
        }
        if ((mk & 0xFF00) !== 0xFF00 || mk === 0xFFDA) return null;
        o += 2 + len;
      }
    } catch (e) { /* unreadable EXIF: treat as no GPS */ }
    return null;
  }
  function nearestSeg(gps) {
    let best = null;
    Object.entries(D.regions).forEach(([rk, r]) => r.segments.forEach(s => { const d = geoKm(gps, s); if (!best || d < best.d) best = { id: s.id, rk, d }; }));
    return best && best.d <= SEG_KM ? best : null;
  }
  // collect image files from a drop, walking into folders
  async function dropFiles(dt) {
    const out = [], entries = [...(dt.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (!entries.length) return [...dt.files];
    const walk = ent => new Promise(ok => {
      if (ent.isFile) return ent.file(f => { out.push(f); ok(); }, () => ok());
      const rd = ent.createReader(), all = [];
      const next = () => rd.readEntries(async es => { if (!es.length) { for (const e of all) await walk(e); return ok(); } all.push(...es); next(); }, () => ok());
      next();
    });
    for (const e of entries) await walk(e);
    return out;
  }
  async function addBatch(list) {
    const files = [...list].filter(IMG_OK).slice(0, 500);
    if (!files.length) { UI.revMsg = t("Choose JPG, PNG or WebP images up to 20 MB each."); viewReview(); return; }
    const B = UI.batch = UI.batch || { items: [], running: false };
    for (const f of files) {
      const gps = await exifGps(f), hit = gps && nearestSeg(gps);
      B.items.push({ key: "b" + B.items.length, name: f.name, file: f, gps, seg: hit ? hit.id : UI.reviewSeg, auto: !!hit, status: "queued", dets: [], n: 0 });
    }
    UI.revMsg = ""; viewReview(); runBatch();
  }
  async function batchOne(it) {
    const base = apiNow(), s = segById(it.seg), surf = UI.revSurf || (s.surface === "water" ? "water" : "shore");
    const fd = new FormData();
    fd.append("file", it.file); fd.append("segment_id", s.id); fd.append("surface_type", surf); fd.append("days_since_collection", String(s.days));
    if (it.gps) { fd.append("latitude", String(it.gps.lat)); fd.append("longitude", String(it.gps.lng)); }
    const up = await fetch(base + "/api/observations", { method: "POST", body: fd }), o = await up.json();
    if (!up.ok || !o.observation_id || !/^[A-Za-z0-9_-]{1,64}$/.test(o.observation_id)) throw new Error("HTTP " + up.status);
    const r = await fetch(base + "/api/observations/" + encodeURIComponent(o.observation_id) + "/detect", { method: "POST" }), d = await r.json();
    if (!r.ok) throw new Error("HTTP " + r.status);
    let img = null; try { const u = new URL(String(d.image_url || ""), base); if (/^https?:$/.test(u.protocol)) img = u.href; } catch (e) { img = null; }
    Object.assign(it, { obs: o.observation_id, image: img, size: Array.isArray(d.image_size) ? [num(d.image_size[0], 1000), num(d.image_size[1], 640)] : [1000, 640], dets: toDets(d.detections), status: "done", file: null });
    it.n = it.dets.length;
  }
  async function runBatch() {
    const B = UI.batch; if (!B || B.running) return;
    B.running = true; B.stop = false;
    const worker = async () => { for (;;) { if (B.stop) return; const it = B.items.find(x => x.status === "queued"); if (!it) return;
      it.status = "working"; renderBatch();
      try { await batchOne(it); } catch (e) { it.status = "failed"; it.err = e.message; }
      renderBatch(); } };
    await Promise.all([worker(), worker()]);
    B.running = false; renderBatch(); loadList();
  }
  const keptOf = it => it.dets.filter(d => d.state === "keep");
  function batchHtml() {
    const B = UI.batch; if (!B || !B.items.length) return "";
    const done = B.items.filter(x => x.status === "done" || x.status === "failed").length, fail = B.items.filter(x => x.status === "failed").length;
    const groups = {}; B.items.forEach(it => (groups[it.seg] = groups[it.seg] || []).push(it));
    const open = UI.batchOpen;
    return `<div class="card batch" id="batchCard">
      <div class="b-top"><h3>${t("Photo upload")}</h3><span class="muted">${t("{d} of {n} photos done", { d: done, n: B.items.length })}${fail ? " · " + t("{n} failed", { n: fail }) : ""}</span>
        ${B.running ? `<button class="btn" id="bStop">${t("Stop")}</button>` : fail ? `<button class="btn" id="bRetry">${ic("arrow-path")}${t("Retry failed")}</button>` : ""}</div>
      <div class="b-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${B.items.length}" aria-valuenow="${done}"><i style="width:${done / B.items.length * 100}%"></i></div>
      <ul class="b-groups">${Object.entries(groups).map(([sid, its]) => { const sg = segById(sid), ok = its.filter(x => x.status === "done");
        return `<li><button type="button" class="b-g" data-bg="${esc(sid)}" aria-expanded="${open === sid}"><b>${esc(sid)} ${esc(sg ? sg.name : "")}</b>
          <span class="muted">${t(its.length === 1 ? "{n} photo" : "{n} photos", { n: its.length })}${its.some(x => x.status === "failed") ? " · " + t("{n} failed", { n: its.filter(x => x.status === "failed").length }) : ""}</span><span class="num">${t("{n} objects", { n: ok.reduce((a, x) => a + keptOf(x).length, 0) })}</span></button>
          ${open === sid ? `<ul class="b-items">${its.map(it => `<li><button type="button" data-bi="${it.key}" ${it.status === "done" ? "" : "disabled"} class="${UI.review && UI.review.key === it.key ? "on" : ""}">
            <span class="b-name">${esc(it.name)}</span><span class="muted">${it.auto ? t("GPS") : t("No GPS")}</span>
            <span class="muted">${{ queued: t("Waiting"), working: t("Detecting…"), failed: t("Failed"), done: t("{n} objects", { n: it.n }) }[it.status]}</span></button></li>`).join("")}</ul>` : ""}</li>`; }).join("")}</ul>
      ${B.items.some(x => !x.auto) ? `<p class="muted b-note">${t("Photos without GPS go to the segment selected above.")}</p>` : ""}
    </div>`;
  }
  function bindBatch() {
    const B = UI.batch; if (!B) return;
    const st = $("#bStop"); if (st) st.onclick = () => { B.stop = true; };
    const rt = $("#bRetry"); if (rt) rt.onclick = () => { B.items.forEach(x => { if (x.status === "failed" && x.file) x.status = "queued"; }); runBatch(); };
    $$("[data-bg]").forEach(b => b.onclick = () => { UI.batchOpen = UI.batchOpen === b.dataset.bg ? null : b.dataset.bg; renderBatch(); });
    $$("[data-bi]").forEach(b => b.onclick = () => {
      const it = B.items.find(x => x.key === b.dataset.bi); if (!it || it.status !== "done") return;
      const rk = Object.keys(D.regions).find(k => D.regions[k].segments.some(s => s.id === it.seg));
      if (rk && rk !== S.region) { S.region = rk; save(); }
      UI.reviewSeg = it.seg; UI.revSurf = null;
      UI.review = { key: it.key, seg: it.seg, obs: it.obs, image: it.image, size: it.size, dets: it.dets };
      render();
    });
  }
  function renderBatch() {
    const el = $("#batchCard"); if (!el) return;
    el.outerHTML = batchHtml(); bindBatch();
  }
  const segItems = R => (UI.batch && R.key ? UI.batch.items.filter(x => x.status === "done" && x.seg === R.seg) : []);
  const segPhotos = R => segItems(R).length || 1;
  const segKept = R => { const its = segItems(R); return its.length ? its.flatMap(keptOf) : R.dets.filter(d => d.state === "keep"); };
  function viewReview() {
    const all = segs().filter(s => s.status !== "unobserved");
    if (!UI.reviewSeg || !segs().find(s => s.id === UI.reviewSeg)) UI.reviewSeg = (all.find(s => s.status === "candidate") || all[0] || segs()[0]).id;
    if (UI.review && UI.review.seg !== UI.reviewSeg) UI.review.seg = UI.reviewSeg;
    if (!UI.srv) { UI.srv = "checking"; loadList(); }
    const R = UI.review, s = segById(UI.reviewSeg), sev = R ? severityOf(R.dets, s.days) : null;
    const sevCol = sev ? { low: "var(--p3)", medium: "var(--p2)", high: "var(--p1)", critical: "var(--p0)" }[sev.level] : "";
    const [W, H] = R ? R.size : [1000, 640];
    const surf = UI.revSurf || (s.surface === "water" ? "water" : "shore");
    const srvTxt = { checking: t("Connecting to the detection server… The first connection can take about a minute."), ok: t("Detection server connected"), down: t("Detection server not reachable") }[UI.srv];
    const fmtTime = v => { const d = new Date(v); return isNaN(d) ? "" : d.toLocaleString(LOC(), { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); };
    const pick = `<label class="btn up-btn">${ic("photo")}${t("Choose photos")}<input type="file" id="apiFile" multiple accept="image/jpeg,image/png,image/webp"></label>
      <label class="btn up-btn">${ic("folder")}${t("Choose a folder")}<input type="file" id="apiDir" webkitdirectory multiple></label>`;
    const drop = `<div class="drop up" id="upDrop">${ic("arrow-up-tray")}<span class="muted">${t("No photos for {id} yet.", { id: s.id + " " + s.name })}</span><b>${t("Add drone photos")}</b><span>${t("Drag photos or a whole folder from the drone card here.")}<br>${t("Each photo goes to the nearest segment by its GPS.")}</span><div class="row up-picks">${pick}</div></div>`;
    $("#view").innerHTML = `
      <div class="head"><div><h1>${t("Detection review")}</h1><p>${t("The detector says what it sees and where. A person checks each box: fix the type, drop false positives, merge duplicates. Only approved objects count toward the segment.")}</p></div>
        <label class="f">${t("Segment")}<select id="rSeg">${segs().map(x => `<option value="${x.id}" ${x.id === UI.reviewSeg ? "selected" : ""}>${x.id} ${esc(pname(x))}</option>`).join("")}</select></label></div>
      <div class="srv card"><span class="dot ${UI.srv}"></span><span>${srvTxt}</span>
        <label class="srv-addr"><span class="muted">${t("Server address")}</span><input type="url" id="apiBase" value="${esc(apiNow())}" spellcheck="false"></label>
        <button class="btn" id="srvRe">${ic("arrow-path")}${t("Refresh")}</button></div>
      <div class="review">
        <div>
          <div class="up-row">
            <span class="muted">${t("Surface")}</span><div class="acc" role="radiogroup" aria-label="${t("Surface")}">${["shore", "water"].map(v => `<button type="button" role="radio" aria-checked="${surf === v}" data-surf="${v}">${t(v === "water" ? "Water" : "Shore")}</button>`).join("")}</div>
            ${R || UI.batch ? pick : ""}
            <span class="muted" id="apiMsg">${esc(UI.revMsg || "")}</span></div>
          ${R ? `<div class="stage" id="stage">${R.image ? `<img src="${esc(R.image)}" alt="${t("Drone photo")}">` : ""}
            <div class="boxes">${R.dets.map(d => { const c = (CLS_BY[d.cls] || CLS_BY.Other).color; const [x1, y1, x2, y2] = d.box;
              return `<button class="bx ${d.state === "keep" ? "" : "off"}" data-id="${d.id}" style="--c:${c};left:${x1 / W * 100}%;top:${y1 / H * 100}%;width:${(x2 - x1) / W * 100}%;height:${(y2 - y1) / H * 100}%" aria-label="${esc(d.cls)} ${Math.round(d.conf * 100)}%"><span>${esc(t((CLS_BY[d.cls] || CLS_BY.Other).short))} ${Math.round(d.conf * 100)}</span></button>`; }).join("")}</div>
          </div>` : UI.batch ? "" : drop}
          ${batchHtml()}
          ${UI.obs && UI.obs.length ? `<div class="card obs"><h3>${t("Recent analyses")}</h3><ul>${UI.obs.slice(0, 8).map(o => `<li><button type="button" data-obs="${esc(o.observation_id)}" class="${R && R.obs === o.observation_id ? "on" : ""}" ${o.has_detection ? "" : "disabled"}>
              <b>${esc(String(o.segment_id || "").slice(0, 32))}${segById(o.segment_id) ? " " + esc(segById(o.segment_id).name) : ""}</b><span class="muted">${esc(fmtTime(o.created_at))}</span><span class="muted">${o.has_detection ? t("Detected") : t("Not detected yet")}</span></button></li>`).join("")}</ul></div>` : ""}
        </div>
        <div>
          ${R ? `<div class="card">
            <div class="sev"><div class="ring"><svg viewBox="0 0 74 74" aria-hidden="true"><circle cx="37" cy="37" r="32" fill="none" stroke="var(--paper)" stroke-width="8"/><circle cx="37" cy="37" r="32" fill="none" stroke="${sevCol}" stroke-width="8" stroke-dasharray="${(sev.score / 100 * 201.06).toFixed(1)} 201.06" transform="rotate(-90 37 37)"/></svg><b class="num">${sev.score}</b></div>
              <div><b>${t("{lvl} severity", { lvl: t(sev.level.charAt(0).toUpperCase() + sev.level.slice(1)) })}</b><div class="muted" style="font-size:13.5px">${t("{n} confirmed objects, {d} days since collection. Rule-based score, recalculated as you review.", { n: sev.kept.length, d: s.days })}</div></div></div>
            ${R.dets.length ? `<div class="tscroll"><table class="dets"><thead><tr><th>${t("Type")}</th><th>${t("Conf.")}</th><th>${t("Decision")}</th></tr></thead><tbody>
              ${R.dets.map(d => `<tr class="${d.state === "keep" ? "" : "off"}" data-row="${d.id}"><td><select data-cls="${d.id}" aria-label="Type for ${d.id}">${CLS.map(c => `<option value="${esc(c.id)}" ${c.id === d.cls ? "selected" : ""}>${esc(t(c.short))}</option>`).join("")}</select></td>
                <td class="c">${Math.round(d.conf * 100)}%</td>
                <td><select data-state="${d.id}" aria-label="Decision for ${d.id}"><option value="keep" ${d.state === "keep" ? "selected" : ""}>${t("Confirm")}</option><option value="fp" ${d.state === "fp" ? "selected" : ""}>${t("Not litter")}</option><option value="dup" ${d.state === "dup" ? "selected" : ""}>${t("Duplicate")}</option></select></td></tr>`).join("")}
            </tbody></table></div>` : `<p class="muted">${t("The detector found no litter in this photo.")}</p>`}
            <div class="row" style="margin-top:12px;justify-content:space-between"><span class="muted" style="font-size:13px">${t("{n} removed", { n: R.dets.filter(d => d.state !== "keep").length })}</span>
              <button class="btn accent" id="approve">${ic("check")}${segPhotos(R) > 1 ? t("Approve {n} objects from {p} photos", { n: segKept(R).length, p: segPhotos(R) }) : t("Approve {n} objects", { n: sev.kept.length })}</button></div>
          </div>` : `<div class="card empty-rev">${ic("viewfinder-circle")}<p>${t("Detected objects show up here with their type and confidence. Check each one, then approve.")}</p></div>`}
        </div>
      </div>`;
    $("#rSeg").onchange = e => { UI.reviewSeg = e.target.value; UI.revSurf = null; openSeg(UI.reviewSeg); };
    $("#apiBase").onchange = e => { const b = apiBase(e.target.value.trim()); if (!b) { $("#apiMsg").textContent = t("Enter a server address that starts with http:// or https://."); return; } S.api = b; save(); UI.review = null; loadList(); viewReview(); };
    $("#srvRe").onclick = () => { loadList(); viewReview(); };
    $$("[data-surf]").forEach(b => b.onclick = () => { UI.revSurf = b.dataset.surf; viewReview(); });
    $$("[data-obs]").forEach(b => b.onclick = () => loadObs(b.dataset.obs));
    ["#apiFile", "#apiDir"].forEach(q => { const fi = $(q); if (fi) fi.onchange = () => addBatch(fi.files); });
    const dz = $("#upDrop");
    if (dz) { dz.ondragover = e => { e.preventDefault(); dz.classList.add("over"); }; dz.ondragleave = () => dz.classList.remove("over");
      dz.ondrop = async e => { e.preventDefault(); dz.classList.remove("over"); addBatch(await dropFiles(e.dataTransfer)); }; }
    bindBatch();
    if (!R) return;
    $$("[data-cls]").forEach(sel => sel.onchange = () => { R.dets.find(d => d.id === sel.dataset.cls).cls = sel.value; viewReview(); });
    $$("[data-state]").forEach(sel => sel.onchange = () => { R.dets.find(d => d.id === sel.dataset.state).state = sel.value; viewReview(); });
    $$(".bx").forEach(b => {
      b.onmouseenter = () => { const r = $(`[data-row="${b.dataset.id}"]`); if (r) r.style.background = "var(--sea-soft)"; };
      b.onmouseleave = () => { const r = $(`[data-row="${b.dataset.id}"]`); if (r) r.style.background = ""; };
      b.onclick = () => { const d = R.dets.find(x => x.id === b.dataset.id); d.state = d.state === "keep" ? "fp" : "keep"; viewReview(); };
    });
    $("#approve").onclick = () => {
      const kept = segKept(R);
      const counts = CLS.map(c => kept.filter(d => d.cls === c.id).length);
      Object.assign(S.seg[R.seg], { counts, status: S.seg[R.seg].status === "planned" ? "planned" : "verified" });
      save(); toast(t("{id} verified with {n} objects. It now shows up in Routes & tasks.", { id: R.seg, n: kept.length })); render();
    };
  }
  async function runApi(f) {
    const base = apiNow(), say = m => { UI.revMsg = m; const el = $("#apiMsg"); if (el) el.textContent = m; };
    if (!f) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(f.type || "") || f.size > 20 * 1024 * 1024) { say(t("Choose a JPG, PNG or WebP image up to 20 MB.")); return; }
    say(t("Uploading…"));
    try {
      const s = segById(UI.reviewSeg), fd = new FormData(), surf = UI.revSurf || (s.surface === "water" ? "water" : "shore");
      fd.append("file", f); fd.append("segment_id", s.id); fd.append("surface_type", surf); fd.append("days_since_collection", String(s.days));
      const up = await fetch(base + "/api/observations", { method: "POST", body: fd });
      const o = await up.json();
      if (!up.ok || !o.observation_id || !/^[A-Za-z0-9_-]{1,64}$/.test(o.observation_id)) throw new Error("HTTP " + up.status);
      say(t("Detecting…"));
      const r = await fetch(base + "/api/observations/" + encodeURIComponent(o.observation_id) + "/detect", { method: "POST" });
      const d = await r.json(); if (!r.ok) throw new Error("HTTP " + r.status);
      let img = null; try { const u = new URL(String(d.image_url || ""), base); if (/^https?:$/.test(u.protocol)) img = u.href; } catch (e) { img = null; }
      const sz = Array.isArray(d.image_size) ? [num(d.image_size[0], 1000), num(d.image_size[1], 640)] : (img && await imgSize(img)) || [1000, 640];
      UI.review = { seg: s.id, obs: o.observation_id, surface: surf, image: img, size: sz, dets: toDets(d.detections) };
      UI.revMsg = ""; loadList(); viewReview(); toast(t("Detector found {n} objects.", { n: UI.review.dets.length }));
    } catch (e) {
      say(t("Detection failed ({e}). Check that the detection server is running.", { e: e.message }));
    }
  }

  /* ---------- 3. routes & tasks ---------- */
  const hav = (a, b) => { const R = 6371, t = x => x * Math.PI / 180, dLa = t(b.lat - a.lat), dLo = t(b.lng - a.lng);
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const ROAD = 1.3, KMH = 30, STOP_MIN = 20, CO2_PER_KM = 0.26;
  function tourLen(depot, pts) { let d = 0, p = depot; pts.forEach(x => { d += hav(p, x); p = x; }); return (d + (pts.length ? hav(p, depot) : 0)) * ROAD; }
  function solve(depot, pts) {
    const left = pts.slice(), out = []; let cur = depot;
    while (left.length) { left.sort((a, b) => hav(cur, a) - hav(cur, b)); cur = left.shift(); out.push(cur); }
    let improved = true;
    while (improved) { improved = false;
      for (let i = 0; i < out.length - 1; i++) for (let k = i + 1; k < out.length; k++) {
        const c = out.slice(0, i).concat(out.slice(i, k + 1).reverse(), out.slice(k + 1));
        if (tourLen(depot, c) + 1e-9 < tourLen(depot, out)) { out.splice(0, out.length, ...c); improved = true; }
      } }
    return out;
  }
  const FOOT_MIN = 15; // extra minutes to walk in and carry bags out at a foot-access segment
  // real road route from the free OpenStreetMap router (FOSSGIS OSRM); falls back to the estimate
  async function roadRoute(points) {
    const key = points.map(p => p.lng.toFixed(4) + "," + p.lat.toFixed(4)).join(";");
    UI.roadCache = UI.roadCache || {};
    if (UI.roadCache[key]) return UI.roadCache[key];
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
    try {
      const res = await fetch("https://routing.openstreetmap.de/routed-car/route/v1/driving/" + key + "?overview=full&geometries=geojson", { signal: ctl.signal });
      const j = await res.json();
      if (j.code !== "Ok" || !j.routes || !j.routes[0]) throw new Error("no route");
      const rt = j.routes[0], line = (rt.geometry.coordinates || []).filter(c => Array.isArray(c) && isFinite(c[0]) && isFinite(c[1])).map(c => [c[1], c[0]]);
      return (UI.roadCache[key] = { km: num(rt.distance, 0) / 1000, min: num(rt.duration, 0) / 60, line });
    } finally { clearTimeout(to); }
  }
  function viewRoute() {
    const r = region(), all = segs();
    const ready = all.filter(s => s.status === "verified");
    if (!UI.routePick || UI.routePick.region !== S.region) UI.routePick = { region: S.region, ids: ready.map(s => s.id) };
    const pick = ready.filter(s => UI.routePick.ids.includes(s.id));
    const boat = pick.filter(s => s.access === "boat"), drive = pick.filter(s => s.access !== "boat");
    const order = solve(r.depot, drive), est = tourLen(r.depot, order), base = tourLen(r.depot, drive);
    const foot = order.filter(s => s.access === "foot").length;
    const work = order.length * STOP_MIN + foot * FOOT_MIN;
    const tasks = S.tasks.filter(t => t.region === S.region);
    const ACC = ["road", "foot", "boat"];
    const fmtT = m => `${Math.floor(m / 60)}h ${Math.round(m % 60)}m`;
    $("#view").innerHTML = `
      <div class="head"><div><h1>${esc(t("Routes & tasks"))}</h1><p>${t("Pick verified segments, get a suggested visit order from the depot, then turn it into a task that a person approves and assigns. Weight is entered only after collection, as a measured number.")}</p></div></div>
      <div class="route">
        <div class="card">
          <h2>${t("Verified segments")}</h2>
          <div class="pick">${ready.map(s => `<div class="pk"><label><input type="checkbox" data-pick="${s.id}" ${UI.routePick.ids.includes(s.id) ? "checked" : ""}><span>${esc(s.name)}<br><small>${s.id} · ${t("{n} objects", { n: total(s.counts) })}</small></span></label>
            ${s.surface === "water" ? `<span class="acc-fixed">${t("boat")}</span>` : `<div class="acc" role="radiogroup" aria-label="${t("How to get there")}: ${esc(s.name)}">${["road", "foot"].map(a => `<button type="button" role="radio" aria-checked="${s.access === a}" data-acc="${s.id}" data-v2="${a}">${t(a)}</button>`).join("")}</div>`}</div>`).join("") || `<p class="muted">${t("No verified segments yet. Approve some in Detection review.")}</p>`}</div>
          <div class="stats"><div class="stat"><small>${t("Distance")}</small><b id="rKm">${est.toFixed(1)}</b> km<em id="rSaved">${base - est > 0.05 ? `<br>${t("{n} km shorter", { n: (base - est).toFixed(1) })}` : ""}</em></div>
            <div class="stat"><small>${t("Time")}</small><b id="rTime">${fmtT(est / KMH * 60 + work)}</b></div>
            <div class="stat"><small>${t("Vehicle CO₂")}</small><b id="rCo2">${(est * CO2_PER_KM).toFixed(1)}</b> kg</div></div>
          <p class="note" id="rSrc">${order.length ? t("Checking road route…") : ""}</p>
          <ol class="order"><li class="depot"><span>${esc(t(r.depot.name))}</span><span></span></li>${order.map(s => `<li><span>${esc(s.name)}</span><small class="muted">${t(s.access)}</small></li>`).join("")}</ol>
          ${boat.length ? `<div class="boatnote"><b>${t("By boat, not on the truck route")}</b><span>${boat.map(s => esc(s.name)).join(", ")}</span></div>` : ""}
          <p class="note" id="rNote">${esc(t('Estimate: straight-line distance × {r} for roads, {k} km/h, {m} min per stop, {c} kg CO₂ per km. "Shorter" compares with visiting in ID order.', { r: ROAD, k: KMH, m: STOP_MIN, c: CO2_PER_KM }))}${foot ? " " + esc(t("Foot access adds {m} min per stop.", { m: FOOT_MIN })) : ""}</p>
          <div class="row" style="margin-top:12px"><button class="btn accent" id="mkTask" ${pick.length ? "" : "disabled"}>${t("Create task for {n} stops", { n: pick.length })}</button></div>
        </div>
        <div>
          <div class="mapbox" id="rmap"></div>
          <div class="legend">${[["var(--p0)", "P0"], ["var(--p1)", "P1"], ["var(--p2)", "P2"], ["var(--p3)", "P3"], ["var(--s-collected)", t("Collected")]].map(([c, l]) => `<span><i style="--c:${c}"></i>${esc(l)}</span>`).join("")}<span><i class="hollow"></i>${t("Not observed")}</span><span><i class="num1">1</i>${t("Visit order")}</span><span><i class="dep">D</i>${t("Depot")}</span></div>
          <div class="card" style="margin-top:14px">
            <h2>${t("Tasks in {r}", { r: esc(t(r.name)) })}</h2>
            ${tasks.length ? `<div class="tscroll"><table class="tasks"><thead><tr><th>${t("Task")}</th><th>${t("Stops")}</th><th>${t("Assigned to")}</th><th>${t("Status")}</th><th>${t("Measured kg")}</th><th></th></tr></thead><tbody>
              ${tasks.map(tk => `<tr><td><b>${tk.id}</b><br><small class="muted">${tk.km.toFixed(1)} km</small></td><td>${tk.segs.join(", ")}</td>
                <td><input type="text" data-who="${tk.id}" value="${esc(tk.who)}" placeholder="${t("Names")}" ${tk.status === "collected" ? "disabled" : ""}></td>
                <td class="st">${tk.status === "collected" ? chip("collected") : chip("planned")}</td>
                <td>${tk.status === "collected" ? `<b class="num">${tk.kg}</b>` : `<input type="number" min="0" step="0.1" data-kg="${tk.id}" placeholder="${t("e.g. 12.4")}" style="width:90px">`}</td>
                <td>${tk.status === "collected" ? "" : `<button class="btn sm primary" data-done="${tk.id}">${t("Mark collected")}</button>`}</td></tr>`).join("")}</tbody></table></div>`
              : `<p class="muted">${t("No tasks yet.")}</p>`}
          </div>
        </div>
      </div>`;
    let roadKm = null;
    $$("[data-pick]").forEach(c => c.onchange = () => { const ids = UI.routePick.ids; c.checked ? ids.push(c.dataset.pick) : ids.splice(ids.indexOf(c.dataset.pick), 1); viewRoute(); });
    $$("[data-acc]").forEach(b => b.onclick = () => { const v = b.dataset.v2; if (!["road", "foot"].includes(v) || !S.seg[b.dataset.acc] || b.getAttribute("aria-checked") === "true") return; S.seg[b.dataset.acc].access = v; save(); viewRoute(); });
    const btn = $("#mkTask"); if (btn) btn.onclick = () => {
      const id = "T-" + String(S.taskNo++).padStart(3, "0");
      S.tasks.push({ id, region: S.region, segs: order.concat(boat).map(s => s.id), km: roadKm ?? est, who: "", status: "planned", kg: null });
      pick.forEach(s => S.seg[s.id].status = "planned"); UI.routePick = null; save(); toast(t("{id} created. Assign people, then mark it collected after the clean-up.", { id })); render();
    };
    $$("[data-who]").forEach(i => i.onchange = () => { S.tasks.find(x => x.id === i.dataset.who).who = i.value; save(); });
    $$("[data-done]").forEach(b => b.onclick = () => {
      const tk = S.tasks.find(x => x.id === b.dataset.done), kg = parseFloat($(`[data-kg="${tk.id}"]`).value);
      if (!tk.who.trim()) { toast(t("Assign at least one person first.")); return; }
      if (!(kg > 0)) { toast(t("Enter the measured weight in kg.")); return; }
      tk.status = "collected"; tk.kg = kg; tk.segs.forEach(id => Object.assign(S.seg[id], { status: "collected", days: 0 }));
      save(); toast(t("{id} collected: {kg} kg measured.", { id: tk.id, kg })); render();
    });
    const m = makeMap($("#rmap"), { tiles: "dark_all" });
    if (m) {
      const dep = L.marker([r.depot.lat, r.depot.lng], { icon: L.divIcon({ className: "", html: `<div class="mk dep">D</div>`, iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(m);
      dep.bindTooltip(t(r.depot.name));
      all.filter(s => !order.includes(s)).forEach(s => marker(m, s, false));
      order.forEach((s, i) => marker(m, s, false, i + 1).bindTooltip(s.name));
      if (order.length) {
        const pts = [r.depot, ...order, r.depot];
        const straight = L.polyline(pts.map(p => [p.lat, p.lng]), { color: "#FFFFFF", weight: 2.5, opacity: .85, dashArray: "6 7" }).addTo(m);
        m.fitBounds(straight.getBounds(), { padding: [30, 30], animate: false });
        const stamp = (UI.routeStamp = (UI.routeStamp || 0) + 1);
        roadRoute(pts).then(rd => {
          if (stamp !== UI.routeStamp || !document.body.contains(m.getContainer())) return;
          roadKm = rd.km;
          if (rd.line.length > 1) { straight.remove(); L.polyline(rd.line, { color: "#FFFFFF", weight: 3.5, opacity: .9 }).addTo(m); }
          $("#rKm").textContent = rd.km.toFixed(1); $("#rSaved").textContent = "";
          $("#rTime").textContent = fmtT(rd.min + work);
          $("#rCo2").textContent = (rd.km * CO2_PER_KM).toFixed(1);
          $("#rSrc").textContent = t("Road distance and drive time from OpenStreetMap routing.");
          $("#rNote").textContent = t("Drive time from the router, plus {m} min per stop.", { m: STOP_MIN }) + (foot ? " " + t("Foot access adds {m} min per stop.", { m: FOOT_MIN }) : "") + " " + t("CO₂ uses {c} kg per km.", { c: CO2_PER_KM });
        }).catch(() => { if (stamp === UI.routeStamp && $("#rSrc")) $("#rSrc").textContent = t("Road routing is not reachable, so this is a straight-line estimate."); });
      }
    }
  }


  /* ---------- 4. citizen clean-ups (user app: dark / light) ---------- */
  const KIND = { beach: ["Beach", "var(--k-beach)"], boat: ["Sea", "var(--k-sea)"], river: ["River", "var(--k-sea)"], rocky: ["Rocky shore", "var(--k-rock)"] };
  const kname = k => t(KIND[k][0]);
  /* Illustrated persona avatars, drawn from the initials (no real photos). */
  const SKIN = ["#F5D0B5", "#E8B48F", "#C98C63", "#A8714B", "#7A4E33", "#F2C9A0"];
  const HAIR = ["#1E1A18", "#3B2A20", "#6B4428", "#A0682F", "#D9B36C", "#2B2B3A", "#8C3B2F"];
  const SHIRT = ["#C6F36B", "#FF9A3C", "#8FD3FF", "#FFB4C8", "#B9A7FF", "#F2F2EE", "#2F6B5A"];
  const BG = ["#F3E2C7", "#CFE8F7", "#F8D5DE", "#D9F0D2", "#E6DDF8", "#FFE7B8", "#D6E4E1"];
  function face(t) {
    let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const pick = (a, k) => a[(h >>> k) % a.length], style = (h >>> 3) % 4, glasses = (h >>> 11) % 5 === 0;
    const sk = pick(SKIN, 1), hr = pick(HAIR, 5), sh = pick(SHIRT, 9), bg = pick(BG, 13);
    const hair = [
      `<path d="M10 19c0-7 4.5-11 10-11s10 4 10 11c-2-3-5-5-10-5s-8 2-10 5z" fill="${hr}"/>`,
      `<path d="M9 22c0-9 5-13 11-13s11 4 11 13v8c-1-5-2-9-3-12-3 2-7 3-12 2-2 2-4 6-4 10z" fill="${hr}"/>`,
      `<circle cx="20" cy="7.5" r="4" fill="${hr}"/><path d="M10.5 19c0-6.5 4-10 9.5-10s9.5 3.5 9.5 10c-2.5-3-5.5-4.5-9.5-4.5s-7 1.5-9.5 4.5z" fill="${hr}"/>`,
      `<path d="M9.5 17c1-5 5-8 10.5-8s9.5 3 10.5 8z" fill="${sh}"/><rect x="8" y="15.5" width="24" height="3" rx="1.5" fill="${sh}"/>`
    ][style];
    return `<svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="${bg}"/>
      <path d="M6 40c1-8 7-12 14-12s13 4 14 12z" fill="${sh}"/><rect x="17" y="24" width="6" height="6" rx="2" fill="${sk}"/>
      <ellipse cx="20" cy="19" rx="8" ry="9" fill="${sk}"/>${hair}
      <circle cx="17" cy="19.5" r="1" fill="#1E1A18"/><circle cx="23" cy="19.5" r="1" fill="#1E1A18"/>
      ${glasses ? `<g fill="none" stroke="#1E1A18" stroke-width=".8"><circle cx="17" cy="19.5" r="2.3"/><circle cx="23" cy="19.5" r="2.3"/><path d="M19.3 19.5h1.4"/></g>` : ""}
      <path d="M17.5 23.2c1.5 1.2 3.5 1.2 5 0" stroke="#8A4B3A" stroke-width="1" fill="none" stroke-linecap="round"/></svg>`;
  }
  const av = (t, me) => me && UI.myPhoto
    ? `<span class="av me"><img src="${esc(safeImg(UI.myPhoto) || "")}" alt="You"></span>`
    : `<span class="av${me ? " me" : ""}" title="${me ? "You" : ""}">${me ? `<b>ME</b>` : face(t)}</span>`;
  const people = e => (S.events[e.id].me ? ["ME"] : []).concat(e.people);
  const hh = h => String(Math.floor(h)).padStart(2, "0") + ":" + (h % 1 ? "30" : "00");
  const dlabel = d => new Date(d + "T00:00:00").toLocaleDateString(LOC(), { weekday: "short", day: "numeric", month: "short" });
  function viewCitizen() {
    const evs = D.events[S.region], proofs = S.proofs.filter(p => p.region === S.region);
    if (!UI.ev || !evs.find(e => e.id === UI.ev)) UI.ev = evs[0].id;
    const sel = evs.find(e => e.id === UI.ev), selSeg = segById(sel.seg), st = S.events[sel.id];
    const mine = proofs.filter(p => p.status === "approved").length * 10;
    const board = D.leaders[S.region].map(([n, a, pts]) => [n, a, pts + (n === "Ocean Bridge team" ? mine : 0)]).sort((a, b) => b[2] - a[2]);
    const joinedTotal = evs.reduce((a, e) => a + S.events[e.id].joined, 0), myCount = evs.filter(e => S.events[e.id].me).length;
    const dates = [...new Set(evs.map(e => e.date))].sort(), H0 = 6, H1 = 18, span = H1 - H0;
    $("#view").innerHTML = `
      <div class="u">
        <div class="u-top">
          <div><h1>${t("Clean-ups near you")}</h1><p>${t("Pick a clean-up near you, join with one tap, and send before/after photos for points.")}</p></div>
          <div class="row"><label class="u-me">${av("ME", true)}<span>${ic("camera")}${t(UI.myPhoto ? "Change my photo" : "Add my photo")}</span><input type="file" accept="image/*" id="myPhoto"></label></div>
        </div>
        <div class="u-stats">
          <div class="u-card"><small>${t("Clean-ups this week")}</small><b class="num">${evs.length}</b><span>${esc(t(region().name))}</span></div>
          <div class="u-card"><small>${t("People joined")}</small><b class="num">${joinedTotal}</b><span>${t("across all clean-ups")}</span></div>
          <div class="u-card hi"><small>${t("Your clean-ups")}</small><b class="num">${myCount}</b><span>${t("{n} points from proofs", { n: mine })}</span></div>
        </div>
        <div class="u-grid">
          <div class="u-card tl">
            <div class="row" style="justify-content:space-between"><h2>${t("Clean-up timeline")}</h2><span class="u-muted">${t("{a} to {b}", { a: hh(H0), b: hh(H1) })}</span></div>
            <div class="tl-body">
              ${dates.map(d => `<div class="tl-row"><span class="tl-d">${dlabel(d)}</span><div class="tl-lane">${[0, 1, 2, 3, 4, 5, 6].map(g => `<i class="tl-g" style="left:${g / 6 * 100}%"></i>`).join("")}
                ${evs.filter(e => e.date === d).map(e => { const ps = people(e), k = KIND[e.kind];
                  return `<button class="pill${e.id === UI.ev ? " on" : ""}" data-ev="${e.id}" style="--c:${k[1]};left:${(e.start - H0) / span * 100}%;width:${(e.end - e.start) / span * 100}%" title="${esc(segById(e.seg).name)}, ${t("{a} to {b}", { a: hh(e.start), b: hh(e.end) })}">
                    <span class="stack">${ps.slice(0, (e.end - e.start) >= 3 ? 4 : 2).map(t => av(t, t === "ME")).join("")}</span><span class="cnt">${S.events[e.id].joined}</span></button>`; }).join("")}
              </div></div>`).join("")}
              <div class="tl-axis">${[6, 8, 10, 12, 14, 16, 18].map(h => `<span style="left:${(h - H0) / span * 100}%">${h}</span>`).join("")}</div>
            </div>
            <div class="tl-legend">${[["beach", "Beach"], ["boat", "Sea or river"], ["rocky", "Rocky shore"]].map(([k, l]) => `<span><i style="--c:${KIND[k][1]}"></i>${t(l)}</span>`).join("")}<span class="u-muted" style="margin-left:auto">${t("Total {n}", { n: joinedTotal })}</span></div>
          </div>
          <div class="u-card mapc">
            <div class="mapbox u-map" id="umap"></div>
            <div class="evd">
              <div class="row" style="justify-content:space-between"><h2>${esc(selSeg.name)}</h2><span class="tag" style="--c:${KIND[sel.kind][1]}">${kname(sel.kind)}</span></div>
              <p class="u-muted">${dlabel(sel.date)} · ${t("{a} to {b}", { a: hh(sel.start), b: hh(sel.end) })} · ${esc(sel.host)}</p>
              <div class="row"><span class="stack big">${people(sel).slice(0, 6).map(t => av(t, t === "ME")).join("")}</span><span class="u-muted num">${t("{a} of {b} joined", { a: st.joined, b: sel.spots })}</span></div>
              <div class="meter u-meter"><i style="width:${Math.min(100, st.joined / sel.spots * 100)}%"></i></div>
              <button class="u-btn${st.me ? " ghost" : ""}" data-join="${sel.id}" ${!st.me && st.joined >= sel.spots ? "disabled" : ""}>${ic(st.me ? "user-minus" : "user-plus")}${t(st.me ? "Leave this clean-up" : "Join this clean-up")}</button>
            </div>
          </div>
        </div>
        <div class="u-grid two">
          <div class="u-card">
            <h2>${t("Send your proof")}</h2>
            <label class="f u-f">${t("Clean-up")}<select id="pEv">${evs.map(e => `<option value="${e.id}" ${e.id === UI.ev ? "selected" : ""}>${esc(segById(e.seg).name)}, ${dlabel(e.date)}</option>`).join("")}</select></label>
            <div class="proof">
              <div class="drop">${UI.proof.before ? `<img src="${esc(safeImg(UI.proof.before) || "")}" alt="">` : t("Before photo") + "<br>" + t("tap to choose")}<input type="file" accept="image/*" data-ph="before" aria-label="Before photo"></div>
              <div class="drop">${UI.proof.after ? `<img src="${esc(safeImg(UI.proof.after) || "")}" alt="">` : t("After photo") + "<br>" + t("tap to choose")}<input type="file" accept="image/*" data-ph="after" aria-label="After photo"></div>
            </div>
            <div class="row" style="margin-top:12px;align-items:flex-end"><label class="f u-f">${t("Bags filled")}<input type="number" id="pBags" min="1" value="2" style="width:90px"></label>
              <button class="u-btn" id="pSend" ${UI.proof.before && UI.proof.after ? "" : "disabled"}>${ic("paper-airplane")}${t("Send for review")}</button></div>
            <p class="u-muted" style="font-size:13px;margin:8px 0 0">${t("Photos are saved in this browser only.")}</p>
          </div>
          <div class="u-card">
            <h2>${t("Leaderboard")}</h2>
            <ol class="lb">${board.map(([n, a, pts], i) => `<li><b class="r">${i + 1}</b>${n === "Ocean Bridge team" ? av("ME", true) : av(a)}<span>${esc(t(n))}</span><b class="num">${pts}</b></li>`).join("")}</ol>
            <p class="u-muted" style="font-size:13px;margin:10px 0 0">${t("10 points per approved proof. Rewards such as local vouchers are a service idea; funding and partners are not set.")}</p>
          </div>
        </div>
        <details class="u-card staff"${proofs.some(p => p.status === "pending") ? " open" : ""}><summary>${t("Staff: proof review ({n} waiting)", { n: proofs.filter(p => p.status === "pending").length })}</summary>
          ${proofs.length ? `<div class="tscroll"><table class="queue"><thead><tr><th>${t("Clean-up")}</th><th>${t("Bags")}</th><th>${t("Status")}</th><th></th></tr></thead><tbody>${proofs.slice().reverse().map(p => `<tr><td>${esc(segById(p.seg).name)}<br><small class="u-muted">${esc(p.at)}</small></td><td class="num">${p.bags}</td><td>${t(p.status === "pending" ? "Waiting" : p.status === "approved" ? "Approved" : "Rejected")}</td>
            <td>${p.status === "pending" ? `<div class="row"><button class="u-btn sm" data-ok="${p.id}">${t("Approve")}</button><button class="u-btn sm ghost" data-no="${p.id}">${t("Reject")}</button></div>` : ""}</td></tr>`).join("")}</tbody></table></div>` : `<p class="u-muted">${t("No proofs sent yet.")}</p>`}
        </details>
      </div>`;
    $("#myPhoto").onchange = e => readPhoto(e.target.files[0], v => { UI.myPhoto = v; viewCitizen(); });
    $$("[data-ev]").forEach(b => b.onclick = () => { UI.ev = b.dataset.ev; viewCitizen(); });
    $$("[data-join]").forEach(b => b.onclick = () => { const x = S.events[b.dataset.join]; x.me = !x.me; x.joined += x.me ? 1 : -1; save(); toast(t(x.me ? "You joined. See you on the beach!" : "You left this clean-up.")); viewCitizen(); });
    $$("[data-ph]").forEach(inp => inp.onchange = () => { const k = inp.dataset.ph; if (k !== "before" && k !== "after") return; readPhoto(inp.files[0], v => { UI.proof[k] = v; viewCitizen(); }); });
    $("#pSend").onclick = () => {
      const e = evs.find(x => x.id === $("#pEv").value);
      S.proofs.push({ id: "P" + Date.now(), region: S.region, seg: e.seg, bags: Math.max(1, parseInt($("#pBags").value, 10) || 1), status: "pending", at: new Date().toLocaleString() });
      UI.proof = { before: null, after: null }; save(); toast(t("Proof sent. Staff will check it.")); viewCitizen();
    };
    $$("[data-ok]").forEach(b => b.onclick = () => { S.proofs.find(p => p.id === b.dataset.ok).status = "approved"; save(); toast(t("Approved: +10 points for Ocean Bridge team.")); viewCitizen(); });
    $$("[data-no]").forEach(b => b.onclick = () => { S.proofs.find(p => p.id === b.dataset.no).status = "rejected"; save(); viewCitizen(); });
    const m = makeMap($("#umap"), { tiles: "dark_all" });
    if (m) {
      evs.forEach(e => { const g = segById(e.seg), ps = people(e), on = e.id === UI.ev;
        L.marker([g.lat, g.lng], { icon: L.divIcon({ className: "", html: `<div class="pin${on ? " on" : ""}" style="--c:${KIND[e.kind][1]}">${av(ps[0], ps[0] === "ME")}<b>${S.events[e.id].joined}</b></div>`, iconSize: [64, 34], iconAnchor: [17, 17] }), title: g.name })
          .addTo(m).on("click", () => { UI.ev = e.id; viewCitizen(); }); });
      m.setView([selSeg.lat, selSeg.lng], region().zoom, { animate: false });
    }
  }

  /* ---------- 0. overview ---------- */
  function viewHome() {
    const here = segs();
    const seen = here.filter(x => x.counts && x.status !== "unobserved");
    const objs = seen.reduce((a, x) => a + total(x.counts), 0);
    const joined = D.events[S.region].reduce((a, e) => a + S.events[e.id].joined, 0);
    const rank = x => "P0P1P2P3".indexOf(priority(x));
    const hot = here.filter(priority).sort((a, b) => rank(a) - rank(b) || b.days - a.days);
    // chart: objects per segment this week, and a sample of last week
    const raw = here.map(x => x.counts ? total(x.counts) : 0);
    const smooth = a => a.map((v, k) => (a[k - 1] ?? v) * .25 + v * .5 + (a[k + 1] ?? v) * .25);
    const now = smooth(raw), last = smooth(raw.map((v, k) => Math.max(0, v * .72 + ((k * 37) % 7) - 3)));
    $("#view").innerHTML = `
      <section class="hm">
        <svg class="hm-defs" aria-hidden="true" focusable="false"><defs>
          <filter id="soft" x="-2%" y="-50%" width="104%" height="200%"><feGaussianBlur stdDeviation=".22"/></filter><filter id="fine"><feGaussianBlur stdDeviation=".03"/></filter>
        </defs></svg>
        <svg class="hm-water" viewBox="0 -8 100 16" preserveAspectRatio="none" aria-hidden="true"></svg>
        <div class="hm-word" aria-label="CLEANUP"><span class="a" aria-hidden="true">CLEANUP</span><span class="b" aria-hidden="true">CLEANUP</span></div>
        <svg class="hm-wave" viewBox="0 -8 100 16" preserveAspectRatio="none" aria-hidden="true"></svg>
        <img class="hm-fish" src="img/clownfish.webp" alt="" width="360" height="303">
        <div class="hm-bub" aria-hidden="true">${[[54, 4.2, 0.5, 0], [56.5, 6.5, 0.35, 1.6], [61, 5.4, 0.28, 3.1], [48, 8, 0.4, 2.2], [66, 9, 0.3, 4.4], [39, 6.2, 0.25, 1.1], [73, 6.8, 0.38, 3.6]].map(([x, y, s, d]) => `<i style="left:${x}%;top:calc(${y}cqw + var(--surf));width:${s}cqw;height:${s}cqw;animation-delay:-${d}s"></i>`).join("")}</div>
        <p class="hm-sub">${t("Jeju and Da Nang ocean cleanup")}</p>
        <a class="pill-btn hm-cta" href="#map">${t("View Dashboard")}</a>
        <div class="hm-panel">
          <div class="hm-l">
            <h2>${t("Today's Analytics")}</h2>
            <p class="hm-cap">${t("Litter checked by people on the {r} coast", { r: esc(t(region().name)) })}</p>
            <div class="hm-stats">
              <div><b class="num">${objs}</b><small>${t("objects")}</small><span>${t("Litter Confirmed")}</span></div>
              <div><b class="num">${here.length}</b><small>${t("segments")}</small><span>${t("Coast Watched")}</span></div>
              <div><b class="num">${joined}</b><small>${t("people")}</small><span>${t("Joined Clean-ups")}</span></div>
            </div>
            <div class="hm-row">
              <div class="hm-box">
                <div class="hm-head"><b>${t("Objects by Segment")}</b>
                  <span class="hm-key"><i></i>${t("This week")}<i class="o"></i>${t("Last week")}</span>
                  <input class="hm-search" id="hmQ" type="search" placeholder="${t("Search...")}" aria-label="${t("Search segments")}"></div>
                <svg class="hm-chart" id="hmChart" aria-hidden="true"></svg>
              </div>
              <div class="hm-box">
                <div class="hm-head"><b>${t("Hotspots")}</b></div>
                <ol class="hm-hot" id="hmHot"></ol>
              </div>
            </div>
          </div>
          <div class="hm-r">
            <h2>${t("Heatmap")}</h2>
            <p class="hm-cap">${t("Where to check first")}</p>
            <div class="hm-map"><div id="hmap"></div><a class="pill-btn sm hm-full" href="#map">${t("View Full Map")}</a></div>
          </div>
        </div>
      </section>`;
    // water surface: one function drives the wave drawing and where the letters are cut
    const wave = x => -2.1 * Math.exp(-(((x - 51) / 10) ** 2)) - 0.55 * Math.exp(-(((x - 75) / 7) ** 2)) - 0.35 * Math.exp(-(((x - 24) / 8) ** 2)) - 0.09 * (1 + Math.sin(x * 0.45)); // never below the photo's water line (y = 0)
    const xs = Array.from({ length: 201 }, (_, i) => i / 2);
    const pt = (x, dy = 0) => `${x},${(wave(x) + dy).toFixed(3)}`;
    const crest = xs.map(x => pt(x)).join(" ");
    const wd = $(".hm-word"), SPLIT = 68.3, EM = parseFloat(getComputedStyle(wd).fontSize) / (wd.clientWidth / 100) || 15; // surface at 68.3% of the word box; EM = word height in cqw
    const cut = xs.filter((x, k) => k % 2 === 0).map(x => `${x}% ${(SPLIT + wave(x) / EM * 100).toFixed(2)}%`);
    $(".hm-word .a").style.clipPath = `polygon(0 0, 100% 0, ${cut.slice().reverse().join(", ")})`;
    $(".hm-word .b").style.clipPath = `polygon(${cut.join(", ")}, 100% 100%, 0 100%)`;
    // foam: irregular clusters along the crest, denser where the swell breaks
    const foam = []; for (let k = 0; k < 220; k++) { const r1 = ((k * 7919) % 1000) / 1000, r2 = ((k * 104729) % 997) / 997, x = r1 * 100, h = -wave(x);
      if (r2 > 0.25 + (h > 0.8 ? -0.2 : 0.35)) continue; foam.push(`<circle cx="${x.toFixed(2)}" cy="${(wave(x) + (r2 - 0.3) * 0.35).toFixed(2)}" r="${(0.04 + r2 * 0.12).toFixed(3)}"/>`); }
    $(".hm-water").innerHTML = `<polygon points="${crest} 100,0.05 0,0.05" fill="#1366CA"/><polygon points="${crest} 100,0.05 0,0.05" fill="rgba(140,210,255,.3)"/>`;
    const band = xs.map(x => pt(x, -0.04)).join(" ") + " " + xs.slice().reverse().map(x => pt(x, 0.1 + 0.32 * Math.max(0, -wave(x)) / 2.1)).join(" ");
    $(".hm-wave").innerHTML = `
      <polyline points="${xs.map(x => pt(x, 0.22)).join(" ")}" fill="none" stroke="rgba(255,255,255,.45)" stroke-width=".5" filter="url(#soft)"/>
      <polygon points="${band}" fill="rgba(255,255,255,.5)" filter="url(#soft)"/>
      <polyline points="${crest}" fill="none" stroke="rgba(255,255,255,.9)" stroke-width=".12" stroke-linejoin="round"/>
      <g fill="#fff" opacity=".75" filter="url(#fine)">${foam.join("")}</g>`;
    const hotList = q => {
      const l = hot.filter(x => !q || (x.name + " " + x.id).toLowerCase().includes(q.toLowerCase())).slice(0, 4);
      $("#hmHot").innerHTML = l.map((x, k) => `<li><a href="#map" data-go="${x.id}"><em>H-${k + 1}</em><span>${esc(x.name)}<small>${t("{n} objects", { n: x.counts ? total(x.counts) : 0 })}, ${priority(x)}</small></span></a></li>`).join("") || `<li class="none">${t("No segment matches these filters.")}</li>`;
      $$("#hmHot [data-go]").forEach(a => a.onclick = () => { UI.selected = a.dataset.go; });
    };
    hotList("");
    $("#hmQ").oninput = e => hotList(e.target.value.trim());
    const draw = () => {
      const svg = $("#hmChart"); if (!svg) return;
      const W = Math.max(200, svg.clientWidth), H = Math.max(100, svg.clientHeight), pl = 26, pb = 18, pt = 6;
      const max = Math.max(1, ...now, ...last), n = now.length;
      const X = k => pl + k / Math.max(1, n - 1) * (W - pl - 6), Y = v => pt + (1 - v / max) * (H - pt - pb);
      const path = arr => arr.map((v, k) => [X(k), Y(v)]).reduce((d, p, k, a) => {
        if (!k) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
        const p0 = a[k - 2] || a[k - 1], p1 = a[k - 1], p3 = a[k + 1] || p;
        const c1 = [p1[0] + (p[0] - p0[0]) / 6, p1[1] + (p[1] - p0[1]) / 6], c2 = [p[0] - (p3[0] - p1[0]) / 6, p[1] - (p3[1] - p1[1]) / 6];
        return d + ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`; }, "");
      const ticks = [0, .33, .66, 1].map(f => Math.round(max * f));
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      svg.innerHTML = ticks.map(v => `<line x1="${pl}" x2="${W - 6}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${pl - 6}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join("")
        + `<path class="l2" d="${path(last)}"/><path class="l1" d="${path(now)}"/>`
        + here.map((x, k) => k % 2 ? "" : `<text x="${X(k)}" y="${H - 3}" text-anchor="middle">${esc(x.id.slice(3))}</text>`).join("");
    };
    draw(); if (window.ResizeObserver) { const ro = new ResizeObserver(draw); ro.observe($("#hmChart")); UI.homeRO && UI.homeRO.disconnect(); UI.homeRO = ro; }
    const m = makeMap($("#hmap"), { tiles: "none" });
    if (m) {
      m.zoomControl.remove(); m.attributionControl.setPrefix(false); m.setZoom(region().zoom - 1, { animate: false });
      const land = (window.OCEAN_LAND || {})[S.region] || [];
      const pts = here.map(x => [x.lat, x.lng]);
      if (land.length) L.polygon(land.map(r => [r.map(([lng, lat]) => [lat, lng])]), { stroke: false, fillColor: "#F4F8FF", fillOpacity: .95, interactive: false, fillRule: "nonzero", noClip: true, smoothFactor: 0 }).addTo(m);
      setTimeout(() => { if (!document.body.contains(m.getContainer())) return; m.invalidateSize(); m.fitBounds(L.latLngBounds(pts).pad(S.region === "jeju" ? 0.12 : 0.35), { animate: false }); }, 80);
      m.attributionControl.addAttribution("Coastline: Natural Earth");
      here.forEach(x => { const pr = priority(x), hc = pr === "P0" || pr === "P1";
        L.circleMarker([x.lat, x.lng], { radius: hc ? 6 : 4, color: hc ? "#FF4D4D" : "#DDEBFF", weight: hc ? 6 : 1, opacity: hc ? .35 : .9, fillColor: hc ? "#FF3B3B" : "#DDEBFF", fillOpacity: 1 }).addTo(m).bindTooltip(esc(x.name)); });
    }
  }

  /* ---------- routing ---------- */
  const VIEWS = { home: viewHome, map: viewMap, review: viewReview, route: viewRoute, citizen: viewCitizen };
  // native <select> lists can't be styled, so each one gets a button and a glass list like the header menus; the select stays as the source of truth
  const CH = `<svg class="dd-ch" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  let csOpen = null; const csMenu = document.createElement("ul");
  csMenu.className = "cs-menu"; csMenu.setAttribute("role", "listbox"); csMenu.hidden = true; document.body.appendChild(csMenu);
  const csSync = sel => { const b = sel.nextElementSibling; if (b && b.classList.contains("cs-btn")) { const o = sel.options[sel.selectedIndex]; b.querySelector(".cs-val").textContent = o ? o.textContent : ""; b.disabled = sel.disabled; } };
  function csClose(focus) { if (!csOpen) return; const b = csOpen.nextElementSibling; csMenu.hidden = true; if (b) { b.setAttribute("aria-expanded", "false"); b.classList.remove("open"); if (focus) b.focus(); } csOpen = null; }
  function csShow(sel) {
    const b = sel.nextElementSibling, r = b.getBoundingClientRect();
    csOpen = sel; b.setAttribute("aria-expanded", "true"); b.classList.add("open");
    csMenu.setAttribute("aria-label", b.getAttribute("aria-label") || "");
    csMenu.innerHTML = [...sel.options].map((o, i) => `<li role="option" tabindex="-1" data-i="${i}" aria-selected="${i === sel.selectedIndex}">${esc(o.textContent)}</li>`).join("");
    csMenu.hidden = false; csPlace();
    const cur = csMenu.querySelector('[aria-selected="true"]') || csMenu.firstElementChild;
    if (cur) { cur.focus({ preventScroll: true }); cur.scrollIntoView({ block: "nearest" }); }
  }
  function csPlace() {
    const b = csOpen && csOpen.nextElementSibling; if (!b) return;
    const r = b.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return csClose();
    const below = innerHeight - r.bottom - 12, above = r.top - 12, up = below < 220 && above > below, room = Math.max(120, Math.min(340, up ? above : below));
    Object.assign(csMenu.style, { left: Math.max(8, Math.min(r.left, innerWidth - Math.max(r.width, csMenu.offsetWidth) - 8)) + "px", minWidth: r.width + "px", maxHeight: room + "px", top: up ? "" : (r.bottom + 6) + "px", bottom: up ? (innerHeight - r.top + 6) + "px" : "" });
  }
  function csPick(i) { const sel = csOpen; if (!sel) return; csClose(true); if (sel.selectedIndex !== i) { sel.selectedIndex = i; csSync(sel); sel.dispatchEvent(new Event("change", { bubbles: true })); } }
  function enhanceSelects(root) {
    root.querySelectorAll("select:not([data-cs])").forEach(sel => {
      sel.dataset.cs = "1"; sel.classList.add("cs-native"); sel.tabIndex = -1; sel.setAttribute("aria-hidden", "true");
      const b = document.createElement("button");
      b.type = "button"; b.className = "cs-btn" + (sel.closest(".dets") ? " sm" : ""); b.setAttribute("aria-haspopup", "listbox"); b.setAttribute("aria-expanded", "false");
      const lab = sel.getAttribute("aria-label") || (sel.closest("label") ? sel.closest("label").firstChild.textContent.trim() : "");
      if (lab) b.setAttribute("aria-label", lab);
      b.innerHTML = `<span class="cs-val"></span>${CH}`;
      sel.after(b); csSync(sel);
      b.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); if (csOpen === sel) return csClose(); csClose(); closeDD(); csShow(sel); });
      b.addEventListener("keydown", e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); csClose(); csShow(sel); } });
      sel.addEventListener("change", () => csSync(sel));
    });
  }
  csMenu.addEventListener("click", e => { e.stopPropagation(); const li = e.target.closest("[data-i]"); if (li) csPick(+li.dataset.i); });
  csMenu.addEventListener("keydown", e => {
    const l = [...csMenu.children], i = l.indexOf(document.activeElement);
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); csClose(true); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = l[Math.max(0, Math.min(l.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]; n && n.focus(); }
    else if (e.key === "Home" || e.key === "End") { e.preventDefault(); l[e.key === "Home" ? 0 : l.length - 1].focus(); }
    else if ((e.key === "Enter" || e.key === " ") && i >= 0) { e.preventDefault(); csPick(i); }
  });
  document.addEventListener("click", () => csClose());
  addEventListener("resize", () => csClose());
  document.addEventListener("scroll", e => { if (csOpen && !csMenu.contains(e.target)) csPlace(); }, true);
  // start each sentence of a multi-sentence paragraph on its own line, so lines break at the full stop
  function sentenceBreaks(root) {
    root.querySelectorAll("p").forEach(el => {
      if (el.children.length || el.closest(".leaflet-container")) return;
      const parts = el.textContent.trim().split(/(?<=[.!?])\s+(?=\S)/);
      if (parts.length < 2) return;
      el.innerHTML = parts.map(x => `<span class="sent">${esc(x)}</span>`).join(" ");
    });
  }
  new MutationObserver(() => { sentenceBreaks($("#view")); enhanceSelects($("#view")); }).observe($("#view"), { childList: true, subtree: true, characterData: true });
  function render() {
    const v = (location.hash.slice(1) || "home");
    const view = VIEWS[v] ? v : "home";
    $$(".nav a").forEach(a => a.setAttribute("aria-current", a.dataset.view === view ? "page" : "false"));
    $$(".dd-menu [data-view]").forEach(a => a.setAttribute("aria-current", a.dataset.view === view ? "page" : "false"));
    renderPipe();
    document.body.dataset.view = view;
    if (view === "review" && UI.map) { UI.map.remove(); UI.map = null; }
    VIEWS[view]();
    document.title = t({ home: "Overview", map: "Priority map", review: "Detection review", route: "Routes & tasks", citizen: "Citizen clean-ups" }[view]) + " · Ocean Bridge";
    document.documentElement.lang = S.lang || "en";
    $$("[data-t]").forEach(el => el.textContent = t(el.dataset.t));
    const setDD = (k, v, label) => { const d = $(`.dd[data-dd="${k}"]`); if (!d) return; d.querySelector(".dd-val").textContent = label; d.querySelectorAll("[data-v]").forEach(o => o.setAttribute("aria-selected", String(o.dataset.v === v))); };
    setDD("region", S.region, t(region().name));
    setDD("lang", S.lang || "en", ({ en: "EN", ko: "한국어", vi: "VI" })[S.lang || "en"]);
    if (UI.fitNav) { UI.fitNav(); if (document.fonts) document.fonts.ready.then(UI.fitNav); }
  }
  window.addEventListener("hashchange", () => { render(); $("#view").focus({ preventScroll: true }); window.scrollTo(0, 0); });
  // glass dropdowns (menu, region, language)
  const closeDD = except => $$(".dd.open").forEach(d => { if (d !== except) { d.classList.remove("open"); d.querySelector(".dd-btn").setAttribute("aria-expanded", "false"); } });
  const pick = (k, v) => {
    if (k === "region" && D.regions[v]) { S.region = v; UI.selected = null; UI.review = null; UI.reviewSeg = null; UI.routePick = null; }
    else if (k === "lang" && ["en", "ko", "vi"].includes(v)) S.lang = v; else return;
    save(); render();
  };
  $$(".dd").forEach(d => {
    const btn = d.querySelector(".dd-btn"), items = () => [...d.querySelectorAll("[data-v], a")];
    const open = on => { closeDD(d); csClose(); d.classList.toggle("open", on); btn.setAttribute("aria-expanded", String(on)); if (on) { const s = d.querySelector('[aria-selected="true"], [aria-current="page"]') || items()[0]; s && s.focus(); } };
    btn.onclick = e => { e.stopPropagation(); open(!d.classList.contains("open")); };
    d.querySelector(".dd-menu").addEventListener("click", e => { const o = e.target.closest("[data-v]"); if (o) pick(d.dataset.dd, o.dataset.v); open(false); btn.focus(); });
    d.addEventListener("keydown", e => {
      const l = items(), i = l.indexOf(document.activeElement);
      if (e.key === "Escape") { open(false); btn.focus(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!d.classList.contains("open")) return open(true); const n = l[(i + (e.key === "ArrowDown" ? 1 : l.length - 1)) % l.length]; n && n.focus(); }
      else if ((e.key === "Enter" || e.key === " ") && document.activeElement.dataset && document.activeElement.dataset.v) { e.preventDefault(); pick(d.dataset.dd, document.activeElement.dataset.v); open(false); btn.focus(); }
    });
  });
  document.addEventListener("click", () => closeDD());
  const fitNav = () => {
    const top = $(".top"), nav = $(".nav"), tools = $(".tools"), brand = $(".brand"); if (!top || !nav) return;
    top.classList.remove("compact");
    if (getComputedStyle(nav).display === "none") return;
    const n = nav.getBoundingClientRect(), tl = tools.getBoundingClientRect(), b = brand.getBoundingClientRect();
    if (nav.scrollWidth > nav.clientWidth + 1 || n.right > tl.left - 12 || n.left < b.right + 12) top.classList.add("compact");
  };
  window.addEventListener("resize", fitNav);
  UI.fitNav = fitNav; fitNav(); if (document.fonts) document.fonts.ready.then(fitNav);
  { const rb = $("#resetBtn"); if (rb) rb.insertAdjacentHTML("afterbegin", ic("arrow-path")); }

  $("#resetBtn").onclick = () => { const lg = S.lang; S = fresh(); S.lang = lg; UI.selected = null; UI.review = null; UI.reviewSeg = null; UI.routePick = null; save(); toast(t("Data reset.")); render(); };
  render();
})();
