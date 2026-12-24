// Mở mọi màn, mọi trang, mọi cửa sổ chi tiết ở các cỡ màn hình nằm ngang (Android 740×360, iPhone SE 667×375, iPhone lớn 932×430, trình duyệt còn
// thanh địa chỉ 800×284, máy rất nhỏ 568×320). Kiểm: nút nằm trọn màn hình, không khung nào phải cuộn, không phần nào bị cắt, và mọi cửa sổ chi
// tiết đóng được khi bấm ra ngoài. Chụp ảnh vào .tmp/fit/. Chạy: npm run fit-check (ONLY=740 chạy một cỡ)
import { mkdirSync } from "node:fs";
import { booted, isShown, launch, richProfile, scanFit, serve, tapOutside, thinFrames } from "./ui-kit.mjs";

const PORT = 4198, SIZES = [[740, 360], [667, 375], [932, 430], [800, 284], [568, 320]].filter(([w]) => !process.env.ONLY || process.env.ONLY === String(w));
/** Cách vẽ để kiểm: nét cao (bản chính, mặc định) hoặc GFX=pixel cho bản nhẹ dự phòng. UILANG=en: đo bản tiếng Anh, liệt kê câu còn sót tiếng Việt. */
const GFX = process.env.GFX ?? "hd", left = new Set();
mkdirSync(".tmp/fit", { recursive: true });
let bads = 0, seen = 0;
const stop = await serve(PORT);
try {
  const b = await launch();
  for (const [w, h] of SIZES) {
    const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true });
    const fail = (name, msg) => { bads++; console.log(`  LỖI ${w}×${h} ${name}: ${msg}`); };
    p.on("pageerror", (e) => fail("trang", String(e).slice(0, 200)));
    if (GFX === "hd") await thinFrames(p);
    await p.goto(`http://localhost:${PORT}/?coop=local&gfx=${GFX}&lang=${process.env.UILANG ?? "vi"}`);
    await booted(p);
    await p.evaluate(() => localStorage.clear());
    await p.reload();
    await booted(p);
    await p.waitForTimeout(1500);
    const ev = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
    const see = async (name) => {
      await wait(330);
      await settle(p);
      const bad = await scanFit(p);
      for (const s of await ev(() => [...(window.__rdl.speech?.missing ?? [])])) left.add(s);
      seen++;
      if (bad.length) fail(name, bad.slice(0, 5).join(" | "));
      await p.screenshot({ path: `.tmp/fit/${w}-${name}.png` });
    };
    /** Chạm một ô để mở cửa sổ chi tiết, đo, rồi bấm ra ngoài cho đóng. */
    const pop = async (sel, name) => {
      const n = p.locator(`${sel} >> visible=true`);
      if (!(await n.count())) return fail(name, `không thấy ${sel}`);
      await n.first().click();
      if (!(await isShown(p, "popO"))) return fail(name, "không mở cửa sổ chi tiết");
      await see(name);
      if (!(await tapOutside(p, "#popC", true))) fail(name, "cửa sổ che kín màn hình, không còn chỗ bấm ra ngoài");
      else if (await isShown(p, "popO")) fail(name, "bấm ra ngoài mà cửa sổ không đóng");
    };
    const rail = (id) => p.click(`#hubRail button[data-id="${id}"]`);
    const out = async (id, card, name) => {
      if (!(await tapOutside(p, card, true)) || (await isShown(p, id))) fail(name, "bấm ra ngoài mà không đóng");
    };

    await see("title");
    await p.click("#hubB");
    await see("starter");
    await pop("#starterBox .skB.k-ult", "starter-ult");
    await richProfile(p);
    await see("hub");
    for (let i = 0; i < 12 && (await p.locator('#hubQuest [data-act="claimQuest"]').count()); i++) await p.click("#hubQuest .qCard");
    await pop('#hubQuest [data-act="pop"]', "quest-pop");
    const side = (n) => ev((n) => document.querySelector(`.homeSide button[data-nav="${n}"]`).click(), n), bld = (n) => ev((n) => document.querySelector(`#homeBlds .bld[data-b="${n}"]`).click(), n);
    await side("daily"); await see("daily"); await pop(".qT:not(.can)", "daily-pop"); await pop('.pchest[data-act="pop"]', "chest-pop"); await out("hubO", "#hubO .card", "daily");
    await side("ach"); await see("ach"); await pop(".aT:not(.got):not(.can)", "ach-pop"); await pop(".achBar button.chip", "titles"); await out("hubO", "#hubO .card", "ach");
    await side("trial"); await see("endless"); await pop('.lbTop button', "name-pop");
    for (const t of ["dungeon", "tower", "bosshunt", "arena"]) { await rail(t); await see(t); await pop({ dungeon: ".tpic", tower: ".flT", bosshunt: ".tpic", arena: ".ib" }[t], `${t}-pop`); }
    await out("hubO", "#hubO .card", "trial");
    await bld("shipyard"); await see("ships"); await pop(".heroName", "ship-pop"); await pop(".skB.k-sig", "skill-pop");
    for (const [i, n] of ["slots", "skins", "drones"].entries()) await pop(`.tool >> nth=${i}`, n);
    await pop(".buy .pri", "evolve");
    await ev(() => document.querySelector('.picks button[data-id="junk"]').click()); await see("ship-lock");
    await rail("gear"); await see("gear"); await pop(".gslot >> nth=3", "gslot-pop"); await pop(".gslot >> nth=4", "gslot-empty"); await pop(".bag .gtile", "item-pop"); await pop(".setB", "set-pop");
    await rail("forge"); await see("forge"); await pop(".tileB.off", "weapon-pop"); await pop(".tileB.own", "weapon-own");
    await rail("build"); await see("build"); await pop(".tileB", "build-pop");
    await out("hubO", "#hubO .card", "shipyard");
    await bld("market"); await see("market"); await pop(".offPic >> nth=1", "offer-pop"); await out("hubO", "#hubO .card", "market");
    await bld("tavern"); await see("tavern"); await pop(".offC.off", "officer-pop"); await pop(".offC.on", "officer-own"); await out("hubO", "#hubO .card", "tavern");
    await p.click("#setB"); await see("settings"); await out("setP", "#setP .card", "settings");
    await p.click("#setB"); await p.click("#benchB"); await p.waitForFunction(() => !document.getElementById("benchO").hidden, null, { timeout: 120000 }); await see("bench"); await out("benchO", "#benchO .card", "bench");
    await p.click("#coopSideB"); await p.click("#coopNewB"); await wait(400); await ev(() => { document.getElementById("coopRow2").hidden = false; }); await see("coop"); await out("coopO", "#coopO .card", "coop");
    await ev(() => document.getElementById("setInstB").click()); await see("install"); await out("installO", "#installO .card", "install");
    await ev(() => window.__rdl.world()); await see("world"); await pop("#worldInfoB", "world-pop"); await out("worldCard", "#worldCard", "world"); await see("world-bare");
    await ev(() => window.__rdl.map()); await see("map"); await ev(() => document.querySelector(".node.cur")?.click()); await see("stage"); await pop("#stageInfoB", "stage-pop"); await out("stageP", "#stageP", "stage");
    await ev(() => window.__rdl.stage("1-3")); await wait(700); await see("play");
    await ev(() => window.__rdl.levelUp()); await see("cards"); await ev(() => window.__rdl.pick(0));
    await ev(() => document.getElementById("pauseB").click()); await see("pause"); await wait(200); await out("pauseO", "#pauseO .card", "pause");
    await ev(() => { const st = window.__rdl.state; st.stage.progress = st.stage.def.goal; st.stage.wave = 9; for (const s of st.ships) if (s !== st.player) s.hp = 0; window.__rdl.fast(12, (q) => q.stage.result); window.__rdl.fast(5); }); await wait(1300); await see("end");
    await ev(() => window.__rdl.stage("tw-1")); await wait(400);
    await ev(() => { const R = window.__rdl; for (let k = 0; k < 40 && !R.state.stage.result; k++) { for (const s of R.state.ships) if (s !== R.state.player) s.hp = 0; R.state.player.hp = 1e5; R.fast(2, (q) => q.stage.result); } R.fast(5); }); await wait(1300); await see("trialEnd");
    await ev(() => { document.getElementById("stageEndO").hidden = true; document.getElementById("reviveO").hidden = false; }); await see("revive");
    await ev(() => { document.getElementById("reviveO").hidden = true; document.getElementById("adO").hidden = false; }); await see("ad");
    await ev(() => { document.getElementById("adO").hidden = true; window.__rdl.start(false); }); await wait(500); await ev(() => { window.__rdl.state.stats.gold = 900; window.__rdl.end(); }); await wait(500); await see("runEnd");
    if (w === 740) await deep(p, fail, ev, wait);
    for (const s of await ev(() => [...(window.__rdl.speech?.missing ?? [])])) left.add(s);
    await p.close();
  }
  await b.close();
  if (left.size) { bads += left.size; console.log(`  LỖI còn ${left.size} câu chưa dịch:\n    ${[...left].join("\n    ")}`); }
} finally {
  stop();
}

/** Chờ thẻ vừa trượt vào đứng yên (máy vẽ chậm thì hiệu ứng kéo dài hơn). */
function settle(p) {
  return p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 4000))]).then(() => true));
}

/** Mở cửa sổ chi tiết của mọi món, mọi cấp, mọi màn: câu dài nhất cũng phải vừa một màn hình. */
async function deep(p, fail, ev, wait) {
  await ev(() => {
    const R = window.__rdl;
    R.hub(); // về trạm có thể chạy lệnh hồ sơ (sang ngày mới...), nên lấy hồ sơ sau bước này
    const P = R.profile, G = P.gear;
    P.captain.level = 40;
    for (const s of ["sloop", "brig", "frigate", "junk"]) P.ships[s] = { level: 4, branch: "" };
    P.ships.junk = { level: 7, branch: "a" };
    P.ships.frigate = { level: 6, branch: "b" };
    G.items.length = 0;
    // mỗi ô một món Vàng đủ dòng phụ, nội tại và bộ
    const subs = { ordnance: ["reload", "crit"], hull: ["armor", "regen"], loader: ["damage", "crit"], sails: ["cargoSlow", "pickup"], figurehead: ["statusDur", "maxHp"], compass: ["aoe", "range"] };
    let n = 0;
    for (const set of ["iron", "ghost", "abyss", "storm"]) for (const pas of ["fire", "storm", "breach", "wind", "ward"]) for (const slot of Object.keys(subs)) G.items.push({ uid: `d${n++}`, slot, rarity: 4, subs: subs[slot], passive: pas, set });
    for (const s of Object.keys(subs)) { G.equipped[s] = G.items.find((x) => x.slot === s).uid; G.slotLv[s] = 99; }
    P.quest.step = 0;
    P.quest.skip = false;
    R.hub();
  });
  const list = await ev(() => {
    const out = [], P = window.__rdl.profile;
    for (const s of ["sloop", "brig", "frigate", "junk"]) { out.push(`ship:${s}`, `slots:${s}`); for (const k of ["passive", "sig", "ult"]) out.push(`skill:${s}/${k}`); }
    // vũ khí, sĩ quan, boss: lấy mã từ chính các ô trên trang
    const pick = (open, sel) => { open(); out.push(...[...document.querySelectorAll(sel)].map((e) => e.dataset.id)); };
    const bld = (n) => () => { document.getElementById("hubHomeB").click(); document.querySelector(`#homeBlds .bld[data-b="${n}"]`).click(); };
    pick(bld("forge"), '#hubBody [data-id^="weapon:"]');
    pick(bld("tavern"), '#hubBody [data-id^="officer:"]');
    pick(() => { document.getElementById("hubHomeB").click(); document.querySelector('.homeSide button[data-nav="trial"]').click(); document.querySelector('#hubRail button[data-id="bosshunt"]').click(); }, '#hubBody [data-id^="hunt:"]');
    for (const b of ["forge", "shipyard", "tavern", "harbor", "lighthouse"]) out.push(`build:${b}`);
    for (let i = 0; i < 6; i++) out.push(`offer:${i}`);
    for (let i = 0; i < 7; i++) out.push(`login:${i}`);
    for (let i = 0; i < 4; i++) out.push(`week:${i}`);
    for (let i = 0; i < 3; i++) out.push(`day:${i}`);
    for (let i = 0; i < 3; i++) out.push(`chestW:${i}`);
    out.push("chestD:0", "titles:", "skins:", "drones:", "arena:", "name:", "evolve:sloop", "evolve:brig");
    for (const s of ["ordnance", "hull", "loader", "sails", "figurehead", "compass"]) out.push(`slot:${s}`);
    for (const it of P.gear.items) out.push(`item:${it.uid}`);
    for (const s of ["iron", "ghost", "abyss", "storm"]) out.push(`set:${s}`);
    for (let f = 1; f <= 100; f++) out.push(`floor:${f}`);
    for (const d of ["gold", "forge"]) out.push(`dungeon:${d}`);
    for (const a of ["swift", "armored", "fierce", "volatile", "regen", "shielded"]) out.push(`affix:${a}`);
    for (const z of ["meteors", "storm", "nebula", "gravity"]) out.push(`hazard:${z}`);
    return out;
  });
  let n = 0, miss = [];
  const measure = async (name) => {
    n++;
    const bad = (await scanFit(p)).filter((x) => /popC|worldCard|stageP|qCard/.test(x) || x.startsWith("nút"));
    if (bad.length) { fail(name, bad.slice(0, 3).join(" | ")); await p.screenshot({ path: `.tmp/fit/deep-${name.replace(/[^a-z0-9]+/gi, "-")}.png` }); }
  };
  for (const key of list) {
    const ok = await ev((k) => { try { return window.__rdl.popup(k); } catch (e) { return String(e); } }, key);
    if (ok !== true) { miss.push(ok ? `${key} (${ok})` : key); continue; }
    if (key.startsWith("evolve:")) for (const b of ["a", "b"]) { await p.click(`#popC .evoC[data-id="${b}"]`); await measure(`${key}-${b}`); }
    else await measure(key);
  }
  // 44 thành tựu, 8 trang phục, 33 nhiệm vụ (thẻ và cửa sổ), 60 màn
  for (const id of await ev(() => window.__rdl.keys.ach)) { await ev((k) => window.__rdl.popup(`ach:${k}`), id); await measure(`ach:${id}`); }
  await ev(() => window.__rdl.popup("skins:"));
  for (let i = 0; i < 8; i++) { await p.locator("#popC .skinT").nth(i).click(); await measure(`skins-${i}`); }
  await p.keyboard.press("Escape");
  for (let i = 0; i < 33; i++) { await ev((i) => { const R = window.__rdl; R.profile.quest.step = i; R.profile.quest.prog = 0; R.hub(); R.popup("quest:"); }, i); await wait(340); await settle(p); await measure(`quest:${i + 1}`); }
  for (const id of await ev(() => window.__rdl.keys.stages)) { await ev((k) => { const R = window.__rdl; R.unlock("9-9"); R.map(k); }, id); await settle(p); await measure(`stage:${id}`); await ev(() => document.getElementById("stageInfoB").click()); await measure(`stage-info:${id}`); await p.keyboard.press("Escape"); }
  await wait(50);
  seen += n;
  console.log(`  ${n} cửa sổ chi tiết đã đo${miss.length ? `; không mở được: ${miss.join(", ")}` : ""}`);
  if (miss.length) fail("cửa sổ chi tiết", `không mở được ${miss.length}`);
}
console.log(bads ? `fit-check: ${bads} lỗi` : `fit-check: OK — ${seen} lần đo ở ${SIZES.length} cỡ màn hình: nút nằm trọn màn hình, không phải cuộn, bấm ra ngoài là đóng`);
process.exit(bads ? 1 : 0);
