import { lang, type Lang } from "./lang";
import { Translator } from "./translate";

// Dịch cả trang tại chỗ: đi qua mọi chữ và nhãn (title, aria-label, placeholder) một lần, rồi canh trang đổi thì dịch phần mới.
// Bộ canh chạy trước khi trình duyệt vẽ nên không thấy chữ tiếng Việt chớp lên. Chỗ không được dịch (tên người chơi, mã phòng): data-raw.

const ATTRS = ["title", "aria-label", "placeholder"], RAW = "[data-raw], script, style, textarea";

export async function speak(to: Lang): Promise<Translator> {
  const { EN, PARTS } = await import("./en"), T = new Translator({ ...EN, ...PARTS }), doc = document;
  doc.documentElement.lang = to;
  doc.title = T.tr(doc.title);
  doc.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute("content", doc.title);
  doc.querySelector('link[rel="manifest"]')?.setAttribute("href", `./manifest.${to}.webmanifest`);

  /** Chữ do chính bộ dịch ghi: gặp lại thì bỏ qua. */
  const done = new WeakMap<Node, string>();
  const text = (n: Text): void => {
    if (done.get(n) === n.data || n.parentElement?.closest(RAW)) return;
    const r = T.tr(n.data);
    if (r !== n.data) n.data = r;
    done.set(n, r);
  };
  const attr = (e: Element, a: string): void => {
    const v = e.getAttribute(a);
    if (!v || e.closest(RAW)) return;
    const r = T.tr(v);
    if (r !== v) e.setAttribute(a, r);
  };
  const walk = (root: Node): void => {
    if (root.nodeType === Node.TEXT_NODE) return text(root as Text);
    if (!(root instanceof Element) || root.closest(RAW)) return;
    for (const a of ATTRS) if (root.hasAttribute(a)) attr(root, a);
    for (const e of root.querySelectorAll("[title], [aria-label], [placeholder]")) for (const a of ATTRS) if (e.hasAttribute(a)) attr(e, a);
    const it = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (it.nextNode()) text(it.currentNode as Text);
  };
  const take = (list: MutationRecord[]): void => {
    for (const m of list) {
      if (m.type === "characterData") text(m.target as Text);
      else if (m.type === "attributes") attr(m.target as Element, m.attributeName!);
      else m.addedNodes.forEach(walk);
    }
  };
  const eye = new MutationObserver(take), look = (): void => eye.observe(doc.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  walk(doc.body);
  look();
  lang.flush = () => take(eye.takeRecords());
  return T;
}
