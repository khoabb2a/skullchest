// Chụp bộ ảnh xem đồ hoạ: màn tiêu đề, từng đảo kho báu, Hang ổ, giao tranh, chạng vạng, ban đêm, điện thoại.
// Chạy sau khi build: node tools/shots.mjs   (ảnh lưu ở .tmp/shots/)
import { booted } from "./ui-kit.mjs";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

/** Đóng bảng chọn thẻ đang mở (chọn thẻ đầu) và chờ vài khung để ảnh sạch. */
async function clean(p) {
  await p.evaluate(() => {
    for (let i = 0; i < 6 && window.__rdl.state.choice && window.__rdl.mode === "play"; i++) window.__rdl.pick(0);
  });
  await p.waitForTimeout(350);
}

const PORT = 4181;
/** Cách vẽ để kiểm: nét cao (bản chính, mặc định) hoặc GFX=pixel cho bản nhẹ dự phòng. */
const GFX = process.env.GFX ?? "hd";
const OUT = ".tmp/shots";
mkdirSync(OUT, { recursive: true });
const only = process.argv[2] ?? "";

const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort", "--bypass-lock"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({
  args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
  executablePath: process.env.CHROME_PATH || undefined,
});

async function page(w, h, touch = false) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: touch });
  const errors = [];
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(`http://localhost:${PORT}/?gfx=${GFX}&lang=${process.env.UILANG ?? "vi"}`);
  await booted(p);
  await p.waitForTimeout(2500);
  return { p, errors };
}

/** Đưa tàu người chơi tới cạnh một đảo (theo chỉ số), đứng yên, chờ camera tới. */
async function visit(p, sel, wait = 2600) {
  await p.evaluate((sel) => {
    const st = window.__rdl.state;
    const I = sel === "home" ? st.islands[0] : st.islands.filter((i) => i.kind === "treasure")[sel];
    if (!I) return;
    const pl = st.player;
    pl.x = I.dockX;
    pl.z = I.dockZ;
    pl.v = 0;
    pl.a = Math.atan2(I.x - I.dockX, I.z - I.dockZ) + Math.PI / 2;
    for (const s of st.ships) if (s !== pl && Math.hypot(s.x - pl.x, s.z - pl.z) < 25) { s.x += 60; }
  }, sel);
  await p.waitForTimeout(wait);
}

const shots = [];
try {
  if (!only || only === "desk") {
    const { p, errors } = await page(1280, 720);
    await p.screenshot({ path: `${OUT}/01-title.png` });
    await p.evaluate(() => window.__rdl.start(false));
    await p.waitForTimeout(600);
    for (let i = 0; i < 4; i++) {
      await visit(p, i);
      const name = await p.evaluate((i) => window.__rdl.state.islands.filter((x) => x.kind === "treasure")[i]?.name ?? "?", i);
      await p.screenshot({ path: `${OUT}/0${2 + i}-island-${i}.png` });
      shots.push(`island-${i}: ${name}`);
    }
    // giao tranh: một tàu buôn và một tàu hải quân áp sát (đẩy đồng hồ tới lúc hải quân ra khơi)
    await p.evaluate(() => { window.__rdl.state.t = 39.5; });
    await visit(p, 0, 1200);
    await p.evaluate(() => {
      const st = window.__rdl.state;
      const pl = st.player;
      pl.x += Math.sin(pl.a) * 14;
      pl.z += Math.cos(pl.a) * 14;
      const m = st.ships.find((x) => x.faction === "merchant");
      if (m) { m.x = pl.x - Math.cos(pl.a) * 6; m.z = pl.z + Math.sin(pl.a) * 6; m.v = 0; }
      st.cargo.push("chest", "crate");
      const n = st.ships.find((x) => x.faction === "navy");
      if (n) { n.x = pl.x + Math.cos(pl.a) * 8; n.z = pl.z - Math.sin(pl.a) * 8 - 3; n.v = 0; }
    });
    await p.waitForTimeout(2600);
    await clean(p);
    await p.screenshot({ path: `${OUT}/06-combat.png` });
    // chạng vạng và ban đêm ở Hang ổ (hải quân xuất hiện lúc 40 giây; đặt t sau đó để có tàu hải quân)
    await p.evaluate(() => { const st = window.__rdl.state; st.t = 260; st.stats.gold = 700; });
    await visit(p, "home");
    await clean(p);
    await p.screenshot({ path: `${OUT}/07-dusk-home.png` });
    await p.evaluate(() => { window.__rdl.state.t = 345; });
    await p.waitForTimeout(800);
    await clean(p);
    await p.screenshot({ path: `${OUT}/08-night-home.png` });
    const dc = await p.evaluate(() => window.__rdl.drawCalls);
    console.log(`desktop: draw call ${dc}, lỗi console ${errors.length}`);
    for (const e of errors) console.log("  " + e);
    await p.close();
  }
  if (!only || only === "mob") {
    const { p, errors } = await page(844, 390, true);
    await p.evaluate(() => window.__rdl.start(false));
    await p.waitForTimeout(400);
    await visit(p, 1);
    await clean(p);
    await p.screenshot({ path: `${OUT}/09-mobile.png` });
    console.log(`mobile: draw call ${await p.evaluate(() => window.__rdl.drawCalls)}, lỗi console ${errors.length}`);
    for (const e of errors) console.log("  " + e);
    await p.close();
  }
} finally {
  await browser.close();
  server.kill();
}
for (const s of shots) console.log(s);
