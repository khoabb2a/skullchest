import "@fontsource/vt323/latin-400.css";
import "@fontsource/vt323/latin-ext-400.css";
import "@fontsource/vt323/vietnamese-400.css";
import "./style.css";
import { audioOn, setAudio, sfx, unlockAudio } from "./audio/sfx";
import { musicEnabled, playMusic, setMusic, type Mood } from "./audio/music";
import { chooseCard, openChoice } from "./core/cards";
import { createGame, endRun, spawnShip, step, useSkill } from "./core/game";
import { buyOffer, robTrader } from "./core/happen";
import { applyCommand, dungeonRunsLeft, featureOpen, currentStage, defaultLoadout, loadoutFromProfile, parseProfile, runResult, stageResult, stageUnlocked, type Command, type CommandResult, type RunReport } from "./core/profile";
import { STAGES, nextStage, stageById } from "./data/stages";
import { currentQuest, questDone, questProgress, questTarget } from "./core/quests";
import { stageCounts } from "./core/result";
import { emptyInput, type GameEvent, type GameState, type Loadout, type Ship } from "./core/state";
import { quantize, Recorder, replay, stateHash, type ReplayLog } from "./core/replay";
import { BALANCE } from "./data/balance";
import { ULT, ULT_INFO } from "./data/ultimates";
import { HAZARD_INFO } from "./data/hazards";
import { ACHIEVEMENTS, ENDLESS } from "./data/meta";
import { ARENA, arenaCrew, HUNTS, TOWER_FLOORS } from "./data/trials";
import { submitScore } from "./platform/leaderboard";
import { buyNoAds, showRewarded } from "./platform/ads";
import { ADS } from "./data/ads";
import { giveUp, reviveNow } from "./core/stage";
import { Lockstep, openTransport, roomCode, type CoopMsg, type Role, type Transport } from "./net/coop";
import { regionOfChapter } from "./data/regions";
import { useUltimate } from "./core/ultimate";
import { setupHazard } from "./core/hazard";
import { spawnCarrier } from "./core/carrier";
import { PLAYER_SHIPS, SHIPS } from "./data/ships";
import type { ShipClassDef } from "./data/types";
import { CARD_RULES } from "./data/upgrades";
import { WEAPONS } from "./data/weapons";
import { InputManager } from "./input/input";
import { loadNumber, loadText, saveText } from "./platform/storage";
import { GameView, type Snapshot } from "./render/view";
import { Hud } from "./ui/hud";
import { ICONS } from "./ui/icons";
import { goalText, currentChapter, endReport, gearDropHtml, HubScreen, KIT, MapScreen, showChoice, showStarter, showTrade, stageEndHtml, WorldScreen } from "./ui/screens";
import { trialEndHtml, type TrialTab } from "./ui/trialScreens";
import { mountScene } from "./ui/maps";
import { canInstall, enterFullscreen, fullscreenAvailable, initPwa, isStandalone, showInstall } from "./ui/pwa";
import { REGIONS } from "./data/regions";

// Vòng lặp: logic chạy bước cố định 30 lần/giây, phần vẽ nội suy theo tốc độ màn hình.
// Chế độ: màn đầu → Hang ổ (nâng cấp giữa các chuyến) → ra khơi (chọn thẻ thì thời gian chậm lại,
// cập mạn tàu buôn lưu động thì dừng để mua bán) → báo cáo cuối chuyến → Hang ổ.

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

addEventListener("error", (e) => {
  const b = $("err");
  b.hidden = false;
  b.textContent = `Lỗi: ${e.message}`;
});

type Mode = "title" | "starter" | "hub" | "world" | "map" | "play" | "pause" | "trade" | "end" | "revive";

// hồ sơ Hang ổ (kỷ lục của bản M0 chuyển sang luôn)
let profile = parseProfile(loadText("profile"));
profile.best = Math.max(profile.best, loadNumber("best"));
setAudio(profile.sound);
setMusic(profile.music);
function saveProfile(): void {
  saveText("profile", JSON.stringify(profile));
}

const view = new GameView($("game"));
let state: GameState = createGame({ seed: 1, endless: true, loadout: loadoutFromProfile(profile) });
let mode: Mode = "title";
const prev = new Map<number, Snapshot>();
let shownChoice: GameState["choice"] = null;
/** Nhật ký đầu vào của màn đang chơi (để sau này máy chủ chạy lại xác nhận), và của màn vừa xong. */
let recorder: Recorder | null = null;
let lastReplay: ReplayLog | null = null;
let lastStars = 0;

const input = new InputManager({
  canvas: view.renderer.domElement,
  screenToWorld: (x, y) => view.screenToWorld(x, y),
  screenDirToWorld: (dx, dy) => view.screenDirToWorld(dx, dy),
  pickShip: (x, y) => {
    const id = view.pickShip(state, x, y);
    const s = id === null ? null : state.ships.find((o) => o.id === id);
    // tàu buôn lưu động: chạm không đánh dấu (tránh cướp nhầm), chỉ nhắc cách mua bán
    if (s && s.faction === "trader" && !state.happen.trader?.robbed) {
      hud.toast("Cập mạn tàu buôn để mua bán (hoặc cướp)", 2);
      return null;
    }
    return id;
  },
  onFirstGesture: unlockAudio,
});
const hud = new Hud((s) => {
  unlockAudio();
  if (mode === "play" && !useSkillNow(s)) hud.toast(s === "patch" ? "Vá tàu cần 1 món hàng trên lưng tàu" : "Chưa sẵn sàng", 1.2, true);
}, () => {
  unlockAudio();
  useUltNow();
});
let worldKey = "";
let msgTimer = 0;

/**
 * Mọi thay đổi hồ sơ đi qua đây: lệnh thuần (core/profile.ts) → hồ sơ mới → lưu. Lệnh hỏng thì báo lý do.
 * Công trình, tàu mới hiện ngay trên đảo Hang ổ.
 */
function runCommand(cmd: Command, okMsg = ""): CommandResult {
  const r = applyCommand(profile, cmd);
  if (r.ok) {
    profile = r.profile;
    saveProfile();
  }
  const msg = r.ok ? okMsg : (r.reason ?? "");
  for (const id of r.ach ?? []) {
    const A = ACHIEVEMENTS.find((a) => a.id === id);
    if (A) setTimeout(() => hud.toast(`Thành tựu: ${A.name}!`, 2.2), 400);
  }
  if (mode === "hub" || mode === "map") {
    say(msg);
    if (r.ok && okMsg) sfx.coin();
  }
  if (mode === "hub" && homeKey() !== worldKey) titleWorld();
  return r;
}

/** Một dòng báo nhanh ở đáy màn đảo / bản đồ (mua, nâng cấp, lý do không làm được). */
function say(msg: string): void {
  $("hubMsg").textContent = msg;
  clearTimeout(msgTimer);
  msgTimer = window.setTimeout(() => ($("hubMsg").textContent = ""), 2200);
}

const hub = new HubScreen(
  () => profile,
  runCommand,
  say,
  (where, id) => {
    if (where === "world") toWorld();
    else if (where === "map") toMap();
    else if (where === "endless") sail("endless");
    else if (where === "trial") sail(id ?? "");
    else if (where === "extraRun") void adThen("extra", { t: "extraRun", dungeon: id as "gold" | "forge" }, "Thêm một lượt phó bản");
    else if (where === "marketAd") void adThen("market", { t: "marketRefresh", by: "ad" }, "Hàng mới về");
    else sail(currentStage(profile));
  },
);

/** Xem quảng cáo (hoặc bỏ qua nếu có gói) rồi chạy một lệnh hồ sơ ở trang đang mở. */
async function adThen(place: "extra" | "market", cmd: Command, ok: string): Promise<void> {
  if (!profile.noAds && !(await showRewarded(place))) return;
  runCommand(cmd, ok);
  hub.render();
}

/** Trận thử thách (phó bản, tháp, săn boss, đấu trường) nhận theo đầu id màn. */
const isTrial = (id: string): boolean => /^(dg|tw|bh|ar)-/.test(id);

/** Còn được vào trận thử thách này không (đã mở, còn lượt, đúng tầng). */
function trialBlock(id: string): string | null {
  const T = profile.meta.trials;
  if (id.startsWith("dg-")) return !featureOpen(profile, "dungeon") ? "Phó bản chưa mở" : dungeonRunsLeft(profile, id.slice(3).split(":")[0]!) > 0 ? null : "Hết lượt hôm nay";
  if (id.startsWith("tw-")) return !featureOpen(profile, "tower") ? "Tháp chưa mở" : Number(id.slice(3)) <= T.tower + 1 ? null : "Qua tầng trước đã";
  if (id.startsWith("bh-")) return !featureOpen(profile, "bosshunt") ? "Săn boss chưa mở" : (profile.campaign.stars[HUNTS.find((h) => id.startsWith(`bh-${h.boss}-`))?.after ?? ""] ?? 0) > 0 ? null : "Chưa hạ boss này ở chiến dịch";
  return !featureOpen(profile, "arena") ? "Đấu trường chưa mở" : T.fights < ARENA.fights ? null : "Hết lượt đấu hôm nay";
}

/** Nhiệm vụ dẫn dắt trên HUD: dòng tiến độ (cả phần đếm của màn đang chơi) và nhãn chỉ mục tiêu, 4 lần mỗi giây. */
let questT = 0;
let questDoneId = "";
function updateQuestHud(dt: number): void {
  questT -= dt;
  if (questT > 0) return;
  questT = 0.25;
  const q = state.stage ? currentQuest(profile) : null;
  const atSea = !!q && (q.where === "sea" || q.kind === "play" || (q.kind === "win" && q.stage === state.stage?.def.id));
  if (!q || !atSea) {
    hud.setQuest(null, false, null);
    return;
  }
  const prog = Math.min(q.n, questProgress(profile, q, stageCounts(state)));
  const done = prog >= q.n;
  hud.setQuest(done ? `${q.text}: xong! Về trạm nhận thưởng` : q.n > 1 ? `${q.text} ${prog}/${q.n}` : q.text, done, done ? null : questTarget(state, q));
  if (done && questDoneId !== q.id) {
    questDoneId = q.id;
    hud.toast(`Xong nhiệm vụ: ${q.text}`, 2.4, true);
    sfx.card();
  }
}
const map = new MapScreen(() => profile, (id) => sail(id), runCommand, () => toWorld());
const world = new WorldScreen(
  () => profile,
  (region) => toMap(undefined, region),
  () => toHub(),
);

/** Ra khơi từ một nút người chơi vừa chạm: trên Android (trình duyệt) bật luôn toàn màn hình. */
function sail(id: string): void {
  unlockAudio();
  enterFullscreen();
  startStage(id);
}

function homeKey(): string {
  return `${profile.ship}|${profile.ships[profile.ship]?.level ?? 0}|${Object.values(profile.buildings).join(",")}`;
}

/** Kỹ năng bấm từ nút được xếp vào input; ở đây chỉ kiểm tra trước để báo lý do. */
function useSkillNow(s: Parameters<typeof useSkill>[1]): boolean {
  if (state.skillCooldown[s] > 0) return false;
  if (s === "patch" && state.cargo.length === 0) return false;
  if (s === "barrage" && !state.ships.some((o) => o.faction !== "player" && o.faction !== "trader" && o.sinking === 0 && !o.hidden && Math.hypot(o.x - state.player.x, o.z - state.player.z) <= BALANCE.skills.barrage.range)) {
    hud.toast("Chưa có địch trong tầm pháo kích", 1.2, true);
    return true;
  }
  input.skill(s);
  return true;
}

/** Nút / phím tuyệt kỹ: hành động ngoài bước, ghi vào nhật ký trận. */
function useUltNow(): void {
  if (mode !== "play" || state.choice) return;
  if ((isGuest() ? state.allyUlt : state.ult).charge < ULT.max) {
    hud.toast("Tuyệt kỹ chưa đầy: đánh địch, hạ tàu, chở hàng về cảng để nạp", 1.4, true);
    return;
  }
  if (coop?.ls) {
    coop.ls.action("ult", isGuest() ? 1 : 0);
    return;
  }
  if (act(() => useUltimate(state))) recorder?.action("ult");
  else hud.toast(state.baseCls.ultimate === "chain" || state.baseCls.ultimate === "meteor" ? "Chưa có tàu địch trong tầm" : "Chưa dùng được", 1.2, true);
}

function snapshot(): void {
  prev.clear();
  for (const s of state.ships) prev.set(s.id, { x: s.x, z: s.z, a: s.a });
}

/** Kiểm thử (tools/gallery.mjs): vẽ cảnh 3D cả khi đang ở màn 2D (đảo Hang ổ 3D vẫn là bến nhà ở chuyến biển mở). */
let force3d = false;

function hideOverlays(): void {
  force3d = false;
  for (const id of ["titleO", "starterO", "homeO", "hubO", "worldO", "mapO", "endO", "stageEndO", "pauseO", "tradeO", "installO", "setP", "coopO", "reviveO", "adO"]) $(id).hidden = true;
  showChoice(null, pickCard);
  shownChoice = null;
  input.cardKeys = false;
}

/** Thế giới nền của màn đầu và Hang ổ: tàu đang chọn đậu ở bến (hoặc tàu đang xem ở màn chọn tàu), công trình theo cấp. */
function titleWorld(preview = ""): void {
  worldKey = homeKey();
  state = createGame({ seed: 1, endless: true, loadout: preview ? defaultLoadout(preview) : loadoutFromProfile(profile) });
  view.titleFocus = { x: state.home.x, z: state.home.z };
  view.setWorld(state, profile.buildings);
  snapshot();
}

/** Lần đầu vào game: chọn tàu đầu trước khi ra khơi hoặc vào Hang ổ. */
function needStarter(then: () => void): boolean {
  if (profile.ship) return false;
  mode = "starter";
  hideOverlays();
  hud.show(false);
  titleWorld(PLAYER_SHIPS[0]);
  let shown = "";
  showStarter(
    (id) => {
      if (id === shown) return;
      shown = id;
      titleWorld(id);
    },
    (id) => {
      if (runCommand({ t: "chooseStarter", ship: id }).ok) {
        sfx.bell();
        then();
      }
    },
  );
  return true;
}

/** Hải đồ thế giới: 6 vùng biển, vùng chưa có màn phủ sương. */
function toWorld(): void {
  if (needStarter(() => toWorld())) return;
  mode = "world";
  hud.show(false);
  hideOverlays();
  $("worldO").hidden = false;
  world.sel = REGIONS.find((r) => r.chapters.includes(currentChapter(profile)))?.id ?? 1;
  world.render();
}

/** Bản đồ chương: chọn màn để ra khơi. region: mở từ hải đồ (chương đang đi nếu thuộc vùng, không thì chương đầu vùng). */
function toMap(select?: string, region?: number): void {
  if (needStarter(() => toMap())) return;
  mode = "map";
  if (worldKey !== homeKey() || state.stage || !state.endless) titleWorld();
  hud.show(false);
  hideOverlays();
  $("mapO").hidden = false;
  const R = region ? REGIONS.find((r) => r.id === region) : undefined;
  const cur = currentChapter(profile);
  map.chapter = R && !R.chapters.includes(cur) ? R.chapters[0]! : cur;
  map.render(select);
}

/** Ra khơi một màn của chương. */
// ---------------- chơi chung ----------------

/** Phiên chơi chung: kênh phòng, vai, đồng đội; ls có khi đang trong trận. */
let coop: { tr: Transport; room: string; role: Role; peer: { name: string; loadout: Loadout } | null; ls: Lockstep | null; waitT: number } | null = null;

function coopStatus(t: string): void {
  $("coopSt").textContent = t;
}

async function coopOpen(role: Role, room: string): Promise<void> {
  coopLeave();
  coopStatus("Đang nối phòng…");
  const tr = await openTransport(room, new URLSearchParams(location.search).get("coop") === "local");
  coop = { tr, room, role, peer: null, ls: null, waitT: 0 };
  tr.onMessage(onCoopMsg);
  // không nối được máy chủ thì phòng chỉ nghe được giữa hai tab cùng máy: nói thẳng để người chơi khỏi gửi mã đi
  const local = tr.kind === "online" ? "" : " Không nối được máy chủ nên phòng này chỉ dùng được giữa hai tab trên máy này.";
  if (role === "host") coopStatus(local ? `Phòng ${room}.${local}` : `Phòng ${room}. Gửi mã cho bạn rồi chờ bạn vào…`);
  else {
    coopStatus(`Đã vào phòng ${room}.${local} Chờ chủ phòng xuất kích…`);
    tr.send({ t: "hello", from: "guest", name: profile.meta.name || `Thuyền trưởng ${profile.id.slice(-4)}`, loadout: loadoutFromProfile(profile) });
  }
  $("coopRow2").hidden = true;
  $("coopRoom").textContent = room;
  $("coopRoom").hidden = false;
}

function onCoopMsg(m: CoopMsg): void {
  const C = coop;
  if (!C) return;
  if (m.t === "hello" && m.from !== C.role) {
    C.peer = { name: m.name, loadout: m.loadout };
    if (C.role === "host") {
      coopStatus(`Đồng đội: ${m.name} lái ${m.loadout.ship.name}. Sẵn sàng xuất kích màn ${currentStage(profile)}.`);
      $("coopRow2").hidden = false;
      C.tr.send({ t: "hello", from: "host", name: profile.meta.name || `Thuyền trưởng ${profile.id.slice(-4)}`, loadout: loadoutFromProfile(profile) });
    } else coopStatus(`Chủ phòng: ${m.name}. Chờ chủ phòng xuất kích…`);
  } else if (m.t === "start" && C.role === "guest") startCoop(m);
  else if (C.ls) C.ls.receive(m);
}

function coopLeave(): void {
  if (!coop) return;
  if (coop.ls) coop.ls.leave();
  else {
    coop.tr.send({ t: "bye", from: coop.role });
    coop.tr.close();
  }
  coop = null;
  view.follow = null;
}

/** Bắt đầu trận chơi chung (chủ phòng gửi lệnh start, khách nhận rồi gọi cùng hàm). */
function startCoop(m: Extract<CoopMsg, { t: "start" }>): void {
  const C = coop, def = stageById(m.stage);
  if (!C || !def) return;
  C.ls = new Lockstep(C.tr, C.role);
  recorder = new Recorder(m.seed, m.stage, m.host, m.guest);
  state = createGame({ seed: m.seed, loadout: structuredClone(m.host), stage: def, ally: structuredClone(m.guest) });
  view.follow = C.role === "guest" ? state.ally!.id : null;
  view.titleFocus = null;
  view.setWorld(state, {});
  snapshot();
  input.clear();
  hideOverlays();
  hud.clearToasts();
  mode = "play";
  acc = 0;
  hud.show(true);
  hud.setSignature(state.loadout.signature);
  hud.setUltimate((C.role === "host" ? state.baseCls.ultimate : state.ally!.cls.ultimate) ?? null);
  hud.mate = C.peer?.name ?? "";
  shownChoice = null;
  $("skills").classList.toggle("guest", C.role === "guest");
  input.signature = state.loadout.signature;
  hud.toast(`Chơi chung ${def.id} ${def.name}: ${goalLine(def.id)}${C.role === "guest" ? " · bạn lái tàu đồng đội" : ""}`, 3.4, true);
  sfx.bell();
}

/** Một khung khi chơi chung: hẹn đầu vào của máy này, chạy các bước đã đủ đầu vào hai bên. */
function coopFrame(dt: number): void {
  const L = coop!.ls!;
  acc += dt * (state.choice ? CARD_RULES.slowMo : 1);
  while (acc >= DT) {
    acc -= DT;
    L.schedule(quantize(input.read()));
  }
  L.flush();
  let n = 0;
  while (L.ready() && n++ < 8) {
    const { host, guest, acts } = L.next();
    snapshot();
    for (const A of acts) coopAct(A);
    recorder?.input(host, guest);
    step(state, host, DT, guest);
    handleEvents(state.events);
    L.stepped(() => stateHash(state));
    if (mode !== "play") break;
  }
  const w = L.waiting();
  if (w > 2 && performance.now() - coop!.waitT > 3000) {
    coop!.waitT = performance.now();
    hud.toast("Đang chờ đồng đội…", 1.5, true);
  }
  if (L.desync || L.peerLeft || w > 20) {
    hud.toast(L.desync ? "Lệch với máy đồng đội: kết thúc trận chung" : "Đồng đội đã rời phòng", 2.5, true);
    endRun(state);
    showCoopEnd();
  }
}

/** Hành động ngoài bước của trận chung, áp dụng đúng bước đã hẹn trên cả hai máy. */
function coopAct(A: { who: Role; a: string; i?: number }): void {
  recorder?.action(A.a as Parameters<Recorder["action"]>[0], A.i);
  if (A.a === "card" && state.choice) {
    if (act(() => chooseCard(state, A.i ?? 0))) sfx.card();
  } else if (A.a === "ult") act(() => useUltimate(state, A.i === 1));
  else if (A.a === "revive") act(() => reviveNow(state));
  else if (A.a === "giveUp") act(() => giveUp(state));
}

/** Hết trận chung: mỗi máy nhận phần thưởng chung vào hồ sơ của mình (như một chuyến), không tính sao màn. */
function showCoopEnd(): void {
  if (mode === "end") return;
  mode = "end";
  hideOverlays();
  hud.show(false);
  const S = state.stage!, won = S.result === "won";
  lastReplay = recorder?.finish(state) ?? null;
  recorder = null;
  const r = runCommand({ t: "finishRun", result: runResult(state) });
  $("seH").textContent = won ? `Chơi chung: thắng ${S.def.id}!` : `Chơi chung: thua ${S.def.id}`;
  $("stageEndO").classList.toggle("won", won);
  $("seStars").innerHTML = "";
  $("seWhy").textContent = won ? "Phần thưởng chung đã vào kho của bạn." : S.reason;
  $("seBody").innerHTML = stageEndHtml(S.def, [false, false, false], false, r.report ?? null);
  $("seNextB").hidden = true;
  ($("seAdB") as HTMLButtonElement).hidden = true;
  const host = coop?.role === "host" && !!coop.peer && !coop.ls?.peerLeft;
  $("seAgainB").hidden = !host;
  $("seAgainB").onclick = () => coopGo();
  coop && (coop.ls = null);
  $("skills").classList.remove("guest");
  view.follow = null;
  $("stageEndO").hidden = false;
  if (won) sfx.level();
  else sfx.horn(0.8);
}

/** Chủ phòng xuất kích màn kế tiếp của mình cùng đồng đội. */
function coopGo(): void {
  const C = coop;
  if (!C || C.role !== "host" || !C.peer) return;
  const m: Extract<CoopMsg, { t: "start" }> = { t: "start", seed: (Math.random() * 1e9) | 0, stage: currentStage(profile), host: loadoutFromProfile(profile), guest: C.peer.loadout };
  C.tr.send(m);
  startCoop(m);
}

/** Ngày hôm nay theo giờ máy, dạng YYYY-MM-DD (nhiệm vụ ngày, quà đăng nhập). */
function localDate(): string {
  const d = new Date(), z = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

function startStage(id: string): void {
  const def = stageById(id);
  if (!def) return;
  if (isTrial(id)) {
    const why = trialBlock(id);
    if (why) {
      say(why);
      return;
    }
  } else if (def.kind === "endless" ? profile.captain.level < ENDLESS.unlock : !stageUnlocked(profile, id)) return;
  const seed = (Math.random() * 1e9) | 0;
  const loadout = loadoutFromProfile(profile);
  recorder = new Recorder(seed, id, loadout);
  state = createGame({ seed, loadout: structuredClone(loadout), stage: def });
  view.titleFocus = null;
  view.setWorld(state, {});
  snapshot();
  input.clear();
  hideOverlays();
  hud.clearToasts();
  mode = "play";
  lastStars = 0;
  hud.show(true);
  hud.setSignature(state.loadout.signature);
  hud.setUltimate(state.baseCls.ultimate ?? null);
  input.signature = state.loadout.signature;
  const hz = state.hazard.id ? HAZARD_INFO[state.hazard.id] : null;
  hud.toast(`${isTrial(id) || id === "endless" ? "" : `${def.id} `}${def.name}: ${goalLine(id)}${hz ? ` · Hiểm họa: ${hz.name.toLowerCase()}` : ""}`, 3.4, true);
  sfx.bell();
  const q = currentQuest(profile);
  questDoneId = q && questDone(profile, q) ? q.id : "";
  questT = 0;
}

function goalLine(id: string): string {
  const d = stageById(id)!;
  const t = goalText(d);
  return t[0]!.toLowerCase() + t.slice(1);
}

/** Chìm lần cuối: dừng trận, mời xem quảng cáo hồi sinh (đã mua gói bỏ quảng cáo thì hồi sinh luôn, không cần xem). */
function showReviveOffer(): void {
  mode = "revive";
  $("reviveT").textContent = profile.noAds ? "Bạn có gói bỏ quảng cáo: hồi sinh thêm một lần?" : "Xem một quảng cáo để hồi sinh thêm một lần?";
  $("reviveB").textContent = profile.noAds ? "Hồi sinh ngay" : "Xem quảng cáo, hồi sinh";
  $("reviveO").hidden = false;
  const close = (): void => {
    $("reviveO").hidden = true;
    mode = "play";
    last = performance.now();
  };
  $("reviveB").onclick = async () => {
    unlockAudio();
    const ok = profile.noAds || (await showRewarded("revive"));
    if (ok && act(() => reviveNow(state))) recorder?.action("revive");
    else if (act(() => giveUp(state))) recorder?.action("giveUp");
    close();
  };
  $("giveUpB").onclick = () => {
    if (act(() => giveUp(state))) recorder?.action("giveUp");
    close();
  };
}

/** Hết chế độ vô tận: cộng thưởng và kỷ lục qua lệnh finishEndless, gửi điểm lên bảng xếp hạng tuần. */
function showEndlessEnd(): void {
  const S = state.stage!, wave = Math.max(1, S.wave + 1), score = S.score;
  const before = profile.meta.endless.best;
  const r = runCommand({ t: "finishEndless", result: stageResult(state), score, wave });
  const best = score > before;
  $("seH").textContent = best ? `Kỷ lục mới: ${score} điểm!` : `Vô tận: ${score} điểm`;
  $("stageEndO").classList.toggle("won", best);
  $("seStars").innerHTML = "";
  $("seWhy").textContent = `Tới đợt ${wave} · kỷ lục ${profile.meta.endless.best} điểm`;
  $("seBody").innerHTML = stageEndHtml(S.def, [false, false, false], false, r.report ?? null);
  trialBackButton("endless");
  $("seAgainB").onclick = () => startStage("endless");
  $("stageEndO").hidden = false;
  if (best) sfx.level();
  else sfx.horn(0.8);
  const name = profile.meta.name || `Thuyền trưởng ${profile.id.slice(-4)}`;
  void submitScore(profile.id, { name, score, wave, ship: profile.ship });
}

/** Nút "Về Thử thách" ở bảng kết quả: mở lại đúng tab vừa chơi. */
function trialBackButton(tab: TrialTab): void {
  const b = $("seTrialB");
  b.hidden = false;
  b.onclick = () => {
    toHub();
    hub.trialTab = tab;
    hub.open("trial");
  };
}

/** Kết thúc màn: cộng thưởng qua lệnh finishStage, hiện sao và phần thưởng. */
function showStageEnd(): void {
  mode = "end";
  hideOverlays();
  hud.show(false);
  const S = state.stage!;
  const won = S.result === "won";
  lastReplay = recorder?.finish(state) ?? null;
  recorder = null;
  // bốn nút của bảng kết quả về mặc định; từng chế độ ẩn bớt hoặc đổi việc
  for (const id of ["seNextB", "seAdB", "seTrialB"]) $(id).hidden = true;
  $("seAgainB").hidden = $("seHomeB").hidden = false;
  if (S.def.kind === "endless") {
    showEndlessEnd();
    return;
  }
  if (isTrial(S.def.id)) {
    showTrialEnd();
    return;
  }
  const r = runCommand({ t: "finishStage", result: stageResult(state) });
  $("seH").textContent = won ? `Thắng! ${S.def.id} ${S.def.name}` : `Thua màn ${S.def.id}`;
  $("stageEndO").classList.toggle("won", won);
  $("seStars").innerHTML = [0, 1, 2].map((i) => `<i class="ic ${won && S.stars[i] ? "on" : ""}">${won && S.stars[i] ? ICONS.star : ICONS.starOff}</i>`).join("");
  $("seWhy").textContent = won ? "" : S.reason;
  $("seBody").innerHTML = stageEndHtml(S.def, S.stars, won, r.report ?? null);
  const nx = nextStage(S.def.id);
  const canNext = won && !!nx;
  $("seNextB").hidden = !canNext;
  $("seNextB").textContent = "Màn tiếp";
  $("seNextB").onclick = () => nx && toMap(nx.id);
  $("seAgainB").onclick = () => startStage(S.def.id);
  const adB = $("seAdB") as HTMLButtonElement;
  adB.hidden = !profile.adBonus || profile.meta.daily.ads >= ADS.dailyLimit;
  adB.textContent = profile.noAds ? "Nhận thêm một lần thưởng" : "Nhân đôi thưởng (xem quảng cáo)";
  adB.onclick = async () => {
    adB.disabled = true;
    const ok = profile.noAds || (await showRewarded("double"));
    if (ok) {
      const B = profile.adBonus;
      const r = runCommand({ t: "adBonus" });
      if (r.ok && B) hud.toast(`Nhân đôi: +${B.gold} vàng${B.wood ? ` +${B.wood} carbon` : ""}${B.iron ? ` +${B.iron} thép` : ""}`, 2);
      adB.hidden = true;
    }
    adB.disabled = false;
  };
  $("stageEndO").hidden = false;
  if (won) {
    sfx.level();
    [0, 1, 2].forEach((i) => S.stars[i] && setTimeout(() => sfx.card(), 250 * i + 200));
    // mời cài vào màn hình chính sau màn thắng đầu tiên (không chặn lúc mới vào game)
    if (!isStandalone() && !loadText("installAsked")) {
      saveText("installAsked", "1");
      setTimeout(() => mode === "end" && showInstall(), 1600);
    }
  } else sfx.horn(0.8);
}

/** Hết trận thử thách: cộng thưởng qua lệnh finishTrial, nút đánh tiếp theo từng chế độ. */
function showTrialEnd(): void {
  const S = state.stage!, won = S.result === "won", id = S.def.id, before = profile.meta.trials.rank;
  const r = runCommand({ t: "finishTrial", result: stageResult(state), score: S.score, wave: S.progress });
  const T = profile.meta.trials;
  $("seH").textContent = id.startsWith("dg-gold") ? "Hết giờ!" : won ? `Thắng! ${S.def.name}` : `Thua: ${S.def.name}`;
  $("stageEndO").classList.toggle("won", won);
  $("seStars").innerHTML = "";
  $("seWhy").textContent = won ? "" : S.reason;
  $("seBody").innerHTML = trialEndHtml(state, r.report ?? null, before, T.rank, KIT) + gearDropHtml(r.report ?? null);
  const next = $("seNextB"), again = $("seAgainB");
  trialBackButton(id.startsWith("dg-") ? "dungeon" : id.startsWith("tw-") ? "tower" : id.startsWith("bh-") ? "bosshunt" : "arena");
  const f = Number(id.slice(3));
  next.hidden = !(id.startsWith("tw-") && won && f < TOWER_FLOORS);
  next.textContent = `Lên tầng ${f + 1}`;
  next.onclick = () => startStage(`tw-${f + 1}`);
  // đấu trường thắng rồi thì về bảng chọn đối thủ mới; còn lại cho đánh lại nếu còn lượt
  again.hidden = (id.startsWith("ar-") && won) || (id.startsWith("tw-") && won) || !!trialBlock(id);
  again.onclick = () => startStage(id);
  $("stageEndO").hidden = false;
  if (won) sfx.level();
  else sfx.horn(0.8);
}

function newRun(endless: boolean): void {
  if (needStarter(() => newRun(endless))) return;
  recorder = null;
  state = createGame({ seed: (Math.random() * 1e9) | 0, endless, loadout: loadoutFromProfile(profile) });
  view.titleFocus = null;
  view.setWorld(state, profile.buildings);
  snapshot();
  input.clear();
  hideOverlays();
  hud.clearToasts();
  mode = "play";
  lastStars = 0;
  hud.show(true);
  hud.setSignature(state.loadout.signature);
  hud.setUltimate(state.baseCls.ultimate ?? null);
  input.signature = state.loadout.signature;
  hud.toast(endless ? "Vùng lặng: không đồng hồ, không đội tuần tra (luyện tập)" : "Xuất kích! Kiếm rương ở các trạm", 2.6);
  sfx.bell();
}

function toTitle(): void {
  mode = "title";
  hud.show(false);
  hideOverlays();
  mountScene(document.querySelector<HTMLElement>("#titleO .scene")!);
  $("titleO").hidden = false;
  $("bestT").textContent = profile.best ? `Kỷ lục: ${profile.best} vàng · Thuyền trưởng cấp ${profile.captain.level}` : "";
}

function toHub(): void {
  if (needStarter(toHub)) return;
  mode = "hub";
  runCommand({ t: "dailyCheck", date: localDate() });
  titleWorld();
  hud.show(false);
  hideOverlays();
  $("homeO").hidden = false;
  $("hubMsg").textContent = "";
  hub.sheet = null;
  hub.render();
  updateInstall();
}

/** Nút cài app trên đảo và trong bảng cài đặt: hiện khi máy cài được mà chưa cài. */
function updateInstall(): void {
  const can = canInstall();
  $("installB").hidden = !can;
  $("setInstB").hidden = !can;
  $("setFsB").hidden = !fullscreenAvailable();
}

function showEnd(): void {
  mode = "end";
  hideOverlays();
  let report: RunReport | null = null;
  const before = profile.best;
  if (!state.endless) report = runCommand({ t: "finishRun", result: runResult(state) }).report ?? null;
  const g = state.stats.gold;
  const rank = g >= 1500 ? ["Huyền thoại không gian khơi", "Cờ vàng"] : g >= 700 ? ["Thuyền trưởng gan dạ", "Cờ bạc"] : ["Phi hành đoàn tập sự", "Cờ đồng"];
  $("endH").textContent = rank[0]!;
  const S = state.stats;
  const rows: [string, string | number][] = [
    ["Tàu buôn bị cướp", S.sunkMerchants],
    ["Tàu tuần tra bị hạ", S.sunkNavy],
    ...(S.sunkAdmiral ? ([["Đô đốc Sắt", "đã bị hạ"]] as [string, string][]) : []),
    ...(S.krakenKilled ? ([["Quái Xúc Tu Vực Thẳm", "đã hạ"]] as [string, string][]) : []),
    ...(S.treasures ? ([["Kho báu bí mật", S.treasures]] as [string, number][]) : []),
    ["Chuyến hàng lớn nhất", `${S.biggestHaul} món`],
    ["Hàng mất trong không gian", `${S.lostCargo} món`],
    ["Số lần nổ tàu", S.timesSunk],
    ["Truy nã cao nhất", `${S.wantedPeak} sao`],
    ["Cấp trong chuyến", state.level],
  ];
  $("endTb").innerHTML = rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("");
  $("endR").innerHTML = endReport(state, report);
  $("endG").textContent = `${g} vàng`;
  $("endN").textContent = (report?.best ? "Kỷ lục mới! · " : before ? `Kỷ lục: ${Math.max(before, profile.best)} vàng · ` : "") + rank[1];
  hud.show(false);
  $("endO").hidden = false;
  sfx.bell();
}

function togglePause(): void {
  if (coop?.ls) {
    hud.toast("Đang chơi chung: không tạm dừng được", 1.4);
    return;
  }
  if (mode === "play") {
    mode = "pause";
    $("pauseC").innerHTML = state.stage ? `<p>${state.stage.def.chapter ? `${state.stage.def.id} ` : ""}${state.stage.def.name}: ${goalLine(state.stage.def.id)}</p>` : "";
    $("quitB").textContent = state.stage ? "Rút lui (thua màn)" : "Kết thúc chuyến";
    $("pauseO").hidden = false;
  } else if (mode === "pause") {
    mode = "play";
    $("pauseO").hidden = true;
  }
}

// ---------------- thẻ lên cấp, tàu buôn ----------------

/** Gọi một hành động ngoài bước mô phỏng rồi xử lý ngay các sự kiện nó sinh ra. */
function act<T>(f: () => T): T {
  const n = state.events.length;
  const r = f();
  handleEvents(state.events.slice(n));
  return r;
}

function pickCard(i: number): void {
  if (mode !== "play" || !state.choice) return;
  unlockAudio();
  if (coop?.ls) {
    if (coop.role === "host") coop.ls.action("card", i);
    else hud.toast("Chủ phòng chọn thẻ cho cả đội", 1.4, true);
    return;
  }
  recorder?.action("card", i);
  if (act(() => chooseCard(state, i))) sfx.card();
}

function openTrade(): void {
  if (mode !== "play" || coop?.ls) return;
  mode = "trade";
  $("tradeO").hidden = false;
  renderTrade();
}

function renderTrade(): void {
  showTrade(state, (i) => {
    recorder?.action("buy", i);
    const why = act(() => buyOffer(state, i));
    if (why) hud.toast(why, 1.6, true);
    else sfx.coin();
    renderTrade();
  });
}

function closeTrade(): void {
  if (mode !== "trade") return;
  mode = "play";
  $("tradeO").hidden = true;
}

// ---------------- sự kiện lõi → hình, tiếng, chữ ----------------

/** Máy này là khách trong trận chơi chung (lái tàu đồng đội). */
const isGuest = (): boolean => !!coop?.ls && coop.role === "guest" && !!state.ally;
/** Tàu của máy này. */
const myShip = (): Ship => (isGuest() ? state.ally! : state.player);

const LOOT_TEXT: Record<string, string> = { chest: "+1 rương", crate: "+1 thùng", ironbox: "+1 hòm thép", map: "+1 mảnh bản đồ", pearl: "+1 Ngọc Tinh Linh", shard: "+1 mảnh bản vẽ" };

function handleEvents(events: GameEvent[]): void {
  const p = myShip();
  for (const e of events) {
    switch (e.type) {
      case "ult":
        view.ultStart(e.ult, e.x, e.z, e.pts, e.ally);
        ({ chain: sfx.zap, beam: sfx.beam, meteor: sfx.meteor, hole: sfx.hole })[e.ult]();
        hud.toast(`${ULT_INFO[e.ult].name}!`, 1.2);
        break;
      case "ultReady":
        if (e.ally !== isGuest()) break;
        sfx.ultReady();
        hud.toast("Tuyệt kỹ đã đầy năng lượng", 1.4);
        break;
      case "shield": {
        const sh = state.ships.find((o) => o.id === e.shipId);
        view.shieldFx(e.x, e.z, (sh?.cls.radius ?? 1) * 1.45, e.what);
        if (e.shipId === p.id) {
          if (e.what === "break") {
            sfx.shieldBreak();
            hud.toast("Khiên vỡ! Trúng đạn giờ sẽ rơi hàng", 1.4, true);
          } else if (e.what === "up") sfx.shieldUp();
          else sfx.shieldHit();
        }
        break;
      }
      case "hazard": {
        const nm = HAZARD_INFO[e.hazard].name;
        if (e.hazard === "meteors") hud.toast(`${nm}! Tránh các vòng đỏ`, 1.8, true);
        else if (e.what === "warn") {
          hud.toast(`${nm} sắp tới: khiên sẽ tắt`, 2, true);
          sfx.horn(0.8);
        } else if (e.what === "start") {
          hud.toast(`${nm}! Khiên tắt`, 1.8, true);
          sfx.thunder();
        } else hud.toast("Hết bão, khiên hồi lại", 1.4);
        break;
      }
      case "launch":
        view.pulse(e.x, e.z, 1.3, 0xff4a5a, 0.4);
        sfx.swivel();
        break;
      case "reviveOffer":
        // chơi chung: chủ phòng hồi sinh luôn (không quảng cáo), khách chờ
        if (coop?.ls) {
          if (coop.role === "host") coop.ls.action("revive");
        } else showReviveOffer();
        break;
      case "strike":
        if (e.kind === "bolt") {
          view.boltFx(e.x, e.z, e.r);
          sfx.zap();
        } else {
          view.ultImpact(e.x, e.z, e.r);
          sfx.boom(0.6);
        }
        break;
      case "rivalHeal":
        view.pulse(e.x, e.z, 3, 0x7fe39a, 0.6);
        hud.toast("Đối thủ tự vá tàu!", 1.6, true);
        break;
      case "rivalUlt":
        view.pulse(e.x, e.z, 4, 0xff5a3c, 0.6);
        hud.toast(`Đối thủ dùng ${ULT_INFO[e.ult].name}!`, 1.6, true);
        sfx.horn(0.6);
        break;
      case "ringShrink":
        hud.toast("Vòng bão bắt đầu thu hẹp, vào phía trong!", 2.4, true);
        sfx.thunder();
        view.addShake(0.2);
        break;
      case "aim":
        if (Math.hypot(e.x - p.x, e.z - p.z) < 26) sfx.tick(true);
        break;
      case "rail":
        view.railFx(e.x, e.z, e.a, e.len, e.hit);
        sfx.beam();
        break;
      case "sweep":
        view.pulse(e.x, e.z, 4, 0xb48aff, 0.5);
        sfx.zap();
        break;
      case "bossFade":
      case "bossAppear": {
        const big = !!state.boss;
        view.ghostFx(e.x, e.z, big);
        if (big) sfx.horn(e.type === "bossFade" ? 0.55 : 0.75);
        break;
      }
      case "skill":
        if (e.skill === "bulwark" || e.skill === "anchor") sfx.shieldUp();
        else if (e.skill === "decoy") sfx.zap();
        else if (e.skill === "hook") sfx.hole();
        else if (e.skill === "fireraft") sfx.splash();
        else if (e.skill === "lance") sfx.beam();
        if (e.skill === "decoy") view.burst(p.x, p.z, 16, 0x5ff0ff);
        break;
      case "reflect":
        break;
      case "holoEnd":
        view.pulse(e.x, e.z, e.r, 0x5ff0ff, 0.5);
        view.burst(e.x, e.z, 26, 0x5ff0ff);
        sfx.zap();
        break;
      case "bribed":
        view.burst(p.x, p.z, 26, 0xffd84a);
        view.pulse(p.x, p.z, BALANCE.skills.bribe.radius, 0xffd84a, 0.7);
        sfx.coin();
        setTimeout(() => sfx.coin(), 110);
        hud.toast(e.n ? `Mua chuộc ${e.n} tàu: chúng ngừng bắn` : "Đút lót xong: bớt một sao truy nã", 1.8, true);
        break;
      case "steal":
        view.burst(e.tx, e.tz, 14, 0x7affc8);
        break;
      case "pylons":
        view.addShake(0.35);
        sfx.thunder();
        hud.toast(e.up ? "Trụ khiên dựng lại! Phá trụ lần nữa" : "Khiên sụp! Đánh thẳng vào thân pháo đài", 2.6, true);
        break;
      case "fire": {
        if (e.weaponId === "swivel_gun" || e.weaponId === "spirit_flame") sfx.swivel();
        else if (e.weaponId === "sea_mine") sfx.splash();
        else {
          const d = Math.hypot(e.x - p.x, e.z - p.z);
          sfx.boom(Math.max(0.15, 1 - d / 30));
          const s = view.project(e.x, 0, e.z), c = view.project(e.x + Math.sin(e.a), 0, e.z + Math.cos(e.a));
          if (e.faction === "player" || d < 12) {
            view.spawnFx("muzzle", e.x, 1.1, e.z, c.x < s.x);
            view.muzzleSmoke(e.x, e.z, e.a, e.faction === "player");
          }
          if (e.faction === "player") view.addShake(0.08);
        }
        break;
      }
      case "hit": {
        // khói nổ lớn chỉ cho đòn chí mạng; đòn thường: chớp lửa + mảnh gỗ, không che mất tàu
        if (e.crit && e.shipId !== p.id) view.spawnFx("explosion", e.x, 0.5, e.z);
        view.hitFx(e.x, e.z, e.crit, e.faction === "player");
        sfx.wood();
        const s = view.project(e.x, 1.2, e.z);
        if (e.shipId === p.id) {
          hud.floatText(s.x, s.y, `-${e.damage}`, "hurt");
          hud.hurt();
          view.addShake(0.3);
          sfx.hurt();
        } else if (e.crit) hud.floatText(s.x, s.y, String(e.damage), "crit", "CHÍ MẠNG");
        else hud.floatText(s.x, s.y, String(e.damage), "dmg");
        break;
      }
      case "boom":
        view.spawnFx("bigExplosion", e.x, 0.4, e.z);
        view.pulse(e.x, e.z, e.r, 0xffa040, 0.45);
        sfx.boom(Math.max(0.2, 1 - Math.hypot(e.x - p.x, e.z - p.z) / 30));
        break;
      case "splash":
        view.fizzle(e.x, e.z);
        if (Math.hypot(e.x - p.x, e.z - p.z) < 14) sfx.splash();
        break;
      case "sunk": {
        view.spawnFx("bigExplosion", e.x, 0.4, e.z);
        view.addShake(0.25);
        const s = state.ships.find((o) => o.id === e.shipId);
        if (s && s === state.ally) {
          if (isGuest()) {
            hud.clearToasts();
            hud.sunk(state.allyRespawn, 0);
            sfx.horn(0.9);
          } else hud.toast(`${coop?.peer?.name ?? "Đồng đội"} nổ tung, trở lại sau ${Math.ceil(state.allyRespawn)} giây`, 2.4, true);
        } else if (e.faction === "merchant") hud.toast("Cướp được tàu buôn!");
        else if (s?.cls.id === "navy_admiral") hud.toast("Đô đốc Sắt đã bị hạ! Chiến lợi phẩm lớn", 3, true);
        else if (e.faction === "navy" && s && !s.attach && s.cls.id !== "ghost_decoy" && s.cls.id !== "fighter") hud.toast(`Bắn hạ ${s.cls.name}!`);
        else if (e.faction === "trader") hud.toast("Tàu buôn lưu động nổ tung, hàng trôi khắp nơi!");
        else if (s?.cls.id === "tentacle") hud.toast("Chặt đứt một xúc tu!", 1.4);
        break;
      }
      case "load":
      case "pickup": {
        sfx.load();
        const s = view.project(p.x, 2, p.z);
        hud.floatText(s.x, s.y, e.type === "load" ? "+1 rương" : (LOOT_TEXT[e.kind] ?? "+1 món"));
        break;
      }
      case "bank": {
        sfx.coin();
        const s = view.project(p.x, 2 + state.cargo.length * 0.5, p.z);
        hud.floatText(s.x, s.y, `+${e.gold}`);
        break;
      }
      case "haul":
        if (e.bonus > 0) hud.toast(`Chuyến ${e.count} món! Thưởng +${e.bonus}`, 2.4, true);
        break;
      case "drop":
        hud.toast("Trúng đạn! Rơi mất một món", 1.6);
        break;
      case "full":
        hud.toast("Lưng tàu đầy! Về Hang ổ cất vàng", 1.6);
        break;
      case "levelup":
        sfx.level();
        break;
      case "navy":
        sfx.bell();
        hud.toast("Đội tuần tra xuất hiện!", 2);
        break;
      case "wanted":
        if (e.stars > lastStars) {
          hud.toast(e.stars >= 3 ? "Truy nã 3 sao! Đội tuần tra săn lùng gắt" : `Truy nã ${e.stars} sao: thêm tàu tuần tra`, 2.4, true);
          sfx.bell();
        } else hud.toast(e.stars ? `Truy nã giảm còn ${e.stars} sao` : "Hết bị truy nã", 2);
        lastStars = e.stars;
        break;
      case "admiral":
        sfx.horn(0.8);
        view.addShake(0.2);
        hud.toast("Đô đốc Sắt xuất kích săn bạn!", 3, true);
        break;
      case "playerSunk":
        if (isGuest()) {
          hud.toast(`${coop?.peer?.name ?? "Chủ phòng"} nổ tung, trở lại sau ${Math.ceil(e.seconds)} giây`, 2.4, true);
          break;
        }
        hud.clearToasts();
        hud.sunk(e.seconds, e.lost);
        sfx.horn(0.9);
        break;
      case "respawn":
        if (isGuest()) break;
        sfx.bell();
        hud.toast(`Tàu mới xuất kích! Miễn thương ${BALANCE.respawn.invuln} giây`, 1.8, true);
        break;
      case "rock":
        hud.toast("Đâm vào đá!", 1.2);
        break;
      case "whaleWarn":
        sfx.horn(1.2);
        hud.toast("Cá voi sao trồi lên! Sóng xung kích sắp tới: giảm ga để giữ hàng", 3, true);
        break;
      case "whaleWave":
        view.addShake(0.15);
        sfx.splash();
        break;
      case "whaleHit":
        if (e.dropped) {
          view.addShake(0.3);
          hud.toast("Sóng xung kích hất rơi một món!", 2, true);
        } else hud.toast("Giữ hàng an toàn", 1.4);
        break;
      case "trader":
        sfx.bell();
        hud.toast("Tàu buôn lưu động vừa ghé gần đây!", 2.6, true);
        break;
      case "traderOpen":
        openTrade();
        break;
      case "traderLeft":
        hud.toast("Tàu buôn lưu động đã rời đi", 2);
        break;
      case "robbed":
        sfx.bell();
        hud.toast("Cướp tàu buôn! +1 sao truy nã, đội tuần tra tới hộ tống", 3, true);
        break;
      case "trade":
        hud.toast(`Đã mua: ${e.name}`, 1.6);
        break;
      case "mapPiece":
        hud.toast(`Mảnh bản đồ kho báu ${e.have}/${e.need}`, 2, true);
        break;
      case "treasureMap":
        sfx.bell();
        hud.toast("Bản đồ đủ mảnh! Kho báu bí mật hiện trên một bãi đá", 3, true);
        break;
      case "dug":
        sfx.coin();
        setTimeout(() => sfx.coin(), 120);
        view.pulse(e.x, e.z, 3.2, 0xffd166, 0.8);
        view.spawnFx("explosion", e.x, 0.6, e.z);
        hud.toast("Đào được kho báu! Rương vàng lên lưng tàu", 2.6, true);
        break;
      case "krakenLair":
        sfx.horn(0.7);
        hud.toast("Vực Thẳm mở ra... có thứ gì đó dưới đáy không gian", 3, true);
        break;
      case "krakenWake":
        sfx.horn(0.6);
        view.addShake(0.5);
        hud.toast("QUÁI XÚC TU THỨC GIẤC! Né vùng đỏ, bắn đứt xúc tu", 3, true);
        break;
      case "krakenPhase":
        sfx.horn(0.55);
        view.addShake(0.45);
        hud.toast("Quái Xúc Tu lộ đầu! Xoáy hấp dẫn đang kéo tàu vào", 3, true);
        break;
      case "slam": {
        view.stardust(e.x, 0.6, e.z, 24, 0xa070ff);
        view.pulse(e.x, e.z, BALANCE.kraken.slamRadius * 1.3, 0xffffff, 0.5);
        const d = Math.hypot(e.x - p.x, e.z - p.z);
        sfx.slam(Math.max(0.2, 1 - d / 25));
        if (e.hit) view.addShake(0.45);
        break;
      }
      case "krakenDead":
        view.spawnFx("bigExplosion", e.x, 0.8, e.z);
        view.pulse(e.x, e.z, 7, 0xffd166, 1.2);
        view.addShake(0.6);
        sfx.level();
        hud.toast("Hạ được Quái Xúc Tu Vực Thẳm!", 3.5, true);
        break;
      case "blueprint":
        sfx.level();
        hud.toast(`Nhận bản vẽ ${WEAPONS[e.weaponId]?.name ?? ""}!`, 2.6, true);
        break;
      case "wave":
        sfx.horn(0.9);
        if (state.stage?.def.kind === "boss") {
          const id = state.stage.def.waves?.[e.n - 1]?.[0] ?? "";
          hud.toast(e.n === 1 ? `${SHIPS[id]?.name ?? "Boss"} xuất hiện!` : "Viện binh tới!", 2.6, true);
        } else if (state.stage?.def.kind === "duel" || state.stage?.def.kind === "goldrush") break;
        else hud.toast(e.n === e.total ? `Đợt cuối ${e.n}/${e.total}!` : e.total ? `Đợt ${e.n}/${e.total} tới!` : `Đợt ${e.n} tới!`, 2.4, true);
        break;
      case "towerDown":
        view.addShake(0.35);
        hud.toast(e.left ? `Phá một tháp pháo! Còn ${e.left}` : "Phá hết tháp pháo!", 2, true);
        break;
      case "goalUp":
        if (state.stage?.def.kind === "raid" && e.progress < e.goal) hud.toast(`Chở về ${e.progress}/${e.goal} món`, 1.2);
        break;
      case "stageEnd":
        hud.clearToasts();
        hud.toast(e.won ? "THẮNG!" : e.reason === "Hết giờ" ? "Hết giờ!" : "Thua màn", 2.2, true);
        if (e.won) sfx.level();
        break;
      case "end":
        if (coop?.ls) showCoopEnd();
        else if (state.stage) showStageEnd();
        else showEnd();
        break;
      default:
        break;
    }
  }
}

// ---------------- nút giao diện ----------------
$("startB").onclick = () => {
  unlockAudio();
  toWorld();
};
$("easyB").onclick = () => {
  unlockAudio();
  newRun(true);
};
$("hubB").onclick = () => {
  unlockAudio();
  toHub();
};
$("sailB").onclick = () => sail(currentStage(profile));
$("seHomeB").onclick = () => {
  if (coop && !coop.ls) {
    coopLeave();
    $("seAgainB").hidden = false;
  }
  toHub();
};
$("hubBackB").onclick = toTitle;
// bảng cài đặt trên đảo: âm thanh, toàn màn hình, cài app, về màn đầu
$("setB").onclick = () => {
  const P = $("setP");
  P.hidden = !P.hidden;
  $("setSndB").textContent = `Âm thanh: ${audioOn() ? "bật" : "tắt"}`;
  updateInstall();
};
$("setSndB").onclick = () => {
  setAudio(!audioOn());
  runCommand({ t: "setSound", on: audioOn() });
  $("setSndB").textContent = `Âm thanh: ${audioOn() ? "bật" : "tắt"}`;
  $("sndB").textContent = `Âm thanh: ${audioOn() ? "bật" : "tắt"}`;
};
$("coopSideB").onclick = () => {
  $("coopO").hidden = false;
  if (!coop) coopStatus("Tạo phòng rồi gửi mã cho bạn, hoặc nhập mã phòng của bạn rồi bấm Vào phòng.");
};
$("coopNewB").onclick = () => void coopOpen("host", roomCode());
$("coopJoinB").onclick = () => {
  const code = ($("coopCode") as HTMLInputElement).value.trim().toUpperCase();
  if (/^[A-Z]{4}$/.test(code)) void coopOpen("guest", code);
  else coopStatus("Mã phòng gồm 4 chữ cái.");
};
$("coopGoB").onclick = () => coopGo();
$("coopCloseB").onclick = () => {
  $("coopO").hidden = true;
};
$("noAdsB").onclick = async () => {
  if (profile.noAds) {
    say("Đã có gói bỏ quảng cáo");
    return;
  }
  const r = await buyNoAds();
  if (r === "ok") runCommand({ t: "setNoAds", on: true }, "Đã bỏ quảng cáo. Cảm ơn bạn!");
  else say(r === "web" ? `Gói bỏ quảng cáo (${ADS.noAdsPrice}) mua trong app trên điện thoại.` : "Chưa mua được, thử lại sau.");
};
const musText = (): string => `Nhạc: ${musicEnabled() ? "bật" : "tắt"}`;
$("setMusB").textContent = $("musB").textContent = musText();
$("setMusB").onclick = $("musB").onclick = () => {
  unlockAudio();
  setMusic(!musicEnabled());
  runCommand({ t: "setMusic", on: musicEnabled() });
  $("setMusB").textContent = $("musB").textContent = musText();
};
$("setFsB").onclick = () => {
  $("setP").hidden = true;
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  else enterFullscreen();
};
$("installB").onclick = $("setInstB").onclick = () => {
  $("setP").hidden = true;
  showInstall(true);
};
initPwa(updateInstall);
$("againB").onclick = () => newRun(state.endless);
$("toHubB").onclick = toHub;
$("resB").onclick = togglePause;
$("pauseB").onclick = togglePause;
$("quitB").onclick = () => {
  $("pauseO").hidden = true;
  recorder?.action("quit");
  endRun(state);
  if (state.stage) showStageEnd();
  else showEnd();
};
$("leaveB").onclick = closeTrade;
$("robB").onclick = () => {
  recorder?.action("rob");
  act(() => robTrader(state));
  closeTrade();
};
$("sndB").textContent = `Âm thanh: ${audioOn() ? "bật" : "tắt"}`;
$("sndB").onclick = () => {
  setAudio(!audioOn());
  runCommand({ t: "setSound", on: audioOn() });
  $("sndB").textContent = `Âm thanh: ${audioOn() ? "bật" : "tắt"}`;
};
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (mode === "play" && state.choice && k >= "1" && k <= "4") {
    pickCard(Number(k) - 1);
    return;
  }
  if (mode === "trade" && (k === "escape" || k === "enter")) {
    closeTrade();
    return;
  }
  if ((k === "escape" || k === "p") && (mode === "play" || mode === "pause")) togglePause();
  if ((k === "r" || (k === "4" && !state.choice)) && mode === "play") useUltNow();
});
// cuộc gọi, chuyển app, khoá máy: tự tạm dừng
document.addEventListener("visibilitychange", () => {
  if (document.hidden && mode === "play") togglePause();
});
addEventListener("resize", () => view.resize());

// ---------------- vòng lặp ----------------
let acc = 0;
let last = performance.now();
const DT = BALANCE.fixedDt;

/** Bài nhạc theo màn hình đang mở: màn đầu, trạm nhà, vùng của màn đang chơi, boss khi boss đã ra. */
function moodNow(): Mood | null {
  if (mode === "title" || mode === "starter") return "title";
  if (mode === "hub" || mode === "world" || mode === "map") return "hub";
  const S = state.stage;
  if ((S?.def.kind === "boss" && S.wave >= 0) || (state.happen.kraken && state.happen.kraken.phase >= 2 && state.happen.kraken.phase < 4)) return "boss";
  return `r${S ? (regionOfChapter(S.def.chapter)?.id ?? 1) : 1}` as Mood;
}

function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  playMusic(moodNow());
  if (mode !== "play") sfx.engineOff();
  if (mode === "play" && coop?.ls) coopFrame(dt);
  else if (mode === "play") {
    // đang chọn thẻ: thời gian chậm lại nhưng vẫn lái được
    acc += dt * (state.choice ? CARD_RULES.slowMo : 1);
    while (acc >= DT) {
      acc -= DT;
      snapshot();
      const inp = quantize(input.read());
      recorder?.input(inp);
      step(state, inp, DT);
      handleEvents(state.events);
      if (mode !== "play") break;
    }
  } else if (mode === "starter") {
    // màn chọn tàu đầu: thế giới 3D vẫn chạy, tàu đang xem đứng ở bến
    acc += dt;
    while (acc >= DT) {
      acc -= DT;
      snapshot();
      step(state, emptyInput(), DT);
    }
  }
  if (mode === "play") {
    const me = myShip();
    sfx.engine(me.sinking > 0 || !me.alive ? 0 : me.v / Math.max(1, me.cls.maxSpeed));
    if (state.choice !== shownChoice) {
      shownChoice = state.choice;
      showChoice(state.choice, pickCard);
      input.cardKeys = !!state.choice;
    }
  }
  // màn đầu, đảo nhà, hải đồ, bản đồ chương là tranh 2D phủ kín: không vẽ cảnh 3D phía sau (đỡ tốn pin)
  const flat = !force3d && (mode === "title" || mode === "hub" || mode === "world" || mode === "map");
  if (!flat) {
    const alpha = mode === "play" || mode === "starter" ? acc / DT : 1;
    view.lowerPlayer = mode === "play" && !!state.choice;
    view.render(state, prev, alpha, mode === "pause" || mode === "trade" ? 0 : dt * (mode === "play" && state.choice ? CARD_RULES.slowMo : 1), mode === "pause" || mode === "trade" ? 0 : dt);
  }
  if (mode === "play" || mode === "trade") {
    updateQuestHud(dt);
    hud.update(state, dt, (x, y, z) => view.project(x, y, z), myShip());
  }
  requestAnimationFrame(frame);
}
toTitle();
requestAnimationFrame(frame);

// Dùng cho tools/visual-check.mjs và tools/ui-check.mjs
Object.assign(window, {
  __rdl: {
    get state() {
      return state;
    },
    get mode() {
      return mode;
    },
    get profile() {
      return profile;
    },
    get drawCalls() {
      return view.drawCalls;
    },
    get view() {
      return view;
    },
    start: (endless = false) => {
      if (!profile.ship) runCommand({ t: "chooseStarter", ship: "sloop" });
      newRun(endless);
    },
    /** Kiểm thử: ra khơi một màn (mặc định màn đang tới). */
    stage: (id?: string) => {
      if (!profile.ship) runCommand({ t: "chooseStarter", ship: "sloop" });
      startStage(id ?? currentStage(profile));
    },
    map: () => toMap(),
    /** Kiểm thử: mở mọi màn tới trước màn này (gắn 2 sao). */
    unlock: (id: string) => {
      for (const d of STAGES) {
        if (d.id === id) break;
        profile.campaign.stars[d.id] ??= 2;
      }
    },
    /** Kiểm thử: chạy nhanh trận thêm một số giây (không vẽ), dừng sớm khi điều kiện đúng. */
    fast: (sec: number, until?: (s: GameState) => boolean) => {
      for (let i = 0; i < sec * 30 && mode === "play" && !until?.(state); i++) {
        snapshot();
        const inp = quantize(emptyInput());
        recorder?.input(inp);
        step(state, inp, DT);
        handleEvents(state.events);
      }
      return state.t;
    },
    /** Kiểm thử: thả một tàu (theo id dòng tàu) cạnh tàu ta; mẫu hạm kèm khoang phóng. */
    spawnNear: (id: string, dx = 8, dz = 6) => {
      const s = spawnShip(state, SHIPS[id]!, [state.player.x + dx, state.player.z + dz]);
      if (s.cls.carrier) spawnCarrier(state, s);
      return s.id;
    },
    /** Kiểm thử: đổi hiểm họa của trận đang chơi. */
    hazard: (id: Parameters<typeof setupHazard>[1]) => setupHazard(state, id),
    world: () => toWorld(),
    /** Kiểm thử: chạy lại nhật ký đầu vào của màn vừa xong, so dấu vân tay trận. */
    verifyReplay: () => {
      if (!lastReplay) return null;
      const st = replay(lastReplay);
      return { ok: stateHash(st) === lastReplay.hash, steps: lastReplay.steps, frames: lastReplay.frames.length, actions: lastReplay.actions.length, size: JSON.stringify(lastReplay).length };
    },
    /** Kiểm thử: chọn tàu đầu (bỏ qua màn chọn tàu). */
    choose: (id: string) => {
      runCommand({ t: "chooseStarter", ship: id });
      if (mode === "starter") toTitle();
    },
    /** Kiểm thử: chạy một lệnh hồ sơ. */
    cmd: (c: Command) => runCommand(c),
    hub: () => toHub(),
    /** Kiểm thử: ẩn màn 2D, vẽ cảnh 3D phía sau (đảo Hang ổ với công trình). */
    show3d: () => {
      hideOverlays();
      force3d = true;
    },
    pick: (i: number) => pickCard(i),
    trade: () => openTrade(),
    end: () => {
      endRun(state);
      showEnd();
    },
    /** Kiểm thử (tools/gallery.mjs): dữ liệu tàu và sinh tàu ở vị trí cho trước. */
    ships: SHIPS,
    spawn: (cls: ShipClassDef, x: number, z: number) => spawnShip(state, cls, [x, z]),
    /** Kiểm thử: lên cấp ngay (mở bảng chọn thẻ). */
    levelUp: () => {
      state.pendingLevels++;
      act(() => openChoice(state));
    },
    /** Kiểm thử: cho tài nguyên để mở khoá Hang ổ. */
    grant: (gold = 5000, wood = 100, iron = 100, pearls = 10, shards = 12) => {
      profile.res.gold += gold;
      profile.res.wood += wood;
      profile.res.iron += iron;
      profile.res.pearls += pearls;
      profile.res.shards += shards;
      saveProfile();
      if (mode === "hub") hub.render();
    },
  },
});
