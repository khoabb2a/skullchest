import { audioCtx, audioOn } from "./sfx";

// Nhạc nền điện tử không gian sinh bằng Web Audio (không file nhạc): bộ xếp nốt nhìn trước ~0,2 giây, mỗi tâm trạng một
// bài (giọng, điệu thức, nhịp, vòng hợp âm 4 ô nhịp, kiểu trống): màn đầu, trạm nhà, 6 vùng, boss. Bass răng cưa qua lọc,
// rải hợp âm, nền pad, trống tổng hợp (kick, snare, hi-hat). Đổi bài thì nhỏ dần rồi vào bài mới ở đầu ô nhịp.

export type Mood = "title" | "hub" | "r1" | "r2" | "r3" | "r4" | "r5" | "r6" | "boss";

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const HARMONIC = [0, 2, 3, 5, 7, 8, 11];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];

interface Song {
  bpm: number;
  /** Nốt gốc (MIDI). */
  root: number;
  scale: number[];
  /** Bậc hợp âm của 4 ô nhịp. */
  prog: number[];
  /** 16 ô: x = bass đánh. */
  bass: string;
  /** Rải hợp âm: 16 = nốt móc kép, 8 = nốt móc đơn, 0 = không. */
  arp: 0 | 8 | 16;
  drums: "none" | "soft" | "drive";
  pad: number;
  wave: OscillatorType;
}

const SONGS: Record<Mood, Song> = {
  title: { bpm: 92, root: 57, scale: MINOR, prog: [0, 5, 2, 6], bass: "x.......x...x...", arp: 16, drums: "soft", pad: 0.9, wave: "triangle" },
  hub: { bpm: 84, root: 55, scale: LYDIAN, prog: [0, 1, 4, 3], bass: "x.......x.......", arp: 8, drums: "none", pad: 1, wave: "sine" },
  r1: { bpm: 116, root: 57, scale: MINOR, prog: [0, 5, 3, 4], bass: "x.x.x.x.x.x.x.xx", arp: 16, drums: "drive", pad: 0.5, wave: "square" },
  r2: { bpm: 124, root: 52, scale: PHRYGIAN, prog: [0, 1, 0, 6], bass: "x..x..x.x..x..x.", arp: 16, drums: "drive", pad: 0.5, wave: "sawtooth" },
  r3: { bpm: 110, root: 50, scale: DORIAN, prog: [0, 3, 6, 4], bass: "x...x.x.x...x.x.", arp: 16, drums: "drive", pad: 0.6, wave: "square" },
  r4: { bpm: 104, root: 59, scale: DORIAN, prog: [0, 4, 5, 3], bass: "x.......x.x.....", arp: 8, drums: "soft", pad: 0.9, wave: "triangle" },
  r5: { bpm: 128, root: 53, scale: HARMONIC, prog: [0, 5, 4, 4], bass: "xx.xxx.xxx.xx.x.", arp: 16, drums: "drive", pad: 0.4, wave: "sawtooth" },
  r6: { bpm: 98, root: 48, scale: PHRYGIAN, prog: [0, 1, 5, 1], bass: "x.....x.x.......", arp: 8, drums: "soft", pad: 1, wave: "triangle" },
  boss: { bpm: 140, root: 52, scale: PHRYGIAN, prog: [0, 1, 0, 6], bass: "xxx.xxx.xxx.x.x.", arp: 16, drums: "drive", pad: 0.35, wave: "sawtooth" },
};

let musicOn = true;
let master: GainNode | null = null;
let song: Song | null = null;
let want: Mood | null = null;
let playing: Mood | null = null;
let nextT = 0;
let step = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let noiseBuf: AudioBuffer | null = null;

const freq = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

function note(S: Song, deg: number, oct = 0): number {
  const o = Math.floor(deg / 7);
  return S.root + S.scale[((deg % 7) + 7) % 7]! + 12 * (o + oct);
}

function voice(ctx: AudioContext, t: number, f: number, dur: number, vol: number, type: OscillatorType, cutoff: number, attack = 0.005, detune = 0): void {
  const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.detune.value = detune;
  lp.type = "lowpass";
  lp.frequency.value = cutoff;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(lp).connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function drum(ctx: AudioContext, t: number, kind: "kick" | "snare" | "hat", vol: number): void {
  if (kind === "kick") {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(master!);
    o.start(t);
    o.stop(t + 0.25);
    return;
  }
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf;
  f.type = kind === "hat" ? "highpass" : "bandpass";
  f.frequency.value = kind === "hat" ? 7000 : 1800;
  const dur = kind === "hat" ? 0.05 : 0.16;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master!);
  s.start(t);
  s.stop(t + dur + 0.02);
}

function schedule(): void {
  const ctx = audioCtx();
  if (!ctx || !master) return;
  if (want !== playing) {
    // đổi bài: nhỏ dần rồi vào bài mới ở đầu ô nhịp
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(0, t, 0.12);
    playing = want;
    song = want ? SONGS[want] : null;
    step = 0;
    nextT = t + 0.45;
    if (song) master.gain.setTargetAtTime(0.55, nextT, 0.3);
  }
  if (!song || document.hidden) return;
  const S = song, dt = 60 / S.bpm / 4;
  if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.05;
  while (nextT < ctx.currentTime + 0.2) {
    const s = step % 16, bar = Math.floor(step / 16) % 4, deg = S.prog[bar]!;
    const chord = [deg, deg + 2, deg + 4];
    if (S.bass[s] === "x") voice(ctx, nextT, freq(note(S, deg, -2)), dt * 1.8, 0.07, "sawtooth", 420 + (s % 4 === 0 ? 260 : 0));
    if (S.arp && (S.arp === 16 || s % 2 === 0)) {
      const pat = [0, 1, 2, 1, 0, 2, 1, 2];
      const k = pat[(S.arp === 16 ? s : s / 2) % pat.length]!;
      voice(ctx, nextT, freq(note(S, chord[k]!, s >= 8 ? 1 : 0)), dt * 1.6, 0.022, S.wave, 2600);
    }
    if (s === 0 && S.pad > 0)
      for (const [i, c] of chord.entries()) {
        voice(ctx, nextT, freq(note(S, c, 0)), dt * 16, 0.016 * S.pad, "sawtooth", 900, 0.5, i * 7 - 7);
        voice(ctx, nextT, freq(note(S, c, 0)), dt * 16, 0.012 * S.pad, "sawtooth", 900, 0.5, 9 - i * 6);
      }
    if (S.drums === "drive") {
      if (s % 4 === 0) drum(ctx, nextT, "kick", 0.3);
      if (s === 4 || s === 12) drum(ctx, nextT, "snare", 0.09);
      if (s % 2 === 0) drum(ctx, nextT, "hat", s % 4 === 2 ? 0.04 : 0.02);
    } else if (S.drums === "soft") {
      if (s === 0 || s === 10) drum(ctx, nextT, "kick", 0.18);
      if (s % 4 === 2) drum(ctx, nextT, "hat", 0.018);
    }
    nextT += dt;
    step++;
  }
}

/** Chọn bài theo tâm trạng (null = im). Gọi thoải mái mỗi khi đổi màn hình; cùng bài thì không làm gì. */
export function playMusic(mood: Mood | null): void {
  want = musicOn && audioOn() ? mood : null;
  const ctx = audioCtx();
  if (!ctx) return;
  if (!master) {
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
  }
  if (!timer) timer = setInterval(schedule, 50);
}

export function setMusic(on: boolean): void {
  musicOn = on;
  if (!on) want = null;
}

export function musicEnabled(): boolean {
  return musicOn;
}
