// Kiểm tra điều khiển: cần lái ảo trên điện thoại giả lập (chạm thật qua CDP) và WASD trên máy tính.
// Tàu phải quay mũi đúng hướng kéo/bấm trên màn hình, thả tay thì trôi chậm dần, chạm nhanh không làm tàu chạy.
// Chạy sau khi build: npm run input-check
import { booted, thinFrames } from "./ui-kit.mjs";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const PORT = 4188;
/** Cách vẽ để kiểm: nét cao (bản chính, mặc định) hoặc GFX=pixel cho bản nhẹ dự phòng. */
const GFX = process.env.GFX ?? "hd";
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort", "--bypass-lock"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({
  args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
  executablePath: process.env.CHROME_PATH || undefined,
});

let failed = 0;
const deg = (a) => (((a * 180) / Math.PI) % 360 + 360) % 360;
const angErr = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
function check(name, ok, detail) {
  console.log(`${ok ? "OK  " : "LỖI "} ${name}: ${detail}`);
  if (!ok) failed++;
}
/** Hướng mũi tàu mong đợi khi lái theo hướng màn hình (dx phải, dy xuống), camera cúi theo sin = sinP. */
const expectDeg = (dx, dy, sinP) => deg(Math.atan2(dx, dy / sinP));

/** Chờ chừng này giây TRONG TRẬN (không phải giờ thật): máy không có card đồ họa vẽ chậm thì trận cũng chạy chậm theo. */
async function sailFor(page, sec) {
  const t0 = await page.evaluate(() => window.__rdl.state.t);
  await page.waitForFunction((t) => window.__rdl.state.t >= t, t0 + sec, { timeout: 120000, polling: 50 });
}

/** Mở game, vào chuyến biển êm, đặt tàu ra biển trống, bỏ các tàu khác. */
async function openSea(page) {
  if (GFX === "hd") await thinFrames(page, 12);
  await page.goto(`http://localhost:${PORT}/?gfx=${GFX}&lang=${process.env.UILANG ?? "vi"}`);
  await booted(page);
  await page.waitForTimeout(2000);
  await page.evaluate(() => window.__rdl.start(true));
  await page.evaluate(() => {
    const st = window.__rdl.state;
    const pl = st.player;
    pl.x = 40; pl.z = 40; pl.a = 0; pl.v = 0;
    st.ships = [pl];
    st.islands = st.islands.filter((I) => Math.hypot(I.x - 40, I.z - 40) > 30);
  });
  await page.waitForTimeout(600);
}

try {
  // ---------- điện thoại: cần lái ảo ----------
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(String(e)));
  p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await openSea(p);
  const sinP = await p.evaluate(() => -window.__rdl.view.camF.y); // độ cúi thật của camera
  check("máy cảm ứng nhận ra", await p.evaluate(() => matchMedia("(pointer: coarse)").matches), "pointer: coarse");
  check("cần lái hiện sẵn lúc nghỉ", await p.evaluate(() => document.getElementById("joy")?.className.includes("rest")), "#joy.rest");
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  const drag = async (x0, y0, dx, dy, steps = 6) => {
    for (let i = 1; i <= steps; i++) {
      await touch("touchMove", x0 + (dx * i) / steps, y0 + (dy * i) / steps);
      await p.waitForTimeout(25);
    }
  };
  await touch("touchStart", 150, 300);
  await drag(150, 300, 45, -45);
  await sailFor(p, 1.8);
  let s = await p.evaluate(() => ({ a: window.__rdl.state.player.a, v: window.__rdl.state.player.v }));
  let want = expectDeg(1, -1, sinP);
  check("kéo lên-phải", angErr(deg(s.a), want) < 6 && s.v > 5, `mũi ${deg(s.a).toFixed(0)}° (mong đợi ${want.toFixed(0)}°), tốc độ ${s.v.toFixed(1)}`);
  await drag(195, 255, -90, 90, 10);
  await sailFor(p, 2.4);
  s = await p.evaluate(() => ({ a: window.__rdl.state.player.a, v: window.__rdl.state.player.v }));
  want = expectDeg(-1, 1, sinP);
  check("kéo xuống-trái (quay đầu)", angErr(deg(s.a), want) < 6, `mũi ${deg(s.a).toFixed(0)}° (mong đợi ${want.toFixed(0)}°)`);
  await touch("touchEnd");
  const v0 = await p.evaluate(() => window.__rdl.state.player.v);
  await sailFor(p, 1.2);
  const v1 = await p.evaluate(() => window.__rdl.state.player.v);
  check("thả tay: trôi chậm dần", v1 < v0 && v1 > 0, `${v0.toFixed(1)} → ${v1.toFixed(1)}`);
  await p.evaluate(() => { window.__rdl.state.player.v = 0; });
  await touch("touchStart", 120, 250);
  await p.waitForTimeout(60);
  await touch("touchEnd");
  await sailFor(p, 0.5);
  const v2 = await p.evaluate(() => window.__rdl.state.player.v);
  check("chạm nhanh không làm tàu chạy", v2 < 0.05, `tốc độ ${v2.toFixed(2)}`);
  check("không lỗi console (điện thoại)", errs.length === 0, errs.slice(0, 2).join(" | ") || "0 lỗi");
  await ctx.close();

  // ---------- máy tính: WASD theo hướng màn hình ----------
  const d = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await openSea(d);
  check("cần lái ẩn trên máy tính", await d.evaluate(() => document.getElementById("joy")?.className === ""), "#joy không có lớp rest");
  for (const [keys, dx, dy] of [[["d"], 1, 0], [["w"], 0, -1], [["a"], -1, 0], [["s"], 0, 1], [["d", "s"], 1, 1]]) {
    for (const k of keys) await d.keyboard.down(k);
    await sailFor(d, 2.2);
    for (const k of keys) await d.keyboard.up(k);
    const a = deg(await d.evaluate(() => window.__rdl.state.player.a));
    want = expectDeg(dx, dy, sinP);
    check(`phím ${keys.join("+")}`, angErr(a, want) < 6, `mũi ${a.toFixed(0)}° (mong đợi ${want.toFixed(0)}°)`);
  }
  await d.close();
} finally {
  await browser.close();
  server.kill();
}
console.log(failed ? `input-check: ${failed} mục LỖI` : "input-check: OK");
process.exit(failed ? 1 : 0);
