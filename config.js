/* ============================================================
   Xmas w.BFCA — ตั้งค่าเว็บ
   แก้เฉพาะไฟล์นี้ไฟล์เดียวก็พอ
   ============================================================ */
window.XMAS_CONFIG = {
  // วาง URL ของ Google Apps Script Web App (ลงท้ายด้วย /exec) ตรงนี้
  // ถ้าเว้นว่างไว้ เว็บจะทำงานใน "โหมดเดโม" (เก็บข้อมูลในเครื่องตัวเองเท่านั้น)
  API_URL: "https://script.google.com/macros/s/AKfycbwrp_xLcpZ9wmw5y5IpmRw_2iOCstFA0tH9dwPBIOYNv4nQCZWGhgPeWNqxDwCvqArj/exec",

  TITLE: "Xmas w.BFCA",
  TREE_IMAGE: "assets/tree.webp",

  POLL_MS: 20000,   // ดึงของประดับใหม่ของเพื่อน ๆ ทุกกี่ มิลลิวินาที
  MAX_NAME: 30,     // ความยาวชื่อสูงสุด
  MAX_WISH: 240,    // ความยาวคำอวยพรสูงสุด
};
