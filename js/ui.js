/* ============================================================
   ui.js — ส่วนหน้าตา/การโต้ตอบของ DOM ทั้งหมด
   (ฟอร์มสร้างของประดับ, ป้ายคำอวยพร, รายการทั้งหมด, toast, ฯลฯ)
   ============================================================ */
import * as THREE from "three";
import { $, $$, el, SWATCHES, CHARMS, swatchHex, timeAgo, store } from "./util.js";
import { Studio } from "./studio.js";
import { LIVE } from "./api.js";

const cfg = window.XMAS_CONFIG || {};
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const coarse = matchMedia("(pointer: coarse)").matches;
const seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("th", { granularity: "grapheme" }) : null;
const graphemes = (s) => (seg ? [...seg.segment(s)].map((x) => x.segment) : Array.from(s));

export function createUI(h) {
  const ui = {};
  let thumbs = {};

  /* ---------- Toast ---------- */
  ui.toast = (msg, type = "", ms = 4000) => {
    const t = el("div", { class: "toast " + type, role: "status" }, msg);
    $("#toasts").append(t); setTimeout(() => t.remove(), ms);
    while ($("#toasts").children.length > 3) $("#toasts").firstChild.remove();
  };

  /* ---------- Splash ---------- */
  ui.splash = { msg: (m) => ($("#splashMsg").textContent = m), done: () => { $("#splash").classList.add("is-done"); setTimeout(() => $("#splash").remove(), 1000); } };

  /* ---------- แถบ/เครื่องมือ ---------- */
  ui.setCount = (n) => { $("#listCount").textContent = n; };
  ui.setLock = (unlocked) => { const b = $("#btnLock"); b.setAttribute("aria-pressed", String(unlocked)); b.setAttribute("aria-label", unlocked ? "ล็อกต้นไม้" : "ปลดล็อกต้นไม้เพื่อย้าย"); };
  ui.setMuted = (m) => $("#btnSound").setAttribute("aria-pressed", String(m));
  ui.insets = () => ({ top: $(".topbar").offsetHeight + 4, bottom: document.body.classList.contains("is-hanging") ? $("#hangbar").offsetHeight + 24 : $("#dock").offsetHeight + 4 });
  ui.fadeHint = () => $("#hint").classList.add("is-gone");
  ui.setPlaceCursor = (on) => $("#stage").classList.toggle("is-place", on);
  ui.setCursor = (c) => { const s = $("#stage"); s.classList.toggle("is-pointer", c === "pointer"); s.classList.toggle("is-grabbing", c === "grabbing"); };
  ui.showTip = (text, x, y) => { const t = $("#hoverTip"); t.textContent = text; t.style.left = x + "px"; t.style.top = y + "px"; t.hidden = false; };
  ui.hideTip = () => { $("#hoverTip").hidden = true; };

  $("#btnZoomIn").onclick = () => h.onZoom(1.4);
  $("#btnZoomOut").onclick = () => h.onZoom(1 / 1.4);
  $("#btnReset").onclick = () => h.onReset();
  $("#btnLock").onclick = () => h.onToggleLock();
  $("#btnLights").onclick = () => h.onLights();
  $("#btnSound").onclick = () => h.onToggleSound();
  $("#btnList").onclick = () => ui.openDrawer();
  $("#btnHang").onclick = () => h.onHangClick();
  $("#btnHangCancel").onclick = () => h.onHangCancel();
  $("#btnHangOk").onclick = () => h.onHangOk();
  $("#demoChip").hidden = LIVE;
  $("#demoChip").onclick = () => ui.toast("ตอนนี้เป็นโหมดเดโม ข้อมูลอยู่ในเครื่องนี้เท่านั้น — วาง URL ของ Google Apps Script ลงในไฟล์ config.js เพื่อเก็บข้อมูลร่วมกัน", "", 7000);

  /* ---------- โหมดเลือกตำแหน่ง ---------- */
  ui.showHang = (text) => { document.body.classList.add("is-hanging"); $("#hangText").textContent = text; $("#hangbar").hidden = false; ui.setPlaceCursor(true); };
  ui.hideHang = () => { document.body.classList.remove("is-hanging"); $("#hangbar").hidden = true; ui.setPlaceCursor(false); ui.hangBusy(false); };
  ui.hangBusy = (b) => { const ok = $("#btnHangOk"); ok.disabled = b; ok.textContent = b ? "กำลังแขวน…" : "แขวนตรงนี้"; $("#btnHangCancel").disabled = b; };

  /* ---------- Confirm ---------- */
  ui.confirm = () => new Promise((res) => {
    const m = $("#confirm"); m.hidden = false; $("#confirmNo").focus();
    const done = (v) => { m.hidden = true; $("#confirmYes").onclick = $("#confirmNo").onclick = null; res(v); };
    $("#confirmYes").onclick = () => done(true); $("#confirmNo").onclick = () => done(false);
  });

  /* ============================================================
     ฟอร์มสร้างของประดับ
     ============================================================ */
  const S = { kind: "charm", charm: "snowman", color: "cherry", studio: null, photo: null, tex: null, resolve: null };
  const crop = { canvas: $("#cropCanvas"), ctx: $("#cropCanvas").getContext("2d"), bmp: null, zoom: 1, ox: 0, oy: 0 };

  ui.setThumbs = (t) => { thumbs = t; if (S.resolve) buildCharmGrid(); };

  let gridThumbs = null;
  function updateGridThumbs() {
    if (!S.studio) return;
    try { gridThumbs = S.studio.thumbs(new THREE.Color(swatchHex(S.color)).getHex()); } catch (e) { console.warn("grid thumbs", e); return; }
    $$(".charm").forEach((b) => { const src = gridThumbs[b.dataset.id]; const img = b.querySelector("img"); if (img) img.src = src; else if (src) b.replaceChild(el("img", { src, alt: "", draggable: "false" }), b.querySelector(".ph")); });
  }
  function buildCharmGrid() {
    const g = $("#charmGrid"); g.replaceChildren();
    for (const c of CHARMS) {
      const b = el("button", { class: "charm", type: "button", role: "radio", "aria-checked": String(S.charm === c.id), "data-id": c.id },
        (gridThumbs || thumbs)[c.id] ? el("img", { src: (gridThumbs || thumbs)[c.id], alt: "", draggable: "false" }) : el("div", { class: "ph" }), el("span", {}, c.name));
      b.onclick = () => { S.charm = c.id; S.kind = "charm"; syncSel(); refresh(); h.sfxTick?.(); };
      g.append(b);
    }
  }
  function buildSwatches() {
    const w = $("#swatches"); w.replaceChildren();
    for (const s of SWATCHES) {
      const b = el("button", { class: "sw", type: "button", role: "radio", "aria-checked": String(S.color === s.id), "aria-label": s.name, title: s.name, style: `--c:${s.hex}`, "data-id": s.id });
      b.onclick = () => { S.color = s.id; syncSel(); refresh(); updateGridThumbs(); };
      w.append(b);
    }
  }
  function syncSel() {
    $$(".charm").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.id === S.charm)));
    $$(".sw").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.id === S.color)));
    const photo = S.kind === "photo";
    $("#segCharm").setAttribute("aria-selected", String(!photo)); $("#segPhoto").setAttribute("aria-selected", String(photo));
    $("#charmGrid").hidden = photo; $("#photoPane").hidden = !photo;
    $("#colorLbl").textContent = photo ? "สีของโบว์" : "สีของหมวก ผ้าพันคอ และโบว์";
    $("#cropWrap").hidden = !crop.bmp; $("#dropZone").hidden = !!crop.bmp;
  }
  function refresh() {
    if (!S.studio) return;
    const photo = S.kind === "photo";
    S.studio.set({ kind: S.kind, charm: S.charm, accent: new THREE.Color(swatchHex(S.color)).getHex(), texture: photo ? S.tex : null });
    $("#studioLabel").textContent = photo ? (crop.bmp ? "รูปของคุณ" : "เลือกรูปด้านล่าง") : CHARMS.find((c) => c.id === S.charm)?.name || "";
  }

  /* ---------- ตัวครอปรูป ---------- */
  function drawCrop() {
    const { ctx, canvas, bmp } = crop; if (!bmp) return;
    const N = canvas.width, sc = Math.max(N / bmp.width, N / bmp.height) * crop.zoom, w = bmp.width * sc, hh = bmp.height * sc;
    const mx = Math.max(0, (w - N) / 2), my = Math.max(0, (hh - N) / 2);
    crop.ox = Math.min(mx, Math.max(-mx, crop.ox)); crop.oy = Math.min(my, Math.max(-my, crop.oy));
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, N, N); ctx.drawImage(bmp, (N - w) / 2 + crop.ox, (N - hh) / 2 + crop.oy, w, hh);
    if (S.tex) S.tex.needsUpdate = true;
  }
  async function loadPhoto(file) {
    if (!file || !file.type.startsWith("image/")) return ui.toast("เลือกไฟล์รูปภาพเท่านั้นนะ", "err");
    try { crop.bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch { try { crop.bmp = await createImageBitmap(file); } catch { return ui.toast("เปิดรูปนี้ไม่ได้ ลองรูปอื่นดูนะ", "err"); } }
    crop.zoom = 1; crop.ox = crop.oy = 0; $("#cropZoom").value = 1;
    if (!S.tex) { S.tex = new THREE.CanvasTexture(crop.canvas); S.tex.colorSpace = THREE.SRGBColorSpace; S.tex.anisotropy = 4; }
    drawCrop(); S.kind = "photo"; $("#errPhoto").hidden = true; syncSel(); refresh();
  }
  $("#fileInput").onchange = (e) => { loadPhoto(e.target.files[0]); e.target.value = ""; };
  $("#btnChangePhoto").onclick = () => $("#fileInput").click();
  $("#cropZoom").oninput = (e) => { crop.zoom = +e.target.value; drawCrop(); };
  { const dz = $("#dropZone");
    dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("is-over"); });
    dz.addEventListener("dragleave", () => dz.classList.remove("is-over"));
    dz.addEventListener("drop", (e) => { e.preventDefault(); dz.classList.remove("is-over"); loadPhoto(e.dataTransfer.files[0]); }); }
  { const fr = $(".crop-frame"); let d = null;
    fr.addEventListener("pointerdown", (e) => { d = { x: e.clientX, y: e.clientY, ox: crop.ox, oy: crop.oy }; fr.setPointerCapture(e.pointerId); fr.style.cursor = "grabbing"; });
    fr.addEventListener("pointermove", (e) => { if (!d) return; const k = crop.canvas.width / fr.clientWidth; crop.ox = d.ox + (e.clientX - d.x) * k; crop.oy = d.oy + (e.clientY - d.y) * k; drawCrop(); });
    const end = () => { d = null; fr.style.cursor = ""; }; fr.addEventListener("pointerup", end); fr.addEventListener("pointercancel", end); }

  function exportPhoto() {
    for (const [size, q] of [[224, 0.82], [224, 0.7], [200, 0.66], [176, 0.6], [150, 0.55]]) {
      const c = document.createElement("canvas"); c.width = c.height = size; c.getContext("2d").drawImage(crop.canvas, 0, 0, size, size);
      const url = c.toDataURL("image/jpeg", q); if (url.length <= 44000) return url;
    }
    return null;
  }

  /* ---------- เปิด/ปิดฟอร์ม ---------- */
  $("#segCharm").onclick = () => { S.kind = "charm"; syncSel(); refresh(); };
  $("#segPhoto").onclick = () => { S.kind = "photo"; syncSel(); refresh(); };
  $("#fWish").oninput = (e) => { $("#wishCount").textContent = `${e.target.value.length}/${cfg.MAX_WISH || 240}`; };
  $("#fName").oninput = () => { $("#fName").closest(".field").classList.remove("is-bad"); $("#errName").hidden = true; };

  ui.compose = () => new Promise((resolve) => {
    S.resolve = resolve; S.kind = "charm"; gridThumbs = null;
    $("#fName").value = store.get("name", ""); $("#fWish").value = ""; $("#wishCount").textContent = `0/${cfg.MAX_WISH || 240}`;
    $("#errName").hidden = $("#errPhoto").hidden = true;
    buildCharmGrid(); buildSwatches(); syncSel();
    $("#scrim").hidden = false; $("#composer").hidden = false;
    $(".sheet-body", $("#composer")).scrollTop = 0;
    requestAnimationFrame(() => {
      S.studio = new Studio($("#studioCanvas")); S.studio.start(); refresh(); updateGridThumbs();
      if (!coarse) $("#fName").focus({ preventScroll: true });
    });
  });
  function closeComposer(result) {
    if (!S.resolve) return;
    $("#composer").hidden = true; $("#scrim").hidden = true;
    S.studio?.dispose(); S.studio = null;
    const r = S.resolve; S.resolve = null; r(result);
  }
  $("#btnNext").onclick = () => {
    const name = $("#fName").value.trim();
    if (!name) { const f = $("#fName").closest(".field"); f.classList.remove("is-bad"); void f.offsetWidth; f.classList.add("is-bad"); $("#errName").hidden = false; $("#fName").focus(); return; }
    let image = null;
    if (S.kind === "photo") {
      if (!crop.bmp) { $("#errPhoto").hidden = false; return; }
      image = exportPhoto(); if (!image) return ui.toast("รูปนี้ใหญ่เกินไป ลองรูปอื่นนะ", "err");
    }
    store.set("name", name);
    closeComposer({ name, kind: S.kind, charm: S.charm, color: S.color, wish: $("#fWish").value.trim(), image });
  };
  $$("#composer [data-close]").forEach((b) => (b.onclick = () => closeComposer(null)));

  /* ============================================================
     ป้ายคำอวยพร
     ============================================================ */
  let typeTimer = null;
  ui.showTag = ({ name, time }) => {
    clearTimeout(typeTimer);
    const tag = $("#tag"); tag.classList.remove("is-closing"); tag.hidden = false; document.body.classList.add("has-tag");
    const sw = $("#tagSwing"); sw.style.animation = "none"; void sw.offsetWidth; sw.style.animation = "";
    $("#tagName").textContent = name; $("#tagTime").textContent = time ? timeAgo(time) : "";
    $("#tagLoading").hidden = false; $("#tagWish").hidden = true; $("#tagActions").hidden = true;
  };
  ui.revealTag = ({ wish, mine }) => {
    $("#tagLoading").hidden = true;
    const p = $("#tagWish"); p.hidden = false; p.replaceChildren(); p.classList.toggle("is-empty", !wish); p.scrollTop = 0;
    $("#tagActions").hidden = !mine;
    if (!wish) { p.textContent = "ไม่ได้เขียนอะไรไว้ แต่ส่งความสุขมาให้เต็ม ๆ เลย 🤍"; return; }
    const parts = graphemes(wish), spans = parts.map((c) => { const s = el("span", {}, c); s.style.opacity = reduced ? 1 : 0; return s; });
    p.append(...spans);
    if (reduced) return;
    const total = Math.min(2200, Math.max(700, parts.length * 32)), t0 = performance.now(); let shown = 0;
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / total), n = Math.floor(k * parts.length);
      for (; shown < n; shown++) { spans[shown].style.opacity = 1; }
      if (k < 1) typeTimer = setTimeout(step, 16);
    };
    typeTimer = setTimeout(step, 380);
  };
  ui.tagError = (msg) => { $("#tagLoading").hidden = true; const p = $("#tagWish"); p.hidden = false; p.classList.add("is-empty"); p.textContent = msg; };
  ui.hideTag = () => {
    const tag = $("#tag"); if (tag.hidden) return; clearTimeout(typeTimer); document.body.classList.remove("has-tag");
    tag.classList.add("is-closing"); setTimeout(() => { if (tag.classList.contains("is-closing")) tag.hidden = true; }, 380);
  };
  ui.tagOpen = () => !$("#tag").hidden && !$("#tag").classList.contains("is-closing");
  $("[data-close-tag]").onclick = () => h.onTagClose();
  $("#btnMove").onclick = () => h.onTagMove();
  $("#btnRemove").onclick = () => h.onTagRemove();

  /* ============================================================
     รายการทั้งหมด
     ============================================================ */
  const sparkSvg = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  const openSvg = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function renderList() {
    const data = h.getList(), q = $("#drawerSearch").value.trim().toLowerCase(), ul = $("#drawerList");
    const rows = data.items.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).filter((i) => !q || i.name.toLowerCase().includes(q));
    const readCount = data.items.filter((i) => data.opened.has(i.id) || data.mine[i.id]).length;
    $("#drawerStat").textContent = data.items.length ? `${data.items.length} ชิ้น · อ่านแล้ว ${readCount}` : "";
    ul.replaceChildren();
    if (!rows.length) { ul.append(el("li", { class: "empty" }, q ? "ไม่พบชื่อนี้" : "ต้นยังโล่งอยู่เลย เป็นคนแรกที่แขวนของประดับนะ")); return; }
    for (const it of rows) {
      const isMine = !!data.mine[it.id], isRead = data.opened.has(it.id);
      const img = it.kind === "photo" ? data.images[it.id] : thumbs[it.charm];
      const th = el("span", { class: "thumb" + (it.kind === "photo" ? " photo" : "") }); if (img) th.style.backgroundImage = `url(${img})`;
      const st = el("span", { class: "st " + (isMine ? "mine" : isRead ? "read" : ""), html: (isMine ? "ของคุณ" : isRead ? openSvg + "อ่านแล้ว" : sparkSvg + "ยังไม่ได้อ่าน") });
      const b = el("button", { class: "row", type: "button" }, th, el("span", { class: "who" }, el("b", {}, it.name), el("small", {}, timeAgo(it.createdAt))), st);
      b.onclick = () => { ui.closeDrawer(); h.onPick(it.id); };
      ul.append(el("li", {}, b));
    }
  }
  ui.openDrawer = () => { $("#scrim").hidden = false; $("#drawer").hidden = false; $("#drawerSearch").value = ""; renderList(); };
  ui.closeDrawer = () => { $("#drawer").hidden = true; if (!S.resolve) $("#scrim").hidden = true; };
  ui.refreshDrawer = () => { if (!$("#drawer").hidden) renderList(); };
  $("#drawerSearch").oninput = renderList;
  $$("#drawer [data-close]").forEach((b) => (b.onclick = ui.closeDrawer));

  $("#scrim").onclick = () => { if (S.resolve) closeComposer(null); else ui.closeDrawer(); };
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("#confirm").hidden) $("#confirmNo").click();
    else if (S.resolve) closeComposer(null);
    else if (!$("#drawer").hidden) ui.closeDrawer();
    else if (ui.tagOpen()) h.onTagClose();
    else if (document.body.classList.contains("is-hanging")) h.onHangCancel();
  });

  return ui;
}
