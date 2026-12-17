/* fx.js — ประกายระเบิดตอนแขวน/เปิดคำอวยพร */
import * as THREE from "three";
import { makePoints } from "./stage.js";

export function createFx(stage) {
  const N = 260, pts = makePoints({ count: N, mode: 3, shape: 2, opacity: 1, fill: () => ({ p: [0, -50, 0], size: 0.3, color: 0xffffff }) });
  pts.renderOrder = 20; stage.scene.add(pts); stage.registerPoints(pts);
  const pos = pts.geometry.attributes.position, br = pts.geometry.attributes.aBright, col = pts.geometry.attributes.aColor, sz = pts.geometry.attributes.aSize;
  const vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N); let cursor = 0;
  const c = new THREE.Color();
  return {
    burst(p, colors = [0xffe3a0, 0xffffff, 0xff9fb0], n = 34, power = 1) {
      for (let k = 0; k < n; k++) {
        const i = cursor++ % N, a = Math.random() * 6.283, e = (Math.random() - 0.3) * 1.2, s = (0.8 + Math.random() * 1.8) * power;
        pos.setXYZ(i, p.x, p.y, p.z + 0.1); vel[i * 3] = Math.cos(a) * s; vel[i * 3 + 1] = Math.sin(e) * s + 0.6; vel[i * 3 + 2] = Math.sin(a) * s * 0.5;
        life[i] = max[i] = 0.7 + Math.random() * 0.8; c.set(colors[(Math.random() * colors.length) | 0]); col.setXYZ(i, c.r, c.g, c.b); sz.setX(i, 0.16 + Math.random() * 0.26);
      }
    },
    update(dt) {
      let any = false;
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) { if (br.array[i] !== 0) br.array[i] = 0; continue; }
        any = true; life[i] -= dt; vel[i * 3 + 1] -= 1.8 * dt;
        pos.setXYZ(i, pos.getX(i) + vel[i * 3] * dt, pos.getY(i) + vel[i * 3 + 1] * dt, pos.getZ(i) + vel[i * 3 + 2] * dt);
        const k = Math.max(0, life[i] / max[i]); br.array[i] = k * k;
      }
      if (any) { pos.needsUpdate = br.needsUpdate = true; }
    },
  };
}
