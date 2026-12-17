/* ============================================================
   api.js — ชั้นเชื่อมข้อมูล
   - ถ้าตั้ง API_URL: คุยกับ Google Apps Script (เก็บลง Google Sheet จริง)
   - ถ้าไม่ตั้ง:       โหมดเดโม เก็บใน localStorage ของเครื่องนั้น ๆ

   หมายเหตุสำคัญ: "คำอวยพร" และ "รูป" ไม่ได้ถูกส่งมากับรายการหลัก
   ต้องขอทีละชิ้นตอนที่มีคนแตะ (wish) / ตอนโหลดรูป (images)
   จึงซ่อนคำอวยพรไว้จริง ไม่ใช่แค่ซ่อนหน้าจอ
   ============================================================ */
import { uid, store } from "./util.js";

const cfg = window.XMAS_CONFIG || {};
export const LIVE = !!(cfg.API_URL && cfg.API_URL.trim());

/* ---------- Live (Google Apps Script) ---------- */
async function get(params) {
  const url = cfg.API_URL + (cfg.API_URL.includes("?") ? "&" : "?") + new URLSearchParams(params).toString();
  const res = await fetch(url, { method: "GET", redirect: "follow" });
  if (!res.ok) throw new Error("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ (" + res.status + ")");
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || "เซิร์ฟเวอร์ตอบกลับผิดปกติ");
  return json;
}

async function post(payload) {
  // ใช้ text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง preflight (Apps Script ไม่รองรับ OPTIONS)
  const res = await fetch(cfg.API_URL, {
    method: "POST", redirect: "follow",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ (" + res.status + ")");
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || "บันทึกไม่สำเร็จ");
  return json;
}

const live = {
  async list() { return (await get({ action: "list" })).items; },
  async wish(id) { return (await get({ action: "wish", id })).wish; },
  async images(ids) { return (await get({ action: "images", ids: ids.join(",") })).images; },
  async add(item) { const r = await post({ action: "add", ...item }); return { id: r.id, editKey: r.editKey, createdAt: r.createdAt }; },
  async move(id, key, u, v) { await post({ action: "move", id, key, u, v }); },
  async remove(id, key) { await post({ action: "remove", id, key }); },
};

/* ---------- Demo (localStorage) ---------- */
const DB = "demo.v3";
const SEED = [
  { name: "มิ้นท์",      charm: "snowman",  color: "cherry", u: 0.405, v: 0.42, ago: 5,    wish: "ขอให้ปีหน้าเป็นปีที่ใจดีกับทุกคน มีแต่เรื่องดี ๆ เดินเข้ามาไม่หยุดเลยนะ 🎄" },
  { name: "พี่ต้น",      charm: "penguin",  color: "ice",    u: 0.605, v: 0.425, ago: 32,  wish: "สุขสันต์วันคริสต์มาส! ขอให้ทุกคนนอนหลับสบาย อิ่มอร่อย และยิ้มได้ทุกวันนะ" },
  { name: "ฟ้าใส",       charm: "bear",     color: "blush",  u: 0.315, v: 0.54, ago: 70,   wish: "ขอบคุณที่อยู่ด้วยกันมาตลอดทั้งปีนะ รักทุกคนเลย 🤍" },
  { name: "โอ๊ต",        charm: "reindeer", color: "gold",   u: 0.705, v: 0.55, ago: 130,  wish: "ขอให้ปีหน้าเงินเดือนขึ้น งานน้อยลง และได้เที่ยวเยอะ ๆ 55555" },
  { name: "แพรว",        charm: "star",     color: "gold",   u: 0.51, v: 0.555, ago: 200,  wish: "ขอให้ทุกความฝันที่ซ่อนอยู่ในใจ ได้ส่องแสงสวย ๆ เหมือนดาวดวงนี้ ✨" },
  { name: "ลุงเบิร์ด",   charm: "santa",    color: "cherry", u: 0.4,  v: 0.685, ago: 420,  wish: "โฮ โฮ โฮ! ปีนี้ซานต้าแอบเตรียมความสุขไว้ให้ทุกคนแล้ว รอเปิดวันที่ 25 นะ" },
  { name: "น้องกุ๊กกิ๊ก", charm: "ginger",   color: "pine",   u: 0.625, v: 0.695, ago: 900, wish: "ขอให้ชีวิตหวานเหมือนขนมปังขิง แต่ไม่ต้องหวานจนเบาหวานขึ้นนะ" },
  { name: "ป้าเจน",      charm: "bell",     color: "gold",   u: 0.27, v: 0.795, ago: 1500, wish: "กริ๊ง กริ๊ง ขอให้มีแต่ข่าวดีมาเคาะประตูบ้านทุกคนจ้า" },
  { name: "ปลื้ม",       charm: "heart",    color: "blush",  u: 0.505, v: 0.315, ago: 2400, wish: "ส่งใจดวงนี้ไปให้ทุกคน ขอให้อบอุ่นตลอดฤดูหนาวนี้นะ 💗" },
];

function demoLoad() {
  let rows = store.get(DB, null);
  if (!rows) {
    rows = SEED.map((s, i) => ({ id: "demo" + i, createdAt: new Date(Date.now() - s.ago * 60000).toISOString(), name: s.name, kind: "charm", charm: s.charm, color: s.color, u: s.u, v: s.v, wish: s.wish, image: "" }));
    store.set(DB, rows);
  }
  return rows;
}
const demoSave = (rows) => store.set(DB, rows);
const wait = (ms = 220) => new Promise((r) => setTimeout(r, ms));

const demo = {
  async list() { await wait(); return demoLoad().map(({ wish, image, ...m }) => ({ ...m, hasImage: !!image })); },
  async wish(id) { await wait(450); const r = demoLoad().find((x) => x.id === id); if (!r) throw new Error("ไม่พบคำอวยพร"); return r.wish || ""; },
  async images(ids) { await wait(); const out = {}; for (const r of demoLoad()) if (ids.includes(r.id) && r.image) out[r.id] = r.image; return out; },
  async add(item) {
    await wait(500);
    const rows = demoLoad(); const row = { ...item, id: "d" + uid(), createdAt: new Date().toISOString() };
    rows.push(row); demoSave(rows);
    return { id: row.id, editKey: "demo", createdAt: row.createdAt };
  },
  async move(id, key, u, v) { await wait(300); const rows = demoLoad(); const r = rows.find((x) => x.id === id); if (r) { r.u = u; r.v = v; demoSave(rows); } },
  async remove(id) { await wait(300); demoSave(demoLoad().filter((x) => x.id !== id)); },
};

export const api = LIVE ? live : demo;
