import { redirect } from "next/navigation";
// Dashboards (B1, B2) arrive in Phase 3; until then staff land on Packages.
export default function StaffHome() { redirect("/staff/packages"); }
