import { guideRoute, guideStep, type Hint, type Pt } from "../core/guide";
import type { Profile } from "../core/profile";
import { currentQuest, questProgress } from "../core/quests";
import type { GameState } from "../core/state";
import { SKILL_INFO } from "../data/ships";
import { ULT_INFO } from "../data/ultimates";
import { loadText, saveText } from "../platform/storage";
import { ic } from "./kit";

// Dẫn tay người mới: một viên chữ thật ngắn, một bàn tay chỉ đúng chỗ cần chạm, vệt sáng tới mục tiêu (view.guide).
// Trong trận: core/guide.ts quyết định nhắc gì; làm được rồi thì không nhắc lại (cờ "coach" trong máy).
// Ở trạm: chỉ nút của nhiệm vụ đang làm khi người chơi ngừng tay vài giây, chỉ trong mấy nhiệm vụ đầu.

const ALL: Hint[] = ["steer", "fetch", "dock", "bank", "shoot", "card", "skill", "ult", "patch", "dodge"];
/** Bàn tay ở trạm chỉ theo tới nhiệm vụ thứ mấy của Nhật ký, chờ bao lâu không chạm mới hiện. */
const HUB = { quests: 16, wait: 2.2, later: 6 };

const HAND = `<svg viewBox="0 0 64 76" aria-hidden="true"><defs><linearGradient id="hG" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#cfdcf4"/></linearGradient>
<g id="hS"><rect x="15" y="3" width="14" height="44" rx="7"/><rect x="28" y="25" width="12" height="26" rx="6"/><rect x="38.500" y="28" width="11" height="24" rx="5.500"/><rect x="48" y="32" width="10" height="21" rx="5"/><path d="M15 40 L7 31 a5.500 5.500 0 0 0 -8 7.500 L12 56 q4 8 10 9 H48 q10 -3 10 -14 V42 H15Z" transform="translate(1 0)"/></g></defs>
<use href="#hS" fill="none" stroke="#131b42" stroke-width="5" stroke-linejoin="round"/><rect x="17" y="60" width="36" height="14" rx="4" fill="#2bb8c9" stroke="#131b42" stroke-width="3"/><path d="M18 67h34" stroke="#ffd45e" stroke-width="3"/>
<use href="#hS" fill="url(#hG)"/><path d="M40 33v12M49.500 36v10M29 31v13" stroke="#9fb2d8" stroke-width="1.600" stroke-linecap="round" fill="none"/></svg>`;

export interface CoachOut {
  /** Vệt dẫn đường cho view. */
  path: Pt[] | null;
  /** Đang dạy bắn: góc bắn sáng lên. */
  arcs: boolean;
  /** Nhãn HUD cần sáng. */
  mark: string | null;
}
const IDLE: CoachOut = { path: null, arcs: false, mark: null };

type Project = (x: number, y: number, z: number) => { x: number; y: number };

export class Coach {
  private readonly seen: Set<Hint>;
  private readonly pill = document.createElement("div");
  private readonly hand = document.createElement("div");
  private lead = false;
  private moved = 0;
  private prev = { x: 0, z: 0, cargo: 0, banked: 0, kills: 0, cards: 0, ult: 0, sig: 0, patch: 0 };
  private hint: Hint | null = null;
  /** Giây câu hiện tại đã hiện (chống nhấp nháy giữa hai câu). */
  private shown = 0;
  private dodgeT = 0;
  private tick = 0;
  private out: CoachOut = IDLE;
  /** Lần chạm gần nhất (giờ thật, ms): ngừng tay một lúc mới hiện bàn tay ở trạm. */
  private touched = 0;
  private handKey = "";

  constructor(p: Profile) {
    const saved = loadText("coach");
    // đã chơi từ trước khi có phần dẫn tay thì coi như biết hết
    const vet = Object.keys(p.campaign.stars).length > 0 || p.captain.level > 1;
    this.seen = new Set(saved === null ? (vet ? ALL : []) : (saved.split(",").filter(Boolean) as Hint[]));
    this.pill.id = "coach";
    this.pill.hidden = true;
    document.getElementById("hud")!.append(this.pill);
    this.hand.id = "hand";
    this.hand.hidden = true;
    this.hand.innerHTML = HAND;
    document.body.append(this.hand);
    addEventListener("pointerdown", () => (this.touched = performance.now()), { capture: true });
  }

  /** Đang dẫn từng bước ở trận đầu tiên: HUD bớt dòng nhiệm vụ cho đỡ rối. */
  get leading(): boolean {
    return this.lead;
  }

  /** Viên chữ đang hiện: nhãn mép dưới của HUD nhích lên để không đè lên nó. */
  get talking(): boolean {
    return !!this.hint;
  }

  private learn(h: Hint): void {
    if (this.seen.has(h)) return;
    this.seen.add(h);
    saveText("coach", [...this.seen].join(","));
  }

  /** Vào trận mới. first: chưa từng thắng màn này (chỉ màn 1-1 mới dẫn đường từng bước). */
  begin(st: GameState, first: boolean): void {
    this.lead = first && st.stage?.def.id === "1-1" && !(this.seen.has("bank") && this.seen.has("shoot"));
    this.moved = 0;
    this.prev = this.take(st);
    this.set(null);
    this.out = IDLE;
  }

  private take(st: GameState): Coach["prev"] {
    const p = st.player;
    return { x: p.x, z: p.z, cargo: st.cargo.length, banked: st.stage?.delivered ?? 0, kills: st.stats.sunkMerchants, cards: st.stats.cards, ult: st.ult.used, sig: st.skillCooldown[st.loadout.signature], patch: st.skillCooldown.patch };
  }

  /** Người chơi vừa làm được gì thì đánh dấu, khỏi nhắc nữa. */
  private watch(st: GameState): void {
    const a = this.prev, b = this.take(st), d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d < 3) this.moved += d; // nhảy xa là ra lại sau khi nổ, không tính
    if (this.moved > 7) this.learn("steer");
    if (b.cargo > a.cargo) this.learn("fetch"), this.learn("dock");
    if (b.banked > a.banked) this.learn("bank");
    if (b.kills > a.kills) this.learn("shoot");
    if (b.cards > a.cards) this.learn("card");
    if (b.ult > a.ult) this.learn("ult");
    if (b.sig > a.sig + 1) this.learn("skill");
    if (b.patch > a.patch + 1) this.learn("patch");
    this.prev = b;
  }

  /** Mỗi khung trong trận. */
  play(st: GameState, dt: number, project: Project): CoachOut {
    if (this.seen.size >= ALL.length && !this.lead) {
      if (this.hint || !this.hand.hidden) this.set(null);
      return IDLE;
    }
    this.watch(st);
    this.shown += dt;
    this.tick -= dt;
    if (this.tick > 0) return this.out;
    this.tick = 0.12;
    const g = guideStep(st, this.seen, this.moved, this.lead), touch = matchMedia("(pointer: coarse)").matches;
    if (g.hint === "dodge" && (this.dodgeT += 0.12) > 2.4) this.learn("dodge");
    if (g.hint !== this.hint && (this.shown > 0.7 || g.hint)) this.set(g.hint, st, touch);
    this.point(st, g.to, project, touch);
    this.out = { path: g.to ? guideRoute(st, st.player, g.to) : null, arcs: g.hint === "shoot", mark: g.mark };
    return this.out;
  }

  /** Đổi câu trên viên chữ. */
  private set(h: Hint | null, st?: GameState, touch = true): void {
    this.hint = h;
    this.shown = 0;
    this.pill.hidden = !h;
    if (!h || !st) {
      this.hideHand();
      return;
    }
    const key = (k: string): string => (touch ? "" : ` <kbd>${k}</kbd>`), sig = SKILL_INFO[st.loadout.signature], ult = st.baseCls.ultimate;
    const T: Record<Hint, [string, string]> = {
      steer: ["ship", touch ? "Kéo để lái" : "<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> để lái"],
      fetch: ["chest", "Tới trạm lấy rương"],
      dock: ["base", "Thả tay để chất rương"],
      bank: ["base", "Chở về cảng nhà"],
      shoot: ["target", "Áp mạn tàu, súng tự bắn"],
      card: ["cards", "Chọn 1 thẻ"],
      skill: [sig.icon, `${sig.name}${key("Cách")}`],
      ult: [ult ? ULT_INFO[ult].icon : "ultChain", `${ult ? ULT_INFO[ult].name : "Tuyệt kỹ"}${key("R")}`],
      patch: ["patch", `Vá tàu bằng 1 món hàng${key("E")}`],
      dodge: ["target", "Né vòng đỏ!"],
    };
    this.pill.innerHTML = `${ic(T[h][0])}<span>${T[h][1]}</span>`;
    this.pill.className = `h-${h}`;
    this.pill.style.animation = "none";
    void this.pill.offsetWidth;
    this.pill.style.animation = "";
  }

  /** Bàn tay: kéo cần lái về phía mục tiêu, hoặc gõ vào thẻ, nút kỹ năng. */
  private point(st: GameState, to: Pt | null, project: Project, touch: boolean): void {
    const h = this.hint;
    if (h === "steer" && touch && to) {
      const r = document.getElementById("joy")?.getBoundingClientRect(), a = project(st.player.x, 0, st.player.z), b = project(to.x, 0, to.z);
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
      if (r?.width && document.getElementById("joy")!.className.includes("rest")) return this.showHand(r.left + r.width / 2, r.top + r.height / 2, "drag", (dx / L) * 52, (dy / L) * 52);
    }
    const sel = h === "card" ? "#choiceRow .cardC:nth-child(2)" : h === "skill" ? ".skill.big" : h === "ult" ? "#ultB" : h === "patch" ? '.skill[data-skill="patch"]' : "";
    this.at(sel ? document.querySelector<HTMLElement>(sel) : null);
  }

  /** Ở trạm và bảng kết quả: chỉ nút kế tiếp của nhiệm vụ. sheet: trang đang mở ("" = đứng ở trạm). */
  hub(p: Profile, dt: number, where: "hub" | "end", sheet: string): void {
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = 0.15;
    const q = currentQuest(p), n = p.quest.step, idle = (performance.now() - this.touched) / 1000;
    // đang mở cài đặt, chơi chung, cài app, đo máy...: đừng chỉ tay xuyên qua cửa sổ
    if (document.querySelector(".ov.dlg:not([hidden]):not(#popO)")) return this.hideHand();
    if (!q || n >= HUB.quests || idle < (n < 8 ? HUB.wait : HUB.later)) return this.hideHand();
    const done = questProgress(p, q) >= q.n, inTrain = q.where !== "sea" && q.where !== "map";
    const can = (a: string): string => `[data-act="${a}"]:not(:disabled)`, pop = document.getElementById("popO")!;
    let list: string[];
    if (where === "end") list = [inTrain || done ? "#seHomeB" : "#seNextB:not([hidden])", "#seHomeB"];
    else if (!pop.hidden) list = ["claimQuest", "questGo", "equipGear", "enhance", "level", "learn", "buyShip"].map((a) => `#popC ${can(a)}`);
    else if (sheet) list = done ? [`#hubO ${can("claimQuest")}`, "#hubHomeB"] : { equip: [can("autoGear")], shipLevel: [can("level")], enhance: [".gslot.dot"], merge: [can("mergeAll")], ships: [can("buyShip")] }[q.kind as string]?.map((s) => `#hubBody ${s}`) ?? [];
    else if (done) list = [`#hubQuest ${can("claimQuest")}`];
    else if (inTrain) list = [`.bld[data-b="${{ shipyard: "shipyard", gear: "vault", forge: "forge", tavern: "tavern", market: "market" }[q.where as string] ?? ""}"]:not(.lock)`];
    else list = ["#sailB"];
    let e: HTMLElement | null = null;
    for (const s of list) if ((e = document.querySelector<HTMLElement>(s))) break;
    this.at(e);
  }

  private at(e: HTMLElement | null): void {
    const r = e?.getBoundingClientRect();
    if (!e || !r || !r.width || e.closest("[hidden]")) return this.hideHand();
    this.showHand(r.left + r.width / 2, r.top + r.height * 0.6, "tap");
  }

  private showHand(x: number, y: number, how: "tap" | "drag", dx = 0, dy = 0): void {
    const flip = how === "tap" ? x > innerWidth * 0.62 && y > innerHeight * 0.55 : dy > 18, key = `${Math.round(x)}|${Math.round(y)}|${how}|${Math.round(dx / 6)}|${Math.round(dy / 6)}`;
    if (key === this.handKey) return;
    this.handKey = key;
    this.hand.hidden = false;
    this.hand.className = `${how}${flip ? " flip" : ""}`;
    this.hand.style.transform = `translate(${x}px, ${y}px)`;
    for (const e of [this.hand, document.getElementById("joy")!]) {
      e.style.setProperty("--dx", `${dx}px`);
      e.style.setProperty("--dy", `${dy}px`);
    }
  }

  private hideHand(): void {
    if (this.hand.hidden) return;
    this.hand.hidden = true;
    this.handKey = "";
  }

  /** Tạm dừng, mua bán, màn đầu: cất hết. */
  rest(): void {
    this.hideHand();
    if (this.hint) this.set(null);
    this.touched = performance.now();
  }
}
