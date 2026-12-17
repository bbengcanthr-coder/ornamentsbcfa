export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (cur, goal, lambda, dt) => lerp(cur, goal, 1 - Math.exp(-lambda * dt));

/** seeded random (mulberry32) — ใช้ให้ของประดับแต่ละชิ้นหน้าตา/จังหวะแกว่งคงที่ทุกครั้ง */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

export const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export function timeAgo(iso) {
  const t = new Date(iso).getTime(); if (!t) return "";
  const s = Math.max(1, Math.round((Date.now() - t) / 1000));
  if (s < 60) return "เมื่อกี้นี้";
  const m = Math.round(s / 60); if (m < 60) return `${m} นาทีที่แล้ว`;
  const h = Math.round(m / 60); if (h < 24) return `${h} ชั่วโมงที่แล้ว`;
  const d = Math.round(h / 24); if (d < 30) return `${d} วันที่แล้ว`;
  return new Date(t).toLocaleDateString("th-TH", { day: "numeric", month: "short" });
}

export const store = {
  get(k, d) { try { const v = localStorage.getItem("bfca." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("bfca." + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v; else if (k === "html") n.innerHTML = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) n.append(k.nodeType ? k : document.createTextNode(k));
  return n;
};

/** ชุดสีที่ให้เลือก (ใช้ทั้งฝั่งหน้าเว็บและตรวจใน Apps Script) */
export const SWATCHES = [
  { id: "cherry",  name: "แดงเชอร์รี่", hex: "#d8434e" },
  { id: "blush",   name: "ชมพูพีช",     hex: "#f08fa3" },
  { id: "pine",    name: "เขียวสน",     hex: "#3f9468" },
  { id: "gold",    name: "ทองแชมเปญ",   hex: "#e9bd5a" },
  { id: "ice",     name: "ฟ้าน้ำแข็ง",   hex: "#6fb9de" },
  { id: "cream",   name: "ครีม",        hex: "#f2e8d5" },
];
export const swatchHex = (id) => (SWATCHES.find((s) => s.id === id) || SWATCHES[0]).hex;

export const CHARMS = [
  { id: "snowman",  name: "มนุษย์หิมะ" },
  { id: "penguin",  name: "เพนกวิน" },
  { id: "bear",     name: "หมีน้อย" },
  { id: "reindeer", name: "รูดอล์ฟ" },
  { id: "ginger",   name: "ขนมปังขิง" },
  { id: "star",     name: "ดาวน้อย" },
  { id: "heart",    name: "หัวใจ" },
  { id: "bell",     name: "กระดิ่ง" },
  { id: "santa",    name: "ซานต้า" },
];
