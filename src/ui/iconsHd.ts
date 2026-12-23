// Biểu tượng véc-tơ cho chế độ nét cao: khối đặc chuyển sắc, khung 24×24, vẽ bằng đường dẫn SVG. Trùng tên với bản pixel
// (icons.ts) nên chỗ dùng không đổi; tên nào chưa có bản véc-tơ thì giữ bản pixel.

const GRADS: Record<string, [string, string, string]> = {
  gold: ["#fff3b8", "#ffc63a", "#c9781a"],
  cyan: ["#e6feff", "#5fe6ff", "#1f8fd0"],
  steel: ["#ffffff", "#b9c6e2", "#64749c"],
  red: ["#ffc0a0", "#ff5a4a", "#b01c3a"],
  pur: ["#f0dcff", "#b47aff", "#5a2ac0"],
  grn: ["#dcffd0", "#6fe08a", "#1f8a5a"],
  fire: ["#fff0a0", "#ff9a2a", "#e0341c"],
  bone: ["#fffaf0", "#f0e2c4", "#b49a72"],
  wood: ["#e8a868", "#b06a34", "#6e3a1c"],
  dark: ["#5a6a9a", "#2c3864", "#161d3c"],
};

/** Chèn bảng chuyển sắc dùng chung vào trang (một lần). */
export function mountIconDefs(): void {
  if (document.getElementById("icDefs")) return;
  const d = document.createElement("div");
  d.id = "icDefs";
  d.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  d.innerHTML = `<svg width="0" height="0"><defs>${Object.entries(GRADS)
    .map(([k, c]) => `<linearGradient id="ig-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset=".45" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient>`)
    .join("")}</defs></svg>`;
  document.body.prepend(d);
}

const INK = "#0b1230";
const S = (b: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${b}</svg>`;
/** Khối đặc chuyển sắc, viền mảnh tối. */
const F = (d: string, g: string, x = ""): string => `<path d="${d}" fill="url(#ig-${g})" stroke="${INK}" stroke-width=".7" stroke-linejoin="round" ${x}/>`;
/** Khối màu phẳng. */
const P = (d: string, c = INK, x = ""): string => `<path d="${d}" fill="${c}" ${x}/>`;
/** Nét. */
const L = (d: string, c: string, w = 1.8, x = ""): string => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const O = (x: number, y: number, r: number, g: string, e = ""): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#ig-${g})" stroke="${INK}" stroke-width=".7" ${e}/>`;
const D = (x: number, y: number, r: number, c = INK): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;

const STAR = "M12 1.9l3.05 6.35 6.95.92-5.08 4.82 1.27 6.9L12 17.55 5.81 20.9l1.27-6.9L2 9.17l6.95-.92z";
const SKULL = "M12 2.2c-5.1 0-8.7 3.5-8.7 8.2 0 2.8 1.2 4.7 3.1 5.9v2.6c0 1 .8 1.8 1.8 1.8h7.6c1 0 1.8-.8 1.8-1.8v-2.6c1.9-1.2 3.1-3.1 3.1-5.9 0-4.7-3.6-8.2-8.7-8.2z";
const SKULL_IN = P("M8.4 8.6a2.1 2.3 0 1 0 .01 0zM15.6 8.6a2.1 2.3 0 1 0 .01 0zM12 13.1l1.1 2.3h-2.2z") + L("M10.2 18v2.3M12 18v2.5M13.8 18v2.3", INK, 0.9);
const BOLT = "M13.6 1.6L4.6 13.4h5.6L8.6 22.4l10-12.6h-6z";
const FLAME = "M12.4 1.8c.8 3.4 5.9 5.8 5.9 11.6 0 4.6-3 8.4-6.6 8.4s-6.3-3.2-6.3-7.4c0-3 1.7-4.6 2.6-6.6 1 1 1.5 1.9 1.7 3 1.7-2.2 2.9-5 2.7-9z";
const SHIP = "M12 1.8l2.1 6.1 7 7.2v2.6l-6.2-1.5-.8 4.2h-4.2l-.8-4.2-6.2 1.5v-2.6l7-7.2z";
const SHIELD = "M12 1.9l8.2 2.9v6.4c0 5-3.3 8.9-8.2 11-4.9-2.1-8.2-6-8.2-11V4.8z";
const COIN = O(12, 12, 9.6, "gold") + `<circle cx="12" cy="12" r="7" fill="none" stroke="#a8641a" stroke-width="1"/>`;

export const HD_ICONS: Record<string, string> = {
  clock: S(`<circle cx="12" cy="12" r="9" fill="#13204a" stroke="#cfe0ff" stroke-width="1.9"/>` + L("M12 6.6V12l3.8 2.3", "#ffd86a", 2)),
  coin: S(COIN + P("M12 6.8l1.5 3.2 3.5.4-2.6 2.4.7 3.5L12 14.6l-3.1 1.7.7-3.5L7 10.4l3.5-.4z", "#a8641a")),
  shield: S(F(SHIELD, "cyan") + P("M12 4.6l5.6 2v4.8c0 3.5-2.2 6.4-5.6 8.1z", "#ffffff", 'opacity=".35"')),
  heart: S(F("M12 21.2S3.9 16.4 2.2 11C1 7 3.4 3.8 6.9 3.8c2.2 0 4 1.2 5.1 3.1 1.1-1.9 2.9-3.1 5.1-3.1 3.5 0 5.9 3.2 4.7 7.2-1.7 5.4-9.8 10.2-9.8 10.2z", "red") + L("M5.3 9.4c.1-1.6 1-2.6 2.3-2.8", "#fff", 1.5, 'opacity=".8"')),
  chest: S(F("M3 11.2h18v8.3c0 .8-.6 1.3-1.3 1.3H4.3c-.8 0-1.3-.6-1.3-1.3z", "wood") + F("M3 11.2C3 6.8 6.2 4.4 9 4.4h6c2.8 0 6 2.4 6 6.8z", "wood") + F("M2.4 10.4h19.2v2H2.4z", "gold") + F("M5.4 5.8h2v15h-2zM16.6 5.8h2v15h-2z", "gold") + F("M10 9.6h4v4.6l-2 1.4-2-1.4z", "gold") + D(12, 12, 0.9)),
  crate: S(F("M5 5.2v14c0 1.6 3.1 2.8 7 2.8s7-1.2 7-2.8v-14z", "wood") + `<ellipse cx="12" cy="5.2" rx="7" ry="2.8" fill="url(#ig-steel)" stroke="${INK}" stroke-width=".7"/>` + P("M5 10.4c0 1.6 3.1 2.8 7 2.8s7-1.2 7-2.8v3c0 1.6-3.1 2.8-7 2.8s-7-1.2-7-2.8z", "#5fe6ff")),
  ironbox: S(F("M2.6 6.4h18.8v13H2.6z", "steel") + P("M2.6 9.6h18.8v1.6H2.6z", "#4a5880") + P("M9 13.2h6v2.4H9z", "#ff9a3c") + D(4.8, 8, 0.8) + D(19.2, 8, 0.8) + D(4.8, 17.6, 0.8) + D(19.2, 17.6, 0.8)),
  slot: S(`<rect x="3.4" y="5" width="17.2" height="14" rx="3" fill="#0e1738" fill-opacity=".55" stroke="#7f95d0" stroke-opacity=".55" stroke-width="1.3" stroke-dasharray="3.2 2.4"/>`),
  star: S(F(STAR, "gold") + P("M12 4.6l1.9 4.2-3.8.4z", "#fff", 'opacity=".55"')),
  starOff: S(`<path d="${STAR}" fill="#101a3e" fill-opacity=".7" stroke="#6f84bf" stroke-opacity=".7" stroke-width="1.2" stroke-linejoin="round"/>`),
  base: S(F("M1.6 10.6h4.6v5H1.6zM17.8 10.6h4.6v5h-4.6z", "cyan") + P("M6.2 12.4h11.6v1.4H6.2z", "#b9c6e2") + O(12, 13, 5.2, "steel") + P("M8.6 12.2h6.8v1.8H8.6z", "#ffcf6a") + L("M12 7.6V3.2M9.8 3.2h4.4", "#e6f0ff", 1.4)),
  skull: S(F(SKULL, "bone") + SKULL_IN),
  crown: S(F("M2.6 7.4l5 4.2L12 4.2l4.4 7.4 5-4.2-2 10.4H4.6z", "gold") + P("M4.6 17.8h14.8v2.4H4.6z", "#c9781a") + D(12, 14.6, 1.3, "#ff5a5a") + D(7.6, 14.9, 0.9, "#5fe6ff") + D(16.4, 14.9, 0.9, "#5fe6ff")),
  swords: S(F("M2.6 2.6l3.8.6 11.4 11.6-2.4 2.4L3.4 6.2z", "steel") + F("M21.4 2.6l-3.8.6L6.2 14.8l2.4 2.4L20.6 6.2z", "steel") + F("M4.6 13.6l5.8 5.8-1.5 1.5-2-2-2.7 2.7-1.8-1.8 2.7-2.7-2-2zM19.4 13.6l-5.8 5.8 1.5 1.5 2-2 2.7 2.7 1.8-1.8-2.7-2.7 2-2z", "gold")),
  tower: S(F("M5 21.6l1.6-9.4h10.8L19 21.6z", "steel") + F("M4.4 8h15.2v4.4H4.4z", "steel") + F("M9.4 3h9.2v2.4h-4.2V8H9.4z", "red") + P("M10.6 15.6h2.8v6h-2.8z")),
  foe: S(F("M12 22.2l-2.4-6-7.2-6.4V7.2l6.2 1.4.8-6.4h5.2l.8 6.4 6.2-1.4v2.6l-7.2 6.4z", "red") + P("M12 17.6l-1.2-4.4h2.4z", "#fff0d0")),
  sack: S(F("M8.6 6.6h6.8c4 2.8 6 6.4 6 9.6 0 3.8-3 5.6-9.4 5.6s-9.4-1.8-9.4-5.6c0-3.2 2-6.8 6-9.6z", "wood") + F("M7.8 2.2l2 1.4 2.2-1.4 2.2 1.4 2-1.4-1 4.4H8.8z", "wood") + O(12, 14.4, 4, "gold")),
  target: S(`<circle cx="12" cy="12" r="7.4" fill="none" stroke="#ffd86a" stroke-width="2"/>` + L("M12 1.8v5M12 17.2v5M1.8 12h5M17.2 12h5", "#ffd86a", 2) + D(12, 12, 1.7, "#ff5a4a")),
  coop: S(O(8, 7.6, 3.9, "cyan") + F("M1.4 20.4c0-4.8 2.8-7.4 6.6-7.4s6.6 2.6 6.6 7.4z", "cyan") + O(16.6, 8.6, 3.4, "gold") + F("M10.8 20.4c0-4.2 2.4-6.4 5.8-6.4s5.9 2.2 5.9 6.4z", "gold")),
  map: S(F("M2.2 5.4l6-2.4 7.6 2.6 6-2.4v15.4l-6 2.4-7.6-2.6-6 2.4z", "bone") + P("M8.2 3v15.4l-.8.3V3.3zM15.8 5.6V21l-.8-.3V5.3z", "#b49a72") + L("M4.4 14.6c2-3 3.6-1 5.4-3", "#2a7ac0", 1.3, 'stroke-dasharray="1.8 1.8"') + L("M16.8 9.4l3 3M19.8 9.4l-3 3", "#d8303a", 1.9)),
  pearl: S(O(12, 12, 8.6, "cyan") + D(9, 8.6, 2.2, "#ffffff") + L("M12 20.6a8.6 8.6 0 0 0 7.6-5", "#e6feff", 1.2, 'opacity=".7"')),
  shard: S(F("M4 4.4h13.4c1.8 0 2.8 1.2 2.8 2.8v12.4H7c-1.8 0-3-1.2-3-3z", "cyan") + L("M7.4 8.4h6M7.4 11.4h9.2M7.4 14.4h4", "#0e4a80", 1.2) + L("M13.4 17.4l3.6-4 1.6 4z", "#0e4a80", 1.1)),
  log: S(F("M4 3.4h12.6c1.6 0 2.6 1 2.6 2.6v14.6H6.6C5 20.6 4 19.6 4 18z", "wood") + P("M7 5.4h9.6v10.2H7z", "#f7ebd0") + L("M9 8.2h5.6M9 10.8h5.6M9 13.2h3.4", "#8a6a4a", 1.1)),
  sail: S(F("M2.4 4.4h4.8l6 7.6-6 7.6H2.4l6-7.6z", "cyan") + F("M10.8 4.4h4.8l6 7.6-6 7.6h-4.8l6-7.6z", "cyan")),
  speed: S(F("M2.4 4.4h4.8l6 7.6-6 7.6H2.4l6-7.6z", "cyan") + F("M10.8 4.4h4.8l6 7.6-6 7.6h-4.8l6-7.6z", "cyan")),
  patch: S(F("M14.4 2.6a6.2 6.2 0 0 0-5.6 8.4L2.4 17.4c-1 1-1 2.6 0 3.6s2.6 1 3.6 0l6.4-6.4a6.2 6.2 0 0 0 8.2-7.4l-3.8 3.6-3.4-.8-.8-3.4 3.6-3.6a6 6 0 0 0-1.8-.4z", "steel") + D(4.4, 19.2, 1) + L("M17 15.4v5.4M14.3 18.1h5.4", "#7dffa0", 2.4)),
  volley: S(F("M12 1.6l2.4 6.6v5H9.6v-5z", "cyan") + F("M4.6 5.4l3.6 5v4H4.4l-1.6-4z", "cyan") + F("M19.4 5.4l-3.6 5v4h3.8l1.6-4z", "cyan") + F("M9.8 14.6h4.4l-2.2 7.6zM4.2 15.6h3.6l-1.8 5.6zM16.2 15.6h3.6l-1.8 5.6z", "fire")),
  dash: S(F("M22.4 12l-6.2 2.2-5.6 5.6H8.2l1.4-5.2-3.4-.8v-3.6l3.4-.8-1.4-5.2h2.4l5.6 5.6z", "steel") + P("M17.4 10.9l2.8 1.1-2.8 1.1h-2.6v-2.2z", "#5fe6ff") + L("M1.6 12h3M1.6 7.4h4.4M1.6 16.6h4.4", "#5fe6ff", 1.7)),
  barrage: S(F("M15.4 1.8l3.2 3.2-1.4 4.6-5 1 1-5zM7.4 4.8l2.4 2.4-1 3.6-3.8.8.8-3.8z", "steel") + F("M12.6 12.4l1.4 3 3.4-1.4-1.2 3.4 3.8.8-3.4 1.8 1 2.4H5.8l1-2.6-3.4-1.4 3.6-1.2-1.2-3.2 3.4 1.2z", "fire")),
  lockHold: S(L("M7.6 11V7.6a4.4 4.4 0 0 1 8.8 0V11", "#d6e0f6", 2.6) + F("M4.4 10.4h15.2v9.4c0 1-.8 1.8-1.8 1.8H6.2c-1 0-1.8-.8-1.8-1.8z", "gold") + P("M12 13.4a1.8 1.8 0 0 1 1 3.3l.5 2.3h-3l.5-2.3a1.8 1.8 0 0 1 1-3.3z")),
  skDecoy: S(`<g opacity=".55" transform="translate(-3 1.4)">${L(SHIP, "#5fe6ff", 1.4, 'stroke-dasharray="2.4 1.8"')}</g><g transform="translate(3.4 -.6) scale(.92)">${F(SHIP, "cyan")}</g>`),
  skRaft: S(F("M5.6 11.2h12.8v8.6c0 1.2-2.8 2-6.4 2s-6.4-.8-6.4-2z", "wood") + P("M5.6 14.6h12.8v2H5.6z", "#ffb43a") + `<g transform="translate(3.4 -.4) scale(.72 .6)">${F(FLAME, "fire")}</g>`),
  skHook: S(F("M4 2.6h5v8.2a3 3 0 0 0 6 0V2.6h5v8.4a8 8 0 0 1-16 0z", "red") + P("M4 2.6h5v3.4H4zM15 2.6h5v3.4h-5z", "#eaf2ff") + L("M12 21.8v-1.4M6.6 20.2l.8-1.2M17.4 20.2l-.8-1.2", "#5fe6ff", 1.7)),
  skWall: S(F(SHIELD, "gold") + F("M12 5.4l4.8 1.7v4.4c0 2.9-1.9 5.2-4.8 6.6-2.9-1.4-4.8-3.7-4.8-6.6V7.1z", "wood") + D(12, 11.4, 1.9, "#ffd86a")),
  skAnchor: S(L("M12 7.4v13", "#d6e0f6", 2.6) + `<circle cx="12" cy="4.8" r="2.4" fill="none" stroke="#d6e0f6" stroke-width="2"/>` + L("M7.4 10.4h9.2", "#d6e0f6", 2.2) + L("M3.4 13.4c.4 4.6 4 7.2 8.6 7.2s8.2-2.6 8.6-7.2", "#d6e0f6", 2.6) + F("M1.6 15.4l1.8-3.6 3 2.8zM22.4 15.4l-1.8-3.6-3 2.8z", "steel")),
  skLance: S(F("M2 9.6h6.4v4.8H2z", "steel") + F("M7.4 7.8h3v8.4h-3z", "steel") + F("M10.4 10.2l9-1 2.8 2.8-2.8 2.8-9-1z", "cyan") + L("M14 5.2l5.4-2M14 18.8l5.4 2", "#5fe6ff", 1.5)),
  skBribe: S(`<g transform="translate(-1.6 -1.6) scale(.8)">${COIN}</g>` + F("M10.4 15.4c2-1.6 4-1.2 5.4 0l4.8-2.2 1.4 2.2-6.6 5.2H8.2l-2 1.4-3-4.6 2.6-1.8c1.4-.8 3-.8 4.6-.2z", "bone")),
  skRocket: S(F("M12 1.4c3 2.6 4.4 6 4.4 10v5H7.6v-5c0-4 1.4-7.4 4.4-10z", "steel") + F("M7.6 11.4L3.8 16v3.4l3.8-1.6zM16.4 11.4l3.8 4.6v3.4l-3.8-1.6z", "red") + D(12, 9, 1.9, "#5fe6ff") + F("M9.2 17h5.6l-2.8 5.8z", "fire")),
  ultChain: S(F(BOLT, "gold") + L("M3.2 5.2l2.6 2.2-1.4 2 2.2 1.6M20.8 14.4l-2.4 1.8 1.2 1.8-2.6 1.8", "#7fdcff", 1.5)),
  ultBeam: S(`<g transform="translate(4.4 0) scale(.63)">${F(SKULL, "bone")}${SKULL_IN}</g>` + F("M9 14.6h6l3.4 8H5.6z", "cyan") + P("M11 14.6h2l1 8h-4z", "#fff")),
  ultMeteor: S(F("M22 1.8c-6 .8-11 3.2-14.2 7l-3.4 1 1 2.2-3 1.8 2.4 1.4a6.4 6.4 0 1 0 8.8 6.4c4-3.6 7.4-10.2 8.4-19.8z", "fire") + O(8.6, 15.8, 5, "wood") + D(7, 14.6, 1.2, "#5a2c14") + D(10.2, 17.2, 0.9, "#5a2c14")),
  ultHole: S(`<ellipse cx="12" cy="12" rx="10.6" ry="5.2" transform="rotate(-24 12 12)" fill="none" stroke="url(#ig-pur)" stroke-width="3.2"/><ellipse cx="12" cy="12" rx="7.4" ry="3.4" transform="rotate(-24 12 12)" fill="none" stroke="#ffd8a0" stroke-width="1.2"/>` + D(12, 12, 4.4, "#05030c") + `<circle cx="12" cy="12" r="4.6" fill="none" stroke="#fff0d8" stroke-width=".9"/>`),
  tentacle: S(L("M5 21.6C4.4 14 8 13.6 11.6 11.4S18.4 6 15.8 3.6c-1.6-1.4-4 .2-3 2", "#7a4ad0", 4.6) + L("M5 21.6C4.4 14 8 13.6 11.6 11.4S18.4 6 15.8 3.6c-1.6-1.4-4 .2-3 2", "#b47aff", 2.4) + D(6.8, 16.4, 0.9, "#ffd0f0") + D(9.6, 13.2, 0.9, "#ffd0f0") + D(13.6, 10.4, 0.8, "#ffd0f0") + D(16, 7, 0.7, "#ffd0f0")),
  powder: S(O(12, 12, 4.6, "fire") + `<ellipse cx="12" cy="12" rx="10" ry="4" fill="none" stroke="#5fe6ff" stroke-width="1.4" transform="rotate(30 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" fill="none" stroke="#5fe6ff" stroke-width="1.4" transform="rotate(-30 12 12)"/>` + D(20.4, 7.2, 1.3, "#e6feff") + D(3.6, 7.2, 1.3, "#e6feff")),
  reload: S(L("M19.6 9.4A8.2 8.2 0 0 0 5 7.4M4.4 14.6A8.2 8.2 0 0 0 19 16.6", "#5fe6ff", 2.6) + F("M2.6 3.4l5.8.8-3.4 5zM21.4 20.6l-5.8-.8 3.4-5z", "cyan") + `<g transform="translate(6.6 6.6) scale(.45)">${F(BOLT, "gold")}</g>`),
  spyglass: S(F("M2.2 14.8l9-5 2.6 4.6-9 5zM11 9.4l5.6-3.2 3 5.4-5.6 3.2z", "steel") + F("M16.2 5.2l3-1.8 3.8 6.8-3 1.6z", "cyan") + L("M9.6 16.6l-2.4 5M12.4 15.4l2.2 6", "#b9c6e2", 1.8)),
  planks: S(F("M3 4.4l9-2.4 9 2.4v5.2l-9 2.4-9-2.4z", "steel") + F("M3 11.6l9 2.4 9-2.4v5.4L12 22l-9-5z", "steel") + D(6, 7, 0.9) + D(18, 7, 0.9) + D(6.4, 15.4, 0.9) + D(17.6, 15.4, 0.9)),
  hull: S(F(SHIP, "steel") + L("M12 8.4v7.4M8.3 12.1h7.4", "#7dffa0", 2.6)),
  net: S(L("M12 3.2c-5 0-9 3.2-9 7.8h18c0-4.6-4-7.8-9-7.8z", "#5fe6ff", 1.6) + L("M7 11c.4 5 2.2 8.4 5 10.4 2.8-2 4.6-5.4 5-10.4M12 3.2v18M4.6 7.2h14.8M8.4 15.4h7.2", "#5fe6ff", 1.3) + O(12, 11.2, 2.3, "gold")),
  eye: S(F("M1.4 12C4.4 7 8 4.8 12 4.8S19.6 7 22.6 12c-3 5-6.6 7.2-10.6 7.2S4.4 17 1.4 12z", "bone") + O(12, 12, 4.4, "red") + D(12, 12, 2) + D(13.2, 10.6, 0.8, "#fff")),
  crew: S(F("M4 12.6a8 8 0 0 1 16 0v3.6c0 2-1.4 3.4-3.4 3.4H7.4c-2 0-3.4-1.4-3.4-3.4z", "steel") + F("M6.4 11.4c0-1.6 1.2-2.6 2.6-2.6h6c1.4 0 2.6 1 2.6 2.6v1.8c0 2-1.4 3.2-3.2 3.2H9.6c-1.8 0-3.2-1.2-3.2-3.2z", "gold") + L("M12 4.6V2M2.6 13v3.4M21.4 13v3.4", "#b9c6e2", 1.8)),
  rope: S(F("M3 3.4h6.4v4.2H7.2v8.8h2.2v4.2H3zM21 3.4h-6.4v4.2h2.2v8.8h-2.2v4.2H21z", "steel") + F("M8.6 9h6.8v6H8.6z", "wood") + L("M10.4 12h3.2", "#ffd86a", 1.6)),
  rum: S(F("M9.4 1.8h5.2v5.4c2.6 1.4 3.8 3 3.8 5.6v7.4c0 1-.8 1.8-1.8 1.8H7.4c-1 0-1.8-.8-1.8-1.8v-7.4c0-2.6 1.2-4.2 3.8-5.6z", "wood") + P("M9.4 1.8h5.2v2.4H9.4z", "#ffd86a") + P("M5.6 12h12.8v6H5.6z", "#f7ebd0") + L("M12 13v4M10 15h4", "#d8303a", 1.8)),
  fire: S(F(FLAME, "fire") + P("M12 11.4c.6 2 2.6 3.2 2.6 5.8 0 2-1.2 3.4-2.8 3.4s-2.6-1.4-2.6-3c0-2.4 2.2-3.4 2.8-6.2z", "#fff3b0")),
  breach: S(F("M3 3.4h18v17.2H3z", "steel") + P("M12.6 4.4l-1.4 4.4 3.4 1.6-2 3.2 3 1.4-3.6 5.4.6-4.2-3.6-1.2 1.8-3.4-3.4-2z") + D(5.4, 5.8, 0.9) + D(18.6, 5.8, 0.9) + D(5.4, 18.2, 0.9) + D(18.6, 18.2, 0.9)),
  shock: S(F(BOLT, "gold")),
  ultCharge: S(F("M6 4.4h12v17H6z", "steel") + F("M9 2h6v2.6H9z", "steel") + P("M8 6.4h8v13H8z", "#101a3e") + `<g transform="translate(6.6 7.4) scale(.45)">${F(BOLT, "gold")}</g>`),
  ultPower: S(F("M12 .8l2.6 6.2 6.2-3-3 6.2 6.2 1.8-6.2 2.6 3 6.2-6.2-3L12 23.2l-2.6-5.4-6.2 3 3-6.2L0 12l6.2-2.4-3-6.2 6.2 3z", "fire") + O(12, 12, 3.8, "gold")),
  ultTime: S(F("M5 2h14v2.8H5zM5 19.2h14V22H5z", "gold") + F("M6.6 4.8h10.8c0 4-3 5.6-3.8 7.2.8 1.6 3.8 3.2 3.8 7.2H6.6c0-4 3-5.6 3.8-7.2-.8-1.6-3.8-3.2-3.8-7.2z", "cyan") + P("M8.6 19.2c.4-2.2 2-3 3.4-4.2 1.4 1.2 3 2 3.4 4.2z", "#ffd86a")),
  boom: S(F("M12 .8l2.6 6.2 6.2-3-3 6.2 6.2 1.8-6.2 2.6 3 6.2-6.2-3L12 23.2l-2.6-5.4-6.2 3 3-6.2L0 12l6.2-2.4-3-6.2 6.2 3z", "fire") + O(12, 12, 3.6, "gold")),
  crit: S(`<circle cx="12" cy="12" r="8.4" fill="none" stroke="#ff7a5a" stroke-width="2.2"/>` + F("M12 4.4l1.8 5.8 5.8 1.8-5.8 1.8-1.8 5.8-1.8-5.8L4.4 12l5.8-1.8z", "gold")),
  pow: S(F("M12 .8l2.6 6.2 6.2-3-3 6.2 6.2 1.8-6.2 2.6 3 6.2-6.2-3L12 23.2l-2.6-5.4-6.2 3 3-6.2L0 12l6.2-2.4-3-6.2 6.2 3z", "red")),
  regen: S(F("M12 21.2S3.9 16.4 2.2 11C1 7 3.4 3.8 6.9 3.8c2.2 0 4 1.2 5.1 3.1 1.1-1.9 2.9-3.1 5.1-3.1 3.5 0 5.9 3.2 4.7 7.2-1.7 5.4-9.8 10.2-9.8 10.2z", "grn") + L("M12 8.4v7M8.5 11.9h7", "#fff", 2.4)),
  magnet: S(F("M4 2.6h5v8.2a3 3 0 0 0 6 0V2.6h5v8.4a8 8 0 0 1-16 0z", "red") + P("M4 2.6h5v3.4H4zM15 2.6h5v3.4h-5z", "#eaf2ff")),
  flag: S(L("M5 22V2.6", "#d6e0f6", 2.2) + F("M6 3.4c4-2.4 7 2.2 13.6-.4v10c-6.6 2.6-9.6-2-13.6.4z", "red")),
  boat: S(F(SHIP, "steel")),
  ship: S(F(SHIP, "steel") + P("M12 5.4l1.2 3.6h-2.4z", "#5fe6ff")),
  rocket: S(F("M12 1.4c3 2.6 4.4 6 4.4 10v5H7.6v-5c0-4 1.4-7.4 4.4-10z", "steel") + F("M7.6 11.4L3.8 16v3.4l3.8-1.6zM16.4 11.4l3.8 4.6v3.4l-3.8-1.6z", "red") + D(12, 9, 1.9, "#5fe6ff") + F("M9.2 17h5.6l-2.8 5.8z", "fire")),
  infinity: S(L("M12 12c-2.4-3.4-4-4.6-6-4.6a4.6 4.6 0 0 0 0 9.2c2 0 3.6-1.2 6-4.6s4-4.6 6-4.6a4.6 4.6 0 0 1 0 9.2c-2 0-3.6-1.2-6-4.6z", "#b47aff", 2.8)),
  replay: S(L("M5 8.6A8.4 8.4 0 1 1 3.6 13", "#e6f0ff", 2.6) + F("M2.6 3.4l6.8 2.2-4.8 5z", "steel")),
  exit: S(L("M10 3.6H4.4v16.8H10", "#e6f0ff", 2.4) + L("M9.4 12h11M16 7.4l4.6 4.6-4.6 4.6", "#ff8a7a", 2.6)),
  sound: S(F("M3 8.6h4.2L13 3.8v16.4l-5.8-4.8H3z", "steel") + L("M16 8.6c1.6 1.8 1.6 5 0 6.8M18.8 5.8c3.4 3.4 3.4 9 0 12.4", "#5fe6ff", 2)),
  soundOff: S(F("M3 8.6h4.2L13 3.8v16.4l-5.8-4.8H3z", "steel") + L("M16 9l5.4 6M21.4 9L16 15", "#ff7a6a", 2.2)),
  music: S(L("M8.6 17.6V5.2l11-2.4v12.4", "#e6f0ff", 2.2) + O(6.2, 17.8, 3, "gold") + O(17.2, 15.6, 3, "gold")),
  musicOff: S(L("M8.6 17.6V5.2l11-2.4v12.4", "#8a98c0", 2.2) + O(6.2, 17.8, 3, "dark") + O(17.2, 15.6, 3, "dark") + L("M3 3l18 18", "#ff7a6a", 2.2)),
  drone: S(O(5, 5.6, 3.2, "dark") + O(19, 5.6, 3.2, "dark") + O(5, 18.4, 3.2, "dark") + O(19, 18.4, 3.2, "dark") + L("M6.6 7.2l10.8 9.6M17.4 7.2L6.6 16.8", "#b9c6e2", 2) + O(12, 12, 4, "steel") + D(12, 12, 1.6, "#5fe6ff")),
  moon: S(F("M20.6 14.6A9.4 9.4 0 1 1 10 2.4a7.6 7.6 0 0 0 10.6 12.2z", "gold")),
  check: S(L("M3.6 12.8l5.4 5.6L20.6 5.6", "#7dffa0", 3.4)),
  cross: S(L("M5 5l14 14M19 5L5 19", "#ff7a6a", 3.2)),
  xp: S(F("M12 1.6l7.6 7.2L12 22.4 4.4 8.8z", "cyan") + P("M12 1.6l3.4 7.2H8.6z", "#fff", 'opacity=".5"')),
  lock: S(L("M7.6 11V7.6a4.4 4.4 0 0 1 8.8 0V11", "#d6e0f6", 2.6) + F("M4.4 10.4h15.2v9.4c0 1-.8 1.8-1.8 1.8H6.2c-1 0-1.8-.8-1.8-1.8z", "steel") + D(12, 15.6, 1.7)),
  film: S(F("M2.4 5h19.2v14H2.4z", "dark") + F("M9.6 8.4l6.4 3.6-6.4 3.6z", "gold")),
};
