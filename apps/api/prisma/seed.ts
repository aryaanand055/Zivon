// Creates the first admin if no admin exists. Safe to run repeatedly.
// Set SEED_ADMIN_NAME, SEED_ADMIN_PHONE, SEED_ADMIN_EMAIL (and optionally SEED_ADMIN_PASSWORD) in .env.
// Without SEED_ADMIN_PASSWORD the default ZIVON+last4 phone password is used and must be changed at first login.
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { defaultPassword, normalizePhone } from "@zivon/shared";
import { PrismaClient } from "../src/generated/prisma/client";

async function main() {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  try {
    if (await prisma.staff.findFirst({ where: { role: "admin" } })) { console.log("An admin already exists, nothing to do."); return; }
    const name = process.env.SEED_ADMIN_NAME || "Studio Admin";
    const phone = normalizePhone(process.env.SEED_ADMIN_PHONE || "");
    const email = (process.env.SEED_ADMIN_EMAIL || "").toLowerCase() || null;
    if (phone.length < 10) throw new Error("Set SEED_ADMIN_PHONE (10 digits) in .env");
    const password = process.env.SEED_ADMIN_PASSWORD || defaultPassword(phone);
    const p = await prisma.person.create({
      data: {
        kind: "staff", fullName: name, phone, email,
        staff: { create: { role: "admin" } },
        credential: { create: { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true } },
      },
    });
    await prisma.auditLog.create({ data: { action: "seed.first_admin", entityType: "person", entityId: p.id } });
    console.log(`First admin created. Log in with ${email ?? phone}; first login forces a password change.`);
  } finally { await prisma.$disconnect(); }
}
main().catch((e) => { console.error(e); process.exit(1); });
