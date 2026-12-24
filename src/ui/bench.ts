import type { BenchResult } from "../platform/bench";
import { esc, ic } from "./kit";

// Thẻ kết quả của nút "Đo máy" (platform/bench.ts): số khung hình to, nhận xét hai chữ, và phần chữ để chép gửi cho người làm game
// (kết quả kèm nhật ký các trận gần đây, platform/playlog.ts).

/** sharp: độ phân giải game tự giữ được (0..1). plays: số trận có trong nhật ký. */
export function benchHtml(r: BenchResult, sharp: number, gpu: string, text: string, plays: number): string {
  const lv = r.fps >= 45 ? 0 : r.fps >= 28 ? 1 : 2; // mốc 45 là ngân sách cho điện thoại tầm trung
  return `<button class="x" id="benchX" aria-label="Đóng">${ic("cross")}</button>
    <div class="bnTop v${lv}"><b>${Math.round(r.fps)}</b><span><small>khung/giây</small><strong>${["Chơi mượt", "Chơi được", "Bị giật"][lv]}</strong></span></div>
    <div class="tline"><span class="chip" title="1% khung chậm nhất">${ic("clock")}<b>${Math.round(r.low)}</b><em>lúc nặng nhất</em></span><span class="chip" title="Độ nét">${ic("expand")}<b>${Math.round(sharp * 100)}%</b><em>độ nét</em></span><span class="chip" title="Card đồ họa">${ic("phone")}<b>${esc(gpu)}</b></span></div>
    <textarea id="benchT" readonly rows="4" aria-label="Kết quả để chép">${esc(text)}</textarea>
    <div class="row"><button id="benchAgainB">${ic("replay")}Đo lại</button><button class="pri" id="benchCopyB">${ic("share")}Chép${plays ? ` kèm ${plays} trận` : ""}</button></div>`;
}

/** Chép chữ; trang nằm trong khung bị chặn quyền thì chọn chữ rồi chép kiểu cũ. */
export async function copyText(box: HTMLTextAreaElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(box.value);
    return true;
  } catch {
    box.focus();
    box.select();
    box.setSelectionRange(0, box.value.length);
    return document.execCommand("copy");
  }
}
