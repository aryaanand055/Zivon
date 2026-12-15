"use client";
import { useUser } from "../../lib/user-context";
import AdminToday from "./today-admin";
import TrainerToday from "./today-trainer";

export default function Today() {
  return useUser().role === "ADMIN" ? <AdminToday /> : <TrainerToday />;
}
