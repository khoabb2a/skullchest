import { ADS } from "../data/ads";

// Quảng cáo thưởng. Bản app (Capacitor): gọi plugin AdMob đã cài phía máy (Capacitor.Plugins.AdMob, gói
// @capacitor-community/admob); chưa điền mã đơn vị thì dùng mã quảng cáo thử công khai của Google.
// Bản web: hiện một khung quảng cáo mẫu có ghi rõ là mẫu, đếm ngược rồi cho nhận thưởng.

export type AdPlace = "revive" | "double" | "extra" | "market";

/** Dòng ghi phần thưởng trên khung quảng cáo mẫu của bản web. */
const REWARD_TEXT: Record<AdPlace, string> = {
  revive: "Thưởng: hồi sinh thêm một lần",
  double: "Thưởng: nhân đôi phần thưởng màn này",
  extra: "Thưởng: thêm một lượt phó bản",
  market: "Thưởng: làm mới hàng ở chợ",
};

const TEST_IDS = { android: "ca-app-pub-3940256099942544/5224354917", ios: "ca-app-pub-3940256099942544/1712485313" };

interface CapacitorLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: Record<string, Record<string, (o?: unknown) => Promise<unknown>> | undefined>;
}
const cap = (): CapacitorLike | undefined => (window as unknown as { Capacitor?: CapacitorLike }).Capacitor;

/** Có quảng cáo thật (app có plugin AdMob) không. */
export function nativeAds(): boolean {
  return !!(cap()?.isNativePlatform?.() && cap()?.Plugins?.AdMob);
}

let inited = false;

/** Hiện quảng cáo thưởng; true nếu người chơi xem hết (được thưởng). */
export async function showRewarded(place: AdPlace): Promise<boolean> {
  const C = cap(), A = C?.Plugins?.AdMob;
  if (C?.isNativePlatform?.() && A) {
    try {
      if (!inited) {
        await A.initialize?.({});
        inited = true;
      }
      const ios = C.getPlatform?.() === "ios";
      const adId = (ios ? ADS.admob.ios : ADS.admob.android) || (ios ? TEST_IDS.ios : TEST_IDS.android);
      await A.prepareRewardVideoAd?.({ adId });
      const r = (await A.showRewardVideoAd?.()) as { type?: string; amount?: number } | undefined;
      return !!r;
    } catch {
      return false;
    }
  }
  return webAd(place);
}

/** Khung quảng cáo mẫu của bản web: đếm ngược ADS.webSeconds giây rồi mới nhận thưởng được. */
function webAd(place: AdPlace): Promise<boolean> {
  const O = document.getElementById("adO")!, btn = document.getElementById("adOkB") as HTMLButtonElement, skip = document.getElementById("adSkipB") as HTMLButtonElement;
  const left = document.getElementById("adLeft")!;
  document.getElementById("adWhat")!.textContent = REWARD_TEXT[place];
  O.hidden = false;
  btn.disabled = true;
  let n = ADS.webSeconds;
  left.textContent = String(n);
  return new Promise((resolve) => {
    const t = setInterval(() => {
      n--;
      left.textContent = n > 0 ? String(n) : "✓";
      if (n <= 0) {
        clearInterval(t);
        btn.disabled = false;
      }
    }, 1000);
    const done = (ok: boolean): void => {
      clearInterval(t);
      O.hidden = true;
      btn.onclick = skip.onclick = null;
      resolve(ok);
    };
    btn.onclick = () => done(true);
    skip.onclick = () => done(false);
  });
}

/** Mua gói bỏ quảng cáo qua cửa hàng (plugin mua trong app phía máy); bản web chưa mua được. */
export async function buyNoAds(): Promise<"ok" | "web" | "fail"> {
  const C = cap(), P = C?.Plugins?.Purchases;
  if (!C?.isNativePlatform?.() || !P) return "web";
  try {
    await P.purchaseStoreProduct?.({ product: { identifier: ADS.noAdsSku } });
    return "ok";
  } catch {
    return "fail";
  }
}
