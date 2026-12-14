"use client";
import { createContext, useContext } from "react";
import type { SessionUser } from "./api";

export const UserCtx = createContext<SessionUser | null>(null);
export const useUser = () => useContext(UserCtx)!;
