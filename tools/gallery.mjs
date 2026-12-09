// Bộ ảnh kiểm tra mô hình: các dòng tàu (cả bậc tàu người chơi), Đô đốc Sắt, tàu buôn lưu động, Kraken hai giai đoạn,
// xúc tu, cá voi, Hang ổ đủ công trình. Ảnh lưu ở .tmp/gallery/. Chạy: npm run gallery
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const PORT = 4183;
const OUT = ".tmp/gallery";
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort", "--bypass-lock"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"], executablePath: process.env.CHROME_PATH || undefined });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${PORT}/`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });

  // Hang ổ đủ công trình, tàu Pháo bậc III ở bến
  await ev(() => {
    const p = window.__rdl.profile;
    Object.assign(p.buildings, { forge: 3, shipyard: 2, tavern: 3, harbor: 2, lighthouse: 2 });
    p.ships.frigate = 3;
    p.ship = "frigate";
    window.__rdl.hub();
  });
  await page.waitForTimeout(1200);
  await ev(() => (document.getElementById("hubO").hidden = true));
  await page.waitForTimeout(300);
  await shot("home-max");

  // dàn tàu giữa biển trống (chuyến bị đóng băng: state.over để không ai di chuyển)
  await ev(() => window.__rdl.start(false));
  await page.waitForTimeout(400);
  await ev(() => {
    const st = window.__rdl.state;
    const p = st.player;
    p.x = 0;
    p.z = 60;
    p.a = Math.PI / 2;
    st.islands = st.islands.filter((I) => Math.hypot(I.x, I.z - 60) > 25);
    st.ships = [p];
    st.loot = [];
    st.happen.whale = st.happen.trader = st.happen.kraken = null;
  });
  const lineup = [["sloop", -9, 55], ["brig", -3, 55], ["frigate", 4, 55], ["merchant", -9, 64], ["navy_patrol", -3, 64], ["navy_admiral", 4, 64], ["trader", 10, 60]];
  await ev((L) => {
    const st = window.__rdl.state;
    for (const [id, x, z] of L) {
      const cls = { ...window.__rdl.ships[id] };
      const s = window.__rdl.spawn(cls, x, z);
      s.a = Math.PI / 2 + 0.25;
      s.v = 0;
    }
    st.over = true;
  }, lineup);
  await page.waitForTimeout(1200);
  await shot("ships");

  // Kraken: giai đoạn 1 (xúc tu) rồi giai đoạn 2 (đầu nổi, xoáy nước)
  await ev(() => window.__rdl.start(false));
  await page.waitForTimeout(300);
  await ev(() => {
    const st = window.__rdl.state;
    st.ships = [st.player];
    st.lastNavySpawn = 1e9;
    st.happen.whale = st.happen.trader = null;
    st.happen.kraken = { at: st.t + 0.05, phase: 0, x: 0, z: 0, headId: null, tentacles: [], t: 0, away: 0, kills: 0, regrow: 0, vortex: 0 };
    st.player.hp = 1e6;
    st.player.cls = { ...st.player.cls, maxHp: 1e6 };
  });
  await page.waitForTimeout(300);
  await ev(() => {
    const st = window.__rdl.state;
    const K = st.happen.kraken;
    st.player.x = K.x + 3;
    st.player.z = K.z + 7;
    st.player.weapons = [];
  });
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(150);
    if (await ev(() => window.__rdl.state.happen.kraken.tentacles.filter((t) => t.mode === "up").length >= 2)) break;
  }
  await shot("kraken-tentacles");
  await ev(() => {
    const K = window.__rdl.state.happen.kraken;
    K.kills = 3;
    K.t = 30;
  });
  await page.waitForTimeout(3500);
  await shot("kraken-head");

  // cá voi trồi lên
  await ev(() => {
    const st = window.__rdl.state;
    st.ships = [st.player];
    st.happen.kraken = null;
    st.telegraphs = [];
    st.happen.whale = { at: st.t + 0.05, phase: "wait", t: 0, x: 0, z: 0, r: 0, passed: false };
  });
  await page.waitForTimeout(2300);
  await shot("whale");
} finally {
  await browser.close();
  server.kill();
}
console.log(`gallery: ảnh trong ${OUT}/ · lỗi console ${errors.length}`);
for (const e of errors.slice(0, 5)) console.log("  " + e);
