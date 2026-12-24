/** Tông màu một vùng không gian ở chế độ nét cao. */
export interface Tone {
  /** Nền sâu, mây chính, mây phụ, chỗ rực, bụi tối. */
  base: number;
  a: number;
  b: number;
  hot: number;
  dust: number;
  /** Trời (ánh sáng môi trường), nắng, viền ngược sáng, sương sát mặt phẳng. */
  sky: number;
  sun: number;
  rim: number;
  mist: number;
  /** Hành tinh lớn phía xa: màu dải, có vành không. */
  planet: [number, number, number];
  ring: boolean;
}

export const HD_TONES: Record<number, Tone> = {
  0: { base: 0x070b24, a: 0x1b3f9a, b: 0x6a2f9c, hot: 0xffb27a, dust: 0x0a0618, sky: 0x4a62b8, sun: 0xfff0d6, rim: 0x8fb4ff, mist: 0x2a4aa0, planet: [0xc88a5a, 0x8a4a4a, 0xf0d0a0], ring: true },
  1: { base: 0x041422, a: 0x0f6f86, b: 0x1f4fb0, hot: 0xffc98a, dust: 0x04101c, sky: 0x3f86b8, sun: 0xfff0d0, rim: 0x7fd8ff, mist: 0x1f7a96, planet: [0x4a9ab0, 0x1f4a7a, 0xc8f0e8], ring: true },
  2: { base: 0x0c1410, a: 0x3f7a3a, b: 0x1f6a6a, hot: 0xffd070, dust: 0x0a0c08, sky: 0x5a8a6a, sun: 0xffe8b0, rim: 0xb0ffb0, mist: 0x3a7a56, planet: [0x9aa04a, 0x4a5a2a, 0xf0e8a0], ring: false },
  3: { base: 0x180814, a: 0xa02a4e, b: 0x5a2a92, hot: 0xffa050, dust: 0x12040a, sky: 0x9a4a6a, sun: 0xffd8b0, rim: 0xff9ab0, mist: 0x8a2f52, planet: [0xd8763a, 0x7a2a2a, 0xffd090], ring: true },
  4: { base: 0x0a0624, a: 0x4a2ac0, b: 0x1a5ad0, hot: 0xff9af0, dust: 0x080418, sky: 0x5a4ac0, sun: 0xf0e4ff, rim: 0xb09aff, mist: 0x4030a8, planet: [0x7a5ad0, 0x2a2a7a, 0xf0c8ff], ring: true },
  5: { base: 0x060a1c, a: 0xb0701c, b: 0x234a9c, hot: 0xfff0a8, dust: 0x0a0806, sky: 0x7a7ab0, sun: 0xfff0c8, rim: 0xffd890, mist: 0x5a5a8c, planet: [0x4a6aa8, 0x1c2a52, 0xd8e4ff], ring: true },
  6: { base: 0x12041e, a: 0xb42a9e, b: 0x3a2ad8, hot: 0xffe27a, dust: 0x0c0414, sky: 0x8a4ac0, sun: 0xffe8ff, rim: 0xff9af0, mist: 0x6a2f9a, planet: [0xd8a03a, 0x5a2a5a, 0xfff0b0], ring: true },
};
