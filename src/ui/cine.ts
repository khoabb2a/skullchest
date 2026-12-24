// Khoảnh khắc kịch tính trong trận: boss ra mắt (dải đen, tên lớn, máy quay lia tới), cú kết liễu (quay chậm, phóng gần) và băng chữ thắng thua.
// Mọi chuyển động tính theo --k (0..1) do main.ts đẩy mỗi khung, không dùng hoạt ảnh CSS, nên xưởng phim quay lại y hệt.
// Chơi chung hai máy thì không làm chậm giờ (lockstep), chỉ hiện chữ.

export interface CineFrame {
  /** Nhân tốc độ trận (1 = bình thường). */
  scale: number;
  cam: { x: number; z: number; k: number; zoom: number } | null;
}
const STILL: CineFrame = { scale: 1, cam: null };
const ease = (v: number): number => {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
};

interface Shot {
  dur: number;
  /** Giây ngả vào, ngả ra. */
  in: number;
  out: number;
  slow: number;
  zoom: number;
  at: () => { x: number; z: number } | null;
  /** Dải đen và ẩn HUD. */
  bars: boolean;
  tick?: (t: number, dt: number) => void;
}

export class Cine {
  private readonly hud = document.getElementById("hud")!;
  private readonly el = document.createElement("div");
  private shot: Shot | null = null;
  private t = 0;
  private bannerT = 0;
  private bannerD = 0;
  private last = { x: 0, z: 0 };

  constructor() {
    this.el.id = "cine";
    this.el.hidden = true;
    this.el.innerHTML = `<i class="cA"></i><i class="cB"></i><div class="cT"><small></small><b></b></div><div class="cW"><b></b></div>`;
    this.hud.append(this.el);
  }

  get active(): boolean {
    return !!this.shot;
  }

  /** Boss ra mắt. brief: đã gặp rồi thì ngắn hơn; slow = false ở chơi chung. */
  intro(name: string, title: string, at: Shot["at"], brief: boolean, slow: boolean): void {
    const T = this.el.querySelector(".cT")!;
    T.querySelector("small")!.textContent = title;
    T.querySelector("b")!.textContent = name;
    this.play({ dur: brief ? 1.5 : 2.5, in: 0.4, out: 0.4, slow: slow ? 0.05 : 1, zoom: slow ? 0.24 : 0, at: slow ? at : () => null, bars: true });
  }

  /** Cú kết liễu boss: gần như dừng hình, nổ dây chuyền tại chỗ. */
  kill(at: { x: number; z: number }, tick: Shot["tick"]): void {
    this.play({ dur: 1.7, in: 0.12, out: 0.55, slow: 0.22, zoom: 0.26, at: () => at, bars: false, tick });
  }

  private play(s: Shot): void {
    this.shot = s;
    this.t = 0;
    this.el.hidden = false;
    this.el.classList.toggle("bars", s.bars);
    this.push(0);
  }

  /** Băng chữ giữa màn hình: thắng, thua, hết giờ. */
  banner(text: string, good: boolean): void {
    const w = this.el.querySelector<HTMLElement>(".cW")!;
    w.firstElementChild!.textContent = text;
    w.className = `cW ${good ? "good" : "bad"}`;
    this.bannerT = 0;
    this.bannerD = 2;
    this.el.hidden = false;
    this.el.style.setProperty("--w", "0");
  }

  private push(k: number): void {
    this.hud.style.setProperty("--k", k.toFixed(3));
    this.hud.classList.toggle("cine", !!this.shot?.bars && k > 0.01);
  }

  step(dt: number): CineFrame {
    if (this.bannerD > 0) {
      this.bannerT += dt;
      const w = Math.min(ease(this.bannerT / 0.28), 1 - ease((this.bannerT - this.bannerD + 0.35) / 0.35));
      this.el.style.setProperty("--w", w.toFixed(3));
      if (this.bannerT >= this.bannerD) this.bannerD = 0;
    }
    const S = this.shot;
    if (!S) {
      if (this.bannerD <= 0) this.el.hidden = true;
      return STILL;
    }
    this.t += dt;
    const k = Math.min(ease(this.t / S.in), 1 - ease((this.t - S.dur + S.out) / S.out));
    this.last = S.at() ?? this.last;
    const has = S.zoom > 0;
    S.tick?.(this.t, dt);
    this.push(k);
    if (this.t >= S.dur) {
      this.shot = null;
      this.push(0);
      return STILL;
    }
    return { scale: 1 + (S.slow - 1) * k, cam: has ? { ...this.last, k, zoom: S.zoom } : null };
  }

  /** Rời trận: tắt hẳn. */
  stop(): void {
    this.shot = null;
    this.bannerD = 0;
    this.push(0);
    this.el.hidden = true;
  }
}
