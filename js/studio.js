/* ============================================================
   studio.js — สตูดิโอพรีวิว 3D ในหน้าสร้างของประดับ + ตัวสร้างรูปตัวอย่างของตัวละคร
   ============================================================ */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/RoomEnvironment.js";
import { buildOrnamentBody } from "./charms.js";
import { CHARMS } from "./util.js";

function makeRig(renderer) {
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  scene.add(new THREE.HemisphereLight(0xbcd0ff, 0x3a2418, 0.7));
  const key = new THREE.DirectionalLight(0xffe6c4, 2.0); key.position.set(-2, 3, 5); scene.add(key);
  const fill = new THREE.PointLight(0xffb36b, 6, 0, 2); fill.position.set(2, -1, 3); scene.add(fill);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50); cam.position.set(0, -0.62, 5.4); cam.lookAt(0, -0.62, 0);
  return { scene, cam };
}
function newRenderer(canvas, alpha = true) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, preserveDrawingBuffer: false });
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.setClearColor(0x000000, 0); return r;
}

/** รูปตัวอย่างตัวละครทั้งหมด (ใช้ในตารางเลือก) */
export function makeThumbs(accent = 0xd8434e, size = 168) {
  const canvas = document.createElement("canvas"), r = newRenderer(canvas); r.setPixelRatio(1); r.setSize(size, size, false);
  const { scene, cam } = makeRig(r), out = {};
  for (const ch of CHARMS) {
    const o = buildOrnamentBody({ kind: "charm", charm: ch.id, accent, size: 1.4 }); o.rotation.y = -0.2; scene.add(o);
    r.render(scene, cam); out[ch.id] = canvas.toDataURL("image/png"); scene.remove(o);
  }
  r.dispose(); r.forceContextLoss();
  return out;
}

export class Studio {
  constructor(canvas) {
    this.canvas = canvas; this.r = newRenderer(canvas); this.rig = makeRig(this.r); this.cur = null; this.t = 0; this.running = false; this.blink = 0; this.next = 2;
    this.string = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 3, 5), new THREE.MeshBasicMaterial({ color: 0xe8cf92 })); this.string.position.set(0, 1.5 + 0.05, 0); this.rig.scene.add(this.string);
    this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth || 300, h = this.canvas.clientHeight || 200;
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); this.r.setSize(w, h, false);
    this.rig.cam.aspect = w / h; this.rig.cam.updateProjectionMatrix();
  }
  set({ kind, charm, accent, texture }) {
    if (this.cur) { this.rig.scene.remove(this.cur); }
    this.cur = buildOrnamentBody({ kind, charm, accent, texture, size: 1.55 });
    this.eyes = this.cur.userData.eyes; this.rig.scene.add(this.cur);
  }
  start() { if (this.running) return; this.running = true; this.last = performance.now(); const loop = (n) => { if (!this.running) return; const dt = Math.min(0.05, (n - this.last) / 1000); this.last = n; this.tick(dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  stop() { this.running = false; }
  tick(dt) {
    this.t += dt;
    if (this.cur) {
      this.cur.rotation.y = Math.sin(this.t * 0.9) * 0.55; this.cur.rotation.z = Math.sin(this.t * 1.3) * 0.04;
      this.next -= dt; if (this.next < 0) { this.blink = 0.14; this.next = 2 + Math.random() * 3; }
      this.blink = Math.max(0, this.blink - dt); for (const e of this.eyes || []) e.scale.y = this.blink > 0 ? 0.12 : 1;
    }
    this.r.render(this.rig.scene, this.rig.cam);
  }
  /** เรนเดอร์รูปตัวอย่างของตัวละครทุกตัวด้วยสีที่เลือกอยู่ (ใช้ renderer ของสตูดิโอเอง ไม่ต้องสร้างใหม่) */
  thumbs(accent, size = 168) {
    const r = this.r, dpr = r.getPixelRatio(), vp = Math.round(size / dpr), scene = this.rig.scene;
    const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50); cam.position.set(0, -0.62, 5.4); cam.lookAt(0, -0.62, 0);
    const tmp = document.createElement("canvas"); tmp.width = tmp.height = size; const t = tmp.getContext("2d"), out = {};
    const old = this.cur; if (old) scene.remove(old); this.string.visible = false;
    r.setScissorTest(true); r.setViewport(0, 0, vp, vp); r.setScissor(0, 0, vp, vp);
    for (const ch of CHARMS) {
      const o = buildOrnamentBody({ kind: "charm", charm: ch.id, accent, size: 1.4 }); o.rotation.y = -0.2; scene.add(o);
      r.clear(); r.render(scene, cam); t.clearRect(0, 0, size, size);
      t.drawImage(this.canvas, 0, this.canvas.height - vp * dpr, vp * dpr, vp * dpr, 0, 0, size, size); out[ch.id] = tmp.toDataURL("image/png"); scene.remove(o);
    }
    r.setScissorTest(false); const w = this.canvas.clientWidth || 300, h = this.canvas.clientHeight || 200; r.setViewport(0, 0, w, h);
    if (old) scene.add(old); this.string.visible = true; return out;
  }
  dispose() { this.stop(); this.r.dispose(); this.r.forceContextLoss(); }
}
