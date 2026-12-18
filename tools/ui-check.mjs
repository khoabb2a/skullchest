// Kiểm tra giao diện và sự kiện M1–M3 trên bản build: đảo nhà (6 công trình mở trang Xưởng tàu, Kho báu, Lò rèn,
// Quán rượu, Chợ; hải đồ → bản đồ chương), mua tàu, xây công trình, thẻ lên cấp,
// tàu buôn lưu động, cá voi, kho báu, Đô đốc Sắt, Kraken hai giai đoạn, kiểu đạn mới, báo cáo cuối chuyến.
// Chụp ảnh vào .tmp/ui/ và báo lỗi console. Chạy: npm run ui-check
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const PORT = 4181;
const OUT = ".tmp/ui";
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort", "--bypass-lock"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 2500));

const browser = await chromium.launch({
  args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
  executablePath: process.env.CHROME_PATH || undefined,
});
let failed = false;
const check = (ok, msg) => {
  console.log(`${ok ? "  OK " : "  LỖI"} ${msg}`);
  if (!ok) failed = true;
};

async function run(name, width, height, touch) {
  console.log(`\n${name} ${width}×${height}`);
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch });
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${PORT}/`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(2000);
  const shot = async (n, keepCards = false) => {
    if (!keepCards) await page.evaluate(() => { for (let i = 0; i < 6 && window.__rdl.state.choice && window.__rdl.mode === "play"; i++) window.__rdl.pick(0); });
    await page.waitForTimeout(keepCards ? 0 : 450);
    await page.screenshot({ path: `${OUT}/${name}-${n}.png` });
  };
  const ev = (f, a) => page.evaluate(f, a);
  const wait = (ms) => page.waitForTimeout(ms);

  // ---- Hang ổ ----
  await page.click("#hubB");
  await wait(600);
  check(await ev(() => window.__rdl.mode === "starter" && !document.getElementById("starterO").hidden), "lần đầu: hiện màn chọn tàu");
  await shot("starter");
  await page.click('.item.pick[data-id="sloop"] button');
  await wait(600);
  check(await ev(() => window.__rdl.mode === "hub" && window.__rdl.profile.ship === "sloop"), "chọn Xuồng Tia Chớp, vào Hang ổ");
  check(await page.locator("#hubQuest").isVisible() && (await page.locator("#hubQuest").innerText()).includes("Xuất kích màn 1-1"), "nhật ký thuyền trưởng: nhiệm vụ đầu tiên");
  check((await page.locator("#homeBlds .bld").count()) === 6, "đảo nhà có 6 công trình");
  await shot("home");
  const bld = async (id) => {
    if (await page.locator("#hubO").isVisible()) await page.click("#hubHomeB");
    await page.click(`#homeBlds .bld[data-b="${id}"]`);
    await wait(250);
  };
  await bld("shipyard");
  check(await page.locator("#hubO").isVisible(), "chạm Xưởng tàu: mở trang Xưởng tàu");
  await shot("hub-ships");
  // mở tính năng theo cấp: cấp 1 thì Quán rượu, Lò rèn khóa (cả lệnh lẫn giao diện)
  await bld("tavern");
  check((await page.locator("#hubBody .lockP").count()) === 1 && (await ev(() => document.querySelector('#homeBlds .bld[data-b="tavern"]').classList.contains("lock"))), "Quán rượu khóa ở cấp 1");
  await shot("hub-crew-locked");
  check(await ev(() => !window.__rdl.cmd({ t: "hire", officer: "gunner" }).ok && !window.__rdl.cmd({ t: "learnBlueprint", weapon: "mortar" }).ok), "lệnh thuê sĩ quan, học bản vẽ bị chặn khi chưa đủ cấp");
  await page.click("#hubHomeB");
  await page.click('.homeSide button[data-nav="trial"]');
  await wait(200);
  await shot("hub-trial");
  await bld("shipyard");
  await ev(() => window.__rdl.grant(20000, 300, 300, 10, 12));
  await ev(() => { window.__rdl.profile.captain.level = 7; });
  for (const tab of ["forge", "build"]) {
    await page.click(`#hubTabs button[data-tab="${tab}"]`);
    await wait(250);
    await shot(`hub-${tab}`);
  }
  await bld("tavern");
  check((await page.locator("#hubBody .lockP").count()) === 0, "cấp 7: Quán rượu mở");
  await shot("hub-tavern");
  await bld("shipyard");
  // xây công trình, thuê sĩ quan, học bản vẽ, đóng tàu
  await page.click('#hubTabs button[data-tab="build"]');
  for (const id of ["harbor", "lighthouse", "forge", "shipyard", "tavern"]) {
    const b = page.locator(`#hubBody button[data-act="build"][data-id="${id}"]`);
    if (await b.count()) await b.click();
    await wait(120);
  }
  const lv = await ev(() => window.__rdl.profile.buildings);
  check(lv.harbor >= 1 && lv.lighthouse >= 1 && lv.forge >= 2 && lv.shipyard >= 2, `xây công trình: ${JSON.stringify(lv)}`);
  await bld("tavern");
  await page.locator('#hubBody button[data-act="hire"][data-id="gunner"]').click();
  await wait(150);
  check(await ev(() => window.__rdl.profile.crew.includes("gunner")), "thuê Pháo thủ, tự lên tàu");
  await bld("forge");
  await page.locator('#hubBody button[data-act="learn"][data-id="mortar"]').click();
  await wait(150);
  check(await ev(() => window.__rdl.profile.blueprints.includes("mortar")), "học bản vẽ Súng cối");
  await page.click('#hubTabs button[data-tab="ships"]');
  await page.locator('#hubBody button[data-act="buyShip"][data-id="brig"]').click();
  await wait(700);
  check(await ev(() => window.__rdl.profile.ship === "brig" && window.__rdl.state.player.cls.id === "brig"), "đóng Tàu Lướt, tàu ở bến đổi theo");
  for (let i = 0; i < 3; i++) {
    await page.locator('#hubBody button[data-act="level"][data-id="brig"]').click();
    await wait(400);
  }
  check(await ev(() => window.__rdl.profile.ships.brig?.level === 4), "nâng Tàu Lướt lên cấp 4 (mở ô boong)");
  await page.click('#hubTabs button[data-tab="forge"]');
  await page.selectOption('#hubBody select[data-id="deck"]', "mortar");
  await wait(200);
  check(await ev(() => window.__rdl.profile.equip.brig?.deck === "mortar"), "lắp sẵn Súng cối ở boong");
  await shot("hub-after");
  const saved = await ev(() => JSON.parse(localStorage.getItem("rdl:profile") || "{}").ship);
  check(saved === "brig", "hồ sơ đã lưu vào máy");

  // ---- ra khơi ----
  await bld("lighthouse");
  check(await ev(() => window.__rdl.mode === "world") && (await page.locator("#worldO").isVisible()), "chạm Hải đăng: mở hải đồ thế giới");
  check((await page.locator("#worldMarks .rmark").count()) === 6 && (await page.locator("#worldMarks .rmark.locked").count()) === 5, "hải đồ: 6 vùng, 5 vùng sắp mở");
  await shot("world");
  await page.click("#worldGoB");
  await wait(400);
  check(await ev(() => window.__rdl.mode === "map") && (await page.locator("#mapPath .node").count()) === 10, "vào vùng 1: bản đồ chương 1, 10 nút màn");
  await shot("map");
  await page.click('#mapChaps button[data-ch="2"]');
  await wait(200);
  check(await page.locator("#mapLock").isVisible(), "chương 2: tranh bản đồ, nhãn sắp mở");
  await shot("map-ch2");
  // các sự kiện lớn (cá voi, tàu buôn lưu động, kho báu, Kraken) kiểm trên chuyến biển mở
  await ev(() => window.__rdl.start(false));
  await wait(500);
  check(await ev(() => window.__rdl.mode === "play" && window.__rdl.state.player.cls.id === "brig"), "ra khơi bằng Tàu Lướt");
  check(await ev(() => window.__rdl.state.player.weapons.some((w) => w.weaponId === "mortar" && w.level === 2)), "Súng cối lắp sẵn, cấp 2 (Lò rèn cấp 2)");
  check(await ev(() => !!window.__rdl.state.happen.kraken), "Kraken mở (thuyền trưởng cấp 2)");
  await page.keyboard.down("s");
  await wait(2200);
  await page.keyboard.up("s");

  // thẻ lên cấp
  await ev(() => window.__rdl.levelUp());
  await wait(400);
  check(await page.locator("#choiceO").isVisible(), "bảng chọn thẻ hiện");
  const nCards = await page.locator("#choiceRow .cardC").count();
  check(nCards === 3, `có ${nCards} thẻ`);
  await shot("cards", true);
  const t0 = await ev(() => window.__rdl.state.t);
  await wait(1000);
  const t1 = await ev(() => window.__rdl.state.t);
  check(t1 - t0 < 0.45 && t1 - t0 > 0.1, `thời gian chậm lại khi chọn thẻ (${(t1 - t0).toFixed(2)} giây trong 1 giây)`);
  if (touch) await page.locator("#choiceRow .cardC").first().tap();
  else await page.keyboard.press("1");
  await wait(300);
  check(await ev(() => !window.__rdl.state.choice && Object.keys(window.__rdl.state.cardsTaken).length + window.__rdl.state.player.weapons.filter((w) => w.level > 2).length >= 0), "chọn thẻ xong, bảng đóng");
  check(await page.locator("#choiceO").isHidden(), "bảng chọn thẻ ẩn");

  // kiểu đạn: lắp mìn ở đuôi, lửa ở mũi; đặt tàu hải quân cạnh mạn
  await ev(() => {
    const st = window.__rdl.state;
    const p = st.player;
    for (const w of p.weapons) {
      if (w.hardpointId === "stern") w.weaponId = "sea_mine";
      if (w.hardpointId === "bow") w.weaponId = "spirit_flame";
    }
    const n = st.ships.find((s) => s.faction === "navy") ?? null;
    st.ships = st.ships.filter((s) => s.faction !== "merchant");
    if (n) {
      n.x = p.x - Math.cos(p.a) * 7;
      n.z = p.z + Math.sin(p.a) * 7;
    }
  });
  await ev(() => {
    const st = window.__rdl.state;
    const p = st.player;
    st.t = Math.max(st.t, 100);
    st.wanted = 3;
    st.lastCrime = st.t;
  });
  await wait(2500);
  check(await ev(() => window.__rdl.state.ships.some((s) => s.cls.id === "navy_admiral")), "Đô đốc Sắt xuất hiện khi truy nã 3 sao");
  await ev(() => {
    const st = window.__rdl.state;
    const p = st.player;
    const a = st.ships.find((s) => s.cls.id === "navy_admiral");
    if (a) {
      a.x = p.x + Math.cos(p.a) * 7;
      a.z = p.z - Math.sin(p.a) * 7;
    }
  });
  await wait(1800);
  check(await page.locator("#boss").isVisible(), "thanh máu Đô đốc Sắt");
  check(await page.locator("#wanted .ic").count() === 3, "3 sao truy nã trên HUD");
  await shot("admiral");

  // cá voi
  await ev(() => {
    const st = window.__rdl.state;
    st.ships = st.ships.filter((s) => s === st.player);
    st.wanted = 0;
    st.lastNavySpawn = 1e9;
    st.happen.whale = { at: st.t + 0.1, phase: "wait", t: 0, x: 0, z: 0, r: 0, passed: false };
  });
  await wait(2000);
  await shot("whale-warn");
  await wait(2000);
  await shot("whale-wave");
  check(await ev(() => ["wave", "done"].includes(window.__rdl.state.happen.whale.phase)), "sóng cá voi lan ra");

  // tàu buôn lưu động
  await ev(() => {
    const st = window.__rdl.state;
    st.stats.gold = 600;
    st.happen.trader = { at: st.t + 0.05, shipId: null, until: 0, offers: [], robbed: false, docked: false, left: false };
  });
  await wait(500);
  await ev(() => {
    const st = window.__rdl.state;
    const tr = st.ships.find((s) => s.faction === "trader");
    const p = st.player;
    if (tr) {
      p.x = tr.x + 2.6;
      p.z = tr.z + 1.2;
      p.v = 0;
    }
  });
  await wait(800);
  check(await ev(() => window.__rdl.mode === "trade"), "cập mạn mở bảng hàng");
  await shot("trade");
  await page.locator('#tradeRow button[data-i="0"]').click();
  await wait(200);
  check(await ev(() => window.__rdl.state.stats.traded === 1), "mua một món ở tàu buôn");
  await page.click("#leaveB");
  await wait(300);
  check(await ev(() => window.__rdl.mode === "play"), "rời tàu buôn");
  if (await ev(() => !!window.__rdl.state.choice)) {
    await ev(() => window.__rdl.pick(0));
  }

  // kho báu bí mật
  await ev(() => {
    const st = window.__rdl.state;
    const p = st.player;
    st.happen.trader = null;
    st.ships = st.ships.filter((s) => s.faction !== "trader");
    for (let i = 0; i < 2; i++) st.loot.push({ id: st.nextId++, kind: "map", x: p.x, z: p.z, age: 0, grace: 0 });
  });
  await wait(600);
  const tr = await ev(() => window.__rdl.state.happen.treasure);
  check(!!tr, "đủ mảnh bản đồ, kho báu hiện");
  if (tr) {
    await ev((t) => {
      const st = window.__rdl.state;
      const I = st.islands.find((i) => i.id === t.islandId);
      const a = Math.atan2(t.z - I.z, t.x - I.x);
      st.player.x = I.x + Math.cos(a) * (I.r + 2.4);
      st.player.z = I.z + Math.sin(a) * (I.r + 2.4);
      st.player.v = 0;
    }, tr);
    await wait(900);
    await shot("treasure-dig");
    await wait(2200);
    check(await ev(() => window.__rdl.state.stats.treasures === 1), "đào xong kho báu");
  }

  // Kraken
  await ev(() => {
    const st = window.__rdl.state;
    st.cargo = [];
    st.player.hp = st.player.cls.maxHp;
    st.happen.kraken.at = st.t + 0.05;
  });
  await wait(400);
  await ev(() => {
    const st = window.__rdl.state;
    const K = st.happen.kraken;
    st.player.x = K.x + 7.5;
    st.player.z = K.z + 2;
    st.player.v = 0;
  });
  await wait(3000);
  check(await ev(() => window.__rdl.state.happen.kraken.phase === 2), "Kraken thức (giai đoạn 1)");
  // chờ tới lúc có xúc tu đang trồi để chụp
  for (let i = 0; i < 30 && !(await ev(() => window.__rdl.state.happen.kraken.tentacles.some((t) => t.mode === "up") && window.__rdl.state.telegraphs.length > 0)); i++) await wait(150);
  await shot("kraken-1");
  await ev(() => {
    const K = window.__rdl.state.happen.kraken;
    K.kills = 3;
    K.t = 30;
  });
  await wait(3500);
  check(await ev(() => window.__rdl.state.happen.kraken.phase === 3), "Kraken nổi đầu (giai đoạn 2)");
  await shot("kraken-2");
  await ev(() => {
    const st = window.__rdl.state;
    const h = st.ships.find((s) => s.cls.id === "kraken");
    if (h) h.hp = 0;
  });
  await wait(2500);
  check(await ev(() => window.__rdl.state.happen.kraken.phase === 4), "hạ Kraken");

  // tạm dừng có hợp đồng, kết chuyến
  await ev(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  await page.keyboard.press("Escape");
  await wait(300);
  if (await ev(() => window.__rdl.mode === "pause")) {
    await shot("pause");
    await page.click("#resB");
  }
  const goldBefore = await ev(() => window.__rdl.profile.res.gold);
  await ev(() => {
    const st = window.__rdl.state;
    st.stats.gold = 900;
  });
  await ev(() => window.__rdl.end());
  await wait(600);
  check(await ev(() => window.__rdl.mode === "end"), "báo cáo cuối chuyến");
  await shot("end");
  const goldAfter = await ev(() => window.__rdl.profile.res.gold);
  check(goldAfter >= goldBefore + 900, `vàng mang về Hang ổ (${goldBefore} → ${goldAfter})`);
  await page.click("#toHubB");
  await wait(500);
  check(await ev(() => window.__rdl.mode === "hub"), "về Hang ổ");
  await shot("hub-return");

  // ---- hải trình: thắng 1-1, sang 1-2, thua vì hết giờ ----
  await page.click("#mapB");
  await wait(400);
  await page.click("#worldGoB");
  await wait(400);
  await page.click('.node[data-stage="1-1"]');
  await wait(300);
  check(await page.locator("#stageP").isVisible(), "bảng thông tin màn 1-1");
  await shot("stage-panel");
  await page.click("#sailStageB");
  await wait(900);
  check(await ev(() => window.__rdl.mode === "play" && window.__rdl.state.stage?.def.id === "1-1"), "ra khơi màn 1-1");
  check(await page.locator("#obj").isVisible(), "dòng mục tiêu màn trên HUD");
  await shot("stage-play");
  await ev(() => { const S = window.__rdl.state.stage; S.progress = S.def.goal; });
  await wait(3600);
  check(await ev(() => window.__rdl.mode === "end" && !document.getElementById("stageEndO").hidden), "bảng kết quả màn");
  check(await ev(() => (window.__rdl.profile.campaign.stars["1-1"] ?? 0) >= 1), "lưu sao màn 1-1");
  check(await ev(() => window.__rdl.profile.gear.items.length >= 1), "thắng màn rơi trang bị");
  await shot("stage-win");
  await page.click("#seNextB");
  await wait(500);
  check(await ev(() => window.__rdl.mode === "map") && (await page.locator("#stageP").isVisible()), "màn tiếp: bản đồ mở sẵn bảng 1-2");
  await page.click("#sailStageB");
  await wait(700);
  await ev(() => { const st = window.__rdl.state; st.t = st.stage.def.time - 0.2; });
  await wait(3600);
  check(await ev(() => window.__rdl.mode === "end" && window.__rdl.state.stage.result === "lost"), "hết giờ: thua màn");
  check(await ev(() => !(window.__rdl.profile.campaign.stars["1-2"] ?? 0)), "thua không có sao");
  await shot("stage-lose");
  await page.click("#seHomeB");
  await wait(500);
  check(await ev(() => window.__rdl.mode === "hub"), "về đảo sau màn");
  // nhật ký: ra khơi xong thì nhận thưởng, sang nhiệm vụ kế
  const g0 = await ev(() => window.__rdl.profile.res.gold);
  const claim = page.locator('#hubQuest button[data-act="claimQuest"]');
  check((await claim.count()) === 1, "nhiệm vụ Ra khơi xong: hiện nút Nhận thưởng");
  await shot("hub-quest-done");
  if (await claim.count()) await claim.click();
  await wait(200);
  check(await ev((g) => window.__rdl.profile.quest.step >= 1 && window.__rdl.profile.res.gold > g, g0), "nhận thưởng nhiệm vụ, sang nhiệm vụ kế");

  // ---- trang bị: lắp món vừa rơi, cường hóa ô ----
  await bld("vault");
  await wait(250);
  check((await page.locator("#hubBody .gslot").count()) === 6, "6 ô trang bị");
  await page.locator("#hubBody .gtile").first().click();
  await wait(200);
  const eqBtn = page.locator('#hubBody button[data-act="equipGear"]');
  if (await eqBtn.count()) await eqBtn.first().click();
  await wait(200);
  check(await ev(() => Object.keys(window.__rdl.profile.gear.equipped).length >= 1), "lắp một món trang bị");
  const before = await ev(() => JSON.stringify(window.__rdl.profile.gear.slotLv));
  const enh = page.locator('#hubBody button[data-act="enhance"]:not([disabled])');
  if (await enh.count()) await enh.first().click();
  await wait(200);
  check(await ev((b) => JSON.stringify(window.__rdl.profile.gear.slotLv) !== b, before), "cường hóa một ô");
  await shot("hub-gear");

  // ---- nút Ra khơi: vào thẳng màn kế tiếp, HUD có dòng nhiệm vụ và nhãn chỉ đường ----
  await page.click("#hubHomeB");
  await page.click("#sailB");
  await wait(700);
  check(await ev(() => window.__rdl.mode === "play" && window.__rdl.state.stage?.def.id === "1-2"), "nút Ra khơi vào thẳng màn kế tiếp (1-2)");
  check(await page.locator("#questL").isVisible(), "dòng nhiệm vụ trên HUD");
  check((await page.locator("#tags .tag.quest").count()) === 1, "nhãn chỉ mục tiêu nhiệm vụ");
  await shot("stage-quest");
  await ev(() => document.getElementById("pauseB").click());
  await wait(200);
  await page.click("#quitB");
  await wait(500);
  await page.click("#seHomeB");
  await wait(400);

  // ---- nhật ký đầu vào: lái thật vài giây, rút lui, chạy lại khớp ----
  await ev(() => window.__rdl.stage("1-2"));
  await wait(500);
  if (!touch) {
    await page.keyboard.down("w");
    await wait(900);
    await page.keyboard.down("a");
    await wait(500);
    await page.keyboard.up("a");
    await page.keyboard.up("w");
  } else await wait(1200);
  await ev(() => document.getElementById("pauseB").click());
  await wait(200);
  await page.click("#quitB");
  await wait(500);
  const rp = await ev(() => window.__rdl.verifyReplay());
  check(!!rp && rp.ok, `chạy lại nhật ký đầu vào khớp (${rp ? `${rp.steps} bước, ${rp.frames} khung` : "không có"})`);
  await page.click("#seHomeB");
  await wait(400);

  console.log(`  lỗi console: ${errors.length}`);
  for (const e of errors.slice(0, 8)) console.log("    " + e);
  if (errors.length) failed = true;
  await page.close();
}

try {
  await run("desktop", 1280, 720, false);
  await run("mobile", 844, 390, true);
  await run("iphone13mini", 812, 375, true);
} finally {
  await browser.close();
  server.kill();
}
console.log(failed ? "\nui-check: CÓ VẤN ĐỀ" : `\nui-check: OK — ảnh trong ${OUT}/`);
process.exit(failed ? 1 : 0);
