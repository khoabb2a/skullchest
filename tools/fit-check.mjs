// Mở từng màn, từng bảng trên các cỡ điện thoại nằm ngang nhỏ (Android 740×360, iPhone SE 667×375, iPhone lớn 932×430), kiểm mọi nút
// đang hiện nằm trọn màn hình (nút trong khung cuộn thì cuộn tới được). Chụp ảnh vào .tmp/fit/. Chạy: npm run fit-check
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
const PORT = 4198;
mkdirSync(".tmp/fit", { recursive: true });
let bads = 0;
const srv = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 2000));
try {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"], executablePath: process.env.CHROME_PATH || undefined });
  for (const [w, h] of [[740, 360], [667, 375], [932, 430]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true });
    p.on("pageerror", (e) => console.log("PERR", String(e).slice(0, 200)));
    await p.goto(`http://localhost:${PORT}/?coop=local`); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
    const see = async (name) => {
      await p.waitForTimeout(350);
      const bad = await p.evaluate(() => {
        const out = [];
        for (const e of document.querySelectorAll("button, input, select")) {
          const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
          if (!r.width || cs.visibility === "hidden" || cs.display === "none" || e.closest("[hidden]")) continue;
          // nút trong khung cuộn: chấp nhận nếu cuộn tới được
          let s = e.parentElement, scroll = false;
          while (s && s !== document.body) { const o = getComputedStyle(s); if (/(auto|scroll)/.test(o.overflowY + o.overflowX) && (s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1)) scroll = true; s = s.parentElement; }
          if (scroll) continue;
          if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`${e.id || e.dataset.act || e.className || e.textContent.slice(0, 16)} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
        }
        return out;
      });
      bads += bad.length;
      if (bad.length) console.log(`  LỖI ${w}×${h} ${name}: ${bad.slice(0, 6).join(" | ")}`);
      await p.screenshot({ path: `.tmp/fit/${w}-${name}.png` });
    };
    await see("title");
    await p.click("#hubB"); await see("starter");
    await p.evaluate(() => { const R = window.__rdl; R.choose("brig"); R.unlock("4-1"); R.hub(); R.grant(20000, 900, 900, 30, 30); R.profile.captain.level = 22; R.profile.res.rubies = 60; R.hub(); });
    await see("hub");
    for (const n of ["daily", "ach", "trial"]) { await p.evaluate((n) => document.querySelector(`.homeSide button[data-nav="${n}"]`).click(), n); await see(n); await p.evaluate(() => document.getElementById("hubHomeB").click()); }
    for (const n of ["shipyard", "forge", "vault", "market", "tavern"]) { await p.evaluate((n) => document.querySelector(`#homeBlds .bld[data-b="${n}"]`).click(), n); await see(n); await p.evaluate(() => document.getElementById("hubHomeB").click()); }
    await p.click("#coopSideB"); await p.click("#coopNewB"); await p.waitForTimeout(400); await p.evaluate(() => { document.getElementById("coopRow2").hidden = false; }); await see("coop"); await p.evaluate(() => document.getElementById("coopCloseB").click());
    await p.evaluate(() => window.__rdl.world()); await see("world");
    await p.evaluate(() => window.__rdl.map()); await see("map");
    await p.evaluate(() => document.querySelector(".node.cur")?.click()); await see("stage");
    await p.evaluate(() => window.__rdl.stage("1-3")); await p.waitForTimeout(700); await see("play");
    await p.evaluate(() => window.__rdl.levelUp()); await see("cards"); await p.evaluate(() => window.__rdl.pick(0));
    await p.evaluate(() => document.getElementById("pauseB").click()); await see("pause"); await p.evaluate(() => document.getElementById("resB").click());
    await p.evaluate(() => { const st = window.__rdl.state; st.stage.progress = st.stage.def.goal; st.stage.wave = 9; for (const s of st.ships) if (s !== st.player) s.hp = 0; window.__rdl.fast(12, (q) => q.stage.result); window.__rdl.fast(5); }); await p.waitForTimeout(500); await see("end");
    await p.evaluate(() => window.__rdl.stage("tw-1")); await p.waitForTimeout(400);
    await p.evaluate(() => { const R = window.__rdl; for (let k = 0; k < 40 && !R.state.stage.result; k++) { for (const s of R.state.ships) if (s !== R.state.player) s.hp = 0; R.state.player.hp = 1e5; R.fast(2, (q) => q.stage.result); } R.fast(5); }); await p.waitForTimeout(500); await see("trialEnd");
    await p.evaluate(() => { document.getElementById("stageEndO").hidden = true; document.getElementById("reviveO").hidden = false; }); await see("revive");
    await p.close();
  }
  await b.close();
} finally { srv.kill(); }
console.log(bads ? `fit-check: ${bads} nút nằm ngoài màn hình` : "fit-check: OK — mọi nút nằm trong màn hình ở 3 cỡ điện thoại nhỏ");
process.exit(bads ? 1 : 0);
