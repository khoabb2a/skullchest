import { chapterStars, currentStage, newProfile, stageUnlocked, type Command, type CommandResult, type Profile, type RunReport } from "../core/profile";
import type { CardOffer, GameState } from "../core/state";
import { BALANCE } from "../data/balance";
import { RARITIES } from "../data/gear";
import { HAZARD, HAZARD_INFO, type HazardId } from "../data/hazards";
import { CHAPTER_NAMES, REGIONS, regionOfChapter } from "../data/regions";
import { PLAYER_SHIPS, SHIPS } from "../data/ships";
import { CHAPTERS, KIND_INFO, stageById, STAGES, type StageDef, type Star3 } from "../data/stages";
import { CARDS } from "../data/upgrades";
import { WEAPON_LEVEL, WEAPONS } from "../data/weapons";
import { ART } from "./art";
import { powerOf } from "./hub";
import { artImg, CHEST_ART, gearArt } from "./itemArt";
import { $, bindActs, chip, chips, costHtml, esc, ic, modText, pips, STAT_ICON, STATUS_ICON } from "./kit";
import { chapterLive, worldLive } from "./live/maps";
import { CHAPTER_MAPS, keepIn, mountScene, WORLD_LAYOUT } from "./maps";
import { dropView, itemName } from "./pages/gear";
import { HAZARD_ICON, KIND_ICON, powerChip } from "./pages/trials";
import type { HubUi } from "./pages/types";
import { skillPop, skillRow, statRows } from "./pages/yard";
import { Pop } from "./pop";
import { mountShips, shipArtHtml } from "./shipArt";

// Các màn ngoài trạm: thẻ lên cấp, tàu buôn lưu động, chọn tàu đầu, tinh đồ, bản đồ chương, bảng kết quả.

// ---------------- thẻ lên cấp ----------------

/** Hiệu quả của thẻ bằng biểu tượng và số (câu đủ nằm trong title). */
function cardFx(o: CardOffer, state: GameState): string {
  const C = o.cardId ? CARDS.find((c) => c.id === o.cardId) : undefined;
  if (C) {
    const e = C.effect;
    if (e.type === "heal") return chip("heart", `+${Math.round(e.frac * 100)}%`);
    if (e.type === "element") return chip(STATUS_ICON[e.status][0], `${Math.round(e.chance * 100)}%`);
    if (e.stat === "skillCd") return chip("clock", `−${Math.round(e.value * 100)}%`);
    if (e.stat === "cargoSlow") return `<span class="chip">${ic("crate")}${ic("speed")}<b>−${Math.round((BALANCE.cargo.slowPerItem - e.value) * 100)}%</b></span>`;
    return chip(STAT_ICON[e.stat], modText(e.value, e.stat));
  }
  if (o.kind === "level") {
    const lv = Math.max(1, ...state.player.weapons.filter((w) => w.weaponId === o.weaponId).map((w) => w.level));
    return `${pips(lv + 1, WEAPON_LEVEL.max)}${chip("powder", `+${Math.round(WEAPON_LEVEL.damage * 100)}%`)}`;
  }
  const h = state.player.cls.hardpoints.find((x) => x.id === o.slots?.[0]), old = state.player.weapons.find((w) => w.hardpointId === o.slots?.[0]);
  const where = !h ? "" : (o.slots?.length ?? 0) > 1 ? "2 mạn" : { bow: "mũi", port: "mạn", starboard: "mạn", stern: "đuôi", deck: "giữa" }[h.position];
  return `${chip("slotW", where)}${old ? `<span class="chip">${ic(`w_${old.weaponId}`)}${ic("swap")}</span>` : ""}`;
}

export function showChoice(state: GameState | null, onPick: (i: number) => void): void {
  const box = $("choiceO"), offers = state?.choice;
  box.hidden = !offers;
  if (!state || !offers) return;
  const row = $("choiceRow");
  row.innerHTML = offers
    .map((o, i) => `<button class="cardC ${o.rarity}" data-i="${i}" title="${esc(o.desc)}" aria-label="${esc(o.name)}: ${esc(o.desc)}"><span class="k">${i + 1}</span>${ic(o.icon)}<b>${esc(o.weaponId ? WEAPONS[o.weaponId]!.name : o.name)}</b><span class="fx">${cardFx(o, state)}</span></button>`)
    .join("");
  row.querySelectorAll<HTMLButtonElement>(".cardC").forEach((b) =>
    b.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      onPick(Number(b.dataset.i));
    }),
  );
}

// ---------------- tàu buôn lưu động ----------------

export function showTrade(state: GameState, onBuy: (i: number) => void): void {
  $("tradeGold").innerHTML = chip("coin", state.stats.gold, "vàng đã cất trong chuyến này");
  $("tradeRow").innerHTML = (state.happen.trader?.offers ?? [])
    .map((o, i) => {
      const can = !o.sold && state.stats.gold >= o.price, ico = o.id === "card" ? "cards" : o.id === "repair" ? "heart" : o.id === "map" ? "map" : o.id === "blueprint" ? `w_${o.weaponId}` : "shard";
      return `<div class="offT${o.sold ? " got" : ""}"><span class="offPic" title="${esc(o.desc)}">${ic(ico)}</span><b class="tn">${esc(o.name)}</b><button data-i="${i}" ${can ? "" : "disabled"} aria-label="${esc(o.name)}: ${esc(o.desc)}">${o.sold ? ic("check") : costHtml({ gold: o.price }, { gold: state.stats.gold, wood: 0, iron: 0, pearls: 0, shards: 0, rubies: 0 })}</button></div>`;
    })
    .join("");
  $("tradeRow").querySelectorAll<HTMLButtonElement>("button[data-i]").forEach((b) => (b.onclick = () => onBuy(Number(b.dataset.i))));
}

// ---------------- chọn tàu đầu ----------------

/** Màn chọn tàu đầu: cùng khung với Xưởng tàu, một tàu lớn và bốn tàu để đổi. */
export function showStarter(onView: (id: string) => void, onPick: (id: string) => void): void {
  const box = $("starterBox"), blank = newProfile();
  let id: string = PLAYER_SHIPS[1];
  const render = (): void => {
    const S = SHIPS[id]!;
    box.innerHTML = `<div class="yard"><div class="hero">${shipArtHtml(id, 1, "base", "", true)}<div class="heroName"><b>${esc(S.name)}</b><small class="gold">${esc(S.role ?? "")}</small></div>
      <div class="picks" role="tablist">${PLAYER_SHIPS.map((s) => `<button role="tab" data-act="view" data-id="${s}" aria-selected="${s === id}" class="${s === id ? "on" : ""}" aria-label="${esc(SHIPS[s]!.name)}">${ic(`s_${s}`)}</button>`).join("")}</div></div>
      <div class="side"><div class="stats5">${statRows(id)}</div>${skillRow(id, 1, "")}<div class="buy"><button class="pri glow" data-act="pick" data-id="${id}">${ic("check")}Chọn tàu này</button></div></div></div>`;
    bindActs(box, (a, x) => {
      if (a === "pop") Pop.open({ view: () => skillPop(blank, {} as HubUi, x.slice(x.indexOf(":") + 1)) });
      else if (a === "pick") onPick(x);
      else {
        id = x;
        onView(id);
        render();
      }
    });
    mountShips(box);
  };
  $("starterO").hidden = false;
  render();
}

// ---------------- mục tiêu, sao, hiểm họa ----------------

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function star3Text(s: Star3): string {
  return s.kind === "hp" ? `Còn từ ${s.value}% máu khi thắng` : s.kind === "time" ? `Xong trong ${fmtTime(s.value)}` : `Một lần cập cảng cất từ ${s.value} món`;
}

/** Mục tiêu của màn, viết cho người chơi. */
export function goalText(d: StageDef): string {
  switch (d.kind) {
    case "raid":
      return `Chở ${d.goal} món hàng về cảng`;
    case "fleet":
      return `Sống sót qua ${d.goal} đợt tàu địch`;
    case "chase":
      return "Hạ thuyền vàng";
    case "endless":
      return "Sống sót càng lâu càng tốt";
    case "fort":
      return `Phá ${d.goal} tháp pháo`;
    case "goldrush":
      return "Bắn đoàn tàu vàng, càng đau càng nhiều vàng";
    case "duel":
      return "Hạ tàu đối thủ";
    case "boss":
      return `Hạ ${SHIPS[d.waves?.[0]?.[0] ?? ""]?.name ?? "boss"}`;
  }
}

/** Hiểm họa của màn: ghi riêng trong màn, hoặc theo vùng từ màn thứ mấy của chương. */
export function hazardOf(d: StageDef): HazardId | null {
  if (d.hazard !== undefined) return d.hazard;
  return d.chapter && d.n >= HAZARD.fromStage ? (HAZARD.byRegion[regionOfChapter(d.chapter)?.id ?? 1] ?? null) : null;
}

/** Mục tiêu, thời gian, hiểm họa bằng biểu tượng. */
export function briefChips(d: StageDef): string {
  const hz = hazardOf(d), n = d.kind === "raid" || d.kind === "fleet" || d.kind === "fort" ? String(d.goal) : "";
  return `<span class="chip main" title="${esc(goalText(d))}">${ic(KIND_ICON[d.kind])}${n ? `<b>${n}</b>` : ""}</span>${d.kind === "endless" ? "" : chip("clock", fmtTime(d.time), "giới hạn thời gian")}${hz ? `<span class="chip haz" title="${esc(HAZARD_INFO[hz].name)}">${ic(HAZARD_ICON[hz])}</span>` : ""}`;
}

/** Điều kiện của ba sao: [biểu tượng, câu đầy đủ]. */
const starRules = (d: StageDef): [string, string][] => {
  const S = d.star3, third = S.kind === "hp" ? `${ic("heart")}<b>${S.value}%</b>` : S.kind === "time" ? `${ic("clock")}<b>${fmtTime(S.value)}</b>` : `${ic("crate")}<b>${S.value}</b>`;
  return [[ic("trophy"), "Thắng màn"], [`${ic("skull")}<b>0</b>`, "Không nổ tàu lần nào"], [third, star3Text(S)]];
};
/** Thẻ màn: ngôi sao nhỏ kèm điều kiện. */
const starChips = (d: StageDef, on: readonly boolean[]): string => `<div class="stCs">${starRules(d).map(([inner, tip], k) => `<span class="stC${on[k] ? " on" : ""}" title="${esc(tip)}">${ic(on[k] ? "star" : "starOff")}${inner}</span>`).join("")}</div>`;
/** Bảng kết quả: ba sao lớn, điều kiện nằm ngay dưới từng sao. */
export const bigStars = (d: StageDef, on: readonly boolean[]): string => starRules(d).map(([inner, tip], k) => `<span class="bs${on[k] ? " on" : ""}" title="${esc(tip)}">${ic(on[k] ? "star" : "starOff")}<small>${inner}</small></span>`).join("");

/** Tổng sao và sao tối đa của các chương đã có màn. */
function campaignStars(p: Profile): [number, number] {
  let got = 0, max = 0;
  for (const C of CHAPTERS) {
    got += chapterStars(p, C.id);
    max += STAGES.filter((s) => s.chapter === C.id).length * 3;
  }
  return [got, max];
}

/** Chương đang đi (chương của màn kế tiếp). */
export function currentChapter(p: Profile): number {
  return stageById(currentStage(p))?.chapter ?? 1;
}

// ---------------- tinh đồ ----------------

/**
 * Mây tinh vân tím phủ các vùng chưa mở: nhiễu giá trị 2 tầng, mờ dần ra mép khung vùng, 3 bậc màu (không hoà sắc),
 * vẽ ở nửa độ phân giải tranh rồi phóng kiểu pixel. Vẽ bằng code, không cần ảnh.
 */
function drawFog(cv: HTMLCanvasElement, w: number, h: number, boxes: [number, number, number, number][]): void {
  const W = Math.ceil(w / 2), H = Math.ceil(h / 2);
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  const img = ctx.createImageData(W, H);
  const hash = (x: number, y: number): number => {
    let n = (x * 374761393 + y * 668265263) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const noise = (x: number, y: number): number => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const tones: [number, number, number, number][] = [[46, 38, 104, 120], [66, 54, 138, 176], [92, 78, 172, 206]];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let v = -1;
      for (const [x0, y0, x1, y1] of boxes) {
        const cx = ((x0 + x1) / 200) * W, cy = ((y0 + y1) / 200) * H, rx = ((x1 - x0) / 200) * W, ry = ((y1 - y0) / 200) * H;
        const dx = (x - cx) / rx, dy = (y - cy) / ry;
        const e = 1 - Math.sqrt(dx * dx + dy * dy);
        if (e < -0.25) continue;
        const n = noise(x * 0.09, y * 0.12) * 0.65 + noise(x * 0.23 + 7, y * 0.27 + 3) * 0.35;
        v = Math.max(v, e * 1.25 + (n - 0.5) * 0.95);
      }
      const k = v > 0.55 ? 2 : v > 0.28 ? 1 : v > 0.08 ? 0 : -1;
      if (k < 0) continue;
      const t = tones[k]!, o = (y * W + x) * 4;
      img.data[o] = t[0];
      img.data[o + 1] = t[1];
      img.data[o + 2] = t[2];
      img.data[o + 3] = t[3];
    }
  ctx.putImageData(img, 0, 0);
}

export class WorldScreen {
  /** Vùng đang chọn trên tinh đồ (0 = chưa mở thẻ vùng nào). */
  sel = 1;
  private fogKey = "";
  constructor(
    private getProfile: () => Profile,
    /** Vào bản đồ chương của vùng (chương cho trước, hoặc chương đang đi nếu thuộc vùng, không thì chương đầu). */
    private onEnter: (region: number, chapter?: number) => void,
    onBack: () => void,
  ) {
    $("worldBackB").onclick = onBack;
  }

  closeCard(): void {
    this.sel = 0;
    this.render();
  }

  /** Đổi cỡ cửa sổ: xếp lại các nhãn vùng cho nằm trọn màn hình. */
  refit(): void {
    keepIn($("worldMarks").querySelectorAll<HTMLElement>(".rmark"), document.querySelectorAll("#worldO .topBar > *"));
  }

  render(): void {
    const p = this.getProfile();
    mountScene($("worldScene"));
    worldLive.mount($("worldScene"));
    const [got, max] = campaignStars(p);
    $("worldStars").innerHTML = `${ic("star")}${got}/${max}`;
    const cur = regionOfChapter(currentChapter(p))?.id ?? 1;
    worldLive.set(p.ship || "sloop", cur);
    const open = (id: number): boolean => REGIONS.find((r) => r.id === id)!.chapters.some((c) => CHAPTERS.some((C) => C.id === c));
    $("worldMarks").innerHTML = REGIONS.map((R) => {
      const L = WORLD_LAYOUT[R.id]!, ok = open(R.id), hz = HAZARD.byRegion[R.id]!;
      const st = R.chapters.reduce((a, c) => a + chapterStars(p, c), 0), mx = R.chapters.reduce((a, c) => a + STAGES.filter((s) => s.chapter === c).length * 3, 0);
      return `<button class="rmark${ok ? "" : " locked"}${R.id === this.sel ? " sel" : ""}${R.id === cur ? " cur" : ""}" data-r="${R.id}" style="left:${L.label[0]}%;top:${L.label[1]}%" aria-label="${esc(R.name)}${ok ? `: ${st} trên ${mx} sao` : ", sắp mở"}">${ic(ok ? HAZARD_ICON[hz] : "lock")}<b>${R.id}</b>${ok ? `<small>${ic("star")}${st}/${mx}</small>` : ""}</button>`;
    }).join("");
    const marks = $("worldMarks").querySelectorAll<HTMLButtonElement>(".rmark");
    this.refit();
    marks.forEach((b) => {
      b.onclick = () => {
        const id = Number(b.dataset.r);
        // chạm lần nữa vào vùng đang chọn là vào luôn
        if (this.sel === id && open(id)) return this.onEnter(id);
        this.sel = id;
        this.render();
      };
    });
    const locked = REGIONS.filter((r) => !open(r.id)).map((r) => WORLD_LAYOUT[r.id]!.box), key = locked.map((b) => b.join()).join("|");
    if (key !== this.fogKey) {
      this.fogKey = key;
      drawFog($("worldFog") as HTMLCanvasElement, ART.world.w, ART.world.h, locked);
    }
    // thẻ vùng: tên, hiểm họa, các chương, nút vào
    const card = $("worldCard"), R = REGIONS.find((r) => r.id === this.sel);
    card.hidden = !R;
    if (!R) return;
    const ok = open(R.id), hz = HAZARD.byRegion[R.id]!;
    const chaps = R.chapters
      .filter((c) => CHAPTERS.some((x) => x.id === c) || CHAPTER_NAMES[c])
      .map((c) => {
        const C = CHAPTERS.find((x) => x.id === c), n = STAGES.filter((s) => s.chapter === c).length;
        return `<button class="chip${C ? "" : " off"}" data-c="${c}" ${C ? "" : "disabled"} title="${esc(C?.name ?? CHAPTER_NAMES[c] ?? "")}"><b>Ch.${c}</b>${C ? `${ic("star")}${chapterStars(p, c)}/${n * 3}` : ic("lock")}</button>`;
      })
      .join("");
    card.innerHTML = `<button class="wcH" id="worldInfoB" aria-label="Giới thiệu vùng">${ic(HAZARD_ICON[hz])}<b>${esc(R.name)}</b>${ic("info")}</button><div class="wcC">${chaps}</div>${ok ? `<button class="pri" id="worldGoB">Vào</button>` : `<span class="badge">Sắp mở</span>`}`;
    $("worldInfoB").onclick = () => Pop.open({ view: () => ({ pic: ic(HAZARD_ICON[hz]), title: R.name, body: `<p>${esc(R.desc.split(" Hiểm họa:")[0]!)}</p><p class="ax">${ic(HAZARD_ICON[hz])}<span><b class="gold">${esc(HAZARD_INFO[hz].name)}:</b> ${esc(HAZARD_INFO[hz].desc)}</span></p>` }) });
    card.querySelectorAll<HTMLButtonElement>("button[data-c]").forEach((b) => (b.onclick = () => this.onEnter(R.id, Number(b.dataset.c))));
    const gb = document.getElementById("worldGoB");
    if (gb) gb.onclick = () => this.onEnter(R.id);
  }
}

// ---------------- bản đồ chương ----------------

export class MapScreen {
  /** Chương đang xem. */
  chapter = 1;
  constructor(
    private getProfile: () => Profile,
    private onSail: (id: string) => void,
    private run: (cmd: Command, okMsg: string) => CommandResult,
    onBack: () => void,
  ) {
    $("mapBackB").onclick = onBack;
  }

  /** Đổi cỡ cửa sổ: xếp lại các nút màn cho nằm trọn màn hình, không chui dưới thanh trên và nút đổi chương. */
  refit(): void {
    keepIn($("mapPath").querySelectorAll<HTMLElement>(".node"), document.querySelectorAll("#mapO .topBar > *, #mapChaps"));
  }

  /** Đóng thẻ màn. */
  closeStage(): void {
    $("stageP").hidden = true;
    $("mapPath").querySelectorAll(".node.sel").forEach((b) => b.classList.remove("sel"));
  }

  /** Đóng bảng "sắp mở": về chương đang đi. */
  closeLock(): void {
    this.chapter = currentChapter(this.getProfile());
    this.render();
  }

  /** selected: mở sẵn thẻ màn này. from: vừa thắng màn này, cho tàu bay từ đó tới màn kế. */
  render(selected?: string, from?: string): void {
    const p = this.getProfile();
    if (selected) this.chapter = stageById(selected)?.chapter ?? this.chapter;
    const C = CHAPTERS.find((c) => c.id === this.chapter), R = regionOfChapter(this.chapter) ?? REGIONS[0]!;
    const M = CHAPTER_MAPS[this.chapter] ?? CHAPTER_MAPS[R.chapters[0]!] ?? CHAPTER_MAPS[1]!;
    mountScene($("mapScene"), M.art);
    chapterLive.mount($("mapScene"));
    $("mapChaps").innerHTML = R.chapters
      .filter((c) => CHAPTERS.some((x) => x.id === c) || CHAPTER_NAMES[c])
      .map((c) => `<button role="tab" data-ch="${c}" class="${c === this.chapter ? "on" : ""}${CHAPTERS.some((x) => x.id === c) ? "" : " lock"}" aria-selected="${c === this.chapter}" aria-label="Chương ${c}">${c}${CHAPTERS.some((x) => x.id === c) ? "" : ic("lock")}</button>`)
      .join("");
    $("mapChaps").querySelectorAll<HTMLButtonElement>("button[data-ch]").forEach((b) => {
      b.onclick = () => {
        this.chapter = Number(b.dataset.ch);
        this.render();
      };
    });
    $("stageP").hidden = true;
    $("mapH").textContent = `${this.chapter} · ${C?.name ?? CHAPTER_NAMES[this.chapter] ?? "?"}`;
    $("mapLock").hidden = !!C;
    if (!C) {
      for (const id of ["mapStars", "mapChests", "mapPath"]) $(id).innerHTML = "";
      $("mapLock").innerHTML = `${ic("lock")}<b>Sắp mở</b>`;
      chapterLive.set({ chapter: this.chapter, ship: p.ship || "sloop", cur: 0, here: false });
      return;
    }
    const stars = chapterStars(p, C.id), list = STAGES.filter((s) => s.chapter === C.id);
    $("mapStars").innerHTML = `${ic("star")}${stars}/${list.length * 3}`;
    $("mapChests").innerHTML = C.chests
      .map((t, i) => {
        const done = p.campaign.chests.includes(`${C.id}:${i}`), can = !done && stars >= t.stars;
        return `<button data-chest="${i}" class="chest${done ? " done" : can ? " can" : ""}" aria-label="Rương ${t.stars} sao${done ? ", đã mở" : can ? ", mở được" : ""}">${artImg(CHEST_ART[i] ?? "i-chest-wood")}<span>${done ? ic("check") : `${t.stars}${ic("star")}`}</span></button>`;
      })
      .join("");
    $("mapChests").querySelectorAll<HTMLButtonElement>("button[data-chest]").forEach((b) => {
      const i = Number(b.dataset.chest), t = C.chests[i]!;
      b.onclick = () => {
        if (b.classList.contains("can")) {
          this.run({ t: "claimChest", chapter: C.id, index: i }, "Mở rương chương!");
          return this.render();
        }
        Pop.open({ view: () => ({ pic: artImg(CHEST_ART[i] ?? "i-chest-wood"), title: "Rương chương", sub: b.classList.contains("done") ? "Đã mở" : `Mở khi đủ ${t.stars} sao trong chương`, body: `<div class="rw">${costHtml(t.reward)}</div>` }) });
      };
    });
    const cur = currentStage(p), pts = list.map((_, i) => M.nodes[i] ?? [50, 50]), here = currentChapter(p) === C.id;
    const at = here ? Math.max(0, list.findIndex((d) => d.id === cur)) : stageUnlocked(p, list[0]!.id) ? list.length - 1 : 0, f = from ? list.findIndex((d) => d.id === from) : -1;
    chapterLive.set({ chapter: C.id, ship: p.ship || "sloop", cur: at, here, from: f >= 0 && f < at ? f : undefined });
    $("mapPath").innerHTML = list
      .map((d, i) => {
        const [x, y] = pts[i]!, open = stageUnlocked(p, d.id), st = p.campaign.stars[d.id] ?? 0;
        const cls = `node${d.kind === "boss" ? " boss" : ""}${open ? "" : " locked"}${d.id === cur ? " cur" : ""}${st ? " won" : ""}`;
        const starRow = open && st ? `<span class="st">${[0, 1, 2].map((k) => ic(k < st ? "star" : "starOff")).join("")}</span>` : "";
        return `<button class="${cls}" style="left:${x}%;top:${y}%" data-stage="${d.id}" ${open ? "" : "disabled"} aria-label="Màn ${d.id} ${esc(d.name)}${open ? "" : ", chưa mở"}">${ic(KIND_ICON[d.kind])}<b>${d.id}</b>${starRow}</button>`;
      })
      .join("");
    const nodes = $("mapPath").querySelectorAll<HTMLButtonElement>(".node[data-stage]");
    this.refit();
    nodes.forEach((b) => (b.onclick = () => this.showStage(b.dataset.stage!)));
    if (selected) this.showStage(selected);
  }

  /** Thẻ màn trượt lên từ đáy: mục tiêu, 3 sao, thưởng, lực chiến bằng biểu tượng; chạm "i" để đọc đủ. */
  showStage(id: string): void {
    const p = this.getProfile(), d = STAGES.find((s) => s.id === id);
    if (!d) return;
    const st = p.campaign.stars[id] ?? 0, on = [st >= 1, st >= 2, st >= 3], box = $("stageP"), pw = powerOf(p);
    box.innerHTML = `<div class="spMain"><button class="spH" id="stageInfoB" aria-label="Chi tiết màn ${d.id}"><b>${d.id}</b><span>${esc(d.name)}</span>${ic("info")}</button><div class="tline">${briefChips(d)}</div>${starChips(d, on)}</div>
      <div class="spSide"><div class="tline">${powerChip(p, d.power)}<small class="vs">${ic("ship")}${pw}</small></div><div class="tline">${st ? costHtml(d.reward) : `<span class="firstR" title="Thưởng lần đầu">${ic("gift")}</span>${costHtml(sum(d.reward, d.first))}`}</div><button class="pri sailS glow" id="sailStageB">${ic("rocket")}XUẤT KÍCH</button></div>`;
    box.hidden = false;
    $("mapPath").querySelectorAll<HTMLButtonElement>(".node").forEach((b) => b.classList.toggle("sel", b.dataset.stage === id));
    $("sailStageB").onclick = () => this.onSail(id);
    $("stageInfoB").onclick = () => {
      const hz = hazardOf(d), row = (i: string, t: string): string => `<p class="ax">${ic(i)}<span>${esc(t)}</span></p>`;
      Pop.open({ view: () => ({ pic: ic(KIND_ICON[d.kind]), title: `${d.id} ${d.name}`, sub: `<span class="gold">${esc(KIND_INFO[d.kind].name)}</span>`, cls: "wide", body: `<p>${esc(d.tip)}</p>${row(KIND_ICON[d.kind], `${goalText(d)}, trong ${fmtTime(d.time)}`)}${row(on[1] ? "star" : "starOff", "Không nổ tàu lần nào")}${row(on[2] ? "star" : "starOff", star3Text(d.star3))}${hz ? row(HAZARD_ICON[hz], `${HAZARD_INFO[hz].name}: ${HAZARD_INFO[hz].desc}`) : ""}<div class="rw"><small>Mỗi lần thắng</small>${costHtml(d.reward)}</div>` }) });
    };
  }
}

const sum = (a: StageDef["reward"], b: StageDef["reward"]): StageDef["reward"] => {
  const o = { ...a };
  for (const [k, v] of Object.entries(b) as [keyof typeof a, number][]) o[k] = (o[k] ?? 0) + v;
  return o;
};

// ---------------- kết quả ----------------

/** Các món rơi trong trận: ô hình, chạm để xem chỉ số. */
const drops = (r: RunReport): string => r.gear.map((it, i) => `<button class="gtile" data-drop="${i}" style="--rc:${RARITIES[it.rarity]!.color}" aria-label="${esc(itemName(it))}">${artImg(gearArt(it.slot, it.rarity))}</button>`).join("");
export function bindDrops(box: HTMLElement, r: RunReport | null): void {
  box.querySelectorAll<HTMLButtonElement>("[data-drop]").forEach((b) => (b.onclick = () => r?.gear[Number(b.dataset.drop)] && Pop.open({ view: () => dropView(r.gear[Number(b.dataset.drop)]!) })));
}

const loot = (r: RunReport): string => {
  const c = { gold: r.gold, wood: r.wood, iron: r.iron, pearls: r.pearls, shards: r.shards };
  return Object.values(c).some((v) => v > 0) ? costHtml(c) : "";
};
const xpChip = (r: RunReport): string => (r.captainXp ? chip("xp", `+${r.captainXp}${r.captainLevels ? " · lên cấp!" : ""}`, "kinh nghiệm thuyền trưởng", r.captainLevels ? "main" : "") : "") + (r.crewXp ? chip("pilot", `+${r.crewXp}`, "kinh nghiệm sĩ quan") : "");
const bpChips = (r: RunReport): string => r.blueprints.map((w) => chip(`w_${w}`, "bản vẽ", WEAPONS[w]?.name ?? w, "main")).join("");
const line = (i: string, tip: string, inner: string): string => (inner ? `<div class="rwL"><span title="${tip}" aria-label="${tip}">${ic(i)}</span>${inner}</div>` : "");

export function endReport(r: RunReport | null): string {
  return r ? `<div class="rwLs">${line("crate", "Mang về trạm", loot(r))}${line("shard", "Bản vẽ mới", bpChips(r))}</div>${chips(xpChip(r))}` : "";
}

/** Thân bảng kết quả: hàng mang về, thưởng màn, rồi một hàng trang bị rơi, bản vẽ, kinh nghiệm. */
export function stageEndHtml(d: StageDef, r: RunReport | null): string {
  if (!r) return "";
  const S = r.stage, first = S?.won && Object.keys(S.first).length ? S.first : {};
  const reward = S && Object.values(S.reward).some((v) => (v ?? 0) > 0) ? costHtml(sum(S.reward, first)) : "";
  return `<div class="rwLs">${line("crate", S && !S.won && d.chapter ? `Hàng mang về, thua giữ ${Math.round(S.kept * 100)}%` : "Hàng mang về", loot(r))}${line(Object.keys(first).length ? "gift" : "trophy", Object.keys(first).length ? "Thưởng màn và thưởng lần đầu" : "Thưởng màn", reward)}</div><div class="dropR">${drops(r)}${bpChips(r)}${xpChip(r)}</div>`;
}
