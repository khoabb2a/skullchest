import { big, lang } from "../i18n/lang";
import { DUNGEON_REWARD } from "../data/trials";
import { skillMax } from "../core/game";
import type { Ship, GameState, SkillId } from "../core/state";
import { sfx } from "../audio/sfx";
import { SKILL_INFO } from "../data/ships";
import { TWINS } from "../data/foes";
import { FOE_TIPS, TIPS } from "./tips";
import { liveStars, runLength } from "../core/stage";
import { ICONS, type IconName } from "./icons";
import { officerFace } from "./crewFace";
import { KIND_ICON } from "./pages/trials";
import { ULT, ULT_INFO, type UltId } from "../data/ultimates";

// HUD bằng DOM phủ trên canvas: chữ sắc nét, dễ làm khả năng tiếp cận.

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

interface Mark {
  id: string;
  x: number;
  z: number;
  /** Biểu tượng (ui/icons.ts), chữ chỉ khi cần tên riêng hoặc con số. */
  icon: string;
  text?: string;
  cls: string;
  /** Chỉ hiện khi ngoài màn hình. */
  offOnly?: boolean;
}

/** Số sát thương trên một tàu: các phát trúng liền nhau cộng dồn vào một số thay vì chồng chữ lên nhau. */
interface HitNum {
  el: HTMLDivElement;
  id: number;
  sum: number;
  cls: string;
  x: number;
  y: number;
  /** Giây từ phát trúng gần nhất, giây từ lúc hiện, độ nảy còn lại. */
  since: number;
  age: number;
  bump: number;
  shown: string;
}

export class Hud {
  private last = "";
  private tags = new Map<string, HTMLDivElement>();
  private toastT = 0;
  private skillEls = new Map<SkillId, HTMLButtonElement>();
  private cargoKey = "";
  private wantedKey = "";
  private pocketKey = "";
  private bossKey = "";

  private ultId: UltId | null = null;
  private ultKey = "";

  constructor(onSkill: (s: SkillId) => void, onUlt: () => void) {
    // biểu tượng pixel dựng từ bitmap (src/ui/icons.ts)
    document.querySelectorAll<HTMLElement>(".ic[data-icon]").forEach((e) => {
      e.innerHTML = ICONS[e.dataset.icon as IconName] ?? "";
    });
    document.querySelectorAll<HTMLButtonElement>(".skill").forEach((b) => {
      this.skillEls.set(b.dataset.skill as SkillId, b);
      b.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        onSkill(b.dataset.skill as SkillId);
      });
    });
    $("ultB").addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      onUlt();
    });
    setTimeout(() => ($("help").hidden = true), 12000);
  }

  /** Nút tuyệt kỹ theo tàu đang lái (ẩn nếu tàu không có). */
  setUltimate(id: UltId | null): void {
    this.ultId = id;
    const b = $("ultB");
    b.hidden = !id;
    if (!id) return;
    const info = ULT_INFO[id];
    b.setAttribute("aria-label", `Tuyệt kỹ: ${info.name}`);
    b.title = `${info.name} (R): ${info.desc}`;
    b.querySelector(".ic")!.innerHTML = ICONS[info.icon as IconName] ?? "";
    b.querySelector("span")!.textContent = info.short;
  }

  /** Nút kỹ năng lớn (ô thứ ba) đổi theo kỹ năng riêng của tàu đang lái. */
  setSignature(sk: SkillId): void {
    const b = document.querySelector<HTMLButtonElement>(".skill.big")!;
    const old = b.dataset.skill as SkillId;
    if (old === sk) return;
    this.skillEls.delete(old);
    const info = SKILL_INFO[sk];
    b.dataset.skill = sk;
    b.setAttribute("aria-label", info.name);
    b.innerHTML = `<b class="ic">${ICONS[info.icon as IconName] ?? ""}</b><span>${info.short}</span><i></i>`;
    this.skillEls.set(sk, b);
  }

  show(on: boolean): void {
    $("hud").hidden = !on;
  }

  private queue: { text: string; seconds: number }[] = [];
  private current = "";

  /** Thông báo giữa màn hình. Đang có thông báo quan trọng thì xếp hàng (tối đa 3, bỏ trùng). */
  toast(text: string, seconds = 2, urgent = false): void {
    if (text === this.current && this.toastT > 0) {
      this.toastT = Math.max(this.toastT, seconds);
      return;
    }
    if (!urgent && this.toastT > 0.7) {
      if (!this.queue.some((q) => q.text === text) && this.queue.length < 3) this.queue.push({ text, seconds });
      return;
    }
    this.showToast(text, seconds);
  }

  private showToast(text: string, seconds: number): void {
    const e = $("toast");
    e.textContent = text;
    e.classList.add("on");
    this.current = text;
    this.toastT = seconds;
  }

  private crewT = 0;
  /** Sĩ quan dùng tài lẻ: chân dung trượt vào mép trái với câu hô ngắn. */
  crewSay(id: string, shout: string): void {
    const e = $("crewP");
    e.innerHTML = `<span class="portrait">${officerFace(id)}</span><b></b>`;
    e.lastElementChild!.textContent = shout;
    e.classList.remove("on");
    void e.offsetWidth;
    e.classList.add("on");
    this.crewT = 1.8;
  }

  private nums: HitNum[] = [];
  private spareNums: HTMLDivElement[] = [];

  /** Tàu id trúng đòn dmg: cộng vào số đang bay trên tàu đó, không có thì hiện số mới. crit: số to màu vàng; hurt: tàu ta mất máu; held: khiên tàu ta đỡ hết. */
  hitNum(id: number, x: number, y: number, dmg: number, cls: "dmg" | "crit" | "hurt" | "held"): void {
    let n = this.nums.find((o) => o.id === id && o.since < 0.45 && o.age < 1.6);
    if (!n) {
      const el = this.spareNums.pop() ?? $("hud").appendChild(document.createElement("div"));
      el.hidden = false;
      n = { el, id, sum: 0, cls: "", x, y, since: 0, age: 0, bump: 0, shown: "" };
      this.nums.push(n);
    }
    n.sum += dmg;
    n.since = 0;
    n.bump = 1;
    n.x += (x - n.x) * 0.4;
    n.y += (y - n.y) * 0.4;
    if (n.cls !== cls && n.cls !== "crit") n.el.className = `ft num ${(n.cls = cls)}`;
  }

  private stepNums(dt: number): void {
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i]!;
      n.since += dt;
      n.age += dt;
      n.bump = Math.max(0, n.bump - dt * 7);
      const out = Math.max(0, (n.since - 0.5) / 0.4);
      if (out >= 1) {
        n.el.hidden = true;
        this.spareNums.push(n.el);
        this.nums.splice(i, 1);
        continue;
      }
      const lift = 6 + 18 * Math.min(1, n.age * 2.5) + 20 * out, text = `${n.cls === "hurt" || n.cls === "held" ? "-" : ""}${Math.round(n.sum)}`;
      n.el.style.transform = `translate(${n.x.toFixed(1)}px, ${(n.y - lift).toFixed(1)}px) translate(-50%, -50%) scale(${(1 + 0.4 * n.bump * n.bump).toFixed(3)})`;
      n.el.style.opacity = (1 - out).toFixed(2);
      if (text !== n.shown) n.el.textContent = n.shown = text;
    }
  }

  /** Vào trận mới: bỏ thông báo và số sát thương của trận trước. */
  clearToasts(): void {
    this.stepNums(9);
    this.queue = [];
    this.toastT = 0;
    this.current = "";
    $("toast").classList.remove("on");
    $("crewP").classList.remove("on");
  }

  private red = 0;

  /** Thân tàu trúng đòn: viền đỏ quanh màn hình loé lên theo phần máu vừa mất (part, 0..1), thanh máu rung. */
  hurt(part: number): void {
    this.red = Math.min(1, Math.max(this.red, 0.25 + part * 6));
    const m = $("hullB").parentElement!;
    m.classList.remove("shake");
    void m.offsetWidth;
    m.classList.add("shake");
  }

  private sunkSec = -1;
  private tipI = Math.floor(Math.random() * TIPS.length);

  /** Tàu chìm: hiện bảng đếm ngược hồi sinh (số giây do lõi quyết định), số món mất và một mẹo (ưu tiên mẹo về địch đang ở gần). */
  sunk(seconds: number, lost: number, near: string[] = []): void {
    $("sunkO").hidden = false;
    $("sunkN").textContent = String(Math.ceil(seconds));
    $("sunkL").textContent = lost ? `Mất ${lost} món hàng` : "";
    this.tipI = (this.tipI + 1) % TIPS.length;
    const own = near.flatMap((k) => FOE_TIPS[k] ?? []);
    $("sunkTip").textContent = own.length ? own[this.tipI % own.length]! : TIPS[this.tipI]!;
    this.sunkSec = Math.ceil(seconds);
  }

  /** Chữ bay lên một lần: nhặt hàng, giao hàng. */
  floatText(px: number, py: number, text: string): void {
    const e = document.createElement("div");
    e.className = "ft";
    e.textContent = text;
    e.style.left = `${px}px`;
    e.style.top = `${py}px`;
    $("hud").appendChild(e);
    setTimeout(() => e.remove(), 1000);
  }

  /** me = tàu của máy này (khách trong phòng chơi chung lái tàu đồng đội). */
  update(state: GameState, dt: number, project: (x: number, y: number, z: number) => { x: number; y: number }, me: Ship = state.player): void {
    const guest = me !== state.player;
    this.stepNums(dt);
    if (this.crewT > 0 && (this.crewT -= dt) <= 0) $("crewP").classList.remove("on");
    if (this.red > 0) {
      this.red = Math.max(0, this.red - dt * 2.4);
      $("hurt").style.opacity = this.red.toFixed(2);
    }
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) {
        const next = this.queue.shift();
        if (next) this.showToast(next.text, next.seconds);
        else {
          this.current = "";
          $("toast").classList.remove("on");
        }
      }
    }
    // đếm ngược hồi sinh: số to nảy mỗi giây, 3 giây cuối có tiếng tích tắc
    const sinking = me.sinking > 0;
    if (!sinking && !$("sunkO").hidden) {
      $("sunkO").hidden = true;
      this.sunkSec = -1;
    }
    if (sinking && !$("sunkO").hidden) {
      const sec = Math.max(1, Math.ceil(guest ? state.allyRespawn : state.respawnTimer));
      if (sec !== this.sunkSec) {
        this.sunkSec = sec;
        const n = $("sunkN");
        n.textContent = String(sec);
        n.classList.toggle("last", sec <= 3);
        n.classList.remove("tick");
        void n.offsetWidth;
        n.classList.add("tick");
        if (sec <= 3) sfx.tick(sec === 1);
      }
    }
    const rem = Math.max(0, runLength(state) - state.t);
    // vô tận không có giờ kết thúc: hiện giờ đã trụ được
    const sec = state.stage?.def.kind === "endless" ? state.t : rem;
    const mmss = `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
    const clock = state.endless ? "Vùng lặng" : mmss;
    const p = me;
    const n = state.cargo.length, cap = state.player.cls.cargoCapacity;
    const load = `${n} trên ${cap} món hàng`;
    const key = `${clock}|${state.stats.gold}|${load}`;
    if (key !== this.last) {
      this.last = key;
      $("clockT").textContent = clock;
      $("goldN").textContent = String(state.stats.gold);
      $("cargoT").textContent = load;
      $("cargoP").classList.toggle("full", n >= cap);
    }
    // hàng ô khoang: mỗi món trên boong một biểu tượng, ô trống mờ (giống thanh hàng của mẫu)
    const ck = `${state.cargo.join(",")}|${cap}`;
    if (ck !== this.cargoKey) {
      const grew = state.cargo.length > (this.cargoKey ? this.cargoKey.split("|")[0]!.split(",").filter(Boolean).length : 0);
      this.cargoKey = ck;
      let html = "";
      for (let i = 0; i < cap; i++) {
        const k = state.cargo[i];
        const cls = k && grew && i === state.cargo.length - 1 ? "ic new" : "ic";
        html += `<b class="${cls}">${k ? ICONS[k] : ICONS.slot}</b>`;
      }
      $("cargoI").innerHTML = html;
    }
    $("mark").style.left = `${(state.endless ? 0.3 : Math.min(1, state.t / runLength(state))) * 100}%`;
    $("bar").classList.toggle("low", !state.endless && rem < 20);
    this.updateObjective(state);
    $("hullB").style.width = `${Math.max(0, (p.hp / p.cls.maxHp) * 100)}%`;
    const sh = $("shieldB");
    sh.parentElement!.hidden = p.shieldMax <= 0;
    sh.style.width = `${p.shieldMax > 0 ? Math.max(0, (p.shield / p.shieldMax) * 100) : 0}%`;
    sh.parentElement!.classList.toggle("down", p.shieldWait > 0);
    $("xpB").style.width = `${(state.xp / state.nextLevelXp) * 100}%`;
    $("lvN").textContent = String(state.level);
    // sao truy nã (chế độ biển êm không có)
    const stars = Math.floor(state.wanted);
    const wk = state.endless ? "-" : String(stars);
    if (wk !== this.wantedKey) {
      const w = $("wanted");
      const up = this.wantedKey !== "" && Number(wk) > Number(this.wantedKey);
      this.wantedKey = wk;
      w.hidden = state.endless || stars === 0;
      w.innerHTML = [0, 1, 2].map((i) => `<i class="ic">${i < stars ? ICONS.star : ICONS.starOff}</i>`).join("");
      w.classList.remove("hot");
      if (up) {
        void w.offsetWidth;
        w.classList.add("hot");
      }
    }
    // đồ bỏ túi: Ngọc Hải Linh, mảnh bản vẽ, mảnh bản đồ
    const pk = state.pocket, needMaps = state.loadout.mapPieces;
    const pkKey = `${pk.pearls}|${pk.shards}|${pk.maps}|${!!state.happen.treasure}`;
    if (pkKey !== this.pocketKey) {
      this.pocketKey = pkKey;
      const parts: string[] = [];
      if (pk.pearls) parts.push(`<span title="Ngọc Tinh Linh"><i class="ic">${ICONS.pearl}</i>${pk.pearls}</span>`);
      if (pk.shards) parts.push(`<span title="Mảnh bản vẽ"><i class="ic">${ICONS.shard}</i>${pk.shards}</span>`);
      if (pk.maps || state.happen.treasure) parts.push(`<span title="Mảnh bản đồ"><i class="ic">${ICONS.map}</i>${state.happen.treasure ? "X" : `${pk.maps}/${needMaps}`}</span>`);
      $("pocket").innerHTML = parts.join("");
      $("pocket").hidden = !parts.length;
    }
    // thanh máu boss: Kraken đã trồi đầu, hoặc Đô đốc Sắt
    const kind = state.stage?.def.kind;
    const tgt = kind === "chase" || kind === "boss" || kind === "duel" || kind === "goldrush" ? state.stage!.targets[0] : undefined;
    const boss = state.ships.find((s) => s.sinking === 0 && ((s.cls.id === "kraken" && !s.hidden) || s.cls.id === "navy_admiral" || s.cls.id === "navy_captain" || s.id === tgt));
    const bays = boss?.cls.carrier ? state.ships.filter((b) => b.attach?.to === boss.id && b.alive && b.sinking === 0).length : 0;
    // đoàn tàu vàng không nổ: thanh đầy dần theo số vàng đã bắn ra so với mức tối đa
    const rush = kind === "goldrush" ? DUNGEON_REWARD.gold(state.stage!.def.power, state.stage!.score).gold! / DUNGEON_REWARD.gold(state.stage!.def.power, 1e9).gold! : -1;
    const fill = boss ? (rush >= 0 && boss.id === tgt ? rush : boss.hp / boss.cls.maxHp) : 0;
    // Song Sinh: hai thanh nửa, chiếc đang gục thì thanh của nó chạy theo giây tới lúc sống lại
    const B = state.boss, twin = boss && B?.kind === "twins" ? state.ships.find((s) => s.id === B.decoys[0]) : undefined;
    const half = (s: Ship): number => (B!.down === s.id ? 1 - B!.rebuild / TWINS.down : s.hp / s.cls.maxHp);
    const fill2 = twin ? half(twin) : 0, fill1 = twin ? half(boss!) : fill, wait = twin && B!.down >= 0 ? Math.ceil(B!.rebuild) : 0;
    const bk = boss ? `${boss.id}|${Math.ceil(fill1 * 200)}|${Math.ceil(fill2 * 200)}|${wait}|${bays}` : "";
    if (bk !== this.bossKey) {
      this.bossKey = bk;
      $("boss").hidden = !boss;
      if (boss) {
        $("bossN").innerHTML = `${boss.cls.name}${bays ? ` <span class="bay">${ICONS.shield}</span>`.repeat(bays) : ""}${wait ? ` <span class="bay">${ICONS.replay}</span> ${wait}` : ""}`;
        const E = $("boss"), b2 = $("bossB2"), m1 = $("bossB").parentElement!, m2 = b2.parentElement!;
        $("bossB").style.width = `${Math.max(0, fill1 * 100)}%`;
        b2.style.width = `${Math.max(0, fill2 * 100)}%`;
        m2.hidden = !twin;
        m1.classList.toggle("back", !!twin && B!.down === boss.id);
        m2.classList.toggle("back", !!twin && B!.down === twin.id);
        E.classList.toggle("pair", !!twin);
        E.classList.toggle("king", B?.kind === "king" && boss.id === B.id);
        E.classList.toggle("rush", rush >= 0);
      }
    }
    if (this.ultId) {
      const U = guest ? state.allyUlt : state.ult, full = U.charge >= ULT.max, key = `${Math.floor(U.charge)}|${U.time > 0}`;
      if (key !== this.ultKey) {
        this.ultKey = key;
        const b = $("ultB");
        b.style.setProperty("--charge", `${U.time > 0 ? 100 : (U.charge / ULT.max) * 100}%`);
        b.classList.toggle("ready", full && U.time <= 0);
        b.classList.toggle("on", U.time > 0);
        b.classList.toggle("off", !full && U.time <= 0);
      }
    }
    for (const [s, b] of this.skillEls) {
      const cd = guest && s === "windSurge" ? state.allySurgeCd : state.skillCooldown[s], max = skillMax(state, s);
      b.style.setProperty("--cd", `${(cd / max) * 100}%`);
      b.classList.toggle("off", cd > 0 || (s === "patch" && state.cargo.length === 0));
    }
    this.updateTags(state, project, me);
  }

  private objKey = "";
  private questKey = "";
  /** Id nhãn đang là mục tiêu nhiệm vụ ("i<id>" đảo, "home", "s<id>" tàu). */
  private questTarget: string | null = null;

  /** Nhãn phần dẫn tay muốn sáng lên (thay cho mục tiêu nhiệm vụ). */
  guideMark: string | null = null;
  /** Chừa thêm chỗ ở mép dưới cho viên chữ dẫn tay (px). */
  lift = 0;

  /** Dòng nhiệm vụ dẫn dắt dưới mục tiêu màn (main đặt vài lần mỗi giây); null là ẩn. */
  setQuest(text: string | null, done: boolean, target: string | null): void {
    this.questTarget = target;
    const key = text === null ? "" : `${text}|${done}`;
    if (key === this.questKey) return;
    const grew = this.questKey !== "" && key !== "";
    this.questKey = key;
    const box = $("questL");
    box.hidden = text === null;
    if (text === null) return;
    $("questT").textContent = text;
    box.classList.toggle("done", done);
    if (grew) {
      box.classList.remove("up");
      void box.offsetWidth;
      box.classList.add("up");
    }
  }

  /** Dòng mục tiêu dưới đồng hồ: tiến độ màn + 3 sao đang giữ được. */
  private updateObjective(state: GameState): void {
    const S = state.stage;
    const box = $("obj");
    if (!S) {
      box.hidden = true;
      this.objKey = "";
      return;
    }
    const D = S.def;
    let text = "";
    if (D.kind === "raid" || D.kind === "fort") text = `${S.progress}/${D.goal}`;
    else if (D.kind === "fleet") {
      const left = S.waveIds.filter((id) => state.ships.some((s) => s.id === id && s.sinking === 0)).length;
      text = left ? `${S.wave + 1}/${D.goal} · còn ${left}` : `${Math.min(D.goal, S.wave + 2)}/${D.goal}`;
    } else if (D.kind === "goldrush") text = `+${big(DUNGEON_REWARD.gold(D.power, S.score).gold!)}`;
    else if (D.kind === "endless") text = `Đợt ${Math.max(1, S.wave + 1)} · ${big(S.score)}`;
    // săn thuyền vàng, boss, đấu tay đôi: chỉ biểu tượng, tên đã có ở thanh máu và thông báo đầu trận
    const st = liveStars(state);
    const key = `${text}|${st.join()}`;
    if (key === this.objKey) return;
    const grew = this.objKey !== "" && this.objKey.split("|")[0] !== text;
    this.objKey = key;
    box.hidden = !text && D.chapter === 0;
    $("objT").textContent = text;
    const ico = ICONS[KIND_ICON[D.kind] as IconName];
    if ($("objI").dataset.k !== D.kind) {
      $("objI").dataset.k = D.kind;
      $("objI").innerHTML = ico;
    }
    $("objS").innerHTML = D.chapter === 0 ? "" : st.map((on, i) => `<i class="ic" title="${["Thắng màn", "Không nổ tàu", "Mục tiêu riêng"][i]}">${on ? ICONS.star : ICONS.starOff}</i>`).join("");
    if (grew) {
      box.classList.remove("up");
      void box.offsetWidth;
      box.classList.add("up");
    }
  }

  /** Tên người chơi kia (chơi chung). */
  mate = "";

  private updateTags(state: GameState, project: (x: number, y: number, z: number) => { x: number; y: number }, me: Ship): void {
    const marks: Mark[] = [];
    const mate = me === state.player ? state.ally : state.player;
    if (mate && mate.sinking === 0) marks.push({ id: "mate", x: mate.x, z: mate.z, icon: "coop", text: this.mate || "Đồng đội", cls: "mate" });
    for (const I of state.islands) {
      if (I.kind !== "treasure") continue;
      if (I.fort) {
        if (state.stage && !state.stage.result && state.stage.progress < state.stage.def.goal) marks.push({ id: `i${I.id}`, x: I.x, z: I.z, icon: "tower", cls: "nav", offOnly: true });
        continue;
      }
      if (I.chests === 0) continue;
      marks.push({ id: `i${I.id}`, x: I.dockX, z: I.dockZ, icon: "chest", text: String(I.chests), cls: "" });
    }
    const n = state.cargo.length;
    if (state.stage?.def.kind !== "duel") marks.push({ id: "home", x: state.home.dockX, z: state.home.dockZ, icon: "base", text: n ? "Trả hàng" : "", cls: n ? "gold" : "" });
    for (const s of state.ships) {
      if (s.sinking > 0 || s.hidden || s.ghost) continue;
      const at = { x: s.x, z: s.z };
      if (s.attach || s.cls.id === "fighter" || s.cls.id === "ghost_decoy") {
        if (state.focusId === s.id) marks.push({ id: `f${s.id}`, ...at, icon: "target", cls: "focus" });
        continue;
      }
      const id = `s${s.id}`;
      if (state.boss?.kind === "twins" && state.boss.down === s.id) marks.push({ id, ...at, icon: "replay", text: String(Math.ceil(state.boss.rebuild)), cls: "gold" });
      else if (s.cls.boss || s.cls.ai === "twin" || s.cls.carrier || s.cls.id === "navy_admiral") marks.push({ id, ...at, icon: "skull", cls: "nav" });
      else if (s.cls.id === "navy_captain") marks.push({ id, ...at, icon: "crown", cls: "nav" });
      else if (s.faction === "rival") marks.push({ id, ...at, icon: "swords", text: s.cls.name, cls: "nav" });
      else if (s.cls.id === "gold_convoy" || s.cls.id === "gold_ship") marks.push({ id, ...at, icon: "coin", cls: "gold" });
      else if (s.cls.id === "fort_tower") marks.push({ id, ...at, icon: "tower", cls: "nav", offOnly: state.focusId !== s.id });
      else if (s.faction === "navy") marks.push({ id, ...at, icon: "foe", cls: "nav", offOnly: true });
      if (s.faction === "trader") marks.push({ id, ...at, icon: "sack", text: state.happen.trader?.robbed ? "" : "Cập mạn mua hàng", cls: state.happen.trader?.robbed ? "nav" : "trade" });
      if (state.focusId === s.id && s.faction !== "trader") marks.push({ id: `f${s.id}`, ...at, icon: "target", cls: "focus" });
    }
    const spot = state.mark && state.ships.find((s) => s.id === state.mark!.id);
    if (spot) marks.push({ id: "spot", x: spot.x, z: spot.z, icon: "crit", text: `+${Math.round(state.mark!.v * 100)}%`, cls: "gold" });
    const TR = state.happen.treasure;
    if (TR) marks.push({ id: "treasure", x: TR.x, z: TR.z, icon: "map", text: TR.dig > 0 ? "Đang đào..." : "Kho báu", cls: "gold" });
    const K = state.happen.kraken;
    if (K && K.phase >= 1 && K.phase < 4) marks.push({ id: "lair", x: K.x, z: K.z, icon: "tentacle", cls: "nav", offOnly: K.phase > 1 });
    // mục tiêu nhiệm vụ: nhãn sẵn có được tô vàng và luôn hiện; tàu buôn chưa có nhãn thì thêm
    const qt = this.guideMark ?? this.questTarget;
    if (qt) {
      const m = marks.find((x) => x.id === qt);
      if (m) {
        m.cls += " quest";
        m.offOnly = false;
      } else if (qt[0] === "s") {
        const s = state.ships.find((o) => `s${o.id}` === qt && o.sinking === 0);
        if (s) marks.push({ id: qt, x: s.x, z: s.z, icon: "sack", cls: "quest" });
      }
    }
    // vùng đặt nhãn: chừa góc trên (đồng hồ, vàng) và dải dưới (khoang hàng, nút kỹ năng)
    const W = window.innerWidth, H = window.innerHeight, pad = 64;
    const L = 72, Rr = W - 72, T = 78, B = H - (W < 700 || H < 420 ? 112 : 128) - this.lift;
    const seen = new Set<string>();
    type Lab = { e: HTMLDivElement; x: number; y: number; w: number; h: number; tx: number; ty: number; edge: "" | "t" | "b" | "l" | "r" };
    const labs: Lab[] = [];
    for (const m of marks) {
      let e = this.tags.get(m.id);
      if (!e) {
        e = document.createElement("div");
        e.className = "tag";
        e.innerHTML = "<span></span><i></i>";
        $("tags").appendChild(e);
        this.tags.set(m.id, e);
      }
      seen.add(m.id);
      const { x: tx, y: ty } = project(m.x, 2.4, m.z);
      const on = tx > pad && tx < W - pad && ty > pad && ty < B;
      if (m.offOnly && on) {
        e.style.display = "none";
        continue;
      }
      e.style.display = "";
      e.className = `tag ${m.cls}`;
      const key = `${m.icon}|${m.text ?? ""}`;
      if (e.dataset.k !== key) {
        e.dataset.k = key;
        const T = e.firstChild as HTMLElement;
        T.innerHTML = `<b class="ic">${ICONS[m.icon as IconName] ?? ""}</b>`;
        if (m.text) T.append(m.text);
        lang.flush();
      }
      const lab: Lab = { e, x: tx, y: ty, w: e.offsetWidth || 120, h: e.offsetHeight || 26, tx, ty, edge: "" };
      if (on) lab.y -= 26;
      else {
        // kéo nhãn về mép vùng đặt nhãn theo hướng từ tâm tới mục tiêu
        const cx = W / 2, cy = (T + B) / 2, dx = tx - cx, dy = ty - cy;
        const kx = (dx > 0 ? Rr - cx : cx - L) / Math.abs(dx || 1e-6), ky = (dy > 0 ? B - cy : cy - T) / Math.abs(dy || 1e-6);
        const k = Math.min(kx, ky);
        lab.x = cx + dx * k;
        lab.y = cy + dy * k;
        lab.edge = ky <= kx ? (dy > 0 ? "b" : "t") : dx > 0 ? "r" : "l";
      }
      labs.push(lab);
    }
    // nhãn trên cùng một mép: xếp theo thứ tự dọc mép rồi giãn cho khỏi chồng, cả dãy dồn vào trong màn hình
    const gap = 6;
    for (const edge of ["t", "b"] as const) {
      const row = labs.filter((l) => l.edge === edge).sort((a, b) => a.x - b.x);
      for (let i = 1; i < row.length; i++) row[i]!.x = Math.max(row[i]!.x, row[i - 1]!.x + (row[i - 1]!.w + row[i]!.w) / 2 + gap);
      const last = row[row.length - 1];
      if (last) {
        const over = last.x + last.w / 2 - (W - 6);
        if (over > 0) for (const l of row) l.x -= over;
        for (let i = 0; i < row.length; i++) row[i]!.x = Math.max(row[i]!.x, i ? row[i - 1]!.x + (row[i - 1]!.w + row[i]!.w) / 2 + gap : row[i]!.w / 2 + 6);
      }
    }
    for (const edge of ["l", "r"] as const) {
      const col = labs.filter((l) => l.edge === edge).sort((a, b) => a.y - b.y);
      for (let i = 1; i < col.length; i++) col[i]!.y = Math.max(col[i]!.y, col[i - 1]!.y + (col[i - 1]!.h + col[i]!.h) / 2 + 4);
      const last = col[col.length - 1];
      if (last && last.y > B) for (const l of col) l.y -= last.y - B;
    }
    // nhãn trong màn hình: tránh các nhãn đã đặt bằng cách dịch lên/xuống từng nấc
    const placed: Lab[] = labs.filter((l) => l.edge !== "");
    for (const l of labs) {
      if (l.edge !== "") continue;
      for (let k = 0; k < 6 && placed.some((q) => Math.abs(q.y - l.y) < (q.h + l.h) / 2 + 2 && Math.abs(q.x - l.x) < (q.w + l.w) / 2 + 4); k++) l.y += l.y < H / 2 ? 28 : -28;
      placed.push(l);
    }
    // nhãn không đè bảng góc trên trái (đồng hồ, mục tiêu màn, nhiệm vụ), góc trên phải (vàng, tạm dừng):
    // đẩy xuống dưới bảng; không đè khoang hàng và nút kỹ năng ở đáy: đẩy lên trên
    const top = [$("clock").getBoundingClientRect(), $("tr").getBoundingClientRect()];
    const bottom = [$("cargoP").getBoundingClientRect(), $("skills").getBoundingClientRect()];
    const hit = (l: Lab, r: DOMRect): boolean => r.height > 0 && l.x + l.w / 2 > r.left - 4 && l.x - l.w / 2 < r.right + 4 && l.y + l.h / 2 > r.top - 4 && l.y - l.h / 2 < r.bottom + 4;
    for (const l of labs) {
      l.x = Math.min(W - l.w / 2 - 4, Math.max(l.w / 2 + 4, l.x));
      for (const r of top) if (hit(l, r)) l.y = r.bottom + l.h / 2 + 6;
      for (const r of bottom) if (hit(l, r)) l.y = r.top - l.h / 2 - 6;
    }
    for (const l of labs) {
      l.e.style.left = `${l.x}px`;
      l.e.style.top = `${l.y}px`;
      const arrow = l.e.lastChild as HTMLElement;
      if (l.edge === "") {
        arrow.style.display = "none";
        continue;
      }
      // mũi tên chỉ từ vị trí cuối của nhãn tới mục tiêu, đặt ngay ngoài mép nhãn
      arrow.style.display = "";
      const ang = Math.atan2(l.ty - l.y, l.tx - l.x);
      const ca = Math.abs(Math.cos(ang)) || 1e-6, sa = Math.abs(Math.sin(ang)) || 1e-6;
      const dist = Math.min(l.w / 2 / ca, l.h / 2 / sa) + 3;
      arrow.style.transform = `translateY(-50%) rotate(${ang}rad) translateX(${dist}px)`;
    }
    for (const [id, e] of this.tags)
      if (!seen.has(id)) {
        e.remove();
        this.tags.delete(id);
      }
  }
}
