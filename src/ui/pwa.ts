import { loadText, saveText } from "../platform/storage";
import { icon } from "./icons";

// Chơi toàn màn hình trên điện thoại.
// - iPhone/iPad: Safari không cho trang tự bật toàn màn hình; cách duy nhất là "Thêm vào MH chính" rồi mở từ biểu tượng
//   (manifest + thẻ apple-mobile-web-app-*). Ở đây chỉ hướng dẫn 3 bước.
// - Android Chrome: có sự kiện beforeinstallprompt → nút "Cài đặt" mở hộp thoại cài app của hệ thống; chưa cài thì bấm
//   Ra khơi sẽ bật Fullscreen API và khoá màn hình ngang.
// - Service worker (sw.js, tự sinh khi build) lưu sẵn bản build để mở app không cần mạng.

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

let deferred: InstallEvent | null = null;
let onChange: () => void = () => {};

export function isStandalone(): boolean {
  return (
    matchMedia("(display-mode: fullscreen)").matches ||
    matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

const isTouch = (): boolean => matchMedia("(pointer: coarse)").matches;

/** Có nên mời cài: chưa chạy như app, và máy cài được (iOS hướng dẫn tay, Android có hộp thoại hệ thống). */
export function canInstall(): boolean {
  return !isStandalone() && (deferred !== null || (isIOS() && isTouch()));
}

/** Bật toàn màn hình (Android, trình duyệt) — chỉ gọi trong lúc người chơi vừa chạm. */
export function enterFullscreen(): void {
  if (isStandalone() || isIOS() || !isTouch() || document.fullscreenElement || !document.fullscreenEnabled) return;
  if (loadText("fullscreen") === "off") return;
  document.documentElement
    .requestFullscreen({ navigationUI: "hide" })
    .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape"))
    .catch(() => {});
}

export function fullscreenAvailable(): boolean {
  return !isStandalone() && !isIOS() && isTouch() && document.fullscreenEnabled;
}

/** Bảng mời cài: iOS 3 bước, Android 1 nút. force = người chơi tự bấm (bỏ qua "không nhắc lại"). */
export function showInstall(force = false): void {
  if (isStandalone()) return;
  if (!force && (loadText("installHint") === "never" || !canInstall())) return;
  const steps = $("instSteps");
  const ios = isIOS();
  steps.innerHTML = ios
    ? `<li><i class="ic">${icon("share")}</i><span>Chạm nút <b>Chia sẻ</b> trên thanh Safari</span></li><li><i class="ic">${icon("addHome")}</i><span>Chọn <b>Thêm vào MH chính</b></span></li><li><i class="ic">${icon("chest")}</i><span>Mở game từ <b>biểu tượng mới</b></span></li>`
    : deferred
      ? `<li><i class="ic">${icon("install")}</i><span>Bấm <b>Cài đặt</b>, máy sẽ hỏi xác nhận</span></li><li><i class="ic">${icon("chest")}</i><span>Mở game từ <b>biểu tượng mới</b> trên màn hình chính</span></li>`
      : `<li><i class="ic">${icon("install")}</i><span>Mở menu trình duyệt, chọn <b>Cài đặt ứng dụng</b> hoặc <b>Thêm vào màn hình chính</b></span></li>`;
  const ok = $<HTMLButtonElement>("instOkB");
  ok.textContent = !ios && deferred ? "Cài đặt" : "Đã hiểu";
  ok.onclick = async () => {
    if (!ios && deferred) {
      const d = deferred;
      deferred = null;
      await d.prompt().catch(() => {});
      onChange();
    }
    close();
  };
  const close = (): void => {
    if (($("instNever") as HTMLInputElement).checked) saveText("installHint", "never");
    $("installO").hidden = true;
  };
  $("instLaterB").onclick = close;
  ($("instNever") as HTMLInputElement).checked = false;
  $("installO").hidden = false;
}

// nghe ngay lúc nạp file: main.ts dựng hình xong mới gọi initPwa, sự kiện có thể tới trước đó
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e as InstallEvent;
  onChange();
});
addEventListener("appinstalled", () => {
  deferred = null;
  onChange();
});

/** Đăng ký service worker. changed: gọi lại khi khả năng cài thay đổi (ẩn/hiện nút). */
export function initPwa(changed: () => void): void {
  onChange = changed;
  if (deferred) changed();
  const w = window as Window & { Capacitor?: unknown };
  if (!import.meta.env.PROD || !("serviceWorker" in navigator) || w.Capacitor) return;
  const reg = (): void => void navigator.serviceWorker.register("./sw.js").catch(() => {});
  if (document.readyState === "complete") reg();
  else addEventListener("load", reg, { once: true });
}
