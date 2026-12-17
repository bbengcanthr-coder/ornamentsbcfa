/* ============================================================
   lights.js — ไฟประดับ 3D พันรอบต้น (หลอดไฟ + สายไฟ + แสงเรือง)
   ไฟครึ่งหลังของเกลียวจะถูกตัวต้นไม้บังไว้จริง ๆ ตามความลึก
   ============================================================ */
import * as THREE from "three";
import { makePoints } from "./stage.js";
import { lerp } from "./util.js";

const TAU = Math.PI * 2;
export const LIGHT_MODES = ["ระยิบระยับ", "ไล่แสง", "สว่างนิ่ง", "ลูกคลื่น"];

export function createLights(tree, stage, { count = 72, turns = 6.2 } = {}) {
  const { H, W } = tree, group = new THREE.Group();
  const palette = [0xffd9a0, 0xffd9a0, 0xffd9a0, 0xffb457, 0xff8fa8, 0xa6dcff, 0xfff1cf];

  const pts = [], base = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1), v = lerp(0.245, 0.925, t), b = tree.bounds(v);
    const r = b.hw * W * 0.86, th = turns * TAU * t + 0.6;
    pts.push(new THREE.Vector3((b.cx - 0.5) * W + r * Math.sin(th), (1 - v) * H - 0.07, r * Math.cos(th) * 0.5 + 0.04));
    base.push(new THREE.Color(palette[(i * 7 + (i >> 2)) % palette.length]));
  }

  // สายไฟ: เส้นโค้งผ่านหลอดทุกดวง พร้อมให้หย่อนเล็กน้อยระหว่างหลอด
  const wirePts = [];
  for (let i = 0; i < count; i++) {
    wirePts.push(pts[i].clone().add(new THREE.Vector3(0, 0.07, 0)));
    if (i < count - 1) { const a = pts[i], b = pts[i + 1]; wirePts.push(a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0.035 - 0.03, 0))); }
  }
  const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wirePts), count * 6, 0.011, 5, false), new THREE.MeshBasicMaterial({ color: 0x24362c, toneMapped: false }));
  group.add(wire);

  // หลอดไฟ (instanced) + ฐานหลอด
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.052, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), count);
  const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.02, 0.026, 0.05, 8), new THREE.MeshBasicMaterial({ color: 0x3d4a40, toneMapped: false }), count);
  const m4 = new THREE.Matrix4();
  pts.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); bulbs.setMatrixAt(i, m4); m4.makeTranslation(p.x, p.y + 0.06, p.z); caps.setMatrixAt(i, m4); bulbs.setColorAt(i, base[i]); });
  group.add(caps, bulbs);

  // แสงเรืองรอบหลอด
  const glow = makePoints({ count, mode: 3, shape: 2, opacity: 0.95, fill: (i) => ({ p: [pts[i].x, pts[i].y, pts[i].z], size: 0.62, color: base[i], phase: (i * 0.618) % 1 }) });
  group.add(glow); stage.registerPoints(glow);
  const bright = glow.geometry.attributes.aBright;

  // แสงรอบดาวยอดต้น
  const starGlow = makePoints({ count: 1, mode: 3, shape: 2, opacity: 0.9, fill: () => ({ p: [0, H * 0.935, 0.25], size: 3.2, color: 0xffd27a, phase: 0 }) });
  group.add(starGlow); stage.registerPoints(starGlow);

  const col = new THREE.Color();
  let mode = 0, t0 = null;
  function update(t) {
    if (t0 === null) t0 = t;
    for (let i = 0; i < count; i++) {
      const ph = (i * 0.618) % 1; let b;
      // ตอนเปิดหน้าเว็บ ไฟจะค่อย ๆ ติดไล่จากล่างขึ้นบน
      const on = Math.min(1, Math.max(0, (t - t0 - 0.5) * 1.1 - ((count - 1 - i) / count) * 2.2));
      switch (mode) {
        case 1: b = 0.18 + 0.82 * Math.pow(Math.max(0, Math.sin(t * 3.2 - i * 0.33)), 2); break;
        case 2: b = 0.92 + 0.08 * Math.sin(t * 0.7 + ph * 6); break;
        case 3: b = 0.45 + 0.55 * Math.sin(t * 1.3 - i * 0.11) ; b = 0.25 + 0.75 * b * b; break;
        default: b = 0.5 + 0.5 * Math.sin(t * (1.4 + ph * 1.6) + ph * TAU); b = 0.32 + 0.68 * b;
      }
      b *= on * on * (3 - 2 * on);
      bright.array[i] = b * 0.95;
      col.copy(base[i]).multiplyScalar(0.12 + 1.23 * b); bulbs.setColorAt(i, col);
    }
    bright.needsUpdate = true; bulbs.instanceColor.needsUpdate = true;
    starGlow.geometry.attributes.aBright.array[0] = (0.55 + 0.25 * Math.sin(t * 1.1)) * Math.min(1, Math.max(0, (t - t0) * 0.5));
    starGlow.geometry.attributes.aBright.needsUpdate = true;
  }
  return { group, update, get mode() { return mode; }, nextMode() { mode = (mode + 1) % LIGHT_MODES.length; return LIGHT_MODES[mode]; } };
}
