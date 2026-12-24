// Xưởng phim: bot chơi thật một màn, vẽ từng khung 1/30 giây rồi ghép thành phim (đẹp như máy mạnh dù máy dựng chậm).
//   node tools/film.mjs <ra.mp4> <màn:tàu:giây đầu:số giây[:hạt giống[:nhánh]]> ...     W=844 H=390 DPR=1.5 HUD=0 (ẩn giao diện) KEEP=1 (giữ khung)
//   CREW=gunner:5,marksman:5 (sĩ quan đi cùng, từ chương 2) UILANG=en (tiếng Anh)
// Ví dụ: node tools/film.mjs .tmp/film/boss.mp4 5-10:brig:20:8:7919 6-10:frigate:46:10:7919
// Tự mở máy chủ phát triển (trang nạp thẳng tools/bot.ts). Cần ffmpeg và Chromium (CHROME_PATH).
// Nhạc và tiếng động: đồng hồ, hẹn giờ và Web Audio của trang chạy theo giờ phim (OfflineAudioContext, dừng lại ở từng khung).
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { createServer } from "vite";
import { booted, launch } from "./ui-kit.mjs";

const [out, ...clips] = process.argv.slice(2);
if (!out || !clips.length) {
  console.log("Thiếu đoạn phim: node tools/film.mjs ra.mp4 6-10:frigate:46:10");
  process.exit(1);
}
const W = +(process.env.W ?? 844), H = +(process.env.H ?? 390), DPR = +(process.env.DPR ?? 1.5), PORT = +(process.env.PORT ?? 5219), FPS = 30;
const dir = `${out}.frames`;
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
mkdirSync(dirname(out), { recursive: true });

/** Chạy trong trang, trước game: thay đồng hồ, hẹn giờ, âm thanh bằng bản theo giờ phim. Trước khi gọi filmClock() mọi thứ vẫn như thường. */
function filmClockKit() {
  const real = { st: window.setTimeout, si: window.setInterval, ct: window.clearTimeout, ci: window.clearInterval, now: performance.now.bind(performance) };
  let T = -1, id = 1e6, started = null;
  const jobs = new Map();
  const add = (fn, ms, every) => (jobs.set(++id, { at: T + Math.max(1, ms || 0), fn, every }), id);
  window.setTimeout = (fn, ms, ...a) => (T < 0 ? real.st.call(window, fn, ms, ...a) : add(() => fn(...a), ms));
  window.setInterval = (fn, ms, ...a) => (T < 0 ? real.si.call(window, fn, ms, ...a) : add(() => fn(...a), ms, ms));
  window.clearTimeout = window.clearInterval = (i) => (jobs.delete(i) ? undefined : (real.ct.call(window, i), real.ci.call(window, i)));
  performance.now = () => (T < 0 ? real.now() : T);
  const Off = window.OfflineAudioContext, RATE = 44100;
  let ctx = null;
  window.filmClock = (seconds) => {
    T = 0;
    ctx = new Off(2, Math.ceil(RATE * (seconds + 0.5)), RATE);
    const go = ctx.resume.bind(ctx);
    ctx.resume = async () => {};
    window.AudioContext = function () {
      return ctx;
    };
    /** Tới giờ phim t (giây): chạy các hẹn giờ tới hạn rồi cho âm thanh chạy tới đó. */
    window.filmTo = async (t) => {
      const at = ctx.suspend(t);
      if (started) void go();
      else started = ctx.startRendering();
      await at;
      T = t * 1000;
      for (let n = 0; n < 500; n++) {
        const due = [...jobs].filter(([, j]) => j.at <= T).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        if (due[1].every) due[1].at += due[1].every;
        else jobs.delete(due[0]);
        due[1].fn();
      }
    };
    /** Hết phim: lấy đoạn âm thanh [from, from + len] giây thành WAV (base64). */
    window.filmSound = async (from, len) => {
      void go();
      const buf = await started, a = Math.round(from * RATE), n = Math.round(len * RATE), out = new DataView(new ArrayBuffer(44 + n * 4));
      const str = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
      str(0, "RIFF"), out.setUint32(4, 36 + n * 4, true), str(8, "WAVEfmt "), out.setUint32(16, 16, true), out.setUint16(20, 1, true), out.setUint16(22, 2, true);
      out.setUint32(24, RATE, true), out.setUint32(28, RATE * 4, true), out.setUint16(32, 4, true), out.setUint16(34, 16, true), str(36, "data"), out.setUint32(40, n * 4, true);
      const L = buf.getChannelData(0), Rr = buf.getChannelData(1);
      // nén mềm đỉnh như loa thật: nhiều tiếng nổ cùng lúc không vỡ tiếng
      const soft = (v) => Math.max(-1, Math.min(1, Math.tanh(v * 0.9))) * 32767;
      for (let i = 0; i < n; i++) out.setInt16(44 + i * 4, soft(L[a + i] ?? 0), true), out.setInt16(46 + i * 4, soft(Rr[a + i] ?? 0), true);
      let s = "";
      const u = new Uint8Array(out.buffer);
      for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
      return btoa(s);
    };
  };
}

// không canh file: sửa mã trong lúc đang quay cũng không làm trang tải lại
const vite = await createServer({ server: { port: PORT, strictPort: true, hmr: false, watch: null }, logLevel: "error" });
await vite.listen();
const browser = await launch();
const parts = [];
try {
  for (const [k, clip] of clips.entries()) {
    const [stage, ship, from, len, seed = "7919", branch = "a"] = clip.split(":");
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, hasTouch: true });
    page.on("pageerror", (e) => console.log("LỖI", String(e).slice(0, 300)));
    await page.addInitScript(filmClockKit);
    // chỉ màn 1-1 quay kèm phần dẫn tay người mới
    if (stage !== "1-1") await page.addInitScript(() => localStorage.setItem("rdl:coach", "steer,fetch,dock,bank,shoot,card,skill,ult,patch,dodge"));
    await page.goto(`http://localhost:${PORT}/?gfx=hd&lang=${process.env.UILANG ?? "vi"}`);
    await booted(page);
    // bot chơi hết màn trước (không vẽ) để có nhật ký, rồi dựng lại đúng trận đó
    const info = await page.evaluate(
      async ({ stage, ship, seed, branch, hud, crew }) => {
        const [{ playStage, loadoutAt }, { stageById }, { Recorder }] = await Promise.all([import("/tools/bot.ts"), import("/src/data/stages.ts"), import("/src/core/replay.ts")]);
        const def = stageById(stage), L = loadoutAt(ship, def.chapter >= 4 ? 8 : def.chapter * 2, def.power, def.chapter >= 3 ? branch : "");
        if (crew && def.chapter > 1) L.crew = crew.split(",").map((c) => ({ id: c.split(":")[0], lv: +(c.split(":")[1] ?? 3) }));
        const rec = new Recorder(seed, stage, L), r = playStage(def, seed, L, rec), R = window.__rdl;
        R.cmd({ t: "chooseStarter", ship });
        // độ phân giải không tự hạ dù mỗi khung vẽ rất lâu
        R.view.px.pace.push = () => false;
        window.next = R.film(rec.finish(r.st));
        if (!hud) document.head.append(Object.assign(document.createElement("style"), { textContent: "#hud,#hand{visibility:hidden!important}" }));
        // hoạt ảnh CSS (nút sáng, thông báo trượt vào, bàn tay) chạy theo giờ phim: giữ lại rồi đẩy từng khung
        const seen = new WeakMap();
        window.filmCss = (t) => {
          for (const a of document.getAnimations()) {
            if (!seen.has(a)) seen.set(a, t), a.pause();
            const ms = (t - seen.get(a)) * 1000;
            if (ms >= a.effect.getComputedTiming().endTime) a.finish();
            else a.currentTime = ms;
          }
        };
        return { won: r.won, time: r.time };
      },
      { stage, ship, seed: +seed, branch, hud: process.env.HUD !== "0", crew: process.env.CREW ?? "" },
    );
    console.log(`${clip}: ${info.won ? "thắng" : "thua"} ở giây ${info.time.toFixed(0)}`);
    if (+from >= info.time) throw new Error(`Đoạn "${clip}" bắt đầu sau khi trận đã xong (giây ${info.time.toFixed(0)}): lùi giây đầu lại`);
    // tua không vẽ, không tiếng tới ngay trước đoạn cần quay; chạy mồi một giây cho đủ hiệu ứng và nhạc vào nhịp, rồi quay
    const LEAD = 30, n = Math.round(+len * FPS);
    await page.evaluate(
      async ({ skip, sec }) => {
        const S = await import("/src/audio/sfx.ts");
        S.setAudio(false);
        for (let i = 0; i < skip; i++) window.next(false);
        window.filmClock(sec);
        S.setAudio(true);
        S.unlockAudio();
      },
      { skip: Math.max(0, Math.round(+from * FPS) - LEAD), sec: (LEAD + n) / FPS },
    );
    const t0 = Date.now();
    let f = 0, shot = 0;
    for (let i = -LEAD; i < n; i++) {
      if (!(await page.evaluate(async (t) => { await window.filmTo(t); const on = window.next(true); window.filmCss(t); return on; }, ++f / FPS))) break;
      shot = Math.max(shot, i + 1);
      if (i >= 0) await page.screenshot({ path: `${dir}/${k}-${String(i).padStart(4, "0")}.jpg`, type: "jpeg", quality: 93, timeout: 120000 });
      if (i === 5) console.log(`  ${((Date.now() - t0) / f / 1000).toFixed(2)} giây mỗi khung, khoảng ${Math.round(((Date.now() - t0) / f) * (n - 5) / 60000)} phút`);
    }
    const wav = `${dir}/${k}.wav`, sec = shot / FPS;
    writeFileSync(wav, Buffer.from(await page.evaluate(([a, b]) => window.filmSound(a, b), [LEAD / FPS, sec]), "base64"));
    await page.close();
    const part = `${dir}/${k}.mkv`;
    spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", `${dir}/${k}-%04d.jpg`, "-i", wav, "-vf", `fade=t=in:st=0:d=0.25,fade=t=out:st=${(sec - 0.25).toFixed(2)}:d=0.25,scale=trunc(iw/2)*2:trunc(ih/2)*2`, "-af", `afade=t=in:st=0:d=0.25,afade=t=out:st=${(sec - 0.4).toFixed(2)}:d=0.4`, "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-c:a", "pcm_s16le", "-shortest", part], { stdio: "inherit" });
    parts.push(part);
  }
  const list = parts.flatMap((p) => ["-i", p]);
  spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...list, "-filter_complex", `${parts.map((_, i) => `[${i}:v][${i}:a]`).join("")}concat=n=${parts.length}:v=1:a=1[v][a]`, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out], { stdio: "inherit" });
  if (!process.env.KEEP) rmSync(dir, { recursive: true, force: true });
  console.log(`film: ${out}`);
} finally {
  await browser.close();
  await vite.close();
}
