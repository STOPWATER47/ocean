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
  const KEY = "ocean-bridge-demo-v1";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- state ---------- */
  function fresh() {
    const seg = {};
    Object.values(D.regions).forEach(r => r.segments.forEach(s => {
      seg[s.id] = { status: s.status, days: s.days, counts: s.counts ? s.counts.slice() : null };
    }));
    const events = {};
    Object.values(D.events).flat().forEach(e => events[e.id] = { joined: e.joined, me: false });
    return { region: "jeju", seg, tasks: [], proofs: [], events, api: "http://127.0.0.1:8000", taskNo: 1 };
  }
  let S = fresh();
  try { const saved = JSON.parse(localStorage.getItem(KEY) || "null"); if (saved && saved.seg) S = Object.assign(fresh(), saved); } catch (e) { /* storage blocked: keep memory only */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };
  const UI = { selected: null, filter: "all", cls: "all", review: null, routePick: null, map: null, proof: { before: null, after: null } };

  const region = () => D.regions[S.region];
  const segs = () => region().segments.map(s => Object.assign({}, s, S.seg[s.id]));
  const segById = id => { for (const r of Object.values(D.regions)) { const s = r.segments.find(x => x.id === id); if (s) return Object.assign({}, s, S.seg[id]); } return null; };
  const total = c => (c || []).reduce((a, b) => a + b, 0);
  function priority(s) {
    if (!s.counts || s.status === "unobserved" || s.status === "collected") return null;
    const score = s.counts.reduce((a, n, i) => a + n * CLS[i].hazard, 0) + s.days * 1.5;
    return score >= 75 ? "P0" : score >= 50 ? "P1" : score >= 30 ? "P2" : "P3";
  }
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2600); }
  const chip = st => `<span class="chip" data-s="${st}" style="--c:${SCOL[st]}"><i></i>${ST_LABEL[st]}</span>`;
  const prioTag = p => p ? `<span class="prio" style="--c:${PCOL[p]}">${p}</span>` : `<span class="prio none">n/a</span>`;

  /* ---------- pipeline strip ---------- */
  function renderPipe() {
    const all = segs();
    $("#pipe").innerHTML = STATUSES.map(([k, label]) =>
      `<li data-s="${k}" style="--c:${SCOL[k]}"><b>${all.filter(s => s.status === k).length}</b><small>${label}</small></li>`).join("");
  }

  /* ---------- map helpers ---------- */
  function makeMap(el, opts) {
    if (UI.map) { UI.map.remove(); UI.map = null; }
    if (!window.L) { el.innerHTML = `<div class="map-off">The map could not load. Check the internet connection; everything else on this screen still works.</div>`; return null; }
    const r = region();
    const m = L.map(el, { zoomControl: true, attributionControl: true }).setView(r.center, r.zoom);
    L.tileLayer("https://{s}.basemaps.cartocdn.com/" + ((opts && opts.tiles) || "light_all") + "/{z}/{x}/{y}{r}.png", {
      maxZoom: 18, subdomains: "abcd",
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/">CARTO</a>'
    }).addTo(m);
    UI.map = m;
    if (opts && opts.fit) setTimeout(() => m.invalidateSize(), 50);
    return m;
  }
  function marker(m, s, selected, label) {
    const p = priority(s);
    const color = s.status === "unobserved" ? "#fff" : s.status === "collected" ? "var(--s-collected)" : p ? PCOL[p] : SCOL[s.status];
    const html = label != null
      ? `<div class="mk" style="--c:var(--ink);width:24px;height:24px;display:grid;place-items:center;color:#fff;font-size:12px;font-weight:700">${label}</div>`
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
      <div class="head"><div><h1>Priority map</h1><p>Which coastal segment should we check or clean first? Priority comes from what was seen there and how long since the last collection. Segments nobody has looked at stay "Not observed", which is different from "no litter".</p></div></div>
      <div class="map-wrap">
        <div class="mapbox" id="map"></div>
        <div>
          <div class="filters">
            <select id="fSt" aria-label="Filter by status"><option value="all">All statuses</option>${STATUSES.map(([k, l]) => `<option value="${k}" ${UI.filter === k ? "selected" : ""}>${l}</option>`).join("")}</select>
            <select id="fCls" aria-label="Filter by litter type"><option value="all">All litter types</option>${CLS.map(c => `<option value="${esc(c.id)}" ${UI.cls === c.id ? "selected" : ""}>${esc(c.short)}</option>`).join("")}</select>
          </div>
          <div class="card detail" id="detail"></div>
          <h2 style="margin-top:14px">${list.length} segment${list.length === 1 ? "" : "s"}</h2>
          <div class="seglist">${list.map(s => `<button class="seg" data-seg="${s.id}" aria-pressed="${s.id === UI.selected}">
              ${prioTag(priority(s))}<span><b>${esc(s.name)}</b><small>${s.id} · ${s.days} days since collection</small></span>${chip(s.status)}</button>`).join("") || `<p class="muted">No segment matches these filters.</p>`}</div>
        </div>
      </div>`;
    renderDetail();
    $("#fSt").onchange = e => { UI.filter = e.target.value; viewMap(); };
    $("#fCls").onchange = e => { UI.cls = e.target.value; viewMap(); };
    $$(".seg").forEach(b => b.onclick = () => { UI.selected = b.dataset.seg; viewMap(); });
    const m = makeMap($("#map"), { tiles: "rastertiles/voyager" });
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
      unobserved: `<button class="btn primary" data-act="survey">Request drone survey</button>`,
      candidate: `<button class="btn primary" data-act="review">Review detections</button>`,
      verified: `<button class="btn primary" data-act="route">Plan collection</button>`,
      planned: `<button class="btn" data-act="route">Open task</button>`,
      collected: `<button class="btn" data-act="survey">Schedule next survey</button>`
    }[s.status];
    $("#detail").innerHTML = `
      <div class="row" style="justify-content:space-between"><h2>${esc(s.name)}</h2>${prioTag(p)}</div>
      <p class="meta">${s.id} · ${s.surface === "water" ? "Water surface" : "Shore"} · access by ${s.access}</p>
      <dl class="kv"><dt>Status</dt><dd>${chip(s.status)}</dd><dt>Since collection</dt><dd class="num">${s.days} days</dd><dt>Objects seen</dt><dd class="num">${s.counts ? n + " (detector + review)" : "No observation yet"}</dd></dl>
      ${s.counts ? `<div class="bars">${CLS.map((c, i) => `<div class="bar"><span>${esc(c.short)}</span><span class="t"><i style="width:${s.counts[i] / max * 100}%;--c:${c.color}"></i></span><span class="num">${s.counts[i]}</span></div>`).join("")}</div>` : ""}
      <div class="row">${next}</div>`;
    const b = $("#detail [data-act]");
    if (b) b.onclick = () => {
      if (b.dataset.act === "survey") { S.seg[s.id].status = "candidate"; if (!S.seg[s.id].counts) S.seg[s.id].counts = [2, 1, 0, 1, 1]; save(); toast(`Drone survey requested for ${s.id}. Sample result added as a candidate.`); render(); }
      else if (b.dataset.act === "review") { UI.review = null; UI.reviewSeg = s.id; location.hash = "#review"; }
      else { UI.routePick = null; location.hash = "#route"; }
    };
  }

  /* ---------- 2. detection review ---------- */
  function scene(surface, dets) {
    const W = 1000, H = 640;
    const bg = surface === "water"
      ? `<defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E7D8F"/><stop offset="1" stop-color="#174C5A"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#w)"/>
         ${Array.from({ length: 26 }, (_, i) => `<path d="M${(i * 97) % 1000} ${40 + (i * 53) % 600} q20 -8 40 0 t40 0" stroke="#7FBCC8" stroke-opacity=".35" stroke-width="3" fill="none"/>`).join("")}`
      : `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2C7487"/><stop offset=".33" stop-color="#4E9AA6"/><stop offset=".36" stop-color="#E9F1EE"/><stop offset=".42" stop-color="#D8C9A6"/><stop offset="1" stop-color="#C9B68E"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#s)"/>
         <path d="M0 215 Q150 200 300 222 T620 214 T1000 226 L1000 250 Q800 240 600 248 T200 246 T0 240Z" fill="#F4F8F6" opacity=".8"/>
         <ellipse cx="910" cy="330" rx="70" ry="38" fill="#4B4F52"/><ellipse cx="80" cy="560" rx="60" ry="30" fill="#55595B"/>
         ${Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 173) % 1000}" cy="${270 + (i * 89) % 360}" r="${1 + i % 3}" fill="#B5A27C" opacity=".6"/>`).join("")}`;
    const obj = d => {
      const [x1, y1, x2, y2] = d.box, w = x2 - x1, h = y2 - y1, cx = x1 + w / 2, cy = y1 + h / 2;
      if (d.fp === "white rock") return `<ellipse cx="${cx}" cy="${cy}" rx="${w / 2 - 4}" ry="${h / 2 - 4}" fill="#E8E6E0"/>`;
      if (d.fp === "sun glare") return `<ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${h / 2 - 3}" fill="#FFFFFF" opacity=".75"/>`;
      switch (d.cls) {
        case "Polystyrene/Styrofoam": return `<rect x="${x1 + 4}" y="${y1 + 4}" width="${w - 8}" height="${h - 8}" rx="6" fill="#F6F6F1" stroke="#D6D3C8" stroke-width="2"/>`;
        case "PET bottle": return `<rect x="${x1 + 3}" y="${y1 + 5}" width="${w - 6}" height="${h - 10}" rx="${(h - 10) / 2}" fill="#9CC7E8" opacity=".9"/><rect x="${x2 - 8}" y="${cy - 4}" width="6" height="8" fill="#2B6CB0"/>`;
        case "Net": return `<g stroke="#2F6B3A" stroke-width="2.5" fill="none">${Array.from({ length: 7 }, (_, i) => `<path d="M${x1 + 6} ${y1 + 8 + i * (h - 16) / 6} Q${cx} ${y1 + (i % 2 ? 0 : h)} ${x2 - 6} ${y1 + 8 + ((i + 3) % 7) * (h - 16) / 6}"/>`).join("")}</g>`;
        case "Buoy": return `<circle cx="${cx}" cy="${cy}" r="${Math.min(w, h) / 2 - 4}" fill="#E4572E"/><circle cx="${cx - 6}" cy="${cy - 6}" r="5" fill="#fff" opacity=".5"/>`;
        default: return `<path d="M${x1 + 6} ${y2 - 6} L${x1 + 14} ${y1 + 8} L${x2 - 10} ${y1 + 14} L${x2 - 6} ${y2 - 10}Z" fill="#6E6A63"/>`;
      }
    };
    return `<svg class="scene" viewBox="0 0 ${W} ${H}" role="img" aria-label="Illustrated ${surface} scene with litter">${bg}${dets.filter(d => !d.dup).map(obj).join("")}</svg>`;
  }
  function severityOf(dets, days) {
    const kept = dets.filter(d => d.state === "keep");
    const score = Math.min(100, Math.round(kept.reduce((a, d) => a + (CLS_BY[d.cls] || CLS_BY.Other).hazard * 1.6, 0) + days * 1.2));
    const level = score >= 75 ? "critical" : score >= 50 ? "high" : score >= 25 ? "medium" : "low";
    return { score, level, kept };
  }
  function newReview(segId) {
    const s = segById(segId), sm = D.samples[s.surface === "water" ? "water" : "shore"];
    return { seg: segId, surface: sm.surface, title: sm.title, image: null, size: [1000, 640], source: "sample",
      dets: sm.detections.map((d, i) => ({ id: "d" + (i + 1), cls: d.cls, conf: d.conf, box: d.box, fp: d.fp, dup: d.dup, state: "keep" })) };
  }
  function viewReview() {
    const all = segs().filter(s => s.status !== "unobserved");
    if (!UI.reviewSeg || !all.find(s => s.id === UI.reviewSeg)) UI.reviewSeg = (all.find(s => s.status === "candidate") || all[0]).id;
    if (!UI.review || UI.review.seg !== UI.reviewSeg) UI.review = newReview(UI.reviewSeg);
    const R = UI.review, s = segById(R.seg), sev = severityOf(R.dets, s.days);
    const sevCol = { low: "var(--p3)", medium: "var(--p2)", high: "var(--p1)", critical: "var(--p0)" }[sev.level];
    const [W, H] = R.size;
    $("#view").innerHTML = `
      <div class="head"><div><h1>Detection review</h1><p>The detector says what it sees and where. A person checks each box: fix the type, drop false positives, merge duplicates. Only approved objects count toward the segment.</p></div>
        <label class="f">Segment<select id="rSeg">${all.map(x => `<option value="${x.id}" ${x.id === R.seg ? "selected" : ""}>${x.id} ${esc(x.name)} (${ST_LABEL[x.status]})</option>`).join("")}</select></label></div>
      <div class="review">
        <div>
          <div class="stage" id="stage">${R.image ? `<img src="${esc(R.image)}" alt="Uploaded drone image">` : scene(R.surface, R.dets)}
            <div class="boxes">${R.dets.map(d => { const c = (CLS_BY[d.cls] || CLS_BY.Other).color; const [x1, y1, x2, y2] = d.box;
              return `<button class="bx ${d.state === "keep" ? "" : "off"}" data-id="${d.id}" style="--c:${c};left:${x1 / W * 100}%;top:${y1 / H * 100}%;width:${(x2 - x1) / W * 100}%;height:${(y2 - y1) / H * 100}%" aria-label="${esc(d.cls)} ${Math.round(d.conf * 100)}%"><span>${esc((CLS_BY[d.cls] || CLS_BY.Other).short)} ${Math.round(d.conf * 100)}</span></button>`; }).join("")}</div>
          </div>
          <p class="note">${R.source === "api" ? "Image and boxes from the team's detection server." : `<span class="sample">Sample</span> ${esc(R.title)}. Two boxes are planted mistakes for practice: a ${R.surface === "water" ? "sun glare" : "white rock"} marked as litter, and ${R.surface === "water" ? "a low-confidence box" : "a bottle boxed twice"}.`}</p>
          <details class="api card"><summary>Use the team's detection server (FastAPI + YOLO)</summary>
            <div class="api-grid">
              <label class="f">Server address<input type="url" id="apiBase" value="${esc(S.api)}"></label>
              <div class="row"><label class="f">Surface<select id="apiSurf"><option value="shore">Shore</option><option value="water">Water</option></select></label>
              <label class="f">Drone image<input type="file" id="apiFile" accept="image/*"></label></div>
              <div class="row"><button class="btn primary" id="apiRun">Upload and detect</button><span class="muted" id="apiMsg"></span></div>
            </div></details>
        </div>
        <div>
          <div class="card">
            <div class="sev"><div class="ring" style="--c:${sevCol};--v:${sev.score}"><b class="num">${sev.score}</b></div>
              <div><b>${sev.level.charAt(0).toUpperCase() + sev.level.slice(1)} severity</b><div class="muted" style="font-size:13.5px">${sev.kept.length} confirmed objects, ${s.days} days since collection. Rule-based score, recalculated as you review.</div></div></div>
            <table class="dets"><thead><tr><th>Type</th><th>Conf.</th><th>Decision</th></tr></thead><tbody>
              ${R.dets.map(d => `<tr class="${d.state === "keep" ? "" : "off"}" data-row="${d.id}"><td><select data-cls="${d.id}" aria-label="Type for ${d.id}">${CLS.map(c => `<option value="${esc(c.id)}" ${c.id === d.cls ? "selected" : ""}>${esc(c.short)}</option>`).join("")}</select></td>
                <td class="c">${Math.round(d.conf * 100)}%</td>
                <td><select data-state="${d.id}" aria-label="Decision for ${d.id}"><option value="keep" ${d.state === "keep" ? "selected" : ""}>Confirm</option><option value="fp" ${d.state === "fp" ? "selected" : ""}>Not litter</option><option value="dup" ${d.state === "dup" ? "selected" : ""}>Duplicate</option></select></td></tr>`).join("")}
            </tbody></table>
            <div class="row" style="margin-top:12px;justify-content:space-between"><span class="muted" style="font-size:13px">${R.dets.filter(d => d.state !== "keep").length} removed</span>
              <button class="btn accent" id="approve">Approve ${sev.kept.length} objects</button></div>
          </div>
        </div>
      </div>`;
    $("#rSeg").onchange = e => { UI.reviewSeg = e.target.value; UI.review = null; viewReview(); };
    $$("[data-cls]").forEach(sel => sel.onchange = () => { R.dets.find(d => d.id === sel.dataset.cls).cls = sel.value; viewReview(); });
    $$("[data-state]").forEach(sel => sel.onchange = () => { R.dets.find(d => d.id === sel.dataset.state).state = sel.value; viewReview(); });
    $$(".bx").forEach(b => {
      b.onmouseenter = () => { const r = $(`[data-row="${b.dataset.id}"]`); if (r) r.style.background = "var(--sea-soft)"; };
      b.onmouseleave = () => { const r = $(`[data-row="${b.dataset.id}"]`); if (r) r.style.background = ""; };
      b.onclick = () => { const d = R.dets.find(x => x.id === b.dataset.id); d.state = d.state === "keep" ? "fp" : "keep"; viewReview(); };
    });
    $("#approve").onclick = () => {
      const counts = CLS.map(c => sev.kept.filter(d => d.cls === c.id).length);
      Object.assign(S.seg[R.seg], { counts, status: S.seg[R.seg].status === "planned" ? "planned" : "verified" });
      save(); toast(`${R.seg} verified with ${sev.kept.length} objects. It now shows up in Routes & tasks.`); render();
    };
    $("#apiBase").onchange = e => { S.api = e.target.value.trim().replace(/\/$/, ""); save(); };
    $("#apiSurf").value = R.surface === "water" ? "water" : "shore";
    $("#apiRun").onclick = runApi;
  }
  async function runApi() {
    const f = $("#apiFile").files[0], msg = $("#apiMsg"), base = ($("#apiBase").value || "").trim().replace(/\/$/, "");
    if (!f) { msg.textContent = "Choose an image first."; return; }
    S.api = base; save();
    msg.textContent = "Uploading…";
    try {
      const s = segById(UI.reviewSeg), fd = new FormData();
      fd.append("file", f); fd.append("segment_id", s.id); fd.append("surface_type", $("#apiSurf").value); fd.append("days_since_collection", String(s.days));
      const o = await (await fetch(base + "/api/observations", { method: "POST", body: fd })).json();
      if (!o.observation_id) throw new Error(o.detail || "upload failed");
      msg.textContent = "Detecting…";
      const r = await fetch(base + "/api/observations/" + o.observation_id + "/detect", { method: "POST" });
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || ("HTTP " + r.status));
      UI.review = { seg: s.id, surface: $("#apiSurf").value, title: "", source: "api",
        image: /^https?:/.test(d.image_url) ? d.image_url : base + d.image_url, size: d.image_size || [1000, 640],
        dets: (d.detections || []).map((x, i) => ({ id: x.detection_id || "d" + (i + 1), cls: CLS_BY[x.class] ? x.class : "Other", conf: x.confidence, box: x.box, state: "keep" })) };
      viewReview(); toast(`Detector found ${UI.review.dets.length} objects.`);
    } catch (e) {
      msg.textContent = "Could not reach the server (" + e.message + "). Is FastAPI running on that address?";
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
  function viewRoute() {
    const r = region(), all = segs();
    const ready = all.filter(s => s.status === "verified");
    if (!UI.routePick || UI.routePick.region !== S.region) UI.routePick = { region: S.region, ids: ready.map(s => s.id) };
    const pick = ready.filter(s => UI.routePick.ids.includes(s.id));
    const order = solve(r.depot, pick), km = tourLen(r.depot, order), base = tourLen(r.depot, pick);
    const mins = km / KMH * 60 + order.length * STOP_MIN, saved = base - km;
    const tasks = S.tasks.filter(t => t.region === S.region);
    $("#view").innerHTML = `
      <div class="head"><div><h1>Routes &amp; tasks</h1><p>Pick verified segments, get a suggested visit order from the depot, then turn it into a task that a person approves and assigns. Weight is entered only after collection, as a measured number.</p></div><span class="sample">Sample route model</span></div>
      <div class="route">
        <div class="card">
          <h2>Verified segments</h2>
          <div class="pick">${ready.map(s => `<label><input type="checkbox" data-pick="${s.id}" ${UI.routePick.ids.includes(s.id) ? "checked" : ""}><span>${esc(s.name)}<br><small>${s.id} · ${total(s.counts)} objects · ${s.access}</small></span>${prioTag(priority(s))}</label>`).join("") || `<p class="muted">No verified segments yet. Approve some in Detection review.</p>`}</div>
          <div class="stats"><div class="stat"><small>Distance</small><b>${km.toFixed(1)}</b> km${saved > 0.05 ? `<br><em>${saved.toFixed(1)} km shorter</em>` : ""}</div>
            <div class="stat"><small>Time</small><b>${Math.floor(mins / 60)}h ${Math.round(mins % 60)}m</b></div>
            <div class="stat"><small>Vehicle CO₂</small><b>${(km * CO2_PER_KM).toFixed(1)}</b> kg</div></div>
          <ol class="order"><li class="depot"><span>${esc(r.depot.name)}</span><span></span></li>${order.map(s => `<li><span>${esc(s.name)}</span><small class="muted">${s.id}</small></li>`).join("")}</ol>
          <p class="note">Estimate: straight-line distance × ${ROAD} for roads, ${KMH} km/h, ${STOP_MIN} min per stop, ${CO2_PER_KM} kg CO₂ per km. "Shorter" compares with visiting in ID order.</p>
          <div class="row" style="margin-top:12px"><button class="btn accent" id="mkTask" ${order.length ? "" : "disabled"}>Create task for ${order.length} stop${order.length === 1 ? "" : "s"}</button></div>
        </div>
        <div>
          <div class="mapbox" id="rmap"></div>
          <div class="card" style="margin-top:14px">
            <h2>Tasks in ${esc(r.name)}</h2>
            ${tasks.length ? `<table class="tasks"><thead><tr><th>Task</th><th>Stops</th><th>Assigned to</th><th>Status</th><th>Measured kg</th><th></th></tr></thead><tbody>
              ${tasks.map(t => `<tr><td><b>${t.id}</b><br><small class="muted">${t.km.toFixed(1)} km</small></td><td>${t.segs.join(", ")}</td>
                <td><input type="text" data-who="${t.id}" value="${esc(t.who)}" placeholder="Names" ${t.status === "collected" ? "disabled" : ""}></td>
                <td class="st">${t.status === "collected" ? chip("collected") : chip("planned")}</td>
                <td>${t.status === "collected" ? `<b class="num">${t.kg}</b>` : `<input type="number" min="0" step="0.1" data-kg="${t.id}" placeholder="e.g. 12.4" style="width:90px">`}</td>
                <td>${t.status === "collected" ? "" : `<button class="btn sm primary" data-done="${t.id}">Mark collected</button>`}</td></tr>`).join("")}</tbody></table>`
              : `<p class="muted">No tasks yet.</p>`}
          </div>
        </div>
      </div>`;
    $$("[data-pick]").forEach(c => c.onchange = () => { const ids = UI.routePick.ids; c.checked ? ids.push(c.dataset.pick) : ids.splice(ids.indexOf(c.dataset.pick), 1); viewRoute(); });
    const btn = $("#mkTask"); if (btn) btn.onclick = () => {
      const id = "T-" + String(S.taskNo++).padStart(3, "0");
      S.tasks.push({ id, region: S.region, segs: order.map(s => s.id), km, who: "", status: "planned", kg: null });
      order.forEach(s => S.seg[s.id].status = "planned"); UI.routePick = null; save(); toast(`${id} created. Assign people, then mark it collected after the clean-up.`); render();
    };
    $$("[data-who]").forEach(i => i.onchange = () => { S.tasks.find(t => t.id === i.dataset.who).who = i.value; save(); });
    $$("[data-done]").forEach(b => b.onclick = () => {
      const t = S.tasks.find(x => x.id === b.dataset.done), kg = parseFloat($(`[data-kg="${t.id}"]`).value);
      if (!t.who.trim()) { toast("Assign at least one person first."); return; }
      if (!(kg > 0)) { toast("Enter the measured weight in kg."); return; }
      t.status = "collected"; t.kg = kg; t.segs.forEach(id => Object.assign(S.seg[id], { status: "collected", days: 0 }));
      save(); toast(`${t.id} collected: ${kg} kg measured.`); render();
    });
    const m = makeMap($("#rmap"), { tiles: "rastertiles/voyager" });
    if (m) {
      const dep = L.marker([r.depot.lat, r.depot.lng], { icon: L.divIcon({ className: "", html: `<div class="mk" style="--c:var(--buoy);width:24px;height:24px;display:grid;place-items:center;color:#fff;font-size:12px;font-weight:700">D</div>`, iconSize: [24, 24], iconAnchor: [12, 12] }) }).addTo(m);
      dep.bindTooltip(r.depot.name);
      all.filter(s => !order.includes(s)).forEach(s => marker(m, s, false));
      order.forEach((s, i) => marker(m, s, false, i + 1).bindTooltip(s.name));
      if (order.length) {
        const line = [[r.depot.lat, r.depot.lng], ...order.map(s => [s.lat, s.lng]), [r.depot.lat, r.depot.lng]];
        L.polyline(line, { color: "#13262B", weight: 3, dashArray: "6 6" }).addTo(m);
        m.fitBounds(line, { padding: [30, 30] });
      }
    }
  }

  /* ---------- 4. citizen clean-ups (user app: dark / light) ---------- */
  const KIND = { beach: ["Beach", "var(--u-lime)"], boat: ["Sea", "var(--u-orange)"], river: ["River", "var(--u-orange)"], rocky: ["Rocky shore", "var(--u-white)"] };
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
    ? `<span class="av me"><img src="${UI.myPhoto}" alt="You"></span>`
    : `<span class="av${me ? " me" : ""}" title="${me ? "You" : ""}">${me ? `<b>ME</b>` : face(t)}</span>`;
  const people = e => (S.events[e.id].me ? ["ME"] : []).concat(e.people);
  const hh = h => String(Math.floor(h)).padStart(2, "0") + ":" + (h % 1 ? "30" : "00");
  const dlabel = d => new Date(d + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  function viewCitizen() {
    const evs = D.events[S.region], proofs = S.proofs.filter(p => p.region === S.region);
    if (!UI.ev || !evs.find(e => e.id === UI.ev)) UI.ev = evs[0].id;
    const sel = evs.find(e => e.id === UI.ev), selSeg = segById(sel.seg), st = S.events[sel.id];
    const mine = proofs.filter(p => p.status === "approved").length * 10;
    const board = D.leaders[S.region].map(([n, a, pts]) => [n, a, pts + (n === "Ocean Bridge team" ? mine : 0)]).sort((a, b) => b[2] - a[2]);
    const joinedTotal = evs.reduce((a, e) => a + S.events[e.id].joined, 0), myCount = evs.filter(e => S.events[e.id].me).length;
    const dates = [...new Set(evs.map(e => e.date))].sort(), H0 = 6, H1 = 18, span = H1 - H0;
    const mode = S.userMode || "dark";
    $("#view").innerHTML = `
      <div class="u" data-mode="${mode}">
        <div class="u-top">
          <div><h1>Clean up the coast with us</h1><p>Pick a clean-up near you, join with one tap, and send before/after photos for points. <span class="sample">Sample events and people</span></p></div>
          <div class="row"><label class="u-me">${av("ME", true)}<span>${UI.myPhoto ? "Change my photo" : "Add my photo"}</span><input type="file" accept="image/*" id="myPhoto"></label>
          <button class="u-mode" id="uMode" aria-label="Switch to ${mode === "dark" ? "light" : "dark"} mode">${mode === "dark" ? "Light mode" : "Dark mode"}</button></div>
        </div>
        <div class="u-stats">
          <div class="u-card"><small>Clean-ups this week</small><b class="num">${evs.length}</b><span>${esc(region().name)}</span></div>
          <div class="u-card"><small>People joined</small><b class="num">${joinedTotal}</b><span>across all clean-ups</span></div>
          <div class="u-card hi"><small>Your clean-ups</small><b class="num">${myCount}</b><span>${mine} points from proofs</span></div>
        </div>
        <div class="u-grid">
          <div class="u-card tl">
            <div class="row" style="justify-content:space-between"><h2>Clean-up timeline</h2><span class="u-muted">${hh(H0)} to ${hh(H1)}</span></div>
            <div class="tl-body">
              ${dates.map(d => `<div class="tl-row"><span class="tl-d">${dlabel(d)}</span><div class="tl-lane">
                ${evs.filter(e => e.date === d).map(e => { const ps = people(e), k = KIND[e.kind];
                  return `<button class="pill${e.id === UI.ev ? " on" : ""}" data-ev="${e.id}" style="--c:${k[1]};left:${(e.start - H0) / span * 100}%;width:${(e.end - e.start) / span * 100}%" title="${esc(segById(e.seg).name)}, ${hh(e.start)} to ${hh(e.end)}">
                    <span class="stack">${ps.slice(0, (e.end - e.start) >= 3 ? 4 : 2).map(t => av(t, t === "ME")).join("")}</span><span class="cnt">${S.events[e.id].joined}</span></button>`; }).join("")}
              </div></div>`).join("")}
              <div class="tl-axis">${[6, 8, 10, 12, 14, 16, 18].map(h => `<span style="left:${(h - H0) / span * 100}%">${h}</span>`).join("")}</div>
            </div>
            <div class="tl-legend">${[["beach", "Beach"], ["boat", "Sea or river"], ["rocky", "Rocky shore"]].map(([k, l]) => `<span><i style="--c:${KIND[k][1]}"></i>${l}</span>`).join("")}<span class="u-muted" style="margin-left:auto">Total ${joinedTotal}</span></div>
          </div>
          <div class="u-card mapc">
            <div class="mapbox u-map" id="umap"></div>
            <div class="evd">
              <div class="row" style="justify-content:space-between"><h2>${esc(selSeg.name)}</h2><span class="tag" style="--c:${KIND[sel.kind][1]}">${KIND[sel.kind][0]}</span></div>
              <p class="u-muted">${dlabel(sel.date)} · ${hh(sel.start)} to ${hh(sel.end)} · ${esc(sel.host)}</p>
              <div class="row"><span class="stack big">${people(sel).slice(0, 6).map(t => av(t, t === "ME")).join("")}</span><span class="u-muted num">${st.joined} of ${sel.spots} joined</span></div>
              <div class="meter u-meter"><i style="width:${Math.min(100, st.joined / sel.spots * 100)}%"></i></div>
              <button class="u-btn${st.me ? " ghost" : ""}" data-join="${sel.id}" ${!st.me && st.joined >= sel.spots ? "disabled" : ""}>${st.me ? "Leave this clean-up" : "Join this clean-up"}</button>
            </div>
          </div>
        </div>
        <div class="u-grid two">
          <div class="u-card">
            <h2>Send your proof</h2>
            <label class="f u-f">Clean-up<select id="pEv">${evs.map(e => `<option value="${e.id}" ${e.id === UI.ev ? "selected" : ""}>${esc(segById(e.seg).name)}, ${dlabel(e.date)}</option>`).join("")}</select></label>
            <div class="proof">
              <div class="drop">${UI.proof.before ? `<img src="${UI.proof.before}" alt="Before photo">` : "Before photo<br>tap to choose"}<input type="file" accept="image/*" data-ph="before" aria-label="Before photo"></div>
              <div class="drop">${UI.proof.after ? `<img src="${UI.proof.after}" alt="After photo">` : "After photo<br>tap to choose"}<input type="file" accept="image/*" data-ph="after" aria-label="After photo"></div>
            </div>
            <div class="row" style="margin-top:12px;align-items:flex-end"><label class="f u-f">Bags filled<input type="number" id="pBags" min="1" value="2" style="width:90px"></label>
              <button class="u-btn" id="pSend" ${UI.proof.before && UI.proof.after ? "" : "disabled"}>Send for review</button></div>
            <p class="u-muted" style="font-size:13px;margin:8px 0 0">Photos stay in this browser for the demo.</p>
          </div>
          <div class="u-card">
            <h2>Leaderboard</h2>
            <ol class="lb">${board.map(([n, a, pts], i) => `<li><b class="r">${i + 1}</b>${n === "Ocean Bridge team" ? av("ME", true) : av(a)}<span>${esc(n)}</span><b class="num">${pts}</b></li>`).join("")}</ol>
            <p class="u-muted" style="font-size:13px;margin:10px 0 0">10 points per approved proof. Rewards such as local vouchers are a service idea; funding and partners are not set.</p>
          </div>
        </div>
        <details class="u-card staff"${proofs.some(p => p.status === "pending") ? " open" : ""}><summary>Staff: proof review (${proofs.filter(p => p.status === "pending").length} waiting)</summary>
          ${proofs.length ? `<table class="queue"><thead><tr><th>Clean-up</th><th>Bags</th><th>Status</th><th></th></tr></thead><tbody>${proofs.slice().reverse().map(p => `<tr><td>${esc(segById(p.seg).name)}<br><small class="u-muted">${esc(p.at)}</small></td><td class="num">${p.bags}</td><td>${p.status === "pending" ? "Waiting" : p.status === "approved" ? "Approved" : "Rejected"}</td>
            <td>${p.status === "pending" ? `<div class="row"><button class="u-btn sm" data-ok="${p.id}">Approve</button><button class="u-btn sm ghost" data-no="${p.id}">Reject</button></div>` : ""}</td></tr>`).join("")}</tbody></table>` : `<p class="u-muted">No proofs sent yet.</p>`}
        </details>
      </div>`;
    $("#myPhoto").onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { UI.myPhoto = rd.result; viewCitizen(); }; rd.readAsDataURL(f); };
    $("#uMode").onclick = () => { S.userMode = mode === "dark" ? "light" : "dark"; save(); viewCitizen(); };
    $$("[data-ev]").forEach(b => b.onclick = () => { UI.ev = b.dataset.ev; viewCitizen(); });
    $$("[data-join]").forEach(b => b.onclick = () => { const x = S.events[b.dataset.join]; x.me = !x.me; x.joined += x.me ? 1 : -1; save(); toast(x.me ? "You joined. See you on the beach!" : "You left this clean-up."); viewCitizen(); });
    $$("[data-ph]").forEach(inp => inp.onchange = () => { const f = inp.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { UI.proof[inp.dataset.ph] = rd.result; viewCitizen(); }; rd.readAsDataURL(f); });
    $("#pSend").onclick = () => {
      const e = evs.find(x => x.id === $("#pEv").value);
      S.proofs.push({ id: "P" + Date.now(), region: S.region, seg: e.seg, bags: Math.max(1, parseInt($("#pBags").value, 10) || 1), status: "pending", at: new Date().toLocaleString() });
      UI.proof = { before: null, after: null }; save(); toast("Proof sent. Staff will check it."); viewCitizen();
    };
    $$("[data-ok]").forEach(b => b.onclick = () => { S.proofs.find(p => p.id === b.dataset.ok).status = "approved"; save(); toast("Approved: +10 points for Ocean Bridge team."); viewCitizen(); });
    $$("[data-no]").forEach(b => b.onclick = () => { S.proofs.find(p => p.id === b.dataset.no).status = "rejected"; save(); viewCitizen(); });
    const m = makeMap($("#umap"), { tiles: mode === "dark" ? "dark_all" : "light_all" });
    if (m) {
      evs.forEach(e => { const g = segById(e.seg), ps = people(e), on = e.id === UI.ev;
        L.marker([g.lat, g.lng], { icon: L.divIcon({ className: "", html: `<div class="pin${on ? " on" : ""}" style="--c:${KIND[e.kind][1]}">${av(ps[0], ps[0] === "ME")}<b>${S.events[e.id].joined}</b></div>`, iconSize: [64, 34], iconAnchor: [17, 17] }), title: g.name })
          .addTo(m).on("click", () => { UI.ev = e.id; viewCitizen(); }); });
      m.setView([selSeg.lat, selSeg.lng], region().zoom, { animate: false });
    }
  }

  /* ---------- routing ---------- */
  const VIEWS = { map: viewMap, review: viewReview, route: viewRoute, citizen: viewCitizen };
  function render() {
    const v = (location.hash.slice(1) || "map");
    const view = VIEWS[v] ? v : "map";
    $$(".nav a").forEach(a => a.setAttribute("aria-current", a.dataset.view === view ? "page" : "false"));
    $$(".region button").forEach(b => b.setAttribute("aria-checked", String(b.dataset.region === S.region)));
    renderPipe();
    document.body.dataset.view = view;
    if (view === "review" && UI.map) { UI.map.remove(); UI.map = null; }
    VIEWS[view]();
    document.title = { map: "Priority map", review: "Detection review", route: "Routes & tasks", citizen: "Citizen clean-ups" }[view] + " · Ocean Bridge";
  }
  window.addEventListener("hashchange", () => { render(); $("#view").focus({ preventScroll: true }); window.scrollTo(0, 0); });
  $$(".region button").forEach(b => b.onclick = () => { S.region = b.dataset.region; UI.selected = null; UI.review = null; UI.reviewSeg = null; UI.routePick = null; save(); render(); });
  $("#resetBtn").onclick = () => { S = fresh(); UI.selected = null; UI.review = null; UI.reviewSeg = null; UI.routePick = null; save(); toast("Demo data reset."); render(); };
  render();
})();
