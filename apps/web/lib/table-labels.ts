import { useEffect, type RefObject } from "react";

/**
 * Phones show each table row as a card (see globals.css), so every cell needs to know its column name.
 * Copies the header text onto the cells as data-label, and again whenever the rows change.
 */
export function useTableLabels(ref: RefObject<HTMLElement | null>, ready: boolean) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const label = () => root.querySelectorAll("table").forEach((t) => {
      const heads = Array.from(t.querySelectorAll("thead th"), (th) => th.textContent?.trim() ?? "");
      t.querySelectorAll("tbody tr").forEach((tr) => Array.from(tr.children).forEach((td, i) => {
        const name = heads[i] ?? "";
        if (td.getAttribute("data-label") !== name) td.setAttribute("data-label", name);
      }));
    });
    label();
    const watch = new MutationObserver(label);
    watch.observe(root, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [ref, ready]);
}
