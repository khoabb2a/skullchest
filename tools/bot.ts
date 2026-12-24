// Bot chơi thử không giao diện, dùng chung cho stage-sim, trial-sim, coop-check: lái theo mục tiêu của màn, né vòng đỏ và
// tia, chọn thẻ, dùng kỹ năng riêng và tuyệt kỹ; kèm hàm dựng cấu hình tàu theo cấp hoặc theo lực chiến.
import { BALANCE } from "../src/data/balance";
import { SHIPS } from "../src/data/ships";
import { FOE_AI } from "../src/data/foes";
import { ringGaps, ringUp } from "../src/core/guard";
import { STAGES, type StageDef } from "../src/data/stages";
import { chooseCard } from "../src/core/cards";
import { useUltimate } from "../src/core/ultimate";
import { ULT } from "../src/data/ultimates";
import { angDiff, heading } from "../src/core/math";
import { createGame, step } from "../src/core/game";
import { applyCommand, loadoutFromProfile, newProfile, slotOpen, type Command, type Profile } from "../src/core/profile";
import { mergeGroups } from "../src/core/gear";
import { combatPower } from "../src/core/power";
import { GEAR_SLOTS } from "../src/data/gear";
import { stageResult } from "../src/core/result";
import { starCount } from "../src/core/stage";
import { quantize, Recorder, replay, stateHash } from "../src/core/replay";
import { emptyInput, type CardOffer, type GameState, type Loadout, type PlayerInput } from "../src/core/state";
import { currentQuest } from "../src/core/quests";
import { QUESTS } from "../src/data/quests";
import { WEAPONS } from "../src/data/weapons";
import { SHIP_LEVELS } from "../src/data/progression";

const DT = BALANCE.fixedDt;

function orbit(st: GameState, tx: number, tz: number, radius = 6): PlayerInput {
  const p = st.player;
  const dx = p.x - tx, dz = p.z - tz;
  const d = Math.hypot(dx, dz) || 1;
  const ang = Math.atan2(dz, dx) + 0.6;
  return { ...emptyInput(), target: d > radius + 8 ? { x: tx, z: tz } : { x: tx + Math.cos(ang) * radius, z: tz + Math.sin(ang) * radius } };
}

function dodge(st: GameState): PlayerInput | null {
  const p = st.player;
  const R = st.ring?.r ?? 999;
  if (Math.hypot(p.x, p.z) > R - 2.5) return { ...emptyInput(), target: { x: 0, z: 0 } };
  const away = (x: number, z: number, d: number): PlayerInput => {
    const k = 6 / (d || 1);
    return { ...emptyInput(), target: { x: p.x + (p.x - x) * k, z: p.z + (p.z - z) * k } };
  };
  for (const s of st.strikes) {
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    if (s.hazard && d < s.r + p.cls.radius + 0.8) return away(s.x, s.z, d);
  }
  for (const Z of st.hazard.zones) {
    const d = Math.hypot(p.x - Z.x, p.z - Z.z);
    if (Z.kind === "gravity" && d < Z.r * 0.55) return away(Z.x, Z.z, d);
  }
  // tia ngắm / tia quét: chạy vuông góc ra khỏi đường tia, cùng chiều quay
  for (const b of st.beams) {
    if (b.faction === "player") continue;
    const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1;
    if (d > b.len + 2) continue;
    const off = angDiff(b.a, heading(dx, dz));
    if (b.kind !== "sweep" ? Math.abs(off) * d < 1.8 && b.warn > 0 : Math.abs(off) < 0.75) {
      // off > 0: tàu đang ở phía góc lớn hơn; tia quay dương thì chạy về phía góc lớn
      const dir = b.kind === "sweep" ? Math.sign(b.spin) || 1 : Math.sign(off) || 1;
      const a = heading(dx, dz) + dir * 1.35;
      return { ...emptyInput(), target: { x: p.x + Math.sin(a) * 7, z: p.z + Math.cos(a) * 7 } };
    }
  }
  // dây sét: tránh xa đoạn thẳng nối hai đầu, lệch thêm về phía đầu gần hơn
  for (const A of st.arcs) {
    const a = st.ships.find((o) => o.id === A.a), b = st.ships.find((o) => o.id === A.b);
    if (!a || !b) continue;
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
    const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (L * L)));
    const qx = a.x + dx * k, qz = a.z + dz * k, d = Math.hypot(p.x - qx, p.z - qz) || 0.01;
    if (d > 2.8) continue;
    const out = k > 0.5 ? 1 : -1;
    return { ...emptyInput(), target: { x: p.x + ((p.x - qx) / d) * 5 + (dx / L) * out * 4, z: p.z + ((p.z - qz) / d) * 5 + (dz / L) * out * 4 } };
  }
  for (const m of st.mines) {
    const d = Math.hypot(p.x - m.x, p.z - m.z);
    if (m.faction !== "player" && d < m.trigger + p.cls.radius + 0.9) return away(m.x, m.z, d);
  }
  // Vua Bão đang hút: quay mũi ra ngoài
  if (st.boss?.kind === "king" && st.boss.mode === "pull") {
    const K = st.ships.find((o) => o.id === st.boss!.id);
    const d = K ? Math.hypot(p.x - K.x, p.z - K.z) : 99;
    if (K && d < 12) return away(K.x, K.z, d);
  }
  for (const s of st.strikes) {
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    if (s.faction !== "player" && !s.hazard && d < s.r + p.cls.radius + 0.6) return away(s.x, s.z, d);
  }
  for (const g of st.telegraphs) {
    const d = Math.hypot(p.x - g.x, p.z - g.z);
    if (d < g.r + p.cls.radius + 1) {
      const k = 6 / (d || 1);
      return { ...emptyInput(), target: { x: p.x + (p.x - g.x) * k, z: p.z + (p.z - g.z) * k } };
    }
  }
  return null;
}

/** Phía trước mũi tàu trống (không đảo, không đá) trong một quãng: dùng Lướt sóng mới an toàn. */
function clearAhead(st: GameState, dist: number): boolean {
  const p = st.player;
  for (let k = 2; k <= dist; k += 2) {
    const x = p.x + Math.sin(p.a) * k, z = p.z + Math.cos(p.a) * k;
    if (st.islands.some((I) => Math.hypot(x - I.x, z - I.z) < I.r * 1.25 + 2)) return false;
  }
  return true;
}

function pickCard(st: GameState): number {
  const c = st.choice!;
  const score = (o: CardOffer): number => {
    if (o.kind === "heal") return st.player.hp < st.player.cls.maxHp * 0.5 ? 9 : 0.5;
    if (o.kind === "level") return 5;
    if (o.kind === "weapon") return o.rarity === "common" ? 1.5 : o.rarity === "rare" ? 4.5 : 6;
    if (o.cardId === "powder" || o.cardId === "reload") return 4;
    if (o.cardId === "hull" || o.cardId === "planks") return 3;
    return 2;
  };
  let best = 0;
  c.forEach((o, i) => {
    if (score(o) > score(c[best]!)) best = i;
  });
  return best;
}

export interface StageLog {
  st: GameState;
  won: boolean;
  stars: number;
  time: number;
  levels: number;
}

/** Hành động ngoài bước của bot: chọn thẻ, dùng tuyệt kỹ. */
export interface BotAct {
  card(i: number): void;
  ult(): void;
}

/** Quyết định của bot cho bước kế: mục tiêu theo loại màn, né vòng đỏ, về bến sửa khi yếu, dùng kỹ năng riêng khi có địch. */
export function decide(st: GameState, def: StageDef, act: BotAct): PlayerInput {
  if (st.choice) {
    const i = pickCard(st);
    act.card(i);
  }
  // tuyệt kỹ: dùng ngay khi đầy và có tàu địch trong 9 đơn vị (Hố Đen, Pháo Đầu Lâu cần địch phía trước)
  if (st.ult.charge >= ULT.max && st.ult.time === 0) {
    const p0 = st.player, u = st.baseCls.ultimate;
    const foe = st.ships.find((o) => o !== p0 && o.sinking === 0 && !o.hidden && !o.ghost && o.faction !== "merchant" && o.faction !== "trader" && Math.hypot(o.x - p0.x, o.z - p0.z) < 9);
    const ahead = foe && (u === "chain" || u === "meteor" || Math.abs(angDiff(p0.a, heading(foe.x - p0.x, foe.z - p0.z))) < 0.6);
    if (ahead) act.ult();
  }
  const p = st.player, S = st.stage!;
  let input = dodge(st) ?? emptyInput();
  if (!input.target) {
    const hostile = st.ships
      .filter((s) => s !== p && s.sinking === 0 && !s.hidden && !s.ghost && (s.faction === "navy" || s.faction === "monster" || s.faction === "rival"))
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const near = hostile.find((s) => Math.hypot(s.x - p.x, s.z - p.z) < 12);
    const full = st.cargo.length >= p.cls.cargoCapacity - 1;
    const home = { x: st.home.dockX, z: st.home.dockZ };
    const need = def.goal - S.progress;
    const target = S.targets.map((id) => st.ships.find((s) => s.id === id && s.sinking === 0)).find(Boolean);
    if (p.hp < p.cls.maxHp * 0.3 && def.kind !== "boss" && def.kind !== "duel" && def.kind !== "goldrush") input.target = home;
    else if (def.kind === "raid") {
      const loot = st.loot.filter((L) => !full && (L.kind === "chest" || L.kind === "crate" || L.kind === "ironbox") && Math.hypot(L.x - p.x, L.z - p.z) < 14)[0];
      const merchant = st.ships.find((s) => s.cls.id === "merchant" && s.sinking === 0 && Math.hypot(s.x - p.x, s.z - p.z) < 14);
      if ((st.cargo.length >= need && st.cargo.length > 0) || full) input.target = home;
      else if (near) input = orbit(st, near.x, near.z);
      else if (loot) input.target = { x: loot.x, z: loot.z };
      else if (merchant) input = orbit(st, merchant.x, merchant.z);
      else {
        const I = st.islands.filter((x) => x.kind === "treasure" && x.chests > 0).sort((a, b) => Math.hypot(a.dockX - p.x, a.dockZ - p.z) - Math.hypot(b.dockX - p.x, b.dockZ - p.z))[0];
        input.target = I ? { x: I.dockX, z: I.dockZ } : home;
      }
    } else if (def.kind === "chase") {
      // áp sát song song bên mạn thuyền vàng để cả loạt mạn cùng bắn (không đuổi sau đuôi)
      if (near && target && Math.hypot(near.x - p.x, near.z - p.z) < 8) input = orbit(st, near.x, near.z);
      else if (target) {
        const side = (p.x - target.x) * Math.cos(target.a) - (p.z - target.z) * Math.sin(target.a) >= 0 ? 1 : -1;
        input.target = { x: target.x + Math.cos(target.a) * 5 * side + Math.sin(target.a) * 1.5, z: target.z - Math.sin(target.a) * 5 * side + Math.cos(target.a) * 1.5 };
      }
    } else if (def.kind === "fort") {
      if (near && Math.hypot(near.x - p.x, near.z - p.z) < 9) input = orbit(st, near.x, near.z);
      else if (target) input = orbit(st, target.x, target.z, 7.5);
    } else if (def.kind === "goldrush") {
      // bám song song bên mạn đoàn tàu vàng
      if (target) {
        const side = (p.x - target.x) * Math.cos(target.a) - (p.z - target.z) * Math.sin(target.a) >= 0 ? 1 : -1;
        input.target = { x: target.x + Math.cos(target.a) * 5 * side + Math.sin(target.a) * 2, z: target.z - Math.sin(target.a) * 5 * side + Math.cos(target.a) * 2 };
        input.focusId = target.id;
      }
    } else if (def.kind === "boss" && target?.cls.boss === "storm") {
      // pháo đài: đánh trụ gần nhất, hết trụ thì đánh thân
      const py = hostile.find((s) => s.attach) ?? target;
      input = orbit(st, py.x, py.z, 7);
    } else if (def.kind === "boss" && target?.cls.boss === "king" && near && near !== target && Math.hypot(near.x - p.x, near.z - p.z) < 10) {
      // tàu Vua Bão gọi tới: hạ trước, lấy cấp
      input = { ...orbit(st, near.x, near.z, 6.5), focusId: near.id };
    } else if (def.kind === "boss" && target && ringUp(st, target)) {
      // Vua Bão: chạy theo khe hở của vành khiên, đón trước một chút theo chiều xoay
      const G = ringGaps(st), me = heading(p.x - target.x, p.z - target.z);
      const g = G.at.sort((a, b) => Math.abs(angDiff(me, a)) - Math.abs(angDiff(me, b)))[0]! + st.boss!.dir * 0.25;
      input.target = { x: target.x + Math.sin(g) * 7, z: target.z + Math.cos(g) * 7 };
      input.focusId = target.id;
    } else if (def.kind === "boss" && st.boss?.kind === "twins" && st.boss.down < 0) {
      // Song Sinh: bắn chiếc nhiều máu hơn cho hai chiếc cạn gần bằng nhau
      const pair = st.ships.filter((s) => s.cls.ai === "twin" && s.sinking === 0).sort((a, b) => b.hp / b.cls.maxHp - a.hp / a.cls.maxHp);
      const pri = pair[0] ?? hostile[0];
      if (pri) input = { ...orbit(st, pri.x, pri.z, 6.5), focusId: pri.id };
    } else if (hostile[0]) {
      // hạ Tàu Khiên và Sửa Chữa trước khi chúng ở gần
      const pri = hostile.find((s) => (s.cls.ai === "warden" || s.cls.ai === "mender") && Math.hypot(s.x - p.x, s.z - p.z) < 14) ?? hostile[0];
      if (st.focusId !== pri.id) input.focusId = pri.id;
      input = { ...orbit(st, pri.x, pri.z, p.cls.maxSpeed > 7 ? 8 : 6.5), focusId: pri.id };
    }
    else input.target = home;
    // kỹ năng riêng khi có địch gần; Vá tàu khi yếu. Lướt sóng chỉ để thoát thân (máu dưới nửa, phía trước trống),
    // không dùng khi đánh boss: lướt ra xa là mất nhịp bắn.
    const sig = st.loadout.signature;
    const evoOk = sig === "hook" ? !!hostile.find((s) => Math.hypot(s.x - p.x, s.z - p.z) < 10) || st.loot.length > 0 || st.ships.some((s) => s.faction === "merchant" && Math.hypot(s.x - p.x, s.z - p.z) < 12) : sig === "lance" ? !!near && Math.abs(angDiff(p.a, heading(near.x - p.x, near.z - p.z))) < 0.2 : true;
    if (evoOk && (near || sig === "hook") && (sig !== "dash" || (def.kind !== "boss" && p.hp < p.cls.maxHp * 0.5 && clearAhead(st, 12)))) input.skills = [sig];
    if (p.hp < p.cls.maxHp * 0.35 && st.cargo.length) input.skills = [...input.skills, "patch"];
  }
  // bị móc: quay ra ngoài và tăng tốc cho đứt dây
  const held = st.tethers.find((T) => T.to === p.id), puller = held && st.ships.find((o) => o.id === held.from);
  if (puller && FOE_AI.hook.hold - held.t > 0.35) input = { ...input, move: null, target: { x: p.x * 2 - puller.x, z: p.z * 2 - puller.z }, skills: ["windSurge"] };
  // Pháo Đầu Lâu đang bắn: ghì mũi vào tàu địch gần nhất cho tia quét trúng (người chơi cũng làm vậy)
  if (st.ult.time > 0 && st.baseCls.ultimate === "beam") {
    const foe = st.ships.filter((o) => o !== p && o.sinking === 0 && !o.hidden && !o.ghost && (o.faction === "navy" || o.faction === "monster" || o.faction === "rival")).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (foe && Math.hypot(foe.x - p.x, foe.z - p.z) < 14) input = { ...input, move: null, target: { x: foe.x, z: foe.z } };
  }
  return quantize(input);
}

/** Bot chơi một màn. limit: dừng ở giây này (Vô tận). */
export function playStage(def: StageDef, seed: number, loadout: Loadout, rec?: Recorder, limit = Infinity): StageLog {
  const st = createGame({ seed, loadout: structuredClone(loadout), stage: def });
  let levels = 0;
  const act: BotAct = {
    card: (i) => {
      rec?.action("card", i);
      chooseCard(st, i);
    },
    ult: () => {
      if (useUltimate(st)) rec?.action("ult");
    },
  };
  while (!st.over && st.t < limit) {
    const q = decide(st, def, act);
    rec?.input(q);
    step(st, q, DT);
    for (const e of st.events) if (e.type === "levelup") levels++;
  }
  const S = st.stage!;
  return { st, won: S.result === "won", stars: starCount(S), time: S.doneAt, levels };
}

export function loadoutFor(ship: string, level: number, branch: "" | "a" | "b" = ""): Loadout {
  const p = newProfile();
  p.ships[ship] = { level, branch: level >= 5 ? branch || "a" : "" };
  p.ship = ship;
  return loadoutFromProfile(p);
}

/** Cấu hình có lực chiến đúng bằng mức cho trước: cộng đều sát thương, máu, tốc độ bắn như trang bị thật. */
export function loadoutAt(ship: string, level: number, power: number, branch: "" | "a" | "b" = ""): Loadout {
  const base = loadoutFor(ship, level, branch);
  let lo = 0, hi = 12;
  const make = (g: number): Loadout => {
    const L = structuredClone(base);
    L.mods.damage += g;
    L.mods.maxHp += g;
    L.mods.reload += g * 0.7;
    L.mods.armor += Math.min(40, g * 14);
    L.mods.crit += Math.min(0.25, g * 0.05);
    L.drones = level >= 4 ? 2 : 0;
    return L;
  };
  if (combatPower(base) >= power) return base;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (combatPower(make(m)) < power) lo = m;
    else hi = m;
  }
  return make(hi);
}

