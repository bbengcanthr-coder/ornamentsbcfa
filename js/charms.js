/* ============================================================
   charms.js — ตัวละคร 3D น่ารัก ๆ ประกอบจากทรงเรขาคณิตพื้นฐาน
   ทุกตัวมี "ห่วงทอง" อยู่ด้านบน (จุดแขวน) ที่ origin (0,0,0)
   และตัวจะห้อยลงมาทาง -Y  ขนาดความสูงประมาณ 1 หน่วย
   ============================================================ */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/BufferGeometryUtils.js";

const SPH = new THREE.SphereGeometry(1, 30, 20);
const HALF = new THREE.SphereGeometry(1, 30, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const TAU = Math.PI * 2;

const C = {
  white: 0xf8f5ee, snow: 0xf4f8fc, black: 0x17110f, orange: 0xf59a3a, fur: 0xb47f52, cream: 0xf4e1c6,
  skin: 0xffd8bd, navy: 0x34415b, gold: 0xf0c25e, green: 0x2f8a58, red: 0xd8434e, wood: 0x7d5434, ginger: 0xcd8a4e,
  blush: 0xff8da1, mouth: 0x4a2620,
};

const mats = new Map();
export function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!mats.has(key)) {
    const Cls = "clearcoat" in o ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    mats.set(key, new Cls({ color, roughness: 0.55, metalness: 0, envMapIntensity: 0.7, ...o }));
  }
  return mats.get(key);
}
const gold = () => mat(0xf2c45f, { metalness: 0.6, roughness: 0.3, envMapIntensity: 1.1, emissive: 0x3a2706, emissiveIntensity: 0.5 });
const shiny = (c) => mat(c, { roughness: 0.25, envMapIntensity: 1.0 });
const matte = (c) => mat(c, { roughness: 0.85 });
const BLACK = () => mat(C.black, { roughness: 0.12, envMapIntensity: 1.4 });
const WHITE_BASIC = new THREE.MeshBasicMaterial({ color: 0xffffff });
const BLUSH = new THREE.MeshStandardMaterial({ color: C.blush, roughness: 1, transparent: true, opacity: 0.78, depthWrite: false });

function sph(rx, ry, rz, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(SPH, m); o.scale.set(rx, ry, rz); o.position.set(x, y, z); return o;
}
function half(rx, ry, rz, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(HALF, m); o.scale.set(rx, ry, rz); o.position.set(x, y, z); return o;
}
function tube(points, r, m, seg = 24) {
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), seg, r, 8, false), m);
}
function torus(R, r, m, x = 0, y = 0, z = 0, rx = Math.PI / 2) {
  const t = new THREE.Mesh(new THREE.TorusGeometry(R, r, 14, 40), m); t.position.set(x, y, z); t.rotation.x = rx; return t;
}
function capsule(r, len, m, x, y, z, rz = 0, sz = 1) {
  const c = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), m); c.position.set(x, y, z); c.rotation.z = rz; c.scale.z = sz; return c;
}

/**
 * ติดหน้าตาเด็ก ๆ ลงบนผิวทรงรี  (nx, ny คือพิกัด -1..1 บนหน้าตัดของทรงรี)
 * flat = ระนาบ z ที่ใช้แทนเมื่อพื้นผิวเป็นหน้าแบน (เช่น ดาว/หัวใจ)
 */
function face(parent, o) {
  const { c = [0, 0, 0], r = [0.5, 0.5, 0.5], flat = null } = o;
  const eye = { x: 0.4, y: 0.08, r: 0.075, style: "dot", ...(o.eye || {}) };
  const cheek = o.cheek === false ? null : { x: 0.64, y: -0.2, r: 0.085, ...(o.cheek || {}) };
  const mouth = o.mouth === false ? null : { y: -0.28, w: 0.075, type: "smile", ...(o.mouth || {}) };

  const at = (nx, ny, lift = 0.004) => {
    const g = new THREE.Group();
    let p, n;
    if (flat != null) { p = new THREE.Vector3(c[0] + nx * r[0], c[1] + ny * r[1], flat); n = new THREE.Vector3(0, 0, 1); }
    else {
      const nz = Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny));
      p = new THREE.Vector3(c[0] + nx * r[0], c[1] + ny * r[1], c[2] + nz * r[2]);
      n = new THREE.Vector3(nx / r[0], ny / r[1], nz / r[2]).normalize();
    }
    g.position.copy(p).addScaledVector(n, lift);
    g.lookAt(p.clone().add(n));
    parent.add(g);
    return g;
  };

  for (const s of [-1, 1]) {
    const g = at(s * eye.x, eye.y, 0.002);
    const er = eye.r, inner = new THREE.Group();
    if (eye.style === "sclera") {
      inner.add(sph(er * 1.55, er * 1.65, er * 0.35, mat(0xffffff, { roughness: 0.3 })));
      const pupil = sph(er * 0.95, er * 1.05, er * 0.35, BLACK(), s * -er * 0.12, 0, er * 0.22);
      inner.add(pupil);
      inner.add(sph(er * 0.3, er * 0.3, er * 0.3, WHITE_BASIC, er * 0.12, er * 0.38, er * 0.55));
    } else {
      inner.add(sph(er, er * 1.18, er * 0.5, BLACK()));
      inner.add(sph(er * 0.36, er * 0.36, er * 0.3, WHITE_BASIC, er * 0.3, er * 0.42, er * 0.38));
      inner.add(sph(er * 0.17, er * 0.17, er * 0.2, WHITE_BASIC, -er * 0.3, -er * 0.3, er * 0.4));
    }
    inner.userData.isEye = true;
    g.add(inner);
  }
  if (cheek) for (const s of [-1, 1]) { const g = at(s * cheek.x, cheek.y, -0.004); g.add(sph(cheek.r * 1.25, cheek.r * 0.85, 0.02, BLUSH)); }
  if (mouth) {
    const g = at(0, mouth.y, 0.004), w = mouth.w, m = mat(C.mouth, { roughness: 0.6 });
    if (mouth.type === "omega") {
      g.add(tube([[-w, w * 0.15, 0], [-w * 0.55, -w * 0.45, 0], [0, w * 0.1, 0]], 0.0125, m, 10));
      g.add(tube([[0, w * 0.1, 0], [w * 0.55, -w * 0.45, 0], [w, w * 0.15, 0]], 0.0125, m, 10));
    } else if (mouth.type === "open") {
      g.add(sph(w * 0.55, w * 0.7, 0.012, mat(0x7a2b2f, { roughness: 0.5 })));
      g.add(sph(w * 0.3, w * 0.28, 0.012, mat(0xff7f8e, { roughness: 0.5 }), 0, -w * 0.32, 0.004));
    } else {
      g.add(tube([[-w, w * 0.25, 0], [0, -w * 0.55, 0], [w, w * 0.25, 0]], 0.0125, m, 14));
    }
  }
}

function pom(r, x, y, z = 0) { return sph(r, r, r, mat(C.white, { roughness: 1 }), x, y, z); }

/* ---------------------------- ตัวละคร ---------------------------- */

function snowman(acc) {
  const g = new THREE.Group(), snow = mat(C.snow, { roughness: 0.78 });
  g.add(sph(0.5, 0.47, 0.47, snow, 0, -0.32, 0));
  g.add(sph(0.44, 0.41, 0.41, snow, 0, 0.36, 0));
  // หมวกไหมพรม
  g.add(half(0.465, 0.38, 0.465, mat(acc, { roughness: 0.9 }), 0, 0.53, 0));
  g.add(torus(0.455, 0.075, mat(C.white, { roughness: 1 }), 0, 0.53, 0));
  g.add(pom(0.115, 0, 0.93, 0));
  // จมูกแครอท
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.3, 18), mat(C.orange, { roughness: 0.6 }));
  nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.3, 0.5); g.add(nose);
  face(g, { c: [0, 0.36, 0], r: [0.44, 0.41, 0.41], eye: { x: 0.4, y: 0.2, r: 0.07 }, cheek: { x: 0.66, y: -0.05, r: 0.08 }, mouth: { y: -0.5, w: 0.08 } });
  // ผ้าพันคอ
  g.add(torus(0.33, 0.1, mat(acc, { roughness: 0.9 }), 0, -0.02, 0, Math.PI / 2 + 0.12));
  g.add(capsule(0.075, 0.3, mat(acc, { roughness: 0.9 }), 0.2, -0.22, 0.34, 0.12));
  // กระดุม + แขนไม้
  for (const y of [-0.22, -0.46]) g.add(sph(0.05, 0.05, 0.03, BLACK(), 0, y, 0.465));
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.5, 8), matte(C.wood));
    arm.position.set(s * 0.6, -0.15, 0); arm.rotation.z = -s * 1.0; g.add(arm);
  }
  return g;
}

function penguin(acc) {
  const g = new THREE.Group(), navy = mat(C.navy, { roughness: 0.7 });
  g.add(sph(0.54, 0.6, 0.5, navy, 0, 0, 0));
  g.add(sph(0.4, 0.43, 0.3, mat(C.white, { roughness: 0.8 }), 0, -0.14, 0.27));
  for (const s of [-1, 1]) {
    const f = sph(0.09, 0.26, 0.15, navy, s * 0.57, -0.04, 0.02); f.rotation.z = s * 0.4; g.add(f);
    g.add(sph(0.17, 0.05, 0.21, mat(C.orange, { roughness: 0.6 }), s * 0.2, -0.6, 0.24));
  }
  g.add(sph(0.095, 0.065, 0.1, mat(C.orange, { roughness: 0.5 }), 0, 0.12, 0.5));
  face(g, { c: [0, 0, 0], r: [0.54, 0.6, 0.5], eye: { x: 0.35, y: 0.33, r: 0.062, style: "sclera" }, cheek: { x: 0.56, y: 0.12, r: 0.075 }, mouth: false });
  // หมวกซานต้า
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.6, 28), mat(acc, { roughness: 0.85 }));
  hat.position.set(-0.04, 0.9, 0); hat.rotation.z = 0.32; g.add(hat);
  g.add(torus(0.36, 0.075, mat(C.white, { roughness: 1 }), 0, 0.6, 0, Math.PI / 2 + 0.05));
  g.add(pom(0.1, -0.2, 1.17, 0));
  return g;
}

function bear(acc) {
  const g = new THREE.Group(), fur = matte(C.fur);
  g.add(sph(0.56, 0.5, 0.5, fur, 0, 0.18, 0));
  for (const s of [-1, 1]) {
    g.add(sph(0.18, 0.18, 0.12, fur, s * 0.42, 0.6, -0.04));
    g.add(sph(0.1, 0.1, 0.06, mat(0xf3b6b6, { roughness: 0.9 }), s * 0.42, 0.6, 0.04));
  }
  g.add(sph(0.23, 0.18, 0.15, mat(C.cream, { roughness: 0.85 }), 0, 0.06, 0.45));
  g.add(sph(0.075, 0.055, 0.05, BLACK(), 0, 0.15, 0.6));
  face(g, { c: [0, 0.18, 0], r: [0.56, 0.5, 0.5], eye: { x: 0.5, y: 0.1, r: 0.07 }, cheek: { x: 0.74, y: -0.2, r: 0.08 }, mouth: false });
  g.add(tube([[-0.06, 0.0, 0.595], [0, -0.04, 0.6], [0.06, 0.0, 0.595]], 0.011, mat(C.mouth), 8));
  // ตัว
  g.add(sph(0.38, 0.34, 0.33, fur, 0, -0.5, -0.02));
  g.add(sph(0.24, 0.24, 0.12, mat(C.cream, { roughness: 0.9 }), 0, -0.5, 0.26));
  for (const s of [-1, 1]) {
    g.add(sph(0.13, 0.13, 0.13, fur, s * 0.4, -0.42, 0.14));
    g.add(sph(0.15, 0.15, 0.14, fur, s * 0.2, -0.78, 0.14));
    g.add(sph(0.08, 0.08, 0.03, mat(0xf3b6b6, { roughness: 0.9 }), s * 0.2, -0.78, 0.275));
  }
  g.add(torus(0.3, 0.085, mat(acc, { roughness: 0.9 }), 0, -0.17, 0.02, Math.PI / 2 + 0.2));
  return g;
}

function reindeer(acc) {
  const g = new THREE.Group(), fur = matte(0xb98556), wood = matte(C.wood);
  g.add(sph(0.52, 0.5, 0.48, fur, 0, 0.12, 0));
  g.add(sph(0.24, 0.2, 0.17, mat(C.cream, { roughness: 0.85 }), 0, -0.05, 0.4));
  g.add(sph(0.095, 0.085, 0.085, mat(0xff3d3d, { roughness: 0.25, emissive: 0xff1f1f, emissiveIntensity: 0.55 }), 0, 0.02, 0.57));
  for (const s of [-1, 1]) {
    const ear = sph(0.2, 0.11, 0.07, fur, s * 0.52, 0.42, 0); ear.rotation.z = s * 0.5; g.add(ear);
    const inner = sph(0.12, 0.06, 0.03, mat(0xf3b6b6, { roughness: 0.9 }), s * 0.52, 0.42, 0.05); inner.rotation.z = s * 0.5; g.add(inner);
    // เขา
    const x0 = s * 0.22;
    g.add(tube([[x0, 0.5, 0], [x0 + s * 0.06, 0.72, 0], [x0 + s * 0.2, 0.92, 0], [x0 + s * 0.22, 1.12, 0]], 0.04, wood, 20));
    g.add(tube([[x0 + s * 0.08, 0.76, 0], [x0 + s * 0.26, 0.84, 0], [x0 + s * 0.38, 0.97, 0]], 0.032, wood, 12));
    g.add(tube([[x0 + s * 0.2, 0.96, 0], [x0 + s * 0.02, 1.04, 0]], 0.03, wood, 10));
    g.add(sph(0.045, 0.045, 0.045, wood, x0 + s * 0.22, 1.12, 0));
  }
  face(g, { c: [0, 0.12, 0], r: [0.52, 0.5, 0.48], eye: { x: 0.44, y: 0.22, r: 0.07 }, cheek: { x: 0.7, y: -0.06, r: 0.08 }, mouth: false });
  g.add(tube([[-0.07, -0.16, 0.54], [0, -0.2, 0.56], [0.07, -0.16, 0.54]], 0.011, mat(C.mouth), 8));
  // ตัว + ผ้าพันคอ
  g.add(sph(0.33, 0.3, 0.28, fur, 0, -0.45, -0.02));
  g.add(sph(0.2, 0.2, 0.1, mat(C.cream, { roughness: 0.9 }), 0, -0.45, 0.22));
  for (const s of [-1, 1]) g.add(sph(0.13, 0.13, 0.12, fur, s * 0.2, -0.7, 0.12));
  g.add(torus(0.3, 0.075, mat(acc, { roughness: 0.9 }), 0, -0.16, 0.02, Math.PI / 2 + 0.18));
  return g;
}

function ginger(acc) {
  const g = new THREE.Group(), m = mat(C.ginger, { roughness: 0.75 }), ic = mat(C.white, { roughness: 0.5 });
  g.add(sph(0.5, 0.45, 0.2, m, 0, 0.5, 0));
  g.add(sph(0.4, 0.5, 0.2, m, 0, -0.18, 0));
  for (const s of [-1, 1]) {
    g.add(capsule(0.15, 0.46, m, s * 0.58, 0.02, 0, -s * 1.1, 0.7));
    g.add(capsule(0.16, 0.34, m, s * 0.24, -0.72, 0, s * 0.12, 0.7));
    g.add(sph(0.12, 0.05, 0.05, ic, s * 0.8, 0.28, 0.16).rotateZ(-s * 0.1));
  }
  g.add(sph(0.05, 0.05, 0.04, ic, -0.2, -0.95, 0.15)); g.add(sph(0.05, 0.05, 0.04, ic, 0.2, -0.95, 0.15));
  face(g, { c: [0, 0.5, 0], r: [0.5, 0.45, 0.2], flat: 0.215, eye: { x: 0.36, y: 0.1, r: 0.062 }, cheek: { x: 0.64, y: -0.28, r: 0.075 }, mouth: { y: -0.32, w: 0.09, type: "open" } });
  // ลายไอซิ่งรอบหัว + กระดุม
  g.add(tube([[-0.38, 0.22, 0.2], [-0.2, 0.17, 0.22], [0, 0.2, 0.22], [0.2, 0.17, 0.22], [0.38, 0.22, 0.2]], 0.02, ic, 18));
  for (const y of [-0.04, -0.28, -0.52]) g.add(sph(0.065, 0.065, 0.04, mat(acc, { roughness: 0.35 }), 0, y, 0.205));
  return g;
}

function starShape(R = 0.72, r = 0.36, round = 0.24) {
  const pts = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r : R; pts.push([Math.cos(a) * d, Math.sin(a) * d]); }
  const s = new THREE.Shape();
  pts.forEach((p, i) => {
    const pv = pts[(i + 9) % 10], nx = pts[(i + 1) % 10];
    const a = [p[0] + (pv[0] - p[0]) * round, p[1] + (pv[1] - p[1]) * round], b = [p[0] + (nx[0] - p[0]) * round, p[1] + (nx[1] - p[1]) * round];
    i ? s.lineTo(a[0], a[1]) : s.moveTo(a[0], a[1]);
    s.quadraticCurveTo(p[0], p[1], b[0], b[1]);
  });
  s.closePath(); return s;
}
function plump(shape, depth, bevel) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: 8, curveSegments: 28 });
  geo.translate(0, 0, -depth / 2); return geo;
}

function star(acc) {
  const g = new THREE.Group();
  const m = mat(new THREE.Color(acc).multiplyScalar(0.86).getHex(), { roughness: 0.34, metalness: 0.1, envMapIntensity: 0.8, emissive: acc, emissiveIntensity: 0.1 });
  g.add(new THREE.Mesh(plump(starShape(), 0.16, 0.12), m));
  face(g, { c: [0, -0.03, 0], r: [0.5, 0.5, 1], flat: 0.29, eye: { x: 0.26, y: 0.1, r: 0.064 }, cheek: { x: 0.45, y: -0.12, r: 0.07 }, mouth: { y: -0.1, w: 0.075 } });
  return g;
}

function heart(acc) {
  const g = new THREE.Group(), s = new THREE.Shape();
  s.moveTo(0, -0.62); s.bezierCurveTo(-0.22, -0.42, -0.68, -0.14, -0.68, 0.2); s.bezierCurveTo(-0.68, 0.52, -0.28, 0.66, 0, 0.36);
  s.bezierCurveTo(0.28, 0.66, 0.68, 0.52, 0.68, 0.2); s.bezierCurveTo(0.68, -0.14, 0.22, -0.42, 0, -0.62);
  g.add(new THREE.Mesh(plump(s, 0.2, 0.15), mat(acc, { roughness: 0.22, clearcoat: 1, envMapIntensity: 1.1 })));
  face(g, { c: [0, 0.08, 0], r: [0.55, 0.5, 1], flat: 0.36, eye: { x: 0.3, y: 0.06, r: 0.068 }, cheek: { x: 0.52, y: -0.2, r: 0.075 }, mouth: { y: -0.2, w: 0.08, type: "omega" } });
  return g;
}

function bell(acc) {
  const g = new THREE.Group(), au = gold();
  const prof = [[0, 0.58], [0.1, 0.57], [0.2, 0.52], [0.28, 0.4], [0.33, 0.2], [0.38, 0.0], [0.46, -0.2], [0.57, -0.4], [0.64, -0.5], [0.0, -0.5]].map((p) => new THREE.Vector2(p[0], p[1]));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 48), mat(0xf6cf6e, { metalness: 0.32, roughness: 0.3, envMapIntensity: 1.0, emissive: 0x4a3208, emissiveIntensity: 0.55 })));
  g.add(torus(0.625, 0.05, au, 0, -0.5, 0));
  g.add(sph(0.13, 0.13, 0.13, au, 0, -0.56, 0));
  face(g, { c: [0, -0.08, 0], r: [0.43, 0.5, 0.43], eye: { x: 0.34, y: 0.08, r: 0.062 }, cheek: { x: 0.6, y: -0.18, r: 0.075 }, mouth: { y: -0.22, w: 0.075 } });
  // ใบฮอลลี่ + ผลเบอร์รี่ + โบว์
  for (const s of [-1, 1]) { const lf = sph(0.2, 0.075, 0.03, mat(C.green, { roughness: 0.5 }), s * 0.17, 0.6, 0.06); lf.rotation.z = s * 0.4; g.add(lf); }
  for (const [x, y] of [[-0.06, 0.62], [0.06, 0.63], [0, 0.7]]) g.add(sph(0.06, 0.06, 0.06, shiny(C.red), x, y, 0.1));
  for (const s of [-1, 1]) { const lp = sph(0.14, 0.085, 0.045, mat(acc, { roughness: 0.5 }), s * 0.16, 0.46, 0.4); lp.rotation.z = s * -0.5; g.add(lp); }
  g.add(sph(0.06, 0.06, 0.06, mat(acc, { roughness: 0.5 }), 0, 0.46, 0.42));
  return g;
}

function santa(acc) {
  const g = new THREE.Group(), white = mat(C.white, { roughness: 1 });
  g.add(sph(0.48, 0.45, 0.44, mat(C.skin, { roughness: 0.7 }), 0, 0.05, 0));
  // เครา
  g.add(sph(0.5, 0.36, 0.34, white, 0, -0.34, 0.1));
  g.add(sph(0.2, 0.2, 0.2, white, -0.36, -0.2, 0.1)); g.add(sph(0.2, 0.2, 0.2, white, 0.36, -0.2, 0.1));
  g.add(sph(0.18, 0.17, 0.15, white, 0, -0.58, 0.12));
  for (const s of [-1, 1]) g.add(sph(0.17, 0.1, 0.1, white, s * 0.14, -0.04, 0.42).rotateZ(s * -0.3));
  g.add(sph(0.075, 0.07, 0.07, mat(0xff9e9e, { roughness: 0.5 }), 0, 0.04, 0.46));
  face(g, { c: [0, 0.05, 0], r: [0.48, 0.45, 0.44], eye: { x: 0.4, y: 0.26, r: 0.06 }, cheek: { x: 0.66, y: 0.0, r: 0.075 }, mouth: false });
  // หมวก
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.7, 30), mat(acc, { roughness: 0.85 }));
  hat.position.set(-0.08, 0.7, 0); hat.rotation.z = 0.4; g.add(hat);
  g.add(torus(0.46, 0.09, white, 0, 0.4, 0, Math.PI / 2 + 0.04));
  g.add(pom(0.12, -0.3, 1.0, 0));
  return g;
}

const BUILDERS = { snowman, penguin, bear, reindeer, ginger, star, heart, bell, santa };

/* ----------------------- ลูกแก้วรูปถ่าย ----------------------- */

/** ลูกบอลใส่รูปถ่าย: ฉายรูปแบบแบนลงบนทรงกลม ได้ภาพกลมสวยเวลามองจากด้านหน้า */
export function buildPhotoBauble(acc, texture) {
  const g = new THREE.Group(), au = gold();
  const geo = new THREE.SphereGeometry(0.5, 48, 36);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) + 0.5, pos.getY(i) + 0.5);
  const body = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({
    color: texture ? 0xffffff : 0xdfe9f2, map: texture || null, roughness: 0.3, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.12, envMapIntensity: 0.4,
    emissive: 0xffffff, emissiveMap: texture || null, emissiveIntensity: texture ? 0.55 : 0,
  }));
  body.position.y = -0.62; body.userData.photo = true; g.add(body);
  g.add(torus(0.505, 0.03, au, 0, -0.62, 0, 0));           // ขอบทองรอบรูป
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.12, 24), au)).position.y = -0.07;
  // โบว์
  const m = mat(acc, { roughness: 0.45 });
  for (const s of [-1, 1]) { const lp = sph(0.15, 0.085, 0.05, m, s * 0.17, 0.05, 0.02); lp.rotation.z = s * -0.45; g.add(lp); }
  g.add(sph(0.065, 0.065, 0.065, m, 0, 0.05, 0.03));
  return g;
}

/* ----------------------- รวมชิ้นส่วนให้เบา (baking) ----------------------- */

const KEEP = ["position", "normal", "uv"];
/** รวมทุกเมชใต้ `scope` ที่ใช้วัสดุเดียวกันเป็นเมชเดียว (คิดพิกัดสัมพัทธ์กับ `scope`) — ลดจำนวน draw call ต่อของประดับหนึ่งชิ้น */
function bakeInto(scope, skip) {
  scope.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(scope.matrixWorld).invert(), groups = new Map(), gone = [];
  scope.traverse((o) => {
    if (!o.isMesh || skip(o)) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!KEEP.includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    (groups.get(o.material) || groups.set(o.material, []).get(o.material)).push(g); gone.push(o);
  });
  for (const o of gone) o.parent.remove(o);
  for (const [m, list] of groups) { const merged = mergeGeometries(list, false); list.forEach((g) => g.dispose()); if (merged) scope.add(new THREE.Mesh(merged, m)); }
}
const inEye = (o) => { for (let p = o.parent; p; p = p.parent) if (p.userData?.isEye) return true; return false; };
function bake(root) {
  const eyes = []; root.traverse((o) => { if (o.userData?.isEye) eyes.push(o); });
  for (const e of eyes) bakeInto(e, () => false);
  bakeInto(root, (o) => inEye(o) || o.userData.photo);
}

/* ----------------------- ตัวห่อให้พร้อมแขวน ----------------------- */

const cache = new Map();

function build({ kind, charm, accent, texture, size }) {
  const root = new THREE.Group();
  let inner, ring = true;
  if (kind === "photo") { inner = buildPhotoBauble(accent, texture); ring = false; }
  else inner = (BUILDERS[charm] || BUILDERS.star)(accent);

  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  const h = box.max.y - box.min.y, w = box.max.x - box.min.x;
  const s = Math.min(size / h, (size * 1.1) / w);
  const holder = new THREE.Group();
  holder.add(inner);
  inner.scale.setScalar(s);
  const cx = (box.min.x + box.max.x) / 2;
  const topGap = ring ? 0.05 : 0;
  inner.position.set(-cx * s, -box.max.y * s - topGap, 0);
  root.add(holder);
  if (ring) root.add(torus(0.05, 0.012, gold(), 0, -0.012, 0, 0));
  root.userData.height = h * s + topGap;
  if (kind !== "photo") bake(root);
  return root;
}

/**
 * คืนค่า Group ที่จุดแขวน (ห่วงทอง) อยู่ที่ origin และตัวห้อยลงไปทาง -Y
 * `size` = ความสูง/กว้างสูงสุดในหน่วยโลก  (ตัวละครแบบเดียวกัน+สีเดียวกัน ใช้เรขาคณิตร่วมกัน)
 */
export function buildOrnamentBody({ kind, charm, accent, texture, size = 0.7 }) {
  let root;
  if (kind === "photo") root = build({ kind, charm, accent, texture, size });
  else {
    const key = `${charm}|${accent}|${size}`;
    if (!cache.has(key)) cache.set(key, build({ kind, charm, accent, texture, size }));
    root = cache.get(key).clone(true);
  }
  root.userData.eyes = [];
  root.traverse((o) => { if (o.userData?.isEye) root.userData.eyes.push(o); });
  return root;
}

export { TAU };
