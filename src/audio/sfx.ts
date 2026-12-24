// Âm thanh tổng hợp bằng Web Audio, không file âm thanh. Giới hạn 3 tiếng pháo trong 60 ms để không vỡ tiếng.

let ctx: AudioContext | null = null;
let enabled = true;
let recentBooms: number[] = [];

/** AudioContext dùng chung (null khi chưa mở khoá âm thanh). */
export function audioCtx(): AudioContext | null {
  return ctx;
}

export function audioOn(): boolean {
  return enabled;
}
export function setAudio(on: boolean): void {
  enabled = on;
}

/** Gọi trong sự kiện chạm/bấm đầu tiên để mở khoá âm thanh trên điện thoại. */
export function unlockAudio(): void {
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

let lastShield = 0;
let hum: { o: OscillatorNode; o2: OscillatorNode; f: BiquadFilterNode; g: GainNode } | null = null;
const jitter = (): number => 1 + (Math.random() * 2 - 1) * 0.1;

function noise(dur: number, freq: number, vol: number, type: BiquadFilterType = "lowpass"): void {
  if (!ctx || !enabled || vol < 0.01) return;
  const n = Math.floor(ctx.sampleRate * dur);
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
  const s = ctx.createBufferSource();
  s.buffer = b;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq * jitter();
  const g = ctx.createGain();
  g.gain.value = vol;
  s.connect(f).connect(g).connect(ctx.destination);
  s.start();
}

function tone(f1: number, f2: number, dur: number, vol: number, type: OscillatorType = "square"): void {
  if (!ctx || !enabled) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime, j = jitter();
  o.type = type;
  o.frequency.setValueAtTime(f1 * j, t);
  o.frequency.exponentialRampToValueAtTime(f2 * j, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(t + dur);
}

export const sfx = {
  boom(vol = 1): void {
    const now = performance.now();
    recentBooms = recentBooms.filter((x) => now - x < 60);
    if (recentBooms.length >= 3) return;
    recentBooms.push(now);
    noise(0.55, 380, 0.4 * vol);
    tone(95, 38, 0.32, 0.26 * vol, "sine");
  },
  /** Súng nhỏ: tiếng laser "píu". */
  swivel(): void {
    tone(1500, 420, 0.08, 0.04, "square");
    noise(0.06, 2600, 0.04, "bandpass");
  },
  /** Đạn tan, thả mìn: xèo điện. */
  splash(): void {
    noise(0.25, 2200, 0.08, "highpass");
    tone(620, 200, 0.15, 0.03, "sine");
  },
  /** Trúng thân tàu: tiếng kim loại va. */
  wood(): void {
    noise(0.2, 1800, 0.2, "bandpass");
    tone(240, 170, 0.14, 0.08, "square");
  },
  coin(): void {
    tone(880, 880, 0.06, 0.06);
    setTimeout(() => tone(1320, 1320, 0.09, 0.06), 60);
  },
  load(): void {
    tone(300, 420, 0.08, 0.07, "triangle");
  },
  hurt(): void {
    noise(0.45, 240, 0.55);
    tone(160, 60, 0.3, 0.18, "sawtooth");
  },
  /** Chuông cập cảng: hợp âm điện tử ngân. */
  bell(): void {
    tone(880, 870, 0.7, 0.06, "sine");
    setTimeout(() => tone(1320, 1310, 0.6, 0.05, "sine"), 120);
    setTimeout(() => tone(1760, 1750, 0.5, 0.035, "triangle"), 240);
  },
  /** Tiếng ù động cơ người chơi: mạnh dần theo tốc độ (0..1); gọi mỗi khung. */
  engine(level: number): void {
    if (!ctx || !enabled) {
      if (hum) hum.g.gain.value = 0;
      return;
    }
    if (!hum) {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = "sawtooth";
      o2.type = "square";
      o.frequency.value = 55;
      o2.frequency.value = 82.5;
      f.type = "lowpass";
      f.frequency.value = 320;
      g.gain.value = 0;
      o.connect(f);
      o2.connect(f);
      f.connect(g).connect(ctx.destination);
      o.start();
      o2.start();
      hum = { o, o2, f, g };
    }
    const t = ctx.currentTime, k = Math.max(0, Math.min(1, level));
    hum.g.gain.setTargetAtTime(0.012 + k * 0.022, t, 0.15);
    hum.o.frequency.setTargetAtTime(50 + k * 28, t, 0.2);
    hum.o2.frequency.setTargetAtTime(75 + k * 42, t, 0.2);
    hum.f.frequency.setTargetAtTime(260 + k * 380, t, 0.2);
  },
  /** Tắt tiếng động cơ (ngoài trận). */
  engineOff(): void {
    if (hum && ctx) hum.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
  },
  /** Tù và trầm: cá voi, Kraken, Đô đốc. */
  horn(low = 1): void {
    tone(110 * low, 98 * low, 1.1, 0.09, "sawtooth");
    tone(165 * low, 150 * low, 1.0, 0.05, "triangle");
  },
  slam(vol = 1): void {
    noise(0.7, 260, 0.5 * vol);
    tone(70, 32, 0.5, 0.3 * vol, "sine");
  },
  card(): void {
    tone(660, 990, 0.1, 0.06, "triangle");
    setTimeout(() => tone(990, 1320, 0.12, 0.05, "triangle"), 70);
  },
  dig(): void {
    noise(0.15, 900, 0.12, "bandpass");
  },
  /** Tiếng tích tắc 3 giây cuối trước khi tàu mới ra khơi. */
  tick(last = false): void {
    tone(last ? 1320 : 880, last ? 1320 : 880, last ? 0.22 : 0.08, 0.07, "square");
  },
  /** Khiên đỡ đạn (giới hạn số tiếng mỗi khoảng ngắn). */
  shieldHit(): void {
    const now = performance.now();
    if (now - lastShield < 70) return;
    lastShield = now;
    tone(1700, 1100, 0.09, 0.05, "triangle");
  },
  shieldBreak(): void {
    noise(0.4, 2400, 0.16, "highpass");
    tone(900, 180, 0.35, 0.07, "square");
  },
  shieldUp(): void {
    tone(520, 1040, 0.25, 0.05, "triangle");
  },
  /** Sấm của bão điện từ. */
  thunder(): void {
    noise(1.4, 320, 0.3, "lowpass");
    setTimeout(() => noise(0.5, 2800, 0.12, "highpass"), 60);
    tone(80, 35, 1.1, 0.12, "sawtooth");
  },
  /** Tuyệt kỹ đầy năng lượng. */
  ultReady(): void {
    [784, 1175, 1568].forEach((f, i) => setTimeout(() => tone(f, f * 1.02, 0.18, 0.06, "triangle"), i * 60));
  },
  /** Xích Lôi Điện: tiếng sét lách tách. */
  zap(): void {
    noise(0.35, 3200, 0.18, "highpass");
    tone(1800, 220, 0.3, 0.07, "sawtooth");
    setTimeout(() => noise(0.2, 2600, 0.12, "highpass"), 90);
  },
  /** Pháo Đầu Lâu: nạp rồi phóng tia. */
  beam(): void {
    tone(160, 620, 0.5, 0.1, "sawtooth");
    noise(1.2, 900, 0.1, "bandpass");
  },
  /** Thiên thạch rít xuống. */
  meteor(): void {
    noise(0.7, 600, 0.1, "lowpass");
    tone(900, 120, 0.6, 0.04, "sine");
  },
  /** Hố Đen: tiếng trầm rơi sâu. */
  hole(): void {
    tone(220, 40, 1.4, 0.16, "sine");
    tone(330, 55, 1.2, 0.06, "triangle");
    noise(1.2, 220, 0.12, "lowpass");
  },
  /** Móc phóng ra: xích chạy lách cách rồi kẹp chặt. */
  chain(): void {
    for (let i = 0; i < 5; i++) setTimeout(() => tone(1500 + (i % 2) * 420, 900, 0.045, 0.05, "square"), i * 34);
    setTimeout(() => {
      noise(0.12, 1800, 0.2, "bandpass");
      tone(240, 90, 0.18, 0.1, "square");
    }, 170);
  },
  /** Xích đứt. */
  unchain(): void {
    noise(0.16, 3600, 0.12, "highpass");
    tone(1100, 420, 0.16, 0.06, "square");
  },
  /** Boss ra mắt: cú đập trầm, tiếng gầm trườn xuống, kim loại rít xa. */
  /** Còi thủy thủ trưởng: sĩ quan vừa dùng tài lẻ. */
  whistle(): void {
    tone(1500, 2250, 0.11, 0.028, "sine");
    setTimeout(() => tone(2300, 1950, 0.2, 0.024, "sine"), 105);
  },
  bossIn(): void {
    noise(1.1, 220, 0.6);
    tone(92, 30, 1.3, 0.3, "sine");
    tone(130, 46, 1.5, 0.09, "sawtooth");
    setTimeout(() => {
      noise(0.7, 900, 0.16, "bandpass");
      tone(620, 540, 0.9, 0.03, "sawtooth");
    }, 260);
  },
  level(): void {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, f, 0.12, 0.06, "square"), i * 70));
  },
};
