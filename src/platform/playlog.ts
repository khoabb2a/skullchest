import { loadText, saveText } from "./storage";

// Nhật ký chơi thử: mỗi trận một dòng ngắn, chỉ nằm trong máy người chơi. Nút "Đo máy" trong Cài đặt chép ra để gửi cho người làm game chỉnh số.

export interface PlayRow {
  /** Ngày giờ "2512-0930". */
  d: string;
  stage: string;
  ship: string;
  /** Lực chiến của ta / gợi ý của màn. */
  power: number;
  want: number;
  won: boolean;
  /** Giây, số lần nổ tàu, % máu lúc xong, cấp trong trận, số lần dùng tuyệt kỹ. */
  sec: number;
  sunk: number;
  hp: number;
  lv: number;
  ult: number;
  fps: number;
}

const KEY = "playlog", MAX = 40;

export function playRows(): PlayRow[] {
  try {
    const a = JSON.parse(loadText(KEY) ?? "[]") as PlayRow[];
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}

export function notePlay(r: PlayRow): void {
  saveText(KEY, JSON.stringify([...playRows(), r].slice(-MAX)));
}

/** Mỗi trận một dòng: "2512-0930 1-3 brig4 214/135 W 61s no0 mau88 cap4 tk2 58fps". */
export const playText = (): string =>
  playRows()
    .map((r) => `${r.d} ${r.stage} ${r.ship} ${r.power}/${r.want} ${r.won ? "W" : "L"} ${r.sec}s no${r.sunk} mau${r.hp} cap${r.lv} tk${r.ult} ${r.fps}fps`)
    .join("\n");

const two = (n: number): string => String(n).padStart(2, "0");
export const stamp = (d = new Date()): string => `${two(d.getDate())}${two(d.getMonth() + 1)}-${two(d.getHours())}${two(d.getMinutes())}`;
