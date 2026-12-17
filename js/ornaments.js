/* ============================================================
   ornaments.js — ของประดับที่แขวนบนต้นไม้ (แกว่งตามลม กะพริบตา เด้งตอนแตะ)
   ============================================================ */
import * as THREE from "three";
import { buildOrnamentBody } from "./charms.js";
import { swatchHex } from "./util.js";
import { clamp, damp, hashStr, rng } from "./util.js";

export const ORN_SIZE = 0.72;
export const STRING = 0.17;
let sparkTex;
function sparkleTexture() {
  if (sparkTex) return sparkTex;
  const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,248,220,1)"); g.addColorStop(0.25, "rgba(255,230,160,.55)"); g.addColorStop(1, "rgba(255,210,120,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = "rgba(255,250,235,.95)"; x.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 4 : 28; x[i ? "lineTo" : "moveTo"](32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.fill();
  sparkTex = new THREE.CanvasTexture(c); sparkTex.colorSpace = THREE.SRGBColorSpace; return sparkTex;
}

const stringMat = new THREE.MeshBasicMaterial({ color: 0xe8cf92, toneMapped: false });
const stringGeo = new THREE.CylinderGeometry(0.0065, 0.0065, STRING, 5);

export class Ornament {
  constructor(data, tree) {
    this.data = data; this.tree = tree; this.id = data.id;
    const r = rng(hashStr(String(data.id)));
    this.phase = r() * 6.28; this.freq = 1.0 + r() * 0.5; this.nextBlink = 1 + r() * 5; this.blink = 0;
    this.kick = 0; this.bounce = 0; this.drop = 0; this.delay = 0; this.opened = false; this.hover = 0; this.hoverGoal = 0;

    this.root = new THREE.Group();      // จุดแขวนบนกิ่ง
    this.swing = new THREE.Group();     // หมุนรอบจุดแขวน
    this.root.add(this.swing);
    const s = new THREE.Mesh(stringGeo, stringMat); s.position.y = -STRING / 2; this.swing.add(s);
    this.holder = new THREE.Group(); this.holder.position.y = -STRING; this.swing.add(this.holder);
    this.build();

    this.spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkleTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.spark.scale.setScalar(0.3); this.spark.position.set(0.24, -STRING - 0.12, 0.12); this.swing.add(this.spark);
    this.setPos(data.u, data.v);
  }

  build() {
    if (this.body) this.holder.remove(this.body);
    const d = this.data;
    this.body = buildOrnamentBody({ kind: d.kind, charm: d.charm, accent: new THREE.Color(swatchHex(d.color)).getHex(), texture: this.photoTex || null, size: ORN_SIZE });
    this.holder.add(this.body);
    this.height = this.body.userData.height + STRING;
    this.eyes = this.body.userData.eyes || [];
  }

  setPos(u, v) { this.data.u = u; this.data.v = v; this.root.position.copy(this.tree.local(u, v)); }

  setImage(dataUrl) {
    if (!dataUrl || this.data.kind !== "photo") return;
    const img = new Image();
    img.onload = () => {
      const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; this.photoTex = t;
      this.body.traverse((o) => { if (o.userData.photo) { o.material = o.material.clone(); o.material.map = t; o.material.emissiveMap = t; o.material.color.set(0xffffff); o.material.emissiveIntensity = 0.55; o.material.needsUpdate = true; } });
      this.pop(0.5);
    };
    img.src = dataUrl;
  }

  setOpened(v) { this.opened = v; this.spark.visible = !v; }
  setHover(v) { this.hoverGoal = v ? 1 : 0; }
  pop(power = 1) { this.kick = Math.min(1.6, this.kick + 0.6 * power); this.bounce = 1; }
  dropIn(delay = 0) { this.drop = 1; this.kick = 1.2; this.delay = delay; this.swing.visible = delay <= 0; }

  /** ตำแหน่งกึ่งกลางตัวของประดับในพิกัดโลก (ใช้เล็งนิ้ว/เมาส์) */
  center(out = new THREE.Vector3()) { out.set(0, -STRING - (this.height - STRING) * 0.5, 0); return this.swing.localToWorld(out); }
  get radius() { return ORN_SIZE * 0.5; }

  update(t, dt) {
    if (this.delay > 0) { this.delay -= dt; if (this.delay > 0) return; this.swing.visible = true; this.kick = 1.2; }
    this.kick = damp(this.kick, 0, 1.6, dt);
    const amp = 0.05 + this.kick * 0.32;
    this.swing.rotation.z = Math.sin(t * this.freq * 1.3 + this.phase) * amp * Math.exp(-0) + Math.sin(t * 0.6 + this.phase * 2) * 0.012;
    this.swing.rotation.x = Math.cos(t * this.freq * 0.9 + this.phase) * amp * 0.35;
    // เด้งแบบสปริง
    this.bounce = damp(this.bounce, 0, 4.2, dt);
    const sq = Math.sin(t * 24) * this.bounce * 0.11; this.holder.scale.set(1 - sq * 0.8, 1 + sq, 1 - sq * 0.8);
    this.hover = damp(this.hover, this.hoverGoal, 14, dt);
    const hs = 1 + this.hover * 0.12; this.holder.scale.multiplyScalar(hs);
    // ตกลงมาตอนแขวนใหม่
    if (this.drop > 0) { this.drop = Math.max(0, this.drop - dt * 1.6); const e = this.drop * this.drop; this.swing.position.y = e * 3.2; } else this.swing.position.y = 0;
    // กะพริบตา
    if (this.eyes.length) {
      this.nextBlink -= dt; if (this.nextBlink < 0) { this.blink = 0.14; this.nextBlink = 2.5 + Math.random() * 4.5; }
      this.blink = Math.max(0, this.blink - dt); const ey = this.blink > 0 ? 0.12 : 1; for (const e of this.eyes) e.scale.y = damp(e.scale.y, ey, 40, dt);
    }
    if (this.spark.visible) { const p = 0.5 + 0.5 * Math.sin(t * 2.4 + this.phase); this.spark.material.opacity = 0.25 + p * 0.75; this.spark.scale.setScalar(0.2 + p * 0.14); }
  }

  dispose() {
    this.root.traverse((o) => { if (o.material?.map && o.userData.photo) o.material.map.dispose?.(); });
  }
}
