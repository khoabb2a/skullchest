import "@fontsource/vt323/latin-400.css";
import "@fontsource/vt323/latin-ext-400.css";
import "@fontsource/vt323/vietnamese-400.css";
import "./style.css";
import "./ui/hub.css";
import "./ui/hd.css";
import { audioOn, setAudio, sfx, unlockAudio } from "./audio/sfx";
import { musicEnabled, playMusic, setMusic, type Mood } from "./audio/music";
import { chooseCard, openChoice } from "./core/cards";
import { createGame, endRun, spawnShip, step, useSkill } from "./core/game";
import { buyOffer, robTrader } from "./core/happen";
import { applyCommand, dungeonRunsLeft, featureOpen, currentStage, loadoutFromProfile, parseProfile, runResult, stageResult, stageUnlocked, type Command, type CommandResult, type RunReport } from "./core/profile";
import { STAGES, nextStage, stageById } from "./data/stages";
import { currentQuest, questDone, questProgress, questTarget } from "./core/quests";
import { stageCounts } from "./core/result";
import { emptyInput, type GameEvent, type GameState, type Loadout, type PlayerInput, type Ship } from "./core/state";
import { combatPower } from "./core/power";
import { Playback, quantize, Recorder, replay, stateHash, type ReplayLog } from "./core/replay";
import { BALANCE } from "./data/balance";
import { BOSS_TITLE } from "./data/foes";
import { officer } from "./data/crew";
import { ULT, ULT_INFO } from "./data/ultimates";
import { HAZARD_INFO } from "./data/hazards";
import { ACHIEVEMENTS, ENDLESS } from "./data/meta";
import { ARENA, HUNTS, TOWER_FLOORS } from "./data/trials";
import { submitScore } from "./platform/leaderboard";
import { buyNoAds, showRewarded } from "./platform/ads";
import { ADS } from "./data/ads";
import { giveUp, reviveNow } from "./core/stage";
import { Lockstep, openTransport, roomCode, type CoopMsg, type Role, type Transport } from "./net/coop";
import { regionOfChapter } from "./data/regions";
import { useUltimate } from "./core/ultimate";
import { setupHazard } from "./core/hazard";
import { spawnCarrier } from "./core/carrier";
import { SHIPS } from "./data/ships";
import type { ShipClassDef } from "./data/types";
import { CARD_RULES } from "./data/upgrades";
import { WEAPONS } from "./data/weapons";
import { InputManager } from "./input/input";
import { loadNumber, loadText, saveText } from "./platform/storage";
import { GameView, type Snapshot } from "./render/view";
import { Bench, benchState, benchStep, deviceName } from "./platform/bench";
import { benchHtml, copyText } from "./ui/bench";
import { notePlay, playRows, playText, stamp } from "./platform/playlog";
import { Cine } from "./ui/cine";
import { Coach } from "./ui/coach";
import { Hud } from "./ui/hud";
import { HubScreen } from "./ui/hub";
import { bigStars, bindDrops, briefChips, currentChapter, endReport, goalText, MapScreen, showChoice, showStarter, showTrade, stageEndHtml, WorldScreen } from "./ui/screens";
import { trialEndLine, trialNote, type TrialTab } from "./ui/pages/trials";
import { chip, chips, esc, ic, short } from "./ui/kit";
import { dismissable, Pop } from "./ui/pop";
import { homeLive } from "./ui/live/home";
import { chapterLive, worldLive } from "./ui/live/maps";
import { titleLive } from "./ui/live/title";
import { warp } from "./ui/live/warp";
import { pic } from "./ui/pics";
import { shipArtName } from "./ui/shipArt";
import { mountScene } from "./ui/maps";
import { canInstall, enterFullscreen, fullscreenAvailable, initPwa, isStandalone, showInstall } from "./ui/pwa";
import { REGIONS } from "./data/regions";
import { big, LANG, switchLang } from "./i18n/lang";
import { crashed, fallBack, HD, watchCrash } from "./render/gfx";
import { placeHome } from "./ui/homeHd";
import { mountIconDefs } from "./ui/iconsHd";

if (HD) {
  document.documentElement.classList.add("hd");
  mountIconDefs();
}

// Vòng lặp: logic chạy bước cố định 30 lần/giây, phần vẽ nội suy theo tốc độ màn hình.
// Chế độ: màn đầu → Hang ổ (nâng cấp giữa các chuyến) → ra khơi (chọn thẻ thì thời gian chậm lại,
// cập mạn tàu buôn lưu động thì dừng để mua bán) → báo cáo cuối chuyến → Hang ổ.

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

// tiếng Anh: nạp bản dịch rồi dịch cả trang trước khi dựng gì (i18n/dom.ts); tiếng Việt là bản gốc, không phải làm gì
const speech = LANG === "vi" ? null : await (await import("./i18n/dom")).speak(LANG);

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

// nét cao không chạy được trên máy này (không dịch được shader, không mở được WebGL, sập nhiều lần) thì lùi về bản nhẹ
addEventListener("gfxfail", fallBack);
watchCrash();
function openView(): GameView {
  try {
    return new GameView($("game"));
  } catch (e) {
    fallBack();
    throw e;
  }
}
// để màn chờ kịp vẽ ra trước việc nặng (dịch shader, sinh vân bề mặt); trang mở ở nền không có khung hình nào thì đừng chờ mãi
if (HD) await new Promise<void>((go) => (requestAnimationFrame(() => setTimeout(go)), setTimeout(go, 150)));
const view = openView();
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
      hud.toast("Cập mạn tàu buôn để mua hàng", 2);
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
    if (msg) say(msg);
    if (r.ok && okMsg) sfx.coin();
  }
  if (mode === "hub" && homeKey() !== worldKey) titleWorld();
  return r;
}

/** Một dòng báo nhanh ở mép trên màn trạm / bản đồ (mua, nâng cấp, lý do không làm được). */
function say(msg: string): void {
  const e = $("hubMsg");
  e.textContent = "";
  void e.offsetWidth;
  e.textContent = msg;
  clearTimeout(msgTimer);
  msgTimer = window.setTimeout(() => ($("hubMsg").textContent = ""), 2200);
}

const coach = new Coach(profile);
const cine = new Cine();
/** Boss đã gặp trên máy này: lần sau màn ra mắt ngắn lại. */
const metBoss = new Set((loadText("bosses") ?? "").split(",").filter(Boolean));
let bossFell = { x: 0, z: 0 };
const isBoss = (s: Ship): boolean => !!s.cls.boss || !!s.cls.carrier || s.cls.ai === "twin" || s.cls.id === "navy_admiral" || s.cls.id === "kraken";

/** Chỗ boss đang đứng (boss đôi: giữa hai chiếc). */
function bossSpot(): { x: number; z: number } | null {
  const B = state.ships.filter((s) => s.sinking === 0 && isBoss(s)), K = state.happen.kraken;
  if (B.length) return { x: B.reduce((a, s) => a + s.x, 0) / B.length, z: B.reduce((a, s) => a + s.z, 0) / B.length };
  return K ? { x: K.x, z: K.z } : null;
}

function bossIntro(id: string): void {
  const met = metBoss.has(id);
  metBoss.add(id);
  saveText("bosses", [...metBoss].join(","));
  // đang chọn thẻ thì không giành màn hình: báo bằng chữ như thường
  if (state.choice) return hud.toast(`${SHIPS[id]?.name ?? "Boss"} xuất hiện!`, 2.6, true);
  cine.intro(SHIPS[id]?.name ?? "Boss", BOSS_TITLE[id] ?? "", bossSpot, met, !coop);
  sfx.bossIn();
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
  const atSea = !!q && !coach.leading && (q.where === "sea" || q.kind === "play" || (q.kind === "win" && q.stage === state.stage?.def.id));
  if (!q || !atSea) {
    hud.setQuest(null, false, null);
    return;
  }
  const prog = Math.min(q.n, questProgress(profile, q, stageCounts(state)));
  const done = prog >= q.n;
  hud.setQuest(q.n > 1 && !done ? `${q.short} · ${prog}/${q.n}` : q.short, done, done ? null : questTarget(state, q));
  if (done && questDoneId !== q.id) {
    questDoneId = q.id;
    hud.toast(`Xong: ${q.short}!`, 2, true);
    sfx.card();
  }
}
const map = new MapScreen(() => profile, (id) => sail(id), runCommand, () => toWorld());
const world = new WorldScreen(
  () => profile,
  (region, chapter) => toMap(undefined, region, chapter),
  () => toHub(),
);

/**
 * Xuất kích từ một nút người chơi vừa chạm: hiện màn chờ nhảy không gian rồi dựng trận phía sau.
 * Trên Android (trình duyệt) bật luôn toàn màn hình.
 */
function sail(id: string): void {
  if (warp.active) return;
  unlockAudio();
  enterFullscreen();
  const why = stageBlock(id), d = stageById(id);
  if (why !== null || !d) {
    if (why) say(why);
    return;
  }
  const S = profile.ships[profile.ship];
  warp.show(shipArtName(profile.ship, S?.level ?? 1, profile.meta.skins.on, S?.branch), `<b>${d.chapter ? `${d.id} · ` : ""}${esc(d.name)}</b><div class="tline">${briefChips(d)}</div><small>${esc(goalText(d))}</small>`);
  sfx.beam();
  // nhường một khung hình cho màn chờ kịp hiện, vì dựng bản đồ chiếm máy một nhịp
  if (warp.active) setTimeout(() => startStage(id), 40);
  else startStage(id);
}

/** Vì sao chưa vào được màn này ("" = khóa, không cần nhắc; null = vào được). */
function stageBlock(id: string): string | null {
  if (isTrial(id)) return trialBlock(id);
  const d = stageById(id);
  return !d || (d.kind === "endless" ? profile.captain.level < ENDLESS.unlock : !stageUnlocked(profile, id)) ? "" : null;
}

function homeKey(): string {
  const S = profile.ships[profile.ship];
  return `${profile.ship}|${S?.level ?? 0}|${Object.values(profile.buildings).join(",")}${HD ? `|${S?.branch ?? ""}|${profile.meta.skins.on}` : ""}`;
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
    hud.toast("Tuyệt kỹ chưa đầy", 1.4, true);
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
  Pop.close();
  for (const id of ["titleO", "starterO", "homeO", "hubO", "worldO", "mapO", "endO", "stageEndO", "pauseO", "tradeO", "installO", "setP", "coopO", "reviveO", "adO", "benchO"]) $(id).hidden = true;
  $("titleO").classList.remove("back");
  $("starterBox").innerHTML = $("hubBody").innerHTML = "";
  showChoice(null, pickCard);
  shownChoice = null;
  input.cardKeys = false;
}

/** Thế giới 3D nằm chờ sau các màn phẳng: tàu đang chọn đậu ở bến, công trình theo cấp. */
function titleWorld(): void {
  if (HD && homeState === state && worldKey === homeKey()) return;
  worldKey = homeKey();
  state = createGame({ seed: 1, endless: true, loadout: loadoutFromProfile(profile) });
  if (HD) {
    // nét cao: chính cảnh này là hình nền của màn đầu và trạm nhà, chỉ giữ tàu của mình
    state.ships = state.ships.filter((s) => s === state.player);
    // chỉ dựng những gì khung hình thấy được: trạm nhà và thiên thạch gần đó, bỏ những khối bị trạm lớn che (mở game nhanh hơn)
    const dx = (I: { x: number }): number => Math.abs(I.x - state.home.x), dz = (I: { z: number }): number => I.z - state.home.z;
    state.islands = state.islands.filter((I) => I.kind === "home" || (I.kind === "rock" && dx(I) < 26 && dz(I) > -24 && dz(I) < 12 && !(dx(I) < 15 && dz(I) > -17 && dz(I) < 3)));
    homeState = state;
    stageHome(0, true);
  } else view.titleFocus = { x: state.home.x, z: state.home.z };
  view.setWorld(state, profile.buildings, HD);
  snapshot();
}

let homeState: GameState | null = null;
let orbit = 2.2;
const shot = { x: 0, z: 0, w: 0 };

/**
 * Nét cao: khung hình và tàu cho màn đầu (tàu lượn quanh trạm, trạm lệch phải nhường chỗ cho tên game) và trạm nhà (tàu đậu góc dưới bên trái).
 * Trạm lớn trôi cao hơn mặt phẳng bay nên tâm khung hình nằm chếch về phía bắc.
 */
function stageHome(dt: number, snap = false): void {
  const H = state.home, P = state.player, asp = innerWidth / innerHeight, hub = mode === "hub";
  let w: number, x: number, z: number;
  orbit += dt * 0.16;
  state.stats.gold = profile.res.gold;
  if (hub) {
    w = Math.max(30, 16.3 * asp);
    x = H.x;
    z = H.z - 7.75;
    const c = view.groundAt(-0.385, -0.36, shot.w || w, asp);
    Object.assign(P, { x: x + c.x + Math.sin(orbit * 2.3) * 0.25, z: z + c.z + Math.cos(orbit * 1.7) * 0.2, a: 1.15 + Math.sin(orbit * 1.9) * 0.05, v: 1.2 });
  } else {
    const Rx = 16, Rz = 11;
    w = Math.max(35, 20.5 * asp);
    x = H.x - Math.max(0, w / 2 - 14.4); // mép phải của trạm sát mép phải màn hình
    z = H.z - 7.3;
    P.x = H.x + Math.cos(orbit) * Rx;
    P.z = H.z - 5.4 + Math.sin(orbit) * Rz;
    P.a = Math.atan2(-Math.sin(orbit) * Rx, Math.cos(orbit) * Rz);
    P.v = 5;
  }
  const k = snap || !shot.w ? 1 : Math.min(1, dt * 3.2);
  shot.w += (w - shot.w) * k;
  if (Math.abs(shot.w - w) < 0.02) shot.w = w;
  Object.assign(shot, { x, z });
  view.setShot({ ...shot }, snap);
  snapshot();
}

/** Lần đầu vào game: chọn tàu đầu trước khi xuất kích hoặc vào trạm (cảnh màn đầu vẫn chạy phía sau). */
function needStarter(then: () => void): boolean {
  if (profile.ship) return false;
  mode = "starter";
  hideOverlays();
  hud.show(false);
  $("titleO").hidden = false;
  $("titleO").classList.add("back");
  showStarter(
    () => {},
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

/**
 * Bản đồ chương: chọn màn để xuất kích. region: mở từ tinh đồ (chương cho trước, hoặc chương đang đi nếu thuộc vùng, không thì
 * chương đầu vùng). from: vừa thắng màn này, tàu trên bản đồ bay từ đó tới màn kế.
 */
function toMap(select?: string, region?: number, chapter?: number, from?: string): void {
  if (needStarter(() => toMap())) return;
  mode = "map";
  if (worldKey !== homeKey() || state.stage || !state.endless) titleWorld();
  hud.show(false);
  hideOverlays();
  $("mapO").hidden = false;
  const R = region ? REGIONS.find((r) => r.id === region) : undefined;
  const cur = currentChapter(profile);
  map.chapter = chapter ?? (R && !R.chapters.includes(cur) ? R.chapters[0]! : cur);
  map.render(select, from);
}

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
  view.setShot(null);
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
  hud.toast(`${def.id}: ${goalText(def)}`, 3, true);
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
  $("seH").textContent = won ? `Thắng ${S.def.id}!` : `Thua ${S.def.id}`;
  $("stageEndO").classList.toggle("won", won);
  $("seStars").innerHTML = "";
  $("seWhy").textContent = won ? "" : S.reason;
  endBody(stageEndHtml(S.def, r.report ?? null), r.report ?? null);
  $("seNextB").hidden = true;
  ($("seAdB") as HTMLButtonElement).hidden = true;
  $("seHomeB").hidden = false;
  $("seTrialB").hidden = true;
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
  const def = stageById(id), why = stageBlock(id);
  if (!def || why !== null) {
    if (why) say(why);
    return;
  }
  const seed = (Math.random() * 1e9) | 0;
  const loadout = loadoutFromProfile(profile);
  recorder = new Recorder(seed, id, loadout);
  state = createGame({ seed, loadout: structuredClone(loadout), stage: def });
  openBattle(goalText(def));
}

/** Dựng cảnh và HUD cho trận màn vừa tạo trong `state`. */
function openBattle(goal: string): void {
  view.titleFocus = null;
  view.setShot(null);
  view.setWorld(state, {});
  snapshot();
  input.clear();
  hideOverlays();
  hud.clearToasts();
  mode = "play";
  lastStars = 0;
  hud.show(true);
  // nhãn chữ trên nút kỹ năng chỉ hiện ở mấy cấp đầu, quen tay rồi thì chỉ còn biểu tượng
  $("hud").classList.toggle("novice", profile.captain.level < 3);
  hud.setSignature(state.loadout.signature);
  hud.setUltimate(state.baseCls.ultimate ?? null);
  input.signature = state.loadout.signature;
  hud.toast(goal, 2.6, true);
  sfx.bell();
  const q = currentQuest(profile);
  questDoneId = q && questDone(profile, q) ? q.id : "";
  questT = 0;
  coach.begin(state, profile.campaign.stars[state.stage!.def.id] === undefined);
  fpsT = fpsN = 0;
}

/** Thân bảng kết quả: các món rơi bấm được để xem chỉ số. */
function endBody(html: string, r: RunReport | null): void {
  $("seBody").innerHTML = html;
  bindDrops($("seBody"), r);
}

/** Chìm lần cuối: dừng trận, mời xem quảng cáo hồi sinh (đã mua gói bỏ quảng cáo thì hồi sinh luôn, không cần xem). */
function showReviveOffer(): void {
  mode = "revive";
  $("reviveB").innerHTML = `${ic(profile.noAds ? "heart" : "film")}Hồi sinh`;
  $("reviveB").setAttribute("aria-label", profile.noAds ? "Hồi sinh" : "Xem quảng cáo để hồi sinh");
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
  $("seH").textContent = best ? "Kỷ lục mới!" : "Vô tận";
  $("stageEndO").classList.toggle("won", best);
  $("seStars").innerHTML = "";
  $("seWhy").textContent = "";
  endBody(chips(chip("star", big(score), "điểm", "main"), chip("foe", wave, "đợt"), chip("trophy", short(profile.meta.endless.best), "kỷ lục")) + stageEndHtml(S.def, r.report ?? null), r.report ?? null);
  trialBackButton("endless");
  $("seAgainB").onclick = () => sail("endless");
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

/** Đo máy: dựng một trận đông, tàu tự lượn, đếm khung hình (platform/bench.ts). Đang đo thì tấm #benchRun phủ kín, chỉ bấm được nút dừng. */
let bench: Bench | null = null;
function runBench(): void {
  hub.close();
  recorder = null;
  state = benchState();
  view.titleFocus = null;
  view.setShot(null);
  view.setWorld(state, {});
  snapshot();
  input.clear();
  hideOverlays();
  hud.clearToasts();
  hud.setUltimate(state.baseCls.ultimate ?? null);
  hud.show(true);
  coach.rest();
  view.guide = null;
  view.arcHint = false;
  hud.guideMark = null;
  hud.lift = 0;
  mode = "play";
  acc = 0;
  bench = new Bench();
  $("benchRun").hidden = false;
}

function benchFrame(dt: number, real: number): void {
  acc += dt;
  while (acc >= DT) {
    acc -= DT;
    snapshot();
    benchStep(state);
    handleEvents(state.events);
    if (mode !== "play") return endBench(false);
  }
  view.render(state, prev, acc / DT, dt);
  hud.update(state, dt, (x, y, z) => view.project(x, y, z));
  $("benchN").textContent = String(bench!.left);
  if (bench!.push(real)) endBench(true);
}

function endBench(done: boolean): void {
  const B = bench!;
  bench = null;
  $("benchRun").hidden = true;
  cine.stop();
  hud.show(false);
  sfx.engineOff();
  toHub();
  if (!done) return;
  const r = B.result(), D = deviceName(view.renderer.getContext()), sharp = view.sharp, rows = playRows().length;
  const text = [`RDL ${stamp()} ${D.os} · ${D.gpu} · ${innerWidth}x${innerHeight}@${devicePixelRatio}`, `TB ${r.fps.toFixed(1)} · 1% ${r.low.toFixed(0)} · dài nhất ${r.worst.toFixed(0)}ms · nét ${Math.round(sharp * 100)}% · ${HD ? (view.foggy ? "hd+" : "hd") : "nhẹ"} · mở ${(bootMs / 1000).toFixed(1)}s`, playText()].filter(Boolean).join("\n");
  $("benchC").innerHTML = benchHtml(r, sharp, D.gpu, text, rows);
  $("benchX").onclick = () => ($("benchO").hidden = true);
  $("benchAgainB").onclick = () => runBench();
  $("benchCopyB").onclick = async () => say((await copyText($("benchT"))) ? "Đã chép, dán vào tin nhắn là được" : "Máy không cho chép: chụp màn hình giúp nhé");
  $("benchO").hidden = false;
}

/** Ghi trận vừa xong vào nhật ký chơi thử (chỉ trong máy). */
function logPlay(): void {
  const S = state.stage!, s = profile.ships[profile.ship];
  notePlay({
    d: stamp(), stage: S.def.id, ship: `${profile.ship}${s?.level ?? 1}${s?.branch ?? ""}`, power: combatPower(state.loadout), want: S.def.power, won: S.result === "won",
    sec: Math.round(S.doneAt || state.t), sunk: state.stats.timesSunk, hp: Math.round(100 * S.hpAtEnd), lv: state.level, ult: state.ult.used, fps: fpsN ? Math.round(fpsN / fpsT) : 0,
  });
}
/** Đếm khung hình của trận đang chơi. */
let fpsT = 0;
let fpsN = 0;

/** Kết thúc màn: cộng thưởng qua lệnh finishStage, hiện sao và phần thưởng. */
function showStageEnd(): void {
  logPlay();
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
  $("seH").textContent = won ? `Thắng ${S.def.id}!` : `Thua ${S.def.id}`;
  $("stageEndO").classList.toggle("won", won);
  $("seStars").innerHTML = bigStars(S.def, S.stars.map((s) => won && s));
  $("seWhy").textContent = won ? "" : S.reason;
  endBody(stageEndHtml(S.def, r.report ?? null), r.report ?? null);
  const nx = nextStage(S.def.id);
  const canNext = won && !!nx;
  $("seNextB").hidden = !canNext;
  $("seNextB").innerHTML = `${ic("rocket")}${nx?.id ?? ""}`;
  $("seNextB").setAttribute("aria-label", `Màn tiếp ${nx?.id ?? ""}`);
  $("seNextB").onclick = () => nx && toMap(nx.id, undefined, undefined, S.def.id);
  $("seAgainB").onclick = () => sail(S.def.id);
  const adB = $("seAdB") as HTMLButtonElement;
  adB.hidden = !profile.adBonus || profile.meta.daily.ads >= ADS.dailyLimit;
  adB.innerHTML = `${ic(profile.noAds ? "gift" : "film")}×2`;
  adB.setAttribute("aria-label", profile.noAds ? "Nhận thêm một lần thưởng" : "Xem quảng cáo để nhân đôi thưởng");
  adB.onclick = async () => {
    adB.disabled = true;
    const ok = profile.noAds || (await showRewarded("double"));
    if (ok) {
      const B = profile.adBonus;
      const r = runCommand({ t: "adBonus" });
      if (r.ok && B) say(`Nhân đôi: +${B.gold} vàng${B.wood ? ` +${B.wood} carbon` : ""}${B.iron ? ` +${B.iron} thép` : ""}`);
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
  $("seH").textContent = id.startsWith("dg-gold") ? "Hết giờ!" : won ? "Thắng!" : "Thua";
  $("stageEndO").classList.toggle("won", won);
  $("seStars").innerHTML = "";
  $("seWhy").textContent = won ? trialNote(state, r.report ?? null) : S.reason;
  endBody(trialEndLine(state, before, T.rank) + stageEndHtml(S.def, r.report ?? null), r.report ?? null);
  const next = $("seNextB"), again = $("seAgainB");
  trialBackButton(id.startsWith("dg-") ? "dungeon" : id.startsWith("tw-") ? "tower" : id.startsWith("bh-") ? "bosshunt" : "arena");
  const f = Number(id.slice(3));
  next.hidden = !(id.startsWith("tw-") && won && f < TOWER_FLOORS);
  next.innerHTML = `${ic("up")}Tầng ${f + 1}`;
  next.onclick = () => sail(`tw-${f + 1}`);
  // đấu trường thắng rồi thì về bảng chọn đối thủ mới; còn lại cho đánh lại nếu còn lượt
  again.hidden = (id.startsWith("ar-") && won) || (id.startsWith("tw-") && won) || !!trialBlock(id);
  again.onclick = () => sail(id);
  $("stageEndO").hidden = false;
  if (won) sfx.level();
  else sfx.horn(0.8);
}

function newRun(endless: boolean): void {
  if (needStarter(() => newRun(endless))) return;
  recorder = null;
  state = createGame({ seed: (Math.random() * 1e9) | 0, endless, loadout: loadoutFromProfile(profile) });
  view.titleFocus = null;
  view.setShot(null);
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
  hud.toast(endless ? "Vùng lặng: tập lái thoải mái" : "Kiếm rương ở các trạm!", 2.6);
  sfx.bell();
}

function toTitle(): void {
  mode = "title";
  if (HD) titleWorld();
  hud.show(false);
  hideOverlays();
  $("titleO").hidden = false;
  $("bestT").innerHTML = profile.ship ? `${chip("crown", profile.captain.level, "cấp thuyền trưởng")}${chip("star", Object.values(profile.campaign.stars).reduce((a, b) => a + b, 0), "sao đã lấy")}` : "";
}

function toHub(): void {
  // lần đầu: chọn tàu xong vào thẳng trận 1-1 (có dẫn tay), xem trạm sau
  if (needStarter(() => sail("1-1"))) return;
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
  const rank = g >= 1500 ? ["Huyền thoại dải ngân hà", "Cờ vàng"] : g >= 700 ? ["Thuyền trưởng gan dạ", "Cờ bạc"] : ["Phi hành đoàn tập sự", "Cờ đồng"];
  $("endH").textContent = rank[0]!;
  const S = state.stats;
  $("endTb").innerHTML = chips(
    chip("sack", S.sunkMerchants, "tàu buôn bị cướp"), chip("foe", S.sunkNavy, "tàu tuần tra bị hạ"), S.sunkAdmiral ? chip("skull", "✓", "hạ Đô đốc Sắt", "main") : "", S.krakenKilled ? chip("tentacle", "✓", "hạ Quái Xúc Tu", "main") : "",
    S.treasures ? chip("map", S.treasures, "kho báu bí mật") : "", chip("crate", S.biggestHaul, "chuyến hàng lớn nhất"), chip("skull", S.timesSunk, "số lần nổ tàu"), chip("star", S.wantedPeak, "truy nã cao nhất"), chip("xp", state.level, "cấp trong chuyến"),
  );
  $("endR").innerHTML = endReport(report);
  $("endG").innerHTML = `${ic("coin")} ${big(g)}`;
  $("endN").textContent = (report?.best ? "Kỷ lục mới! · " : before ? `Kỷ lục ${short(Math.max(before, profile.best))} vàng · ` : "") + rank[1];
  hud.show(false);
  $("endO").hidden = false;
  sfx.bell();
}

function togglePause(): void {
  if (bench) return endBench(false);
  if (coop?.ls) {
    hud.toast("Đang chơi chung: không tạm dừng được", 1.4);
    return;
  }
  if (mode === "play") {
    mode = "pause";
    const D = state.stage?.def;
    $("pauseC").innerHTML = D ? `<b class="gold">${D.chapter ? `${D.id} · ` : ""}${esc(D.name)}</b><div class="tline">${briefChips(D)}</div><small>${esc(goalText(D))}</small>` : "";
    $("quitB").innerHTML = `${ic("flag")}${D ? "Rút lui" : "Kết thúc"}`;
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
        hud.toast("Tuyệt kỹ sẵn sàng!", 1.4);
        break;
      case "shield": {
        const sh = state.ships.find((o) => o.id === e.shipId);
        if (e.what === "ring") {
          view.storm.block(e.x, e.z);
          if (Math.random() < 0.4) sfx.shieldHit();
          break;
        }
        view.shieldFx(e.x, e.z, (sh?.cls.radius ?? 1) * 1.45, e.what);
        if (e.shipId === p.id) {
          if (e.what === "break") {
            sfx.shieldBreak();
            hud.toast("Khiên vỡ!", 1.4, true);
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
        } else if (e.kind === "nova") {
          view.storm.nova(e.x, e.z, e.r);
          sfx.boom(1);
          sfx.thunder();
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
        hud.toast("Vòng bão thu hẹp, vào trong!", 2.4, true);
        sfx.thunder();
        view.addShake(0.2);
        break;
      case "aim":
        if (Math.hypot(e.x - p.x, e.z - p.z) < 26) sfx.tick(true);
        break;
      case "hook":
        view.storm.hook(e.x, e.z, e.a, e.len, e.hit);
        sfx.chain();
        if (e.hit && Math.hypot(e.x + Math.sin(e.a) * e.len - p.x, e.z + Math.cos(e.a) * e.len - p.z) < 2) hud.toast("Bị móc! Tăng tốc để giật đứt", 1.8, true);
        break;
      case "unhook":
        view.storm.unhook(e.x, e.z);
        sfx.unchain();
        break;
      case "siege":
        view.storm.siege(e.x, e.z, e.a);
        sfx.thunder();
        break;
      case "arc":
        view.pulse(e.x, e.z, 2.4, 0xffd23a, 0.4);
        sfx.zap();
        break;
      case "mineFlip":
        view.storm.flip(e.x, e.z);
        if (e.n === 1) {
          sfx.shieldUp();
          hud.toast("Mìn đổi sang phe ta!", 1.4);
        }
        break;
      case "twin":
        view.storm.twin(e.x, e.z, e.what === "up");
        if (e.what === "up") {
          sfx.thunder();
          sfx.horn(0.7);
          hud.toast("Song Sinh sống lại!", 2, true);
        } else {
          sfx.boom(0.9);
          hud.toast("Một chiếc đã gục: hạ nốt chiếc kia!", 2.6);
        }
        break;
      case "king":
        view.storm.king(e.x, e.z, e.what);
        if (e.what === "pull") {
          sfx.hole();
          hud.toast("Đang bị hút! Chạy ra ngoài", 1.8, true);
        } else {
          sfx.shieldBreak();
          sfx.horn(0.5);
          hud.toast(e.what === "break" ? "Vành khiên vỡ! Bắn hết sức" : "Vành khiên có hai khe hở", 2.4, e.what !== "break");
        }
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
      case "crew": {
        // sĩ quan vừa dùng tài lẻ: còi, chân dung với câu hô, vòng sáng quanh tàu
        const o = officer(e.id);
        if (!o) break;
        sfx.whistle();
        hud.crewSay(e.id, o.talent.shout);
        view.pulse(p.x, p.z, 3.4, e.id === "carpenter" ? 0x7be8a0 : 0xffd45e, 0.7);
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
        hud.toast(e.up ? "Trụ khiên dựng lại!" : "Khiên sụp! Bắn vào thân", 2.6, true);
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
          // khiên đỡ hết thì chỉ hiện số xanh; viền đỏ dành cho lúc thật sự mất máu
          const held = p.shield > 0;
          hud.hitNum(e.shipId, s.x, s.y, e.damage, held ? "held" : "hurt");
          view.addShake(held ? 0.12 : 0.3);
          if (!held) {
            hud.hurt(e.damage / p.cls.maxHp);
            sfx.hurt();
          }
        } else hud.hitNum(e.shipId, s.x, s.y, e.damage, e.crit ? "crit" : "dmg");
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
        if (s && isBoss(s)) bossFell = { x: e.x, z: e.z };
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
        hud.toast("Rơi mất 1 món!", 1.6);
        break;
      case "full":
        hud.toast("Đầy hàng! Về trạm", 1.6);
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
          hud.toast(`Truy nã ${e.stars} sao!`, 2.4, true);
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
        hud.sunk(e.seconds, e.lost, [...new Set(state.ships.filter((s) => s !== p && s.sinking === 0 && Math.hypot(s.x - p.x, s.z - p.z) < 18).flatMap((s) => (s.cls.ai ?? s.cls.boss ? [s.cls.ai ?? s.cls.boss!] : [])))]);
        sfx.horn(0.9);
        break;
      case "respawn":
        if (isGuest()) break;
        sfx.bell();
        hud.toast("Trở lại trận!", 1.8, true);
        break;
      case "rock":
        hud.toast("Đâm vào đá!", 1.2);
        break;
      case "whaleWarn":
        sfx.horn(1.2);
        hud.toast("Cá voi sao! Giảm ga để giữ hàng", 3, true);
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
        hud.toast("Cướp tàu buôn! Truy nã +1 sao", 3, true);
        break;
      case "trade":
        hud.toast(`Đã mua: ${e.name}`, 1.6);
        break;
      case "mapPiece":
        hud.toast(`Mảnh bản đồ kho báu ${e.have}/${e.need}`, 2, true);
        break;
      case "treasureMap":
        sfx.bell();
        hud.toast("Đủ mảnh! Kho báu đã hiện", 3, true);
        break;
      case "dug":
        sfx.coin();
        setTimeout(() => sfx.coin(), 120);
        view.pulse(e.x, e.z, 3.2, 0xffd166, 0.8);
        view.spawnFx("explosion", e.x, 0.6, e.z);
        hud.toast("Đào được kho báu!", 2.6, true);
        break;
      case "krakenLair":
        sfx.horn(0.7);
        hud.toast("Vực Thẳm mở ra...", 3, true);
        break;
      case "krakenWake":
        sfx.horn(0.6);
        view.addShake(0.5);
        hud.toast("QUÁI XÚC TU THỨC GIẤC! Né vùng đỏ, bắn đứt xúc tu", 3, true);
        break;
      case "krakenPhase":
        sfx.horn(0.55);
        view.addShake(0.45);
        hud.toast("Quái Xúc Tu lộ đầu!", 3, true);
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
        bossFell = { x: e.x, z: e.z };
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
          if (e.n === 1) bossIntro((state.stage.def.waves?.[0]?.[0] ?? "").split("*")[0]!);
          else hud.toast("Viện binh tới!", 2.6, true);
        } else if (state.stage?.def.kind === "endless" && state.ships.some((s) => isBoss(s) && s.sinking === 0)) bossIntro(state.ships.find((s) => isBoss(s) && s.sinking === 0)!.cls.id);
        else if (state.stage?.def.kind === "duel" || state.stage?.def.kind === "goldrush") break;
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
        cine.banner(e.won ? "THẮNG!" : e.reason === "Hết giờ" ? "HẾT GIỜ" : "THUA MÀN", e.won);
        if (e.won) sfx.level();
        // cú kết liễu boss: quay chậm, phóng gần, nổ dây chuyền tại chỗ nó gục
        if (e.won && state.stage?.def.kind === "boss" && !coop) {
          const at = bossFell;
          let next = 0.05;
          cine.kill(at, (t) => {
            if (t < next || t > 1.3) return;
            next = t + 0.16;
            const a = Math.random() * 6.3, r = Math.random() * 2.6;
            view.spawnFx("bigExplosion", at.x + Math.cos(a) * r, 0.5 + Math.random(), at.z + Math.sin(a) * r);
            view.addShake(0.3);
            sfx.boom(0.9);
          });
        }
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
$("starterBackB").onclick = () => toTitle();
$("sailB").onclick = () => sail(currentStage(profile));
$("seHomeB").onclick = () => {
  if (coop && !coop.ls) {
    coopLeave();
    $("seAgainB").hidden = false;
  }
  toHub();
};
$("hubBackB").onclick = toTitle;
// bảng cài đặt: âm thanh, nhạc, toàn màn hình, cài app, bật lại hướng dẫn, bỏ quảng cáo, về màn đầu
$("setB").onclick = () => {
  $("setP").hidden = false;
  updateInstall();
};
function paintAudio(): void {
  const on = audioOn(), mu = musicEnabled();
  $("sndB").innerHTML = ic(on ? "sound" : "soundOff");
  $("musB").innerHTML = ic(mu ? "music" : "musicOff");
  $("setSndB").innerHTML = `${ic(on ? "sound" : "soundOff")}<small>Âm thanh</small>`;
  $("setMusB").innerHTML = `${ic(mu ? "music" : "musicOff")}<small>Nhạc</small>`;
  for (const id of ["sndB", "setSndB"]) $(id).setAttribute("aria-pressed", String(on));
  for (const id of ["musB", "setMusB"]) $(id).setAttribute("aria-pressed", String(mu));
}
$("sndB").onclick = $("setSndB").onclick = () => {
  setAudio(!audioOn());
  runCommand({ t: "setSound", on: audioOn() });
  paintAudio();
};
$("musB").onclick = $("setMusB").onclick = () => {
  unlockAudio();
  setMusic(!musicEnabled());
  runCommand({ t: "setMusic", on: musicEnabled() });
  paintAudio();
};
paintAudio();
// đổi ngôn ngữ: nút ở màn đầu và trong Cài đặt, ghi tên ngôn ngữ kia bằng chính tiếng đó
$("langB").innerHTML = `${ic("globe")}<b>${LANG === "vi" ? "EN" : "VI"}</b>`;
$("langB").setAttribute("aria-label", LANG === "vi" ? "English" : "Tiếng Việt");
$("langB2").querySelector("small")!.textContent = LANG === "vi" ? "English" : "Tiếng Việt";
$("langB").onclick = $("langB2").onclick = switchLang;
$("benchB").onclick = () => runBench();
$("benchStopB").onclick = () => bench && endBench(false);
$("logB").onclick = () => {
  $("setP").hidden = true;
  hub.questOn();
};
$("coopSideB").onclick = () => {
  $("coopO").hidden = false;
  if (!coop) coopStatus("Hai người cùng một màn. Tạo phòng rồi gửi mã, hoặc nhập mã của bạn.");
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
  else say(r === "web" ? `Mua trong app trên điện thoại (${ADS.noAdsPrice})` : "Chưa mua được, thử lại sau.");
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
// Bấm ra ngoài cửa sổ (hoặc phím Esc) là đóng cửa sổ trên cùng. Ba lớp đầu cố ý không đóng và che các cửa sổ bên dưới: màn chờ vào
// trận, quảng cáo đang chạy, lời mời hồi sinh (bấm nhầm ra ngoài là mất lượt).
const stay = (): void => {};
dismissable([
  { id: "warpO", close: stay },
  { id: "adO", close: stay },
  { id: "reviveO", close: stay },
  { id: "installO", card: ".card", close: () => $("instLaterB").click() },
  { id: "popO", card: ".card", close: () => Pop.close() },
  { id: "benchO", card: ".card", close: () => ($("benchO").hidden = true) },
  { id: "setP", card: ".card", close: () => ($("setP").hidden = true) },
  { id: "coopO", card: ".card", close: () => ($("coopO").hidden = true) },
  { id: "hubO", card: ".card", close: () => hub.close() },
  { id: "starterO", card: ".card", close: () => toTitle() },
  { id: "stageP", close: () => map.closeStage(), pass: ".node, .chest, .back, .chaps button" },
  { id: "mapLock", close: () => map.closeLock(), pass: ".back, .chaps button" },
  { id: "worldCard", close: () => world.closeCard(), pass: ".rmark, .back" },
  { id: "tradeO", card: ".card", close: closeTrade, guard: 500 },
  { id: "pauseO", card: ".card", close: togglePause, guard: 300 },
  { id: "stageEndO", card: ".card", close: () => $("seHomeB").click(), guard: 1200 },
  { id: "endO", card: ".card", close: toHub, guard: 1200 },
]);
// điện thoại không rê chuột được: chạm vào một con số có biểu tượng (ngoài các nút) là hiện tên của nó
document.addEventListener("click", (e) => {
  const t = (e.target as Element).closest?.<HTMLElement>("[title]");
  if (!t || t.closest("button, #hud")) return;
  const v = t.textContent?.trim() ?? "";
  say(`${t.title[0]!.toUpperCase()}${t.title.slice(1)}${v ? `: ${v}` : ""}`);
});
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (mode === "play" && state.choice && k >= "1" && k <= "4") {
    pickCard(Number(k) - 1);
    return;
  }
  if (mode === "trade" && k === "enter") {
    closeTrade();
    return;
  }
  if (((k === "escape" && mode === "play") || (k === "p" && (mode === "play" || mode === "pause"))) && !warp.active) togglePause();
  if ((k === "r" || (k === "4" && !state.choice)) && mode === "play") useUltNow();
});
// cuộc gọi, chuyển app, khoá máy: tự tạm dừng
document.addEventListener("visibilitychange", () => {
  if (document.hidden && mode === "play") togglePause();
});
/** Màn quá thấp hoặc quá hẹp: thu nhỏ đều cửa sổ và thanh nút (style.css, --z) để vẫn vừa một màn hình. */
function fitUi(): void {
  const z = Math.max(0.66, Math.min(1, innerHeight / 360, innerWidth / 667));
  document.documentElement.style.setProperty("--z", z.toFixed(3));
}
fitUi();
addEventListener("resize", () => {
  view.resize();
  fitUi();
  if (!$("hubO").hidden) hub.render();
  if (mode === "world") world.refit();
  if (mode === "map") map.refit();
});

// ---------------- vòng lặp ----------------
let acc = 0;
let frameNo = 0;
let last = performance.now();
/** Mở game mất bao lâu (ms), cho phần đo máy. */
let bootMs = 0;
const DT = BALANCE.fixedDt;
/** Đang quay phim (tools/film.mjs): vòng lặp thật dừng, khung hình do xưởng phim gọi. */
let filming = false;

/** Bài nhạc theo màn hình đang mở: màn đầu, trạm nhà, vùng của màn đang chơi, boss khi boss đã ra. */
function moodNow(): Mood | null {
  if (mode === "title" || mode === "starter") return "title";
  if (mode === "hub" || mode === "world" || mode === "map") return "hub";
  const S = state.stage;
  if ((S?.def.kind === "boss" && S.wave >= 0) || (state.happen.kraken && state.happen.kraken.phase >= 2 && state.happen.kraken.phase < 4)) return "boss";
  return `r${S ? (regionOfChapter(S.def.chapter)?.id ?? 1) : 1}` as Mood;
}

/** Đang ở trong trận; rời trận thì cất luôn màn kịch tính còn dở. */
function playing(): boolean {
  if (mode === "play") return true;
  if (mode !== "pause" && mode !== "trade") {
    cine.stop();
    view.setCine(null);
  }
  return false;
}

/** Một bước mô phỏng của trận đang chơi một mình. */
function advance(raw: PlayerInput): void {
  snapshot();
  const inp = quantize(raw);
  recorder?.input(inp);
  step(state, inp, DT);
  handleEvents(state.events);
}

function engineHum(): void {
  const me = myShip();
  sfx.engine(me.sinking > 0 || !me.alive ? 0 : me.v / Math.max(1, me.cls.maxSpeed));
}

function frame(now: number): void {
  if (filming) return;
  // hẹn khung sau ngay từ đầu: một lỗi vẽ lẻ không làm đứng cả game
  requestAnimationFrame(frame);
  // mốc giờ của khung hình có thể lùi (vừa nghẽn lâu, vừa quay lại thẻ): không để thời gian âm làm hiệu ứng phình ngược
  const real = (now - last) / 1000, dt = Math.max(0, Math.min(0.1, real));
  last = now;
  if (bench && mode === "play") return benchFrame(dt, real);
  // màn chờ nhảy không gian: trận đã dựng nhưng chưa chạy; chỉ vẽ cảnh 3D khi màn chờ bắt đầu mờ đi
  if (warp.active) {
    warp.tick(now);
    if (mode === "play" && warp.revealing) {
      view.render(state, prev, 1, 0, dt);
      hud.update(state, 0, (x, y, z) => view.project(x, y, z), myShip());
    }
    return;
  }
  playMusic(moodNow());
  if (mode !== "play") sfx.engineOff();
  // nhịp trận: chậm lại lúc chọn thẻ, lúc boss ra mắt, lúc kết liễu boss
  const C = playing() ? cine.step(dt) : null, pace = (state.choice ? CARD_RULES.slowMo : 1) * (C?.scale ?? 1);
  if (C) view.setCine(C.cam);
  if (mode === "play" && coop?.ls) coopFrame(dt);
  else if (mode === "play") {
    // đang chọn thẻ: thời gian chậm lại nhưng vẫn lái được
    acc += dt * pace;
    while (acc >= DT) {
      acc -= DT;
      advance(input.read());
      if (mode !== "play") break;
    }
  }
  if (mode === "play") {
    if (real < 0.25) (fpsT += real), fpsN++;
    engineHum();
    if (state.choice !== shownChoice) {
      shownChoice = state.choice;
      showChoice(state, pickCard);
      input.cardKeys = !!state.choice;
    }
  }
  if (mode === "hub" || (mode === "end" && !$("stageEndO").hidden)) coach.hub(profile, dt, mode, hub.sheet ?? "");
  else if (mode !== "play") coach.rest();
  // màn đầu, trạm nhà, tinh đồ, bản đồ chương là cảnh động 2D phủ kín: không vẽ cảnh 3D phía sau (đỡ tốn pin)
  const live3d = HD && !force3d && (mode === "title" || mode === "starter" || mode === "hub");
  if (live3d) {
    stageHome(dt);
    if (mode === "hub") placeHome(view);
    // có trang đè lên: vẽ thưa hơn cho đỡ tốn pin
    if ((mode === "starter" || (mode === "hub" && hub.sheet)) && frameNo++ % 4) return;
  }
  const flat = !force3d && !live3d && (mode === "title" || mode === "starter" || mode === "hub" || mode === "world" || mode === "map");
  if (flat) (mode === "hub" ? homeLive : mode === "world" ? worldLive : mode === "map" ? chapterLive : titleLive).tick(now, mode === "starter" || (mode === "hub" && !!hub.sheet));
  else {
    const alpha = mode === "play" ? acc / DT : 1;
    view.lowerPlayer = mode === "play" && !!state.choice;
    view.render(state, prev, alpha, mode === "pause" || mode === "trade" ? 0 : dt * (mode === "play" ? pace : 1), mode === "pause" || mode === "trade" ? 0 : dt);
  }
  if (mode === "play" || mode === "trade") {
    updateQuestHud(dt);
    hud.update(state, dt, (x, y, z) => view.project(x, y, z), myShip());
  }
  if (mode === "play" && !coop) coachFrame(dt);
}

/** Dẫn tay người mới trong trận một mình: viên chữ, bàn tay, vệt sáng, nhãn cần sáng. */
function coachFrame(dt: number): void {
  const g = coach.play(state, dt, (x, y, z) => view.project(x, y, z));
  view.guide = g.path;
  view.arcHint = g.arcs;
  hud.guideMark = g.mark;
  hud.lift = coach.talking ? 54 : 0;
}
if (!HD) {
  mountScene($("titleScene"));
  titleLive.mount($("titleScene"));
}
toTitle();
if (loadText("gfxsay") === "1" && !HD) {
  saveText("gfxsay", "");
  setTimeout(() => say("Máy này chưa chạy được đồ họa nét cao, đã chuyển sang bản nhẹ"), 1200);
}
// card đồ họa của máy bị thu lại (hay gặp khi để app dưới nền lâu): mọi hình đã dựng mất theo, nên tải lại trang và về đúng chỗ đang đứng
$("game").addEventListener(
  "webglcontextlost",
  () => {
    const inStage = (mode === "play" || mode === "pause") && state.stage && !coop;
    saveText("resume", inStage ? state.stage!.def.id : mode === "title" || mode === "starter" ? "" : "hub");
    if (!document.hidden) return HD && crashed() ? fallBack() : location.reload();
    document.addEventListener("visibilitychange", () => location.reload(), { once: true });
  },
  { capture: true, once: true },
);
const back = loadText("resume");
if (back) {
  saveText("resume", "");
  if (back === "hub") toHub();
  else if (stageById(back)) startStage(back);
}
requestAnimationFrame(frame);
// gỡ màn chờ tải khi tranh màn đầu đã về (tối đa 4 giây)
void Promise.race([HD ? Promise.all([document.fonts.ready, new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))]) : Promise.all([pic("splash").decode(), pic("splash-ship").decode(), document.fonts.ready]), new Promise((r) => setTimeout(r, 4000))])
  .catch(() => {})
  .then(() => {
    $("bootO").classList.add("off");
    setTimeout(() => $("bootO").remove(), 400);
    bootMs = performance.now();
  });

// Dùng cho tools/visual-check.mjs và tools/ui-check.mjs
Object.assign(window, {
  __rdl: {
    /** Bộ dịch đang chạy (null = tiếng Việt); `speech.missing` là các câu chưa có bản dịch đã gặp. */
    speech,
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
    map: (id?: string) => toMap(id),
    /** Kiểm thử: mã của mọi thành tựu và mọi màn. */
    keys: { ach: ACHIEVEMENTS.map((a) => a.id), stages: STAGES.map((s) => s.id) },
    /** Kiểm thử: mở cửa sổ chi tiết "loại:id" (weapon:mortar, floor:35, evolve:brig...); trả về có mở được không. */
    popup: (key: string) => {
      hub.popup(key);
      return Pop.isOpen;
    },
    /** Kiểm thử: mở mọi màn tới trước màn này (gắn 2 sao). */
    unlock: (id: string) => {
      for (const d of STAGES) {
        if (d.id === id) break;
        profile.campaign.stars[d.id] ??= 2;
      }
    },
    /** Kiểm thử: chạy nhanh trận thêm một số giây (không vẽ), dừng sớm khi điều kiện đúng. */
    fast: (sec: number, until?: (s: GameState) => boolean) => {
      for (let i = 0; i < sec * 30 && mode === "play" && !until?.(state); i++) advance(emptyInput());
      return state.t;
    },
    /** Kiểm thử: chạy một bước trận với đầu vào cho trước (thiếu phần nào thì phần đó để trống). */
    drive: (inp: Partial<PlayerInput>) => {
      if (mode === "play") advance({ ...emptyInput(), ...inp });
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
    /** Quay phim (tools/film.mjs): dựng trận từ nhật ký; mỗi lần gọi hàm trả về là một khung 1/30 giây (draw = có vẽ không), hết trận trả false. */
    film: (log: ReplayLog) => {
      filming = true;
      const play = new Playback(log);
      state = play.state;
      recorder = null;
      openBattle(goalText(stageById(log.stage!)!));
      let due = 1;
      return (draw = true): boolean => {
        // quay chậm (boss ra mắt, kết liễu): vài khung phim mới tới một bước trận
        const C = draw ? cine.step(DT) : { scale: 1, cam: null };
        view.setCine(C.cam);
        due += C.scale;
        if (due >= 1) {
          due -= 1;
          snapshot();
          if (!play.next()) return false;
          handleEvents(state.events);
          if (!draw) cine.stop();
        }
        if (mode !== "play") return false;
        if (draw) {
          playMusic(moodNow());
          engineHum();
          view.render(state, prev, C.scale < 1 ? due : 1, DT * C.scale, DT);
          hud.update(state, DT, (x, y, z) => view.project(x, y, z), myShip());
          coachFrame(DT);
        }
        return true;
      };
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
