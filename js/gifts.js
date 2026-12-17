/* ============================================================
   gifts.js — กล่องของขวัญใต้ต้นไม้ (ลากย้ายได้ ไม่ทับกัน)
   ============================================================ */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/RoundedBoxGeometry.js";
import { softShadowTexture } from "./stage.js";
import { clamp, damp } from "./util.js";

function patternTexture(base, kind, ink = "#ffffff") {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d"); x.fillStyle = base; x.fillRect(0, 0, 256, 256); x.fillStyle = ink; x.strokeStyle = ink;
  if (kind === "dots") for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { x.globalAlpha = 0.85; x.beginPath(); x.arc(32 + i * 64 + (j % 2) * 32, 32 + j * 64, 9, 0, 6.3); x.fill(); }
  if (kind === "stripes") { x.globalAlpha = 0.8; x.lineWidth = 14; for (let i = -4; i < 8; i++) { x.beginPath(); x.moveTo(i * 48, 256); x.lineTo(i * 48 + 256, 0); x.stroke(); } }
  if (kind === "stars") { x.globalAlpha = 0.9; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const cx = 43 + i * 85 + (j % 2) * 20, cy = 43 + j * 85; x.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 6 : 14; x[k ? "lineTo" : "moveTo"](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const SPECS = [
  { size: [0.98, 0.82, 0.98], color: "#b02a3c", ribbon: 0xeccb78, x: -1.2, z: 1.3, ry: 0.35 },
  { size: [0.74, 0.6, 0.74],  color: "#2c7a54", ribbon: 0xf5ecd8, pattern: "dots", x: -0.15, z: 2.05, ry: -0.25 },
  { size: [0.62, 0.62, 0.62], color: "#d2ab7e", ribbon: 0xc23a46, pattern: "stars", ink: "#b98a5a", x: 1.05, z: 1.55, ry: 0.5 },
  { size: [0.46, 0.4, 0.46],  color: "#e5bb5e", ribbon: 0x8f1f30, x: 0.5, z: 2.7, ry: 0.15 },
  { size: [0.9, 0.46, 0.66],  color: "#5f9cc0", ribbon: 0xffffff, pattern: "stripes", ink: "#d8ecf7", x: 1.75, z: 2.45, ry: -0.4 },
  { hat: true, size: [0.74, 0.5, 0.74], color: "#e7a0b1", ribbon: 0xeccb78, x: -1.85, z: 2.4, ry: 0 },
];

function buildGift(spec) {
  const g = new THREE.Group(), [w, h, d] = spec.size;
  const rib = new THREE.MeshStandardMaterial({ color: spec.ribbon, roughness: 0.42, metalness: spec.ribbon === 0xeccb78 ? 0.45 : 0, envMapIntensity: 0.9 });
  const map = patternTexture(spec.color, spec.pattern, spec.ink);
  const body = new THREE.MeshStandardMaterial({ map, roughness: 0.55, envMapIntensity: 0.6 });
  const top = h; let footprint;

  if (spec.hat) {
    const r = w / 2;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 40), body); b.position.y = h / 2; g.add(b);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r * 1.06, h * 0.2, 40), body); lid.position.y = h - h * 0.1; g.add(lid);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.01, r * 1.01, h * 0.18, 40), rib); band.position.y = h * 0.38; g.add(band);
    footprint = r * 1.1;
  } else {
    const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, 0.045), body); b.position.y = h / 2; g.add(b);
    const lid = new THREE.Mesh(new RoundedBoxGeometry(w * 1.06, h * 0.2, d * 1.06, 4, 0.04), body); lid.position.y = h - h * 0.1; g.add(lid);
    const rw = Math.min(w, d) * 0.17;
    const r1 = new THREE.Mesh(new RoundedBoxGeometry(rw, h * 1.004, d * 1.075, 3, 0.012), rib); r1.position.y = h / 2; g.add(r1);
    const r2 = new THREE.Mesh(new RoundedBoxGeometry(w * 1.075, h * 1.004, rw, 3, 0.012), rib); r2.position.y = h / 2; g.add(r2);
    footprint = Math.max(w, d) * 0.62;
  }
  // โบว์
  const s = Math.min(w, d) * 1.0, by = top + (spec.hat ? 0.0 : 0.0);
  for (const k of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.13 * s, 0.038 * s, 12, 28), rib);
    loop.scale.set(1, 1.35, 0.55); loop.position.set(k * 0.13 * s, by + 0.1 * s, 0); loop.rotation.z = -k * 0.72; g.add(loop);
    const tail = new THREE.Mesh(new RoundedBoxGeometry(0.075 * s, 0.26 * s, 0.014 * s, 2, 0.005), rib);
    tail.position.set(k * 0.09 * s, by + 0.02 * s, 0.03 * s); tail.rotation.z = k * 0.45; g.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.06 * s, 16, 12), rib); knot.position.set(0, by + 0.07 * s, 0); g.add(knot);

  const root = new THREE.Group(); root.add(g);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softShadowTexture(), transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.006; shadow.renderOrder = -8;
  const fw = (spec.hat ? w : w) * 1.9, fd = (spec.hat ? w : d) * 1.9; shadow.scale.set(fw, fd, 1);
  root.add(shadow);
  root.userData = { body: g, shadow, footprint, base: [fw, fd], hat: !!spec.hat };
  return root;
}

export function createGifts() {
  const group = new THREE.Group(), items = [];
  SPECS.forEach((s, i) => {
    const o = buildGift(s); o.position.set(s.x, 0, s.z); o.rotation.y = s.ry;
    o.userData.id = i; o.userData.lift = 0; o.userData.liftGoal = 0; o.userData.tilt = [0, 0]; o.userData.wob = 0;
    group.add(o); items.push(o);
  });
  const BOUNDS = { x: 6.0, zMin: 0.55, zMax: 5.2 };
  let drag = null;

  function separate(skip) {
    for (let n = 0; n < 6; n++) for (const a of items) for (const b of items) {
      if (a === b || a === skip) continue;
      const dx = b.position.x - a.position.x, dz = b.position.z - a.position.z, d = Math.hypot(dx, dz) || 0.001, min = a.userData.footprint + b.userData.footprint + 0.04;
      if (d < min) { const push = (min - d) / (b === skip ? 1 : 2), nx = dx / d, nz = dz / d; b.position.x += nx * push; b.position.z += nz * push; if (b !== skip) { a.position.x -= nx * push; a.position.z -= nz * push; } }
    }
    for (const it of items) { it.position.x = clamp(it.position.x, -BOUNDS.x, BOUNDS.x); it.position.z = clamp(it.position.z, BOUNDS.zMin, BOUNDS.zMax); }
  }

  return {
    group, items,
    pick(raycaster) {
      const hits = raycaster.intersectObjects(items, true);
      for (const h of hits) { let o = h.object; while (o && !items.includes(o)) o = o.parent; if (o) return o; }
      return null;
    },
    begin(item, floorPt) {
      drag = { item, ox: item.position.x - floorPt.x, oz: item.position.z - floorPt.z, last: item.position.clone() };
      item.userData.liftGoal = 0.2; group.add(item); // ดึงขึ้นมาอยู่หน้าสุด
      return item;
    },
    move(floorPt) {
      if (!drag) return; const it = drag.item;
      const nx = clamp(floorPt.x + drag.ox, -BOUNDS.x, BOUNDS.x), nz = clamp(floorPt.z + drag.oz, BOUNDS.zMin, BOUNDS.zMax);
      it.userData.tilt[0] = clamp((nz - it.position.z) * 1.6, -0.3, 0.3); it.userData.tilt[1] = clamp(-(nx - it.position.x) * 1.6, -0.3, 0.3);
      it.position.x = nx; it.position.z = nz;
    },
    end() { if (!drag) return null; const it = drag.item; it.userData.liftGoal = 0; it.userData.wob = 1; drag = null; separate(null); return it; },
    get dragging() { return !!drag; },
    update(dt, t) {
      for (const it of items) {
        const u = it.userData; u.lift = damp(u.lift, u.liftGoal, 16, dt); u.wob = damp(u.wob, 0, 5, dt);
        u.tilt[0] = damp(u.tilt[0], 0, 7, dt); u.tilt[1] = damp(u.tilt[1], 0, 7, dt);
        const w = Math.sin(t * 26) * u.wob * 0.07;
        u.body.position.y = u.lift; u.body.rotation.x = u.tilt[0] + w; u.body.rotation.z = u.tilt[1] - w;
        const k = 1 + u.lift * 1.3; u.shadow.scale.set(u.base[0] * k, u.base[1] * k, 1); u.shadow.material.opacity = 1 - u.lift * 1.1;
      }
    },
    shake(item) { item.userData.wob = 1.4; },
    serialize() { return items.map((i) => ({ x: +i.position.x.toFixed(3), z: +i.position.z.toFixed(3), ry: +i.rotation.y.toFixed(3) })); },
    restore(arr) { if (!Array.isArray(arr)) return; arr.forEach((p, i) => { const it = items[i]; if (it && isFinite(p.x) && isFinite(p.z)) { it.position.x = clamp(p.x, -BOUNDS.x, BOUNDS.x); it.position.z = clamp(p.z, BOUNDS.zMin, BOUNDS.zMax); it.rotation.y = p.ry || 0; } }); },
  };
}
