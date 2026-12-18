// Bảng màu chung của Vịnh Ngọc Bích. Mọi mô hình, nước và giao diện lấy màu từ đây
// để cả cảnh thống nhất một tông, giống tranh pixel vẽ tay.

export const PAL = {
  outline: 0x151a33,

  // không gian (giữ tên khoá cũ của biển để các chỗ đang dùng không vỡ)
  deep: 0x0d1438,
  deep2: 0x111a46,
  mid: 0x3b2a78,
  shallow: 0x1c5f7a,
  shallow2: 0x6fb8d8,
  foam: 0xeaf6ff,
  squiggle: 0x8fa8e0,
  squiggleHi: 0xdcecff,
  glowAlly: 0x46d2ff,
  glowFoe: 0xff3d5a,
  energyFoe: 0xff4a5a,
  energyFoeDark: 0x3a0f16,
  energyAmber: 0xffae42,
  engineFoe: 0xff4030,
  plasma: 0x5ff0ff,
  plasmaHot: 0xe8ffff,

  // đất
  // thiên thể (không gian): bụi đá xám tím thay cát, rêu lạ xanh ngọc thay cỏ, đá phiến tím, kim loại thay đá xây
  sand: 0xb8b0c8,
  sandShade: 0xa39cb6,
  sandWet: 0x8e88a4,
  grass: 0x3d9b8f,
  grassLight: 0x5fc2ae,
  grassDark: 0x2f7f78,
  grassDeep: 0x266a68,
  dirt: 0x5e4a6e,
  dirtDark: 0x463657,
  rock: 0x7a7896,
  rockLight: 0xa3a1bd,
  rockDark: 0x4f4c69,
  moss: 0x3f8f86,
  stone: 0x9aa3b8,
  stoneDark: 0x6c7389,

  // gỗ
  wood: 0xa8703f,
  woodLight: 0xc9975e,
  woodDark: 0x6b4327,
  plank: 0xc99a62,
  plankDark: 0xab7a48,
  straw: 0xe3c066,
  strawDark: 0xc49a45,

  // nhà
  roofRed: 0xd9534f,
  roofRedDark: 0xa93c3d,
  roofBlue: 0x4f74d8,
  roofBlueDark: 0x3a55a8,
  roofTeal: 0x2fa093,
  roofTealDark: 0x247a71,
  wall: 0xf2e7cf,
  wallShade: 0xd8c9a8,

  // kim loại, đồ quý
  gold: 0xf5c542,
  goldDark: 0xc98d1e,
  iron: 0x5b6170,
  ironDark: 0x383d49,
  black: 0x23222e,
  gem: 0x4fd1e8,
  ruby: 0xe2445a,

  // ánh sáng (đèn lồng, cửa sổ phát sáng ban đêm)
  lamp: 0xffcf6a,
  window: 0xffd884,
  glass: 0x2b4a66,

  // cây
  // trạm không gian bỏ hoang
  hullPanel: 0x6c7389,
  hullPanelLight: 0x8d95aa,
  hullPanelDark: 0x4a5164,
  deck: 0x7d8598,
  deckSeam: 0x4a5164,
  rust: 0x7a4a3a,
  hazard: 0xe0a83c,
  breach: 0x15121c,
  fire: 0xff7a2a,
  solar: 0x24346e,
  solarLine: 0x4a6ab8,
  winDark: 0x1d2230,
  // cây lạ: lá tinh thể tím, cây kim xanh lơ
  palmA: 0x7a4fd0,
  palmB: 0xa57cff,
  leaf: 0x6f58c9,
  leafDark: 0x4f3d9a,
  leafLight: 0x9a86f0,
  pine: 0x2a8ea0,
  pineLight: 0x4cc4d4,
  blossom: 0xf490b8,
  blossomLight: 0xffc0d8,
  trunk: 0x4a4060,
  trunkLight: 0x6a5f86,
  banana: 0x7fe0ff,
  coconut: 0xffc95a,

  // đầu lâu, xương
  bone: 0xece3c9,
  boneShade: 0xcfc3a2,
  socket: 0x2a2633,

  // buồm, cờ
  cream: 0xf3ead2,
  creamShade: 0xe2d6b8,
  crimson: 0xb8323a,
  crimsonDark: 0x8e2430,
  red: 0xd8483a,
  ochre: 0xe0a33c,
  navyBlue: 0x2f58b8,
  white: 0xf6f6f2,

  // thân tàu theo phe
  hullPlayer: 0x6b3a2a,
  hullPlayerDark: 0x4a2a22,
  hullMerchant: 0xa87a4a,
  hullMerchantDark: 0x7a5534,
  hullNavy: 0x4e1820,
  hullNavyDark: 0x2a0d14,
  trimGold: 0xf2c14e,
  trimGreen: 0x3f8f5a,
  trimWhite: 0xf1ece0,

  // chim
  // drone (thay hải âu)
  gull: 0x9aa3b8,
  gullWing: 0x4a5164,
  beak: 0x5ff0ff,
} as const;

export type PalKey = keyof typeof PAL;

/** Màu một hành tinh nhỏ: sọc sườn từ chân lên đỉnh, mặt trên, hố, vành hố, vành bụi (nếu có), mặt trăng con. */
export interface PlanetPal {
  bands: number[];
  top: number;
  crater: number;
  rim: number;
  ring?: [number, number, number];
  moon?: boolean;
}

export const PLANET_PALS: Record<"home" | "teal" | "rust" | "ice", PlanetPal> = {
  // Hang ổ: đá tím than
  home: { bands: [0x3f3c58, 0x4f4c69, 0x5e5a7c, 0x6f6a90, 0x7a7896, 0x8c88a8, 0x9a96b6], top: 0x8f8aa8, crater: 0x5e5a7c, rim: 0xa7a2c0 },
  // hành tinh rừng tinh thể: xanh ngọc, có mặt trăng con
  teal: { bands: [0x1f4650, 0x24525c, 0x2f6a72, 0x3a8088, 0x4a949a, 0x5fa8aa, 0x76bcb8], top: 0x5fb0aa, crater: 0x2f6a72, rim: 0x86c8c2, moon: true },
  // hành tinh gỉ đỏ, có vành bụi
  rust: { bands: [0x58261e, 0x6a2e24, 0x803a2a, 0x9a4a32, 0xb05c3c, 0xc4744a, 0xd68c5c], top: 0xc98458, crater: 0x803a2a, rim: 0xe0a070, ring: [0x7a5a8a, 0x5a4a78, 0x9a7aa8] },
  // hành tinh băng, có vành bụi
  ice: { bands: [0x3d5a86, 0x4a6a96, 0x5a80ae, 0x6e96c2, 0x86acd2, 0xa0c4e0, 0xbcd8ee], top: 0xcfe4f4, crater: 0x86acd2, rim: 0xe6f2fb, ring: [0x4a6a96, 0x6e96c2, 0x3d5a86] },
};

