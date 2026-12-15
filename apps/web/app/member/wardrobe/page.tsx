"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Character and wardrobe are one screen now.
export default function Wardrobe() {
  const router = useRouter();
  useEffect(() => { router.replace("/member/character?tab=wardrobe"); }, [router]);
  return null;
}
