import { DUNGEON_REWARD } from "../data/trials";
import { skillMax } from "../core/game";
import type { Ship, GameState, SkillId } from "../core/state";
import { sfx } from "../audio/sfx";
import { BALANCE } from "../data/balance";
import { SHIPS, SKILL_INFO } from "../data/ships";
import { TIPS } from "./tips";
import { liveStars, runLength } from "../core/stage";
import { ICONS, type IconName } from "./icons";
import { ULT, ULT_INFO, type UltId } from "../data/ultimates";

// HUD bằng DOM phủ trên canvas: chữ sắc nét, dễ làm khả năng tiếp cận.

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

interface Mark {
  id: string;
  x: number;
  z: number;
  text: string;
  cls: string;
  /** Chỉ hiện khi ngoài màn hình. */
  offOnly?: boolean;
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

  clearToasts(): void {
    this.queue = [];
    this.toastT = 0;
    this.current = "";
    $("toast").classList.remove("on");
  }

  /** Bị bắn trúng: viền đỏ quanh màn hình loé lên, thanh máu rung. */
  hurt(): void {
    const h = $("hurt");
    h.classList.add("on");
    void h.offsetWidth;
    setTimeout(() => h.classList.remove("on"), 60);
    const m = $("hullB").parentElement!;
    m.classList.remove("shake");
    void m.offsetWidth;
    m.classList.add("shake");
  }

  private sunkSec = -1;
  private tipI = Math.floor(Math.random() * TIPS.length);

  /** Tàu chìm: hiện bảng đếm ngược hồi sinh (số giây do lõi quyết định), số món mất và một mẹo. */
  sunk(seconds: number, lost: number): void {
    $("sunkO").hidden = false;
    $("sunkN").textContent = String(Math.ceil(seconds));
    $("sunkL").textContent = lost ? `Mất ${lost} món hàng trên lưng tàu` : "";
    this.tipI = (this.tipI + 1) % TIPS.length;
    $("sunkTip").textContent = `Mẹo: ${TIPS[this.tipI]}`;
    this.sunkSec = Math.ceil(seconds);
  }

  floatText(px: number, py: number, text: string, cls = "", sub = ""): void {
    const e = document.createElement("div");
    e.className = `ft ${cls}`;
    e.textContent = text;
    if (sub) {
      const s = document.createElement("small");
      s.textContent = sub;
      e.prepend(s);
    }
    e.style.left = `${px}px`;
    e.style.top = `${py}px`;
    $("hud").appendChild(e);
    setTimeout(() => e.remove(), 1000);
  }

  /** me = tàu của máy này (khách trong phòng chơi chung lái tàu đồng đội). */
  update(state: GameState, dt: number, project: (x: number, y: number, z: number) => { x: number; y: number }, me: Ship = state.player): void {
    const guest = me !== state.player;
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
    const mmss = `${Math.floor(rem / 60)}:${String(Math.floor(rem % 60)).padStart(2, "0")}`;
    const clock = state.endless ? "Vùng lặng" : state.stage ? `${state.stage.def.chapter ? `${state.stage.def.id} · còn` : "Còn"} ${mmss}` : `${mmss} tới nửa đêm`;
    const p = me;
    const n = state.cargo.length, cap = state.player.cls.cargoCapacity;
    const load = n === 0 ? "Khoang trống" : `${n}/${cap} món · ${n < 3 ? "nhẹ tênh" : n < cap - 1 ? "hơi nặng" : n < cap ? "nặng, chạy chậm" : "đầy lưng tàu"}`;
    const key = `${clock}|${state.stats.gold}|${load}`;
    if (key !== this.last) {
      this.last = key;
      $("clockT").textContent = clock;
      $("goldN").textContent = String(state.stats.gold);
      $("cargoT").textContent = load;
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
    $("mark").style.left = `${(state.endless ? 0.3 : Math.min(1, state.t / runLength(state))) * 120}px`;
    this.updateObjective(state);
    $("hullB").style.width = `${Math.max(0, (p.hp / p.cls.maxHp) * 100)}%`;
    const sh = $("shieldB");
    sh.parentElement!.hidden = p.shieldMax <= 0;
    sh.style.width = `${p.shieldMax > 0 ? Math.max(0, (p.shield / p.shieldMax) * 100) : 0}%`;
    sh.parentElement!.classList.toggle("down", p.shieldWait > 0);
    $("xpB").style.width = `${(state.xp / state.nextLevelXp) * 100}%`;
    $("lvN").textContent = `Cấp ${state.level}`;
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
    const bk = boss ? `${boss.id}|${Math.ceil(fill * 200)}|${bays}` : "";
    if (bk !== this.bossKey) {
      this.bossKey = bk;
      $("boss").hidden = !boss;
      if (boss) {
        $("bossN").textContent = bays ? `${boss.cls.name} · khiên: còn ${bays} ${boss.cls.boss === "storm" ? "trụ" : "khoang phóng"}` : boss.cls.name;
        $("bossB").style.width = `${Math.max(0, fill * 100)}%`;
        $("boss").classList.toggle("rush", rush >= 0);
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
    if (D.kind === "raid") text = `Chở về cảng ${S.progress}/${D.goal} món`;
    else if (D.kind === "fleet") {
      const left = S.waveIds.filter((id) => state.ships.some((s) => s.id === id && s.sinking === 0)).length;
      text = S.wave < 0 ? `Đợt 1/${D.goal} sắp tới` : left ? `Đợt ${S.wave + 1}/${D.goal} · còn ${left} tàu` : S.progress >= D.goal ? "Sạch bóng địch!" : `Đợt ${S.wave + 2}/${D.goal} sắp tới`;
    } else if (D.kind === "chase") text = "Hạ thuyền vàng";
    else if (D.kind === "fort") text = `Phá tháp pháo ${S.progress}/${D.goal}`;
    else if (D.kind === "goldrush") text = `Bắn đoàn tàu vàng · +${DUNGEON_REWARD.gold(D.power, S.score).gold!.toLocaleString("vi-VN")} vàng`;
    else if (D.kind === "duel") text = state.ring?.warned ? "Vòng bão đang thu hẹp!" : `Đấu tay đôi · ${D.name}`;
    else if (D.kind === "endless") text = S.wave < 0 ? `Vô tận · đợt 1 sắp tới · ${S.score} điểm` : `Vô tận · đợt ${S.wave + 1} · ${S.score} điểm`;
    else {
      const id = D.waves?.[0]?.[0] ?? "", nm = SHIPS[id]?.name ?? "boss";
      text = S.wave < 0 ? `${nm} sắp tới...` : `Hạ ${nm}`;
    }
    const st = liveStars(state);
    const key = `${text}|${st.join()}`;
    if (key === this.objKey) return;
    const grew = this.objKey !== "" && this.objKey.split("|")[0] !== text;
    this.objKey = key;
    box.hidden = false;
    $("objT").textContent = text;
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
    if (mate && mate.sinking === 0) marks.push({ id: "mate", x: mate.x, z: mate.z, text: this.mate || "Đồng đội", cls: "mate" });
    for (const I of state.islands) {
      if (I.kind !== "treasure") continue;
      if (I.fort) {
        if (state.stage && !state.stage.result && state.stage.progress < state.stage.def.goal) marks.push({ id: `i${I.id}`, x: I.x, z: I.z, text: "Pháo đài", cls: "nav", offOnly: true });
        continue;
      }
      if (I.chests === 0 && Math.hypot(I.x - state.player.x, I.z - state.player.z) > 30) continue;
      marks.push({ id: `i${I.id}`, x: I.dockX, z: I.dockZ, text: `${I.name} ${I.chests}/${I.maxChests}`, cls: "" });
    }
    const n = state.cargo.length;
    const homeName = state.stage ? "Cảng" : "Hang ổ";
    const raid = state.stage?.def.kind === "raid";
    if (state.stage?.def.kind !== "duel") marks.push({ id: "home", x: state.home.dockX, z: state.home.dockZ, text: n ? `${homeName} · ${raid ? "chở hàng về" : "cất vàng"}` : homeName, cls: n ? "gold" : "" });
    for (const s of state.ships) {
      if (s.sinking > 0 || s.hidden || s.ghost) continue;
      if (s.attach || s.cls.id === "fighter" || s.cls.id === "ghost_decoy") {
        if (state.focusId === s.id) marks.push({ id: `f${s.id}`, x: s.x, z: s.z, text: "Mục tiêu", cls: "focus" });
        continue;
      }
      if (s.cls.boss || s.cls.carrier) marks.push({ id: `s${s.id}`, x: s.x, z: s.z, text: s.cls.name, cls: "nav" });
      else if (s.cls.id === "navy_admiral") marks.push({ id: `s${s.id}`, x: s.x, z: s.z, text: "Đô đốc Sắt", cls: "nav" });
      else if (s.cls.id === "navy_captain") marks.push({ id: `s${s.id}`, x: s.x, z: s.z, text: "Tàu chỉ huy", cls: "nav" });
      else if (s.faction === "rival") marks.push({ id: `s${s.id}`, x: s.x, z: s.z, text: s.cls.name, cls: "nav" });
      else if (s.cls.id === "gold_convoy") marks.push({ id: `s${s.id}`, x: s.x, z: s.z, text: "Đoàn tàu vàng", cls: "gold" });
      else if (s.cls.id === "gold_ship") marks.push({ id: `s${s.id}`, x: s.x, z: s.z, text: "Thuyền vàng", cls: "gold" });
      else if (s.cls.id === "fort_tower") marks.push({ id: `s${s.id}`, x: s.x, z: s.z, text: "Tháp pháo", cls: "nav", offOnly: state.focusId !== s.id });
      else if (s.faction === "navy") marks.push({ id: `s${s.id}`, x: s.x, z: s.z, text: s.cls.name, cls: "nav", offOnly: state.focusId !== s.id });
      if (s.faction === "trader") {
        const robbed = !!state.happen.trader?.robbed;
        marks.push({ id: `s${s.id}`, x: s.x, z: s.z, text: robbed ? "Tàu buôn bị cướp" : "Tàu buôn lưu động · cập mạn", cls: robbed ? "nav" : "trade" });
      }
      if (state.focusId === s.id && s.faction !== "trader") marks.push({ id: `f${s.id}`, x: s.x, z: s.z, text: "Mục tiêu", cls: "focus" });
    }
    const TR = state.happen.treasure;
    if (TR) marks.push({ id: "treasure", x: TR.x, z: TR.z, text: TR.dig > 0 ? "Đang đào..." : "Kho báu bí mật", cls: "gold" });
    const K = state.happen.kraken;
    if (K && K.phase >= 1 && K.phase < 4) marks.push({ id: "lair", x: K.x, z: K.z, text: K.phase === 1 ? "Vực Thẳm" : "Quái Xúc Tu!", cls: "nav", offOnly: K.phase > 1 });
    // mục tiêu nhiệm vụ: nhãn sẵn có được tô vàng và luôn hiện; tàu buôn chưa có nhãn thì thêm
    const qt = this.questTarget;
    if (qt) {
      const m = marks.find((x) => x.id === qt);
      if (m) {
        m.cls += " quest";
        m.offOnly = false;
      } else if (qt[0] === "s") {
        const s = state.ships.find((o) => `s${o.id}` === qt && o.sinking === 0);
        if (s) marks.push({ id: qt, x: s.x, z: s.z, text: "Tàu buôn", cls: "quest" });
      }
    }
    // vùng đặt nhãn: chừa góc trên (đồng hồ, vàng) và dải dưới (khoang hàng, nút kỹ năng)
    const W = window.innerWidth, H = window.innerHeight, pad = 64;
    const L = 72, Rr = W - 72, T = 78, B = H - (W < 700 || H < 420 ? 112 : 128);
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
      (e.firstChild as HTMLElement).textContent = m.text;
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
      arrow.style.transform = `rotate(${ang}rad) translate(${dist}px,-50%)`;
    }
    for (const [id, e] of this.tags)
      if (!seen.has(id)) {
        e.remove();
        this.tags.delete(id);
      }
  }
}
