import { blueprintBlock, buildingBlock, canAfford, captainNeed, chapterStars, currentStage, featureOpen, levelBlock, officerLevel, promoteBlock, loadoutFromProfile, shipBlock, shipLevel, type Command, type CommandResult, type Profile } from "../core/profile";
import { mergeGroups, slotDef } from "../core/gear";
import { achReady, dailyReady, loginReady } from "../core/meta";
import { combatPower } from "../core/power";
import { currentQuest } from "../core/quests";
import { branchOf } from "../data/evolve";
import type { GearSlot } from "../data/gear";
import { ACHIEVEMENTS } from "../data/meta";
import { BUILDINGS, type BuildingId } from "../data/progression";
import { officer, OFFICERS } from "../data/crew";
import { PLAYER_SHIPS, SHIPS } from "../data/ships";
import { CHAPTERS, stageById } from "../data/stages";
import { featureLevel, FEATURES } from "../data/unlocks";
import { WEAPONS } from "../data/weapons";
import { topScores } from "../platform/leaderboard";
import { bindActs, esc, ic, $, resHtml, short } from "./kit";
import { homeLive } from "./live/home";
import { HD } from "../render/gfx";
import { plateAt } from "./homeHd";
import { HOME_BUILDINGS, mountScene, widthPct } from "./maps";
import { achPage, DAILY_POPS, dailyPage, questCard } from "./pages/daily";
import { betterGear, GEAR_POPS, gearPage, itemName } from "./pages/gear";
import { lockPage, marketPage, TRIAL_POPS, TRIAL_TABS, trialDots, trialOpen, trialPage, type TrialTab } from "./pages/trials";
import type { HubUi, PopRender } from "./pages/types";
import { buildPage, forgePage, tavernPage, WORK_POPS } from "./pages/works";
import { shipsPage, YARD_POPS } from "./pages/yard";
import { Pop } from "./pop";
import { mountShips, shipBurst } from "./shipArt";

// Trạm nhà: tranh động với sáu công trình, và các trang mở đè lên (Xưởng, Quán rượu, Chợ, Thử thách, Hằng ngày, Thành tựu).
// Nội dung từng trang ở ui/pages/; ở đây chỉ điều hướng, gắn nút với lệnh hồ sơ và mở cửa sổ chi tiết.

/** Thẻ con của Xưởng. */
export type HubTab = "ships" | "gear" | "forge" | "build";
export type HubNav = "yard" | "crew" | "trial" | "market" | "daily" | "ach";

const SHEET: Record<HubNav, [string, string]> = { yard: ["b_shipyard", "Xưởng tàu"], crew: ["b_tavern", "Quán rượu"], trial: ["swords", "Thử thách"], market: ["coin", "Chợ trạm"], daily: ["calendar", "Hằng ngày"], ach: ["trophy", "Thành tựu"] };
const TABS: { id: HubTab; icon: string; name: string }[] = [
  { id: "ships", icon: "ship", name: "Xưởng tàu" },
  { id: "gear", icon: "gear", name: "Trang bị" },
  { id: "forge", icon: "w_bronze_cannon", name: "Vũ khí" },
  { id: "build", icon: "hammer", name: "Công trình" },
];
const POPS: Record<string, PopRender> = { ...YARD_POPS, ...GEAR_POPS, ...WORK_POPS, ...DAILY_POPS, ...TRIAL_POPS };

/** Điền bảng xếp hạng tuần vào tab Vô tận (máy chủ, hoặc bảng trong máy khi không có mạng). */
async function fillLeaderboard(me: string): Promise<void> {
  const { rows, online } = await topScores(me);
  const box = document.getElementById("lbBox");
  if (!box) return;
  // chỉ hiện số hàng vừa khung, luôn giữ hàng của mình
  const fit = Math.max(3, Math.floor((box.clientHeight - (online ? 0 : 22)) / 30)), mine = rows.findIndex((r) => r.me || r.name === me);
  const show = rows.map((r, i) => ({ r, i })).filter(({ i }) => i < fit - (mine >= fit ? 1 : 0) || i === mine);
  box.innerHTML =
    (rows.length
      ? show.map(({ r, i }) => `<div class="lrow${i === mine ? " me" : ""}"><b>${i + 1}</b><span${/^Thuyền trưởng \S{4}$/.test(r.name) ? "" : " data-raw"}>${esc(r.name)}</span><small>${ic("foe")}${r.wave}</small><b class="gold">${short(r.score)}</b></div>`).join("")
      : `<div class="none">${ic("trophy")}<small>Chưa có điểm tuần này</small></div>`) + (online ? "" : `<p class="note">Không có mạng: điểm trong máy này</p>`);
}

/** Chấm đỏ: chỗ nào trên trạm đang có việc làm được ngay. */
export function hubDots(p: Profile): Record<string, boolean> {
  const ships = PLAYER_SHIPS.some((id) => (p.ships[id] ? !levelBlock(p, id) : !shipBlock(p, id)));
  const gear = betterGear(p).length > 0 || (featureOpen(p, "merge") && mergeGroups(p.gear).length > 0);
  const forge = featureOpen(p, "forge") && Object.values(WEAPONS).some((w) => w.blueprint && !blueprintBlock(p, w.id));
  const build = BUILDINGS.some((b) => !buildingBlock(p, b.id));
  const crew = featureOpen(p, "tavern") && OFFICERS.some((o) => (p.officers.includes(o.id) ? !promoteBlock(p, o.id) : canAfford(p, o.cost)));
  const voyage = CHAPTERS.some((C) => C.chests.some((t, i) => !p.campaign.chests.includes(`${C.id}:${i}`) && chapterStars(p, C.id) >= t.stars));
  return { ships, gear, forge, build, yard: ships || gear || forge || build, crew, voyage };
}

/** Lực chiến hiện tại của tàu đang dùng (tàu, cấp, trang bị, sĩ quan, vũ khí). */
export const powerOf = (p: Profile): number => combatPower(loadoutFromProfile(p));

export class HubScreen {
  nav: HubNav = "yard";
  tab: HubTab = "ships";
  /** Trang đang mở đè lên trạm (null: chỉ thấy trạm). */
  sheet: HubNav | null = null;
  /** Tab đang mở ở trang Thử thách. */
  trialTab: TrialTab = "endless";
  private questHtml = "";
  private readonly ui: HubUi = { ship: "", slot: "", skin: "", evo: "a", bagPage: 0, bagSlot: "", sure: "", w: 600, h: 280 };

  constructor(
    private getProfile: () => Profile,
    /** Chạy một lệnh hồ sơ (main lưu, dựng lại trạm); trả về kết quả để báo người chơi. */
    private run: (cmd: Command, okMsg: string) => CommandResult,
    /** Báo một dòng ngắn ở mép trên. */
    private say: (msg: string) => void = () => {},
    /** Rời trạm: mở tinh đồ (world), bản đồ chương đang đi (map), xuất kích màn kế tiếp (sail), trận thử thách, quảng cáo. */
    private go: (where: "world" | "map" | "sail" | "endless" | "trial" | "extraRun" | "marketAd", id?: string) => void = () => {},
  ) {
    // công trình: tranh do cảnh động vẽ, nút trong suốt đặt đúng chỗ để chạm; bảng tên nằm ở lớp trên
    mountScene($("homeScene"));
    homeLive.mount($("homeScene"));
    const box = $("homeBlds");
    box.innerHTML =
      HOME_BUILDINGS.map((B) => `<button class="bld" data-b="${B.id}" style="left:${B.x}%;top:${B.y}%;width:${widthPct(B.art, "home").toFixed(2)}%;aspect-ratio:${homeLive.ratio(B.art)}" aria-label="${esc(B.name)}"></button>`).join("") +
      HOME_BUILDINGS.map((B) => `<span class="plate" data-p="${B.id}" style="left:${B.x}%;top:${B.y}%"><b>${esc(B.name)}</b><small></small></span>`).join("");
    box.querySelectorAll<HTMLButtonElement>(".bld").forEach((b) => {
      b.onclick = (e) => this.tapBuilding((HD && plateAt(e.clientX, e.clientY)) || b.dataset.b!);
      b.onpointerdown = () => homeLive.press(b.dataset.b!);
    });
    if (HD)
      box.onclick = (e) => {
        const id = e.target === box ? plateAt(e.clientX, e.clientY) : null;
        if (id) this.tapBuilding(id);
      };
    document.querySelectorAll<HTMLButtonElement>(".homeSide button[data-nav]").forEach((b) => (b.onclick = () => this.open(b.dataset.nav as HubNav)));
    $("mapB").onclick = () => this.go("world");
    $("hubHomeB").onclick = () => this.close();
  }

  private tapBuilding(id: string): void {
    const B = HOME_BUILDINGS.find((x) => x.id === id);
    if (!B) return;
    const g = B.go;
    if (g.to === "map") return this.go("world");
    if (g.to === "yard") return this.open("yard", g.tab);
    this.open(g.to);
  }

  /** Mở một trang đè lên trạm (Xưởng ở thẻ cho trước, Quán rượu, Thử thách, Chợ...). */
  open(nav: HubNav, tab?: HubTab): void {
    const fresh = this.sheet !== nav;
    this.nav = nav;
    if (tab) this.tab = tab;
    this.sheet = nav;
    Pop.close();
    if (fresh) Object.assign(this.ui, { ship: this.getProfile().ship, bagPage: 0, bagSlot: "" });
    this.render();
  }

  /** Đóng trang, về trạm. */
  close(): void {
    this.sheet = null;
    Pop.close();
    $("hubBody").innerHTML = "";
    this.render();
  }

  /** Mở cửa sổ chi tiết "loại:id". */
  popup(key: string): void {
    const i = key.indexOf(":"), kind = key.slice(0, i), id = key.slice(i + 1), R = POPS[kind];
    if (!R) return;
    this.ui.sure = "";
    if (kind === "slots") this.ui.slot = "";
    if (kind === "skins") this.ui.skin = "";
    if (kind === "evolve") this.ui.evo = "a";
    Pop.open({
      view: () => R(this.getProfile(), this.ui, id),
      act: (a, x, v) => this.act(a, x, v),
      mount: (card) => {
        mountShips(card);
        const n = card.querySelector<HTMLInputElement>("#lbName");
        if (n) n.onkeydown = (e) => e.key === "Enter" && this.act("setName", "", "");
      },
    });
  }

  render(): void {
    const p = this.getProfile(), D = hubDots(p);
    this.renderHome(p, D);
    $("hubO").hidden = !this.sheet;
    if (this.sheet) this.renderSheet(p, D);
    if (Pop.isOpen) Pop.refresh();
  }

  private renderHome(p: Profile, D: Record<string, boolean>): void {
    $("hubRes").innerHTML = resHtml(p.res);
    const need = captainNeed(p.captain.level), nf = FEATURES.find((f) => f.level > p.captain.level);
    const xp = `${Math.floor(p.captain.xp)}/${need} kinh nghiệm${nf ? ` · cấp ${nf.level} mở ${nf.name.split(":")[0]}` : ""}`;
    $("hubCap").innerHTML = `<span class="lvl" title="Cấp thuyền trưởng ${p.captain.level}">${p.captain.level}</span><span class="capInfo">${p.meta.ach.title ? `<small class="title">${esc(p.meta.ach.title)}</small>` : ""}<span class="power" title="Lực chiến">${ic("pow")}${powerOf(p)}</span><span class="meter xp" title="${esc(xp)}"><b style="width:${Math.min(100, (p.captain.xp / need) * 100)}%"></b></span></span>`;
    // công trình: chấm đỏ chỗ có việc làm được, khóa theo cấp thuyền trưởng
    const bDot: Record<string, boolean> = { lighthouse: !!D.voyage, forge: !!D.forge, vault: !!D.gear, shipyard: !!(D.ships || D.build), market: featureOpen(p, "market") && !!p.meta.market.stock.find((o) => o.id === "gift" && !o.sold), tavern: !!D.crew };
    const locked = new Set<string>();
    for (const B of HOME_BUILDINGS) {
      const lock = !!B.feature && !featureOpen(p, B.feature);
      if (lock) locked.add(B.id);
      const plate = $("homeBlds").querySelector<HTMLElement>(`.plate[data-p="${B.id}"]`)!;
      plate.classList.toggle("dot", !!bDot[B.id] && !lock);
      plate.classList.toggle("lock", lock);
      plate.querySelector("small")!.innerHTML = lock ? `${ic("lock")}${featureLevel(B.feature!)}` : "";
      $("homeBlds").querySelector(`.bld[data-b="${B.id}"]`)!.classList.toggle("lock", lock);
    }
    homeLive.set({ ship: p.ship || "sloop", level: Math.max(1, shipLevel(p, p.ship)), skin: p.meta.skins.on, branch: p.ships[p.ship]?.branch ?? "", locked, drones: p.drones });
    document.querySelectorAll<HTMLButtonElement>(".homeSide button[data-nav]").forEach((b) => {
      const nav = b.dataset.nav;
      b.classList.toggle("lock", nav === "trial" && !trialOpen(p, "endless"));
      b.classList.toggle("dot", (nav === "daily" && (loginReady(p.meta) || dailyReady(p.meta))) || (nav === "ach" && achReady(p.meta)) || (nav === "trial" && Object.values(trialDots(p)).some(Boolean)));
    });
    // nút Xuất kích: màn kế tiếp, lực chiến gợi ý
    const sd = stageById(currentStage(p)), pw = powerOf(p);
    $("sailNext").innerHTML = sd ? `<b>${esc(sd.id)}</b><span class="${pw < sd.power * 0.8 ? "no" : ""}">${ic("pow")}${sd.power}</span>` : "";
    $("mapB").classList.toggle("dot", !!D.voyage);
    const qb = $("hubQuest");
    // chỉ dựng lại khi nội dung đổi, để thẻ không trượt vào lại sau mỗi lần chạm
    const card = questCard(p);
    if (card !== this.questHtml) {
      this.questHtml = qb.innerHTML = card;
      bindActs(qb, (a, id, v) => this.act(a, id, v));
    }
    qb.hidden = !card;
    $("logB").hidden = !p.quest.skip;
  }

  private renderSheet(p: Profile, D: Record<string, boolean>): void {
    const nav = this.nav, T = TABS.find((t) => t.id === this.tab)!, tr = TRIAL_TABS.find((t) => t.id === this.trialTab)!;
    const [icon, name] = nav === "yard" ? [T.icon, T.name] : nav === "trial" ? [tr.icon, tr.name] : SHEET[nav];
    $("hubH").innerHTML = `${ic(icon)}<span>${esc(name)}</span>`;
    $("sheetRes").innerHTML = resHtml(p.res);
    // thanh icon dọc bên trái: bốn thẻ của Xưởng hoặc năm chế độ thử thách
    const rail = $("hubRail"), dots = nav === "trial" ? trialDots(p) : null;
    rail.hidden = nav !== "yard" && nav !== "trial";
    rail.innerHTML = nav === "yard"
      ? TABS.map((t) => railBtn(t.id, t.icon, t.name, t.id === this.tab, !!D[t.id], t.id === "forge" && !featureOpen(p, "forge"))).join("")
      : nav === "trial" ? TRIAL_TABS.map((t) => railBtn(t.id, t.icon, t.name, t.id === this.trialTab, dots![t.id], !trialOpen(p, t.id))).join("") : "";
    bindActs(rail, (a, id, v) => this.act(a, id, v));
    const body = $("hubBody");
    // trừ phần đệm quanh thân trang (hub.css .hubBody)
    this.ui.w = body.clientWidth - 12;
    this.ui.h = body.clientHeight - 10;
    body.innerHTML = this.page(p);
    bindActs(body, (a, id, v) => this.act(a, id, v));
    mountShips(body);
    if (nav === "trial" && this.trialTab === "endless" && trialOpen(p, "endless")) void fillLeaderboard(p.meta.name || `Thuyền trưởng ${p.id.slice(-4)}`);
  }

  private page(p: Profile): string {
    switch (this.nav) {
      case "crew":
        return featureOpen(p, "tavern") ? tavernPage(p) : lockPage("b_tavern", featureLevel("tavern"), "Thuê sĩ quan đi cùng, mỗi người thêm một chỉ số cho cả chuyến.");
      case "market":
        return featureOpen(p, "market") ? marketPage(p) : lockPage("coin", featureLevel("market"), "Sáu món hàng đổi mỗi ngày, có một món quà miễn phí.");
      case "trial":
        return trialPage(p, this.trialTab);
      case "daily":
        return dailyPage(p);
      case "ach":
        return achPage(p);
      default:
        if (this.tab === "ships") return shipsPage(p, this.ui);
        if (this.tab === "gear") return gearPage(p, this.ui);
        if (this.tab === "build") return buildPage(p);
        return featureOpen(p, "forge") ? forgePage(p) : lockPage("w_bronze_cannon", featureLevel("forge"), "Học bản vẽ vũ khí mới bằng mảnh bản vẽ nhặt được trong trận.");
    }
  }

  /** Một lần chạm nút trên trang hoặc trong cửa sổ chi tiết. */
  private act(act: string, id: string, value: string): void {
    const p = this.getProfile(), ui = this.ui, run = this.run;
    switch (act) {
      // ---- xem ----
      case "pop":
        return this.popup(id);
      case "tab":
        if (this.nav === "trial") this.trialTab = id as TrialTab;
        else this.tab = id as HubTab;
        ui.bagPage = 0;
        break;
      case "viewShip":
        ui.ship = id;
        if (p.ships[id] && p.ship !== id) run({ t: "selectShip", ship: id }, "");
        break;
      case "slot":
        ui.slot = id;
        break;
      case "evoPick":
        ui.evo = id as "a" | "b";
        break;
      case "skinPick":
        ui.skin = id;
        if (p.meta.skins.on !== id) run({ t: "setSkin", id }, "").ok && shipBurst();
        break;
      case "bagPage":
        ui.bagPage = Math.max(0, Number(id));
        break;
      case "bagSlot":
        ui.bagSlot = ui.bagSlot === id ? "" : (id as GearSlot);
        ui.bagPage = 0;
        Pop.close();
        break;
      // ---- tàu, vũ khí, công trình, sĩ quan ----
      case "buyShip":
        if (run({ t: "buildShip", ship: id }, `Đã đóng ${SHIPS[id]!.name}!`).ok) shipBurst();
        break;
      case "level":
        if (run({ t: "upgradeShip", ship: id }, `${SHIPS[id]!.name} lên cấp ${shipLevel(p, id) + 1}`).ok) shipBurst();
        break;
      case "evolve":
        if (run({ t: "evolve", ship: id, branch: value as "a" | "b" }, `Tiến hóa thành ${branchOf(id, value)?.name ?? ""}!`).ok) shipBurst();
        break;
      case "respec":
        if (run({ t: "respec", ship: id }, "Đã đổi hướng tiến hóa").ok) shipBurst();
        break;
      case "equip":
        run({ t: "equipWeapon", ship: p.ships[ui.ship] ? ui.ship : p.ship, hardpoint: id, weapon: value }, "");
        ui.slot = id;
        break;
      case "drones":
        run({ t: "upgradeDrones" }, p.drones ? `Drone lên cấp ${p.drones + 1}` : "Đã có drone hộ tống!");
        break;
      case "buySkin":
        if (run({ t: "buySkin", id }, "Đã mua trang phục").ok) {
          run({ t: "setSkin", id }, "");
          shipBurst();
        }
        break;
      case "learn":
        run({ t: "learnBlueprint", weapon: id }, `Đã học ${WEAPONS[id]!.name}`);
        break;
      case "build":
        run({ t: "upgradeBuilding", building: id as BuildingId }, `${BUILDINGS.find((b) => b.id === id)!.name} cấp ${(p.buildings[id as BuildingId] ?? 0) + 1}`);
        break;
      case "hire":
        run({ t: "hire", officer: id }, `${officer(id)!.name} gia nhập!`);
        break;
      case "promote":
        run({ t: "promote", officer: id }, `${officer(id)!.name} lên cấp ${officerLevel(p, id) + 1}`);
        break;
      case "crew":
        run({ t: "toggleCrew", officer: id }, p.crew.includes(id) ? "Ở lại quán" : "Lên tàu");
        break;
      // ---- trang bị ----
      case "equipGear":
        if (run({ t: "equipGear", uid: id }, "Đã lắp").ok) Pop.close();
        break;
      case "unequipGear":
        if (run({ t: "unequipGear", slot: id as GearSlot }, "Đã tháo").ok) Pop.close();
        break;
      case "enhance":
        run({ t: "enhanceSlot", slot: id as GearSlot }, `${slotDef(id as GearSlot).name} +${(p.gear.slotLv[id as GearSlot] ?? 0) + 1}`);
        break;
      case "salvageAsk":
        ui.sure = id;
        break;
      case "salvage":
        run({ t: "salvageGear", uids: [id] }, "Đã phân rã");
        break;
      case "autoGear": {
        const list = betterGear(p);
        for (const it of list) run({ t: "equipGear", uid: it.uid }, "");
        this.say(`Đã lắp ${list.length} món xịn hơn`);
        break;
      }
      case "mergeAll": {
        let n = 0;
        for (let guard = 0; guard < 40; guard++) {
          const g = mergeGroups(this.getProfile().gear)[0];
          if (!g || !run({ t: "mergeGear", uids: g }, "").ok) break;
          n++;
        }
        this.say(n ? `Ghép được ${n} món mới` : "Cần 3 món giống nhau để ghép");
        break;
      }
      // ---- hằng ngày, thành tựu, nhật ký ----
      case "claimLogin":
        run({ t: "claimLogin" }, "Đã nhận quà đăng nhập");
        break;
      case "claimDaily":
      case "claimWeekly":
        if (run({ t: act, i: Number(id) }, "Đã nhận thưởng").ok) Pop.close();
        break;
      case "claimDayChest":
        run({ t: "claimDayChest" }, "Mở rương ngày!");
        break;
      case "claimWeekChest": {
        const r = run({ t: "claimWeekChest", i: Number(id) }, "Mở rương tuần!");
        if (r.report?.gear[0]) this.say(`Nhận ${itemName(r.report.gear[0])}`);
        break;
      }
      case "claimAch":
        if (run({ t: "claimAch", id }, "Đã nhận thưởng thành tựu").ok) Pop.close();
        break;
      case "claimAllAch": {
        const list = ACHIEVEMENTS.filter((A) => p.meta.ach.done.includes(A.id) && !p.meta.ach.claimed.includes(A.id));
        for (const A of list) run({ t: "claimAch", id: A.id }, "");
        this.say(`Đã nhận thưởng ${list.length} thành tựu`);
        break;
      }
      case "setTitle":
        run({ t: "setTitle", title: value }, value ? `Danh hiệu: ${value}` : "Bỏ danh hiệu");
        break;
      case "setName":
        if (run({ t: "setName", name: $<HTMLInputElement>("lbName").value }, "Đã lưu tên").ok) Pop.close();
        break;
      case "claimQuest": {
        const q = currentQuest(p);
        if (run({ t: "claimQuest" }, "Nhận thưởng nhiệm vụ!").ok) {
          Pop.close();
          if (q?.gear !== undefined) this.say("Có trang bị mới trong túi đồ");
        }
        break;
      }
      case "questOff":
        run({ t: "skipTutorial", skip: true }, "Đã tắt hướng dẫn");
        Pop.close();
        break;
      case "questOn":
        run({ t: "skipTutorial", skip: false }, "Đã bật hướng dẫn");
        break;
      case "questGo":
        Pop.close();
        return this.questGo(p);
      // ---- chợ, thử thách ----
      case "marketBuy": {
        const r = run({ t: "marketBuy", i: Number(id) }, "Đã nhận hàng");
        if (r.report?.gear[0]) this.say(`Nhận ${itemName(r.report.gear[0])}`);
        break;
      }
      case "marketRefresh":
        run({ t: "marketRefresh", by: "rubies" }, "Hàng mới về");
        break;
      case "marketAd":
        return this.go("marketAd");
      case "extraRun":
        return this.go("extraRun", id);
      case "claimArena":
        run({ t: "claimArena" }, "Đã nhận thưởng đấu trường");
        break;
      case "playTrial":
        return this.go("trial", id);
      case "playEndless":
        return this.go("endless");
      default:
        return;
    }
    this.render();
  }

  private questGo(p: Profile): void {
    const w = currentQuest(p)?.where;
    if (w === "sea") return this.go("sail");
    if (w === "map") return this.go("map");
    if (w === "tavern") return this.open("crew");
    if (w === "market") return this.open("market");
    if (w === "dungeon" || w === "tower" || w === "bosshunt" || w === "arena") {
      this.trialTab = w;
      return this.open("trial");
    }
    this.open("yard", w === "gear" ? "gear" : w === "forge" ? "forge" : "ships");
  }

  /** Bật lại hướng dẫn từ nút ở góc trạm. */
  questOn(): void {
    this.act("questOn", "", "");
  }
}

const railBtn = (id: string, icon: string, name: string, on: boolean, dot: boolean, lock: boolean): string =>
  `<button role="tab" data-act="tab" data-id="${id}" aria-selected="${on}" class="${on ? "on" : ""}${dot && !lock ? " dot" : ""}${lock ? " lock" : ""}" aria-label="${esc(name)}" title="${esc(name)}">${ic(icon)}${lock ? `<i class="mk">${ic("lock")}</i>` : ""}</button>`;
