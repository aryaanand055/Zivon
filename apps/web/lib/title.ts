"use client";
import { useEffect } from "react";

/** Gives every screen its own browser tab title, from the menu label of the current section. */
export function useTabTitle(path: string, labels: [string, string][], fallback: string) {
  useEffect(() => {
    const hit = [...labels].sort((a, b) => b[0].length - a[0].length).find(([href]) => (href === "/staff" || href === "/member" ? path === href : path.startsWith(href)));
    document.title = `${hit ? hit[1] : fallback} · Zivon`;
  }, [path, labels, fallback]);
}
