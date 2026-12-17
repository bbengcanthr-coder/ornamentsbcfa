/**
 * Xmas w.BFCA — Google Apps Script backend
 * ------------------------------------------------------------------
 * วางโค้ดนี้ทั้งไฟล์ใน Apps Script ที่ผูกกับ Google Sheet ของคุณ
 * (เปิด Google Sheet → Extensions / ส่วนขยาย → Apps Script)
 * แล้ว Deploy เป็น Web app:  Execute as = Me,  Who has access = Anyone
 *
 * ชีตชื่อ "Ornaments" จะถูกสร้างให้อัตโนมัติ ประกอบด้วยคอลัมน์
 *   id | createdAt | name | kind | charm | color | u | v | wish | image | editKey | visible
 *
 * ดูแลระบบ (moderation):  ถ้าอยากซ่อนของประดับชิ้นไหน ให้ไปแก้ช่อง visible
 * ของแถวนั้นเป็น FALSE (หรือลบทั้งแถวได้เลย) ไม่ต้อง deploy ใหม่
 * ------------------------------------------------------------------
 */

var SHEET_NAME = 'Ornaments';
var HEADERS = ['id', 'createdAt', 'name', 'kind', 'charm', 'color', 'u', 'v', 'wish', 'image', 'editKey', 'visible'];
var COL = {}; HEADERS.forEach(function (h, i) { COL[h] = i + 1; });

var CHARMS = ['snowman', 'penguin', 'bear', 'reindeer', 'ginger', 'star', 'heart', 'bell', 'santa'];
var COLORS = ['cherry', 'blush', 'pine', 'gold', 'ice', 'cream'];
var MAX_NAME = 30, MAX_WISH = 240, MAX_IMAGE = 48000;   // ช่องหนึ่งใน Sheet เก็บได้สูงสุด 50,000 ตัวอักษร
var MAX_ROWS = 1500;                                    // กันชีตบวมเกินไป

/* ============================ Entry points ============================ */

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    switch (p.action || 'list') {
      case 'list':   return out_({ ok: true, items: listItems_() });
      case 'wish':   return out_({ ok: true, wish: getWish_(p.id) });
      case 'images': return out_({ ok: true, images: getImages_(String(p.ids || '').split(',')) });
      case 'ping':   return out_({ ok: true, pong: true });
      default:       return out_({ ok: false, error: 'unknown action' });
    }
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    var body = JSON.parse(e.postData.contents);
    switch (body.action) {
      case 'add':    return out_(addItem_(body));
      case 'move':   return out_(moveItem_(body));
      case 'remove': return out_(removeItem_(body));
      default:       return out_({ ok: false, error: 'unknown action' });
    }
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (x) { /* ignore */ }
  }
}

/** รันฟังก์ชันนี้หนึ่งครั้งเพื่อสร้างชีตและอนุญาตสิทธิ์ (ไม่บังคับ — doGet/doPost สร้างให้เองอยู่แล้ว) */
function setup() { sheet_(); Logger.log('พร้อมใช้งาน: ' + sheet_().getParent().getUrl()); }

/* ============================== Actions =============================== */

function listItems_() {
  var cached = CacheService.getScriptCache().get('list');
  if (cached) return JSON.parse(cached);

  var sh = sheet_(), last = sh.getLastRow();
  if (last < 2) return [];
  // อ่านเฉพาะคอลัมน์เบา ๆ (ไม่แตะ wish / image) เพื่อให้เร็ว
  var meta = sh.getRange(2, 1, last - 1, COL.v).getValues();
  var vis = sh.getRange(2, COL.visible, last - 1, 1).getValues();
  var imgLen = sh.getRange(2, COL.image, last - 1, 1).getValues();
  var items = [];
  for (var i = 0; i < meta.length; i++) {
    var r = meta[i];
    if (!r[0] || vis[i][0] === false || String(vis[i][0]).toUpperCase() === 'FALSE') continue;
    items.push({
      id: String(r[0]), createdAt: toIso_(r[1]), name: String(r[2]), kind: String(r[3]),
      charm: String(r[4]), color: String(r[5]), u: Number(r[6]), v: Number(r[7]),
      hasImage: String(r[3]) === 'photo' && !!imgLen[i][0]
    });
  }
  try { CacheService.getScriptCache().put('list', JSON.stringify(items), 20); } catch (x) { /* > 100KB: ข้าม cache */ }
  return items;
}

function getWish_(id) {
  var row = findRow_(id);
  if (!row) throw new Error('ไม่พบของประดับชิ้นนี้');
  return String(sheet_().getRange(row, COL.wish).getValue() || '');
}

function getImages_(ids) {
  var sh = sheet_(), last = sh.getLastRow(), res = {};
  if (last < 2) return res;
  var want = {}; ids.slice(0, 12).forEach(function (i) { if (i) want[i] = 1; });
  var idCol = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < idCol.length; i++) {
    var id = String(idCol[i][0]);
    if (want[id]) res[id] = String(sh.getRange(i + 2, COL.image).getValue() || '');
  }
  return res;
}

function addItem_(b) {
  var sh = sheet_();
  if (sh.getLastRow() > MAX_ROWS) throw new Error('ต้นคริสต์มาสเต็มแล้ว 🎄');

  var name = clean_(b.name, MAX_NAME);
  if (!name) throw new Error('กรุณาใส่ชื่อ');
  var kind = b.kind === 'photo' ? 'photo' : 'charm';
  var charm = CHARMS.indexOf(b.charm) >= 0 ? b.charm : 'star';
  var color = COLORS.indexOf(b.color) >= 0 ? b.color : 'gold';
  var u = clamp01_(b.u), v = clamp01_(b.v);
  var wish = clean_(b.wish, MAX_WISH);

  var image = '';
  if (kind === 'photo') {
    image = String(b.image || '');
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(image)) throw new Error('รูปไม่ถูกต้อง');
    if (image.length > MAX_IMAGE) throw new Error('รูปใหญ่เกินไป');
  }

  var id = Utilities.getUuid().replace(/-/g, '').slice(0, 10);
  var key = Utilities.getUuid().replace(/-/g, '');
  var now = new Date();
  // safe_() กัน formula injection (ค่าที่ขึ้นต้นด้วย = + - @ จะถูกมองเป็นสูตรใน Sheet)
  sh.appendRow([id, now, safe_(name), kind, charm, color, u, v, safe_(wish), image, key, true]);
  CacheService.getScriptCache().remove('list');
  return { ok: true, id: id, editKey: key, createdAt: now.toISOString() };
}

function moveItem_(b) {
  var row = authRow_(b.id, b.key);
  var sh = sheet_();
  sh.getRange(row, COL.u, 1, 2).setValues([[clamp01_(b.u), clamp01_(b.v)]]);
  CacheService.getScriptCache().remove('list');
  return { ok: true };
}

function removeItem_(b) {
  var row = authRow_(b.id, b.key);
  sheet_().deleteRow(row);
  CacheService.getScriptCache().remove('list');
  return { ok: true };
}

/* ============================== Helpers =============================== */

function sheet_() {
  var ss = SpreadsheetApp.getActive();
  if (!ss) {
    var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
    if (!id) throw new Error('สคริปต์นี้ไม่ได้ผูกกับ Google Sheet — เปิด Apps Script จากเมนู Extensions ของชีต หรือตั้ง Script Property ชื่อ SHEET_ID');
    ss = SpreadsheetApp.openById(id);
  }
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#0f1c18').setFontColor('#f5ecd9');
    sh.setFrozenRows(1);
    sh.setColumnWidth(COL.wish, 360);
    sh.setColumnWidth(COL.image, 120);
  }
  return sh;
}

function findRow_(id) {
  id = String(id || '');
  if (!id) return 0;
  var sh = sheet_(), last = sh.getLastRow();
  if (last < 2) return 0;
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return i + 2;
  return 0;
}

function authRow_(id, key) {
  var row = findRow_(id);
  if (!row) throw new Error('ไม่พบของประดับชิ้นนี้');
  var saved = String(sheet_().getRange(row, COL.editKey).getValue() || '');
  if (!key || saved !== String(key)) throw new Error('คุณแก้ไขได้เฉพาะของประดับที่แขวนจากเครื่องนี้');
  return row;
}

function clean_(s, max) {
  return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/\s+\n/g, '\n').trim().slice(0, max);
}
function safe_(s) { return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; }
function clamp01_(n) { n = Number(n); return isFinite(n) ? Math.min(1, Math.max(0, Math.round(n * 10000) / 10000)) : 0.5; }
function toIso_(d) { return d instanceof Date ? d.toISOString() : String(d); }
function out_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
