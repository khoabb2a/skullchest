// Bộ ảnh kiểm tra mô hình: các dòng tàu (cả bậc tàu người chơi), Đô đốc Sắt, tàu buôn lưu động, Kraken hai giai đoạn,
// xúc tu, cá voi, Hang ổ đủ công trình. Ảnh lưu ở .tmp/gallery/. Chạy: npm run gallery
import { booted } from "./ui-kit.mjs";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const PORT = 4183;
/** Cách vẽ để kiểm: nét cao (bản chính, mặc định) hoặc GFX=pixel cho bản nhẹ dự phòng. */
const GFX = process.env.GFX ?? "hd";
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
  await page.goto(`http://localhost:${PORT}/?gfx=${GFX}&lang=${process.env.UILANG ?? "vi"}`);
  await booted(page);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await booted(page);
  await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });

  // Hang ổ đủ công trình, tàu Pháo bậc III ở bến
  await ev(() => {
    const p = window.__rdl.profile;
    Object.assign(p.buildings, { forge: 3, shipyard: 2, tavern: 3, harbor: 2, lighthouse: 2 });
    p.ships.frigate = { level: 4, branch: "" };
    p.ship = "frigate";
    window.__rdl.hub();
  });
  await page.waitForTimeout(1200);
  await ev(() => window.__rdl.show3d());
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
  // hàng trên: 4 tàu người chơi · giữa: tàu buôn, thuyền vàng, tàu buôn lưu động · dưới: hải quân, tàu chỉ huy, Đô đốc, tháp pháo
  const lineup = [
    ["sloop", -12, 51], ["brig", -4, 51], ["frigate", 4, 51], ["junk", 12, 51],
    ["merchant", -13, 60], ["gold_ship", -6, 60], ["trader", 8, 60],
    ["navy_patrol", -12, 69], ["navy_captain", -4, 69], ["navy_admiral", 4, 69], ["fort_tower", 12, 69],
  ];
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

  // địch chương 2–4 và boss
  await ev(() => window.__rdl.start(false));
  await page.waitForTimeout(300);
  await ev(() => {
    const st = window.__rdl.state, p = st.player;
    p.x = 0;
    p.z = 60;
    p.a = Math.PI / 2;
    st.islands = st.islands.filter((I) => Math.hypot(I.x, I.z - 60) > 26);
    st.ships = [p];
    st.loot = [];
    st.happen.whale = st.happen.trader = st.happen.kraken = null;
    for (const [id, x, z] of [["ghost_skiff", -12, 50], ["bomber", -6, 50], ["sniper", 0, 50], ["mender", 6, 50], ["warden", 12, 50], ["arc_frigate", -12, 58], ["ghost_ship", -9, 68], ["storm_fort", 7, 66]]) {
      const s = window.__rdl.spawn({ ...window.__rdl.ships[id] }, x, z);
      s.a = Math.PI / 2 + 0.25;
      s.v = 0;
      if (id === "storm_fort") {
        s.a = 0;
        for (const [ox, oz] of s.cls.carrier.bays) {
          const b = window.__rdl.spawn({ ...window.__rdl.ships.storm_pylon }, x - ox, z + oz);
          b.a = 0;
          b.v = 0;
          b.attach = { to: s.id, x: ox, z: oz };
        }
      }
    }
    st.over = true;
  });
  await page.waitForTimeout(1200);
  await shot("foes");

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
