"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { home, me } from "../lib/api";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    me().then((u) => router.replace(u.mustChangePassword ? "/change-password" : home(u))).catch(() => router.replace("/login"));
  }, [router]);
  return <main><p className="mute">Loading…</p></main>;
}
