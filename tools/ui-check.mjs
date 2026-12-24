// Kiểm tra giao diện và sự kiện trên bản build: trạm nhà (6 công trình mở trang Xưởng tàu, Kho báu, Lò rèn,
// Quán rượu, Chợ; tinh đồ → bản đồ chương), cửa sổ chi tiết, bấm ra ngoài là đóng, không trang nào phải cuộn, mua tàu, xây công trình, thẻ lên cấp,
// tàu buôn lưu động, cá voi, kho báu, Đô đốc Sắt, Kraken hai giai đoạn, kiểu đạn mới, báo cáo cuối chuyến; hằng ngày,
// nhiệm vụ tuần, thành tựu, trang phục, tiến hóa tàu, chợ trạm, thử thách (vô tận, phó bản, tháp, săn boss, đấu trường), chơi chung.
// Chụp ảnh vào .tmp/ui/ và báo lỗi console. Chạy: npm run ui-check (ONLY=desktop|mobile|iphone13mini, PART=sea|meta|late để chạy một phần)
import { mkdirSync } from "node:fs";
import { booted, isShown, launch, scanFit, serve, tapOutside, thinFrames } from "./ui-kit.mjs";

const PORT = 4181;
/** Cách vẽ để kiểm: nét cao (bản chính, mặc định) hoặc GFX=pixel cho bản nhẹ dự phòng. */
const GFX = process.env.GFX ?? "hd";
const OUT = ".tmp/ui";
mkdirSync(OUT, { recursive: true });
const stop = await serve(PORT), browser = await launch();
const { ONLY, PART } = process.env;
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
  if (GFX === "hd") await thinFrames(page);
  await page.goto(`http://localhost:${PORT}/?gfx=${GFX}&lang=${process.env.UILANG ?? "vi"}`);
  await booted(page);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await booted(page);
  await page.waitForTimeout(2000);
  const shot = async (n, keepCards = false) => {
    if (!keepCards) await page.evaluate(() => { for (let i = 0; i < 6 && window.__rdl.state.choice && window.__rdl.mode === "play"; i++) window.__rdl.pick(0); });
    await page.waitForTimeout(keepCards ? 0 : 450);
    await page.screenshot({ path: `${OUT}/${name}-${n}.png` });
  };
  const ev = (f, a) => page.evaluate(f, a);
  const wait = (ms) => page.waitForTimeout(ms);
  const shown = (id) => isShown(page, id), tapOut = (card) => tapOutside(page, card, touch);
  /** Cửa sổ id đang mở, bấm ra ngoài khung card thì đóng. */
  const outCloses = async (id, card, msg) => {
    const open = await shown(id), tap = await tapOut(card);
    check(open && tap && !(await shown(id)), `bấm ra ngoài: đóng ${msg}`);
  };
  /** Mọi thứ đang hiện nằm gọn trong màn hình: không cuộn, không phần nào bị cắt. */
  const fits = async (msg) => {
    const bad = await scanFit(page);
    check(!bad.length, `vừa một màn hình, không cuộn: ${msg}${bad.length ? ` (${bad.slice(0, 3).join("; ")})` : ""}`);
  };
  const rail = async (id) => { await page.click(`#hubRail button[data-id="${id}"]`); await wait(200); };
  /** Mở cửa sổ chi tiết "loại:id" bằng chính ô trên trang. */
  const pop = async (key) => { await page.locator(`#hubBody [data-act="pop"][data-id="${key}"]`).first().click(); await wait(200); };
  const popAct = (a, more = "") => page.locator(`#popC button[data-act="${a}"]${more}`);
  /** Chờ màn nhảy không gian xong và trận đã chạy. */
  const inBattle = async () => { await page.waitForFunction(() => window.__rdl.mode === "play" && document.getElementById("warpO").hidden, null, { timeout: 20000 }); await wait(300); };

  if (!PART || PART === "sea") await sea();
  if (!PART || PART === "meta") await meta();
  if (!PART || PART === "late") await late();

  async function sea() {
  // ---- Hang ổ ----
  await page.click("#hubB");
  await wait(600);
  check(await ev(() => window.__rdl.mode === "starter" && !document.getElementById("starterO").hidden), "lần đầu: hiện màn chọn tàu");
  await shot("starter");
  await fits("chọn tàu đầu");
  await page.click("#starterBox .skB.k-ult");
  await wait(200);
  await outCloses("popO", "#popC", "cửa sổ tuyệt kỹ ở màn chọn tàu");
  check(await shown("starterO"), "màn chọn tàu vẫn mở sau khi đóng cửa sổ con");
  await outCloses("starterO", "#starterO .card", "màn chọn tàu, về màn đầu");
  check(await ev(() => window.__rdl.mode === "title"), "về lại màn đầu");
  await page.click("#hubB");
  await wait(500);
  await page.click('#starterBox .picks button[data-id="sloop"]');
  await page.click('#starterBox button[data-act="pick"]');
  await wait(600);
  // người mới: chọn tàu xong vào thẳng màn 1-1, có dẫn tay
  await inBattle();
  const guide = () => ev(() => { const p = document.getElementById("coach"), h = document.getElementById("hand"); return { hint: p.hidden ? "" : p.className, hand: !h.hidden, path: window.__rdl.view.guide?.length ?? 0 }; });
  await page.waitForFunction(() => !document.getElementById("coach").hidden, null, { timeout: 15000 }).catch(() => {});
  check(await ev(() => window.__rdl.state.stage?.def.id === "1-1" && window.__rdl.profile.ship === "sloop"), "chọn Xuồng Tia Chớp: vào thẳng màn 1-1");
  const g1 = await guide();
  check(g1.hint === "h-steer" && g1.path > 1 && (!touch || g1.hand), `dẫn tay: cách lái, vệt sáng tới trạm có rương (${JSON.stringify(g1)})`);
  await shot("coach-steer");
  await ev(async () => { const R = window.__rdl, v = R.view.guide; for (let i = 0; i < 100; i++) { const p = R.state.player, q = R.view.guide?.find((c) => Math.hypot(c.x - p.x, c.z - p.z) > 3) ?? v.at(-1), d = Math.hypot(q.x - p.x, q.z - p.z) || 1; R.drive({ move: { x: (q.x - p.x) / d, z: (q.z - p.z) / d } }); if (i % 6 === 5) await new Promise((r) => requestAnimationFrame(r)); } });
  await wait(900);
  const g2 = await guide();
  check(g2.hint === "h-fetch" || g2.hint === "h-dock", `lái được rồi thì nhắc việc kế tiếp: lấy rương (${g2.hint})`);
  await page.click("#pauseB");
  await wait(250);
  check(!(await guide()).hand, "tạm dừng: cất bàn tay");
  await page.click("#quitB");
  await page.waitForFunction(() => window.__rdl.mode === "end", null, { timeout: 15000 });
  await wait(400);
  await page.click("#seHomeB");
  await wait(600);
  check(await ev(() => window.__rdl.mode === "hub"), "rút lui: về trạm nhà");
  /** Chờ bàn tay chỉ đúng vào một nút (ngừng tay vài giây mới hiện). */
  const handOn = (sel) => page.waitForFunction((sel) => {
    const h = document.getElementById("hand"), q = document.querySelector(sel)?.getBoundingClientRect(), m = /translate\(([\d.-]+)px, ([\d.-]+)px/.exec(h.style.transform);
    return !h.hidden && q && m && +m[1] > q.left && +m[1] < q.right && +m[2] > q.top && +m[2] < q.bottom;
  }, sel, { timeout: 20000 }).then(() => true, () => false);
  check(await page.locator("#hubQuest").isVisible() && (await page.locator("#hubQuest").innerText()).includes("Xuất kích 1-1"), "nhật ký thuyền trưởng: nhiệm vụ đầu tiên");
  check(await handOn('#hubQuest [data-act="claimQuest"]'), "nhiệm vụ Xuất kích xong: bàn tay chỉ nút Nhận thưởng");
  await shot("hub-quest-done");
  const g0 = await ev(() => window.__rdl.profile.res.gold);
  await page.click('#hubQuest [data-act="claimQuest"]');
  await wait(200);
  check(await ev((g) => window.__rdl.profile.quest.step === 1 && window.__rdl.profile.res.gold > g, g0), "nhận thưởng nhiệm vụ, sang nhiệm vụ kế");
  check(await handOn("#sailB"), "nhiệm vụ kế ở trong trận: bàn tay chỉ nút Xuất kích");
  await page.click("#hubQuest .qCard");
  await wait(200);
  await shot("quest-pop");
  await outCloses("popO", "#popC", "chi tiết nhiệm vụ");
  check((await page.locator("#homeBlds .bld").count()) === 6, "đảo nhà có 6 công trình");
  await shot("home");
  const bld = async (id) => {
    if (await page.locator("#hubO").isVisible()) await page.click("#hubHomeB");
    await page.click(`#homeBlds .bld[data-b="${id}"]`);
    await wait(250);
  };
  await bld("shipyard");
  check(await page.locator("#hubO").isVisible(), "chạm Xưởng tàu: mở trang Xưởng tàu");
  await fits("Xưởng tàu");
  await shot("hub-ships");
  await page.click("#hubBody .heroName");
  await wait(200);
  await shot("ship-pop");
  await outCloses("popO", "#popC", "chi tiết tàu");
  check(await shown("hubO"), "trang Xưởng tàu vẫn mở sau khi đóng cửa sổ con");
  await outCloses("hubO", "#hubO .card", "trang Xưởng tàu, về trạm");
  check(await ev(() => window.__rdl.mode === "hub"), "đang ở trạm");
  await page.click("#setB");
  await wait(150);
  await shot("settings");
  check(await ev(() => document.getElementById("hand").hidden), "mở cài đặt: bàn tay không chỉ xuyên qua cửa sổ");
  await outCloses("setP", "#setP .card", "cài đặt");
  // đo máy: bấm dừng giữa chừng, rồi đo trọn một lượt
  const bench = async () => { await page.click("#setB"); await wait(150); await page.click("#benchB"); await page.waitForFunction(() => window.__rdl.mode === "play", null, { timeout: 15000 }); await wait(700); };
  await bench();
  check(await shown("benchRun"), "Đo máy: đang chạy trận đo");
  await page.click("#benchStopB");
  await wait(300);
  check((await ev(() => window.__rdl.mode)) === "hub" && !(await shown("benchO")) && !(await shown("benchRun")), "dừng đo giữa chừng: về trạm");
  await bench();
  await page.waitForFunction(() => !document.getElementById("benchO").hidden, null, { timeout: 120000 });
  await wait(300);
  check(await ev(() => /^RDL .*\nTB [\d.]+ .*\n.*1-1 sloop1 .* L /.test(document.getElementById("benchT").value) && +document.querySelector(".bnTop b").textContent > 0), "đo xong: có số khung/giây, kèm nhật ký trận vừa chơi");
  await fits("kết quả đo máy");
  await shot("bench");
  await outCloses("benchO", "#benchO .card", "kết quả đo máy");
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
    await rail(tab);
    await fits(tab === "forge" ? "Vũ khí" : "Công trình");
    await shot(`hub-${tab}`);
  }
  await bld("tavern");
  check((await page.locator("#hubBody .lockP").count()) === 0, "cấp 7: Quán rượu mở");
  await fits("Quán rượu");
  await shot("hub-tavern");
  await bld("shipyard");
  // xây công trình, thuê sĩ quan, học bản vẽ, đóng tàu
  await rail("build");
  for (const id of ["harbor", "lighthouse", "forge", "shipyard", "tavern"]) {
    await pop(`build:${id}`);
    const b = popAct("build", ":not([disabled])");
    if (await b.count()) await b.click();
    await wait(120);
    if (id === "harbor") await shot("build-pop");
    await outCloses("popO", "#popC", `công trình ${id}`);
  }
  const lv = await ev(() => window.__rdl.profile.buildings);
  check(lv.harbor >= 1 && lv.lighthouse >= 1 && lv.forge >= 2 && lv.shipyard >= 2, `xây công trình: ${JSON.stringify(lv)}`);
  await bld("tavern");
  await pop("officer:gunner");
  await popAct("hire").click();
  await wait(150);
  check(await ev(() => window.__rdl.profile.crew.includes("gunner")), "thuê Pháo thủ, tự lên tàu");
  check((await popAct("promote", ":disabled").count()) === 1, "chưa đủ kinh nghiệm: chưa thăng cấp được");
  await ev(() => { window.__rdl.profile.crewXp.gunner = 12; window.__rdl.popup("officer:gunner"); });
  await wait(200);
  await popAct("promote").click();
  await wait(150);
  check(await ev(() => window.__rdl.profile.crewLv.gunner === 2 && document.querySelectorAll("#popC .pips i.on").length === 2), "đủ kinh nghiệm và vàng: Lão Sẹo lên cấp 2");
  await shot("officer-pop");
  await tapOut("#popC");
  await bld("forge");
  await pop("weapon:mortar");
  await shot("weapon-pop");
  await popAct("learn").click();
  await wait(150);
  check(await ev(() => window.__rdl.profile.blueprints.includes("mortar")), "học bản vẽ Súng cối");
  await tapOut("#popC");
  await rail("ships");
  await page.click('#hubBody .picks button[data-id="brig"]');
  await page.locator('#hubBody button[data-act="buyShip"][data-id="brig"]').click();
  await wait(700);
  check(await ev(() => window.__rdl.profile.ship === "brig" && window.__rdl.state.player.cls.id === "brig"), "đóng Tàu Lướt, tàu ở bến đổi theo");
  for (let i = 0; i < 3; i++) {
    await page.locator('#hubBody button[data-act="level"][data-id="brig"]').click();
    await wait(400);
  }
  check(await ev(() => window.__rdl.profile.ships.brig?.level === 4), "nâng Tàu Lướt lên cấp 4 (mở ô boong)");
  await pop("slots:brig");
  await page.click('#popC .slotPin[data-id="deck"]');
  await page.click('#popC .wt[value="mortar"]');
  await wait(200);
  await fits("lắp vũ khí");
  await shot("slots");
  check(await ev(() => window.__rdl.profile.equip.brig?.deck === "mortar"), "lắp sẵn Súng cối ở boong");
  await outCloses("popO", "#popC", "lắp vũ khí");
  await shot("hub-after");
  const saved = await ev(() => JSON.parse(localStorage.getItem("rdl:profile") || "{}").ship);
  check(saved === "brig", "hồ sơ đã lưu vào máy");

  // ---- ra khơi ----
  await bld("lighthouse");
  check(await ev(() => window.__rdl.mode === "world") && (await page.locator("#worldO").isVisible()), "chạm Hải đăng: mở hải đồ thế giới");
  check((await page.locator("#worldMarks .rmark").count()) === 6 && (await page.locator("#worldMarks .rmark.locked").count()) === 4, "tinh đồ: 6 vùng, 4 vùng sắp mở");
  await shot("world");
  await page.click("#worldInfoB");
  await wait(150);
  await outCloses("popO", "#popC", "giới thiệu vùng");
  await outCloses("worldCard", "#worldCard", "thẻ vùng trên tinh đồ");
  await page.click('#worldMarks .rmark[data-r="1"]');
  await wait(200);
  await page.click("#worldGoB");
  await wait(400);
  check(await ev(() => window.__rdl.mode === "map") && (await page.locator("#mapPath .node").count()) === 10, "vào vùng 1: bản đồ chương 1, 10 nút màn");
  await shot("map");
  await page.click('#mapChaps button[data-ch="2"]');
  await wait(200);
  check((await page.locator("#mapPath .node.locked").count()) === 10, "chương 2: 10 màn, còn khóa khi chưa hạ boss chương 1");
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
  // chờ theo đồng hồ trận, không theo giờ thật: máy không có GPU chạy chậm hơn giờ thật
  const whale = (...ph) => page.waitForFunction((l) => l.includes(window.__rdl.state.happen.whale.phase), ph, { timeout: 25000 }).then(() => true, () => false);
  await whale("warn", "wave", "done");
  await shot("whale-warn");
  const wave = await whale("wave", "done");
  await shot("whale-wave");
  check(wave, "sóng cá voi lan ra");

  // tàu buôn lưu động
  await ev(() => {
    const st = window.__rdl.state;
    st.stats.gold = 600;
    st.happen.trader = { at: st.t + 0.05, shipId: null, until: 0, offers: [], robbed: false, docked: false, left: false };
    window.__rdl.fast(3, (s) => s.ships.some((q) => q.faction === "trader"));
  });
  await ev(() => {
    const st = window.__rdl.state;
    const tr = st.ships.find((s) => s.faction === "trader");
    const p = st.player;
    if (tr) {
      p.x = tr.x + 2.6;
      p.z = tr.z + 1.2;
      p.v = 0;
    }
    window.__rdl.fast(3);
  });
  await wait(300);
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
    await ev(() => window.__rdl.fast(6, (s) => s.stats.treasures > 0));
    check(await ev(() => window.__rdl.state.stats.treasures === 1), "đào xong kho báu");
  }

  // Kraken
  await ev(() => {
    const st = window.__rdl.state;
    st.cargo = [];
    st.player.hp = st.player.cls.maxHp;
    st.happen.kraken.at = st.t + 0.05;
    window.__rdl.fast(2, (s) => s.happen.kraken.phase === 1);
  });
  await wait(200);
  await ev(() => {
    const st = window.__rdl.state;
    const K = st.happen.kraken;
    st.player.x = K.x + 7.5;
    st.player.z = K.z + 2;
    st.player.v = 0;
  });
  await ev(() => window.__rdl.fast(8, (s) => s.happen.kraken.phase === 2));
  check(await ev(() => window.__rdl.state.happen.kraken.phase === 2), "Kraken thức (giai đoạn 1)");
  // chờ tới lúc có xúc tu đang trồi để chụp
  for (let i = 0; i < 30 && !(await ev(() => window.__rdl.state.happen.kraken.tentacles.some((t) => t.mode === "up") && window.__rdl.state.telegraphs.length > 0)); i++) await wait(150);
  await shot("kraken-1");
  await ev(() => {
    const K = window.__rdl.state.happen.kraken;
    K.kills = 3;
    K.t = 30;
  });
  await ev(() => window.__rdl.fast(8, (s) => s.happen.kraken.phase === 3));
  await wait(400);
  check(await ev(() => window.__rdl.state.happen.kraken.phase === 3), "Kraken nổi đầu (giai đoạn 2)");
  await shot("kraken-2");
  await ev(() => {
    const st = window.__rdl.state;
    const h = st.ships.find((s) => s.cls.id === "kraken");
    if (h) h.hp = 0;
  });
  await ev(() => window.__rdl.fast(6, (s) => s.happen.kraken.phase === 4));
  check(await ev(() => window.__rdl.state.happen.kraken.phase === 4), "hạ Kraken");

  // tạm dừng có hợp đồng, kết chuyến
  await ev(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  await page.keyboard.press("Escape");
  await wait(300);
  if (await ev(() => window.__rdl.mode === "pause")) {
    await shot("pause");
    await wait(300);
    await outCloses("pauseO", "#pauseO .card", "tạm dừng, chơi tiếp");
    check(await ev(() => window.__rdl.mode === "play"), "đóng bảng tạm dừng là chơi tiếp");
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
  await page.click("#stageInfoB");
  await wait(150);
  await fits("chi tiết màn");
  await shot("stage-info");
  await outCloses("popO", "#popC", "chi tiết màn");
  await outCloses("stageP", "#stageP", "thẻ màn trên bản đồ");
  await page.click('.node[data-stage="1-1"]');
  await wait(200);
  await page.click("#sailStageB");
  await wait(250);
  check(await shown("warpO"), "vào trận: màn chờ nhảy không gian");
  await page.screenshot({ path: `${OUT}/${name}-warp.png` });
  await inBattle();
  check(await ev(() => window.__rdl.mode === "play" && window.__rdl.state.stage?.def.id === "1-1"), "ra khơi màn 1-1");
  check(await page.locator("#obj").isVisible(), "dòng mục tiêu màn trên HUD");
  await shot("stage-play");
  await ev(() => { const S = window.__rdl.state.stage; S.progress = S.def.goal; window.__rdl.fast(6); });
  await wait(600);
  check(await ev(() => window.__rdl.mode === "end" && !document.getElementById("stageEndO").hidden), "bảng kết quả màn");
  check(await ev(() => (window.__rdl.profile.campaign.stars["1-1"] ?? 0) >= 1), "lưu sao màn 1-1");
  check(await ev(() => window.__rdl.profile.gear.items.length >= 1), "thắng màn rơi trang bị");
  await fits("bảng kết quả màn");
  await shot("stage-win");
  await page.click("#seNextB");
  await wait(500);
  check(await ev(() => window.__rdl.mode === "map") && (await page.locator("#stageP").isVisible()), "màn tiếp: bản đồ mở sẵn bảng 1-2");
  await page.click("#sailStageB");
  await inBattle();
  await ev(() => { const R = window.__rdl; R.state.t = R.state.stage.def.time - 0.2; R.state.player.hp = R.state.player.cls.maxHp; R.fast(8); });
  await wait(600);
  check(await ev(() => window.__rdl.mode === "end" && window.__rdl.state.stage.result === "lost"), "hết giờ: thua màn");
  check(await ev(() => !(window.__rdl.profile.campaign.stars["1-2"] ?? 0)), "thua không có sao");
  await shot("stage-lose");
  await wait(1000);
  await outCloses("stageEndO", "#stageEndO .card", "bảng kết quả, về trạm");
  await wait(300);
  check(await ev(() => window.__rdl.mode === "hub"), "về trạm sau màn");
  // ---- trang bị: lắp món vừa rơi, cường hóa ô ----
  await bld("vault");
  await wait(250);
  check((await page.locator("#hubBody .gslot").count()) === 6, "6 ô trang bị");
  await fits("Trang bị");
  await page.locator("#hubBody .gtile").first().click();
  await wait(200);
  const nItems = await ev(() => window.__rdl.profile.gear.items.length);
  await popAct("salvageAsk").click();
  await wait(150);
  check((await popAct("salvage").count()) === 1 && (await ev(() => window.__rdl.profile.gear.items.length)) === nItems, "phân rã phải chạm hai lần");
  await shot("item-pop");
  await popAct("equipGear").click();
  await wait(200);
  check(await ev(() => Object.keys(window.__rdl.profile.gear.equipped).length >= 1), "lắp một món trang bị");
  const before = await ev(() => JSON.stringify(window.__rdl.profile.gear.slotLv));
  await pop(`slot:${await ev(() => Object.keys(window.__rdl.profile.gear.equipped)[0])}`);
  await popAct("enhance", ":not([disabled])").click();
  await wait(200);
  check(await ev((b) => JSON.stringify(window.__rdl.profile.gear.slotLv) !== b, before), "cường hóa một ô");
  await fits("ô trang bị");
  await shot("hub-gear");
  await outCloses("popO", "#popC", "ô trang bị");

  // ---- nút Ra khơi: vào thẳng màn kế tiếp, HUD có dòng nhiệm vụ và nhãn chỉ đường ----
  await page.click("#hubHomeB");
  await page.click("#sailB");
  await inBattle();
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

  }

  // ---- chương 5–6: bản đồ, dây sét, mìn đổi phe, móc kéo, boss đôi, vành khiên của Vua Bão ----
  async function late() {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await booted(page);
    await page.waitForTimeout(1500);
    await ev(() => {
      const R = window.__rdl;
      R.choose("brig");
      R.unlock("6-10");
      R.profile.captain.level = 24;
      R.profile.buildings.tavern = 3;
      R.profile.officers = R.profile.crew = ["gunner", "navigator", "marksman"];
      R.map("5-2");
    });
    await wait(700);
    check((await page.locator("#mapPath .node").count()) === 10 && (await page.locator("#mapChaps button:not(.lock)").count()) === 3, "vùng 2: bản đồ chương 5, đủ ba chương");
    await ev(() => (document.getElementById("stageP").hidden = true));
    await fits("bản đồ chương 5");
    await shot("map-ch5");
    await page.click('#mapChaps button[data-ch="6"]');
    await wait(400);
    await fits("bản đồ chương 6");
    await shot("map-ch6");

    /** Vào màn, tàu ta trâu, dời mọi tàu khác ra xa. */
    const enter = async (id) => {
      await ev((id) => {
        const R = window.__rdl;
        R.stage(id);
        const st = R.state, p = st.player;
        p.cls = { ...p.cls, maxHp: 1e7 };
        p.hp = 1e7;
        for (const s of st.ships) if (s !== p) s.x += 200;
      }, id);
      await inBattle();
    };
    const fast = (sec, cond) => ev(([sec, cond]) => { const R = window.__rdl, f = eval(cond); R.fast(sec, f); return !!f(R.state); }, [sec, cond]);

    await enter("5-2");
    await ev(() => { window.__rdl.spawnNear("chainer", -6, -4); window.__rdl.spawnNear("chainer", 6, 3); });
    check(await fast(20, "(s) => s.arcs.some((A) => A.warn <= 0)"), "cặp Xích Điện nối dây sét");
    await shot("play-chain");
    check(await ev(() => { const st = window.__rdl.state, one = st.arcs[0].a; st.ships.find((s) => s.id === one).hp = 0; window.__rdl.fast(0.2); return !st.arcs.some((A) => A.a === one || A.b === one); }), "hạ một chiếc: dây sét đứt");

    await enter("5-1");
    await ev(() => window.__rdl.spawnNear("minelayer", 7, 5));
    const laid = await fast(20, "(s) => s.mines.filter((m) => m.faction === 'navy' && m.age > 1).length >= 2");
    await shot("play-mines");
    check(laid && (await ev(() => { const st = window.__rdl.state; for (const s of st.ships) if (s.cls.id === "minelayer") s.hp = 0; window.__rdl.fast(0.1); return st.mines.length > 0 && st.mines.every((m) => m.faction === "player"); })), "hạ Tàu Rải Mìn: mìn đổi sang phe ta");

    // sĩ quan đi cùng: tài lẻ tự chạy, chân dung hiện, tàu bị chỉ điểm có nhãn
    await enter("5-1");
    await ev(() => window.__rdl.spawnNear("arc_frigate", 6, 5));
    check(await fast(12, "(s) => !!s.mark"), "Mắt Ưng chỉ điểm một tàu địch");
    await page.waitForFunction(() => document.querySelector("#crewP.on .portrait svg"), null, { timeout: 8000 }).catch(() => {});
    check(await ev(() => document.getElementById("crewP").classList.contains("on") && document.querySelector("#crewP b").textContent.length > 3), "chân dung sĩ quan và câu hô hiện trong trận");
    await shot("play-crew");
    // bị móc: Hoa tiêu tự bật Tăng tốc giật đứt; bấm tay thử ở bước sau nên cất Hoa tiêu
    await ev(() => { window.__rdl.profile.crew = ["gunner", "marksman"]; });

    await enter("6-1");
    await ev(() => window.__rdl.spawnNear("hooker", 7, 4));
    check(await fast(25, "(s) => s.tethers.length > 0"), "Tàu Móc Kéo móc trúng tàu ta");
    await shot("play-hook");
    // giữ xích tới lúc bấm nút (máy kiểm chậm)
    await ev(() => { for (const T of window.__rdl.state.tethers) T.t = 60; });
    await page.click('#skills button[data-skill="windSurge"]').catch(() => {});
    await wait(500);
    check(await fast(0.5, "(s) => s.tethers.length === 0"), "bấm Tăng tốc: giật đứt xích");

    await enter("5-10");
    check(await fast(40, "(s) => !!s.boss"), "Song Sinh Sấm Sét xuất hiện");
    await page.waitForFunction(() => +document.getElementById("hud").style.getPropertyValue("--k") > 0.95, null, { timeout: 12000 }).catch(() => {});
    check(await ev(() => { const c = document.getElementById("cine"), b = c.querySelector(".cT b"), r = b.getBoundingClientRect(); return !c.hidden && b.textContent.includes("Song Sinh") && r.left >= 0 && r.right <= innerWidth && r.bottom < innerHeight; }), "boss ra mắt: tên lớn hiện trọn trong màn hình");
    await page.waitForFunction(() => !document.getElementById("hud").classList.contains("cine"), null, { timeout: 30000 }).catch(() => {});
    await wait(500);
    check(await ev(() => document.getElementById("boss").classList.contains("pair") && [...document.querySelectorAll("#boss .meter")].every((m) => m.offsetWidth > 60)), "thanh máu hai nửa cho boss đôi");
    await ev(() => { const st = window.__rdl.state; st.ships.find((s) => s.id === st.boss.id).hp = 0; window.__rdl.fast(0.2); });
    await wait(500);
    check(await ev(() => window.__rdl.state.boss?.down === window.__rdl.state.boss?.id && !!document.querySelector("#boss .meter.back") && [...document.querySelectorAll("#tags .tag")].some((t) => /^\d+$/.test(t.innerText.trim()))), "một chiếc gục: thanh máu và nhãn đếm giây sống lại");
    await shot("play-twins");
    check(await fast(16, "(s) => s.boss.down === -1"), "hết giờ: chiếc gục sống lại");
    await ev(() => { const st = window.__rdl.state; for (const s of st.ships) if (s.cls.ai === "twin") s.hp = 0; window.__rdl.fast(1); });
    check((await ev(() => window.__rdl.state.stage.result)) === "won", "hạ cả đôi: thắng 5-10");

    await enter("6-10");
    check(await fast(40, "(s) => !!s.boss"), "Vua Bão xuất hiện");
    await wait(500);
    check(await ev(() => document.getElementById("boss").classList.contains("king") && document.querySelectorAll("#boss .meter:not([hidden])").length === 1), "thanh máu Vua Bão có vạch giai đoạn");
    await shot("play-king");
    const phases = await ev(() => {
      const R = window.__rdl, st = R.state, K = st.ships.find((s) => s.id === st.boss.id), out = [st.boss.phase];
      for (const f of [0.6, 0.3]) {
        K.hp = K.cls.maxHp * f;
        R.fast(0.1);
        out.push(st.boss.phase);
      }
      return out.join();
    });
    check(phases === "0,1,2", `Vua Bão đổi ba giai đoạn (${phases})`);
    await shot("play-king3");
    await ev(() => { const st = window.__rdl.state; st.ships.find((s) => s.id === st.boss.id).hp = 0; window.__rdl.fast(1); });
    check((await ev(() => window.__rdl.state.stage.result)) === "won", "hạ Vua Bão: thắng 6-10");
    await ev(() => window.__rdl.fast(6));
    await page.waitForFunction(() => !document.getElementById("stageEndO").hidden, null, { timeout: 20000 });
    check(!(await page.locator("#seNextB").isVisible()) || !(await page.locator("#seNextB").innerText()).includes("6-11"), "màn cuối: bảng kết quả không dẫn tới màn không có");
    await fits("bảng kết quả 6-10");
    await shot("end-6-10");
  }

  // ---- hằng ngày, tuần, chợ, thử thách, tiến hóa, trang phục, chơi chung (hồ sơ dựng sẵn ở chương 4) ----
  async function meta() {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await booted(page);
    await page.waitForTimeout(1500);
    await ev(() => {
      const R = window.__rdl;
      R.choose("brig");
      R.unlock("4-1");
      R.hub();
      R.grant(20000, 900, 900, 30, 30);
      const P = R.profile;
      P.captain.level = 22;
      P.res.rubies = 80;
      P.ships.brig.level = 4;
      P.buildings.shipyard = 3;
      R.hub();
    });
    await wait(500);
    const inView = (sel) => page.locator(sel).evaluateAll((els) => els.every((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }));
    check((await inView(".homeSide button")) && (await inView(".homeFoot button")), "nút bên phải và đáy trạm nằm trọn màn hình");
    await shot("home-late");
    const home = async () => { if (await page.locator("#hubO").isVisible()) { await page.click("#hubHomeB"); await wait(150); } };
    const nav = async (id) => { await home(); await page.click(`.homeSide button[data-nav="${id}"]`); await wait(250); };
    const act = (a, id) => page.locator(`#hubBody button[data-act="${a}"]${id === undefined ? "" : `[data-id="${id}"]`}`);
    await page.click("#coopSideB");
    await wait(200);
    await outCloses("coopO", "#coopO .card", "phòng Chơi chung");
    const P = (f, a) => ev(f, a);

    // hằng ngày: quà đăng nhập, bốn nhiệm vụ tuần, rương điểm
    await nav("daily");
    const gold0 = await P(() => window.__rdl.profile.res.gold);
    await act("claimLogin").click();
    await wait(150);
    check(await P((g) => window.__rdl.profile.res.gold > g, gold0), "nhận quà đăng nhập");
    check((await page.locator("#hubBody .dRow").nth(2).locator(".qT").count()) === 4, "bốn nhiệm vụ tuần");
    await fits("Hằng ngày");
    await page.locator("#hubBody .qT:not(.can)").first().click();
    await wait(200);
    await shot("daily-pop");
    await outCloses("popO", "#popC", "chi tiết nhiệm vụ ngày");
    await ev(() => { const M = window.__rdl.profile.meta; M.weekly.quests[0].prog = 9999; M.weekly.points = 60; M.day.points = 30; window.__rdl.hub(); });
    await nav("daily");
    await act("claimWeekly", 0).click();
    await wait(150);
    check(await P(() => window.__rdl.profile.meta.weekly.quests[0].claimed && window.__rdl.profile.meta.weekly.points === 85), "nhận thưởng nhiệm vụ tuần, cộng 25 điểm");
    await act("claimDayChest").click();
    await wait(150);
    await act("claimWeekChest", 0).click();
    await wait(150);
    check(await P(() => window.__rdl.profile.meta.day.chest && window.__rdl.profile.meta.weekly.chests.includes(0)), "mở rương ngày và rương tuần 60 điểm");
    await shot("daily");
    await nav("ach");
    check((await page.locator("#hubBody .aT").count()) === 44, "trang thành tựu: 44 huy hiệu trên một màn");
    await fits("Thành tựu");
    await page.locator("#hubBody .aT:not(.can)").last().click();
    await wait(200);
    await shot("ach-pop");
    await outCloses("popO", "#popC", "chi tiết thành tựu");
    await shot("ach");

    // chợ: quà miễn phí, làm mới bằng Hồng Ngọc, mua một món
    await home();
    await page.click('#homeBlds .bld[data-b="market"]');
    await wait(250);
    check((await page.locator("#hubBody .offT").count()) === 6, "chợ có 6 món");
    await fits("Chợ trạm");
    await page.locator("#hubBody .offT .offPic").first().click();
    await wait(200);
    await shot("offer-pop");
    await outCloses("popO", "#popC", "chi tiết món hàng");
    await page.locator('#hubBody .offT.can button[data-act="marketBuy"]').click();
    await wait(150);
    check(await P(() => window.__rdl.profile.meta.market.stock.find((o) => o.id === "gift").sold), "nhận quà miễn phí ở chợ");
    const rub = await P(() => window.__rdl.profile.res.rubies);
    await act("marketRefresh").click();
    await wait(150);
    check(await P((r) => window.__rdl.profile.res.rubies === r - 10 && window.__rdl.profile.meta.market.rolls === 1, rub), "làm mới chợ tốn 10 Hồng Ngọc");
    await page.locator('#hubBody .offT button[data-act="marketBuy"]:not([disabled]):not(.pri)').first().click();
    await wait(150);
    check(await P(() => window.__rdl.profile.meta.market.stock.filter((o) => o.sold && o.id !== "gift").length === 1), "mua một món ở chợ");
    await shot("market");

    // trang phục và tiến hóa
    await home();
    await page.click('#homeBlds .bld[data-b="shipyard"]');
    await wait(250);
    await pop("evolve:brig");
    check((await page.locator("#popC .evoC").count()) === 2, "tàu cấp 4: hiện hai hướng tiến hóa");
    await fits("chọn hướng tiến hóa");
    await shot("evolve");
    await popAct("evolve").click();
    await wait(400);
    check(await P(() => window.__rdl.profile.ships.brig.branch === "a" && window.__rdl.profile.ships.brig.level === 5), "tiến hóa hướng A, lên cấp 5");
    await act("level", "brig").click();
    await wait(200);
    check(await P(() => window.__rdl.profile.ships.brig.level === 6), "nâng tàu tiến hóa lên cấp 6");
    await pop("skins:");
    await fits("trang phục");
    let bought = "";
    for (let i = 0; i < 8 && !bought; i++) {
      await page.locator("#popC .skinT").nth(i).click();
      await wait(120);
      const b = popAct("buySkin", ":not([disabled])");
      if (await b.count()) {
        bought = await b.getAttribute("data-id");
        await b.click();
        await wait(200);
      }
    }
    check(!!bought && (await P((k) => window.__rdl.profile.meta.skins.on === k, bought)), `mua và mặc trang phục ${bought}`);
    await shot("skins");
    await outCloses("popO", "#popC", "trang phục");
    await pop("drones:");
    await popAct("drones").click();
    await wait(200);
    check(await P(() => window.__rdl.profile.drones === 1), "mua drone hộ tống");
    await shot("drones");
    await outCloses("popO", "#popC", "drone hộ tống");

    // thử thách: mở đủ năm tab, chơi mỗi loại một trận bằng nút thật
    const tab = async (id) => { await nav("trial"); await rail(id); };
    const god = () => ev(() => { const st = window.__rdl.state; st.player.cls = { ...st.player.cls, maxHp: 1e7 }; st.player.hp = 1e7; st.player.invuln = 999; });
    const win = () => ev(() => { const R = window.__rdl; for (let k = 0; k < 80 && !R.state.stage.result; k++) { const st = R.state; for (const s of st.ships) if (s !== st.player && s.faction !== "merchant" && s.cls.id !== "gold_convoy" && !s.hidden) { s.shield = 0; s.hp = Math.min(s.hp, 1); s.hp = 0; } if (st.choice) R.pick(0); R.fast(2, (q) => q.stage.result); } return R.state.stage.result; });
    const endCard = async (msg) => { await ev(() => window.__rdl.fast(5)); await wait(500); check(await page.locator("#stageEndO").isVisible(), msg); };
    let maxDraw = 0;
    const draw = async () => { maxDraw = Math.max(maxDraw, await ev(() => window.__rdl.drawCalls)); };
    await tab("endless");
    check((await act("playEndless").count()) === 1 && (await page.locator("#lbBox").count()) === 1, "tab Vô tận: nút chơi, bảng xếp hạng");
    await fits("Vô tận");
    await pop("name:");
    await page.fill("#lbName", "Khoa Thử");
    await popAct("setName").click();
    await wait(200);
    check(await P(() => window.__rdl.profile.meta.name === "Khoa Thử" && document.getElementById("popO").hidden), "đổi tên trên bảng xếp hạng");
    await shot("trial-endless");
    await tab("dungeon");
    check((await act("playTrial").count()) === 2, "hai phó bản ngày");
    await fits("Phó bản ngày");
    await shot("trial-dungeon");
    await act("playTrial").first().click();
    await inBattle();
    check(await ev(() => window.__rdl.state.stage?.def.kind === "goldrush"), "vào phó bản Đột kích đoàn tàu vàng");
    await god();
    await ev(() => { const R = window.__rdl; for (let k = 0; k < 40 && R.state.stage.score < 400; k++) { const st = R.state, g = st.ships.find((s) => s.cls.id === "gold_convoy"); if (st.choice) R.pick(0); st.player.x = g.x - Math.cos(g.a) * 4.5; st.player.z = g.z + Math.sin(g.a) * 4.5; st.player.a = g.a; R.fast(0.5); } });
    await wait(400);
    await draw();
    await shot("play-goldrush");
    await ev(() => window.__rdl.fast(60, (s) => s.stage.result));
    await endCard("hết giờ: bảng kết quả phó bản");
    check(await P(() => window.__rdl.profile.meta.trials.runs.gold === 1), "trừ một lượt phó bản vàng");
    await shot("end-dungeon");
    await page.click("#seTrialB");
    await wait(400);
    check(await ev(() => window.__rdl.mode === "hub" && !!document.querySelector('#hubRail button.on[data-id="dungeon"]')), "Về Thử thách: đúng tab Phó bản");
    // hết lượt: xem quảng cáo mẫu để thêm một lượt
    await ev(() => { window.__rdl.profile.meta.trials.runs.gold = 2; window.__rdl.hub(); });
    await tab("dungeon");
    await act("extraRun", "gold").click();
    await wait(300);
    check((await page.locator("#adO").isVisible()) && (await inView("#adO .row button")), "hiện quảng cáo mẫu, nút nằm trong màn hình");
    await shot("ad");
    await tapOut("#adO .adBox");
    check((await shown("adO")) && (await shown("hubO")), "bấm ra ngoài khi đang xem quảng cáo: không mất gì");
    await page.locator("#adOkB:not([disabled])").click({ timeout: 15000 });
    await wait(300);
    check(await P(() => window.__rdl.profile.meta.trials.extra.gold === 1) && (await page.locator("#hubBody .cardT").first().locator(".pips.runs i.on").count()) === 1, "xem xong được thêm một lượt phó bản");
    await tab("tower");
    await fits("Tháp Vực Thẳm");
    await shot("trial-tower");
    await act("playTrial", "tw-1").click();
    await inBattle();
    await god();
    check((await win()) === "won", "thắng tầng 1 của tháp");
    await endCard("bảng kết quả tháp");
    check(await P(() => window.__rdl.profile.meta.trials.tower === 1) && (await page.locator("#seNextB").innerText()).includes("Tầng 2"), "lên tầng 2");
    await page.click("#seNextB");
    await inBattle();
    check(await ev(() => window.__rdl.state.stage?.def.id === "tw-2" && window.__rdl.mode === "play"), "nút Lên tầng 2 vào thẳng trận");
    await ev(() => window.__rdl.hub());
    await wait(300);
    await tab("bosshunt");
    check((await act("playTrial").count()) === 9 && (await page.locator("#hubBody .hunt.off").count()) === 3, "ba boss đã hạ mở ba độ khó, boss chương 4–6 còn khóa");
    await fits("Săn boss");
    await shot("trial-hunt");
    const items = await P(() => window.__rdl.profile.gear.items.length);
    await act("playTrial", "bh-mothership-0").click();
    await inBattle();
    await god();
    await ev(() => window.__rdl.fast(30, (s) => s.ships.some((q) => q.cls.carrier)));
    await wait(400);
    await draw();
    await shot("play-hunt");
    check((await win()) === "won", "hạ Mẫu hạm ở Săn boss");
    await endCard("bảng kết quả săn boss");
    check(await P((n) => window.__rdl.profile.gear.items.length === n + 1 && window.__rdl.profile.gear.items.at(-1).set === "iron", items), "rơi trang bị bộ Đô Đốc Sắt");
    await shot("end-hunt");
    await ev(() => window.__rdl.hub());
    await wait(300);
    await tab("arena");
    check((await act("playTrial").count()) >= 1, "đấu trường có đối thủ");
    await fits("Đấu trường");
    await shot("trial-arena");
    await act("playTrial").first().click();
    await inBattle();
    await god();
    await ev(() => { const s = window.__rdl.state.ships.find((x) => x.faction === "rival"); s.cls = { ...s.cls, maxHp: 1e7 }; s.hp = 1e7; window.__rdl.fast(46); });
    await ev(() => { const st = window.__rdl.state; st.player.x = 0; st.player.z = 9; });
    await wait(500);
    await draw();
    check(await ev(() => !!window.__rdl.state.ring?.warned), "vòng bão thu hẹp sau 40 giây");
    await shot("play-arena");
    check((await win()) === "won", "hạ đối thủ đấu trường");
    await endCard("bảng kết quả đấu trường");
    check(await P(() => window.__rdl.profile.meta.trials.rank <= 100 && window.__rdl.profile.meta.trials.fights === 1), "vào bảng xếp hạng đấu trường");
    await shot("end-arena");
    await page.click("#seTrialB");
    await wait(300);
    await act("claimArena").click();
    await wait(150);
    check(await P(() => window.__rdl.profile.meta.trials.arenaClaimed), "nhận thưởng hạng trong ngày");
    check(maxDraw <= 80, `draw call cao nhất ở thử thách: ${maxDraw}`);

    // chơi chung: mở phòng chờ rồi đóng
    await home();
    await page.click("#coopSideB");
    await wait(300);
    check((await page.locator("#coopO").isVisible()) && (await inView("#coopO .row:not([hidden]) button")), "mở phòng Chơi chung, nút nằm trong màn hình");
    await shot("coop");
    await page.click("#coopCloseB");
    await wait(200);
    check(await page.locator("#coopO").isHidden(), "đóng phòng Chơi chung");
    // hồ sơ mới lưu và đọc lại nguyên vẹn
    const a = await ev(() => JSON.stringify(window.__rdl.profile.meta));
    await page.reload();
    await booted(page);
    await page.waitForTimeout(1500);
    check(await ev((m) => { const x = JSON.parse(m), y = window.__rdl.profile.meta; return x.trials.tower === y.trials.tower && x.trials.rank === y.trials.rank && y.market.stock.length === 6 && y.weekly.quests.length === 4 && y.skins.on === x.skins.on; }, a), "tải lại trang: hồ sơ thử thách, chợ, tuần còn nguyên");
  }

  // máy kiểm thử không ra được máy chủ xếp hạng: bỏ qua đúng lỗi mạng đó
  const real = errors.filter((e) => !/ERR_TUNNEL|ERR_INTERNET|ERR_NAME_NOT_RESOLVED|Failed to fetch/.test(e));
  console.log(`  lỗi console: ${real.length}`);
  for (const e of real.slice(0, 8)) console.log("    " + e);
  if (real.length) failed = true;
  await page.close();
}

try {
  for (const [n, w, h, t] of [["desktop", 1280, 720, false], ["mobile", 844, 390, true], ["iphone13mini", 812, 375, true]]) if (!ONLY || ONLY === n) await run(n, w, h, t);
} finally {
  await browser.close();
  stop();
}
console.log(failed ? "\nui-check: CÓ VẤN ĐỀ" : `\nui-check: OK — ảnh trong ${OUT}/`);
process.exit(failed ? 1 : 0);
