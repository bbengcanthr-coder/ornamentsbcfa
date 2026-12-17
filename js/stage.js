/* ============================================================
   stage.js — เวที 3D: renderer, กล้อง, แสง, พื้นหิมะ, หิมะตก, โบเก้ฉากหลัง
   ============================================================ */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/RoomEnvironment.js";
import { clamp, damp, lerp } from "./util.js";

export const FOV = 32;

function radialTexture(size, stops) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const x = c.getContext("2d"), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const softShadowTexture = () => radialTexture(128, [[0, "rgba(0,0,0,.62)"], [0.55, "rgba(0,0,0,.22)"], [1, "rgba(0,0,0,0)"]]);

/** ระบบอนุภาคจุดกลม (shader เดียว ใช้ได้หลายแบบ) */
const POINT_VERT = /* glsl */ `
  attribute float aSize; attribute float aPhase; attribute vec3 aColor; attribute float aBright;
  uniform float uTime; uniform float uScale; uniform int uMode;
  varying vec3 vColor; varying float vA; varying float vPhase;
  void main(){
    vec3 p = position;
    float a = 1.0;
    if (uMode == 1) {            // หิมะตก
      float speed = 0.35 + aPhase * 0.5;
      p.y = mod(position.y - uTime * speed, 12.0);
      p.x += sin(uTime * 0.45 + aPhase * 20.0) * 0.45;
      p.z += cos(uTime * 0.31 + aPhase * 11.0) * 0.3;
      a = smoothstep(0.0, 0.8, p.y) * 0.85;
    } else if (uMode == 2) {     // โบเก้ / ดาว: กะพริบช้า ๆ
      a = 0.55 + 0.45 * sin(uTime * (0.4 + aPhase) + aPhase * 40.0);
    } else if (uMode == 3) {     // หลอดไฟ (ความสว่างมาจาก attribute)
      a = aBright;
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aSize * uScale / -mv.z;
    gl_Position = projectionMatrix * mv;
    vColor = aColor; vA = a; vPhase = aPhase;
  }`;
const POINT_FRAG = /* glsl */ `
  uniform float uOpacity; uniform int uShape; varying vec3 vColor; varying float vA; varying float vPhase;
  void main(){
    vec2 q = gl_PointCoord - 0.5; float d = length(q);
    float al;
    if (uShape == 1) { al = smoothstep(0.5, 0.40, d) * (0.5 + 0.9 * smoothstep(0.1, 0.46, d)); }   // โบเก้: ขอบสว่างกว่าเล็กน้อย
    else if (uShape == 2) { al = pow(smoothstep(0.5, 0.0, d), 1.6); }                              // แสงนุ่ม
    else { al = smoothstep(0.5, 0.18, d); }                                                         // จุดกลมนุ่ม
    gl_FragColor = vec4(vColor, al * vA * uOpacity);
  }`;

export function makePoints({ count, fill, blending = THREE.AdditiveBlending, mode = 0, shape = 0, opacity = 1, depthTest = true }) {
  const pos = new Float32Array(count * 3), size = new Float32Array(count), col = new Float32Array(count * 3), ph = new Float32Array(count), br = new Float32Array(count).fill(1);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const o = fill(i);
    pos.set(o.p, i * 3); size[i] = o.size; ph[i] = o.phase ?? Math.random(); c.set(o.color ?? 0xffffff); col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  g.setAttribute("aColor", new THREE.BufferAttribute(col, 3)); g.setAttribute("aPhase", new THREE.BufferAttribute(ph, 1));
  g.setAttribute("aBright", new THREE.BufferAttribute(br, 1));
  const m = new THREE.ShaderMaterial({
    vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, transparent: true, depthWrite: false, depthTest, blending,
    uniforms: { uTime: { value: 0 }, uScale: { value: 600 }, uMode: { value: mode }, uShape: { value: shape }, uOpacity: { value: opacity } },
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; return pts;
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 220);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  scene.add(new THREE.HemisphereLight(0xa9bfe0, 0x2a1b12, 0.75));
  const key = new THREE.DirectionalLight(0xffe2bc, 1.9); key.position.set(-3, 6, 8); scene.add(key);

  /* ---------- ฉากหลัง ---------- */
  const backdrop = new THREE.Group(); scene.add(backdrop);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const palette = [0xffd9a0, 0xffc27a, 0xff9fb0, 0xffe7c2, 0x9fd8ff, 0xffd9a0];
  const bokeh = makePoints({ count: 46, mode: 2, shape: 1, opacity: 0.3, fill: () => ({ p: [rnd(-28, 28), rnd(0, 18), rnd(-36, -18)], size: rnd(0.8, 2.6), color: palette[(Math.random() * palette.length) | 0], phase: rnd(0.05, 0.5) }) });
  const stars = makePoints({ count: 190, mode: 2, shape: 0, opacity: 0.9, fill: () => ({ p: [rnd(-70, 70), rnd(8, 46), rnd(-70, -44)], size: rnd(0.12, 0.42), color: 0xdfe9ff, phase: rnd(0.1, 0.9) }) });
  backdrop.add(stars, bokeh);

  const snow = makePoints({ count: 520, mode: 1, shape: 0, opacity: 0.95, blending: THREE.NormalBlending, fill: () => ({ p: [rnd(-13, 13), rnd(0, 12), rnd(-9, 8)], size: rnd(0.04, 0.13), color: 0xf2f6ff, phase: Math.random() }) });
  scene.add(snow);

  // พื้นหิมะ: แผ่นไล่เฉดวงกลม + แสงอุ่นใต้ต้น + ประกายเล็ก ๆ
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), new THREE.MeshBasicMaterial({ map: radialTexture(512, [[0, "rgba(88,118,138,.62)"], [0.35, "rgba(52,76,92,.38)"], [0.7, "rgba(24,38,48,.12)"], [1, "rgba(10,18,22,0)"]]), transparent: true, depthWrite: false, toneMapped: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.002; floor.renderOrder = -10; scene.add(floor);
  const warm = new THREE.Mesh(new THREE.PlaneGeometry(13, 8), new THREE.MeshBasicMaterial({ map: radialTexture(256, [[0, "rgba(255,196,120,.5)"], [0.5, "rgba(255,170,90,.16)"], [1, "rgba(255,150,70,0)"]]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  warm.rotation.x = -Math.PI / 2; warm.position.set(0, 0.004, 1.2); warm.renderOrder = -9; scene.add(warm);
  const sparkle = makePoints({ count: 90, mode: 2, shape: 2, opacity: 0.8, fill: () => { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 11; return { p: [Math.cos(a) * r, 0.02, Math.sin(a) * r * 0.7 + 1.5], size: rnd(0.08, 0.2), color: 0xcfe6ff, phase: rnd(0.2, 1.2) }; } });
  scene.add(sparkle);

  /* ---------- กล้อง ---------- */
  const view = { yaw: 0, pitch: 0.14, zoom: 1, tx: 0, ty: 3, // goal
                 cyaw: 0, cpitch: 0.14, czoom: 1, ctx: 0, cty: 3 }; // current
  const frame = { w: 4.3, h: 6.4, cx: 0, cy: 3.2, baseDist: 16, aspect: 1, hh: 5, hw: 5 };
  const sway = { x: 0, y: 0 };
  let W = 1, H = 1, topInset = 0, bottomInset = 0;
  const limits = { minZoom: 1, maxZoom: 4.2 };

  function fit(treeW, treeH) {
    if (treeW) { frame.w = treeW; frame.h = treeH; frame.cy = treeH * 0.5; }
    const t = Math.tan((FOV * Math.PI) / 360);
    const needH = frame.h * 1.05 + 0.55, needW = frame.w * 1.16 + 0.3;
    const usableH = Math.max(0.5, (H - topInset - bottomInset) / H);
    const dH = (needH / usableH / 2) / t, dW = (needW / 2) / (t * (W / H));
    frame.baseDist = Math.max(dH, dW);
    frame.aspect = W / H;
    // ชดเชยแถบบน/ล่างของ UI: ขยับมุมกล้องลงเพื่อให้ต้นไม้ลอยขึ้นมาอยู่กลางพื้นที่ที่มองเห็น
    const hhBase = frame.baseDist * t;
    frame.baseTy = frame.cy - ((bottomInset - topInset) / 2 / H) * 2 * hhBase;
  }
  function resize(w, h, insets = {}) {
    W = w; H = h; topInset = insets.top ?? topInset; bottomInset = insets.bottom ?? bottomInset;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    fit();
    const sc = (h * renderer.getPixelRatio()) / (2 * Math.tan((FOV * Math.PI) / 360));
    for (const p of [bokeh, stars, snow, sparkle, ...extras]) p.material.uniforms.uScale.value = sc;
    clampView(true);
  }
  const extras = [];
  const registerPoints = (p) => { extras.push(p); const sc = (H * renderer.getPixelRatio()) / (2 * Math.tan((FOV * Math.PI) / 360)); p.material.uniforms.uScale.value = sc; };

  const dist = () => frame.baseDist / view.czoom;
  function visibleHalf(z) { const d = frame.baseDist / z, hh = d * Math.tan((FOV * Math.PI) / 360); return [hh * (W / H), hh]; }

  function clampView(snap = false) {
    view.zoom = clamp(view.zoom, limits.minZoom, limits.maxZoom);
    const [hw, hh] = visibleHalf(view.zoom);
    const bx = frame.w / 2 + 1.1, by0 = -0.6, by1 = frame.h + 0.6;
    const rx = Math.max(0, bx - hw), cx0 = 0;
    view.tx = clamp(view.tx, cx0 - rx, cx0 + rx);
    const mid = (by0 + by1) / 2, ry = Math.max(0, (by1 - by0) / 2 - hh);
    const base = frame.baseTy ?? frame.cy;
    view.ty = clamp(view.ty, Math.min(base, mid) - ry - 0.01, Math.max(base, mid) + ry + 0.01);
    view.pitch = clamp(view.pitch, -0.02, 0.5); view.yaw = clamp(view.yaw, -0.62, 0.62);
    if (snap) { view.cyaw = view.yaw; view.cpitch = view.pitch; view.czoom = view.zoom; view.ctx = view.tx; view.cty = view.ty; }
  }

  function reset() { view.yaw = 0; view.pitch = 0.14; view.zoom = 1; view.tx = 0; view.ty = frame.baseTy ?? frame.cy; clampView(); }
  const api = {
    renderer, scene, camera, view, frame, limits, backdrop, registerPoints, snow,
    resize, fit, reset, clampView,
    orbit(dyaw, dpitch) { view.yaw -= dyaw; view.pitch += dpitch; clampView(); },
    pan(dx, dy) { // dx,dy เป็นพิกเซลหน้าจอ
      const [, hh] = visibleHalf(view.zoom), wpp = (hh * 2) / H;
      view.tx -= dx * wpp; view.ty += dy * wpp; clampView();
    },
    zoomBy(f, cx, cy) {
      const z0 = view.zoom; view.zoom = clamp(z0 * f, limits.minZoom, limits.maxZoom);
      if (cx != null && view.zoom !== z0) { // ซูมเข้าหาจุดที่นิ้ว/เมาส์ชี้
        const nx = (cx / W - 0.5) * 2, ny = -(cy / H - 0.5) * 2, [h0, v0] = visibleHalf(z0), [h1, v1] = visibleHalf(view.zoom);
        view.tx += nx * (h0 - h1); view.ty += ny * (v0 - v1);
      }
      clampView();
    },
    focus(p, zoom = 2.1, below = 0.12) { view.zoom = zoom; const [, hh] = visibleHalf(zoom); view.tx = p.x; view.ty = p.y - hh * below * 2; view.yaw *= 0.5; clampView(); },
    setSway(x, y) { sway.x = x; sway.y = y; },
    project(v3) { const v = v3.clone().project(camera); return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, z: v.z }; },
    ray(cx, cy) { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((cx / W) * 2 - 1, -(cy / H) * 2 + 1), camera); return r; },
    floorPoint(cx, cy, y = 0) { const r = api.ray(cx, cy), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), out = new THREE.Vector3(); return r.ray.intersectPlane(pl, out) ? out : null; },
    pxPerUnit(z) { const d = camera.position.distanceTo(z); return H / (2 * d * Math.tan((FOV * Math.PI) / 360)); },
    get size() { return { w: W, h: H }; },
    tick(dt, t) {
      view.cyaw = damp(view.cyaw, view.yaw, 9, dt); view.cpitch = damp(view.cpitch, view.pitch, 9, dt);
      view.czoom = damp(view.czoom, view.zoom, 8, dt); view.ctx = damp(view.ctx, view.tx, 9, dt); view.cty = damp(view.cty, view.ty, 9, dt);
      const yaw = view.cyaw + Math.sin(t * 0.21) * 0.035 + sway.x * 0.05, pitch = view.cpitch + Math.sin(t * 0.17 + 1) * 0.012 - sway.y * 0.02;
      const d = dist(), cp = Math.cos(pitch);
      camera.position.set(view.ctx + d * Math.sin(yaw) * cp, view.cty + d * Math.sin(pitch), d * Math.cos(yaw) * cp);
      camera.lookAt(view.ctx, view.cty, 0);
      for (const p of [bokeh, stars, snow, sparkle, ...extras]) p.material.uniforms.uTime.value = t;
      renderer.render(scene, camera);
    },
  };
  return api;
}
