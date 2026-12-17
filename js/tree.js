/* ============================================================
   tree.js — ต้นคริสต์มาสจากภาพที่ให้มา (billboard) + วิเคราะห์รูปทรงจากช่องโปร่งใส
   ใช้รูปทรง (silhouette) ที่วัดได้ในการ:
     • จำกัดตำแหน่งที่แขวนของประดับให้อยู่บนต้นไม้เท่านั้น
     • วางไฟสาย 3D ให้พันรอบต้นพอดีตัว
   ถ้าเปลี่ยนรูปต้นไม้ใหม่ ระบบจะวัดใหม่ให้เอง
   ============================================================ */
import * as THREE from "three";
import { clamp, lerp } from "./util.js";

export function loadImage(url) {
  return new Promise((res, rej) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => rej(new Error("โหลดภาพต้นไม้ไม่ได้: " + url)); i.src = url; });
}

export async function createTree({ url, height }) {
  const img = await loadImage(url);
  const aspect = img.naturalWidth / img.naturalHeight, H = height, W = H * aspect;

  /* ---------- วัดรูปทรงจากช่องโปร่งใส ---------- */
  const cw = 220, ch = Math.round(cw / aspect);
  const cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
  const cx = cv.getContext("2d", { willReadFrequently: true }); cx.drawImage(img, 0, 0, cw, ch);
  const px = cx.getImageData(0, 0, cw, ch).data;
  const solid = (x, y) => px[(y * cw + x) * 4 + 3] > 150;
  let left = new Float32Array(ch).fill(NaN), right = new Float32Array(ch).fill(NaN);
  for (let y = 0; y < ch; y++) {
    let l = -1, r = -1;
    for (let x = 0; x < cw; x++) if (solid(x, y)) { if (l < 0) l = x; r = x; }
    if (l >= 0) { left[y] = l / cw; right[y] = (r + 1) / cw; }
  }
  // เติมแถวที่ว่าง + เกลี่ยให้เรียบ
  const fill = (a) => { let last = NaN; for (let i = 0; i < ch; i++) { if (isNaN(a[i])) a[i] = last; else last = a[i]; } last = NaN; for (let i = ch - 1; i >= 0; i--) { if (isNaN(a[i])) a[i] = last; else last = a[i]; } return a; };
  const smooth = (a, k) => { const o = new Float32Array(ch); for (let i = 0; i < ch; i++) { let s = 0, n = 0; for (let j = -k; j <= k; j++) { const v = a[clamp(i + j, 0, ch - 1)]; s += v; n++; } o[i] = s / n; } return o; };
  left = smooth(fill(left), 5); right = smooth(fill(right), 5);

  const V_MIN = 0.235, V_MAX = 0.9;
  const rowAt = (v) => clamp(Math.round(v * (ch - 1)), 0, ch - 1);
  const bounds = (v) => { const i = rowAt(v), l = left[i], r = right[i]; return { l, r, cx: (l + r) / 2, hw: (r - l) / 2 }; };

  /** ดึงจุด (u,v) ให้เข้าไปอยู่ในพื้นที่ที่แขวนได้ (ในตัวต้นไม้ ห่างปลายกิ่งเล็กน้อย) */
  function clampToTree(u, v) {
    v = clamp(v, V_MIN, V_MAX);
    const b = bounds(v), m = 0.045 + 0.05 * (1 - (v - V_MIN) / (V_MAX - V_MIN)) * 0.0;
    const lo = b.l + m + 0.02, hi = b.r - m - 0.02;
    return { u: lo < hi ? clamp(u, lo, hi) : b.cx, v };
  }
  const isSolid = (u, v) => { const x = clamp(Math.floor(u * cw), 0, cw - 1), y = clamp(Math.floor(v * ch), 0, ch - 1); return solid(x, y); };

  /* ---------- วัตถุ 3D ---------- */
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.needsUpdate = true;
  const tint = 0xdde6de;
  const geo = new THREE.PlaneGeometry(W, H);
  const group = new THREE.Group();

  const core = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.6, color: tint, toneMapped: false }));
  const soft = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: tint, toneMapped: false }));
  core.position.y = soft.position.y = H / 2; soft.position.z = -0.004;
  core.name = "treeCore"; group.add(soft, core);

  // แสงเรืองด้านหลัง ช่วยแยกตัวต้นไม้ออกจากฉากมืด
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.9, H * 1.35), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    map: (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"), g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, "rgba(255,190,110,.22)"); g.addColorStop(0.5, "rgba(255,170,90,.07)"); g.addColorStop(1, "rgba(255,150,70,0)"); x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() }));
  halo.position.set(0, H * 0.48, -0.7); halo.renderOrder = -5; group.add(halo);

  const local = (u, v, extraZ = 0) => {
    const b = bounds(v), d = clamp((u - b.cx) / Math.max(0.05, b.hw), -1, 1);
    const z = 0.32 + 0.62 * (1 - d * d) * clamp((v - 0.2) / 0.5, 0.4, 1) + extraZ;
    return new THREE.Vector3((u - 0.5) * W, (1 - v) * H, z);
  };
  const toUV = (x, y) => ({ u: x / W + 0.5, v: 1 - y / H });

  return { group, core, W, H, aspect, bounds, clampToTree, isSolid, local, toUV, V_MIN, V_MAX, texture: tex };
}
