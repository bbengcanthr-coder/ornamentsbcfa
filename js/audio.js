/* audio.js — เสียงกระดิ่งกล่องดนตรีเบา ๆ สังเคราะห์ด้วย WebAudio (ไม่ต้องมีไฟล์เสียง) */
import { store } from "./util.js";

let ctx = null, muted = store.get("muted", false);
function ac() {
  try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); } catch { return null; }
  return ctx;
}
function note(f, t0, dur = 0.9, vol = 0.07) {
  const c = ac(); if (!c || muted) return;
  const t = c.currentTime + t0;
  for (const [mul, v, type] of [[1, vol, "sine"], [2.01, vol * 0.28, "sine"], [3.99, vol * 0.08, "triangle"]]) {
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f * mul;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
}
const PENTA = [1046.5, 1318.5, 1568, 1760, 2093, 2637];
export const sfx = {
  get muted() { return muted; },
  setMuted(v) { muted = v; store.set("muted", v); },
  unlock() { ac(); },
  chime() { [0, 1, 2, 4].forEach((n, i) => note(PENTA[n], i * 0.1, 1.0, 0.06)); },
  pop() { note(PENTA[(Math.random() * 3) | 0], 0, 0.5, 0.045); },
  hang() { [1568, 2093, 2637].forEach((f, i) => note(f, i * 0.08, 0.9, 0.06)); },
  tick() { note(1760, 0, 0.18, 0.03); },
};
