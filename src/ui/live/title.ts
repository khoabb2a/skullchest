import { ART, type ArtName } from "../art";
import { rnd } from "../pics";
import { blast, Comet, CYAN, glow, img, Jet, line, Live, RED, sky, Stars, type G } from "./engine";
import { SCENE_META } from "./sceneMeta";

// Màn đầu chuyển động: tàu cướp biển lớn đang bỏ chạy, ba tàu tuần tra đuổi theo bắn; pháo ta bắn trả, tàu địch nổ thì tốp khác lao vào.

const W = ART.splash.w, H = ART.splash.h, SHIP = SCENE_META["splash-ship"]!, BASE = SCENE_META["splash-base"]!;
const HERO = [392, 196] as const;
/** Đầu nòng các khẩu trên thân tàu (tính từ tâm tàu). */
const GUNS = [[-53, -14], [-25, -24], [-24, -4], [6, 6], [48, -15], [73, 7]] as const;

interface Foe {
  art: "splash-foe1" | "splash-foe2";
  x: number;
  y: number;
  /** Lượn quanh chỗ của mình. */
  ph: number;
  hp: number;
  /** Đang bay vào từ ngoài khung (1 → 0), hoặc đang nổ (0..1). */
  enter: number;
  dead: number;
  shoot: number;
}
interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  foe: Foe | null;
}

class TitleLive extends Live {
  private readonly stars = new Stars("splash", 120);
  private readonly comet = new Comet(W, H, 6);
  private readonly jets = SHIP.jets!.map(([, , r, dx, dy]) => new Jet(dx!, dy!, r!, CYAN, 7));
  private readonly foeJets = Object.fromEntries((["splash-foe1", "splash-foe2"] as const).map((n) => [n, new Jet(SCENE_META[n]!.jets![0]![3]!, SCENE_META[n]!.jets![0]![4]!, SCENE_META[n]!.jets![0]![2]!, RED)])) as Record<Foe["art"], Jet>;
  private readonly foes: Foe[] = ([["splash-foe1", 446, 42], ["splash-foe2", 420, 108], ["splash-foe1", 534, 132]] as const).map(([art, x, y], i) => ({ art, x, y, ph: i * 2.1, hp: 5, enter: 0, dead: -1, shoot: 0.8 + i * 0.7 }));
  private shots: Shot[] = [];
  private booms: { x: number; y: number; r: number; k: number; s: number }[] = [];
  private gun = 0.6;
  private hit = 0;
  private hitA = 0;

  constructor() {
    super(W, H);
  }

  private pos(f: Foe, t: number): [number, number] {
    const e = f.enter * f.enter;
    return [f.x + Math.sin(t * 0.55 + f.ph) * 13 + e * 230, f.y + Math.sin(t * 0.8 + f.ph * 1.7) * 7 - e * 90];
  }

  protected draw(dt: number): void {
    const g = this.g, t = this.t, par = Math.sin(t * 0.07) * 4;
    sky(g, "splash", par, W, H);
    this.stars.draw(g, t, par);
    this.comet.draw(g, t, dt);
    // thiên thạch xa trôi ngược hướng tàu
    for (let i = 0; i < 12; i++) {
      const sp = 5 + rnd(i, 71) * 13, n = 3 + Math.floor(rnd(i, 72) * 3), s = (t * sp + rnd(i, 73) * 760) % 760;
      img(g, `rock-${Math.min(5, n)}` as ArtName, W + 40 - s, 18 + rnd(i, 74) * 215 - s * 0.05);
    }
    // căn cứ đầu lâu phía xa: bập bềnh, cửa sổ và hốc mắt
    const by = Math.round(Math.sin(t * 0.5) * 1.6), bx = Math.round(-Math.min(14, t * 0.35));
    img(g, "splash-base", BASE.at![0]! + bx, BASE.at![1]! + by);
    for (const [i, [x, y]] of BASE.windows!.entries())
      if (rnd(i, 300 + Math.floor(t / 2.3 + rnd(i, 3))) < 0.18) {
        g.fillStyle = "#2a2246";
        g.fillRect(Math.round(x!) + bx - 2, Math.round(y!) + by - 1, 5, 4);
      }
    const eye = 0.35 + 0.35 * Math.sin(t * 1.4);
    for (const [x, y] of [[84, 124], [106, 122]] as const) glow(g, x + bx, y + by, 12, "#ff4a5a", eye);
    this.dust(g, t);
    this.battle(g, t, dt);
  }

  /** Bụi không gian vút qua: càng gần càng nhanh, kéo vệt. */
  private dust(g: G, t: number): void {
    for (let i = 0; i < 46; i++) {
      const sp = 60 + rnd(i, 81) ** 2 * 420, span = W + 120, s = (t * sp + rnd(i, 82) * span) % span, x = W + 60 - s, y = rnd(i, 83) * (H + 80) - s * 0.28 + 40, len = Math.round(sp / 42);
      g.globalAlpha = 0.25 + (sp / 480) * 0.5;
      g.fillStyle = sp > 260 ? "#dff4ff" : "#8fb4ff";
      for (let k = 0; k < len; k += 2) g.fillRect(Math.round(x + k), Math.round(y + k * 0.28), 2, 1);
    }
    g.globalAlpha = 1;
  }

  private battle(g: G, t: number, dt: number): void {
    const hx = HERO[0] + Math.sin(t * 0.37) * 7, hy = HERO[1] + Math.sin(t * 0.9) * 3.4;
    // địch
    for (const f of this.foes) {
      if (f.dead >= 0) {
        f.dead += dt / 0.75;
        if (f.dead >= 1) Object.assign(f, { dead: -1, hp: 4 + Math.floor(Math.random() * 3), enter: 1, shoot: 2.2 });
        continue;
      }
      if (f.enter > 0) f.enter = Math.max(0, f.enter - dt / 1.6);
      const [x, y] = this.pos(f, t), J = SCENE_META[f.art]!.jets![0]!, at = SCENE_META[f.art]!.at!;
      this.foeJets[f.art].draw(g, x + J[0]!, y + J[1]!, t, f.ph);
      img(g, f.art, x + at[0]!, y + at[1]!);
      if ((f.shoot -= dt) <= 0 && f.enter === 0) {
        f.shoot = 1.3 + Math.random() * 1.6;
        const tx = hx + (Math.random() - 0.5) * 150, ty = hy + (Math.random() - 0.5) * 60, d = Math.hypot(tx - x, ty - y) || 1, v = 240;
        this.shots.push({ x: x + 10, y: y + 4, vx: ((tx - x) / d) * v, vy: ((ty - y) / d) * v, life: d / v + (Math.random() < 0.55 ? 0.5 : 0), foe: null });
      }
    }
    // tàu ta: lửa, thân, khiên loé khi trúng đạn
    for (const [i, J] of SHIP.jets!.entries()) {
      this.jets[i]!.draw(g, hx + J[0]!, hy + J[1]!, t, i);
      glow(g, hx + J[0]!, hy + J[1]!, 30, "#3ab4f0", 0.4 + 0.12 * Math.sin(t * 17 + i));
    }
    img(g, "splash-ship", hx + SHIP.at![0]!, hy + SHIP.at![1]!);
    if (this.hit > 0) {
      this.hit -= dt * 2.4;
      for (let i = 0; i < 70; i++) {
        const a = this.hitA + (i / 70 - 0.5) * 2.4;
        g.globalAlpha = Math.max(0, this.hit) * (1 - Math.abs(i / 70 - 0.5) * 1.8);
        g.fillStyle = i % 3 ? "#5ff0ff" : "#ffffff";
        g.fillRect(Math.round(hx - 6 + Math.cos(a) * 104), Math.round(hy + Math.sin(a) * 56), 2, 2);
      }
      g.globalAlpha = 1;
    }
    // pháo ta bắn trả
    if ((this.gun -= dt) <= 0) {
      this.gun = 0.22 + Math.random() * 0.4;
      const live = this.foes.filter((f) => f.dead < 0 && f.enter < 0.2), f = live[Math.floor(Math.random() * live.length)];
      if (f) {
        const [gx, gy] = GUNS[Math.floor(Math.random() * GUNS.length)]!, [fx, fy] = this.pos(f, t + 0.4), x = hx + gx, y = hy + gy, d = Math.hypot(fx - x, fy - y) || 1, v = 330;
        glow(g, x, y, 9, "#9ff6ff", 1);
        this.shots.push({ x, y, vx: ((fx - x) / d) * v, vy: ((fy - y) / d) * v, life: d / v, foe: f });
      }
    }
    this.shots = this.shots.filter((s) => {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const v = Math.hypot(s.vx, s.vy), ux = s.vx / v, uy = s.vy / v, L = s.foe ? 11 : 14;
      glow(g, s.x, s.y, 8, s.foe ? "#2ab0e0" : "#ff4a5a", 0.6);
      line(g, s.x - ux * L, s.y - uy * L, s.x, s.y, s.foe ? "#5ff0ff" : "#ff5a6a", 2);
      line(g, s.x - ux * L * 0.6, s.y - uy * L * 0.6, s.x, s.y, "#ffffff");
      if (s.life > 0) return s.x > -20 && s.x < W + 20 && s.y > -20 && s.y < H + 20;
      if (s.foe) {
        const f = s.foe;
        if (f.dead < 0 && --f.hp <= 0) {
          f.dead = 0;
          const [x, y] = this.pos(f, t);
          this.booms.push({ x, y, r: 24, k: 0, s: Math.random() * 999 });
        } else this.booms.push({ x: s.x, y: s.y, r: 6, k: 0, s: Math.random() * 999 });
      } else {
        this.hit = 1;
        this.hitA = Math.atan2((s.y - hy) / 0.55, s.x - hx);
        this.booms.push({ x: s.x, y: s.y, r: 7, k: 0, s: Math.random() * 999 });
      }
      return false;
    });
    this.booms = this.booms.filter((b) => {
      b.k += dt / (b.r > 12 ? 0.8 : 0.35);
      if (b.k >= 1) return false;
      if (b.r > 12) glow(g, b.x, b.y, 40, "#ff9a3c", 1 - b.k);
      blast(g, b.x, b.y, b.r, b.k, b.s);
      return true;
    });
    // ánh vàng trên rương
    const k = (t * 0.45) % 1;
    if (k < 0.16) {
      const gx = Math.round(hx + 12 + Math.floor(t * 0.45) % 4 * 6), gy = Math.round(hy - 26);
      g.fillStyle = "#fffbe0";
      g.fillRect(gx - 2, gy, 5, 1);
      g.fillRect(gx, gy - 2, 1, 5);
    }
  }
}

export const titleLive = new TitleLive();
