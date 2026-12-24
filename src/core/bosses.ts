import { GHOST, KING, STORM_FORT, TWINS } from "../data/foes";
import { SHIPS } from "../data/ships";
import { spawnShip } from "./actions";
import { liveBays, spawnCarrier } from "./carrier";
import { fireOnly, keepAway } from "./foes";
import { angDiff, dcos, dsin, heading, hypot, TAU } from "./math";
import { avoidHeading, collide, steerToward } from "./ship";
import type { BossState, GameState, Ship } from "./state";
import { islandDistance } from "./world";

// Kịch bản boss, chạy trong bước cố định bằng RNG của trận:
// - Tàu Ma Vô Chủ: đánh, tan vào bóng tối, hiện lại quanh tàu ta cùng bóng giả.
// - Pháo Đài Sấm: bốn trụ khiên dựng lại, tia quét xoay, vòng cầu năng lượng có khe hở, sét đánh.
// - Song Sinh Sấm Sét: hai tàu bay hai bên tàu ta, theo nhịp thì bật dây sét quét vòng; hạ một chiếc thì nó gục rồi sống lại.
// - Vua Bão: vành khiên xoay có khe hở (guard.ts), sét chạy từng hàng, vòng cầu, hút tàu ta lại rồi nổ lớn, gọi thêm tàu.

export function startBoss(state: GameState, s: Ship): void {
  const kind = s.cls.boss;
  if (!kind) return;
  const mode = kind === "ghost" ? "fight" : kind === "twins" ? "roam" : "rest";
  const t = kind === "ghost" ? GHOST.fight[0] : kind === "twins" ? TWINS.roam[0] : 3;
  const B: BossState = { id: s.id, kind, mode, t, k: 0, left: 0, tick: 0, dir: 1, spots: [], decoys: [], rebuild: 0, down: -1, gap: 0, phase: 0 };
  state.boss = B;
  if (kind === "twins") {
    // tàu em ra cùng lúc, cạnh tàu anh
    const b = spawnShip(state, SHIPS.storm_twin_b!, [s.x + dcos(s.a) * 5, s.z - dsin(s.a) * 5]);
    b.a = s.a;
    B.decoys = [b.id];
  } else if (kind === "king") {
    B.rebuild = KING.ring.flip;
    B.gap = heading(state.player.x - s.x, state.player.z - s.z) + Math.PI * 0.6;
  }
}

const phase2 = (s: Ship): boolean => s.hp < s.cls.maxHp * 0.5;

function orb(state: GameState, s: Ship, a: number, speed: number, damage: number, pen: number): void {
  state.projectiles.push({
    id: state.nextId++, ownerId: s.id, faction: s.faction, x: s.x + dsin(a) * s.cls.radius * 0.8, z: s.z + dcos(a) * s.cls.radius * 0.8, vx: dsin(a) * speed, vz: dcos(a) * speed,
    age: 0, life: 22 / speed, damage: damage * s.dmg, armorPen: pen, weaponId: "orb", lob: false, aoe: 0, crit: 0, statuses: [], vsSlowed: 0,
  });
}

/** Vòng cầu năng lượng quanh một tàu, chừa một khe hở để lách qua. */
export function orbRing(state: GameState, s: Ship, count: number, hole: number, speed: number, damage: number, pen: number): void {
  const a0 = state.rng.range(0, TAU);
  for (let i = 0; i < count - hole; i++) orb(state, s, a0 + (i / count) * TAU, speed, damage, pen);
}

export function stepBoss(state: GameState, dt: number): void {
  const B = state.boss;
  if (!B) return;
  const s = state.ships.find((o) => o.id === B.id);
  if (!s || !s.alive || s.sinking > 0) {
    // boss bị hạ: bóng giả tan theo
    for (const id of B.decoys) {
      const d = state.ships.find((o) => o.id === id);
      if (d && d.alive && d.sinking === 0) d.sinking = 0.001;
    }
    state.boss = null;
    return;
  }
  if (B.kind === "ghost") stepGhost(state, B, s, dt);
  else if (B.kind === "storm") stepStorm(state, B, s, dt);
  else if (B.kind === "twins") stepTwins(state, B, s, dt);
  else stepKing(state, B, s, dt);
}

const target = (state: GameState): Ship | null => {
  const p = state.player, a = state.ally;
  if (p.alive && p.sinking === 0) return p;
  return a && a.alive && a.sinking === 0 ? a : null;
};

// ---------------- Tàu Ma ----------------

function stepGhost(state: GameState, B: BossState, s: Ship, dt: number): void {
  B.t -= dt;
  B.decoys = B.decoys.filter((id) => state.ships.some((o) => o.id === id && o.alive && o.sinking === 0));
  if (B.t > 0) return;
  const p = target(state), two = phase2(s);
  if (B.mode === "fight") {
    if (!p) {
      B.t = 1;
      return;
    }
    // tan biến: bóng giả cũ mất, chọn chỗ hiện lại quanh tàu ta
    for (const id of B.decoys) {
      const d = state.ships.find((o) => o.id === id);
      if (d) d.sinking = 0.001;
    }
    B.decoys = [];
    s.ghost = true;
    B.mode = "fade";
    B.t = GHOST.fade;
    state.events.push({ type: "bossFade", x: s.x, z: s.z });
    const n = 1 + GHOST.decoys[two ? 1 : 0], a0 = state.rng.range(0, TAU);
    B.spots = [];
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU;
      let x = p.x + dcos(a) * GHOST.ring, z = p.z + dsin(a) * GHOST.ring;
      const r = hypot(x, z), R = state.radius - 3;
      if (r > R) {
        x *= R / r;
        z *= R / r;
      }
      // không hiện lên trên đảo
      for (const I of state.islands) {
        const d = islandDistance(I, x, z);
        if (d < 2.5) {
          const L = hypot(x - I.x, z - I.z) || 1;
          x += ((x - I.x) / L) * (2.5 - d);
          z += ((z - I.z) / L) * (2.5 - d);
        }
      }
      B.spots.push([x, z]);
      state.telegraphs.push({ id: state.nextId++, x, z, r: 1.9, t: GHOST.fade, total: GHOST.fade });
    }
    return;
  }
  // hiện lại: thân thật ở một chỗ ngẫu nhiên, bóng giả ở các chỗ còn lại, quay mạn về tàu ta
  const at = Math.floor(state.rng.next() * B.spots.length);
  const px = p?.x ?? s.x, pz = p?.z ?? s.z;
  B.spots.forEach(([x, z], i) => {
    let o = s;
    if (i !== at) {
      const base = SHIPS.ghost_decoy!;
      o = spawnShip(state, { ...base, maxHp: Math.round((s.cls.maxHp / state.foe.hp) * GHOST.decoyHp) }, [x, z]);
      o.dmg = s.dmg * GHOST.decoyDmg;
      B.decoys.push(o.id);
    }
    o.x = x;
    o.z = z;
    o.a = heading(px - x, pz - z) + (state.rng.next() < 0.5 ? 1 : -1) * (Math.PI / 2);
    o.v = o.cls.maxSpeed * 0.6;
    for (const w of o.weapons) w.cooldown = 0.35 + state.rng.next() * 0.4;
    state.events.push({ type: "bossAppear", x, z });
  });
  s.ghost = false;
  B.mode = "fight";
  B.k++;
  B.t = GHOST.fight[two ? 1 : 0];
  if (two) for (let i = 0; i < GHOST.orbs; i++) orb(state, s, (i / GHOST.orbs) * TAU, GHOST.orbSpeed, GHOST.orbDamage, 4);
}

// ---------------- Pháo Đài Sấm ----------------

function stepStorm(state: GameState, B: BossState, s: Ship, dt: number): void {
  const F = STORM_FORT, two = phase2(s) ? 1 : 0;
  // trụ khiên: phá hết thì thân hở ra một lúc rồi trụ dựng lại
  if (!liveBays(state, s.id).length) {
    if (B.rebuild <= 0) {
      B.rebuild = F.rebuild;
      state.events.push({ type: "pylons", up: false });
    }
    B.rebuild -= dt;
    if (B.rebuild <= 0) {
      B.rebuild = 0;
      state.carriers = state.carriers.filter((c) => c.id !== s.id);
      const n = state.ships.length;
      spawnCarrier(state, s);
      for (const b of state.ships.slice(n)) b.hp = Math.round(b.cls.maxHp * F.rebuildHp);
      state.events.push({ type: "pylons", up: true });
    }
  }
  const p = target(state);
  if (B.mode === "rest") {
    B.t -= dt;
    if (B.t > 0 || !p || hypot(p.x - s.x, p.z - s.z) > 26) return;
    const kind = (["sweep", "bolts", "orbs", "bolts"] as const)[B.k++ % 4]!;
    B.mode = kind;
    B.tick = 0;
    B.dir = -B.dir;
    if (kind === "sweep") {
      const S = F.sweep, arms = S.arms[two]!, a0 = heading(p.x - s.x, p.z - s.z) + 0.7 * B.dir;
      for (let i = 0; i < arms; i++)
        state.beams.push({
          id: state.nextId++, ownerId: s.id, faction: s.faction, kind: "sweep", x: s.x, z: s.z, a: a0 + (i / arms) * TAU, len: S.length, w: S.width,
          warn: S.warn, warnTotal: S.warn, time: S.time, spin: -B.dir * S.spin * (two ? 1.2 : 1), damage: S.dps * s.dmg, armorPen: S.armorPen, tick: 0, fired: false,
        });
      B.t = S.warn + S.time;
      state.events.push({ type: "aim", x: s.x, z: s.z });
    } else B.left = kind === "orbs" ? F.orbs.rings + two : F.bolts.count[two]!;
    return;
  }
  if (B.mode === "sweep") {
    B.t -= dt;
    if (B.t <= 0) rest(B, two);
    return;
  }
  B.tick -= dt;
  if (B.tick > 0) return;
  if (B.left <= 0) {
    rest(B, two);
    return;
  }
  B.left--;
  if (B.mode === "orbs") {
    const O = F.orbs;
    orbRing(state, s, O.count, O.hole, O.speed, O.damage, O.armorPen);
    B.tick = O.gap * 2;
    state.events.push({ type: "sweep", x: s.x, z: s.z });
  } else if (p) {
    const L = F.bolts, lead = state.rng.range(0.2, 1.1);
    const x = p.x + dsin(p.a) * p.v * lead + state.rng.range(-2.2, 2.2), z = p.z + dcos(p.a) * p.v * lead + state.rng.range(-2.2, 2.2);
    state.strikes.push({ id: state.nextId++, x, z, t: 0, delay: L.delay, r: L.radius, damage: L.damage * s.dmg, armorPen: L.armorPen, faction: s.faction, kind: "bolt" });
    B.tick = L.every;
  }
}

function rest(B: BossState, two: number): void {
  B.mode = "rest";
  B.t = STORM_FORT.pause[two]!;
}

// ---------------- Song Sinh Sấm Sét ----------------

/** Song Sinh: chiếc hết máu trước chỉ gục, hạ nốt chiếc kia thì cả hai nổ. Trả về true nếu tàu này chưa chìm. */
export function catchFall(state: GameState, s: Ship): boolean {
  const B = state.boss;
  if (!B || B.kind !== "twins" || B.down === -2 || (s.id !== B.id && s.id !== B.decoys[0])) return false;
  if (B.down >= 0 && B.down !== s.id) {
    const o = state.ships.find((x) => x.id === B.down);
    B.down = -2;
    if (o) {
      o.invuln = 0;
      o.hp = 0;
    }
    return false;
  }
  B.down = s.id;
  B.rebuild = TWINS.down;
  B.tick = TWINS.rage * 0.6;
  s.hp = 1;
  s.v = 0;
  s.invuln = 999;
  s.statuses = [];
  state.arcs = state.arcs.filter((A) => A.a !== s.id && A.b !== s.id);
  state.events.push({ type: "twin", x: s.x, z: s.z, what: "down" });
  return true;
}

/** Lướt tới một chỗ đứng: vừa quay mũi lái tới vừa trượt ngang, để hai tàu giữ được đội hình quanh một tâm. */
function glide(state: GameState, s: Ship, x: number, z: number, face: number, dt: number): void {
  const dx = x - s.x, dz = z - s.z, d = hypot(dx, dz);
  steerToward(state, s, d > 5 ? avoidHeading(state, s, x, z) : face, d > 5 ? s.cls.maxSpeed : 0.6, dt);
  const k = Math.min(d, TWINS.drift * dt) / (d || 1);
  s.x += dx * k;
  s.z += dz * k;
  collide(state, s);
}

function stepTwins(state: GameState, B: BossState, a: Ship, dt: number): void {
  const T = TWINS, b = state.ships.find((o) => o.id === B.decoys[0]);
  if (!b || B.down === -2) return;
  if (B.down >= 0) {
    B.rebuild -= dt;
    if (B.rebuild <= 0) {
      const d = B.down === a.id ? a : b;
      d.hp = Math.round(d.cls.maxHp * T.revive);
      d.invuln = 0;
      B.down = -1;
      B.mode = "roam";
      B.t = T.roam[1];
      state.events.push({ type: "twin", x: d.x, z: d.z, what: "up" });
    }
  }
  const p = target(state);
  B.t -= dt;
  if (!p) {
    for (const s of [a, b]) if (s.id !== B.down) steerToward(state, s, avoidHeading(state, s, 0, 0), s.cls.maxSpeed * 0.4, dt);
    return;
  }
  // còn một chiếc: nổi điên, chạy vòng và phun vòng cầu
  if (B.down >= 0) {
    const s = B.down === a.id ? b : a, O = T.orbs;
    keepAway(state, s, p, T.keep, dt);
    fireOnly(state, s, dt);
    B.tick -= dt;
    if (B.tick <= 0) {
      B.tick = T.rage;
      orbRing(state, s, O.count, O.hole, O.speed, O.damage, O.armorPen);
      state.events.push({ type: "sweep", x: s.x, z: s.z });
    }
    return;
  }
  const two = a.hp + b.hp < (a.cls.maxHp + b.cls.maxHp) * 0.5 ? 1 : 0;
  if (B.mode === "roam") {
    // hai chiếc ở hai đầu một trục quay quanh tàu ta
    B.dir += T.orbit * dt;
    const off = heading(a.x - b.x, a.z - b.z);
    // trục đang lệch nhiều so với đội hình thật (vừa ra, vừa sống lại): lấy lại theo đội hình
    if (Math.abs(angDiff(B.dir, off)) > 1.2) B.dir = off;
    const sx = dsin(B.dir) * T.keep, sz = dcos(B.dir) * T.keep;
    steerToward(state, a, avoidHeading(state, a, p.x + sx, p.z + sz), a.cls.maxSpeed, dt);
    steerToward(state, b, avoidHeading(state, b, p.x - sx, p.z - sz), b.cls.maxSpeed, dt);
    fireOnly(state, a, dt);
    fireOnly(state, b, dt);
    if (B.t <= 0 && hypot(p.x - (a.x + b.x) / 2, p.z - (a.z + b.z) / 2) < T.start) {
      B.mode = "chain";
      B.t = T.warn + T.on[two]!;
      B.left = state.rng.next() < 0.5 ? 1 : -1;
      B.dir = off;
      B.spots = [[p.x, p.z]];
      state.arcs.push({ id: state.nextId++, a: a.id, b: b.id, warn: T.warn, range: 40, w: T.width, dps: T.dps * a.dmg, armorPen: T.armorPen, shock: T.shock, tick: 0 });
      state.events.push({ type: "aim", x: a.x, z: a.z }, { type: "aim", x: b.x, z: b.z });
    }
    return;
  }
  // dây sét quét vòng quanh chỗ tàu ta đứng lúc báo trước
  if (B.t < T.on[two]!) B.dir += T.sweep * (two ? 1.2 : 1) * B.left * dt;
  const [cx, cz] = B.spots[0] ?? [p.x, p.z], hx = dsin(B.dir) * T.half, hz = dcos(B.dir) * T.half, face = B.dir + (Math.PI / 2) * B.left;
  glide(state, a, cx + hx, cz + hz, face, dt);
  glide(state, b, cx - hx, cz - hz, face + Math.PI, dt);
  if (two) {
    fireOnly(state, a, dt);
    fireOnly(state, b, dt);
  }
  if (B.t <= 0) {
    state.arcs = state.arcs.filter((A) => A.a !== a.id);
    B.mode = "roam";
    B.t = T.roam[two]!;
  }
}

// ---------------- Vua Bão ----------------

const KING_MOVES = [
  ["lances", "orbs", "pull"],
  ["pull", "lances", "orbs", "lances"],
  ["lances", "pull", "orbs", "lances", "pull"],
];

function stepKing(state: GameState, B: BossState, s: Ship, dt: number): void {
  const K = KING, f = s.hp / s.cls.maxHp, ph = f < K.phases[1] ? 2 : f < K.phases[0] ? 1 : 0;
  if (ph > B.phase) {
    // sang giai đoạn mới: bỏ đòn đang thả, gọi thêm tàu
    B.phase = ph;
    B.mode = "rest";
    B.t = 1.6;
    B.k = 0;
    state.events.push({ type: "king", x: s.x, z: s.z, what: ph === 2 ? "break" : "gaps" });
    callHelp(state, s);
  }
  if (B.phase < 2) {
    B.rebuild -= dt;
    if (B.rebuild <= 0) {
      B.rebuild = K.ring.flip * state.rng.range(0.8, 1.25);
      B.dir = -B.dir;
    }
    B.gap += K.ring.spin[B.phase]! * B.dir * dt;
  }
  const p = target(state);
  if (B.mode === "pull") {
    steerToward(state, s, s.a, 0, dt);
    B.t -= dt;
    const P = K.pull;
    for (const o of state.ships) {
      if (o.faction !== "player" || !o.alive || o.sinking > 0 || o.invuln > 0) continue;
      const dx = s.x - o.x, dz = s.z - o.z, d = hypot(dx, dz);
      if (d > P.range || d < P.near) continue;
      const k = (P.force * dt) / d;
      o.x += dx * k;
      o.z += dz * k;
      collide(state, o);
    }
    if (B.t <= 0) {
      state.strikes.push({ id: state.nextId++, x: s.x, z: s.z, t: 0, delay: P.nova, r: P.radius, damage: P.damage * s.dmg, armorPen: P.armorPen, faction: s.faction, kind: "nova" });
      restKing(B, P.nova);
    }
    return;
  }
  if (p) keepAway(state, s, p, 9, dt);
  else steerToward(state, s, avoidHeading(state, s, 0, 0), s.cls.maxSpeed * 0.5, dt);
  fireOnly(state, s, dt);
  if (B.mode === "orbs") {
    B.tick -= dt;
    if (B.tick > 0) return;
    if (B.left <= 0) {
      restKing(B, 0);
      return;
    }
    B.left--;
    B.tick = K.orbs.gap;
    const O = K.orbs;
    orbRing(state, s, O.count, O.hole, O.speed, O.damage, O.armorPen);
    state.events.push({ type: "sweep", x: s.x, z: s.z });
    return;
  }
  B.t -= dt;
  if (B.t > 0 || !p || hypot(p.x - s.x, p.z - s.z) > 26) return;
  const list = KING_MOVES[B.phase]!, mv = list[B.k++ % list.length]!;
  if (mv === "orbs") {
    B.mode = "orbs";
    B.left = K.orbs.rings[B.phase]!;
    B.tick = 0;
  } else if (mv === "pull") {
    const P = K.pull, total = P.time + P.nova;
    B.mode = "pull";
    B.t = P.time;
    state.telegraphs.push({ id: state.nextId++, x: s.x, z: s.z, r: P.radius, t: total, total });
    state.events.push({ type: "king", x: s.x, z: s.z, what: "pull" });
  } else {
    // sét chạy từng hàng từ thân ra ngoài, hàng giữa nhắm tàu ta
    const L = K.lances, n = L.lines[B.phase]!, a0 = heading(p.x + dsin(p.a) * p.v * 0.5 - s.x, p.z + dcos(p.a) * p.v * 0.5 - s.z);
    for (let j = 0; j < n; j++) {
      const a = a0 + (j - (n - 1) / 2) * L.fan;
      for (let i = 0; i < L.n; i++) {
        const r = L.from + i * L.step;
        state.strikes.push({ id: state.nextId++, x: s.x + dsin(a) * r, z: s.z + dcos(a) * r, t: 0, delay: L.delay + i * L.run, r: L.radius, damage: L.damage * s.dmg, armorPen: L.armorPen, faction: s.faction, kind: "bolt" });
      }
    }
    state.events.push({ type: "aim", x: s.x, z: s.z });
    restKing(B, L.delay + L.n * L.run);
  }
}

function restKing(B: BossState, more: number): void {
  B.mode = "rest";
  B.t = KING.pause[B.phase]! + more;
}

/** Vua Bão gọi tàu tới (không quá `max` chiếc mỗi loại còn sống). */
function callHelp(state: GameState, s: Ship): void {
  const C = KING.call;
  C.ids.forEach((id, i) => {
    if (state.ships.filter((o) => o.cls.id === id && o.alive && o.sinking === 0).length >= C.max) return;
    const a = s.a + (i ? -1 : 1) * 1.8;
    const o = spawnShip(state, SHIPS[id]!, [s.x + dsin(a) * 6, s.z + dcos(a) * 6]);
    o.a = a;
    state.events.push({ type: "launch", x: o.x, z: o.z });
  });
}
