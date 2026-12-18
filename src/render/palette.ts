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
  sand: 0xf2d89c,
  sandShade: 0xe2c07e,
  sandWet: 0xcfae73,
  grass: 0x74c043,
  grassLight: 0x9cd65b,
  grassDark: 0x58a33a,
  grassDeep: 0x43862f,
  dirt: 0x8d5b3b,
  dirtDark: 0x6b402b,
  rock: 0x8890a2,
  rockLight: 0xaeb5c4,
  rockDark: 0x5d6476,
  moss: 0x62973f,
  stone: 0xc9c2b2,
  stoneDark: 0x9c9585,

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
  palmA: 0x3f9e4a,
  palmB: 0x62c95c,
  leaf: 0x4caf50,
  leafDark: 0x3a8a43,
  leafLight: 0x7fd36b,
  pine: 0x2e7b55,
  pineLight: 0x46a46c,
  blossom: 0xf490b8,
  blossomLight: 0xffc0d8,
  trunk: 0x8b5a2b,
  trunkLight: 0xa9773f,
  banana: 0xf3d54a,
  coconut: 0x6b4a2a,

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
  gull: 0xf7f7f2,
  gullWing: 0xbfc6d1,
  beak: 0xf2a33a,
} as const;

export type PalKey = keyof typeof PAL;
