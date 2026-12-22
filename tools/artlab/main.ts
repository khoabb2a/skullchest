import { ALL, type Out } from "./scenes";

// Trang này chạy trong Chromium do tools/art3d.mjs mở: vẽ từng tranh rồi để ở window.__art cho script lấy ra.
// Mở tay bằng `npm run dev` rồi vào /tools/artlab/ để xem mọi tranh; thêm ?only=home,ships để chỉ vẽ vài nhóm.

const only = new URLSearchParams(location.search).get("only")?.split(",");
const box = document.getElementById("out")!;
const art: Record<string, Out> = {};
try {
  for (const [name, f] of Object.entries(ALL)) {
    if (only && !only.includes(name)) continue;
    for (const [k, v] of Object.entries(f())) {
      art[k] = v;
      const im = new Image();
      im.src = v.url;
      im.title = k;
      im.style.cssText = `image-rendering:pixelated;width:${v.w * 2}px;margin:6px;border:1px solid #333`;
      box.append(im);
    }
  }
  Object.assign(window, { __art: art });
} catch (e) {
  Object.assign(window, { __artErr: String((e as Error).stack ?? e) });
}
