// Đồ nghề dùng chung cho các bộ kiểm giao diện (ui-check, fit-check): mở bản build, đo trang có vừa một màn hình không, chạm ra ngoài cửa sổ.
import { spawn } from "node:child_process";
import { chromium } from "playwright";

/** Mở bản build ở một cổng, chờ tới khi trả lời được. Trả về hàm tắt. */
export async function serve(port) {
  const srv = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(port), "--strictPort", "--bypass-lock"], { stdio: "ignore" });
  const stop = () => srv.kill();
  process.on("exit", stop);
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(`http://localhost:${port}/`)).ok) return stop;
    } catch {
      // máy chủ chưa lên
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Không mở được bản build: chạy npm run build trước");
}

/** Chờ game dựng xong (màn chờ tải đã gỡ): việc nặng chạy sau sự kiện load của trang. */
export const booted = (page) => page.waitForFunction(() => window.__rdl && !document.getElementById("bootO"), null, { timeout: 180000 });

/** Nét cao vẽ rất chậm khi không có GPU: chỉ vẽ 1/n số khung để đồng hồ trận và giao diện chạy kịp giờ thật. Gọi trước khi mở trang. */
export const thinFrames = (page, n = 6) =>
  page.addInitScript((n) => {
    const t = setInterval(() => {
      const v = window.__rdl?.view;
      if (!v) return;
      clearInterval(t);
      const draw = v.render.bind(v);
      let i = 0;
      v.render = (...a) => {
        if (i++ % n === 0) draw(...a);
      };
    }, 20);
  }, n);

export const launch = () =>
  chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"], executablePath: process.env.CHROME_PATH || undefined });

/**
 * Đo mọi thứ đang hiện (chạy trong trang): nút lọt ra ngoài màn hình, khung phải cuộn, phần bị cắt trong thân trang và cửa sổ.
 * Trả về danh sách lỗi viết sẵn.
 */
export const scanFit = (page) =>
  page.evaluate(() => {
    const out = [], live = (e) => !e.closest("[hidden]") && e.clientHeight > 0, nameOf = (e) => e.id || e.dataset?.act || String(e.className?.baseVal ?? e.className) || e.textContent.slice(0, 16);
    for (const e of document.querySelectorAll("button, input, select")) {
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      if (!r.width || cs.visibility === "hidden" || e.closest("[hidden]")) continue;
      const slack = e.classList.contains("bld") ? 20 : 1; // công trình là vùng chạm trong suốt trên tranh: lệch mép vài điểm không sao
      if (r.left < -slack || r.top < -slack || r.right > innerWidth + slack || r.bottom > innerHeight + slack) out.push(`nút ${nameOf(e)} ra ngoài màn hình [${[r.left, r.top, r.right, r.bottom].map(Math.round)}]`);
    }
    for (const e of document.querySelectorAll("*")) {
      if (!live(e) || !/(auto|scroll)/.test(getComputedStyle(e).overflowY)) continue;
      if (e.scrollHeight > e.clientHeight + 2) out.push(`${nameOf(e)} phải cuộn ${e.scrollHeight}>${e.clientHeight}`);
    }
    for (const id of ["hubBody", "starterBox", "popC", "seBody", "worldCard", "stageP"]) {
      const e = document.getElementById(id);
      if (!e || !live(e)) continue;
      if (e.scrollHeight > e.clientHeight + 2) out.push(`${id} bị cắt ${e.scrollHeight}>${e.clientHeight}`);
      const r = e.getBoundingClientRect();
      for (const c of e.querySelectorAll("button, .chip, .cost, b, p, img, small")) {
        const q = c.getBoundingClientRect();
        if (q.width && q.height && (q.bottom > r.bottom + 2 || q.right > r.right + 2 || q.left < r.left - 2 || q.top < r.top - 2)) {
          out.push(`${id}: ${nameOf(c)} tràn ra ngoài`);
          break;
        }
      }
    }
    return [...new Set(out)];
  });

/** Chạm vào chỗ trống bên ngoài khung (tìm điểm trên màn hình nằm ngoài khung). false nếu khung che kín màn hình. */
export async function tapOutside(page, card, touch) {
  await page.waitForTimeout(260); // cửa sổ vừa mở chưa nhận bấm ra ngoài trong 0,22 giây
  const at = await page.evaluate((sel) => {
    const c = [...document.querySelectorAll(sel)].find((e) => !e.closest("[hidden]"));
    if (!c) return null;
    const q = c.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    const P = [[q.left / 2, H * 0.62], [(q.right + W) / 2, H * 0.62], [W / 2, q.top / 2], [W * 0.75, q.top * 0.7], [W / 2, (q.bottom + H) / 2]];
    return P.find(([x, y]) => x > 2 && y > 2 && x < W - 2 && y < H - 2 && (x < q.left - 2 || x > q.right + 2 || y < q.top - 2 || y > q.bottom + 2)) ?? null;
  }, card);
  if (!at) return false;
  if (touch) await page.touchscreen.tap(at[0], at[1]);
  else await page.mouse.click(at[0], at[1]);
  await page.waitForTimeout(160);
  return true;
}

export const isShown = (page, id) => page.evaluate((i) => !document.getElementById(i).closest("[hidden]"), id);

/** Hồ sơ mẫu ở giữa game: đủ loại trang bị, nhiệm vụ dở dang, thành tựu, sĩ quan, thử thách. */
export const richProfile = (page) =>
  page.evaluate(() => {
    const R = window.__rdl;
    if (!R.profile.ship) R.choose("brig");
    R.unlock("4-1");
    R.hub();
    R.grant(20000, 900, 900, 30, 30);
    const P = R.profile, M = P.meta, G = P.gear;
    P.captain.level = 22;
    P.res.rubies = 60;
    P.ships.brig = { level: 4, branch: "" };
    P.ships.sloop = { level: 2, branch: "" };
    P.buildings.shipyard = 2;
    P.drones = 1;
    P.officers = ["gunner", "navigator", "seer"];
    P.crew = ["gunner"];
    P.quest.step = 12;
    P.blueprints = ["mortar"];
    Object.assign(M.stats, { wins: 32, stars: 60, merchants: 120, navy: 88, bosses: 3, ults: 14, delivered: 210, gold: 31000 });
    M.ach.done = ["a_win1", "a_win10", "a_star10", "a_star30", "a_merch10", "a_merch100", "a_boss1", "a_navy10"];
    M.ach.claimed = ["a_win1", "a_win10", "a_star10", "a_merch10"];
    Object.assign(M.trials, { tower: 23, rank: 64 });
    M.endless = { best: 2340, wave: 11, runs: 5 };
    M.daily.quests.forEach((q, i) => (q.prog = i === 0 ? 99 : 2));
    M.weekly.quests.forEach((q, i) => (q.prog = i === 1 ? 999 : 7));
    M.weekly.points = 85;
    M.day.points = 20;
    const S = ["ordnance", "hull", "loader", "sails", "figurehead", "compass"], subs = [["crit"], ["armor", "regen"], ["crit", "damage", "statusDur"], ["cargoSlow", "pickup"], ["regen"], ["aoe", "range"]];
    for (let i = 0; i < 38; i++) {
      const r = [0, 1, 0, 2, 1, 3, 0, 1, 2, 4][i % 10];
      G.items.push({ uid: String(1000 + i), slot: S[i % 6], rarity: r, subs: subs[i % 6].slice(0, r), passive: r > 2 ? ["fire", "storm", "wind"][i % 3] : undefined, set: i % 7 === 3 ? ["iron", "ghost", "storm"][i % 3] : undefined });
    }
    G.equipped = { ordnance: "1006", hull: "1001", loader: "1008", sails: "1003", compass: "1005" };
    G.slotLv = { ordnance: 14, hull: 9, loader: 3, sails: 7, figurehead: 0, compass: 2 };
    R.hub();
  });
