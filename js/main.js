/* ============================================================
   main.js — ประสานทุกส่วนเข้าด้วยกัน
   ============================================================ */
import * as THREE from "three";
import { createStage } from "./stage.js";
import { createTree } from "./tree.js";
import { createLights } from "./lights.js";
import { createGifts } from "./gifts.js";
import { Ornament, STRING } from "./ornaments.js";
import { createFx } from "./fx.js";
import { api, LIVE } from "./api.js";
import { createUI } from "./ui.js";
import { sfx } from "./audio.js";
import { makeThumbs } from "./studio.js";
import { store, clamp, damp, smoothstep, $ } from "./util.js";

const cfg = window.XMAS_CONFIG || {};
const TREE_H = 6.4;
const coarse = matchMedia("(pointer: coarse)").matches;
const isPhone = () => innerWidth < 700;

/* ---------- state ---------- */
const ornaments = new Map();
const wishCache = new Map(), imageCache = new Map();
const imgQueue = new Set(); let imgBusy = false;
const recentOwn = new Map();
let mine = store.get("mine", {});
let opened = new Set(store.get("opened", []));
let mode = "explore";           // explore | hang
let ghost = null, ghostMeta = null, ghostGoal = new THREE.Vector3(), busy = false;
let unlocked = false, selectedId = null, thumbs = {};
let stage, tree, lights, gifts, fx, ui;

/* ---------- ส่วนเตรียมเวที ---------- */
async function boot() {
  const canvas = $("#stage");
  ui = createUI({
    onZoom: (f) => stage.zoomBy(f), onReset: () => stage.reset(),
    onToggleLock() { unlocked = !unlocked; ui.setLock(unlocked); ui.toast(unlocked ? "ปลดล็อกแล้ว ลากต้นไม้ไปวางตรงไหนก็ได้" : "ล็อกต้นไม้แล้ว", unlocked ? "ok" : ""); },
    onLights() { ui.toast("ไฟประดับ: " + lights.nextMode(), "ok", 2200); sfx.tick(); },
    onToggleSound() { sfx.setMuted(!sfx.muted); ui.setMuted(sfx.muted); if (!sfx.muted) sfx.chime(); },
    onHangClick, onHangCancel: exitHang, onHangOk: confirmHang,
    onTagClose: closeTag, onTagMove, onTagRemove,
    getList: () => ({ items: [...ornaments.values()].map((o) => o.data), opened, mine, images: Object.fromEntries(imageCache) }),
    onPick: (id) => openOrnament(id), sfxTick: () => sfx.tick(),
  });
  ui.setMuted(sfx.muted);

  try { stage = createStage(canvas); } catch (e) {
    ui.splash.msg("เบราว์เซอร์นี้ยังแสดงภาพ 3 มิติไม่ได้ ลองเปิดด้วย Chrome หรือ Safari รุ่นใหม่ดูนะ"); console.error(e); return;
  }
  ui.splash.msg("กำลังประดับต้นคริสต์มาส…");
  try { tree = await createTree({ url: cfg.TREE_IMAGE || "assets/tree.webp", height: TREE_H }); }
  catch (e) { ui.splash.msg("โหลดรูปต้นไม้ไม่สำเร็จ ลองรีเฟรชอีกครั้งนะ"); console.error(e); return; }

  stage.scene.add(tree.group);
  lights = createLights(tree, stage); tree.group.add(lights.group);
  gifts = createGifts(); stage.scene.add(gifts.group);
  fx = createFx(stage);

  const layout = store.get("layout", null);
  if (layout?.tree) { tree.group.position.x = clamp(+layout.tree.x || 0, -3.6, 3.6); tree.group.position.z = clamp(+layout.tree.z || 0, -3, 0.3); }
  if (layout?.gifts) gifts.restore(layout.gifts);

  stage.fit(tree.W, tree.H); resize(); stage.reset(); stage.clampView(true);
  addEventListener("resize", resize); addEventListener("orientationchange", () => setTimeout(resize, 250));
  new ResizeObserver(resize).observe(document.documentElement);
  bindInput(canvas);

  /* วนเฟรม */
  let last = performance.now(), T = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
    lights.update(T); gifts.update(dt, T); fx.update(dt);
    for (const o of ornaments.values()) o.update(T, dt);
    if (ghost) { ghost.root.position.lerp(ghostGoal, 1 - Math.exp(-20 * dt)); ghost.update(T, dt); ghost.kick = Math.max(ghost.kick, 0.12); }
    stage.tick(dt, T);
  };
  requestAnimationFrame(frame);

  /* โหลดข้อมูลของทุกคน */
  await refresh(true);
  ui.splash.done();
  setTimeout(() => { try { thumbs = makeThumbs(); ui.setThumbs(thumbs); ui.refreshDrawer(); } catch (e) { console.warn("thumbs", e); } }, 400);
  setInterval(() => { if (!document.hidden) refresh(false); }, cfg.POLL_MS || 20000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(false); });
  setTimeout(ui.fadeHint, 14000);
  window.__xmas = { stage, tree, ornaments, gifts, lights, get ghost() { return ghost; } };
}

function resize() { stage.resize(innerWidth, innerHeight, ui.insets()); }
const saveLayout = () => store.set("layout", { tree: { x: +tree.group.position.x.toFixed(3), z: +tree.group.position.z.toFixed(3) }, gifts: gifts.serialize() });

/* ============================================================
   ข้อมูล: ดึง / ซิงก์ของประดับ
   ============================================================ */
function addOrnament(item, { drop = false, delay = 0 } = {}) {
  const o = new Ornament({ ...item }, tree);
  o.setOpened(opened.has(item.id) || !!mine[item.id]);
  tree.group.add(o.root); ornaments.set(item.id, o);
  if (drop) o.dropIn(delay);
  if (item.hasImage || item.kind === "photo") { if (imageCache.has(item.id)) o.setImage(imageCache.get(item.id)); else imgQueue.add(item.id); }
  return o;
}
function removeOrnament(id) { const o = ornaments.get(id); if (!o) return; tree.group.remove(o.root); o.dispose(); ornaments.delete(id); }

async function refresh(initial) {
  try {
    const items = await api.list(); const seen = new Set(), fresh = [];
    for (const it of items) {
      seen.add(it.id); const ex = ornaments.get(it.id);
      if (!ex) fresh.push(it);
      else if ((Math.abs(it.u - ex.data.u) > 1e-4 || Math.abs(it.v - ex.data.v) > 1e-4) && ghostMeta?.moveId !== it.id) { ex.setPos(it.u, it.v); ex.pop(0.6); }
    }
    // เรียงจากบนลงล่าง ให้ตอนเปิดหน้าเว็บของประดับค่อย ๆ ตกลงมาเรียงกัน
    fresh.sort((a, b) => a.v - b.v);
    fresh.forEach((it, i) => addOrnament(it, { drop: true, delay: initial ? 1.2 + Math.min(i * 0.09, 2.6) : i * 0.25 }));
    for (const id of [...ornaments.keys()]) {
      const own = recentOwn.get(id); if (own && Date.now() - own < 45000) continue;
      if (!seen.has(id) && ghostMeta?.moveId !== id) { if (selectedId === id) closeTag(); removeOrnament(id); }
    }
    ui.setCount(ornaments.size); ui.refreshDrawer();
    if (!initial && fresh.length) { ui.toast(fresh.length === 1 ? `${fresh[0].name} เพิ่งแขวนของประดับใหม่ ✨` : `มีของประดับใหม่ ${fresh.length} ชิ้น ✨`, "ok", 3500); sfx.pop(); }
    // ลองโหลดรูปที่ยังขาด
    for (const o of ornaments.values()) if (o.data.kind === "photo" && !imageCache.has(o.id)) imgQueue.add(o.id);
    pumpImages();
  } catch (e) {
    console.warn(e); if (initial) ui.toast("โหลดของประดับของเพื่อน ๆ ไม่สำเร็จ — " + (e.message || e), "err", 7000);
  }
}
async function pumpImages() {
  if (imgBusy || !imgQueue.size) return; imgBusy = true;
  try {
    while (imgQueue.size) {
      const ids = [...imgQueue].slice(0, 8); ids.forEach((i) => imgQueue.delete(i));
      try { const res = await api.images(ids); for (const [id, url] of Object.entries(res)) { imageCache.set(id, url); ornaments.get(id)?.setImage(url); } ui.refreshDrawer(); }
      catch (e) { console.warn("images", e); break; }
    }
  } finally { imgBusy = false; }
}

/* ============================================================
   เปิดคำอวยพร
   ============================================================ */
async function openOrnament(id) {
  const o = ornaments.get(id); if (!o) return;
  selectedId = id; stage.focus(o.center(), Math.max(stage.view.zoom, isPhone() ? 2.1 : 1.8), isPhone() ? 0.2 : 0.06);
  o.pop(); sfx.pop();
  const isMine = !!mine[id];
  ui.showTag({ name: o.data.name, time: o.data.createdAt });
  let wish = wishCache.get(id);
  if (wish === undefined) {
    try { wish = await api.wish(id); wishCache.set(id, wish); }
    catch (e) { if (selectedId === id) ui.tagError("เปิดไม่สำเร็จ " + (e.message || "ลองแตะอีกครั้งนะ")); return; }
  }
  if (selectedId !== id) return;
  ui.revealTag({ wish, mine: isMine });
  setTimeout(() => { if (selectedId === id) { sfx.chime(); fx.burst(o.center(), [0xffe3a0, 0xffffff, 0xffb3c1], 34); } }, 220);
  if (!opened.has(id)) { opened.add(id); store.set("opened", [...opened]); }
  o.setOpened(true); ui.refreshDrawer();
}
function closeTag() { selectedId = null; ui.hideTag(); }

/* ============================================================
   โหมดแขวน: เลือกตำแหน่งบนต้นไม้
   ============================================================ */
async function onHangClick() {
  if (mode === "hang") return; closeTag(); sfx.unlock();
  const draft = await ui.compose(); if (draft) startHang(draft, null);
}
function startHang(draft, moveOrn) {
  mode = "hang"; ghostMeta = { draft, moveId: moveOrn ? moveOrn.id : null };
  const base = moveOrn ? { ...moveOrn.data } : { name: draft.name, kind: draft.kind, charm: draft.charm, color: draft.color, u: 0.5, v: 0.5 };
  ghost = new Ornament({ ...base, id: "ghost" }, tree);
  const img = moveOrn ? imageCache.get(moveOrn.id) : draft.image; if (img) ghost.setImage(img);
  ghost.setOpened(false); tree.group.add(ghost.root);
  if (moveOrn) moveOrn.root.visible = false;
  ui.showHang(moveOrn ? "ลากเพื่อย้ายไปตำแหน่งใหม่ แล้วกด “แขวนตรงนี้”" : "ลากของประดับไปวางบนต้นไม้ แล้วกด “แขวนตรงนี้”");
  resize();
  // จุดเริ่มต้น: กลางจอ
  if (moveOrn) { ghostGoal.copy(tree.local(base.u, base.v)); ghost.root.position.copy(ghostGoal); }
  else { aimGhost(innerWidth / 2, innerHeight * 0.42); ghost.root.position.copy(ghostGoal).add(new THREE.Vector3(0, 0.6, 0)); }
  ghost.kick = 0.5; sfx.pop();
}
function exitHang() {
  if (ghost) { tree.group.remove(ghost.root); ghost.dispose(); }
  if (ghostMeta?.moveId) { const o = ornaments.get(ghostMeta.moveId); if (o) o.root.visible = true; }
  ghost = null; ghostMeta = null; mode = "explore"; ui.hideHang(); resize();
}

/** วางที่ตำแหน่งนิ้ว/เมาส์ (ถือว่านิ้วอยู่กลางตัวของประดับ) แล้วดันให้อยู่บนต้นไม้และไม่ทับชิ้นอื่น */
function aimGhost(cx, cy) {
  if (!ghost) return;
  const r = stage.ray(cx, cy), inv = new THREE.Matrix4().copy(tree.group.matrixWorld).invert();
  const o = r.ray.origin.clone().applyMatrix4(inv), d = r.ray.direction.clone().transformDirection(inv);
  if (Math.abs(d.z) < 1e-4) return;
  const pl = 0.4, t = (pl - o.z) / d.z, p = o.addScaledVector(d, t);
  const hookY = p.y + (ghost.height + STRING) / 2;
  let { u, v } = tree.toUV(p.x, hookY);
  ({ u, v } = freeSpot(u, v, ghostMeta?.moveId));
  ghost.data.u = u; ghost.data.v = v; ghostGoal.copy(tree.local(u, v));
}
function freeSpot(u, v, except) {
  const pos = [...ornaments.values()].filter((o) => o.id !== except && o.root.visible).map((o) => o.root.position);
  const ok = (uu, vv) => { const p = tree.local(uu, vv); return pos.every((q) => ((p.x - q.x) / 0.5) ** 2 + ((p.y - q.y) / 0.54) ** 2 >= 1); };
  const c = tree.clampToTree(u, v); if (ok(c.u, c.v)) return c;
  for (let r = 0.07; r < 2.4; r += 0.07) {
    const n = Math.max(8, Math.ceil((r * 6.283) / 0.16));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + Math.PI / 2, q = tree.clampToTree(c.u + (Math.cos(a) * r) / tree.W, c.v - (Math.sin(a) * r) / tree.H);
      if (ok(q.u, q.v)) return q;
    }
  }
  return c;
}

async function confirmHang() {
  if (!ghost || busy) return; busy = true; ui.hangBusy(true);
  const u = +ghost.data.u.toFixed(4), v = +ghost.data.v.toFixed(4);
  try {
    if (ghostMeta.moveId) {
      const id = ghostMeta.moveId; await api.move(id, mine[id], u, v);
      const o = ornaments.get(id); exitHang(); if (o) { o.setPos(u, v); o.pop(); fx.burst(o.center(), undefined, 24); } sfx.hang(); ui.toast("ย้ายเรียบร้อยแล้ว", "ok");
    } else {
      const d = ghostMeta.draft;
      const res = await api.add({ name: d.name, kind: d.kind, charm: d.charm, color: d.color, wish: d.wish, image: d.image || "", u, v });
      mine[res.id] = res.editKey; store.set("mine", mine); wishCache.set(res.id, d.wish || ""); if (d.image) imageCache.set(res.id, d.image);
      recentOwn.set(res.id, Date.now()); exitHang();
      const o = addOrnament({ id: res.id, name: d.name, kind: d.kind, charm: d.charm, color: d.color, u, v, createdAt: res.createdAt || new Date().toISOString(), hasImage: !!d.image }, { drop: true });
      o.setOpened(true); ui.setCount(ornaments.size); ui.refreshDrawer();
      sfx.hang(); setTimeout(() => fx.burst(o.center(), [0xffe3a0, 0xffffff, 0xffb3c1, 0xa6dcff], 70, 1.3), 650);
      stage.focus(o.center(), Math.max(1.5, stage.view.zoom * 0.9), 0.02);
      ui.toast("แขวนเรียบร้อยแล้ว ✨ ใครแตะที่ของประดับคุณ ก็จะได้อ่านคำอวยพร", "ok", 5000);
    }
  } catch (e) { ui.toast((e && e.message) || "แขวนไม่สำเร็จ ลองอีกครั้งนะ", "err", 6500); ui.hangBusy(false); }
  finally { busy = false; }
}
function onTagMove() { const o = ornaments.get(selectedId); if (!o || !mine[o.id]) return; closeTag(); startHang(null, o); }
async function onTagRemove() {
  const id = selectedId; if (!id || !mine[id]) return;
  if (!(await ui.confirm())) return;
  try { await api.remove(id, mine[id]); removeOrnament(id); delete mine[id]; store.set("mine", mine); closeTag(); ui.setCount(ornaments.size); ui.refreshDrawer(); ui.toast("เอาของประดับลงแล้ว"); }
  catch (e) { ui.toast((e && e.message) || "ลบไม่สำเร็จ", "err"); }
}

/* ============================================================
   อินพุต: แตะ ลาก ซูม
   ============================================================ */
const _v = new THREE.Vector3();
function pickOrnament(cx, cy) {
  let best = null, bs = Infinity;
  for (const o of ornaments.values()) {
    if (!o.root.visible || !o.swing.visible) continue;
    const c = o.center(_v), p = stage.project(c); if (p.z > 1) continue;
    const thr = Math.max(o.radius * stage.pxPerUnit(c) * 1.3, coarse ? 28 : 18), d = Math.hypot(p.x - cx, p.y - cy);
    if (d < thr && d / thr < bs) { bs = d / thr; best = { o, dist: stage.camera.position.distanceTo(c) }; }
  }
  return best;
}
function pickGift(cx, cy) {
  const it = gifts.pick(stage.ray(cx, cy)); if (!it) return null;
  return { item: it, dist: stage.camera.position.distanceTo(it.getWorldPosition(new THREE.Vector3())) };
}
function onTree(cx, cy) {
  const hit = stage.ray(cx, cy).intersectObject(tree.core, false)[0]; if (!hit) return false;
  const u = hit.uv.x, v = 1 - hit.uv.y, b = tree.bounds(v); return v > 0.12 && u > b.l - 0.02 && u < b.r + 0.02;
}

function bindInput(canvas) {
  const ptr = new Map(); let G = null, lastTap = { t: 0, x: 0, y: 0 }, hoverO = null;

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); sfx.unlock(); ui.fadeHint(); ui.hideTip();
    if (ptr.size === 2) return startPinch();
    if (ptr.size > 2) return;
    const x = e.clientX, y = e.clientY, camBtn = e.button === 1 || e.button === 2 || e.shiftKey;
    if (camBtn) { G = { type: "cam", forcePan: true }; ui.setCursor("grabbing"); return; }
    if (mode === "hang") { G = { type: "ghost" }; aimGhost(x, y); ui.setCursor("grabbing"); return; }
    const orn = pickOrnament(x, y), gh = pickGift(x, y);
    if (orn && (!gh || orn.dist <= gh.dist)) { G = { type: "orn", orn: orn.o, x, y }; return; }
    if (gh) { const fp = stage.floorPoint(x, y); if (fp) { gifts.begin(gh.item, fp); G = { type: "gift", x, y, moved: false }; ui.setCursor("grabbing"); return; } }
    if (unlocked && onTree(x, y)) { G = beginTree(x, y); ui.setCursor("grabbing"); return; }
    G = { type: "cam", x, y, moved: false }; ui.setCursor("grabbing");
  });

  canvas.addEventListener("pointermove", (e) => {
    const p = ptr.get(e.pointerId);
    if (!p) return hover(e);
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptr.size >= 2) return updatePinch();
    if (!G) return;
    switch (G.type) {
      case "ghost": aimGhost(e.clientX, e.clientY); break;
      case "orn":
        if (Math.hypot(e.clientX - G.x, e.clientY - G.y) > 9) {
          if (unlocked) { G = beginTree(G.x, G.y); G.moved = true; ui.setCursor("grabbing"); moveTree(e.clientX, e.clientY); }   // ปลดล็อกต้นไม้อยู่ → ลากต่อจากของประดับ = ย้ายต้นไม้
          else { G = { type: "cam", moved: true }; ui.setCursor("grabbing"); }
        } break;
      case "gift": { const fp = stage.floorPoint(e.clientX, e.clientY); if (fp) { gifts.move(fp); if (Math.hypot(e.clientX - G.x, e.clientY - G.y) > 4) G.moved = true; } break; }
      case "tree": moveTree(e.clientX, e.clientY); G.moved = true; break;
      case "cam": {
        if (Math.hypot(dx, dy) > 0) G.moved = G.moved || (G.x !== undefined ? Math.hypot(e.clientX - G.x, e.clientY - G.y) > 6 : true);
        const pan = G.forcePan ? 1 : smoothstep(1.0, 1.6, stage.view.zoom);
        if (pan > 0) stage.pan(dx * pan, dy * pan);
        if (pan < 1) stage.orbit(dx * 0.0055 * (1 - pan), dy * 0.0035 * (1 - pan));
        break;
      }
    }
  });

  const end = (e) => {
    const had = ptr.delete(e.pointerId);
    if (!had) return;
    if (ptr.size === 1) { G = { type: "cam", moved: true, forcePan: false }; return; }   // เหลือนิ้วเดียวหลังซูม → ต่อด้วยการเลื่อนมุมมอง
    if (ptr.size > 0) return;
    const g = G; G = null; ui.setCursor("");
    if (!g) return;
    const cancelled = e.type === "pointercancel";
    if (g.type === "orn" && !cancelled) openOrnament(g.orn.id);
    else if (g.type === "gift") { const it = gifts.end(); if (it && !g.moved) { gifts.shake(it); sfx.pop(); } saveLayout(); }
    else if (g.type === "tree") saveLayout();
    else if (g.type === "cam" && !g.moved && !cancelled && mode !== "hang") {
      const now = performance.now();
      if (now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 28) { toggleZoom(e.clientX, e.clientY); lastTap.t = 0; }
      else lastTap = { t: now, x: e.clientX, y: e.clientY };
    }
  };
  canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("pointerleave", () => { ui.hideTip(); hoverO?.setHover(false); hoverO = null; stage.setSway(0, 0); });
  canvas.addEventListener("dblclick", (e) => { if (e.pointerType !== "touch") toggleZoom(e.clientX, e.clientY); });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); stage.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX, e.clientY); }, { passive: false });

  /* ลากต้นไม้: ซ้าย-ขวา = เลื่อนตามระนาบตั้งของต้นไม้, ขึ้น-ลง = ดันต้นไม้ไปไกล/ใกล้ (ไม่ใช้การทิ่มรังสีลงพื้น เพราะใกล้เส้นขอบฟ้าจะกระโดดไกลเกินไป) */
  function planeX(cx, cy, z) { const pl = new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), out = new THREE.Vector3(); return stage.ray(cx, cy).ray.intersectPlane(pl, out) ? out.x : null; }
  function beginTree(x, y) { const z0 = tree.group.position.z; return { type: "tree", x0: x, y0: y, tx0: tree.group.position.x, tz0: z0, px0: planeX(x, y, z0), moved: false }; }
  function moveTree(x, y) {
    if (!G || G.type !== "tree") return; const px = planeX(x, y, G.tz0);
    if (px != null && G.px0 != null) tree.group.position.x = clamp(G.tx0 + (px - G.px0), -3.6, 3.6);
    tree.group.position.z = clamp(G.tz0 + (y - G.y0) * 0.011, -3, 0.3);
  }
  function toggleZoom(x, y) { if (stage.view.zoom > 1.4) stage.reset(); else stage.zoomBy(2.1 / stage.view.zoom, x, y); }
  function startPinch() {
    if (G?.type === "gift") { gifts.end(); saveLayout(); } if (G?.type === "tree") saveLayout();
    const [a, b] = [...ptr.values()]; G = { type: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: stage.view.zoom, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; ui.setCursor("grabbing");
  }
  function updatePinch() {
    if (G?.type !== "pinch") return; const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    stage.zoomBy((G.z0 * (d / G.d0)) / stage.view.zoom, mx, my); stage.pan(mx - G.mx, my - G.my); G.mx = mx; G.my = my;
  }
  function hover(e) {
    if (e.pointerType !== "mouse") return;
    stage.setSway((e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * 2);
    if (mode === "hang") return;
    const o = pickOrnament(e.clientX, e.clientY), gh = !o && pickGift(e.clientX, e.clientY);
    if ((o?.o || null) !== hoverO) { hoverO?.setHover(false); hoverO = o?.o || null; hoverO?.setHover(true); }
    ui.setCursor(o || gh ? "pointer" : "");
    if (o) ui.showTip(o.o.data.name, e.clientX, e.clientY - 14); else ui.hideTip();
  }
}

boot();
